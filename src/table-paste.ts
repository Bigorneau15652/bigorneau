// Collage de cellules copiees dans un tableur (Excel, LibreOffice Calc, Google Sheets...) dans un tableau Markdown de la note : le
// texte brut du presse-papiers (colonnes separees par des tabulations, lignes par des retours a la ligne) est lu, puis ecrit dans les
// cellules a partir de la cellule visee. Le tableau grandit si besoin, sans rien couper. Ce module ne depend pas d'Obsidian : il se
// teste avec node --test.
import { currentLang, t } from "./i18n";
import { adjustStyle, findTable, replaceTable, splitCells, TableData } from "./table-edit";
import { dropFormulasIn } from "./table-formula";

// Cellules lues dans le texte du presse-papiers : une liste de lignes, toutes de meme largeur. Renvoie null s'il n'y a aucune cellule.
// Une cellule entre guillemets (celle qui contient une tabulation, un retour a la ligne ou un guillemet) est lue en entier, ses
// guillemets doublés redevenant un seul guillemet.
export function parseSpreadsheet(plain: string): string[][] | null {
  const text = plain.replace(/\r\n?/g, `\n`);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = ``;
  let i = 0;
  const endCell = (): void => {
    row.push(cell);
    cell = ``;
  };
  while (i < text.length) {
    const ch = text[i];
    if (ch === `"` && cell === ``) {
      // Cellule entre guillemets : elle se termine au guillemet suivi d'une tabulation, d'un retour a la ligne ou de la fin.
      let j = i + 1;
      let quoted = ``;
      let closed = false;
      while (j < text.length) {
        if (text[j] === `"`) {
          if (text[j + 1] === `"`) {
            quoted += `"`;
            j += 2;
            continue;
          }
          closed = true;
          j++;
          break;
        }
        quoted += text[j];
        j++;
      }
      if (closed && (j >= text.length || text[j] === `\t` || text[j] === `\n`)) {
        cell = quoted;
        i = j;
        continue;
      }
      // Guillemet sans fin : il est garde tel quel, comme du texte ordinaire.
    }
    if (ch === `\t`) {
      endCell();
      i++;
    } else if (ch === `\n`) {
      endCell();
      rows.push(row);
      row = [];
      i++;
    } else {
      cell += ch;
      i++;
    }
  }
  if (cell !== `` || row.length > 0) {
    endCell();
    rows.push(row);
  }
  if (rows.length === 0) return null;
  const width = Math.max(...rows.map((r) => r.length));
  return rows.map((r) => {
    const padded = r.map(markdownCell);
    while (padded.length < width) padded.push(``);
    return padded;
  });
}

// Ligne de separation d'un tableau Markdown (| --- | :---: |) : ses cellules ne contiennent que des tirets et des deux-points.
const SEPARATOR_CELL_RE = /^:?-+:?$/;

// A table written in Markdown (copied from a note in the source mode, or from a .md file) read as cells: one list per row, all of the
// same width, the separator row (| --- | --- |) removed, the cells without the bars of the rows. A bar protected by a backslash stays
// inside its cell. Null when the text does not look like a Markdown table: a tab (the text then comes from a spreadsheet), a line without
// bar, a single cell, or a single line that does not start and end with a bar.
export function parseMarkdownTable(plain: string): string[][] | null {
  if (plain.includes(`\t`)) return null;
  const lines = plain
    .replace(/\r\n?/g, `\n`)
    .split(`\n`)
    .map((l) => l.trim())
    // The comment line of the style of a table (%% mmw-table {...} %%) and the line of its name (Tableau : ...) are not cells.
    .filter((l) => l !== `` && !/^%%.*%%$/.test(l) && !/^(Tableau|Table)[ \u00a0]*:/i.test(l));
  if (lines.length === 0) return null;
  const hasBar = (l: string): boolean => /(^|[^\\])\|/.test(l);
  if (!lines.every(hasBar)) return null;
  const framed = (l: string): boolean => l.startsWith(`|`) && l.endsWith(`|`);
  // A single line must be a whole row, with its bars at both ends: otherwise it is a sentence that holds a bar.
  if (lines.length === 1 && !framed(lines[0])) return null;
  const rows: string[][] = [];
  for (const line of lines) {
    const cells = splitCells(line);
    if (cells.length > 0 && cells.every((c) => SEPARATOR_CELL_RE.test(c))) continue;
    rows.push(cells);
  }
  if (rows.length === 0) return null;
  const width = Math.max(...rows.map((r) => r.length));
  if (width < 2) return null;
  return rows.map((r) => {
    const padded = [...r];
    while (padded.length < width) padded.push(``);
    return padded;
  });
}

// Texte d'une cellule du tableur ecrit pour une cellule de tableau Markdown : espaces des bords retires, barre protegee, retour a la
// ligne remplace par la balise <br>.
export function markdownCell(raw: string): string {
  return raw
    .replace(/\n/g, `<br>`)
    .replace(/\t/g, ` `)
    .replace(/\|/g, `\\|`)
    .trim();
}

// Vrai si le presse-papiers ressemble a des cellules de tableur : au moins deux cellules, c'est-a-dire une tabulation entre deux
// valeurs ou plusieurs lignes issues d'un tableau HTML.
export function looksLikeSpreadsheet(plain: string, html = ``): boolean {
  if (parseMarkdownTable(plain)) return true;
  const cells = parseSpreadsheet(plain);
  if (!cells) return false;
  const many = cells.length > 1 || cells[0].length > 1;
  if (!many) return false;
  if (plain.includes(`\t`)) return true;
  return /<table[\s>]/i.test(html);
}

export interface PasteResult {
  data: TableData;
  rowsAdded: number;
  colsAdded: number;
  rows: number;
  cols: number;
}

// Ecrit les cellules dans le tableau, la premiere dans la cellule (row, col) ; ligne 0 : l'en-tete. Les lignes et les colonnes qui
// manquent sont ajoutees a droite et en bas ; les cellules du tableau en dehors du collage ne changent pas.
export function fillTable(data: TableData, row: number, col: number, cells: string[][]): PasteResult {
  const rows = data.rows.map((r) => [...r]);
  const align = [...data.align];
  const height = cells.length;
  const width = Math.max(...cells.map((r) => r.length));
  const startRow = Math.max(0, row);
  const startCol = Math.max(0, col);
  const neededCols = startCol + width;
  const neededRows = startRow + height;
  let colsAdded = 0;
  while (align.length < neededCols) {
    align.push(`none`);
    colsAdded++;
  }
  for (const r of rows) while (r.length < align.length) r.push(``);
  let rowsAdded = 0;
  while (rows.length < neededRows) {
    rows.push(align.map(() => ``));
    rowsAdded++;
  }
  cells.forEach((line, i) => line.forEach((value, j) => (rows[startRow + i][startCol + j] = value)));
  return { data: { rows, align }, rowsAdded, colsAdded, rows: height, cols: width };
}

export interface TablePaste {
  text: string;
  message: string;
}

// Message affiche apres un collage : les dimensions collees, puis l'agrandissement du tableau s'il a eu lieu.
export function pasteMessage(r: Pick<PasteResult, `rows` | `cols` | `rowsAdded` | `colsAdded`>, markdown = false): string {
  const base = markdown ? t(`Tableau Markdown : {0} ligne(s) et {1} colonne(s) collée(s).`, String(r.rows), String(r.cols)) : t(`Tableur : {0} ligne(s) et {1} colonne(s) collée(s).`, String(r.rows), String(r.cols));
  if (r.rowsAdded === 0 && r.colsAdded === 0) return base;
  return `${base} ${t(`Lignes ajoutées : {0}. Colonnes ajoutées : {1}.`, String(r.rowsAdded), String(r.colsAdded))}`;
}

// Nouveau texte de la note quand les cellules du tableur sont collees dans le tableau qui contient le decalage donne, a partir de la
// cellule (row, col). Renvoie null hors tableau ou sans cellule.
export function pasteIntoTable(text: string, offset: number, target: { row: number; col: number }, plain: string): TablePaste | null {
  // A table copied in Markdown is read before the text of a spreadsheet: its cells are between bars, not between tabs.
  const markdown = parseMarkdownTable(plain);
  const cells = markdown ?? parseSpreadsheet(plain);
  if (!cells) return null;
  const found = findTable(text, offset);
  if (!found) return null;
  const result = fillTable({ rows: found.rows, align: found.align }, target.row, target.col, cells);
  // A value pasted over a cell that held a formula replaces it; the other formulas are calculated again with the new values.
  const row1 = Math.max(0, target.row);
  const col1 = Math.max(0, target.col);
  const block = { row1, row2: row1 + result.rows - 1, col1, col2: col1 + result.cols - 1 };
  const written = adjustStyle(replaceTable(text, found, result.data), offset, (s) => (s.formulas ? { ...s, formulas: dropFormulasIn(s.formulas, block) } : s), currentLang() === `fr`);
  return { text: written, message: pasteMessage(result, markdown !== null) };
}
