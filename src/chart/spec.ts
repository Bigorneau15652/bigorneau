// Charts written in a note: the model of a chart, and its text form. A chart lives in the note as a fenced block named
// bigorneau-chart, with a few `key: value` lines then the numbers as a small table. This file does not depend on Obsidian.

export type ChartType = `bar` | `line` | `area` | `pie` | `donut` | `scatter` | `radar`;

export const CHART_TYPES: ChartType[] = [`bar`, `line`, `area`, `pie`, `donut`, `scatter`, `radar`];

// Charts made of slices (one colour per category, only the first series is drawn).
export function isSliceChart(type: ChartType): boolean {
  return type === `pie` || type === `donut`;
}

// Charts drawn on a horizontal and a vertical axis.
export function hasAxes(type: ChartType): boolean {
  return type === `bar` || type === `line` || type === `area` || type === `scatter`;
}

// Name of the fenced block that holds a chart.
export const CHART_LANG = `bigorneau-chart`;

export const MAX_SERIES = 12;
export const MAX_CATEGORIES = 200;
export const MAX_TEXT = 120;

// Styles of colours of a chart.
export type ChartPalette = `default` | `acid` | `pastel` | `blue` | `red` | `green` | `gray`;

export const CHART_PALETTES: ChartPalette[] = [`default`, `acid`, `pastel`, `blue`, `red`, `green`, `gray`];

// Where the legend stands, or no legend.
export type LegendPosition = `bottom` | `top` | `left` | `right` | `none`;

export const LEGEND_POSITIONS: LegendPosition[] = [`bottom`, `top`, `left`, `right`, `none`];

// What is written on the bars, the points and the slices: nothing, the data, the percentage, or both.
export type ValueMode = `none` | `value` | `percent` | `both`;

export const VALUE_MODES: ValueMode[] = [`none`, `value`, `percent`, `both`];

// Colours of the styles that have a fixed list (colour-blind friendly for the default one: the Tableau 10 series).
const COLOR_LISTS: Record<`default` | `acid` | `pastel`, string[]> = {
  default: [`#4e79a7`, `#f28e2b`, `#e15759`, `#76b7b2`, `#59a14f`, `#edc948`, `#b07aa1`, `#ff9da7`, `#9c755f`, `#bab0ac`, `#1f3b5c`, `#7f7f7f`],
  acid: [`#ff006e`, `#fb5607`, `#ffbe0b`, `#8ac926`, `#3a86ff`, `#8338ec`, `#00f5d4`, `#f15bb5`, `#00bbf9`, `#fee440`, `#ff4d6d`, `#9b5de5`],
  pastel: [`#a8d8ea`, `#ffb7b2`, `#b5ead7`, `#ffdac1`, `#c7ceea`, `#e2f0cb`, `#f8c8dc`, `#fdfd96`, `#cdb4db`, `#aec6cf`, `#ffd8be`, `#d4e09b`],
};

// Styles made of shades of one colour: from the darkest to the lightest, spread over the series (or the slices).
const COLOR_RAMPS: Record<`blue` | `red` | `green` | `gray`, [string, string]> = {
  blue: [`#08306b`, `#c6dbef`],
  red: [`#67000d`, `#fcbba1`],
  green: [`#00441b`, `#c7e9c0`],
  gray: [`#f4f4f4`, `#8c8c8c`],
};

// Darker greys for the lines of the black and white style (the fills are hatched).
export const GRAY_LINES: [string, string] = [`#111111`, `#6e6e6e`];

function mixHex(a: string, b: string, t: number): string {
  const part = (hex: string, k: number): number => parseInt(hex.slice(1 + 2 * k, 3 + 2 * k), 16);
  const out = [0, 1, 2].map((k) => Math.round(part(a, k) + (part(b, k) - part(a, k)) * t));
  return `#${out.map((v) => v.toString(16).padStart(2, `0`)).join(``)}`;
}

// Colour of a rank in a style, when `count` series (or slices) share the style.
export function paletteColor(id: ChartPalette, index: number, count: number): string {
  if (id === `default` || id === `acid` || id === `pastel`) return COLOR_LISTS[id][index % COLOR_LISTS[id].length];
  const [dark, light] = COLOR_RAMPS[id];
  return mixHex(dark, light, count <= 1 ? 0.3 : Math.min(1, index / (count - 1)));
}

// Shade of grey of a line at a rank (black and white style).
export function grayLine(index: number, count: number): string {
  return mixHex(GRAY_LINES[0], GRAY_LINES[1], count <= 1 ? 0 : Math.min(1, index / (count - 1)));
}

// How a series is drawn on a chart with axes, and which value axis it follows (the right axis only exists for lines and areas).
export type SeriesShape = `bar` | `line` | `area`;
export type SeriesSide = `left` | `right`;

export interface ChartSeries {
  name: string;
  // One value per category; null for an empty cell.
  values: (number | null)[];
  // Shape and axis chosen for this series; absent: the shape of the type of the chart, and the left axis. Only read by the charts that can mix shapes (see canCombine).
  shape?: SeriesShape;
  side?: SeriesSide;
}

// File of the vault that the numbers were copied from (to read them again with the Update button).
export interface ChartSource {
  path: string;
  // Name of the sheet (empty: the first one), part of the sheet (A1:D10, empty: all of it), rows and columns swapped.
  sheet: string;
  range: string;
  transpose: boolean;
  // The first row of the sheet holds the names of the series (the choice of Excel: "my table has headers").
  header: boolean;
}

export interface ChartSpec {
  type: ChartType;
  title: string;
  categories: string[];
  series: ChartSeries[];
  // Colours, `#rrggbb` or an empty text for the one of the palette: one per series (bars, lines) or one per category (pie).
  colors: string[];
  // Bars: horizontal bars, and bars stacked on each other.
  horizontal: boolean;
  stacked: boolean;
  valueMode: ValueMode;
  legend: LegendPosition;
  palette: ChartPalette;
  showGrid: boolean;
  xTitle: string;
  yTitle: string;
  // Size of the drawing in pixels (the text keeps its size: only the room around it changes).
  width: number;
  height: number;
  // Text written after every number shown (for example `€`), and number of decimals (null: up to two, as needed).
  unit: string;
  decimals: number | null;
  // Horizontal lines (vertical for horizontal bars) at a value or at the mean of the data, for the charts drawn on axes.
  lines: ChartLine[];
  // Bounds and graduation step chosen for the axis of the values (the Y axis of a scatter chart, the rings of a radar chart), and for the X axis of a scatter chart.
  axis: ChartAxis;
  xAxis: ChartAxis;
  // Second value axis, on the right, for the series that follow it: title, unit written after their numbers, bounds and step.
  y2Title: string;
  y2Unit: string;
  axis2: ChartAxis;
  source?: ChartSource;
}

// What a person fixes on one axis: a minimum, a maximum and the distance between two graduations. Null: automatic.
export interface ChartAxis {
  min: number | null;
  max: number | null;
  step: number | null;
}

export function noAxis(): ChartAxis {
  return { min: null, max: null, step: null };
}

// True when the person fixed something on this axis.
export function axisIsSet(axis: ChartAxis): boolean {
  return axis.min !== null || axis.max !== null || axis.step !== null;
}

// A number written for an axis (decimal comma or point): null when it is empty or not a number.
export function readAxisNumber(text: string): number | null {
  const n = parseNumber(text);
  return n === null || Number.isNaN(n) ? null : n;
}

// An axis read from three texts (empty or unreadable texts are automatic); a step that is not positive is dropped.
export function axisOf(min: string, max: string, step: string): ChartAxis {
  const s = readAxisNumber(step);
  return { min: readAxisNumber(min), max: readAxisNumber(max), step: s !== null && s > 0 ? s : null };
}

// A threshold line: at a fixed value, or at the mean of all the numbers of the chart. The label is optional.
export interface ChartLine {
  kind: `value` | `mean`;
  value: number;
  label: string;
}

export const DEFAULT_WIDTH = 640;
export const DEFAULT_HEIGHT = 380;
export const MIN_WIDTH = 320;
export const MAX_WIDTH = 1600;
export const MIN_HEIGHT = 200;
export const MAX_HEIGHT = 1200;
export const MAX_LINES = 6;
export const MAX_DECIMALS = 6;

// A size kept between the limits and rounded to a whole number of pixels.
export function clampSize(value: number, min: number, max: number, fallback: number): number {
  return Number.isFinite(value) ? Math.min(max, Math.max(min, Math.round(value))) : fallback;
}

// One line of the block, `50 | Target` or `mean | Mean`, read as a threshold line (null when it cannot be read).
export function parseLine(text: string): ChartLine | null {
  const bar = text.indexOf(`|`);
  const head = (bar < 0 ? text : text.slice(0, bar)).trim().toLowerCase();
  const label = cleanText(bar < 0 ? `` : text.slice(bar + 1));
  if (head === `mean` || head === `average` || head === `moyenne`) return { kind: `mean`, value: 0, label };
  const n = parseNumber(head);
  return n === null || Number.isNaN(n) ? null : { kind: `value`, value: n, label };
}

// The text of a threshold line, as written in the block.
export function lineText(line: ChartLine): string {
  const head = line.kind === `mean` ? `mean` : String(line.value);
  const label = cleanText(line.label).replace(/\|/g, ` `);
  return label === `` ? head : `${head} | ${label}`;
}

export function defaultChart(): ChartSpec {
  return {
    type: `bar`,
    title: ``,
    categories: [`A`, `B`, `C`],
    series: [{ name: `1`, values: [3, 5, 2] }],
    colors: [],
    horizontal: false,
    stacked: false,
    valueMode: `none`,
    legend: `bottom`,
    palette: `default`,
    showGrid: true,
    xTitle: ``,
    yTitle: ``,
    width: DEFAULT_WIDTH,
    height: DEFAULT_HEIGHT,
    unit: ``,
    decimals: null,
    lines: [],
    axis: noAxis(),
    xAxis: noAxis(),
    y2Title: ``,
    y2Unit: ``,
    axis2: noAxis(),
  };
}

// Shape of the series of a bars, lines or areas chart that has not been given one; null for the other types.
export function baseShape(type: ChartType): SeriesShape | null {
  return type === `bar` || type === `line` || type === `area` ? type : null;
}

// True when the series of the chart can be drawn in different shapes and follow two value axes: bars, lines and areas, but not horizontal bars.
export function canCombine(spec: ChartSpec): boolean {
  return baseShape(spec.type) !== null && !(spec.type === `bar` && spec.horizontal);
}

// Shape in which the series number `index` is drawn.
export function shapeOf(spec: ChartSpec, index: number): SeriesShape {
  const base = baseShape(spec.type) ?? `bar`;
  const own = spec.series[index]?.shape;
  return canCombine(spec) && own !== undefined ? own : base;
}

// Axis that the series number `index` follows: bars are always on the left one.
export function sideOf(spec: ChartSpec, index: number): SeriesSide {
  return canCombine(spec) && shapeOf(spec, index) !== `bar` && spec.series[index]?.side === `right` ? `right` : `left`;
}

// True when at least one series follows the right axis.
export function usesRightAxis(spec: ChartSpec): boolean {
  return spec.series.some((_s, i) => sideOf(spec, i) === `right`);
}

const SHAPE_WORDS: Record<string, SeriesShape> = {
  bar: `bar`, bars: `bar`, barre: `bar`, barres: `bar`,
  line: `line`, lines: `line`, ligne: `line`, lignes: `line`, courbe: `line`, courbes: `line`,
  area: `area`, areas: `area`, aire: `area`, aires: `area`,
};

const SIDE_WORDS: Record<string, SeriesSide> = {
  left: `left`, gauche: `left`,
  right: `right`, droite: `right`, droit: `right`,
};

// The words of a line `series-2: line, right` (a shape and an axis, in any order, in English or in French). Unknown words are ignored.
export function parseSeriesOptions(text: string): { shape?: SeriesShape; side?: SeriesSide } {
  const out: { shape?: SeriesShape; side?: SeriesSide } = {};
  for (const word of text.split(/[,\s]+/)) {
    const w = word.trim().toLowerCase();
    if (SHAPE_WORDS[w] !== undefined) out.shape = SHAPE_WORDS[w];
    else if (SIDE_WORDS[w] !== undefined) out.side = SIDE_WORDS[w];
  }
  return out;
}

// `#rgb` or `#rrggbb` becomes `#rrggbb` in lower case; anything else is refused (null).
export function cleanColor(value: string): string | null {
  const v = value.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(v)) return v;
  const m = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(v);
  return m ? `#${m[1]}${m[1]}${m[2]}${m[2]}${m[3]}${m[3]}` : null;
}

// Colour at a rank (a series, or a slice of a pie): the colour chosen for it, or the one of the style. `count` is the number of series
// (or of slices) that share the style.
export function seriesColor(spec: ChartSpec, index: number, count: number): string {
  return cleanColor(spec.colors[index] ?? ``) ?? paletteColor(spec.palette, index, count);
}

// A line of text without line breaks, at most MAX_TEXT characters.
export function cleanText(value: string): string {
  return value.replace(/[\r\n\t]+/g, ` `).trim().slice(0, MAX_TEXT);
}

// Number written by a person: a decimal comma or point, spaces allowed as thousands separators. An empty cell gives null; text that is not a number gives NaN.
export function parseNumber(text: string): number | null {
  const t = text.trim().replace(/[\s\u00a0\u202f]/g, ``);
  if (t === ``) return null;
  if (!/^[-+]?(\d+([.,]\d*)?|[.,]\d+)(e[-+]?\d+)?$/i.test(t)) return NaN;
  const n = Number(t.replace(`,`, `.`));
  return Number.isFinite(n) ? n : NaN;
}

const LEGEND_WORDS: Record<string, LegendPosition> = {
  bottom: `bottom`, dessous: `bottom`, bas: `bottom`, true: `bottom`, oui: `bottom`, yes: `bottom`,
  top: `top`, dessus: `top`, haut: `top`,
  left: `left`, gauche: `left`,
  right: `right`, droite: `right`,
  none: `none`, aucune: `none`, aucun: `none`, false: `none`, non: `none`, no: `none`,
};

const VALUE_WORDS: Record<string, ValueMode> = {
  none: `none`, aucune: `none`, aucun: `none`, false: `none`, non: `none`, no: `none`,
  value: `value`, donnee: `value`, donnees: `value`, true: `value`, oui: `value`, yes: `value`,
  percent: `percent`, pourcentage: `percent`, pourcentages: `percent`,
  both: `both`, les_deux: `both`,
};

const BOOLS: Record<string, boolean> = { true: true, false: false, oui: true, non: false, yes: true, no: false };

function readBool(value: string, fallback: boolean): boolean {
  const b = BOOLS[value.trim().toLowerCase()];
  return b === undefined ? fallback : b;
}

// The data lines are written with `;` between cells (a decimal comma stays usable); a tab or a comma is also read when a line has no `;`.
function splitCells(line: string): string[] {
  const sep = line.includes(`;`) ? `;` : line.includes(`\t`) ? `\t` : `,`;
  return line.split(sep).map((c) => c.trim());
}

// Reads the text of a chart block (what is between the fences). Unknown lines are ignored; numbers that cannot be read become empty cells.
export function parseChart(source: string): ChartSpec {
  const spec = defaultChart();
  const lines = source.replace(/\r\n?/g, `\n`).split(`\n`);
  let at = 0;
  const colors: string[] = [];
  const sourceLines: Partial<ChartSource> = {};
  // Lines `series-N: shape, axis`, applied once the table has been read.
  const seriesOptions = new Map<number, { shape?: SeriesShape; side?: SeriesSide }>();
  spec.colors = colors;
  for (; at < lines.length; at++) {
    const line = lines[at].trim();
    if (line === ``) continue;
    if (/^data\s*:\s*$/i.test(line)) {
      at++;
      break;
    }
    const m = /^([A-Za-z0-9-]+)\s*:\s*(.*)$/.exec(line);
    if (!m) continue;
    const key = m[1].toLowerCase();
    const value = m[2];
    if (key === `type`) spec.type = (CHART_TYPES as string[]).includes(value.trim().toLowerCase()) ? (value.trim().toLowerCase() as ChartType) : spec.type;
    else if (key === `title`) spec.title = cleanText(value);
    else if (key === `x-title`) spec.xTitle = cleanText(value);
    else if (key === `y-title`) spec.yTitle = cleanText(value);
    else if (key === `horizontal`) spec.horizontal = readBool(value, spec.horizontal);
    else if (key === `stacked`) spec.stacked = readBool(value, spec.stacked);
    else if (key === `values`) spec.valueMode = VALUE_WORDS[value.trim().toLowerCase().replace(/[éè]/g, `e`)] ?? spec.valueMode;
    else if (key === `legend`) spec.legend = LEGEND_WORDS[value.trim().toLowerCase()] ?? spec.legend;
    else if (key === `palette`) spec.palette = (CHART_PALETTES as string[]).includes(value.trim().toLowerCase()) ? (value.trim().toLowerCase() as ChartPalette) : spec.palette;
    else if (key === `grid`) spec.showGrid = readBool(value, spec.showGrid);
    else if (key === `width`) spec.width = clampSize(Number(value.trim()), MIN_WIDTH, MAX_WIDTH, spec.width);
    else if (key === `height`) spec.height = clampSize(Number(value.trim()), MIN_HEIGHT, MAX_HEIGHT, spec.height);
    else if (key === `unit`) spec.unit = cleanText(value).slice(0, 12);
    else if (key === `decimals`) {
      const d = /^\d+$/.test(value.trim()) ? Number(value.trim()) : NaN;
      spec.decimals = Number.isFinite(d) ? Math.min(MAX_DECIMALS, d) : null;
    } else if (key === `line`) {
      const line = parseLine(value);
      if (line && spec.lines.length < MAX_LINES) spec.lines.push(line);
    } else if (key === `min`) spec.axis.min = readAxisNumber(value);
    else if (key === `max`) spec.axis.max = readAxisNumber(value);
    else if (key === `step`) spec.axis = axisOf(String(spec.axis.min ?? ``), String(spec.axis.max ?? ``), value);
    else if (key === `x-min`) spec.xAxis.min = readAxisNumber(value);
    else if (key === `x-max`) spec.xAxis.max = readAxisNumber(value);
    else if (key === `x-step`) spec.xAxis = axisOf(String(spec.xAxis.min ?? ``), String(spec.xAxis.max ?? ``), value);
    else if (key === `y2-title`) spec.y2Title = cleanText(value);
    else if (key === `y2-unit`) spec.y2Unit = cleanText(value).slice(0, 12);
    else if (key === `y2-min`) spec.axis2.min = readAxisNumber(value);
    else if (key === `y2-max`) spec.axis2.max = readAxisNumber(value);
    else if (key === `y2-step`) spec.axis2 = axisOf(String(spec.axis2.min ?? ``), String(spec.axis2.max ?? ``), value);
    else if (/^series-\d+$/.test(key)) {
      const rank = Number(key.slice(7));
      if (rank >= 1 && rank <= MAX_SERIES) seriesOptions.set(rank - 1, parseSeriesOptions(value));
    } else if (key === `source`) sourceLines.path = cleanText(value);
    else if (key === `sheet`) sourceLines.sheet = cleanText(value);
    else if (key === `range`) sourceLines.range = cleanText(value);
    else if (key === `transpose`) sourceLines.transpose = readBool(value, false);
    else if (key === `header`) sourceLines.header = readBool(value, true);
    else if (key === `colors`) colors.push(...value.split(`,`).map((c) => (cleanColor(c) ?? ``)));
  }
  if (sourceLines.path) spec.source = { path: sourceLines.path, sheet: sourceLines.sheet ?? ``, range: sourceLines.range ?? ``, transpose: sourceLines.transpose ?? false, header: sourceLines.header ?? true };
  const table = parseTable(lines.slice(at).join(`\n`), { header: true });
  if (table) {
    spec.categories = table.categories;
    spec.series = table.series;
  }
  seriesOptions.forEach((options, index) => {
    const series = spec.series[index];
    if (!series) return;
    if (options.shape !== undefined) series.shape = options.shape;
    if (options.side !== undefined) series.side = options.side;
  });
  return spec;
}

// True when a row, without its first cell, holds a number: it is then a row of data and not a row of names of series.
export function rowHasNumbers(row: string[]): boolean {
  return row.slice(1).some((c) => {
    const n = parseNumber(c);
    return n !== null && !Number.isNaN(n);
  });
}

export interface TableOptions {
  // True: the first row gives the names of the series. False: it is a row of data. Absent: it is a row of names unless it holds numbers.
  header?: boolean;
}

// A table of numbers written as text (cells separated by `;`, a tab or a comma; first column: categories; first row: names of the series
// when there is one), for instance cells copied from a spreadsheet. Null when the text has no usable data.
export function parseTable(source: string, options: TableOptions = {}): { categories: string[]; series: ChartSeries[] } | null {
  const rows = source
    .replace(/\r\n?/g, `\n`)
    .split(`\n`)
    .filter((l) => l.trim() !== ``)
    .map(splitCells);
  if (rows.length === 0) return null;
  const hasHeader = options.header ?? !rowHasNumbers(rows[0]);
  if (hasHeader && rows.length < 2) return null;
  const header = hasHeader ? rows[0] : [];
  const width = Math.min(MAX_SERIES, Math.max(0, Math.max(...rows.map((r) => r.length)) - 1));
  const body = (hasHeader ? rows.slice(1) : rows).slice(0, MAX_CATEGORIES);
  if (width === 0 || body.length === 0) return null;
  const series: ChartSeries[] = [];
  for (let s = 0; s < width; s++) {
    series.push({
      name: cleanText(header[s + 1] ?? ``),
      values: body.map((r) => {
        const n = parseNumber(r[s + 1] ?? ``);
        return n === null || Number.isNaN(n) ? null : n;
      }),
    });
  }
  return { categories: body.map((r) => cleanText(r[0] ?? ``)), series };
}

function numberText(n: number | null): string {
  return n === null ? `` : String(n);
}

// Text of the chart block (without the fences). Cells that contain `;` or a line break are cleaned.
export function serializeChart(spec: ChartSpec): string {
  const cell = (t: string): string => t.replace(/[;\r\n\t]+/g, ` `).trim();
  const out: string[] = [`type: ${spec.type}`];
  if (spec.title !== ``) out.push(`title: ${cleanText(spec.title)}`);
  if (spec.xTitle !== ``) out.push(`x-title: ${cleanText(spec.xTitle)}`);
  if (spec.yTitle !== ``) out.push(`y-title: ${cleanText(spec.yTitle)}`);
  const combine = canCombine(spec);
  if (spec.type === `bar`) {
    out.push(`horizontal: ${spec.horizontal}`);
    out.push(`stacked: ${spec.stacked}`);
  } else if (spec.type === `area` || (combine && spec.series.some((_s, i) => shapeOf(spec, i) !== `line`))) out.push(`stacked: ${spec.stacked}`);
  out.push(`values: ${spec.valueMode}`);
  out.push(`legend: ${spec.legend}`);
  out.push(`palette: ${spec.palette}`);
  if (hasAxes(spec.type) || spec.type === `radar`) out.push(`grid: ${spec.showGrid}`);
  if (spec.width !== DEFAULT_WIDTH) out.push(`width: ${clampSize(spec.width, MIN_WIDTH, MAX_WIDTH, DEFAULT_WIDTH)}`);
  if (spec.height !== DEFAULT_HEIGHT) out.push(`height: ${clampSize(spec.height, MIN_HEIGHT, MAX_HEIGHT, DEFAULT_HEIGHT)}`);
  if (spec.unit.trim() !== ``) out.push(`unit: ${cleanText(spec.unit).slice(0, 12)}`);
  if (spec.decimals !== null) out.push(`decimals: ${Math.min(MAX_DECIMALS, Math.max(0, Math.round(spec.decimals)))}`);
  if (hasAxes(spec.type) || spec.type === `scatter`) for (const line of spec.lines.slice(0, MAX_LINES)) out.push(`line: ${lineText(line)}`);
  if (hasAxes(spec.type) || spec.type === `scatter` || spec.type === `radar`) out.push(...axisLines(``, spec.axis));
  if (spec.type === `scatter`) out.push(...axisLines(`x-`, spec.xAxis));
  if (combine) {
    // Shape and axis of the series that differ from the ones of the chart.
    spec.series.forEach((_s, i) => {
      const shape = shapeOf(spec, i);
      const side = sideOf(spec, i);
      if (shape !== baseShape(spec.type) || side === `right`) out.push(`series-${i + 1}: ${shape}, ${side}`);
    });
    if (spec.y2Title.trim() !== ``) out.push(`y2-title: ${cleanText(spec.y2Title)}`);
    if (spec.y2Unit.trim() !== ``) out.push(`y2-unit: ${cleanText(spec.y2Unit).slice(0, 12)}`);
    out.push(...axisLines(`y2-`, spec.axis2));
  }
  if (spec.colors.some((c) => cleanColor(c) !== null)) out.push(`colors: ${spec.colors.map((c) => cleanColor(c) ?? ``).join(`, `)}`);
  if (spec.source) {
    out.push(`source: ${cleanText(spec.source.path)}`);
    if (spec.source.sheet !== ``) out.push(`sheet: ${cleanText(spec.source.sheet)}`);
    if (spec.source.range !== ``) out.push(`range: ${cleanText(spec.source.range)}`);
    if (spec.source.transpose) out.push(`transpose: true`);
    if (!spec.source.header) out.push(`header: false`);
  }
  out.push(`data:`);
  out.push([``, ...spec.series.map((s) => cell(s.name))].join(`;`));
  spec.categories.forEach((c, i) => out.push([cell(c), ...spec.series.map((s) => numberText(s.values[i] ?? null))].join(`;`)));
  return out.join(`\n`);
}

// The whole fenced block, ready to write in a note.
export function chartBlock(spec: ChartSpec): string {
  return `\`\`\`${CHART_LANG}\n${serializeChart(spec)}\n\`\`\``;
}

// Small stable number for a text (FNV-1a): names the picture of a chart in the export.
export function chartHash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}

// Target of the figure that stands for a chart in the export tree.
export const CHART_TARGET_PREFIX = `${CHART_LANG}:`;

export function chartTarget(source: string): string {
  return `${CHART_TARGET_PREFIX}${chartHash(source.replace(/\r\n?/g, `\n`).trim())}`;
}

export function isChartTarget(target: string): boolean {
  return target.startsWith(CHART_TARGET_PREFIX);
}

// The lines `min:`, `max:` and `step:` of one axis (`x-min:`... for the X axis), only for what is fixed.
function axisLines(prefix: string, axis: ChartAxis): string[] {
  const out: string[] = [];
  if (axis.min !== null) out.push(`${prefix}min: ${axis.min}`);
  if (axis.max !== null) out.push(`${prefix}max: ${axis.max}`);
  if (axis.step !== null && axis.step > 0) out.push(`${prefix}step: ${axis.step}`);
  return out;
}

// A chart block found in a note: its lines (from the opening fence to the closing fence, 0-based) and the text between the fences.
export interface FoundChart {
  startLine: number;
  endLine: number;
  source: string;
}

// Chart blocks of a text, in order. A block that is not closed is ignored.
export function findCharts(text: string): FoundChart[] {
  const lines = text.replace(/\r\n?/g, `\n`).split(`\n`);
  const found: FoundChart[] = [];
  for (let i = 0; i < lines.length; i++) {
    const open = /^( {0,3})(`{3,}|~{3,})\s*bigorneau-chart\s*$/.exec(lines[i]);
    if (!open) continue;
    const fence = open[2];
    let end = -1;
    for (let j = i + 1; j < lines.length; j++) {
      if (new RegExp(`^ {0,3}${fence[0]}{${fence.length},}\\s*$`).test(lines[j])) {
        end = j;
        break;
      }
    }
    if (end < 0) continue;
    found.push({ startLine: i, endLine: end, source: lines.slice(i + 1, end).join(`\n`) });
    i = end;
  }
  return found;
}

// A text with a chart block replaced: the lines of `found` give way to `block` (the text of a whole fenced block).
export function replaceChart(text: string, found: FoundChart, block: string): string {
  const eol = text.includes(`\r\n`) ? `\r\n` : `\n`;
  const lines = text.split(/\r\n|\n|\r/);
  lines.splice(found.startLine, found.endLine - found.startLine + 1, ...block.split(`\n`));
  return lines.join(eol);
}
