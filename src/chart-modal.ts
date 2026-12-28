// Window of the chart editor: type of chart, title, numbers typed or pasted, style (colours, labels, legend, axes), and a live preview. It
// is opened by the Charts module, which gives it the Obsidian module: this file imports Obsidian only for its types.
import type { App } from "obsidian";
import { renderChart } from "./chart/render";
import { baseShape, canCombine, CHART_PALETTES, CHART_TYPES, ChartLine, ChartPalette, ChartSource, ChartSpec, ChartType, clampSize, cleanColor, cleanText, DEFAULT_HEIGHT, DEFAULT_WIDTH, hasAxes, isSliceChart, LEGEND_POSITIONS, LegendPosition, lineText, MAX_CATEGORIES, MAX_DECIMALS, MAX_HEIGHT, MAX_LINES, MAX_SERIES, MAX_WIDTH, MIN_HEIGHT, MIN_WIDTH, parseLine, parseNumber, parseTable, axisOf, seriesColor, SeriesShape, SeriesSide, shapeOf, sideOf, usesRightAxis, ValueMode, VALUE_MODES } from "./chart/spec";
import { readSpreadsheet, Sheet, SpreadsheetError, SPREADSHEET_EXT, tableOfSheet } from "./chart/spreadsheet";
import { appendSvgDocument } from "./dom";
import type { HelpLang } from "./help";
import type { Inflate } from "./zip";

export interface ChartEditorDeps {
  app: App;
  obsidian: typeof import("obsidian");
  lang: HelpLang;
  // Chart to start from (the default chart for a new one), and whether it is the chart of a block that already exists.
  spec: ChartSpec;
  editing: boolean;
  onSubmit: (spec: ChartSpec) => void;
  // Spreadsheet files of the vault (paths), reading of one of them, and the decompression that xlsx and ods files need.
  files: { list(): string[]; read(path: string): Promise<Uint8Array> };
  inflate: Inflate;
}

const TEXTS = {
  title: { fr: `Éditeur de graphiques`, en: `Chart editor` },
  type: { fr: `Type de graphique`, en: `Type of chart` },
  bar: { fr: `Barres`, en: `Bars` },
  line: { fr: `Courbes`, en: `Lines` },
  pie: { fr: `Secteurs`, en: `Pie` },
  area: { fr: `Aires`, en: `Areas` },
  donut: { fr: `Anneau`, en: `Donut` },
  scatter: { fr: `Nuage de points`, en: `Scatter` },
  radar: { fr: `Radar (toile d'araignée)`, en: `Radar (spider web)` },
  xHead: { fr: `Valeur X`, en: `X value` },
  xValue: { fr: `Valeur X`, en: `X value` },
  yValue: { fr: `Valeur Y`, en: `Y value` },
  palette: { fr: `Style de couleurs`, en: `Colour style` },
  chartTitle: { fr: `Titre du graphique (légende de la figure)`, en: `Title of the chart (caption of the figure)` },
  xTitle: { fr: `Titre de l'axe horizontal`, en: `Title of the horizontal axis` },
  yTitle: { fr: `Titre de l'axe vertical`, en: `Title of the vertical axis` },
  valueMode: { fr: `Valeurs affichées`, en: `Values shown` },
  legend: { fr: `Légende`, en: `Legend` },
  grid: { fr: `Afficher la grille`, en: `Show the grid` },
  horizontal: { fr: `Barres horizontales`, en: `Horizontal bars` },
  stacked: { fr: `Barres empilées`, en: `Stacked bars` },
  data: { fr: `Données`, en: `Data` },
  category: { fr: `Catégorie`, en: `Category` },
  sliceHead: { fr: `Secteur`, en: `Slice` },
  valueHead: { fr: `Valeur`, en: `Value` },
  categoryName: { fr: `Nom de la catégorie`, en: `Name of the category` },
  sliceName: { fr: `Nom du secteur`, en: `Name of the slice` },
  seriesName: { fr: `Nom de la série`, en: `Name of the series` },
  datum: { fr: `Donnée`, en: `Data` },
  addRow: { fr: `Ajouter une catégorie`, en: `Add a category` },
  addSlice: { fr: `Ajouter un secteur`, en: `Add a slice` },
  addSeries: { fr: `Ajouter une série`, en: `Add a series` },
  removeRow: { fr: `Retirer cette ligne`, en: `Remove this row` },
  removeSeries: { fr: `Retirer cette série`, en: `Remove this series` },
  colour: { fr: `Couleur`, en: `Colour` },
  importTitle: { fr: `Importer un fichier (CSV, Excel, LibreOffice)`, en: `Import a file (CSV, Excel, LibreOffice)` },
  importHelp: { fr: `Les nombres du fichier sont copiés dans le graphique : le fichier n'est plus nécessaire ensuite. Pour un fichier du coffre, le bouton Actualiser relit le fichier. La première colonne donne les catégories. Cochez « Mon tableau comporte des en-têtes » si la première ligne donne les noms des séries, comme dans Excel. Les fichiers Excel anciens (xls) ne sont pas lus : enregistrez-les en xlsx ou en CSV.`, en: `The numbers of the file are copied into the chart: the file is not needed afterwards. For a file of the vault, the Update button reads the file again. The first column gives the categories, tick "My table has headers" if the first row gives the names of the series, as in Excel. Old Excel files (xls) are not read: save them as xlsx or CSV.` },
  importVault: { fr: `Fichier du coffre…`, en: `File of the vault…` },
  importComputer: { fr: `Fichier de l'ordinateur…`, en: `File of the computer…` },
  importSource: { fr: `Fichier lié : `, en: `Linked file: ` },
  importNone: { fr: `Aucun fichier lié (copie des nombres).`, en: `No linked file (numbers copied).` },
  importSheet: { fr: `Feuille`, en: `Sheet` },
  importRange: { fr: `Plage (facultatif, exemple A1:D10)`, en: `Range (optional, for example A1:D10)` },
  importTranspose: { fr: `Inverser les lignes et les colonnes`, en: `Swap rows and columns` },
  importUpdate: { fr: `Actualiser`, en: `Update` },
  importPick: { fr: `Choisir un fichier du coffre`, en: `Choose a file of the vault` },
  importDone: { fr: `Nombres importés.`, en: `Numbers imported.` },
  importCut: { fr: `Nombres importés. Le graphique garde au plus 200 lignes et 12 séries : le reste a été laissé de côté.`, en: `Numbers imported. A chart keeps at most 200 rows and 12 series: the rest was left out.` },
  importNoTable: { fr: `Aucun tableau lisible dans cette feuille ou cette plage (il faut une colonne de noms et au moins une colonne de nombres).`, en: `No readable table in this sheet or range (a column of names and at least one column of numbers are needed).` },
  importOld: { fr: `Ce format n'est pas lu. Enregistrez le fichier en xlsx, ods ou CSV.`, en: `This format is not read. Save the file as xlsx, ods or CSV.` },
  importEmpty: { fr: `Le fichier est vide.`, en: `The file is empty.` },
  importBad: { fr: `Le fichier n'a pas pu être lu.`, en: `The file could not be read.` },
  importMissing: { fr: `Fichier introuvable dans le coffre.`, en: `File not found in the vault.` },
  headers: { fr: `Mon tableau comporte des en-têtes (noms des séries sur la première ligne)`, en: `My table has headers (names of the series on the first row)` },
  paste: { fr: `Coller des cellules (Excel, LibreOffice, CSV)`, en: `Paste cells (Excel, LibreOffice, CSV)` },
  pasteHelp: { fr: `Copiez des cellules dans votre tableur, collez-les ici : la première colonne donne les catégories. Cochez « Mon tableau comporte des en-têtes » si la première ligne donne les noms des séries, comme dans Excel ; sinon décochez la case et la première ligne est prise pour des données.`, en: `Copy cells in your spreadsheet and paste them here: the first column gives the categories. Tick "My table has headers" if the first row gives the names of the series, as in Excel; otherwise untick the box and the first row is taken as data.` },
  pasteUse: { fr: `Utiliser ces cellules`, en: `Use these cells` },
  pasteBad: { fr: `Ces cellules ne contiennent pas de tableau lisible (il faut une colonne de noms et au moins une colonne de nombres).`, en: `These cells do not hold a readable table (a column of names and at least one column of numbers are needed).` },
  badNumber: { fr: `Ce n'est pas un nombre`, en: `Not a number` },
  insert: { fr: `Insérer`, en: `Insert` },
  replace: { fr: `Enregistrer les modifications`, en: `Save the changes` },
  cancel: { fr: `Annuler`, en: `Cancel` },
  preview: { fr: `Aperçu`, en: `Preview` },
  unit: { fr: `Unité après les nombres (exemple : € ou %)`, en: `Unit after the numbers (for example: € or %)` },
  decimals: { fr: `Décimales`, en: `Decimals` },
  decimalsAuto: { fr: `Automatique`, en: `Automatic` },
  width: { fr: `Largeur du dessin (pixels)`, en: `Width of the drawing (pixels)` },
  height: { fr: `Hauteur du dessin (pixels)`, en: `Height of the drawing (pixels)` },
  sizeHelp: { fr: `Vous pouvez aussi tirer les coins du dessin dans la note : l'écriture ne se déforme pas.`, en: `You can also drag the corners of the drawing in the note: the text is not distorted.` },
  lines: { fr: `Lignes de seuil ou de moyenne (une par ligne)`, en: `Threshold or mean lines (one per line)` },
  axisMin: { fr: `Axe des valeurs : minimum`, en: `Value axis: minimum` },
  axisMax: { fr: `Axe des valeurs : maximum`, en: `Value axis: maximum` },
  axisStep: { fr: `Axe des valeurs : pas des graduations`, en: `Value axis: step of the graduations` },
  xAxisMin: { fr: `Axe horizontal : minimum`, en: `Horizontal axis: minimum` },
  xAxisMax: { fr: `Axe horizontal : maximum`, en: `Horizontal axis: maximum` },
  xAxisStep: { fr: `Axe horizontal : pas des graduations`, en: `Horizontal axis: step of the graduations` },
  axisHelp: { fr: `Laissez vide pour un réglage automatique. Une donnée qui dépasse le minimum ou le maximum est coupée au bord du graphique, comme dans un tableur.`, en: `Leave empty for an automatic setting. A value beyond the minimum or the maximum is cut at the edge of the chart, as in a spreadsheet.` },
  seriesShape: { fr: `Forme de la série`, en: `Shape of the series` },
  seriesSide: { fr: `Axe que suit la série`, en: `Axis that the series follows` },
  shapeBar: { fr: `Barres`, en: `Bars` },
  shapeLine: { fr: `Courbe`, en: `Line` },
  shapeArea: { fr: `Aire`, en: `Area` },
  sideLeft: { fr: `Axe de gauche`, en: `Left axis` },
  sideRight: { fr: `Axe de droite`, en: `Right axis` },
  comboHelp: { fr: `Chaque série peut être dessinée en barres, en courbe ou en aire. Elle suit l'axe de gauche ou celui de droite (les barres suivent toujours l'axe de gauche). Les lignes de seuil et de moyenne suivent l'axe de gauche.`, en: `Each series can be drawn as bars, as a line or as an area. It follows the left axis or the right one (bars always follow the left axis). Threshold and mean lines follow the left axis.` },
  y2Title: { fr: `Titre de l'axe de droite`, en: `Title of the right axis` },
  y2Unit: { fr: `Axe de droite : unité après les nombres`, en: `Right axis: unit after the numbers` },
  y2Min: { fr: `Axe de droite : minimum`, en: `Right axis: minimum` },
  y2Max: { fr: `Axe de droite : maximum`, en: `Right axis: maximum` },
  y2Step: { fr: `Axe de droite : pas des graduations`, en: `Right axis: step of the graduations` },
  linesHelp: { fr: `Écrivez une valeur puis, si vous le souhaitez, un nom après une barre verticale, par exemple 50 | Objectif. Le mot moyenne trace la moyenne des données, par exemple moyenne | Moyenne 2024.`, en: `Write a value then, if you wish, a name after a vertical bar, for example 50 | Target. The word mean draws the mean of the data, for example mean | Mean 2024.` },
} as const;

type TextId = keyof typeof TEXTS;

const PALETTE_NAMES: Record<ChartPalette, { fr: string; en: string }> = {
  default: { fr: `Défaut`, en: `Default` },
  acid: { fr: `Acide`, en: `Acid` },
  pastel: { fr: `Pastel`, en: `Pastel` },
  blue: { fr: `Camaïeu de bleus`, en: `Shades of blue` },
  red: { fr: `Camaïeu de rouges`, en: `Shades of red` },
  green: { fr: `Camaïeu de verts`, en: `Shades of green` },
  gray: { fr: `Noir et blanc (gris et hachures)`, en: `Black and white (greys and hatching)` },
};

const VALUE_NAMES: Record<ValueMode, { fr: string; en: string }> = {
  none: { fr: `Aucune`, en: `None` },
  value: { fr: `Données`, en: `Data` },
  percent: { fr: `Pourcentages`, en: `Percentages` },
  both: { fr: `Données et pourcentages`, en: `Data and percentages` },
};

const LEGEND_NAMES: Record<LegendPosition, { fr: string; en: string }> = {
  top: { fr: `Dessus`, en: `Above` },
  bottom: { fr: `Dessous`, en: `Below` },
  left: { fr: `À gauche`, en: `At the left` },
  right: { fr: `À droite`, en: `At the right` },
  none: { fr: `Pas de légende`, en: `No legend` },
};

interface State {
  type: ChartType;
  title: string;
  xTitle: string;
  yTitle: string;
  horizontal: boolean;
  stacked: boolean;
  valueMode: ValueMode;
  legend: LegendPosition;
  palette: ChartPalette;
  showGrid: boolean;
  categories: string[];
  names: string[];
  // Text of the cells, row by row (what has been typed, so that a number being typed is never rewritten).
  cells: string[][];
  colors: string[];
  source: ChartSource | null;
  width: string;
  height: string;
  unit: string;
  // Empty text: automatic.
  decimals: string;
  // One threshold line per line of text.
  lines: string;
  // Text of the bounds and step of the axes (empty text: automatic).
  axisMin: string;
  axisMax: string;
  axisStep: string;
  xMin: string;
  xMax: string;
  xStep: string;
  // Shape and axis of each series (an empty shape follows the type of the chart), and the right axis.
  shapes: string[];
  sides: SeriesSide[];
  y2Title: string;
  y2Unit: string;
  y2Min: string;
  y2Max: string;
  y2Step: string;
}

function fromSpec(spec: ChartSpec): State {
  return {
    type: spec.type,
    title: spec.title,
    xTitle: spec.xTitle,
    yTitle: spec.yTitle,
    horizontal: spec.horizontal,
    stacked: spec.stacked,
    valueMode: spec.valueMode,
    legend: spec.legend,
    palette: spec.palette,
    showGrid: spec.showGrid,
    categories: [...spec.categories],
    names: spec.series.map((s) => s.name),
    cells: spec.categories.map((_c, i) => spec.series.map((s) => (s.values[i] === null || s.values[i] === undefined ? `` : String(s.values[i])))),
    colors: [...spec.colors],
    source: spec.source ? { ...spec.source } : null,
    width: String(spec.width),
    height: String(spec.height),
    unit: spec.unit,
    decimals: spec.decimals === null ? `` : String(spec.decimals),
    lines: spec.lines.map(lineText).join(`\n`),
    axisMin: spec.axis.min === null ? `` : String(spec.axis.min),
    axisMax: spec.axis.max === null ? `` : String(spec.axis.max),
    axisStep: spec.axis.step === null ? `` : String(spec.axis.step),
    xMin: spec.xAxis.min === null ? `` : String(spec.xAxis.min),
    xMax: spec.xAxis.max === null ? `` : String(spec.xAxis.max),
    xStep: spec.xAxis.step === null ? `` : String(spec.xAxis.step),
    shapes: spec.series.map((s) => s.shape ?? ``),
    sides: spec.series.map((s) => s.side ?? `left`),
    y2Title: spec.y2Title,
    y2Unit: spec.y2Unit,
    y2Min: spec.axis2.min === null ? `` : String(spec.axis2.min),
    y2Max: spec.axis2.max === null ? `` : String(spec.axis2.max),
    y2Step: spec.axis2.step === null ? `` : String(spec.axis2.step),
  };
}

function toSpec(st: State): ChartSpec {
  return {
    type: st.type,
    title: st.title,
    xTitle: st.xTitle,
    yTitle: st.yTitle,
    horizontal: st.horizontal,
    stacked: st.stacked,
    valueMode: st.valueMode,
    legend: st.legend,
    palette: st.palette,
    showGrid: st.showGrid,
    categories: [...st.categories],
    series: st.names.map((name, s) => ({
      name,
      values: st.categories.map((_c, i) => {
        const n = parseNumber(st.cells[i]?.[s] ?? ``);
        return n === null || Number.isNaN(n) ? null : n;
      }),
      ...(st.shapes[s] === `bar` || st.shapes[s] === `line` || st.shapes[s] === `area` ? { shape: st.shapes[s] as SeriesShape } : {}),
      ...(st.sides[s] === `right` ? { side: `right` as SeriesSide } : {}),
    })),
    colors: [...st.colors],
    width: clampSize(Number(st.width), MIN_WIDTH, MAX_WIDTH, DEFAULT_WIDTH),
    height: clampSize(Number(st.height), MIN_HEIGHT, MAX_HEIGHT, DEFAULT_HEIGHT),
    unit: cleanText(st.unit).slice(0, 12),
    decimals: st.decimals === `` ? null : Math.min(MAX_DECIMALS, Math.max(0, Number(st.decimals) || 0)),
    lines: st.lines
      .split(`\n`)
      .map(parseLine)
      .filter((l): l is ChartLine => l !== null)
      .slice(0, MAX_LINES),
    axis: axisOf(st.axisMin, st.axisMax, st.axisStep),
    xAxis: axisOf(st.xMin, st.xMax, st.xStep),
    y2Title: cleanText(st.y2Title),
    y2Unit: cleanText(st.y2Unit).slice(0, 12),
    axis2: axisOf(st.y2Min, st.y2Max, st.y2Step),
    ...(st.source ? { source: { ...st.source } } : {}),
  };
}

export function openChartEditor(deps: ChartEditorDeps): void {
  const { Modal } = deps.obsidian;
  const lang = deps.lang;
  const tr = (id: TextId): string => TEXTS[id][lang];
  const decimal: `,` | `.` = lang === `fr` ? `,` : `.`;

  class ChartModal extends Modal {
    private st: State = fromSpec(deps.spec);
    private preview!: HTMLElement;
    private tableBox!: HTMLElement;
    private optionsBox!: HTMLElement;
    private timer = 0;
    // Sheets of the file read last (to change the sheet, the range or the swap without reading the file again).
    private sheets: Sheet[] = [];
    private importBox!: HTMLDetailsElement;
    // The first row of an imported sheet holds the names of the series (checked, as in Excel, unless the block says otherwise).
    private importHeader = deps.spec.source?.header ?? true;

    onOpen(): void {
      this.titleEl.setText(tr(`title`));
      this.modalEl.addClass(`mmw-chartmodal`);
      const body = this.contentEl.createDiv({ cls: `mmw-chart-layout` });
      const left = body.createDiv({ cls: `mmw-chart-left` });
      const right = body.createDiv({ cls: `mmw-chart-right` });
      right.createEl(`h4`, { text: tr(`preview`) });
      this.preview = right.createDiv({ cls: `mmw-chart-preview` });

      // Type of chart: the options and the table follow it.
      this.select(left, `type`, CHART_TYPES.map((id) => [id, tr(id)]), this.st.type, (v) => {
        this.st.type = v as ChartType;
        this.renderOptions();
        this.renderTable();
      });

      // Colour style: choosing one gives its colours back to every series or slice.
      this.select(left, `palette`, CHART_PALETTES.map((id) => [id, PALETTE_NAMES[id][lang]]), this.st.palette, (v) => {
        this.st.palette = v as ChartPalette;
        this.st.colors = [];
        this.renderTable();
      });

      // Titles.
      this.textField(left, `chartTitle`, this.st.title, (v) => (this.st.title = v));
      this.optionsBox = left.createDiv({ cls: `mmw-chart-options` });
      this.renderOptions();

      // Numbers.
      left.createEl(`h4`, { text: tr(`data`) });
      this.tableBox = left.createDiv({ cls: `mmw-chart-table` });
      this.renderTable();
      this.importBox = left.createEl(`details`, { cls: `mmw-chart-paste` });
      this.importBox.open = this.st.source !== null;
      this.renderImport();
      this.pasteBox(left);

      // Buttons.
      const actions = this.contentEl.createDiv({ cls: `mmw-dlg-actions` });
      const cancel = actions.createEl(`button`, { cls: `mmw-dlg-btn`, text: tr(`cancel`), attr: { type: `button` } });
      cancel.addEventListener(`click`, () => this.close());
      const ok = actions.createEl(`button`, { cls: `mmw-dlg-btn mod-cta`, text: deps.editing ? tr(`replace`) : tr(`insert`), attr: { type: `button` } });
      ok.addEventListener(`click`, () => {
        const spec = toSpec(this.st);
        this.close();
        deps.onSubmit(spec);
      });
      this.refresh();
    }

    private select(parent: HTMLElement, id: TextId, choices: [string, string][], value: string, set: (v: string) => void): void {
      const row = parent.createDiv({ cls: `mmw-chart-row` });
      row.createEl(`span`, { cls: `mmw-chart-label`, text: tr(id) });
      const select = row.createEl(`select`, { cls: `dropdown mmw-chart-input` });
      for (const [key, name] of choices) select.createEl(`option`, { attr: { value: key }, text: name });
      select.value = value;
      select.addEventListener(`change`, () => {
        set(select.value);
        this.refresh();
      });
    }

    private textField(parent: HTMLElement, id: TextId, value: string, set: (v: string) => void): HTMLInputElement {
      const row = parent.createDiv({ cls: `mmw-chart-row` });
      row.createEl(`span`, { cls: `mmw-chart-label`, text: tr(id) });
      const input = row.createEl(`input`, { cls: `mmw-chart-input`, attr: { type: `text`, maxlength: `120` } });
      input.value = value;
      input.addEventListener(`input`, () => {
        set(input.value);
        this.refresh();
      });
      return input;
    }

    private numberField(parent: HTMLElement, id: TextId, value: string, set: (v: string) => void): void {
      const row = parent.createDiv({ cls: `mmw-chart-row` });
      row.createEl(`span`, { cls: `mmw-chart-label`, text: tr(id) });
      const input = row.createEl(`input`, { cls: `mmw-chart-input`, attr: { type: `text`, inputmode: `numeric`, maxlength: `5` } });
      input.value = value;
      input.addEventListener(`input`, () => {
        set(input.value);
        this.refresh();
      });
    }

    // A field for a bound or a step of an axis: any number, with a decimal comma or point; empty is automatic.
    private axisField(parent: HTMLElement, id: TextId, value: string, set: (v: string) => void): void {
      const row = parent.createDiv({ cls: `mmw-chart-row` });
      row.createEl(`span`, { cls: `mmw-chart-label`, text: tr(id) });
      const input = row.createEl(`input`, { cls: `mmw-chart-input`, attr: { type: `text`, inputmode: `decimal`, maxlength: `12`, placeholder: tr(`decimalsAuto`) } });
      input.value = value;
      input.addEventListener(`input`, () => {
        set(input.value);
        this.refresh();
      });
    }

    private check(parent: HTMLElement, id: TextId, value: boolean, set: (v: boolean) => void): void {
      const label = parent.createEl(`label`, { cls: `mmw-chart-check` });
      const box = label.createEl(`input`, { attr: { type: `checkbox` } });
      box.checked = value;
      label.createEl(`span`, { text: tr(id) });
      box.addEventListener(`change`, () => {
        set(box.checked);
        this.refresh();
      });
    }

    // Options that depend on the type of chart.
    private renderOptions(): void {
      const box = this.optionsBox;
      box.empty();
      if (hasAxes(this.st.type)) {
        this.textField(box, `xTitle`, this.st.xTitle, (v) => (this.st.xTitle = v));
        this.textField(box, `yTitle`, this.st.yTitle, (v) => (this.st.yTitle = v));
      }
      this.select(box, `valueMode`, VALUE_MODES.map((id) => [id, VALUE_NAMES[id][lang]]), this.st.valueMode, (v) => (this.st.valueMode = v as ValueMode));
      this.textField(box, `unit`, this.st.unit, (v) => (this.st.unit = v));
      this.select(box, `decimals`, [[``, tr(`decimalsAuto`)], ...[0, 1, 2, 3, 4].map((d): [string, string] => [String(d), String(d)])], this.st.decimals, (v) => (this.st.decimals = v));
      this.numberField(box, `width`, this.st.width, (v) => (this.st.width = v));
      this.numberField(box, `height`, this.st.height, (v) => (this.st.height = v));
      box.createDiv({ cls: `mmw-chart-help`, text: tr(`sizeHelp`) });
      if (hasAxes(this.st.type)) {
        const row = box.createDiv({ cls: `mmw-chart-row mmw-chart-rowtop` });
        row.createEl(`span`, { cls: `mmw-chart-label`, text: tr(`lines`) });
        const area = row.createEl(`textarea`, { cls: `mmw-chart-input`, attr: { rows: `3`, placeholder: `50 | ${lang === `fr` ? `Objectif` : `Target`}` } });
        area.value = this.st.lines;
        area.addEventListener(`input`, () => {
          this.st.lines = area.value;
          this.refresh();
        });
        box.createDiv({ cls: `mmw-chart-help`, text: tr(`linesHelp`) });
      }
      if (hasAxes(this.st.type) || this.st.type === `scatter` || this.st.type === `radar`) {
        this.axisField(box, `axisMin`, this.st.axisMin, (v) => (this.st.axisMin = v));
        this.axisField(box, `axisMax`, this.st.axisMax, (v) => (this.st.axisMax = v));
        this.axisField(box, `axisStep`, this.st.axisStep, (v) => (this.st.axisStep = v));
        if (this.st.type === `scatter`) {
          this.axisField(box, `xAxisMin`, this.st.xMin, (v) => (this.st.xMin = v));
          this.axisField(box, `xAxisMax`, this.st.xMax, (v) => (this.st.xMax = v));
          this.axisField(box, `xAxisStep`, this.st.xStep, (v) => (this.st.xStep = v));
        }
        box.createDiv({ cls: `mmw-chart-help`, text: tr(`axisHelp`) });
      }
      // Right axis: only when a series follows it.
      if (usesRightAxis(toSpec(this.st))) {
        this.textField(box, `y2Title`, this.st.y2Title, (v) => (this.st.y2Title = v));
        this.textField(box, `y2Unit`, this.st.y2Unit, (v) => (this.st.y2Unit = v));
        this.axisField(box, `y2Min`, this.st.y2Min, (v) => (this.st.y2Min = v));
        this.axisField(box, `y2Max`, this.st.y2Max, (v) => (this.st.y2Max = v));
        this.axisField(box, `y2Step`, this.st.y2Step, (v) => (this.st.y2Step = v));
      }
      this.select(box, `legend`, LEGEND_POSITIONS.map((id) => [id, LEGEND_NAMES[id][lang]]), this.st.legend, (v) => (this.st.legend = v as LegendPosition));
      const checks = box.createDiv({ cls: `mmw-chart-checks` });
      if (hasAxes(this.st.type) || this.st.type === `radar`) this.check(checks, `grid`, this.st.showGrid, (v) => (this.st.showGrid = v));
      if (this.st.type === `bar`) this.check(checks, `horizontal`, this.st.horizontal, (v) => (this.st.horizontal = v));
      const spec = toSpec(this.st);
      if (this.st.type === `bar` || this.st.type === `area` || (canCombine(spec) && spec.series.some((_s, i) => shapeOf(spec, i) !== `line`))) this.check(checks, `stacked`, this.st.stacked, (v) => (this.st.stacked = v));
    }

    // Shape and axis of one series, under its name: the shape shown is the one drawn (the type of the chart unless another was chosen), and the
    // axis is only offered for a line or an area, since bars always follow the left axis.
    private seriesChoices(parent: HTMLElement, index: number): void {
      const spec = toSpec(this.st);
      const row = parent.createDiv({ cls: `mmw-chart-cell mmw-chart-choices` });
      const shape = row.createEl(`select`, { cls: `dropdown mmw-chart-mini`, attr: { title: tr(`seriesShape`) } });
      const names: [SeriesShape, TextId][] = [[`bar`, `shapeBar`], [`line`, `shapeLine`], [`area`, `shapeArea`]];
      for (const [key, id] of names) shape.createEl(`option`, { attr: { value: key }, text: tr(id) });
      const current = shapeOf(spec, index);
      shape.value = current;
      shape.addEventListener(`change`, () => {
        // The shape of the type of the chart is not stored: the series follows the type when it changes.
        this.st.shapes[index] = shape.value === baseShape(this.st.type) ? `` : shape.value;
        this.renderTable();
        this.renderOptions();
        this.refresh();
      });
      if (current === `bar`) return;
      const side = row.createEl(`select`, { cls: `dropdown mmw-chart-mini`, attr: { title: tr(`seriesSide`) } });
      side.createEl(`option`, { attr: { value: `left` }, text: tr(`sideLeft`) });
      side.createEl(`option`, { attr: { value: `right` }, text: tr(`sideRight`) });
      side.value = sideOf(spec, index);
      side.addEventListener(`change`, () => {
        this.st.sides[index] = side.value === `right` ? `right` : `left`;
        this.renderOptions();
        this.refresh();
      });
    }

    // Round colour button of a series or a slice. The black and white style has hatched fills: no colour to choose.
    private colorInput(parent: HTMLElement, index: number, count: number): void {
      if (this.st.palette === `gray`) return;
      const input = parent.createEl(`input`, { cls: `mmw-chart-color`, attr: { type: `color`, title: tr(`colour`) } });
      input.value = seriesColor(toSpec(this.st), index, count);
      input.addEventListener(`input`, () => {
        const c = cleanColor(input.value);
        while (this.st.colors.length <= index) this.st.colors.push(``);
        this.st.colors[index] = c ?? ``;
        this.refresh();
      });
    }

    // The table of numbers: names of the series in the first row (with their colours), one row per category.
    private renderTable(): void {
      const box = this.tableBox;
      box.empty();
      const pie = isSliceChart(this.st.type);
      const scatter = this.st.type === `scatter`;
      const seriesShown = pie ? 1 : this.st.names.length;
      const colorCount = pie ? this.st.categories.length : this.st.names.length;
      const combine = canCombine(toSpec(this.st));
      // Only the table scrolls sideways: the help text and the buttons under it keep their place.
      const table = box.createDiv({ cls: `mmw-chart-scroll` }).createEl(`table`, { cls: `mmw-chart-grid` });
      const head = table.createEl(`thead`).createEl(`tr`);
      head.createEl(`th`, { text: tr(pie ? `sliceHead` : scatter ? `xHead` : `category`) });
      if (pie) head.createEl(`th`, { text: tr(`valueHead`) });
      else {
        for (let s = 0; s < seriesShown; s++) {
          const th = head.createEl(`th`, { cls: `mmw-chart-seriescol` });
          const line = th.createDiv({ cls: `mmw-chart-cell` });
          this.colorInput(line, s, colorCount);
          const name = line.createEl(`input`, { cls: `mmw-chart-input`, attr: { type: `text`, placeholder: tr(`seriesName`), maxlength: `120` } });
          name.value = this.st.names[s] ?? ``;
          name.addEventListener(`input`, () => {
            this.st.names[s] = name.value;
            this.refresh();
          });
          if (this.st.names.length > 1) {
            const x = line.createEl(`button`, { cls: `mmw-chart-x`, text: `×`, attr: { type: `button`, title: tr(`removeSeries`) } });
            x.addEventListener(`click`, () => {
              this.st.names.splice(s, 1);
              this.st.colors.splice(s, 1);
              this.st.shapes.splice(s, 1);
              this.st.sides.splice(s, 1);
              for (const row of this.st.cells) row.splice(s, 1);
              this.renderTable();
              this.renderOptions();
              this.refresh();
            });
          }
          if (combine) this.seriesChoices(th, s);
        }
        // A plus sign at the end of the header adds a series.
        const plusCell = head.createEl(`th`);
        if (this.st.names.length < MAX_SERIES) {
          const plus = plusCell.createEl(`button`, { cls: `mmw-chart-plus`, text: `+`, attr: { type: `button`, title: tr(`addSeries`) } });
          plus.addEventListener(`click`, () => {
            this.st.names.push(``);
            this.st.shapes.push(``);
            this.st.sides.push(`left`);
            for (const row of this.st.cells) row.push(``);
            this.renderTable();
            this.refresh();
          });
        }
      }
      if (pie) head.createEl(`th`);
      const bodyEl = table.createEl(`tbody`);
      this.st.categories.forEach((cat, i) => {
        const tr1 = bodyEl.createEl(`tr`);
        const first = tr1.createEl(`td`).createDiv({ cls: `mmw-chart-cell` });
        if (pie) this.colorInput(first, i, colorCount);
        const catInput = first.createEl(`input`, { cls: `mmw-chart-input`, attr: { type: `text`, placeholder: tr(pie ? `sliceName` : scatter ? `xValue` : `categoryName`), maxlength: `120` } });
        catInput.value = cat;
        catInput.addEventListener(`input`, () => {
          this.st.categories[i] = catInput.value;
          this.refresh();
        });
        for (let s = 0; s < seriesShown; s++) {
          const cell = tr1.createEl(`td`).createEl(`input`, { cls: `mmw-chart-input mmw-chart-number`, attr: { type: `text`, inputmode: `decimal`, placeholder: tr(scatter ? `yValue` : `datum`) } });
          cell.value = this.st.cells[i]?.[s] ?? ``;
          const check = (): void => {
            const n = parseNumber(cell.value);
            cell.toggleClass(`mmw-chart-bad`, n !== null && Number.isNaN(n));
            cell.title = n !== null && Number.isNaN(n) ? tr(`badNumber`) : ``;
          };
          check();
          cell.addEventListener(`input`, () => {
            if (!this.st.cells[i]) this.st.cells[i] = [];
            this.st.cells[i][s] = cell.value;
            check();
            this.refresh();
          });
        }
        const del = tr1.createEl(`td`);
        if (this.st.categories.length > 1) {
          const x = del.createEl(`button`, { cls: `mmw-chart-x`, text: `×`, attr: { type: `button`, title: tr(`removeRow`) } });
          x.addEventListener(`click`, () => {
            this.st.categories.splice(i, 1);
            this.st.cells.splice(i, 1);
            this.st.colors = this.st.colors.filter((_c, k) => !pie || k !== i);
            this.renderTable();
            this.refresh();
          });
        }
      });
      if (combine) box.createDiv({ cls: `mmw-chart-help`, text: tr(`comboHelp`) });
      // A plus sign under the rows adds a category (a slice for a pie chart).
      if (this.st.categories.length < MAX_CATEGORIES) {
        const plus = box.createEl(`button`, { cls: `mmw-chart-plus`, text: `+`, attr: { type: `button`, title: tr(pie ? `addSlice` : `addRow`) } });
        plus.addEventListener(`click`, () => {
          this.st.categories.push(``);
          this.st.cells.push(this.st.names.map(() => ``));
          this.renderTable();
          this.refresh();
        });
      }
    }

    // Import of a spreadsheet file: choice of the file, sheet, range, swap, and the Update button for a linked file of the vault.
    private renderImport(): void {
      const box = this.importBox;
      box.empty();
      box.createEl(`summary`, { text: tr(`importTitle`) });
      box.createEl(`p`, { cls: `mmw-chart-hint`, text: tr(`importHelp`) });
      const headerChecks = box.createDiv({ cls: `mmw-chart-checks` });
      this.check(headerChecks, `headers`, this.importHeader, (v) => {
        this.importHeader = v;
        if (this.st.source) this.st.source.header = v;
        if (this.sheets.length > 0) this.applySheets();
      });
      const buttons = box.createDiv({ cls: `mmw-chart-tableactions` });
      const vault = buttons.createEl(`button`, { cls: `mmw-dlg-btn`, text: tr(`importVault`), attr: { type: `button` } });
      vault.addEventListener(`click`, () => this.pickVaultFile());
      const computer = buttons.createEl(`button`, { cls: `mmw-dlg-btn`, text: tr(`importComputer`), attr: { type: `button` } });
      computer.addEventListener(`click`, () => this.pickComputerFile());
      const source = this.st.source;
      box.createEl(`p`, { cls: `mmw-chart-hint`, text: source ? `${tr(`importSource`)}${source.path}` : tr(`importNone`) });
      if (source) {
        if (this.sheets.length > 1) {
          const row = box.createDiv({ cls: `mmw-chart-row` });
          row.createEl(`span`, { cls: `mmw-chart-label`, text: tr(`importSheet`) });
          const select = row.createEl(`select`, { cls: `dropdown mmw-chart-input` });
          for (const sheet of this.sheets) select.createEl(`option`, { attr: { value: sheet.name }, text: sheet.name });
          select.value = this.sheets.some((x) => x.name === source.sheet) ? source.sheet : this.sheets[0].name;
          select.addEventListener(`change`, () => {
            source.sheet = select.value;
            this.applySheets();
          });
        }
        const range = box.createDiv({ cls: `mmw-chart-row` });
        range.createEl(`span`, { cls: `mmw-chart-label`, text: tr(`importRange`) });
        const rangeInput = range.createEl(`input`, { cls: `mmw-chart-input`, attr: { type: `text`, placeholder: `A1:D10` } });
        rangeInput.value = source.range;
        rangeInput.addEventListener(`change`, () => {
          source.range = rangeInput.value.trim();
          this.applySheets();
        });
        const checks = box.createDiv({ cls: `mmw-chart-checks` });
        this.check(checks, `importTranspose`, source.transpose, (v) => {
          source.transpose = v;
          this.applySheets();
        });
        const update = box.createEl(`button`, { cls: `mmw-dlg-btn mod-cta`, text: tr(`importUpdate`), attr: { type: `button` } });
        update.addEventListener(`click`, () => void this.updateFromVault());
      }
      this.importMessage = box.createEl(`p`, { cls: `mmw-chart-hint` });
    }

    private importMessage: HTMLElement | null = null;

    private say(text: string): void {
      this.importMessage?.setText(text);
    }

    private pickVaultFile(): void {
      const { FuzzySuggestModal } = deps.obsidian;
      const paths = deps.files.list();
      const choose = (item: string): void => void this.importVaultFile(item);
      class Picker extends FuzzySuggestModal<string> {
        getItems(): string[] {
          return paths;
        }
        getItemText(item: string): string {
          return item;
        }
        onChooseItem(item: string): void {
          choose(item);
        }
      }
      const picker = new Picker(deps.app);
      picker.setPlaceholder(tr(`importPick`));
      picker.open();
    }

    private pickComputerFile(): void {
      const input = createEl(`input`, { attr: { type: `file`, accept: `.csv,.tsv,.txt,.xlsx,.ods` } });
      input.addEventListener(`change`, () => {
        const file = input.files?.[0];
        if (file && SPREADSHEET_EXT.test(file.name)) void file.arrayBuffer().then((buffer) => this.importBytes(file.name, new Uint8Array(buffer), null));
      });
      input.click();
    }

    private async importVaultFile(path: string): Promise<void> {
      let bytes: Uint8Array;
      try {
        bytes = await deps.files.read(path);
      } catch {
        this.say(tr(`importMissing`));
        return;
      }
      await this.importBytes(path, bytes, path);
    }

    // Reads the file of the link again and replaces the numbers.
    private async updateFromVault(): Promise<void> {
      if (this.st.source) await this.importVaultFile(this.st.source.path);
    }

    // Reads a file and puts its numbers in the chart. A file of the vault stays linked (path, sheet, range) to be read again.
    private async importBytes(name: string, bytes: Uint8Array, vaultPath: string | null): Promise<void> {
      try {
        this.sheets = await readSpreadsheet(name, bytes, deps.inflate);
      } catch (e) {
        const code = e instanceof SpreadsheetError ? e.code : `unreadable`;
        this.say(tr(code === `unsupported` ? `importOld` : code === `empty` ? `importEmpty` : `importBad`));
        return;
      }
      const previous = this.st.source;
      this.st.source = vaultPath ? { path: vaultPath, sheet: previous && previous.path === vaultPath ? previous.sheet : this.sheets[0].name, range: previous && previous.path === vaultPath ? previous.range : ``, transpose: previous && previous.path === vaultPath ? previous.transpose : false, header: this.importHeader } : null;
      this.renderImport();
      this.applySheets();
    }

    // The numbers of the chosen sheet and range replace the table of the chart.
    private applySheets(): void {
      const source = this.st.source;
      const sheet = this.sheets.find((x) => x.name === source?.sheet) ?? this.sheets[0];
      if (!sheet) return;
      const table = tableOfSheet(sheet.rows, { range: source?.range ?? ``, transpose: source?.transpose ?? false, header: this.importHeader });
      if (!table) {
        this.say(tr(`importNoTable`));
        return;
      }
      this.st.categories = table.categories;
      this.st.names = table.series.map((x) => x.name);
      this.st.cells = table.categories.map((_c, i) => table.series.map((x) => (x.values[i] === null || x.values[i] === undefined ? `` : String(x.values[i]).replace(`.`, decimal))));
      this.alignSeriesChoices();
      this.renderTable();
      this.renderOptions();
      this.refresh();
      this.say(table.truncated ? tr(`importCut`) : tr(`importDone`));
    }

    // Cells copied from a spreadsheet replace the numbers.
    private pasteBox(parent: HTMLElement): void {
      const details = parent.createEl(`details`, { cls: `mmw-chart-paste` });
      details.createEl(`summary`, { text: tr(`paste`) });
      details.createEl(`p`, { cls: `mmw-chart-hint`, text: tr(`pasteHelp`) });
      const area = details.createEl(`textarea`, { cls: `mmw-chart-area`, attr: { rows: `5` } });
      const headerLabel = details.createEl(`label`, { cls: `mmw-chart-check` });
      const headerBox = headerLabel.createEl(`input`, { attr: { type: `checkbox` } });
      headerBox.checked = true;
      headerLabel.createEl(`span`, { text: tr(`headers`) });
      const message = details.createEl(`p`, { cls: `mmw-chart-hint` });
      const use = details.createEl(`button`, { cls: `mmw-dlg-btn`, text: tr(`pasteUse`), attr: { type: `button` } });
      use.addEventListener(`click`, () => {
        const table = parseTable(area.value, { header: headerBox.checked });
        if (!table) {
          message.setText(tr(`pasteBad`));
          return;
        }
        message.setText(``);
        this.st.categories = table.categories;
        this.st.names = table.series.map((s) => s.name);
        this.st.cells = table.categories.map((_c, i) => table.series.map((s) => (s.values[i] === null || s.values[i] === undefined ? `` : String(s.values[i]).replace(`.`, decimal))));
        this.st.colors = [];
        this.alignSeriesChoices();
        this.renderTable();
        this.renderOptions();
        this.refresh();
      });
    }

    // The shapes and axes follow the series by their rank: kept when new numbers replace the old ones, and completed or cut to the new count.
    private alignSeriesChoices(): void {
      this.st.shapes = this.st.names.map((_n, i) => this.st.shapes[i] ?? ``);
      this.st.sides = this.st.names.map((_n, i) => this.st.sides[i] ?? `left`);
    }

    // Redraws the preview a moment after the last change.
    private refresh(): void {
      window.clearTimeout(this.timer);
      this.timer = window.setTimeout(() => {
        this.preview.empty();
        appendSvgDocument(this.preview, renderChart(toSpec(this.st), { decimal }));
      }, 60);
    }

    onClose(): void {
      window.clearTimeout(this.timer);
      this.contentEl.empty();
    }
  }

  new ChartModal(deps.app).open();
}
