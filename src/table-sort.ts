// Sorting of the rows of a table by one column, once: the rows are written again in the new order, the row of titles stays first and the
// row of totals stays last. Numbers are sorted as numbers (a decimal comma, spaces between thousands, a unit or a percent sign after the
// number are understood, and so are the dates 31/12/2026 and 2026-12-31), texts in the French alphabetical order without regard to
// capitals or accents, numbers before texts, and empty cells always at the end. The sort is stable. A formula follows its row: the plan
// tells where every row goes, and the formulas are remapped with it. This module does not depend on Obsidian: it is tested with node --test.
import { unmarkCell } from "./table-format";
import { cellReference, parseReference, remapFormulas } from "./table-formula";

export type SortDir = `asc` | `desc`;

// What a cell holds for the sort: nothing, a number (a date is a number), or a text.
export type SortKey = { kind: `empty` } | { kind: `number`; value: number } | { kind: `text`; value: string };

const COLLATOR = new Intl.Collator([`fr`, `en`], { sensitivity: `base`, numeric: true });
const NUMBER_RE = /^([+-]?)(\d{1,3}(?:[ \u00a0\u202f]\d{3})+|\d+)([.,]\d+)?\s*(%|[^\d\s].{0,15})?$/;
const DATE_FR_RE = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;
const DATE_ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

// Key of one cell of the table, as it is written in the note (a total in bold counts as its number).
export function sortKey(raw: string): SortKey {
  const text = unmarkCell(raw).inner
    .replace(/<br\s*\/?>/gi, ` `)
    .trim();
  if (text === ``) return { kind: `empty` };
  const fr = DATE_FR_RE.exec(text);
  if (fr) return { kind: `number`, value: Number(fr[3]) * 10000 + Number(fr[2]) * 100 + Number(fr[1]) };
  const iso = DATE_ISO_RE.exec(text);
  if (iso) return { kind: `number`, value: Number(iso[1]) * 10000 + Number(iso[2]) * 100 + Number(iso[3]) };
  const m = NUMBER_RE.exec(text);
  if (m) {
    const whole = m[2].replace(/[ \u00a0\u202f]/g, ``);
    const value = Number(`${m[1]}${whole}${m[3] ? `.${m[3].slice(1)}` : ``}`);
    if (Number.isFinite(value)) return { kind: `number`, value };
  }
  return { kind: `text`, value: text };
}

// Order of two keys: empty cells last whatever the direction, numbers before texts, then the direction applies inside each kind.
function compareKeys(a: SortKey, b: SortKey, dir: SortDir): number {
  if (a.kind === `empty` || b.kind === `empty`) return a.kind === b.kind ? 0 : a.kind === `empty` ? 1 : -1;
  if (a.kind !== b.kind) return a.kind === `number` ? -1 : 1;
  const sign = dir === `asc` ? 1 : -1;
  if (a.kind === `number` && b.kind === `number`) return sign * (a.value - b.value);
  return sign * COLLATOR.compare((a as { value: string }).value, (b as { value: string }).value);
}

// Where the rows go: `order[p]` is the number (from 0) of the row of data that takes the place p, and `mapRow` gives the new number of a row
// of the table (0 is the row of titles). Rows outside the data keep their place.
export interface SortPlan {
  order: number[];
  mapRow: (row: number) => number;
}

// Plan of the sort of the rows 1 to `last` by the column `col`, from the cells `keys` (the results as they are written in the note). Null
// when there is nothing to sort or when the rows are already in that order.
export function planSort(keys: string[][], col: number, dir: SortDir, last: number): SortPlan | null {
  if (last < 2) return null;
  const items = Array.from({ length: last }, (_unused, i) => ({ i, key: sortKey(keys[i + 1]?.[col] ?? ``) }));
  items.sort((a, b) => compareKeys(a.key, b.key, dir) || a.i - b.i);
  const order = items.map((x) => x.i);
  if (order.every((v, p) => v === p)) return null;
  const place = new Map<number, number>();
  order.forEach((old, p) => place.set(old, p));
  return { order, mapRow: (row) => (row >= 1 && row <= last ? 1 + (place.get(row - 1) ?? row - 1) : row) };
}

// Rows in the new order: the titles first, then the rows of data sorted, then what follows them (the row of totals).
export function applyOrder<T>(rows: T[], plan: SortPlan): T[] {
  return [rows[0], ...plan.order.map((i) => rows[i + 1]), ...rows.slice(plan.order.length + 1)];
}

// Cells of the window sorted: the formulas that are typed in the cells move with their row and the cells they use follow their own rows.
// `keys` holds the results of the cells. Null when nothing moves.
export function sortGrid(cells: string[][], keys: string[][], col: number, dir: SortDir, last: number): string[][] | null {
  const plan = planSort(keys, col, dir, last);
  if (!plan) return null;
  const moved = applyOrder(cells, plan).map((r) => [...r]);
  const formulas: Record<string, string> = {};
  cells.forEach((row, r) =>
    row.forEach((cell, c) => {
      if (r >= 1 && cell.trim().startsWith(`=`)) formulas[cellReference(c, r)] = cell.trim();
    })
  );
  const remapped = remapFormulas(formulas, { row: plan.mapRow, col: (c) => c });
  for (const [ref, formula] of Object.entries(remapped)) {
    const at = parseReference(ref);
    if (at && moved[at.row] && at.col < moved[at.row].length) moved[at.row][at.col] = formula;
  }
  return moved;
}
