import { test } from "node:test";
import assert from "node:assert/strict";
import { setLanguage } from "../src/i18n";
import { buildExportDoc } from "../src/export/doc-tree";
import { A4_SETUP, DEFAULT_PAGE_STYLE, typesetDoc } from "../src/export/typeset";
import { appendColumn, appendRow, newTableBlock, normalizeTotals, recalcAll, recalcTable, remapStyle, rewriteTable } from "../src/table-edit";
import { formatTableMarker, parseTableMarker } from "../src/table-marker";
import { MenuSpec, tableMenu } from "../src/table-menu";
import { pasteIntoTable } from "../src/table-paste";
import { growGrid, injectTotals, plainResult, resolveTable, totalChoices, totalLabel } from "../src/table-totals";

const FR = { decimals: null, comma: true };

// Titles, two rows of data and the empty cells that the row and the column of totals will fill.
const GRID = [
  [`Poste`, `Janvier`, `Février`, ``],
  [`Chauffage`, `120`, `100`, ``],
  [`Eau`, `40`, `35,5`, ``],
  [``, ``, ``, ``],
];

test(`la ligne de totaux applique une seule fonction a toutes les colonnes et ecrit son nom dans la premiere case`, () => {
  const done = resolveTable(GRID.map((r) => r.slice(0, 3)).map((r) => [...r]), { totalRow: { row: 3, fn: `SOMME` } }, FR);
  assert.deepEqual(done.values[3], [`**Somme**`, `**160**`, `**135,5**`]);
  // The data are not touched, and the formulas of the totals are not given back as typed formulas.
  assert.deepEqual(done.values[1], [`Chauffage`, `120`, `100`]);
  assert.deepEqual(done.formulas, {});
  const average = resolveTable(GRID.map((r) => r.slice(0, 3)).map((r) => [...r]), { totalRow: { row: 3, fn: `MOYENNE` } }, FR);
  assert.deepEqual(average.values[3], [`**Moyenne**`, `**80**`, `**67,75**`]);
  for (const [fn, expected] of [[`MAX`, [`**Max**`, `**120**`, `**100**`]], [`MIN`, [`**Min**`, `**40**`, `**35,5**`]], [`NB`, [`**Chiffres**`, `**2**`, `**2**`]], [`NBVAL`, [`**Nombre**`, `**2**`, `**2**`]], [`VAR`, [`**Var**`, `**3200**`, `**2080,13**`]], [`ECARTYPE`, [`**Écart type**`, `**56,57**`, `**45,61**`]]] as [string, string[]][]) {
    assert.deepEqual(resolveTable(GRID.map((r) => r.slice(0, 3)), { totalRow: { row: 3, fn } }, FR).values[3], expected, fn);
  }
  // Nothing is calculated, the first cell says Total and the others stay as they are.
  assert.deepEqual(resolveTable(GRID.map((r) => r.slice(0, 3)), { totalRow: { row: 3, fn: `` } }, FR).values[3], [`**Total**`, ``, ``]);
});

test(`la colonne de totaux calcule chaque ligne sans la premiere colonne, avec son nom dans la case du haut et un total general a l'angle`, () => {
  const done = resolveTable(GRID, { totalRow: { row: 3, fn: `SOMME` }, totalCol: { col: 3, fn: `SOMME` } }, FR);
  assert.deepEqual(done.values[0], [`Poste`, `Janvier`, `Février`, `Somme`]);
  assert.deepEqual(done.values[1], [`Chauffage`, `120`, `100`, `**220**`]);
  assert.deepEqual(done.values[2], [`Eau`, `40`, `35,5`, `**75,5**`]);
  assert.deepEqual(done.values[3], [`**Somme**`, `**160**`, `**135,5**`, `**295,5**`]);
  // One function for the row and another one for the column.
  const mixed = resolveTable(GRID, { totalRow: { row: 3, fn: `SOMME` }, totalCol: { col: 3, fn: `MOYENNE` } }, FR);
  assert.deepEqual(mixed.values[1][3], `**110**`);
  assert.deepEqual(mixed.values[2][3], `**37,75**`);
  assert.deepEqual(mixed.values[0][3], `Moyenne`);
  assert.deepEqual(mixed.values[3], [`**Somme**`, `**160**`, `**135,5**`, `**147,75**`]);
  // A column of totals alone, and the decimals chosen for the table.
  const col = resolveTable(GRID.slice(0, 3), { totalCol: { col: 3, fn: `SOMME` } }, { decimals: 2, comma: true });
  assert.deepEqual(col.values.map((r) => r[3]), [`Somme`, `**220,00**`, `**75,50**`]);
  assert.deepEqual(resolveTable(GRID.slice(0, 3), { totalCol: { col: 3, fn: `SOMME` } }, { decimals: 1, comma: false }).values[2][3], `**75.5**`);
  // A column of totals set on nothing leaves its cells and the corner empty, and the row of totals does not add it up.
  const none = resolveTable(GRID, { totalRow: { row: 3, fn: `SOMME` }, totalCol: { col: 3, fn: `` } }, FR);
  assert.deepEqual(none.values.map((r) => r[3]), [`Total`, ``, ``, ``]);
  assert.deepEqual(none.values[3], [`**Somme**`, `**160**`, `**135,5**`, ``]);
});

test(`le texte est ignore, les cellules a formule comptent et un total en gras se relit comme un nombre`, () => {
  const rows = [[`Poste`, `Valeur`, `Calcul`, ``], [`a`, `10`, `=B1*2`, ``], [`b`, `non`, `5`, ``], [``, ``, ``, ``]];
  const done = resolveTable(rows, { totalRow: { row: 3, fn: `SOMME` }, totalCol: { col: 3, fn: `SOMME` } }, FR);
  assert.deepEqual(done.values[3], [`**Somme**`, `**10**`, `**25**`, `**35**`]);
  assert.deepEqual(done.values[1][3], `**30**`);
  assert.deepEqual(done.formulas, { C1: `=B1*2` });
  // A formula that uses a cell of totals, which is written in bold in the note.
  const again = resolveTable([[`P`, `V`, `T`], [`a`, `3`, `=B2*2`], [`**Somme**`, `**3**`, ``]], {}, FR);
  assert.equal(again.values[1][2], `6`);
  assert.equal(plainResult(`**12**`), `12`);
  assert.equal(plainResult(`12`), `12`);
});

test(`les listes de fonctions suivent l'ordre d'un tableau Excel et la langue du plugin`, () => {
  assert.deepEqual(totalChoices().map((c) => c.label), [`Aucun`, `Moyenne`, `Nombre`, `Chiffres`, `Max`, `Min`, `Somme`, `Écart type`, `Var`]);
  assert.equal(totalChoices()[0].value, ``);
  assert.equal(totalLabel(``), `Total`);
  setLanguage(`en`);
  try {
    assert.equal(totalLabel(`SOMME`), `Sum`);
    assert.equal(totalLabel(`MOYENNE`), `Average`);
    assert.equal(totalLabel(``), `Total`);
  } finally {
    setLanguage(`fr`);
  }
  assert.deepEqual(growGrid([[`a`], [`b`]], true, true), [[`a`, ``], [`b`, ``], [``, ``]]);
  assert.deepEqual(injectTotals(GRID, { totalRow: { row: 3, fn: `SOMME` } })[3].slice(0, 3), [`**Somme**`.replace(/\*/g, ``), `=SOMME(B1:B2)`, `=SOMME(C1:C2)`].map((x, i) => (i === 0 ? `Somme` : x)));
});

test(`le repere garde la ligne et la colonne de totaux et refuse les valeurs impossibles`, () => {
  const marker = formatTableMarker({ header: true, totalRow: { row: 3, fn: `SOMME` }, totalCol: { col: 3, fn: `` } });
  assert.equal(marker, `%% mmw-table {"header":true,"totalRow":{"row":3,"fn":"SOMME"},"totalCol":{"col":3,"fn":""}} %%`);
  assert.deepEqual(parseTableMarker(marker as string), { header: true, totalRow: { row: 3, fn: `SOMME` }, totalCol: { col: 3, fn: `` } });
  assert.deepEqual(parseTableMarker(`%% mmw-table {"totalRow":{"row":0,"fn":"SOMME"},"totalCol":{"col":2,"fn":"EVAL"}} %%`), {});
  assert.deepEqual(parseTableMarker(`%% mmw-table {"totalRow":{"row":2.5,"fn":"SOMME"},"totalCol":"x"} %%`), {});
  assert.equal(formatTableMarker({ totalRow: { row: 0, fn: `SOMME` } }), null);
});

const NOTE_TOTALS = `%% mmw-table {"totalRow":{"row":3,"fn":"SOMME"},"totalCol":{"col":3,"fn":"SOMME"}} %%\n\n| Poste | Janvier | Février | Somme |\n| --- | --- | --- | --- |\n| Chauffage | 120 | 100 | **220** |\n| Eau | 40 | 35,5 | **75,5** |\n| **Somme** | **160** | **135,5** | **295,5** |`;

test(`un tableau neuf avec des totaux ecrit leurs cellules en gras et garde les choix dans le repere`, () => {
  const block = newTableBlock({ rows: 4, cols: 4, style: { totalRow: { row: 3, fn: `SOMME` }, totalCol: { col: 3, fn: `SOMME` } }, caption: false, cells: GRID });
  assert.ok(block.text.startsWith(`%% mmw-table {"totalRow":{"row":3,"fn":"SOMME"},"totalCol":{"col":3,"fn":"SOMME"}} %%`));
  assert.ok(block.text.includes(`| Poste | Janvier | Février | Somme |`));
  assert.ok(block.text.includes(`| Chauffage | 120 | 100 | **220** |`));
  assert.ok(block.text.includes(`| **Somme** | **160** | **135,5** | **295,5** |`));
});

test(`reecrire un tableau depuis la fenetre ajoute, change et retire les totaux`, () => {
  const plain = `| Poste | Janvier | Février |\n| --- | --- | --- |\n| Chauffage | 120 | 100 |\n| Eau | 40 | 35,5 |`;
  const grown = rewriteTable(plain, 0, { data: { rows: GRID, align: [`none`, `none`, `none`, `right`] }, style: { totalRow: { row: 3, fn: `MOYENNE` }, totalCol: { col: 3, fn: `SOMME` } }, caption: null })!;
  assert.ok(grown.includes(`"totalRow":{"row":3,"fn":"MOYENNE"}`));
  assert.ok(grown.includes(`| **Moyenne** | **80** | **67,75** | **147,75** |`));
  // Back to a table without totals: the marker loses them, and the cells are the ones the window gives.
  const back = rewriteTable(grown, grown.indexOf(`| Poste`), { data: { rows: GRID.slice(0, 3).map((r) => r.slice(0, 3)), align: [`none`, `none`, `none`] }, style: {}, caption: null })!;
  assert.ok(!back.includes(`mmw-table`));
  assert.ok(!back.includes(`Moyenne`));
});

test(`recalculer met les totaux a jour apres un changement a la main et l'export les recalcule`, () => {
  const stale = NOTE_TOTALS.replace(`| Chauffage | 120 |`, `| Chauffage | 220 |`);
  const at = stale.indexOf(`| Poste`);
  const done = recalcTable(stale, at, true)!;
  assert.ok(done.includes(`| Chauffage | 220 | 100 | **320** |`));
  assert.ok(done.includes(`| **Somme** | **260** | **135,5** | **395,5** |`));
  assert.equal(recalcTable(done, at, true), null);
  assert.equal(recalcAll(stale, true).includes(`**395,5**`), true);
  const t = typesetDoc(buildExportDoc(`# A\n\n${stale}`, `A.md`), A4_SETUP, undefined, { ...DEFAULT_PAGE_STYLE, floats: `inline` as const });
  const text = t.rows.filter((r) => r.kind === `table`).map((r) => r.text).join(`\n`);
  assert.ok(text.includes(`395,5`));
  assert.ok(!text.includes(`295,5`));
  assert.ok(!text.includes(`totalRow`));
});

function entry(items: MenuSpec[], title: string): MenuSpec {
  const found = items.find((i) => i.title === title);
  assert.ok(found, title);
  return found!;
}

test(`le menu du tableau fait suivre la ligne et la colonne de totaux`, () => {
  const at = NOTE_TOTALS.indexOf(`| Poste`);
  // A row added under the last row of data goes above the row of totals, which moves down with its marker.
  const below = entry(tableMenu(NOTE_TOTALS, at, { row: 2, col: 1 })!, `Insérer une ligne en dessous`).run!(NOTE_TOTALS)!;
  assert.ok(below.includes(`"totalRow":{"row":4,"fn":"SOMME"}`));
  assert.ok(below.includes(`| Eau | 40 | 35,5 | **75,5** |\n|   |   |   | **0** |\n| **Somme** |`));
  // A column of data deleted: the column of totals moves left and the totals are calculated again.
  const col = entry(tableMenu(NOTE_TOTALS, at, { row: 1, col: 1 })!, `Supprimer la colonne`).run!(NOTE_TOTALS)!;
  assert.ok(col.includes(`"totalCol":{"col":2,"fn":"SOMME"}`));
  assert.ok(col.includes(`| Chauffage | 100 | **100** |`));
  assert.ok(col.includes(`| **Somme** | **135,5** | **135,5** |`));
  // The row of totals deleted: its choice goes with it, the column of totals stays.
  const gone = entry(tableMenu(NOTE_TOTALS, at, { row: 3, col: 1 })!, `Supprimer la ligne`).run!(NOTE_TOTALS)!;
  assert.ok(!gone.includes(`totalRow`));
  assert.ok(gone.includes(`"totalCol":{"col":3,"fn":"SOMME"}`));
  assert.ok(!gone.includes(`| **Somme** |`));
  // The entry to calculate again is there for a table that has totals.
  assert.equal(entry(tableMenu(NOTE_TOTALS, at, { row: 1, col: 1 })!, `Recalculer le tableau`).disabled, false);
});

test(`les triangles du bord ajoutent la ligne ou la colonne avant celle des totaux`, () => {
  const at = NOTE_TOTALS.indexOf(`| Poste`);
  const row = appendRow(NOTE_TOTALS, at, true)!;
  assert.ok(row.includes(`"totalRow":{"row":4,"fn":"SOMME"}`));
  assert.ok(row.includes(`| Eau | 40 | 35,5 | **75,5** |\n|   |   |   | **0** |\n| **Somme** |`));
  const col = appendColumn(NOTE_TOTALS, at, true)!;
  assert.ok(col.includes(`"totalCol":{"col":4,"fn":"SOMME"}`));
  assert.ok(col.includes(`| Poste | Janvier | Février |   | Somme |`));
  assert.ok(col.includes(`| **Somme** | **160** | **135,5** | **0** | **295,5** |`));
  // Without totals the row and the column go at the end, as before.
  const plain = `| a | b |\n| --- | --- |\n| 1 | 2 |`;
  assert.equal(appendRow(plain, 0, true), `| a | b |\n| --- | --- |\n| 1 | 2 |\n|   |   |`);
  assert.equal(appendColumn(plain, 0, true), `| a | b |   |\n| --- | --- | --- |\n| 1 | 2 |   |`);
  assert.equal(appendRow(`Rien`, 0, true), null);
});

test(`une ligne de totaux au milieu du tableau passe a la fin dans la fenetre, avec ses formules`, () => {
  const data = { rows: [[`P`, `A`, `B`], [`x`, `1`, `2`], [`Somme`, `3`, `6`], [`y`, `2`, `=B3*2`]], align: [`none`, `none`, `none`] as (`none`)[] };
  const style = { totalRow: { row: 2, fn: `SOMME` }, formulas: { C3: `=B3*2` } };
  const norm = normalizeTotals(data, style);
  assert.deepEqual(norm.data.rows.map((r) => r[0]), [`P`, `x`, `y`, `Somme`]);
  assert.deepEqual(norm.style.totalRow, { row: 3, fn: `SOMME` });
  assert.deepEqual(norm.style.formulas, { C2: `=B2*2` });
  // A column of totals in the middle goes to the right.
  const wide = normalizeTotals({ rows: [[`P`, `T`, `B`], [`x`, `5`, `2`]], align: [`none`, `right`, `none`] }, { totalCol: { col: 1, fn: `SOMME` } });
  assert.deepEqual(wide.data.rows, [[`P`, `B`, `T`], [`x`, `2`, `5`]]);
  assert.deepEqual(wide.data.align, [`none`, `none`, `right`]);
  assert.deepEqual(wide.style.totalCol, { col: 2, fn: `SOMME` });
  // A row of totals that is not in the table is dropped.
  assert.equal(normalizeTotals(data, { totalRow: { row: 9, fn: `SOMME` } }).style.totalRow, undefined);
  assert.deepEqual(remapStyle({ totalRow: { row: 2, fn: `MAX` } }, { row: () => null, col: (c) => c }), {});
});

test(`une valeur collee dans le tableau met les totaux a jour`, () => {
  const at = NOTE_TOTALS.indexOf(`| Poste`);
  const pasted = pasteIntoTable(NOTE_TOTALS, at, { row: 1, col: 1 }, `500`)!;
  assert.ok(pasted.text.includes(`| Chauffage | 500 | 100 | **600** |`));
  assert.ok(pasted.text.includes(`| **Somme** | **540** | **135,5** | **675,5** |`));
});
