// Actions of the small bar of a table of a note on a rectangle of cells: colour of the ground, colour of the text, bold and italic. The colours
// are kept in the comment of the table, bold and italic are the marks of Markdown written in the cells. This module does not depend on
// Obsidian: it is tested with node --test.
import { CellColor, cleanColors } from "./table-colors";
import { cellReference } from "./table-formula";
import { findTable, replaceTable, setTableStyle, tableContext } from "./table-edit";
import { unmarkCell } from "./table-format";
import type { TableStyle } from "./table-marker";

// Rectangle of cells, from the first to the last row and column included; row 0 holds the titles.
export interface CellRect {
  row1: number;
  col1: number;
  row2: number;
  col2: number;
}

export type CellAction = { kind: `ground` | `text`; color: string | undefined } | { kind: `bold` | `italic` };

// Rectangle between two cells given in any order.
export function rectOf(a: { row: number; col: number }, b: { row: number; col: number }): CellRect {
  return { row1: Math.min(a.row, b.row), col1: Math.min(a.col, b.col), row2: Math.max(a.row, b.row), col2: Math.max(a.col, b.col) };
}

// Text of the note after the action on the cells of the table that holds `offset`, with the place of the start of that table in the new text.
// Null when there is no table there or nothing changes. Bold and italic leave the formulas and the totals as they are.
export function styleCells(text: string, offset: number, rect: CellRect, action: CellAction): { text: string; from: number } | null {
  const found = findTable(text, offset);
  if (!found) return null;
  const style: TableStyle = tableContext(text, found).style;
  const lastRow = Math.min(rect.row2, found.rows.length - 1);
  const lastCol = Math.min(rect.col2, found.align.length - 1);
  if (action.kind === `ground` || action.kind === `text`) {
    const part = action.kind === `ground` ? `b` : `t`;
    const colors: Record<string, CellColor> = { ...style.colors };
    for (let r = rect.row1; r <= lastRow; r++) {
      for (let c = rect.col1; c <= lastCol; c++) {
        const next: CellColor = { ...colors[`${r},${c}`], [part]: action.color };
        if (next.b || next.t) colors[`${r},${c}`] = next;
        else delete colors[`${r},${c}`];
      }
    }
    const out: TableStyle = { ...style, colors: cleanColors(colors) };
    if (!out.colors) delete out.colors;
    const written = setTableStyle(text, found, out);
    // The comment is above the table: the table moves by the difference of length.
    return written === text ? null : { text: written, from: found.from + written.length - text.length };
  }
  const rows = found.rows.map((r) => [...r]);
  const cells: { r: number; c: number; bold: boolean; italic: boolean; inner: string }[] = [];
  for (let r = rect.row1; r <= lastRow; r++) {
    for (let c = rect.col1; c <= lastCol; c++) {
      const value = rows[r][c].trim();
      const computed = style.formulas?.[cellReference(c, r)] !== undefined || (r > 0 && (style.totalRow?.row === r || style.totalCol?.col === c));
      if (value === `` || computed) continue;
      const { mark, inner } = unmarkCell(value);
      cells.push({ r, c, bold: mark.length >= 2, italic: mark.length === 1 || mark.length === 3, inner });
    }
  }
  const kind = action.kind;
  const all = cells.every((x) => x[kind]);
  for (const x of cells) {
    x[kind] = !all;
    const mark = `*`.repeat((x.bold ? 2 : 0) + (x.italic ? 1 : 0));
    rows[x.r][x.c] = `${mark}${x.inner}${mark}`;
  }
  const written = replaceTable(text, found, { rows, align: found.align });
  return written === text ? null : { text: written, from: found.from };
}
