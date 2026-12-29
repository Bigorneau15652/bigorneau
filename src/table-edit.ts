// Edition des tableaux Markdown dans le texte d'une note : retrouver le tableau sous le curseur, ajouter, supprimer et deplacer des
// lignes et des colonnes, regler l'alignement, ecrire le style (repere %% mmw-table %%) et la legende (ligne « Tableau : ... »), et
// creer un tableau. Ce module ne depend pas d'Obsidian : il se teste avec node --test.
import type { CellColor } from "./table-colors";
import { ColumnFormat } from "./table-format";
import { CellMapper, mergeFormulas, remapFormulas } from "./table-formula";
import { formatTableMarker, parseTableMarker, TableStyle } from "./table-marker";
import { resolveTable, isComputed } from "./table-totals";

export type Align = `none` | `left` | `center` | `right`;

export interface TableData {
  // La premiere ligne est l'en-tete.
  rows: string[][];
  align: Align[];
}

export interface TableSpan {
  // Plage du texte (premiere et derniere ligne du tableau, sans le retour a la ligne final) et numeros de ligne (a partir de 0).
  from: number;
  to: number;
  startLine: number;
  endLine: number;
}

const SEP_CELL_RE = /^:?-+:?$/;

function eolOf(text: string): string {
  return text.includes(`\r\n`) ? `\r\n` : `\n`;
}

function linesOf(text: string): { text: string; start: number }[] {
  const out: { text: string; start: number }[] = [];
  let pos = 0;
  for (const raw of text.split(`\n`)) {
    out.push({ text: raw.endsWith(`\r`) ? raw.slice(0, -1) : raw, start: pos });
    pos += raw.length + 1;
  }
  return out;
}

// Cellules d'une ligne de tableau : sans les barres des bords, coupees aux barres non precedees d'une barre oblique inverse.
export function splitCells(line: string): string[] {
  let s = line.trim();
  if (s.startsWith(`|`)) s = s.slice(1);
  if (s.endsWith(`|`) && !s.endsWith(`\\|`)) s = s.slice(0, -1);
  const cells: string[] = [];
  let cur = ``;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === `\\` && s[i + 1] === `|`) {
      cur += `\\|`;
      i++;
    } else if (s[i] === `|`) {
      cells.push(cur.trim());
      cur = ``;
    } else cur += s[i];
  }
  cells.push(cur.trim());
  return cells;
}

function isSeparator(line: string): boolean {
  const cells = splitCells(line);
  return cells.length > 0 && cells.every((c) => SEP_CELL_RE.test(c));
}

function alignOf(cell: string): Align {
  const l = cell.startsWith(`:`);
  const r = cell.endsWith(`:`);
  return l && r ? `center` : l ? `left` : r ? `right` : `none`;
}

// Tableau qui contient la ligne du decalage donne : lignes consecutives qui commencent par une barre, la deuxieme etant la ligne de
// separation. Renvoie null si le decalage n'est pas dans un tableau.
export function findTable(text: string, offset: number): (TableSpan & TableData) | null {
  const lines = linesOf(text);
  let at = lines.findIndex((l, i) => offset >= l.start && (i === lines.length - 1 || offset < lines[i + 1].start));
  if (at < 0) at = 0;
  const isRow = (i: number): boolean => i >= 0 && i < lines.length && lines[i].text.trim().startsWith(`|`);
  if (!isRow(at)) return null;
  let first = at;
  while (isRow(first - 1)) first--;
  let last = at;
  while (isRow(last + 1)) last++;
  if (last - first < 1 || !isSeparator(lines[first + 1].text)) return null;
  const header = splitCells(lines[first].text);
  const cols = header.length;
  const sep = splitCells(lines[first + 1].text);
  const align: Align[] = [];
  for (let c = 0; c < cols; c++) align.push(sep[c] ? alignOf(sep[c]) : `none`);
  const rows: string[][] = [header];
  for (let i = first + 2; i <= last; i++) {
    const cells = splitCells(lines[i].text);
    while (cells.length < cols) cells.push(``);
    rows.push(cells.slice(0, cols));
  }
  return { from: lines[first].start, to: lines[last].start + lines[last].text.length, startLine: first, endLine: last, rows, align };
}

function sepCell(a: Align): string {
  return a === `left` ? `:---` : a === `center` ? `:---:` : a === `right` ? `---:` : `---`;
}

export function renderTable(data: TableData, eol = `\n`): string {
  const line = (cells: string[]): string => `| ${cells.map((c) => (c === `` ? ` ` : c)).join(` | `)} |`.replace(/\| {2}\|/g, `|   |`);
  const out = [line(data.rows[0]), `| ${data.align.map(sepCell).join(` | `)} |`];
  for (let i = 1; i < data.rows.length; i++) out.push(line(data.rows[i]));
  return out.join(eol);
}

// Numero de colonne d'un decalage dans une ligne de tableau (nombre de barres non echappees avant lui, moins la barre du bord).
export function columnAt(line: string, column: number): number {
  const lead = line.length - line.trimStart().length;
  let bars = 0;
  for (let i = lead; i < Math.min(column, line.length); i++) {
    if (line[i] === `|` && line[i - 1] !== `\\`) bars++;
  }
  const cols = splitCells(line).length;
  return Math.max(0, Math.min(cols - 1, line.trimStart().startsWith(`|`) ? bars - 1 : bars));
}

// ---------------------------------------------------------------- modifications d'un tableau

const clone = (d: TableData): TableData => ({ rows: d.rows.map((r) => [...r]), align: [...d.align] });

// Ajoute une ligne vide au-dessus ou en dessous de la ligne donnee (l'en-tete reste la premiere ligne).
export function addRow(d: TableData, row: number, where: `above` | `below`): TableData {
  const out = clone(d);
  const at = Math.max(1, where === `above` ? row : row + 1);
  out.rows.splice(at, 0, d.align.map(() => ``));
  return out;
}

export function addColumn(d: TableData, col: number, where: `left` | `right`): TableData {
  const out = clone(d);
  const at = where === `left` ? col : col + 1;
  for (const r of out.rows) r.splice(at, 0, ``);
  out.align.splice(at, 0, `none`);
  return out;
}

// Supprime une ligne ; l'en-tete ne se supprime pas.
export function deleteRow(d: TableData, row: number): TableData | null {
  if (row <= 0 || row >= d.rows.length) return null;
  const out = clone(d);
  out.rows.splice(row, 1);
  return out;
}

// Supprime une colonne ; la derniere colonne ne se supprime pas.
export function deleteColumn(d: TableData, col: number): TableData | null {
  if (d.align.length <= 1 || col < 0 || col >= d.align.length) return null;
  const out = clone(d);
  for (const r of out.rows) r.splice(col, 1);
  out.align.splice(col, 1);
  return out;
}

export function setAlign(d: TableData, col: number, align: Align): TableData {
  const out = clone(d);
  if (col >= 0 && col < out.align.length) out.align[col] = align;
  return out;
}

// Deplace une ligne du corps vers le haut ou le bas (l'en-tete reste en tete).
export function moveRow(d: TableData, row: number, dir: -1 | 1): TableData | null {
  const to = row + dir;
  if (row < 1 || to < 1 || to >= d.rows.length) return null;
  const out = clone(d);
  [out.rows[row], out.rows[to]] = [out.rows[to], out.rows[row]];
  return out;
}

export function moveColumn(d: TableData, col: number, dir: -1 | 1): TableData | null {
  const to = col + dir;
  if (col < 0 || to < 0 || to >= d.align.length) return null;
  const out = clone(d);
  for (const r of out.rows) [r[col], r[to]] = [r[to], r[col]];
  [out.align[col], out.align[to]] = [out.align[to], out.align[col]];
  return out;
}

// Texte de la note ou le tableau est remplace par sa nouvelle version.
export function replaceTable(text: string, span: TableSpan, data: TableData): string {
  return text.slice(0, span.from) + renderTable(data, eolOf(text)) + text.slice(span.to);
}

// ---------------------------------------------------------------- style et legende

// Debut d'une ligne de legende : « Tableau : » en francais, « Table: » en anglais.
export function captionPrefix(word: string): string {
  return word === `Table` ? `Table: ` : `${word} : `;
}

const CAPTION_RE = /^(Tableau|Table)[ \t\u00A0]*:[ \t\u00A0]*(.*)$/i;

export interface TableContext {
  style: TableStyle;
  // Numeros de ligne (a partir de 0) du repere de style et de la legende, quand ils existent.
  markerLine?: number;
  captionLine?: number;
  caption?: string;
}

// Legende et repere de style d'un tableau : au-dessus de lui, dans cet ordre (repere, legende, tableau), avec des lignes vides possibles
// entre eux.
export function tableContext(text: string, span: TableSpan): TableContext {
  const lines = linesOf(text);
  const out: TableContext = { style: {} };
  let i = span.startLine - 1;
  const skipBlank = (): void => {
    while (i >= 0 && lines[i].text.trim() === ``) i--;
  };
  skipBlank();
  const cap = i >= 0 ? CAPTION_RE.exec(lines[i].text.trim()) : null;
  if (cap) {
    out.captionLine = i;
    out.caption = cap[2].trim();
    i--;
    skipBlank();
  }
  const marker = i >= 0 ? parseTableMarker(lines[i].text) : null;
  if (marker) {
    out.markerLine = i;
    out.style = marker;
  }
  return out;
}

// Ecrit le style du tableau : le repere est remplace, ajoute au-dessus de la legende (ou du tableau), ou retire quand plus aucun choix
// n'est actif. Renvoie le nouveau texte.
export function setTableStyle(text: string, span: TableSpan, style: TableStyle): string {
  const eol = eolOf(text);
  const ctx = tableContext(text, span);
  const lines = linesOf(text);
  const marker = formatTableMarker(style);
  if (ctx.markerLine !== undefined) {
    const line = lines[ctx.markerLine];
    if (marker !== null) return text.slice(0, line.start) + marker + text.slice(line.start + line.text.length);
    // Retrait : la ligne et la ligne vide qui la suit.
    const next = lines[ctx.markerLine + 1];
    const end = next && next.text.trim() === `` ? next.start + next.text.length + eol.length : line.start + line.text.length + eol.length;
    return text.slice(0, line.start) + text.slice(Math.min(end, text.length));
  }
  if (marker === null) return text;
  const anchor = ctx.captionLine ?? span.startLine;
  const at = lines[anchor].start;
  const before = anchor > 0 && lines[anchor - 1].text.trim() !== `` ? eol : ``;
  return `${text.slice(0, at)}${before}${marker}${eol}${eol}${text.slice(at)}`;
}

// Ecrit la legende : remplacee, ajoutee juste au-dessus du tableau, ou retiree quand `caption` est null.
export function setCaption(text: string, span: TableSpan, caption: string | null, word = `Tableau`): string {
  const eol = eolOf(text);
  const ctx = tableContext(text, span);
  const lines = linesOf(text);
  if (ctx.captionLine !== undefined) {
    const line = lines[ctx.captionLine];
    if (caption !== null) return text.slice(0, line.start) + `${captionPrefix(word)}${caption}` + text.slice(line.start + line.text.length);
    const next = lines[ctx.captionLine + 1];
    const end = next && next.text.trim() === `` ? next.start + next.text.length + eol.length : line.start + line.text.length + eol.length;
    return text.slice(0, line.start) + text.slice(Math.min(end, text.length));
  }
  if (caption === null) return text;
  const at = lines[span.startLine].start;
  const before = span.startLine > 0 && lines[span.startLine - 1].text.trim() !== `` ? eol : ``;
  return `${text.slice(0, at)}${before}${captionPrefix(word)}${caption}${eol}${eol}${text.slice(at)}`;
}

// ---------------------------------------------------------------- creation

export interface NewTable {
  rows: number;
  cols: number;
  style: TableStyle;
  // Adds the caption line (to be filled in, or already written when `captionText` is given).
  caption: boolean;
  captionText?: string;
  word?: string;
  // Content of the cells (first row: the header) and alignment of the columns; without them the table is empty.
  cells?: string[][];
  align?: Align[];
  // Decimal separator of the results of the formulas: a comma (French, the default) or a point.
  comma?: boolean;
}

// Rows of a table as they are typed (a formula starts with `=`) turned into what the note holds: each formula is replaced by its result
// and the style carries the formulas and the number of decimals, so that the window finds them again. Titles are never formulas.
export function resolveFormulas(rows: string[][], style: TableStyle, comma: boolean): { rows: string[][]; style: TableStyle } {
  const done = resolveTable(rows, style, { decimals: style.decimals ?? null, comma });
  const next: TableStyle = { ...style };
  delete next.formulas;
  if (Object.keys(done.formulas).length > 0) next.formulas = done.formulas;
  return { rows: done.values, style: next };
}

// Cell typed in a window: an unescaped bar would split it in two and a line break would break the row of the table.
export function cleanCell(text: string): string {
  const flat = text.replace(/\r?\n|\r/g, `<br>`);
  let out = ``;
  for (let i = 0; i < flat.length; i++) {
    // A bar already preceded by a backslash is kept as it is.
    if (flat[i] === `\\` && flat[i + 1] === `|`) {
      out += `\\|`;
      i++;
    } else if (flat[i] === `|`) out += `\\|`;
    else out += flat[i];
  }
  return out.trim();
}

// Cells of an exact size (rows x columns): extra cells are cut, missing ones are empty.
export function fitCells(cells: string[][] | undefined, rows: number, cols: number): string[][] {
  return Array.from({ length: rows }, (_r, r) => Array.from({ length: cols }, (_c, c) => cells?.[r]?.[c] ?? ``));
}

// Bloc de texte d'un tableau neuf : repere de style, legende a remplir, tableau a cellules vides. `cursor` est le decalage, dans le
// bloc, ou placer le curseur (apres « Tableau : » pour taper le nom, sinon dans la premiere cellule).
export function newTableBlock(n: NewTable, eol = `\n`): { text: string; cursor: number } {
  const parts: string[] = [];
  const typedCells = fitCells(n.cells, n.rows, n.cols);
  const resolved = resolveFormulas(typedCells, n.style, n.comma ?? true);
  const marker = formatTableMarker(resolved.style);
  if (marker) parts.push(marker);
  let cursor = -1;
  const typed = n.captionText !== undefined && n.captionText.trim() !== ``;
  if (n.caption) {
    const head = parts.length > 0 ? parts.join(eol + eol) + eol + eol : ``;
    const prefix = captionPrefix(n.word ?? `Tableau`);
    parts.push(typed ? `${prefix}${n.captionText?.trim()}` : prefix);
    // The cursor waits in the caption only when its text is not already written.
    if (!typed) cursor = head.length + prefix.length;
  }
  const data: TableData = { rows: resolved.rows.map((r) => r.map(cleanCell)), align: Array.from({ length: n.cols }, (_c, i) => n.align?.[i] ?? `none`) };
  const table = renderTable(data, eol);
  const head = parts.length > 0 ? parts.join(eol + eol) + eol + eol : ``;
  if (cursor < 0) cursor = head.length + 2;
  return { text: head + table, cursor };
}

// Texte de la note avec un bloc insere a la position du curseur : le bloc est separe du texte voisin par des lignes vides. Renvoie le
// nouveau texte et la position du curseur.
export function insertBlock(text: string, at: number, block: { text: string; cursor: number }): { text: string; cursor: number; edit: { from: number; to: number; insert: string } } {
  const eol = eolOf(text);
  const lines = linesOf(text);
  const idx = Math.max(0, lines.findIndex((l, i) => at >= l.start && (i === lines.length - 1 || at < lines[i + 1].start)));
  const line = lines[idx];
  const blank = line.text.trim() === ``;
  // Ligne vide : le bloc la remplace. Sinon il s'insere apres la ligne, separe d'elle par une ligne vide.
  const from = blank ? line.start : line.start + line.text.length;
  const to = blank ? line.start + line.text.length : from;
  const before = blank ? (idx > 0 && lines[idx - 1].text.trim() !== `` ? eol : ``) : eol + eol;
  const nextLine = lines[idx + 1];
  // Le texte qui suit commence par le retour a la ligne de la ligne du curseur : une seule ligne vide est a ajouter.
  const after = nextLine !== undefined && nextLine.text.trim() !== `` ? eol : ``;
  const insert = `${before}${block.text}${after}`;
  return { text: text.slice(0, from) + insert + text.slice(to), cursor: from + before.length + block.cursor, edit: { from, to, insert } };
}

// ---------------------------------------------------------------- full rewrite

export interface TableSpec {
  data: TableData;
  style: TableStyle;
  // Name of the table: null removes the caption line, an empty string adds one to fill in.
  caption: string | null;
  word?: string;
  // Decimal separator of the results of the formulas: a comma (French, the default) or a point.
  comma?: boolean;
}

// Text of the note where the table that holds the given offset is entirely replaced: cells, alignment, style and name. The marker and
// caption lines above the table are written, replaced or removed as the entries of the menu do. Returns null when the offset is not in
// a table.
export function rewriteTable(text: string, offset: number, spec: TableSpec): string | null {
  const found = findTable(text, offset);
  if (!found) return null;
  const cols = Math.max(1, spec.data.align.length);
  const resolved = resolveFormulas(fitCells(spec.data.rows, Math.max(1, spec.data.rows.length), cols), spec.style, spec.comma ?? true);
  const data: TableData = { rows: resolved.rows.map((r) => r.map(cleanCell)), align: spec.data.align };
  let out = replaceTable(text, found, data);
  // The marker and caption lines are above the table: each change moves the table by the difference of length.
  let at = found.from;
  const step = (change: (current: string, span: TableSpan) => string): void => {
    const now = findTable(out, at);
    if (!now) return;
    const next = change(out, now);
    at += next.length - out.length;
    out = next;
  };
  step((current, span) => setTableStyle(current, span, resolved.style));
  step((current, span) => setCaption(current, span, spec.caption, spec.word ?? `Tableau`));
  return out;
}

// ---------------------------------------------------------------- recalculation

// Text of the note where the formulas and the totals of the table that holds the given offset are calculated again from the cells. Only
// the cells that hold a formula or a total change. Returns null when the offset is not in a table, when the table has neither formula nor
// totals or when no result changes.
export function recalcTable(text: string, offset: number, comma: boolean): string | null {
  const found = findTable(text, offset);
  if (!found) return null;
  const ctx = tableContext(text, found);
  if (!isComputed(ctx.style)) return null;
  const done = resolveTable(mergeFormulas(found.rows, ctx.style.formulas), ctx.style, { decimals: ctx.style.decimals ?? null, comma });
  const changed = done.values.some((row, r) => row.some((cell, c) => cell !== found.rows[r][c]));
  return changed ? replaceTable(text, found, { rows: done.values, align: found.align }) : null;
}

// The same for every table of the note that has formulas (used by the export, so that the results are always right). A marker is
// followed, after blank lines and the name of the table, by its table.
export function recalcAll(text: string, comma: boolean): string {
  if (!text.includes(`"formulas"`) && !text.includes(`"totalRow"`) && !text.includes(`"totalCol"`) && !text.includes(`"formats"`) && !text.includes(`"thousands"`)) return text;
  const lines = linesOf(text);
  const starts: number[] = [];
  lines.forEach((line, i) => {
    const marker = line.text.includes(`mmw-table`) ? parseTableMarker(line.text) : null;
    if (!marker || !isComputed(marker)) return;
    let j = i + 1;
    while (j < lines.length && (lines[j].text.trim() === `` || CAPTION_RE.test(lines[j].text.trim()))) j++;
    if (j < lines.length && lines[j].text.trim().startsWith(`|`)) starts.push(lines[j].start);
  });
  // From the last table to the first: a table that changes length does not move the ones above it.
  let out = text;
  for (const at of starts.reverse()) out = recalcTable(out, at, comma) ?? out;
  return out;
}

// Style of a table after rows or columns were added, deleted or moved: the formulas follow their cells and the row and the column of
// totals follow their row and their column (a deleted one is dropped, its totals with it).
export function remapStyle(style: TableStyle, map: CellMapper): TableStyle {
  const out: TableStyle = { ...style };
  if (style.formulas) {
    const formulas = remapFormulas(style.formulas, map);
    if (Object.keys(formulas).length > 0) out.formulas = formulas;
    else delete out.formulas;
  }
  if (style.formats) {
    const formats: Record<string, ColumnFormat> = {};
    for (const [key, format] of Object.entries(style.formats)) {
      const col = map.col(Number(key));
      if (col !== null) formats[String(col)] = format;
    }
    if (Object.keys(formats).length > 0) out.formats = formats;
    else delete out.formats;
  }
  if (style.colors) {
    const colors: Record<string, CellColor> = {};
    for (const [key, color] of Object.entries(style.colors)) {
      const [r, c] = key.split(`,`).map(Number);
      const row = map.row(r);
      const col = map.col(c);
      if (row !== null && col !== null) colors[`${row},${col}`] = color;
    }
    if (Object.keys(colors).length > 0) out.colors = colors;
    else delete out.colors;
  }
  if (style.totalRow) {
    const row = map.row(style.totalRow.row);
    if (row === null) delete out.totalRow;
    else out.totalRow = { row, fn: style.totalRow.fn };
  }
  if (style.totalCol) {
    const col = map.col(style.totalCol.col);
    if (col === null) delete out.totalCol;
    else out.totalCol = { col, fn: style.totalCol.fn };
  }
  return out;
}

// Text of the note where the style of the table at the given offset (formulas, row and column of totals) is changed by `adjust` after rows
// moved or cells were overwritten, and the results are calculated again. Without formulas or totals the text is returned as it is.
export function adjustStyle(text: string, offset: number, adjust: (style: TableStyle) => TableStyle, comma: boolean): string {
  const found = findTable(text, offset);
  if (!found) return text;
  const ctx = tableContext(text, found);
  if (!isComputed(ctx.style)) return text;
  const written = setTableStyle(text, found, adjust(ctx.style));
  // The marker is above the table: the table moves by the difference of length.
  return recalcTable(written, found.from + (written.length - text.length), comma) ?? written;
}

// Table where the row of totals is the last row and the column of totals the last column, the other rows and columns keeping their order
// (the window of the table always shows them at the end). The formulas and the style follow the cells. A row or a column of totals that is
// not in the table is dropped.
export function normalizeTotals(data: TableData, style: TableStyle): { data: TableData; style: TableStyle } {
  const rows = data.rows.length;
  const cols = data.align.length;
  const t = style.totalRow && style.totalRow.row < rows ? style.totalRow.row : -1;
  const c = style.totalCol && style.totalCol.col < cols ? style.totalCol.col : -1;
  const rowTo = (r: number): number => (t < 0 ? r : r === t ? rows - 1 : r > t ? r - 1 : r);
  const colTo = (k: number): number => (c < 0 ? k : k === c ? cols - 1 : k > c ? k - 1 : k);
  const moved: string[][] = Array.from({ length: rows }, () => Array.from({ length: cols }, () => ``));
  data.rows.forEach((row, r) => row.forEach((cell, k) => (moved[rowTo(r)][colTo(k)] = cell)));
  const align: Align[] = Array.from({ length: cols }, () => `none` as Align);
  data.align.forEach((a, k) => (align[colTo(k)] = a));
  const next = remapStyle(style, { row: rowTo, col: colTo });
  if (t < 0) delete next.totalRow;
  if (c < 0) delete next.totalCol;
  return { data: { rows: moved, align }, style: next };
}

// Text of the note with a row added at the end of the table at the given offset, above the row of totals when that one is the last row,
// so that the new row is part of the totals. Null when the offset is not in a table.
export function appendRow(text: string, offset: number, comma: boolean): string | null {
  const found = findTable(text, offset);
  if (!found) return null;
  const last = found.rows.length - 1;
  const ctx = tableContext(text, found);
  const above = ctx.style.totalRow !== undefined && ctx.style.totalRow.row === last;
  const written = replaceTable(text, found, addRow({ rows: found.rows, align: found.align }, last, above ? `above` : `below`));
  return above ? adjustStyle(written, offset, (s) => remapStyle(s, { row: (r) => (r >= last ? r + 1 : r), col: (k) => k }), comma) : written;
}

// The same for a column added at the end, on the left of the column of totals when that one is the last column.
export function appendColumn(text: string, offset: number, comma: boolean): string | null {
  const found = findTable(text, offset);
  if (!found) return null;
  const last = found.align.length - 1;
  const ctx = tableContext(text, found);
  const left = ctx.style.totalCol !== undefined && ctx.style.totalCol.col === last;
  const written = replaceTable(text, found, addColumn({ rows: found.rows, align: found.align }, last, left ? `left` : `right`));
  return left ? adjustStyle(written, offset, (s) => remapStyle(s, { row: (r) => r, col: (k) => (k >= last ? k + 1 : k) }), comma) : written;
}
