// Window to create or edit a table: a grid of 9 by 9 squares to choose the number of rows and columns, three choices (dark header,
// striped rows, name of the table) and a grid of cells, with letters above the columns and numbers beside the rows of data, in which the
// data are typed. A cell that starts with = is a calculation, typed as in a spreadsheet: the window shows the formula and, under it, its
// result. Opened on an existing table it shows its size, its choices, its cells and its formulas, and writes them back when it is saved.
import { App, Modal, Setting } from "obsidian";
import { currentLang, t } from "./i18n";
import { Align, fitCells } from "./table-edit";
import { CellColor, cellTextColor, cleanColors, GROUND_SWATCHES, TEXT_SWATCHES } from "./table-colors";
import { cleanFormats, ColumnFormat, isValidUnit, reformatCell, separateThousands, unmarkCell } from "./table-format";
import { columnName } from "./table-formula";
import type { TableStyle } from "./table-marker";
import { planSort, SortDir, sortGrid } from "./table-sort";
import { growGrid, plainResult, resolveTable, totalChoices } from "./table-totals";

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
  // Function of the row of totals and of the column of totals (`` for none), or null when the table has no such row or column. `rows`
  // and `cols` do not count them, but `cells` and `align` do.
  totalRow: string | null;
  totalCol: string | null;
  // Format of the numbers of the columns, by column from 0, the column of totals included.
  formats?: Record<string, ColumnFormat>;
  // Separate the thousands of every number of the table.
  thousands: boolean;
  // Colours of the cells by `row,column`, row 0 holding the titles, the row and the column of totals included.
  colors?: Record<string, CellColor>;
}

export interface TableModalInit {
  // True when the window is opened on a table that is already in the note.
  edit: boolean;
  options: TableOptions;
  captionText: string;
  // Cells as they are typed: a cell that holds a formula shows it, not its result.
  // Without the row and the column of totals, which are written again from `totalRow` and `totalCol`.
  cells?: string[][];
  align?: Align[];
  decimals?: number | null;
  totalRow?: string | null;
  totalCol?: string | null;
  // Formats of the columns, the one of the column of totals at the index after the last column of data.
  formats?: Record<string, ColumnFormat>;
  thousands?: boolean;
  // Colours of the cells, the row and the column of totals at the indexes after the last ones of data.
  colors?: Record<string, CellColor>;
}

// Kind of format chosen in the list of a column: none, a plain number, an amount in euros, a percentage or a unit that the user types.
type FormatKind = `` | `number` | `euro` | `percent` | `custom`;

interface ColumnChoice {
  kind: FormatKind;
  // Unit typed for the kind `custom`.
  unit: string;
}

// Choice shown in the window for a format read in a table.
function choiceOf(format: ColumnFormat | undefined): ColumnChoice {
  if (!format) return { kind: ``, unit: `` };
  const kind: FormatKind = format.u === `` ? `number` : format.u === `€` ? `euro` : format.u === `%` ? `percent` : `custom`;
  return { kind, unit: kind === `custom` ? format.u : `` };
}

// Format of a column for a choice of the window, or undefined for none.
function formatOf(choice: ColumnChoice): ColumnFormat | undefined {
  if (choice.kind === ``) return undefined;
  const u = choice.kind === `euro` ? `€` : choice.kind === `percent` ? `%` : choice.kind === `custom` && isValidUnit(choice.unit) ? choice.unit : ``;
  return { u };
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
  // Function of the row and of the column of totals: null when there is none, an empty text for "nothing calculated".
  private totalRow: string | null;
  private totalCol: string | null;
  // Choice of format of each column of data, and the one of the column of totals.
  private choices: ColumnChoice[] = [];
  private totalChoice: ColumnChoice;
  private thousands: boolean;
  // Colours of the cells by `row,column`; the row and the column of totals are written `T`, so that they keep their colours when the size changes.
  private colors = new Map<string, CellColor>();
  // Mode where a click selects cells instead of typing in them, cells selected and cell where the selection started.
  private coloring = false;
  private selected = new Set<string>();
  private anchor: [number, number] = [0, 0];
  // Cell of the grid shown for each key.
  private boxes = new Map<string, HTMLElement>();
  private squares: HTMLElement[][] = [];
  private label!: HTMLElement;
  private rowsField!: HTMLInputElement;
  private colsField!: HTMLInputElement;
  private dataBox!: HTMLElement;
  private warning!: HTMLElement;
  private inputs: HTMLTextAreaElement[][] = [];
  // Line under each cell of data that shows the result of its formula.
  private results: HTMLElement[][] = [];
  // Cells of the row and of the column of totals that show a result, by row and column of the whole grid.
  private totalBoxes = new Map<string, HTMLElement>();

  constructor(app: App, private init: TableModalInit, private onSubmit: (choice: TableChoice) => void, private onOptions: (v: TableOptions) => void) {
    super(app);
    this.values = { ...init.options };
    this.captionText = init.captionText;
    this.decimals = init.decimals ?? null;
    this.totalRow = init.totalRow ?? null;
    this.totalCol = init.totalCol ?? null;
    this.content = init.cells ? init.cells.map((r) => [...r]) : [];
    this.align = init.align ? [...init.align] : [];
    const rows = init.cells ? init.cells.length : 3;
    const cols = init.cells ? Math.max(...init.cells.map((r) => r.length), 1) : 3;
    this.maxRows = Math.max(MAX_ROWS, rows);
    this.maxCols = Math.max(MAX_COLS, cols);
    this.rows = Math.max(1, rows);
    this.cols = Math.max(1, cols);
    this.choices = Array.from({ length: this.cols }, (_c, i) => choiceOf(init.formats?.[String(i)]));
    this.totalChoice = choiceOf(this.totalCol === null ? undefined : init.formats?.[String(this.cols)]);
    this.thousands = init.thousands === true;
    for (const [key, color] of Object.entries(init.colors ?? {})) {
      const [r, c] = key.split(`,`).map(Number);
      this.colors.set(this.keyOf(r, c), color);
    }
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
    new Setting(options)
      .setName(t(`Séparer les milliers`))
      .addToggle((x) => x.setValue(this.thousands).onChange((v) => this.setThousands(v)));
    new Setting(options)
      .setName(t(`Ligne de total, en bas du tableau`))
      .addToggle((x) =>
        x.setValue(this.totalRow !== null).onChange((v) => {
          this.totalRow = v ? `SOMME` : null;
          this.renderData();
        })
      );
    new Setting(options)
      .setName(t(`Colonne de total, à droite du tableau`))
      .addToggle((x) =>
        x.setValue(this.totalCol !== null).onChange((v) => {
          this.totalCol = v ? `SOMME` : null;
          this.renderData();
        })
      );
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
    const toggleColors = contentEl.createEl(`button`, { cls: `mmw-tcolors-toggle`, text: t(`Couleurs et style`), attr: { type: `button`, "aria-pressed": `false` } });
    toggleColors.addEventListener(`click`, () => {
      this.coloring = !this.coloring;
      this.selected.clear();
      toggleColors.toggleClass(`mod-cta`, this.coloring);
      toggleColors.setAttribute(`aria-pressed`, String(this.coloring));
      this.renderData();
    });
    this.dataBox = contentEl.createDiv({ cls: `mmw-tdatabox` });
    this.warning = contentEl.createDiv({ cls: `mmw-tmodal-warn` });
    contentEl.createDiv({ cls: `mmw-tmodal-hint`, text: t(`Choisissez la taille avec la grille ou les deux nombres, puis tapez les données dans le tableau : les colonnes portent des lettres et les lignes de données des numéros, comme dans un tableur. Une cellule qui commence par = est un calcul : =B1*C1 ou =SOMME(B1:B8). Les cellules se séparent par un point-virgule (=SOMME(B1;B3)) et les fonctions sont SOMME, MOYENNE, MIN, MAX, NB, NBVAL, ECARTYPE et VAR. La note reçoit les résultats et garde les formules, qui se retrouvent en rouvrant cette fenêtre. Une ligne de total ou une colonne de total applique une seule fonction à toute la ligne ou à toute la colonne, choisie dans la liste de sa première case ; la première colonne sert de libellé et n'est jamais additionnée. Les lignes et colonnes supplémentaires peuvent aussi s'ajouter plus tard avec les triangles au bord du tableau ou le clic droit.`) });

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
  // that grows downwards when its text is long, and a cell of data that holds a formula shows its result under it. A row of totals at the
  // bottom and a column of totals on the right are added when they are asked for: the first cell of the row and the top cell of the column
  // hold the list of functions, the others show the results.
  private renderData(): void {
    this.dataBox.empty();
    this.inputs = [];
    this.results = [];
    this.totalBoxes = new Map();
    this.boxes = new Map();
    if (this.coloring) this.colorBar();
    const table = this.dataBox.createDiv({ cls: `mmw-tscroll` }).createEl(`table`, { cls: this.coloring ? `mmw-tdata is-coloring` : `mmw-tdata` });
    const head = table.createEl(`thead`).createEl(`tr`);
    head.createEl(`th`);
    for (let c = 0; c < this.cols + (this.totalCol !== null ? 1 : 0); c++) {
      const th = head.createEl(`th`, { cls: `mmw-tletter` });
      // The columns of data can be sorted: one button for each direction, next to the letter.
      if (c < this.cols) this.sortButton(th, c, `asc`);
      th.createSpan({ text: columnLetter(c), cls: `mmw-tpick` }).addEventListener(`click`, (e) => this.pickColumn(c, e.shiftKey));
      if (c < this.cols) this.sortButton(th, c, `desc`);
    }
    // Format of the numbers of each column, the column of totals included.
    const formats = table.querySelector(`thead`)?.createEl(`tr`);
    formats?.createEl(`th`, { text: t(`Format`), cls: `mmw-tnumber` });
    for (let c = 0; c < this.cols + (this.totalCol !== null ? 1 : 0); c++) {
      if (formats) this.formatCell(formats.createEl(`th`, { cls: `mmw-tformat` }), c);
    }
    const body = table.createEl(`tbody`);
    for (let r = 0; r < this.rows; r++) {
      const line = body.createEl(`tr`);
      line.createEl(`th`, { text: r === 0 ? t(`Titres`) : String(r), cls: `mmw-tnumber mmw-tpick` }).addEventListener(`click`, (e) => this.pickRow(r, e.shiftKey));
      const inputs: HTMLTextAreaElement[] = [];
      const results: HTMLElement[] = [];
      for (let c = 0; c < this.cols; c++) {
        const cell = line.createEl(`td`);
        this.pickable(cell, r, c);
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
        // A number typed in a column with a format takes it when the field is left.
        input.addEventListener(`change`, () => {
          const format = r > 0 ? formatOf(this.choiceAt(c)) : undefined;
          if (r === 0 || (!format && !this.thousands) || input.value.trim().startsWith(`=`)) return;
          input.value = this.shown(input.value, format);
          this.setCell(r, c, input.value);
          this.grow(input);
        });
        // Enter goes to the cell below, as in a spreadsheet.
        input.addEventListener(`keydown`, (e) => {
          if (e.key !== `Enter` || e.ctrlKey || e.metaKey) return;
          e.preventDefault();
          this.inputs[r + 1]?.[c]?.focus();
        });
        inputs.push(input);
      }
      // Column of totals: the list of functions on the row of titles, the results below.
      if (this.totalCol !== null) {
        const cell = line.createEl(`td`, { cls: `mmw-ttotal-cell` });
        this.pickable(cell, r, this.cols);
        if (r === 0) this.totalList(cell, this.totalCol, (v) => (this.totalCol = v));
        else this.totalBoxes.set(`${r},${this.cols}`, cell.createDiv({ cls: `mmw-ttotal` }));
      }
      this.inputs.push(inputs);
      this.results.push(results);
    }
    // Row of totals: the list of functions in the first cell, the results in the others.
    if (this.totalRow !== null) {
      const line = body.createEl(`tr`);
      line.createEl(`th`, { text: String(this.rows), cls: `mmw-tnumber mmw-tpick` }).addEventListener(`click`, (e) => this.pickRow(this.rows, e.shiftKey));
      for (let c = 0; c < this.cols + (this.totalCol !== null ? 1 : 0); c++) {
        const cell = line.createEl(`td`, { cls: `mmw-ttotal-cell` });
        this.pickable(cell, this.rows, c);
        if (c === 0) this.totalList(cell, this.totalRow, (v) => (this.totalRow = v));
        else this.totalBoxes.set(`${this.rows},${c}`, cell.createDiv({ cls: `mmw-ttotal` }));
      }
    }
    this.inputs.forEach((line) => line.forEach((input) => this.grow(input)));
    this.refreshResults();
    this.paint();
    const lost = this.lostCells();
    this.warning.setText(lost > 0 ? t(`Cellules remplies hors de la taille choisie : {0}. Elles seront supprimées à l'enregistrement.`, lost) : ``);
  }

  // Choice of format of a column (the one after the last column of data is the column of totals).
  private choiceAt(col: number): ColumnChoice {
    if (col >= this.cols) return this.totalChoice;
    while (this.choices.length <= col) this.choices.push(choiceOf(undefined));
    return this.choices[col];
  }

  // List of formats and field of a typed unit, at the top of a column.
  private formatCell(parent: HTMLElement, col: number): void {
    const choice = this.choiceAt(col);
    const list = parent.createEl(`select`, { cls: `mmw-tformat-list`, attr: { "aria-label": t(`Format des nombres de la colonne {0}`, columnLetter(col)) } });
    const entries: [FormatKind, string][] = [[``, t(`Aucun format`)], [`number`, t(`Nombre simple`)], [`euro`, `€`], [`percent`, `%`], [`custom`, t(`Unité libre`)]];
    for (const [value, text] of entries) list.createEl(`option`, { text, attr: { value } });
    list.value = choice.kind;
    list.addEventListener(`change`, () => this.changeFormat(col, { kind: list.value as FormatKind, unit: choice.unit }));
    if (choice.kind !== `custom`) return;
    const unit = parent.createEl(`input`, { cls: `mmw-tformat-unit`, attr: { type: `text`, maxlength: `12`, placeholder: t(`kWh, m²…`), "aria-label": t(`Unité de la colonne {0}`, columnLetter(col)) } });
    unit.value = choice.unit;
    unit.addEventListener(`change`, () => {
      const value = unit.value.trim();
      if (!isValidUnit(value)) {
        this.warning.setText(t(`Cette unité n'est pas acceptée : elle commence par une lettre ou un symbole et ne contient ni | ni accolades.`));
        return;
      }
      this.changeFormat(col, { kind: `custom`, unit: value });
    });
  }

  // Text of a typed cell of data with the format of its column and the separator of thousands of the table.
  private shown(text: string, format: ColumnFormat | undefined): string {
    return format ? reformatCell(text, format, format, this.decimals, currentLang() === `fr`, this.thousands) : separateThousands(text, this.thousands, true);
  }

  // Writes again every typed cell of data (not the formulas) with `change`.
  private rewriteData(col: number | null, change: (cell: string, col: number) => string): void {
    this.content.forEach((row, r) =>
      row.forEach((cell, c) => {
        if (r > 0 && (col === null || c === col) && cell !== undefined && !cell.trim().startsWith(`=`)) row[c] = change(cell, c);
      })
    );
  }

  // Turns the separator of thousands on or off for the whole table.
  private setThousands(on: boolean): void {
    this.thousands = on;
    this.rewriteData(null, (cell, c) => this.shown(cell, formatOf(this.choiceAt(c))));
    this.renderData();
  }

  // Changes the format of a column and writes its numbers again with it.
  private changeFormat(col: number, next: ColumnChoice): void {
    const from = formatOf(this.choiceAt(col));
    if (col >= this.cols) this.totalChoice = next;
    else this.choices[col] = next;
    const to = formatOf(next);
    if (col < this.cols) this.rewriteData(col, (cell) => reformatCell(cell, from, to, this.decimals, currentLang() === `fr`, this.thousands));
    this.renderData();
  }

  // Key of a cell for its colour.
  private keyOf(r: number, c: number): string {
    return `${this.totalRow !== null && r === this.rows ? `T` : r},${this.totalCol !== null && c === this.cols ? `T` : c}`;
  }

  // Colours by the row and the column of the cells shown.
  private shownColors(): Record<string, CellColor> {
    const out: Record<string, CellColor> = {};
    for (const [key, color] of this.colors) {
      const [r, c] = key.split(`,`);
      const row = r === `T` ? (this.totalRow === null ? -1 : this.rows) : Number(r) < this.rows ? Number(r) : -1;
      const col = c === `T` ? (this.totalCol === null ? -1 : this.cols) : Number(c) < this.cols ? Number(c) : -1;
      if (row >= 0 && col >= 0) out[`${row},${col}`] = color;
    }
    return out;
  }

  // A cell of the grid that can be coloured: in the colour mode a click selects it, with Shift the rectangle up to it.
  private pickable(box: HTMLElement, r: number, c: number): void {
    this.boxes.set(`${r},${c}`, box);
    box.addEventListener(`click`, (e) => {
      if (!this.coloring) return;
      e.preventDefault();
      this.pick(r, c, r, c, e.shiftKey);
    });
  }

  // Selects the rectangle from one cell to another, or from the cell where the selection started when `extend` is set.
  private pick(r1: number, c1: number, r2: number, c2: number, extend: boolean): void {
    if (!this.coloring) return;
    if (!extend) this.anchor = [r1, c1];
    const [ar, ac] = this.anchor;
    this.selected.clear();
    for (let r = Math.min(ar, r2); r <= Math.max(ar, r2); r++) {
      for (let c = Math.min(ac, c2); c <= Math.max(ac, c2); c++) this.selected.add(`${r},${c}`);
    }
    this.paint();
  }

  private pickColumn(c: number, extend: boolean): void {
    this.pick(0, c, this.rows - (this.totalRow !== null ? 0 : 1), c, extend);
  }

  private pickRow(r: number, extend: boolean): void {
    this.pick(r, 0, r, this.cols - (this.totalCol !== null ? 0 : 1), extend);
  }

  // Shows the colours of the cells and the selection.
  private paint(): void {
    for (const [at, box] of this.boxes) {
      const [r, c] = at.split(`,`).map(Number);
      const color = this.colors.get(this.keyOf(r, c));
      const text = cellTextColor(color) ?? ``;
      box.style.background = color?.b ?? ``;
      box.querySelectorAll<HTMLElement>(`textarea, .mmw-ttotal, .mmw-tresult`).forEach((el) => (el.style.color = text));
      box.querySelectorAll<HTMLElement>(`textarea`).forEach((el) => (el.style.background = color?.b ?? ``));
      box.toggleClass(`mmw-tsel`, this.selected.has(at));
    }
  }

  // Gives a colour of ground or of text to the selected cells (undefined: takes it away).
  private applyColor(part: `b` | `t`, value: string | undefined): void {
    for (const at of this.selected) {
      const [r, c] = at.split(`,`).map(Number);
      const key = this.keyOf(r, c);
      const next: CellColor = { ...this.colors.get(key), [part]: value };
      if (next.b || next.t) this.colors.set(key, next);
      else this.colors.delete(key);
    }
    this.paint();
  }

  // Puts in bold or in italic (the marks of Markdown) the selected cells that hold a typed text, or takes the mark away when they all have it.
  private toggleMark(kind: `bold` | `italic`): void {
    const cells: { r: number; c: number; bold: boolean; italic: boolean; inner: string }[] = [];
    for (const at of this.selected) {
      const [r, c] = at.split(`,`).map(Number);
      const text = (this.content[r]?.[c] ?? ``).trim();
      if (r >= this.rows || c >= this.cols || text === `` || text.startsWith(`=`)) continue;
      const { mark, inner } = unmarkCell(text);
      cells.push({ r, c, bold: mark.length >= 2, italic: mark.length === 1 || mark.length === 3, inner });
    }
    const all = cells.every((x) => x[kind]);
    for (const x of cells) {
      x[kind] = !all;
      const mark = `*`.repeat((x.bold ? 2 : 0) + (x.italic ? 1 : 0));
      this.content[x.r][x.c] = `${mark}${x.inner}${mark}`;
      const input = this.inputs[x.r]?.[x.c];
      if (input) input.value = this.content[x.r][x.c];
    }
    this.refreshResults();
  }

  // Buttons of the colour mode: colours of the ground, colours of the text, bold, italic and removal of the colours.
  private colorBar(): void {
    const bar = this.dataBox.createDiv({ cls: `mmw-tcolors` });
    bar.createDiv({ cls: `mmw-tcolors-help`, text: t(`Cliquez une cellule, la lettre d'une colonne ou le numéro d'une ligne ; Maj + clic étend la sélection. Choisissez ensuite une couleur.`) });
    const row = (name: string, part: `b` | `t`, swatches: string[]): void => {
      const line = bar.createDiv({ cls: `mmw-tcolors-line` });
      line.createSpan({ text: name, cls: `mmw-tcolors-name` });
      for (const color of swatches) {
        const button = line.createEl(`button`, { cls: `mmw-cswatch`, attr: { type: `button`, "aria-label": `${name} ${color}`, title: color } });
        button.style.background = color;
        button.addEventListener(`click`, () => this.applyColor(part, color));
      }
      const picker = line.createEl(`input`, { cls: `mmw-picker-hidden`, attr: { type: `color` } });
      picker.addEventListener(`change`, () => this.applyColor(part, picker.value));
      line.createEl(`button`, { text: `+`, cls: `mmw-tcolors-more`, attr: { type: `button`, "aria-label": t(`Plus de couleurs`), title: t(`Plus de couleurs`) } }).addEventListener(`click`, () => picker.click());
      line.createEl(`button`, { text: t(`Aucune`), attr: { type: `button` } }).addEventListener(`click`, () => this.applyColor(part, undefined));
    };
    row(t(`Fond`), `b`, GROUND_SWATCHES);
    row(t(`Texte`), `t`, TEXT_SWATCHES);
    const marks = bar.createDiv({ cls: `mmw-tcolors-line` });
    marks.createSpan({ text: t(`Style`), cls: `mmw-tcolors-name` });
    marks.createEl(`button`, { text: t(`Gras`), attr: { type: `button` } }).addEventListener(`click`, () => this.toggleMark(`bold`));
    marks.createEl(`button`, { text: t(`Italique`), attr: { type: `button` } }).addEventListener(`click`, () => this.toggleMark(`italic`));
  }

  // Small button above a column that sorts the rows of data by it.
  private sortButton(parent: HTMLElement, col: number, dir: SortDir): void {
    const label = dir === `asc` ? t(`Trier la colonne par ordre croissant`) : t(`Trier la colonne par ordre décroissant`);
    const button = parent.createEl(`button`, { cls: `mmw-tsort`, text: dir === `asc` ? `▲` : `▼`, attr: { type: `button`, title: label, "aria-label": label } });
    button.addEventListener(`click`, () => this.sortColumn(col, dir));
  }

  // Sorts the rows of data of the window by a column, once: the titles stay first, the formulas follow their rows, and the results of the
  // cells (not their formulas) decide the order.
  private sortColumn(col: number, dir: SortDir): void {
    const fitted = growGrid(fitCells(this.content, this.rows, this.cols), this.totalRow !== null, this.totalCol !== null);
    const done = resolveTable(fitted, this.totalsStyle(), { decimals: this.decimals, comma: currentLang() === `fr` });
    const plan = planSort(done.values, col, dir, this.rows - 1);
    const sorted = sortGrid(this.content, done.values, col, dir, this.rows - 1);
    if (!plan || !sorted) return;
    // The colours move with their rows.
    this.colors = new Map(
      [...this.colors].map(([key, color]) => {
        const [r, c] = key.split(`,`);
        return [r === `T` ? key : `${plan.mapRow(Number(r))},${c}`, color];
      })
    );
    this.selected.clear();
    this.content = sorted;
    this.renderData();
  }

  // List of the functions of a row or of a column of totals, with the current choice selected.
  private totalList(parent: HTMLElement, current: string, set: (fn: string) => void): void {
    const list = parent.createEl(`select`, { cls: `mmw-ttotal-list` });
    for (const choice of totalChoices()) list.createEl(`option`, { text: choice.label, attr: { value: choice.value } });
    list.value = current;
    list.addEventListener(`change`, () => {
      set(list.value);
      this.refreshResults();
    });
  }

  // Style that the row and the column of totals give to the table, for the size chosen.
  private totalsStyle(): TableStyle {
    const style: TableStyle = {};
    const formats: Record<string, ColumnFormat> = {};
    for (let c = 0; c < this.cols + (this.totalCol !== null ? 1 : 0); c++) {
      const format = formatOf(this.choiceAt(c));
      if (format) formats[String(c)] = format;
    }
    style.formats = cleanFormats(formats);
    if (this.thousands) style.thousands = true;
    if (this.totalRow !== null) style.totalRow = { row: this.rows, fn: this.totalRow };
    if (this.totalCol !== null) style.totalCol = { col: this.cols, fn: this.totalCol };
    return style;
  }

  // A field as high as its text, so that a long formula is read in full.
  private grow(input: HTMLTextAreaElement): void {
    input.style.height = `auto`;
    input.style.height = `${input.scrollHeight}px`;
  }

  // Shows under every formula its result, or the error code in red, and the results of the totals, with the decimal separator and the
  // decimals chosen.
  private refreshResults(): void {
    if (this.results.length === 0) return;
    const cells = growGrid(fitCells(this.content, this.rows, this.cols), this.totalRow !== null, this.totalCol !== null);
    const done = resolveTable(cells, this.totalsStyle(), { decimals: this.decimals, comma: currentLang() === `fr` });
    this.results.forEach((line, r) =>
      line.forEach((box, c) => {
        const typed = (this.content[r]?.[c] ?? ``).trim();
        const isFormula = r > 0 && typed.startsWith(`=`);
        const value = isFormula ? done.values[r][c] : ``;
        box.setText(isFormula ? `= ${value}` : ``);
        box.toggleClass(`is-error`, isFormula && value.startsWith(`#`));
      })
    );
    this.totalBoxes.forEach((box, key) => {
      const [r, c] = key.split(`,`).map(Number);
      const value = plainResult(done.values[r]?.[c] ?? ``);
      box.setText(value);
      box.toggleClass(`is-error`, value.startsWith(`#`));
    });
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
      // The row and the column of totals are part of the table written in the note, with empty cells that are calculated there.
      cells: growGrid(fitCells(this.content, this.rows, this.cols), this.totalRow !== null, this.totalCol !== null),
      align: Array.from({ length: this.cols + (this.totalCol !== null ? 1 : 0) }, (_c, i) => (i < this.cols ? this.align[i] ?? `none` : `right`)),
      decimals: this.decimals,
      totalRow: this.totalRow,
      totalCol: this.totalCol,
      formats: this.totalsStyle().formats,
      thousands: this.thousands,
      colors: cleanColors(this.shownColors()),
    };
    this.close();
    this.onSubmit(choice);
  }
}
