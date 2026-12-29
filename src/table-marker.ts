// Style d'un tableau, memorise dans une ligne de commentaire Obsidian placee au-dessus du tableau (au-dessus de sa legende, s'il en a
// une) : %% mmw-table {"header":true,"stripes":true,"equal":true} %%. Un tableau Markdown ne peut pas contenir ces choix lui-meme ;
// le commentaire est invisible en lecture. Ce module ne depend pas d'Obsidian : il sert a l'export et a l'editeur.
// Les formules des cellules et le nombre de decimales des resultats sont gardes dans le meme repere : "formulas":{"C1":"=A1*B1"},
// "decimals":2. Les cellules du tableau portent les resultats ; le repere porte les formules, pour qu'elles se retrouvent a la reouverture.
import { CellColor, cleanColors } from "./table-colors";
import { cleanFormats, ColumnFormat } from "./table-format";
import { isStorableFormula, parseReference, TOTAL_FUNCTIONS } from "./table-formula";

export interface TableStyle {
  // Ligne d'en-tete foncee, ecriture blanche.
  header?: boolean;
  // Une ligne sur deux legerement contrastee.
  stripes?: boolean;
  // Colonnes de meme largeur.
  equal?: boolean;
  // Nombre de decimales des resultats des formules (0 a 4) ; absent : automatique.
  decimals?: number;
  // Formules des cellules de donnees, par reference de cellule (`C1` : colonne C, premiere ligne de donnees).
  formulas?: Record<string, string>;
  // Ligne de totaux : numero de sa ligne dans le tableau (la ligne des titres est la ligne 0) et fonction appliquee a toutes ses cellules
  // (SOMME, MOYENNE...). Une fonction vide veut dire que rien n'est calcule.
  totalRow?: { row: number; fn: string };
  // Colonne de totaux : numero de sa colonne (la premiere est la colonne 0) et fonction appliquee a toutes ses cellules.
  totalCol?: { col: number; fn: string };
  // Format des nombres par colonne (la premiere est la colonne 0) : unite ecrite apres le nombre.
  formats?: Record<string, ColumnFormat>;
  // Separate the thousands of every number of the table.
  thousands?: boolean;
  // Colours of the cells, by `row,column` (row 0 holds the titles).
  colors?: Record<string, CellColor>;
}

// Fonction d'une ligne ou d'une colonne de totaux lue dans le repere : une des fonctions connues, ou vide pour « aucune ».
function readTotalFn(raw: unknown): string | null {
  return typeof raw === `string` && (raw === `` || TOTAL_FUNCTIONS.includes(raw)) ? raw : null;
}

// Numero de ligne ou de colonne lu dans le repere : un entier raisonnable.
function readIndex(raw: unknown, min: number, max: number): number | null {
  return typeof raw === `number` && Number.isInteger(raw) && raw >= min && raw <= max ? raw : null;
}

// Une reference de cellule du repere : une ou deux lettres majuscules et un numero de ligne de donnees.
const FORMULA_KEY_RE = /^[A-Z]{1,2}[1-9][0-9]{0,2}$/;
const MAX_FORMULAS = 500;

// Formules lues dans le repere : seules celles qui ont une cle valide et un texte acceptable sont gardees.
function readFormulas(raw: unknown): Record<string, string> | undefined {
  if (typeof raw !== `object` || raw === null || Array.isArray(raw)) return undefined;
  const kept: { key: string; row: number; col: number; formula: string }[] = [];
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (kept.length >= MAX_FORMULAS) break;
    const at = FORMULA_KEY_RE.test(key) ? parseReference(key) : null;
    if (at && typeof value === `string` && isStorableFormula(value)) kept.push({ key, row: at.row, col: at.col, formula: value });
  }
  if (kept.length === 0) return undefined;
  // Written by row and then by column, so that the marker does not change when only the order of the formulas did.
  kept.sort((a, b) => a.row - b.row || a.col - b.col);
  const out: Record<string, string> = {};
  for (const k of kept) out[k.key] = k.formula;
  return out;
}

const MARKER_RE = /^%%[ \t]*mmw-table(?:[ \t]+(\{.*\}))?[ \t]*%%[ \t]*$/;

// Lit une ligne de repere de style de tableau. Renvoie null si la ligne n'en est pas un.
export function parseTableMarker(line: string): TableStyle | null {
  const m = MARKER_RE.exec(line.replace(/(\r\n|\n|\r)$/, ``).trim());
  if (!m) return null;
  const out: TableStyle = {};
  if (m[1]) {
    try {
      const raw: unknown = JSON.parse(m[1]);
      if (typeof raw === `object` && raw !== null) {
        const r = raw as Record<string, unknown>;
        if (r.header === true) out.header = true;
        if (r.stripes === true) out.stripes = true;
        if (r.equal === true) out.equal = true;
        if (typeof r.decimals === `number` && Number.isInteger(r.decimals) && r.decimals >= 0 && r.decimals <= 4) out.decimals = r.decimals;
        const formulas = readFormulas(r.formulas);
        if (formulas) out.formulas = formulas;
        const tr = typeof r.totalRow === `object` && r.totalRow !== null ? (r.totalRow as Record<string, unknown>) : null;
        const trRow = tr ? readIndex(tr.row, 1, 500) : null;
        const trFn = tr ? readTotalFn(tr.fn) : null;
        if (trRow !== null && trFn !== null) out.totalRow = { row: trRow, fn: trFn };
        const tc = typeof r.totalCol === `object` && r.totalCol !== null ? (r.totalCol as Record<string, unknown>) : null;
        const tcCol = tc ? readIndex(tc.col, 1, 100) : null;
        const tcFn = tc ? readTotalFn(tc.fn) : null;
        if (tcCol !== null && tcFn !== null) out.totalCol = { col: tcCol, fn: tcFn };
        const formats = cleanFormats(r.formats);
        if (formats) out.formats = formats;
        // Version 0.52.0 kept the separator of thousands in each format (`t`): it now holds for the whole table.
        if (r.thousands === true || (formats && Object.values(r.formats as Record<string, { t?: unknown }>).some((f) => f?.t === true))) out.thousands = true;
        const colors = cleanColors(r.colors);
        if (colors) out.colors = colors;
      }
    } catch {
      // Un repere abime compte comme un repere sans choix.
    }
  }
  return out;
}

// Ecrit le repere sur une seule ligne ; null quand aucun choix n'est actif (la ligne est alors retiree de la note).
export function formatTableMarker(style: TableStyle): string | null {
  const body: TableStyle = {};
  if (style.header) body.header = true;
  if (style.stripes) body.stripes = true;
  if (style.equal) body.equal = true;
  if (style.decimals !== undefined && Number.isInteger(style.decimals) && style.decimals >= 0 && style.decimals <= 4) body.decimals = style.decimals;
  const formulas = readFormulas(style.formulas);
  if (formulas) body.formulas = formulas;
  if (style.totalRow && readIndex(style.totalRow.row, 1, 500) !== null && readTotalFn(style.totalRow.fn) !== null) body.totalRow = { row: style.totalRow.row, fn: style.totalRow.fn };
  if (style.totalCol && readIndex(style.totalCol.col, 1, 100) !== null && readTotalFn(style.totalCol.fn) !== null) body.totalCol = { col: style.totalCol.col, fn: style.totalCol.fn };
  const formats = cleanFormats(style.formats);
  if (formats) body.formats = formats;
  if (style.thousands) body.thousands = true;
  const colors = cleanColors(style.colors);
  if (colors) body.colors = colors;
  return Object.keys(body).length === 0 ? null : `%% mmw-table ${JSON.stringify(body)} %%`;
}

// Ligne qui remplace le repere dans le texte transmis a l'analyse de l'export (le commentaire serait retire avant elle).
export const TABLE_MARKER_SENTINEL = `\u0001mmw-table `;

export function markTableMarkers(text: string): string {
  if (!text.includes(`mmw-table`)) return text;
  return text
    .split(`\n`)
    .map((line) => {
      const style = parseTableMarker(line);
      return style ? `${TABLE_MARKER_SENTINEL}${JSON.stringify(style)}` : line;
    })
    .join(`\n`);
}

export function styleFromSentinel(text: string): TableStyle | null {
  if (!text.startsWith(TABLE_MARKER_SENTINEL)) return null;
  try {
    return JSON.parse(text.slice(TABLE_MARKER_SENTINEL.length)) as TableStyle;
  } catch {
    return {};
  }
}
