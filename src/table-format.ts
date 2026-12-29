// Format of the numbers of a column of a table: a unit written after the number (nothing, €, %, or a unit typed by the user) and, if asked
// for, a separator between the groups of thousands. The text of the cells of the note is rewritten with the format. A number that is typed
// keeps all its digits: it is only completed with zeros up to the number of decimals, never rounded. This module does not depend on
// Obsidian: it is tested with node --test.

export interface ColumnFormat {
  // Unit written after the number: empty for a plain number.
  u: string;
  // Separate the thousands.
  t: boolean;
}

// The space between the groups of thousands and before the unit: it does not let a number be cut at the end of a line.
export const NUMBER_SPACE = `\u00a0`;

const UNIT_RE = /^[A-Za-zÀ-ÖØ-öø-ÿ€$£°µΩ][A-Za-zÀ-ÖØ-öø-ÿ0-9€$£°µΩ²³₂₃·./ -]{0,11}$/;
const DIGITS_RE = /^([+-]?)([0-9]*)(?:[.,]([0-9]*))?$/;

// Whether a text can be used as a unit (it must not break the table or the comment that records the choice).
export function isValidUnit(unit: string): boolean {
  return unit === `` || unit === `%` || (UNIT_RE.test(unit) && unit === unit.trim());
}

// Formats read from the comment of a table or given by a window: only the columns with a valid column number and a valid unit are kept.
export function cleanFormats(raw: unknown): Record<string, ColumnFormat> | undefined {
  if (typeof raw !== `object` || raw === null || Array.isArray(raw)) return undefined;
  const out: Record<string, ColumnFormat> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!/^(0|[1-9][0-9]?)$/.test(key) || typeof value !== `object` || value === null) continue;
    const { u, t } = value as { u?: unknown; t?: unknown };
    if (typeof u === `string` && isValidUnit(u)) out[key] = { u, t: t === true };
  }
  return Object.keys(out).length === 0 ? undefined : out;
}

// Digits of a number written in a cell, with a point as decimal separator, whatever the spaces between its groups and the unit after it.
// Null when the text is not a number.
export function readDigits(text: string, unit: string): string | null {
  let s = text.trim();
  if (unit !== `` && s.endsWith(unit)) s = s.slice(0, -unit.length);
  s = s.replace(/[\s\u00a0\u202f]/g, ``);
  const m = DIGITS_RE.exec(s);
  if (!m || (m[2] === `` && (m[3] ?? ``) === ``)) return null;
  return `${m[1]}${m[2] === `` ? `0` : m[2]}${m[3] ? `.${m[3]}` : ``}`;
}

// Digits (with a point) written with a format: completed with zeros up to `decimals`, thousands separated if asked, unit after the number.
export function writeDigits(digits: string, format: ColumnFormat, decimals: number, comma: boolean): string {
  const m = DIGITS_RE.exec(digits);
  if (!m) return digits;
  let whole = m[2];
  let frac = m[3] ?? ``;
  while (frac.length < decimals) frac += `0`;
  if (format.t) whole = whole.replace(/\B(?=([0-9]{3})+$)/g, NUMBER_SPACE);
  const number = `${m[1]}${whole}${frac === `` ? `` : `${comma ? `,` : `.`}${frac}`}`;
  return format.u === `` ? number : `${number}${NUMBER_SPACE}${format.u}`;
}

// Decimals that a column shows when the table does not choose a number of them: two for an amount of money, else only the ones needed.
export function autoDecimals(format: ColumnFormat): number | null {
  return format.u === `€` || format.u === `$` || format.u === `£` ? 2 : null;
}

// Cell of a column whose format changes from `from` to `to` (undefined: no format): a number is written again, the rest is left as it is.
export function reformatCell(text: string, from: ColumnFormat | undefined, to: ColumnFormat | undefined, decimals: number | null, comma: boolean): string {
  const bold = /^\*\*(.+)\*\*$/.exec(text.trim());
  const digits = readDigits(bold ? bold[1] : text, from?.u ?? to?.u ?? ``);
  if (digits === null) return text;
  const plain = comma ? digits.replace(`.`, `,`) : digits;
  const out = to ? writeDigits(digits, to, decimals ?? autoDecimals(to) ?? 0, comma) : plain;
  return bold ? `**${out}**` : out;
}
