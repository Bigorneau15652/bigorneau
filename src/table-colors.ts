// Colours of the cells of a table: a colour of the ground and a colour of the text for each cell, kept by row and column of the grid (row 0
// holds the titles) in the comment of the table. This module does not depend on Obsidian: it is tested with node --test.

export interface CellColor {
  // Colour of the ground, `#rrggbb`.
  b?: string;
  // Colour of the text, `#rrggbb`.
  t?: string;
}

// Colours offered for the ground of a cell and for its text.
export const GROUND_SWATCHES = [`#fff2a8`, `#d5f0c9`, `#cfe4fb`, `#ffd2d2`, `#ffdfb8`, `#e6d8f5`, `#e4e4e4`, `#1f4e79`];
export const TEXT_SWATCHES = [`#000000`, `#666666`, `#c00000`, `#c55a11`, `#2e7d32`, `#1f4e79`, `#6a1b9a`, `#ffffff`];

const COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const KEY_RE = /^(0|[1-9][0-9]{0,2}),(0|[1-9][0-9]?)$/;
const MAX_COLORS = 2000;

// Colours read from the comment of a table or given by a window: only the cells with a valid place and valid colours are kept, in the order
// of the rows and then of the columns.
export function cleanColors(raw: unknown): Record<string, CellColor> | undefined {
  if (typeof raw !== `object` || raw === null || Array.isArray(raw)) return undefined;
  const kept: { key: string; row: number; col: number; color: CellColor }[] = [];
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (kept.length >= MAX_COLORS) break;
    const at = KEY_RE.exec(key);
    if (!at || typeof value !== `object` || value === null) continue;
    const { b, t } = value as { b?: unknown; t?: unknown };
    const color: CellColor = {};
    if (typeof b === `string` && COLOR_RE.test(b)) color.b = b.toLowerCase();
    if (typeof t === `string` && COLOR_RE.test(t)) color.t = t.toLowerCase();
    if (color.b || color.t) kept.push({ key, row: Number(at[1]), col: Number(at[2]), color });
  }
  if (kept.length === 0) return undefined;
  kept.sort((a, b) => a.row - b.row || a.col - b.col);
  return Object.fromEntries(kept.map((k) => [k.key, k.color]));
}

// Black or white, whichever is read best on a ground.
export function textOn(ground: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(ground.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  const light = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return (light + 0.05) / 0.05 >= 1.05 / (light + 0.05) ? `#000000` : `#ffffff`;
}

// Colour of the text of a cell: the one chosen, else black or white on a chosen ground, else the usual one (undefined).
export function cellTextColor(color: CellColor | undefined): string | undefined {
  return color?.t ?? (color?.b ? textOn(color.b) : undefined);
}
