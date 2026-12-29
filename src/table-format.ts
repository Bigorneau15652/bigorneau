// Format of the numbers of a column of a table (a unit written after the number: nothing, €, %, or a unit typed by the user) and separator
// between the groups of thousands, chosen for the whole table. The text of the cells of the note is rewritten with the format. A number that is typed
// keeps all its digits: it is only completed with zeros up to the number of decimals, never rounded. This module does not depend on
// Obsidian: it is tested with node --test.

export interface ColumnFormat {
  // Unit written after the number: empty for a plain number.
  u: string;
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
    const { u } = value as { u?: unknown };
    if (typeof u === `string` && isValidUnit(u)) out[key] = { u };
  }
  return Object.keys(out).length === 0 ? undefined : out;
}

// A cell without its marks of bold and italic, and the marks themselves.
export function unmarkCell(text: string): { mark: string; inner: string } {
  const m = /^(\*{1,3}|_{1,3})([^*_](?:.*[^*_])?)\1$/.exec(text.trim());
  return m ? { mark: m[1], inner: m[2] } : { mark: ``, inner: text };
}

// Digits of the whole part with a space between the groups of thousands.
function group(whole: string): string {
  return whole.replace(/\B(?=([0-9]{3})+$)/g, NUMBER_SPACE);
}

// A cell of a column without a format, with its thousands separated (`on`) or joined again. Only a cell that holds a number alone changes,
// and its decimal separator stays. A number that starts with 0 (a code, a telephone number) is left as it is, and so is a year typed
// between 1900 and 2099 when `keepYears` is set.
export function separateThousands(text: string, on: boolean, keepYears: boolean): string {
  const { mark, inner } = unmarkCell(text);
  const m = /^([+-]?)([0-9]+|[0-9]{1,3}(?:[ \u00a0\u202f][0-9]{3})+)([.,][0-9]*)?$/.exec(inner.trim());
  if (!m) return text;
  const whole = m[2].replace(/[ \u00a0\u202f]/g, ``);
  if (whole.length > 1 && whole.startsWith(`0`)) return text;
  const year = keepYears && m[1] === `` && m[3] === undefined && /^(19|20)[0-9]{2}$/.test(whole);
  return `${mark}${m[1]}${on && !year ? group(whole) : whole}${m[3] ?? ``}${mark}`;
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
export function writeDigits(digits: string, format: ColumnFormat, decimals: number, comma: boolean, thousands: boolean): string {
  const m = DIGITS_RE.exec(digits);
  if (!m) return digits;
  let frac = m[3] ?? ``;
  while (frac.length < decimals) frac += `0`;
  const number = `${m[1]}${thousands ? group(m[2]) : m[2]}${frac === `` ? `` : `${comma ? `,` : `.`}${frac}`}`;
  return format.u === `` ? number : `${number}${NUMBER_SPACE}${format.u}`;
}

// Decimals that a column shows when the table does not choose a number of them: two for an amount of money, else only the ones needed.
export function autoDecimals(format: ColumnFormat): number | null {
  return format.u === `€` || format.u === `$` || format.u === `£` ? 2 : null;
}

// Cell of a column whose format changes from `from` to `to` (undefined: no format): a number is written again, the rest is left as it is.
export function reformatCell(text: string, from: ColumnFormat | undefined, to: ColumnFormat | undefined, decimals: number | null, comma: boolean, thousands: boolean): string {
  const { mark, inner } = unmarkCell(text);
  const digits = readDigits(inner, from?.u ?? to?.u ?? ``);
  if (digits === null) return text;
  let out: string;
  if (to) out = writeDigits(digits, to, decimals ?? autoDecimals(to) ?? 0, comma, thousands);
  else {
    const plain = comma ? digits.replace(`.`, `,`) : digits;
    out = thousands ? separateThousands(plain, true, true) : plain;
  }
  return `${mark}${out}${mark}`;
}
