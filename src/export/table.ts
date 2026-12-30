// Export de haute qualite : composition d'un tableau. Style sobre (filet en haut, filet sous la ligne d'en-tete, filet en
// bas, en-tete en gras, pas de quadrillage). Largeur des colonnes adaptee au contenu, texte des cellules compose comme celui
// d'un paragraphe, alignement des colonnes repris du Markdown. Un tableau long se coupe entre deux lignes : l'en-tete est
// repete en haut de la page suivante (voir paginate.ts).
import { cellTextColor } from "../table-colors";
import type { TableStyle } from "../table-marker";
import type { ColumnAlign } from "./doc-tree";
import { FontStyle, measureText } from "./font-metrics";
import { InlineText, plainOf } from "./inline";
import type { TypesetParagraph } from "./paragraph";
import { INF_PENALTY } from "./tex-params";
import type { Row, RowCell } from "./typeset";

// Espace entre deux colonnes et marges verticales d'une ligne du tableau, en points.
export const TABLE_GAP = 12;
export const TABLE_PAD_TOP = 2;
export const TABLE_PAD_BOTTOM = 2;
const MIN_COLUMN = 18;
// A table whose words and numbers do not fit in the text width gets closer columns, then smaller characters, down to this share of the size.
const TIGHT_GAP = 6;
const MIN_SCALE = 0.6;
// Words are cut at ordinary spaces only: a non-breaking space (between the groups of thousands, before a unit) never cuts a number.
const BREAKING_SPACES = /[ \t\r\n]+/;
// Space between the edge of a filled table (dark header or striped rows) and its text, in points: a fill that stops exactly where the text
// starts and ends touches the letters, and the last column has no reserve when its text is a little wider than measured.
export const TABLE_EDGE_PAD = 4;

export interface TableOptions {
  textWidth: number;
  fontSize: number;
  leading: number;
  // Prepare le texte d'une cellule (notes de bas de page, renvois, mise en forme).
  prepare(text: string): InlineText;
  // Compose le texte d'une cellule dans la largeur donnee, au fer a gauche.
  typeset(text: InlineText, width: number, style: FontStyle, size: number): TypesetParagraph;
}

export interface TableLayout {
  rows: Row[];
  width: number;
  height: number;
  // Lignes de l'en-tete (copies sans lien avec les autres), a repeter apres un saut de page.
  header: Row[];
}

// Largeurs des colonnes : largeur naturelle si le tableau tient, sinon partage de la place disponible entre les colonnes
// selon ce que chacune peut gagner a etre elargie (jamais en dessous du mot le plus long).
export function columnWidths(natural: number[], min: number[], available: number): number[] {
  const sum = (a: number[]): number => a.reduce((x, y) => x + y, 0);
  if (sum(natural) <= available) return natural.slice();
  const sumMin = sum(min);
  if (sumMin >= available) return min.map((m) => (m * available) / sumMin);
  const spare = available - sumMin;
  const demand = natural.map((n, i) => n - min[i]);
  const total = sum(demand);
  return min.map((m, i) => m + (spare * demand[i]) / total);
}

// Gris de l'en-tete fonce et d'une ligne sur deux (0 : noir, 1 : blanc).
export const HEADER_FILL = 0.4;
export const STRIPE_FILL = 0.93;

// Colonnes de meme largeur : la place disponible est partagee a parts egales, sauf si un mot plus long que cette part l'interdit
// (le partage suit alors la largeur naturelle, comme sans cette option).
export function equalWidths(natural: number[], min: number[], available: number): number[] {
  const share = available / natural.length;
  if (min.every((m) => m <= share)) return natural.map(() => share);
  return columnWidths(natural, min, available);
}

export function layoutTable(rowsText: string[][], align: ColumnAlign[], opts: TableOptions, tableId: number, style: TableStyle = {}): TableLayout {
  const cols = Math.max(1, ...rowsText.map((r) => r.length));
  const cells = rowsText.map((r, ri) => {
    const out: { inline: InlineText; style: FontStyle; wide: FontStyle }[] = [];
    // `wide` is the style that the text is measured with: bold when the cell holds bold text, which is larger.
    for (let c = 0; c < cols; c++) {
      const raw = r[c] ?? ``;
      out.push({ inline: opts.prepare(raw), style: ri === 0 ? `bold` : `regular`, wide: ri === 0 || /\*\*|__/.test(raw) ? `bold` : `regular` });
    }
    return out;
  });
  // Natural and least width of each column, for a size of characters.
  const measure = (size: number): { natural: number[]; min: number[] } => {
    const natural: number[] = [];
    const min: number[] = [];
    for (let c = 0; c < cols; c++) {
      let nat = 0;
      let mn = MIN_COLUMN;
      for (const row of cells) {
        const plain = plainOf(row[c].inline.text);
        nat = Math.max(nat, measureText(plain, size, row[c].wide).width);
        for (const w of plain.split(BREAKING_SPACES)) if (w !== ``) mn = Math.max(mn, measureText(w, size, row[c].wide).width);
      }
      natural.push(Math.max(nat, mn));
      min.push(mn);
    }
    return { natural, min };
  };
  const pad = style.header || style.stripes || style.colors ? TABLE_EDGE_PAD : 0;
  const room = (gap: number): number => opts.textWidth - gap * (cols - 1) - 2 * pad;
  const sum = (a: number[]): number => a.reduce((x, y) => x + y, 0);
  let gap = TABLE_GAP;
  let size = opts.fontSize;
  let { natural, min } = measure(size);
  if (sum(min) > room(gap)) {
    gap = TIGHT_GAP;
    // The margin of one hundredth keeps a number from being a hair wider than its column.
    const scale = Math.max(MIN_SCALE, Math.min(1, (room(gap) / sum(min)) * 0.99));
    size = opts.fontSize * scale;
    ({ natural, min } = measure(size));
  }
  const leading = (opts.leading * size) / opts.fontSize;
  const available = room(gap);
  const widths = style.equal ? equalWidths(natural, min, available) : columnWidths(natural, min, available);
  const tableWidth = sum(widths) + gap * (cols - 1) + 2 * pad;
  const left = Math.max(0, (opts.textWidth - tableWidth) / 2);
  const xs: number[] = [];
  let x = pad;
  for (const w of widths) {
    xs.push(x);
    x += w + gap;
  }

  const rows: Row[] = [];
  let headerCount = 0;
  // Ground of the chosen cells: it covers the cell and half of the space to its neighbours, on every line of the row.
  const fillsOf = (ri: number): { x: number; width: number; color: string }[] => {
    const out: { x: number; width: number; color: string }[] = [];
    for (let c = 0; c < cols; c++) {
      const color = style.colors?.[`${ri},${c}`]?.b;
      if (!color) continue;
      const from = c === 0 ? 0 : xs[c] - gap / 2;
      const to = c === cols - 1 ? tableWidth : xs[c] + widths[c] + gap / 2;
      out.push({ x: from, width: to - from, color });
    }
    return out;
  };
  cells.forEach((row, ri) => {
    const fills = fillsOf(ri);
    const composed = row.map((cell, c) => opts.typeset(cell.inline, widths[c], cell.style, size));
    const count = Math.max(1, ...composed.map((p) => p.lines.length));
    const start = rows.length;
    for (let k = 0; k < count; k++) {
      const lineCells: RowCell[] = [];
      const notes: number[] = [];
      let text = ``;
      composed.forEach((p, c) => {
        const l = p.lines[k];
        if (!l) return;
        const free = Math.max(0, widths[c] - l.width);
        const dx = align[c] === `right` ? free : align[c] === `center` ? free / 2 : 0;
        const color = cellTextColor(style.colors?.[`${ri},${c}`]);
        lineCells.push({ x: xs[c] + dx, width: widths[c] - dx, text: l.text, runs: l.runs, ...(color ? { color } : {}) });
        text += (text === `` ? `` : ` | `) + l.text;
        for (const n of l.notes) if (!notes.includes(n)) notes.push(n);
      });
      const first = k === 0;
      const last = k === count - 1;
      const top = first ? TABLE_PAD_TOP : 0;
      const bottom = last ? TABLE_PAD_BOTTOM : 0;
      rows.push({
        kind: `table`,
        text,
        x: left,
        width: tableWidth,
        fontSize: size,
        height: leading + top + bottom,
        wordSpacing: 0,
        // Les lignes d'une meme rangee restent ensemble, et l'en-tete reste avec la premiere rangee.
        breakAfter: !last || ri === 0 ? INF_PENALTY : 0,
        align: `left`,
        cells: lineCells,
        ...(fills.length > 0 ? { fills } : {}),
        inset: { top, bottom },
        // En-tete fonce (ecriture blanche) et alternance de lignes, d'apres le style du tableau.
        ...(ri === 0 && style.header ? { shade: { fill: HEADER_FILL, text: `white` as const } } : ri > 0 && style.stripes && ri % 2 === 0 ? { shade: { fill: STRIPE_FILL } } : {}),
        ...(notes.length > 0 ? { notes } : {}),
      });
    }
    if (ri === 0) headerCount = rows.length - start;
  });
  if (rows.length > 0) {
    rows[0].rules = { ...rows[0].rules, top: true };
    rows[headerCount - 1].rules = { ...rows[headerCount - 1].rules, bottom: true };
    rows[rows.length - 1].rules = { ...rows[rows.length - 1].rules, bottom: true };
  }
  const header = rows.slice(0, headerCount).map((r) => ({ ...r, ...(r.rules ? { rules: { ...r.rules } } : {}) }));
  const out = rows.map((r) => ({ ...r, table: { id: tableId, header } }));
  return { rows: out, width: tableWidth, height: out.reduce((a, r) => a + r.height, 0), header };
}
