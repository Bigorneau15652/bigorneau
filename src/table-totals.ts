// Row of totals and column of totals of a table, as in an Excel table: the last row and the last column of the table can hold the
// result of one function (sum, average, minimum...) that is applied to the whole row or to the whole column, so the choice is made once.
// The first cell of the row of totals and the top cell of the column of totals show the name of the function. The cells are written in
// bold in the note and are calculated again each time the table is saved, recalculated or exported. The first column of a table holds
// the labels: it is never added up. This module does not depend on Obsidian: it is tested with node --test.
import { t } from "./i18n";
import { applyFormulas, cellReference, Evaluated, FormulaOptions, TOTAL_FUNCTIONS } from "./table-formula";
import type { TableStyle } from "./table-marker";

// Name of a function in the list of the totals, in the language of the plugin. An empty or unknown function is `Total`.
export function totalLabel(fn: string): string {
  switch (fn) {
    case `MOYENNE`:
      return t(`Moyenne`);
    case `NBVAL`:
      return t(`Nombre`);
    case `NB`:
      return t(`Chiffres`);
    case `MAX`:
      return t(`Max`);
    case `MIN`:
      return t(`Min`);
    case `SOMME`:
      return t(`Somme`);
    case `ECARTYPE`:
      return t(`Écart type`);
    case `VAR`:
      return t(`Var`);
    default:
      return t(`Total`);
  }
}

// Entries of the list of a row or of a column of totals: nothing first, then the functions in the order of an Excel table.
export function totalChoices(): { value: string; label: string }[] {
  return [{ value: ``, label: t(`Aucun`) }, ...TOTAL_FUNCTIONS.map((fn) => ({ value: fn, label: totalLabel(fn) }))];
}

export function hasTotals(style: TableStyle): boolean {
  return style.totalRow !== undefined || style.totalCol !== undefined;
}

// Whether the cells of a table are written by the plugin: formulas, a row or a column of totals, or a format of numbers.
export function isComputed(style: TableStyle): boolean {
  return style.formulas !== undefined || hasTotals(style) || style.formats !== undefined || style.thousands === true;
}

// Cells of the grid that hold a total (written by this module): references like `B5`, the number of the row of data being the row index.
function totalCells(grid: string[][], style: TableStyle): { col: number; row: number; text: string; bold: boolean }[] {
  const out: { col: number; row: number; text: string; bold: boolean }[] = [];
  const rows = grid.length;
  const cols = Math.max(0, ...grid.map((r) => r.length));
  const tr = style.totalRow && style.totalRow.row < rows ? style.totalRow : undefined;
  const tc = style.totalCol && style.totalCol.col < cols ? style.totalCol : undefined;
  // Last row of data above the row of totals (or of the table) and last column of data before the column of totals.
  const lastRow = tr ? tr.row - 1 : rows - 1;
  const lastCol = tc ? tc.col - 1 : cols - 1;
  if (tc) {
    out.push({ col: tc.col, row: 0, text: totalLabel(tc.fn), bold: false });
    if (tc.fn !== ``) {
      for (let r = 1; r <= lastRow; r++) {
        if (lastCol >= 1) out.push({ col: tc.col, row: r, text: `=${tc.fn}(${cellReference(1, r)}:${cellReference(lastCol, r)})`, bold: true });
        else out.push({ col: tc.col, row: r, text: ``, bold: true });
      }
    }
  }
  if (tr) {
    out.push({ col: 0, row: tr.row, text: totalLabel(tr.fn), bold: true });
    if (tr.fn !== ``) {
      // The columns of data, and the column of totals itself (its cell is the total of the totals).
      const columns: number[] = [];
      for (let c = 1; c <= lastCol; c++) columns.push(c);
      if (tc && tc.fn !== ``) columns.push(tc.col);
      for (const c of columns) {
        out.push({ col: c, row: tr.row, text: lastRow >= 1 ? `=${tr.fn}(${cellReference(c, 1)}:${cellReference(c, lastRow)})` : ``, bold: true });
      }
    }
  }
  return out;
}

// Grid where the cells of the row and of the column of totals hold their formula (or their label), ready to be calculated.
export function injectTotals(grid: string[][], style: TableStyle): string[][] {
  const out = grid.map((r) => [...r]);
  for (const cell of totalCells(grid, style)) {
    if (out[cell.row] && cell.col < out[cell.row].length) out[cell.row][cell.col] = cell.text;
  }
  return out;
}

// Table with its row and its column of totals added at the end when they are asked for, the new cells being empty: the grid of the
// data of the window, made as big as the table of the note.
export function growGrid(data: string[][], totalRow: boolean, totalCol: boolean): string[][] {
  const grown = data.map((r) => (totalCol ? [...r, ``] : [...r]));
  if (totalRow) grown.push(Array.from({ length: Math.max(1, ...data.map((r) => r.length)) + (totalCol ? 1 : 0) }, () => ``));
  return grown;
}

// Result of the formulas of a table, totals included. `cells` is the table as it is typed (a formula starts with `=`, the cells of the
// totals are whatever: they are written again). The cells of the totals come back with their result written in bold, and the formulas
// returned are the ones that were typed, not the ones of the totals.
export function resolveTable(cells: string[][], style: TableStyle, opts: FormulaOptions): Evaluated {
  const generated = totalCells(cells, style);
  const done = applyFormulas(injectTotals(cells, style), { ...opts, formats: style.formats, thousands: style.thousands });
  const formulas = { ...done.formulas };
  const values = done.values.map((r) => [...r]);
  for (const g of generated) {
    delete formulas[cellReference(g.col, g.row)];
    const result = values[g.row]?.[g.col];
    if (result !== undefined && result !== `` && g.bold) values[g.row][g.col] = `**${result}**`;
  }
  return { values, formulas };
}

// Cell of a table without the bold marks of a total, for a window that shows the results as plain text.
export function plainResult(cell: string): string {
  return cell.replace(/^\*\*(.+)\*\*$/, `$1`);
}
