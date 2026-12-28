// Window to create or edit a table: a grid of 9 by 9 squares to choose the number of rows and columns, three choices (dark header,
// striped rows, name of the table) and a grid of cells, with letters above the columns and numbers beside the rows of data, in which the
// data are typed. A cell that starts with = is a calculation, typed as in a spreadsheet: the window shows the formula and, under it, its
// result. Opened on an existing table it shows its size, its choices, its cells and its formulas, and writes them back when it is saved.
import { App, Modal, Setting } from "obsidian";
import { currentLang, t } from "./i18n";
import { Align, fitCells } from "./table-edit";
import { applyFormulas, columnName } from "./table-formula";

export const GRID_SIZE = 9;
export const MAX_ROWS = 60;
export const MAX_COLS = 20;

export interface TableOptions {
  header: boolean;
  stripes: boolean;
  caption: boolean;
}

export interface TableChoice extends TableOptions {
  rows: number;
  cols: number;
  // Text of the name of the table (empty: a line to fill in is written when `caption` is on).
  captionText: string;
  // Cells of the table, rows x cols, the first row being the header.
  cells: string[][];
  align: Align[];
  // Number of decimals of the results of the formulas (0 to 4), or null for automatic.
  decimals: number | null;
}

export interface TableModalInit {
  // True when the window is opened on a table that is already in the note.
  edit: boolean;
  options: TableOptions;
  captionText: string;
  // Cells as they are typed: a cell that holds a formula shows it, not its result.
  cells?: string[][];
  align?: Align[];
  decimals?: number | null;
}

// Name of a column in a spreadsheet: A to Z, then AA, AB and so on.
export const columnLetter = columnName;

export class TableModal extends Modal {
  private rows: number;
  private cols: number;
  // Largest size the fields accept: a table already in the note that is larger than the usual limits keeps its own size.
  private maxRows: number;
  private maxCols: number;
  // Content typed so far. It can be larger than the size chosen, so that shrinking and growing again does not lose any cell.
  private content: string[][];
  private align: Align[];
  private values: TableOptions;
  private captionText: string;
  private decimals: number | null;
  private squares: HTMLElement[][] = [];
  private label!: HTMLElement;
  private rowsField!: HTMLInputElement;
  private colsField!: HTMLInputElement;
  private dataBox!: HTMLElement;
  private warning!: HTMLElement;
  private inputs: HTMLTextAreaElement[][] = [];
  // Line under each cell of data that shows the result of its formula.
  private results: HTMLElement[][] = [];

  constructor(app: App, private init: TableModalInit, private onSubmit: (choice: TableChoice) => void, private onOptions: (v: TableOptions) => void) {
    super(app);
    this.values = { ...init.options };
    this.captionText = init.captionText;
    this.decimals = init.decimals ?? null;
    this.content = init.cells ? init.cells.map((r) => [...r]) : [];
    this.align = init.align ? [...init.align] : [];
    const rows = init.cells ? init.cells.length : 3;
    const cols = init.cells ? Math.max(...init.cells.map((r) => r.length), 1) : 3;
    this.maxRows = Math.max(MAX_ROWS, rows);
    this.maxCols = Math.max(MAX_COLS, cols);
    this.rows = Math.max(1, rows);
    this.cols = Math.max(1, cols);
  }

  // Builds the window: choices, size, cells and buttons.
  onOpen(): void {
    this.titleEl.setText(this.init.edit ? t(`Modifier le tableau`) : t(`Insérer un tableau`));
    this.modalEl.addClass(`mmw-tmodalbox`);
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass(`mmw-tmodal`);

    const options = contentEl.createDiv({ cls: `mmw-tmodal-options` });
    const toggle = (name: string, key: keyof TableOptions, after?: (v: boolean) => void): void => {
      new Setting(options).setName(name).addToggle((x) =>
        x.setValue(this.values[key]).onChange((v) => {
          this.values[key] = v;
          after?.(v);
          // The choices are remembered for the next new table only: a table already in the note keeps its own.
          if (!this.init.edit) this.onOptions({ ...this.values });
        })
      );
    };
    toggle(t(`Ligne d'en-tête foncée, écriture blanche`), `header`);
    toggle(t(`Alternance de lignes légèrement contrastée`), `stripes`);
    toggle(t(`Nom du tableau, à renseigner au-dessus du tableau`), `caption`, (v) => captionRow.settingEl.toggleClass(`mmw-tmodal-hidden`, !v));
    new Setting(options)
      .setName(t(`Décimales des résultats des calculs`))
      .addDropdown((d) => {
        d.addOption(`auto`, t(`Automatique`));
        for (let i = 0; i <= 4; i++) d.addOption(String(i), String(i));
        d.setValue(this.decimals === null ? `auto` : String(this.decimals));
        d.onChange((v) => {
          this.decimals = v === `auto` ? null : Number(v);
          this.refreshResults();
        });
      });
    const captionRow = new Setting(options).setName(t(`Nom du tableau`)).addText((x) => x.setValue(this.captionText).onChange((v) => (this.captionText = v)));
    captionRow.settingEl.toggleClass(`mmw-tmodal-hidden`, !this.values.caption);

    // Size: the grid of squares gives it by a click, the two fields by a number.
    contentEl.createEl(`h4`, { text: t(`Taille du tableau`), cls: `mmw-tmodal-title` });
    const size = contentEl.createDiv({ cls: `mmw-tsize` });
    const gridBox = size.createDiv();
    this.label = gridBox.createDiv({ cls: `mmw-tmodal-label` });
    const grid = gridBox.createDiv({ cls: `mmw-tgrid` });
    grid.tabIndex = 0;
    for (let r = 0; r < GRID_SIZE; r++) {
      const line: HTMLElement[] = [];
      for (let c = 0; c < GRID_SIZE; c++) {
        const square = grid.createDiv({ cls: `mmw-tcell` });
        square.addEventListener(`pointerenter`, () => this.highlight(r + 1, c + 1));
        square.addEventListener(`click`, () => this.setSize(r + 1, c + 1));
        line.push(square);
      }
      this.squares.push(line);
    }
    grid.addEventListener(`pointerleave`, () => this.highlight(this.rows, this.cols));
    // Keyboard: the arrows change the size, Enter writes the table.
    grid.addEventListener(`keydown`, (e) => {
      if (e.key === `ArrowRight`) this.setSize(this.rows, this.cols + 1);
      else if (e.key === `ArrowLeft`) this.setSize(this.rows, this.cols - 1);
      else if (e.key === `ArrowDown`) this.setSize(this.rows + 1, this.cols);
      else if (e.key === `ArrowUp`) this.setSize(this.rows - 1, this.cols);
      else if (e.key === `Enter`) this.submit();
      else return;
      e.preventDefault();
    });
    const fields = size.createDiv({ cls: `mmw-tfields` });
    this.rowsField = this.numberField(fields, t(`Lignes, titres compris`), this.maxRows, (v) => this.setSize(v, this.cols));
    this.colsField = this.numberField(fields, t(`Colonnes`), this.maxCols, (v) => this.setSize(this.rows, v));

    contentEl.createEl(`h4`, { text: t(`Données du tableau`), cls: `mmw-tmodal-title` });
    this.dataBox = contentEl.createDiv({ cls: `mmw-tdatabox` });
    this.warning = contentEl.createDiv({ cls: `mmw-tmodal-warn` });
    contentEl.createDiv({ cls: `mmw-tmodal-hint`, text: t(`Choisissez la taille avec la grille ou les deux nombres, puis tapez les données dans le tableau : les colonnes portent des lettres et les lignes de données des numéros, comme dans un tableur. Une cellule qui commence par = est un calcul : =B1*C1 ou =SOMME(B1:B8). Les cellules se séparent par un point-virgule (=SOMME(B1;B3)) et les fonctions sont SOMME, MOYENNE, MIN, MAX, NB, NBVAL, ECARTYPE et VAR. La note reçoit les résultats et garde les formules, qui se retrouvent en rouvrant cette fenêtre. Les lignes et colonnes supplémentaires peuvent aussi s'ajouter plus tard avec les triangles au bord du tableau ou le clic droit.`) });

    const buttons = contentEl.createDiv({ cls: `mmw-tbuttons` });
    buttons.createEl(`button`, { text: t(`Annuler`) }).addEventListener(`click`, () => this.close());
    const ok = buttons.createEl(`button`, { text: this.init.edit ? t(`Enregistrer les modifications`) : t(`Insérer le tableau`), cls: `mod-cta` });
    ok.addEventListener(`click`, () => this.submit());
    // Ctrl+Enter (Cmd+Enter on a Mac) writes the table from anywhere in the window.
    contentEl.addEventListener(`keydown`, (e) => {
      if (e.key === `Enter` && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        this.submit();
      }
    });

    this.setSize(this.rows, this.cols);
    if (this.init.edit) this.inputs[0]?.[0]?.focus();
    else grid.focus();
  }

  onClose(): void {
    this.contentEl.empty();
  }

  // A labelled field for a number of rows or columns.
  private numberField(parent: HTMLElement, name: string, max: number, onChange: (v: number) => void): HTMLInputElement {
    const row = parent.createDiv({ cls: `mmw-tfield` });
    row.createEl(`label`, { text: name });
    const input = row.createEl(`input`, { attr: { type: `number`, min: `1`, max: String(max), step: `1` } });
    input.addEventListener(`change`, () => {
      const v = Math.round(Number(input.value));
      onChange(Number.isFinite(v) ? Math.max(1, Math.min(max, v)) : 1);
    });
    return input;
  }

  // Lights the squares of the grid up to the given size and shows it, without changing the size of the table.
  private highlight(rows: number, cols: number): void {
    this.squares.forEach((line, r) => line.forEach((square, c) => square.toggleClass(`is-on`, r < rows && c < cols)));
    this.label.setText(t(`{0} lignes × {1} colonnes`, rows, cols));
  }

  // Sets the size of the table, shows it again and redraws the cells.
  private setSize(rows: number, cols: number): void {
    this.rows = Math.max(1, Math.min(this.maxRows, rows));
    this.cols = Math.max(1, Math.min(this.maxCols, cols));
    this.rowsField.value = String(this.rows);
    this.colsField.value = String(this.cols);
    this.highlight(this.rows, this.cols);
    this.renderData();
  }

  // Number of filled cells that lie outside the size chosen: they are lost when the table is written.
  private lostCells(): number {
    let n = 0;
    this.content.forEach((row, r) => row.forEach((cell, c) => {
      if ((r >= this.rows || c >= this.cols) && (cell ?? ``).trim() !== ``) n++;
    }));
    return n;
  }

  // Draws the cells: letters above the columns, numbers beside the rows of data, the first row holding the titles. Each cell is a field
  // that grows downwards when its text is long, and a cell of data that holds a formula shows its result under it.
  private renderData(): void {
    this.dataBox.empty();
    this.inputs = [];
    this.results = [];
    const table = this.dataBox.createDiv({ cls: `mmw-tscroll` }).createEl(`table`, { cls: `mmw-tdata` });
    const head = table.createEl(`thead`).createEl(`tr`);
    head.createEl(`th`);
    for (let c = 0; c < this.cols; c++) head.createEl(`th`, { text: columnLetter(c), cls: `mmw-tletter` });
    const body = table.createEl(`tbody`);
    for (let r = 0; r < this.rows; r++) {
      const line = body.createEl(`tr`);
      line.createEl(`th`, { text: r === 0 ? t(`Titres`) : String(r), cls: `mmw-tnumber` });
      const inputs: HTMLTextAreaElement[] = [];
      const results: HTMLElement[] = [];
      for (let c = 0; c < this.cols; c++) {
        const cell = line.createEl(`td`);
        const input = cell.createEl(`textarea`, { cls: r === 0 ? `mmw-tdata-head` : ``, attr: { rows: `1`, spellcheck: `false` } });
        input.value = this.content[r]?.[c] ?? ``;
        results.push(cell.createDiv({ cls: `mmw-tresult` }));
        input.addEventListener(`input`, () => {
          // A cell holds one line: a line break pasted in it becomes a space.
          if (/[\r\n]/.test(input.value)) input.value = input.value.replace(/\s*[\r\n]+\s*/g, ` `);
          this.setCell(r, c, input.value);
          this.grow(input);
          this.refreshResults();
        });
        // Enter goes to the cell below, as in a spreadsheet.
        input.addEventListener(`keydown`, (e) => {
          if (e.key !== `Enter` || e.ctrlKey || e.metaKey) return;
          e.preventDefault();
          this.inputs[r + 1]?.[c]?.focus();
        });
        inputs.push(input);
      }
      this.inputs.push(inputs);
      this.results.push(results);
    }
    this.inputs.forEach((line) => line.forEach((input) => this.grow(input)));
    this.refreshResults();
    const lost = this.lostCells();
    this.warning.setText(lost > 0 ? t(`Cellules remplies hors de la taille choisie : {0}. Elles seront supprimées à l'enregistrement.`, lost) : ``);
  }

  // A field as high as its text, so that a long formula is read in full.
  private grow(input: HTMLTextAreaElement): void {
    input.style.height = `auto`;
    input.style.height = `${input.scrollHeight}px`;
  }

  // Shows under every formula its result, or the error code in red, with the decimal separator and the decimals chosen.
  private refreshResults(): void {
    if (this.results.length === 0) return;
    const done = applyFormulas(fitCells(this.content, this.rows, this.cols), { decimals: this.decimals, comma: currentLang() === `fr` });
    this.results.forEach((line, r) =>
      line.forEach((box, c) => {
        const typed = (this.content[r]?.[c] ?? ``).trim();
        const isFormula = r > 0 && typed.startsWith(`=`);
        const value = isFormula ? done.values[r][c] : ``;
        box.setText(isFormula ? `= ${value}` : ``);
        box.toggleClass(`is-error`, isFormula && value.startsWith(`#`));
      })
    );
  }

  private setCell(row: number, col: number, value: string): void {
    while (this.content.length <= row) this.content.push([]);
    const line = this.content[row];
    while (line.length <= col) line.push(``);
    line[col] = value;
  }

  // Closes the window and gives the choices and the cells to the plugin.
  private submit(): void {
    const choice: TableChoice = {
      rows: this.rows,
      cols: this.cols,
      ...this.values,
      captionText: this.captionText,
      cells: fitCells(this.content, this.rows, this.cols),
      align: Array.from({ length: this.cols }, (_c, i) => this.align[i] ?? `none`),
      decimals: this.decimals,
    };
    this.close();
    this.onSubmit(choice);
  }
}
