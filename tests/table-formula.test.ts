import { test } from "node:test";
import assert from "node:assert/strict";
import { applyFormulas, cellReference, dropFormulasIn, formatNumber, mergeFormulas, parseNumber, parseReference, remapFormulas } from "../src/table-formula";
import { formatTableMarker, parseTableMarker } from "../src/table-marker";
import { newTableBlock, recalcAll, recalcTable, resolveFormulas, rewriteTable } from "../src/table-edit";
import { buildExportDoc } from "../src/export/doc-tree";
import { tableMenu, MenuSpec } from "../src/table-menu";
import { pasteIntoTable } from "../src/table-paste";
import { A4_SETUP, DEFAULT_PAGE_STYLE, typesetDoc } from "../src/export/typeset";

const FR = { decimals: null, comma: true };
const EN = { decimals: null, comma: false };

// Rows of a small table: the titles, then three rows of data.
const GRID = [
  [`Poste`, `Quantité`, `Prix`, `Total`],
  [`Vis`, `10`, `0,5`, ``],
  [`Écrou`, `4`, `1,25`, ``],
  [`Rondelle`, `100`, `0,02`, ``],
];

test(`les references de cellules se lisent et s'ecrivent`, () => {
  assert.equal(cellReference(0, 1), `A1`);
  assert.equal(cellReference(2, 12), `C12`);
  assert.equal(cellReference(26, 3), `AA3`);
  assert.deepEqual(parseReference(`C12`), { col: 2, row: 12 });
  assert.deepEqual(parseReference(`b3`), { col: 1, row: 3 });
  assert.deepEqual(parseReference(`AA3`), { col: 26, row: 3 });
  assert.equal(parseReference(`A0`), null);
  assert.equal(parseReference(`SOMME`), null);
  assert.equal(parseReference(`ABC1`), null);
});

test(`les nombres se lisent avec une virgule ou un point et s'ecrivent avec le bon separateur`, () => {
  assert.equal(parseNumber(`12`), 12);
  assert.equal(parseNumber(`0,5`), 0.5);
  assert.equal(parseNumber(`0.5`), 0.5);
  assert.equal(parseNumber(`1 250,5`), 1250.5);
  assert.equal(parseNumber(`-3`), -3);
  assert.equal(parseNumber(`abc`), null);
  assert.equal(parseNumber(`12 kWh`), null);
  assert.equal(parseNumber(``), null);
  assert.equal(formatNumber(126.34, FR), `126,34`);
  assert.equal(formatNumber(126.34, EN), `126.34`);
  assert.equal(formatNumber(2, FR), `2`);
  assert.equal(formatNumber(0.1 + 0.2, FR), `0,3`);
  assert.equal(formatNumber(1 / 3, FR), `0,33`);
  assert.equal(formatNumber(2, { decimals: 2, comma: true }), `2,00`);
  assert.equal(formatNumber(1 / 3, { decimals: 0, comma: true }), `0`);
  assert.equal(formatNumber(2.5, { decimals: 4, comma: false }), `2.5000`);
  assert.equal(formatNumber(-0.001, FR), `0`);
});

test(`une formule de multiplication donne son resultat dans la cellule`, () => {
  const rows = GRID.map((r) => [...r]);
  rows[1][3] = `=B1*C1`;
  rows[2][3] = `=B2*C2`;
  rows[3][3] = `=B3*C3`;
  const done = applyFormulas(rows, FR);
  assert.deepEqual(done.values.map((r) => r[3]), [`Total`, `5`, `5`, `2`]);
  assert.deepEqual(done.formulas, { D1: `=B1*C1`, D2: `=B2*C2`, D3: `=B3*C3` });
  // The cells that are not formulas are left as they were typed.
  assert.deepEqual(done.values[1].slice(0, 3), [`Vis`, `10`, `0,5`]);
});

test(`les quatre operations, les parentheses et le moins unaire`, () => {
  const calc = (f: string): string => applyFormulas([[`A`], [f]], FR).values[1][0];
  assert.equal(calc(`=1+2*3`), `7`);
  assert.equal(calc(`=(1+2)*3`), `9`);
  assert.equal(calc(`=10/4`), `2,5`);
  assert.equal(calc(`=-3+5`), `2`);
  assert.equal(calc(`=2*-3`), `-6`);
  assert.equal(calc(`=1,5+1,5`), `3`);
  assert.equal(calc(`=1.5+1.5`), `3`);
  assert.equal(calc(`= 2 * ( 3 + 4 )`), `14`);
  assert.equal(calc(`=10-4-3`), `3`);
  assert.equal(calc(`=100/10/5`), `2`);
});

test(`les fonctions sur des plages et des cellules`, () => {
  const rows = [
    [`a`, `b`, `c`],
    [`1`, `10`, `=SOMME(A1:A4)`],
    [`2`, `texte`, `=MOYENNE(A1:A4)`],
    [`3`, ``, `=MIN(A1:A4)`],
    [`4`, `40`, `=MAX(A1:B4)`],
  ];
  const v = applyFormulas(rows, FR).values;
  assert.equal(v[1][2], `10`);
  assert.equal(v[2][2], `2,5`);
  assert.equal(v[3][2], `1`);
  assert.equal(v[4][2], `40`);
  const calc = (f: string): string => applyFormulas([...rows.slice(0, 5), [`9`, ``, f]], FR).values[5][2];
  assert.equal(calc(`=NB(B1:B4)`), `2`);
  assert.equal(calc(`=NBVAL(B1:B4)`), `3`);
  assert.equal(calc(`=SOMME(A1;A3;A4)`), `8`);
  assert.equal(calc(`=SOMME(A1:A2;10)`), `13`);
  assert.equal(calc(`=SUM(A1:A4)`), `10`);
  assert.equal(calc(`=average(A1:A4)`), `2,5`);
  assert.equal(calc(`=ECARTYPE(A1:A4)`), `1,29`);
  assert.equal(calc(`=STDEV(A1:A4)`), `1,29`);
  assert.equal(calc(`=VAR(A1:A4)`), `1,67`);
  assert.equal(calc(`=somme(A1:A4)*2`), `20`);
  // A range written backwards is the same range.
  assert.equal(calc(`=SOMME(A4:A1)`), `10`);
});

test(`les erreurs sont reconnues et ne cassent pas le reste du tableau`, () => {
  const rows = [[`a`, `b`], [`4`, `=A1/0`], [`texte`, `=A2+1`], [`2`, `=SOMME(`], [`1`, `=B3+A4`], [`5`, `=MOYENNE(A5:A5;B5:B5)`], [`7`, `=1+`], [`1`, `=FONCTION(A1)`], [`3`, `=B1+1`]];
  const v = applyFormulas(rows, FR).values.map((r) => r[1]);
  assert.equal(v[1], `#DIV/0`);
  assert.equal(v[2], `#VALEUR`);
  assert.equal(v[3], `#ERREUR`);
  // A formula that uses a cell in error is in error too (here the syntax error of the cell above).
  assert.equal(v[4], `#ERREUR`);
  assert.equal(v[7], `#ERREUR`);
  assert.equal(v[6], `#ERREUR`);
  assert.equal(v[8], `#DIV/0`);
  // A cell that uses itself, even inside a range, is a cycle.
  assert.equal(applyFormulas([[`a`], [`=SOMME(A1:A2)`], [`3`]], FR).values[1][0], `#CYCLE`);
  assert.equal(applyFormulas([[`a`], [`=A1`]], FR).values[1][0], `#CYCLE`);
  const cycle = applyFormulas([[`a`, `b`], [`=B1`, `=A1`], [`1`, `=A2+1`]], FR).values;
  assert.equal(cycle[1][0], `#CYCLE`);
  assert.equal(cycle[1][1], `#CYCLE`);
  assert.equal(cycle[2][1], `2`);
  assert.equal(applyFormulas([[`a`], [`=ECARTYPE(A2:A2)`], [`3`]], FR).values[1][0], `#DIV/0`);
  assert.equal(applyFormulas([[`a`], [`=MOYENNE(B1:B3)`]], FR).values[1][0], `#DIV/0`);
  // A comma between two cells is not a separator: the semicolon is.
  assert.equal(applyFormulas([[`a`, `b`], [`1`, `=SOMME(A1,A1)`]], FR).values[1][1], `#ERREUR`);
});

test(`la ligne des titres n'est jamais une formule et une cellule vide vaut zero`, () => {
  const v = applyFormulas([[`=A1`, `b`], [``, `=A1+5`]], FR);
  assert.equal(v.values[0][0], `=A1`);
  assert.deepEqual(v.formulas, { B1: `=A1+5` });
  assert.equal(v.values[1][1], `5`);
});

test(`les formules se retrouvent dans les cellules a partir du repere`, () => {
  const rows = [[`a`, `b`], [`1`, `2`], [`3`, `6`]];
  const merged = mergeFormulas(rows, { B1: `=A1*2`, B2: `=A2*2`, Z9: `=1`, A5: `=1` });
  assert.deepEqual(merged, [[`a`, `b`], [`1`, `=A1*2`], [`3`, `=A2*2`]]);
  assert.deepEqual(mergeFormulas(rows, undefined), rows);
});

test(`le repere de style garde les formules et les decimales et refuse le reste`, () => {
  const marker = formatTableMarker({ header: true, decimals: 2, formulas: { D1: `=B1*C1`, D2: `=B2*C2` } });
  assert.equal(marker, `%% mmw-table {"header":true,"decimals":2,"formulas":{"D1":"=B1*C1","D2":"=B2*C2"}} %%`);
  assert.deepEqual(parseTableMarker(marker as string), { header: true, decimals: 2, formulas: { D1: `=B1*C1`, D2: `=B2*C2` } });
  // Refused: a bad key, a text that is not a formula, a percent sign (it could end the comment), decimals out of range.
  const bad = parseTableMarker(`%% mmw-table {"decimals":9,"formulas":{"d1":"=1","D2":"1+1","D3":"=50%%","D4":"=2*3"}} %%`);
  assert.deepEqual(bad, { formulas: { D4: `=2*3` } });
  assert.equal(parseTableMarker(`%% mmw-table {"decimals":1.5} %%`)?.decimals, undefined);
  assert.equal(formatTableMarker({ decimals: 5 }), null);
  assert.equal(formatTableMarker({ formulas: {} }), null);
  assert.equal(formatTableMarker({ decimals: 0 }), `%% mmw-table {"decimals":0} %%`);
});

test(`un tableau neuf avec des formules ecrit les resultats et garde les formules dans le repere`, () => {
  const cells = GRID.map((r) => [...r]);
  cells[1][3] = `=B1*C1`;
  cells[2][3] = `=B2*C2`;
  const block = newTableBlock({ rows: 4, cols: 4, style: { header: true }, caption: false, cells });
  const lines = block.text.split(`\n`);
  assert.equal(lines[0], `%% mmw-table {"header":true,"formulas":{"D1":"=B1*C1","D2":"=B2*C2"}} %%`);
  assert.ok(block.text.includes(`| Vis | 10 | 0,5 | 5 |`));
  assert.ok(block.text.includes(`| Écrou | 4 | 1,25 | 5 |`));
  assert.ok(!block.text.includes(`=B1*C1 |`));
  // With the English language the results are written with a point.
  const en = newTableBlock({ rows: 2, cols: 2, style: {}, caption: false, cells: [[`a`, `b`], [`1.5`, `=A1*2`]], comma: false });
  assert.ok(en.text.includes(`| 1.5 | 3 |`));
  const none = resolveFormulas([[`a`], [`1`]], { header: true, formulas: { A1: `=1` } }, true);
  assert.equal(none.style.formulas, undefined);
});

test(`reecrire un tableau garde les formules, les resultats et les decimales choisies`, () => {
  const text = `Avant\n\n| Poste | Quantité | Prix | Total |\n| --- | --- | --- | --- |\n| Vis | 10 | 0,5 | 5 |\n| Écrou | 4 | 1,25 | 5 |\n\nAprès`;
  const at = text.indexOf(`| Poste`);
  const rows = GRID.map((r) => [...r]);
  rows[1][3] = `=B1*C1`;
  rows[2][3] = `=B2*C2`;
  rows[3][3] = `=B3*C3`;
  const out = rewriteTable(text, at, { data: { rows, align: [`none`, `right`, `right`, `right`] }, style: { decimals: 2 }, caption: null })!;
  assert.ok(out.includes(`%% mmw-table {"decimals":2,"formulas":{"D1":"=B1*C1","D2":"=B2*C2","D3":"=B3*C3"}} %%`));
  assert.ok(out.includes(`| Vis | 10 | 0,5 | 5,00 |`));
  assert.ok(out.includes(`| Rondelle | 100 | 0,02 | 2,00 |`));
  assert.ok(out.startsWith(`Avant\n\n%% mmw-table`));
  assert.ok(out.endsWith(`\n\nAprès`));
  // Written again without formula cells, the formulas disappear from the marker.
  const again = rewriteTable(out, out.indexOf(`| Poste`), { data: { rows: GRID, align: [`none`, `none`, `none`, `none`] }, style: { decimals: 2 }, caption: null })!;
  assert.ok(!again.includes(`formulas`));
  assert.ok(again.includes(`"decimals":2`));
});

test(`recalculer un tableau met a jour les resultats apres un changement a la main`, () => {
  const note = `%% mmw-table {"formulas":{"D1":"=B1*C1","D2":"=B2*C2"}} %%\n\nTableau : Pièces\n\n| Poste | Quantité | Prix | Total |\n| --- | --- | --- | --- |\n| Vis | 20 | 0,5 | 5 |\n| Écrou | 4 | 1,25 | 5 |\n\nFin`;
  const at = note.indexOf(`| Poste`);
  const done = recalcTable(note, at, true)!;
  assert.ok(done.includes(`| Vis | 20 | 0,5 | 10 |`));
  assert.ok(done.includes(`| Écrou | 4 | 1,25 | 5 |`));
  assert.ok(done.endsWith(`\n\nFin`));
  // Nothing to do when the results are right, outside a table, or without formulas.
  assert.equal(recalcTable(done, at, true), null);
  assert.equal(recalcTable(note, 0, true), null);
  assert.equal(recalcTable(`| a |\n| --- |\n| 1 |`, 0, true), null);
  // The whole note, with two tables: the second one without formula is left alone.
  const two = `${note}\n\n| x |\n| --- |\n| 1 |\n\n%% mmw-table {"formulas":{"A1":"=2+2"}} %%\n| y |\n| --- |\n| 0 |`;
  const all = recalcAll(two, true);
  assert.ok(all.includes(`| Vis | 20 | 0,5 | 10 |`));
  assert.ok(all.includes(`| x |\n| --- |\n| 1 |`));
  assert.ok(all.endsWith(`| y |\n| --- |\n| 4 |`));
  assert.equal(recalcAll(`Rien ici`, true), `Rien ici`);
});

test(`l'export recalcule les resultats perimes et n'imprime ni le repere ni les formules`, () => {
  // The quantity was changed by hand in the note after the results were written: the export must print the right results.
  const note = `# A\n\n%% mmw-table {"header":true,"formulas":{"D1":"=B1*C1","D2":"=SOMME(B1:B2)"}} %%\n\n| Poste | Quantité | Prix | Total |\n| --- | --- | --- | --- |\n| Vis | 20 | 0,5 | 5 |\n| Écrou | 4 | 1,25 | 99 |`;
  const t = typesetDoc(buildExportDoc(note, `A.md`), A4_SETUP, undefined, { ...DEFAULT_PAGE_STYLE, floats: `inline` as const });
  const rows = t.rows.filter((r) => r.kind === `table`).map((r) => r.text);
  assert.equal(rows.length, 3);
  assert.ok(rows[1].includes(`10`));
  assert.ok(rows[2].includes(`24`));
  assert.ok(!rows.join(`\n`).includes(`=`));
  assert.ok(!rows.join(`\n`).includes(`formulas`));
  assert.ok(!rows.join(`\n`).includes(`99`));
});

test(`les formules suivent leurs cellules quand des lignes ou des colonnes bougent`, () => {
  const f = { D1: `=B1*C1`, D2: `=SOMME(B1:B2)+C2`, D3: `=SOMME(D1:D2)` };
  // A row is inserted before the row 2: what is on row 2 and below goes down by one.
  const down = remapFormulas(f, { row: (r) => (r >= 2 ? r + 1 : r), col: (c) => c });
  assert.deepEqual(down, { D1: `=B1*C1`, D3: `=SOMME(B1:B3)+C3`, D4: `=SOMME(D1:D3)` });
  // The row 2 is deleted: its formula goes, the cells it held become #REF in the formulas that use them.
  const gone = remapFormulas(f, { row: (r) => (r === 2 ? null : r > 2 ? r - 1 : r), col: (c) => c });
  assert.deepEqual(gone, { D1: `=B1*C1`, D2: `=SOMME(D1:#REF)` });
  // A column is inserted before the column B.
  const right = remapFormulas({ C1: `=A1+B1` }, { row: (r) => r, col: (c) => (c >= 1 ? c + 1 : c) });
  assert.deepEqual(right, { D1: `=A1+C1` });
  // The names of the functions are not references.
  assert.deepEqual(remapFormulas({ B1: `=SOMME(A1:A3)` }, { row: (r) => r + 1, col: (c) => c }), { B2: `=SOMME(A2:A4)` });
  assert.deepEqual(dropFormulasIn(f, { row1: 2, row2: 3, col1: 0, col2: 3 }), { D1: `=B1*C1` });
  assert.deepEqual(dropFormulasIn(f, { row1: 1, row2: 3, col1: 0, col2: 1 }), f);
});

const WITH_FORMULAS = `%% mmw-table {"formulas":{"D1":"=B1*C1","D2":"=B2*C2","D3":"=SOMME(D1:D2)"}} %%\n\n| Poste | Quantité | Prix | Total |\n| --- | --- | --- | --- |\n| Vis | 10 | 0,5 | 5 |\n| Écrou | 4 | 1,25 | 5 |\n| Total |  |  | 10 |`;

function entry(items: MenuSpec[], title: string): MenuSpec {
  const found = items.find((i) => i.title === title);
  assert.ok(found, title);
  return found!;
}

test(`le menu du tableau fait suivre les formules et recalcule`, () => {
  const at = WITH_FORMULAS.indexOf(`| Poste`);
  // A row is inserted above the row 2: the formulas below it go down and keep the right cells.
  const above = entry(tableMenu(WITH_FORMULAS, at, { row: 2, col: 1 })!, `Insérer une ligne au-dessus`).run!(WITH_FORMULAS)!;
  assert.ok(above.includes(`"D1":"=B1*C1","D3":"=B3*C3","D4":"=SOMME(D1:D3)"`));
  assert.ok(above.includes(`| Vis | 10 | 0,5 | 5 |\n|   |   |   |   |\n| Écrou | 4 | 1,25 | 5 |\n| Total |   |   | 10 |`));
  // The first row is deleted: the formula of the total follows, and it uses #REF for the row that is gone.
  const del = entry(tableMenu(WITH_FORMULAS, at, { row: 1, col: 1 })!, `Supprimer la ligne`).run!(WITH_FORMULAS)!;
  assert.ok(del.includes(`"D1":"=B1*C1","D2":"=SOMME(#REF:D1)"`));
  assert.ok(del.includes(`| Écrou | 4 | 1,25 | 5 |`));
  assert.ok(del.includes(`| Total |   |   | #ERREUR |`));
  // A column is deleted before the one that holds the formulas: they move left and use the new columns.
  const col = entry(tableMenu(WITH_FORMULAS, at, { row: 1, col: 0 })!, `Supprimer la colonne`).run!(WITH_FORMULAS)!;
  assert.ok(col.includes(`"C1":"=A1*B1","C2":"=A2*B2","C3":"=SOMME(C1:C2)"`));
  assert.ok(col.includes(`| 10 | 0,5 | 5 |`));
  // A row moved down takes its formula with it.
  const moved = entry(tableMenu(WITH_FORMULAS, at, { row: 1, col: 1 })!, `Déplacer la ligne vers le bas`).run!(WITH_FORMULAS)!;
  assert.ok(moved.includes(`| Écrou | 4 | 1,25 | 5 |\n| Vis | 10 | 0,5 | 5 |`));
  assert.ok(moved.includes(`"D1":"=B1*C1","D2":"=B2*C2"`));
  // Without a formula nothing changes in the marker.
  const plain = `| a | b |\n| --- | --- |\n| 1 | 2 |`;
  assert.equal(entry(tableMenu(plain, 0, { row: 1, col: 0 })!, `Insérer une ligne en dessous`).run!(plain), `| a | b |\n| --- | --- |\n| 1 | 2 |\n|   |   |`);
});

test(`l'entree Recalculer le tableau n'existe que pour un tableau a formules`, () => {
  const at = WITH_FORMULAS.indexOf(`| Poste`);
  const stale = WITH_FORMULAS.replace(`| Vis | 10 | 0,5 | 5 |`, `| Vis | 30 | 0,5 | 5 |`);
  const item = entry(tableMenu(stale, at, { row: 1, col: 1 })!, `Recalculer le tableau`);
  assert.equal(item.disabled, false);
  const done = item.run!(stale)!;
  assert.ok(done.includes(`| Vis | 30 | 0,5 | 15 |`));
  assert.ok(done.includes(`| Total |   |   | 20 |`));
  const plain = `| a |\n| --- |\n| 1 |`;
  assert.equal(entry(tableMenu(plain, 0, { row: 1, col: 0 })!, `Recalculer le tableau`).disabled, true);
});

test(`une valeur collee sur une cellule a formule la remplace et les autres formules suivent`, () => {
  const at = WITH_FORMULAS.indexOf(`| Poste`);
  // The text of a spreadsheet is pasted from the cell B1 (quantity of the first row) and from the cell D2 (a formula).
  const first = pasteIntoTable(WITH_FORMULAS, at, { row: 1, col: 1 }, `20`)!;
  assert.ok(first.text.includes(`| Vis | 20 | 0,5 | 10 |`));
  assert.ok(first.text.includes(`| Total |   |   | 15 |`));
  const second = pasteIntoTable(WITH_FORMULAS, at, { row: 2, col: 3 }, `7`)!;
  assert.ok(second.text.includes(`| Écrou | 4 | 1,25 | 7 |`));
  assert.ok(!second.text.includes(`"D2"`));
  assert.ok(second.text.includes(`| Total |   |   | 12 |`));
});
