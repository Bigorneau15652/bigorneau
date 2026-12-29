// Formulas of a table, written as in a spreadsheet: `=A1*B1`, `=SOMME(B1:B8)`, `=MOYENNE(B1;B3;B5)`. The columns have letters (A, B, ...) and
// the rows of data have numbers (the row of titles has none: the first row of data is row 1). Numbers can be typed with a comma or a
// point. Several cells are separated by a semicolon, a range of cells is written with a colon. Function names are French, with the
// English names accepted. This module does not depend on Obsidian: it is used by the window of the table, by the command that
// recalculates a table and by the export, and it is tested with node --test.
import { autoDecimals, ColumnFormat, readDigits, reformatCell, separateThousands, unmarkCell, writeDigits } from "./table-format";

// Functions of a row or of a column of totals, as in the list of an Excel table: the name of the function in the formulas, in the order of
// the list. An empty name means that nothing is calculated.
export const TOTAL_FUNCTIONS = [`MOYENNE`, `NBVAL`, `NB`, `MAX`, `MIN`, `SOMME`, `ECARTYPE`, `VAR`];

// Text shown in a cell whose formula cannot be calculated.
export const ERR_SYNTAX = `#ERREUR`;
export const ERR_VALUE = `#VALEUR`;
export const ERR_DIV = `#DIV/0`;
export const ERR_CYCLE = `#CYCLE`;

export interface FormulaOptions {
  // Number of decimals of the results (0 to 4), or null for automatic: at most 2 decimals, without useless zeros.
  decimals: number | null;
  // Decimal separator of the results: a comma (French) or a point (English).
  comma: boolean;
  // Format of the numbers of the columns (by column, from 0).
  formats?: Record<string, ColumnFormat>;
  // Separate the thousands of the numbers.
  thousands?: boolean;
}

export interface Evaluated {
  // Cells of the table where each formula is replaced by its result (or by an error code).
  values: string[][];
  // Formulas found in the cells, by reference of the cell (`C1`).
  formulas: Record<string, string>;
}

// Name of a column: A to Z, then AA, AB and so on.
export function columnName(index: number): string {
  let n = index + 1;
  let out = ``;
  while (n > 0) {
    const rest = (n - 1) % 26;
    out = String.fromCharCode(65 + rest) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

// Reference of a cell: column index from 0 and row of data from 1 (`C1`).
export function cellReference(col: number, row: number): string {
  return `${columnName(col)}${row}`;
}

const REF_RE = /^([A-Za-z]{1,2})([0-9]{1,3})$/;

// Column index (from 0) and row of data (from 1) of a reference, or null when the text is not a reference.
export function parseReference(ref: string): { col: number; row: number } | null {
  const m = REF_RE.exec(ref);
  if (!m) return null;
  let col = 0;
  for (const ch of m[1].toUpperCase()) col = col * 26 + (ch.charCodeAt(0) - 64);
  const row = Number(m[2]);
  return row >= 1 ? { col: col - 1, row } : null;
}

// A formula is kept in a comment of the note: a percent sign would end it, so it is refused, and so are control characters.
export function isStorableFormula(f: string): boolean {
  return f.startsWith(`=`) && f.length <= 200 && f.indexOf(`%`) < 0 && !/[\u0000-\u001f]/.test(f);
}

class FormulaError extends Error {
  constructor(public code: string) {
    super(code);
  }
}

// ---------------------------------------------------------------- reading

type Token = { t: `num`; v: number } | { t: `word`; v: string } | { t: `op`; v: string };

function tokenize(src: string): Token[] {
  const out: Token[] = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch) || ch === `\u00a0` || ch === `\u202f`) {
      i++;
    } else if (/[0-9.,]/.test(ch)) {
      // A number: digits with one decimal separator (comma or point).
      const m = /^[0-9]*[.,]?[0-9]+|^[0-9]+[.,]?/.exec(src.slice(i));
      if (!m || m[0] === ``) throw new FormulaError(ERR_SYNTAX);
      out.push({ t: `num`, v: Number(m[0].replace(`,`, `.`)) });
      i += m[0].length;
    } else if (/[A-Za-z\u00c0-\u017f]/.test(ch)) {
      const m = /^[A-Za-z\u00c0-\u017f]+[0-9]*/.exec(src.slice(i));
      if (!m) throw new FormulaError(ERR_SYNTAX);
      out.push({ t: `word`, v: m[0] });
      i += m[0].length;
    } else if (`+-*/():;`.includes(ch)) {
      out.push({ t: `op`, v: ch });
      i++;
    } else throw new FormulaError(ERR_SYNTAX);
  }
  return out;
}

type Node =
  | { k: `num`; v: number }
  | { k: `ref`; col: number; row: number }
  | { k: `range`; c1: number; r1: number; c2: number; r2: number }
  | { k: `neg`; a: Node }
  | { k: `bin`; op: string; a: Node; b: Node }
  | { k: `call`; name: string; args: Node[] };

// Name of a function without accents and in capitals, to compare it with the known names.
function plainName(name: string): string {
  return name.normalize(`NFD`).replace(/[\u0300-\u036f]/g, ``).toUpperCase();
}

class Parser {
  private pos = 0;
  constructor(private tokens: Token[]) {}

  // Whole formula: an expression that uses all the tokens.
  parse(): Node {
    const node = this.expr();
    if (this.pos < this.tokens.length) throw new FormulaError(ERR_SYNTAX);
    return node;
  }

  private peekOp(): string | null {
    const tok = this.tokens[this.pos];
    return tok && tok.t === `op` ? tok.v : null;
  }

  private expr(): Node {
    let left = this.term();
    for (let op = this.peekOp(); op === `+` || op === `-`; op = this.peekOp()) {
      this.pos++;
      left = { k: `bin`, op, a: left, b: this.term() };
    }
    return left;
  }

  private term(): Node {
    let left = this.unary();
    for (let op = this.peekOp(); op === `*` || op === `/`; op = this.peekOp()) {
      this.pos++;
      left = { k: `bin`, op, a: left, b: this.unary() };
    }
    return left;
  }

  private unary(): Node {
    const op = this.peekOp();
    if (op === `-`) {
      this.pos++;
      return { k: `neg`, a: this.unary() };
    }
    if (op === `+`) {
      this.pos++;
      return this.unary();
    }
    return this.primary();
  }

  private primary(): Node {
    const tok = this.tokens[this.pos];
    if (!tok) throw new FormulaError(ERR_SYNTAX);
    this.pos++;
    if (tok.t === `num`) return { k: `num`, v: tok.v };
    if (tok.t === `op`) {
      if (tok.v !== `(`) throw new FormulaError(ERR_SYNTAX);
      const inner = this.expr();
      if (this.peekOp() !== `)`) throw new FormulaError(ERR_SYNTAX);
      this.pos++;
      return inner;
    }
    // A word followed by an opening parenthesis is a function, otherwise it is a cell (or the start of a range of cells).
    if (this.peekOp() === `(`) {
      this.pos++;
      const args: Node[] = [];
      if (this.peekOp() === `)`) {
        this.pos++;
        return { k: `call`, name: plainName(tok.v), args };
      }
      for (;;) {
        args.push(this.argument());
        const op = this.peekOp();
        this.pos++;
        if (op === `)`) break;
        if (op !== `;`) throw new FormulaError(ERR_SYNTAX);
      }
      return { k: `call`, name: plainName(tok.v), args };
    }
    return this.reference(tok.v);
  }

  // Argument of a function: an expression, or a range of cells.
  private argument(): Node {
    const tok = this.tokens[this.pos];
    const next = this.tokens[this.pos + 1];
    if (tok && tok.t === `word` && next && next.t === `op` && next.v === `:`) {
      this.pos += 2;
      const end = this.tokens[this.pos];
      if (!end || end.t !== `word`) throw new FormulaError(ERR_SYNTAX);
      this.pos++;
      const a = this.reference(tok.v);
      const b = this.reference(end.v);
      if (a.k !== `ref` || b.k !== `ref`) throw new FormulaError(ERR_SYNTAX);
      return { k: `range`, c1: Math.min(a.col, b.col), r1: Math.min(a.row, b.row), c2: Math.max(a.col, b.col), r2: Math.max(a.row, b.row) };
    }
    return this.expr();
  }

  private reference(word: string): Node {
    const ref = parseReference(word);
    if (!ref) throw new FormulaError(ERR_SYNTAX);
    return { k: `ref`, col: ref.col, row: ref.row };
  }
}

// Functions whose result is not in the unit of the column: a number of cells, or a squared unit.
const NO_UNIT_FUNCTIONS = [`NB`, `COUNT`, `NBVAL`, `COUNTA`, `VAR`];

// ---------------------------------------------------------------- values of the cells

// Number written in a cell (with a comma or a point, spaces allowed between the groups of digits), or null when the text is not a number.
export function parseNumber(text: string): number | null {
  const s = text.replace(/[\s\u00a0\u202f]/g, ``).replace(`,`, `.`);
  if (!/^[+-]?([0-9]+(\.[0-9]*)?|\.[0-9]+)$/.test(s)) return null;
  const v = Number(s);
  return Number.isFinite(v) ? v : null;
}

// Result written in the note: a point or a comma, the chosen number of decimals (automatic: at most 2, without useless zeros).
export function formatNumber(v: number, opts: FormulaOptions): string {
  let s = opts.decimals === null ? v.toFixed(2) : v.toFixed(opts.decimals);
  if (opts.decimals === null && s.includes(`.`)) s = s.replace(/0+$/, ``).replace(/\.$/, ``);
  if (/^-0(\.0*)?$/.test(s)) s = s.slice(1);
  return opts.comma ? s.replace(`.`, `,`) : s;
}

type CellValue = { k: `num`; v: number } | { k: `empty` } | { k: `text` };

// Result of the formulas of a table. `cells` holds the rows as they are typed (first row: the titles, which are never formulas).
export function applyFormulas(cells: string[][], opts: FormulaOptions): Evaluated {
  const formulas: Record<string, string> = {};
  const asts = new Map<string, Node | FormulaError>();
  cells.forEach((row, r) => {
    if (r === 0) return;
    row.forEach((cell, c) => {
      const text = (cell ?? ``).trim();
      if (!text.startsWith(`=`)) return;
      const key = cellReference(c, r);
      if (isStorableFormula(text)) formulas[key] = text;
      try {
        asts.set(key, new Parser(tokenize(text.slice(1))).parse());
      } catch (e) {
        asts.set(key, e instanceof FormulaError ? e : new FormulaError(ERR_SYNTAX));
      }
    });
  });
  const memo = new Map<string, CellValue | FormulaError>();
  const visiting = new Set<string>();

  // Value of a cell of data (column from 0, row of data from 1).
  const valueAt = (col: number, row: number): CellValue => {
    const key = cellReference(col, row);
    const ast = asts.get(key);
    if (ast === undefined) {
      // A result written in bold (the cells of a row or of a column of totals) is still a number.
      const raw = unmarkCell((cells[row]?.[col] ?? ``).trim()).inner.trim();
      if (raw === ``) return { k: `empty` };
      // In a column of percentages, `45 %` counts as 0.45, as in a spreadsheet.
      const format = opts.formats?.[String(col)];
      const digits = format ? readDigits(raw, format.u) : null;
      const n = format ? (digits === null ? null : Number(digits) / (format.u === `%` ? 100 : 1)) : parseNumber(raw);
      return n === null ? { k: `text` } : { k: `num`, v: n };
    }
    const done = memo.get(key);
    if (done) {
      if (done instanceof FormulaError) throw done;
      return done;
    }
    if (visiting.has(key)) throw new FormulaError(ERR_CYCLE);
    visiting.add(key);
    try {
      if (ast instanceof FormulaError) throw ast;
      const v = number(ast);
      const out: CellValue = { k: `num`, v };
      memo.set(key, out);
      return out;
    } catch (e) {
      const err = e instanceof FormulaError ? e : new FormulaError(ERR_SYNTAX);
      memo.set(key, err);
      throw err;
    } finally {
      visiting.delete(key);
    }
  };

  // Numbers (and number of filled cells) of an argument of a function: a range or a cell ignores the text and the empty cells.
  const collect = (node: Node, into: { nums: number[]; filled: number }): void => {
    if (node.k === `range`) {
      for (let r = node.r1; r <= node.r2; r++) {
        for (let c = node.c1; c <= node.c2; c++) {
          const v = valueAt(c, r);
          if (v.k === `num`) into.nums.push(v.v);
          if (v.k !== `empty`) into.filled++;
        }
      }
    } else if (node.k === `ref`) {
      const v = valueAt(node.col, node.row);
      if (v.k === `num`) into.nums.push(v.v);
      if (v.k !== `empty`) into.filled++;
    } else {
      into.nums.push(number(node));
      into.filled++;
    }
  };

  const call = (name: string, args: Node[]): number => {
    const into = { nums: [] as number[], filled: 0 };
    for (const a of args) collect(a, into);
    const n = into.nums;
    const sum = n.reduce((a, b) => a + b, 0);
    switch (name) {
      case `SOMME`:
      case `SUM`:
        return sum;
      case `MOYENNE`:
      case `AVERAGE`:
        if (n.length === 0) throw new FormulaError(ERR_DIV);
        return sum / n.length;
      case `MIN`:
        return n.length === 0 ? 0 : Math.min(...n);
      case `MAX`:
        return n.length === 0 ? 0 : Math.max(...n);
      case `NB`:
      case `COUNT`:
        return n.length;
      case `NBVAL`:
      case `COUNTA`:
        return into.filled;
      case `VAR`:
      case `ECARTYPE`:
      case `STDEV`: {
        if (n.length < 2) throw new FormulaError(ERR_DIV);
        const mean = sum / n.length;
        const variance = n.reduce((a, b) => a + (b - mean) * (b - mean), 0) / (n.length - 1);
        return name === `VAR` ? variance : Math.sqrt(variance);
      }
      default:
        throw new FormulaError(ERR_SYNTAX);
    }
  };

  const number = (node: Node): number => {
    switch (node.k) {
      case `num`:
        return node.v;
      case `ref`: {
        const v = valueAt(node.col, node.row);
        if (v.k === `text`) throw new FormulaError(ERR_VALUE);
        return v.k === `num` ? v.v : 0;
      }
      case `range`:
        throw new FormulaError(ERR_SYNTAX);
      case `neg`:
        return -number(node.a);
      case `bin`: {
        const a = number(node.a);
        const b = number(node.b);
        if (node.op === `+`) return a + b;
        if (node.op === `-`) return a - b;
        if (node.op === `*`) return a * b;
        if (b === 0) throw new FormulaError(ERR_DIV);
        return a / b;
      }
      case `call`:
        return call(node.name, node.args);
    }
  };

  const values = cells.map((row, r) =>
    row.map((cell, c) => {
      if (r === 0) return cell;
      const key = cellReference(c, r);
      const format = opts.formats?.[String(c)];
      const ast = asts.get(key);
      // A typed number takes the format of its column.
      const thousands = opts.thousands === true;
      if (ast === undefined) {
        if (format) return reformatCell(cell ?? ``, format, format, opts.decimals, opts.comma, thousands);
        return thousands ? separateThousands(cell ?? ``, true, true) : cell;
      }
      try {
        const v = valueAt(c, r);
        if (v.k !== `num`) return ERR_SYNTAX;
        if (!Number.isFinite(v.v)) return ERR_VALUE;
        if (!format || (!(ast instanceof FormulaError) && ast.k === `call` && NO_UNIT_FUNCTIONS.includes(ast.name))) {
          return thousands ? separateThousands(formatNumber(v.v, opts), true, false) : formatNumber(v.v, opts);
        }
        const written = formatNumber(v.v * (format.u === `%` ? 100 : 1), { decimals: opts.decimals ?? autoDecimals(format), comma: false });
        return writeDigits(written, format, 0, opts.comma, thousands);
      } catch (e) {
        return e instanceof FormulaError ? e.code : ERR_SYNTAX;
      }
    })
  );
  return { values, formulas };
}

// Rows of a table as they are typed: each cell that holds a formula shows it instead of its result.
export function mergeFormulas(rows: string[][], formulas: Record<string, string> | undefined): string[][] {
  const out = rows.map((r) => [...r]);
  if (!formulas) return out;
  for (const [key, formula] of Object.entries(formulas)) {
    const ref = parseReference(key);
    if (!ref || ref.row >= out.length || ref.col >= (out[ref.row]?.length ?? 0)) continue;
    out[ref.row][ref.col] = formula;
  }
  return out;
}

// ---------------------------------------------------------------- rows and columns that move

// Where the rows and the columns go when some are added, deleted or moved: the new number of a row (from 0, the titles) or of a column
// (from 0), or null when it disappears. A change of rows leaves the columns where they are, and the other way round.
export interface CellMapper {
  row: (row: number) => number | null;
  col: (col: number) => number | null;
}

const REF_IN_TEXT_RE = /([A-Za-z]{1,2})([0-9]{1,3})(?![0-9A-Za-z(])/g;

// Formulas after a change of the rows or columns, as a spreadsheet does it: the formula follows its cell and the cells it uses follow
// theirs. A formula that uses a cell which disappeared keeps a #REF in its place and shows an error; a formula whose own cell disappeared
// is dropped.
export function remapFormulas(formulas: Record<string, string>, map: CellMapper): Record<string, string> {
  const where = (col: number, row: number): { col: number; row: number } | null => {
    const c = map.col(col);
    const r = map.row(row);
    return c === null || r === null ? null : { col: c, row: r };
  };
  const out: Record<string, string> = {};
  for (const [key, formula] of Object.entries(formulas)) {
    const at = parseReference(key);
    const to = at ? where(at.col, at.row) : null;
    if (!to) continue;
    out[cellReference(to.col, to.row)] = formula.replace(REF_IN_TEXT_RE, (match: string, _letters: string, _digits: string, offset: number) => {
      // A reference never follows a letter or a digit: that would be the end of a longer word.
      if (offset > 0 && /[A-Za-z0-9]/.test(formula[offset - 1])) return match;
      const ref = parseReference(match);
      const moved = ref ? where(ref.col, ref.row) : null;
      return ref ? (moved ? cellReference(moved.col, moved.row) : `#REF`) : match;
    });
  }
  return out;
}

// Formulas without the ones whose cell is in the given block of cells (rows and columns from the first to the last, included): a value
// pasted over a formula replaces it.
export function dropFormulasIn(formulas: Record<string, string>, block: { row1: number; row2: number; col1: number; col2: number }): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, formula] of Object.entries(formulas)) {
    const at = parseReference(key);
    if (at && at.row >= block.row1 && at.row <= block.row2 && at.col >= block.col1 && at.col <= block.col2) continue;
    out[key] = formula;
  }
  return out;
}
