import { test } from "node:test";
import assert from "node:assert/strict";
import { findTable, tableContext } from "../src/table-edit";
import { MenuSpec, tableMenu } from "../src/table-menu";
import { applyOrder, planSort, sortGrid, sortKey } from "../src/table-sort";

test(`une cellule est lue comme un nombre, une date ou un texte, et une cellule vide est vide`, () => {
  assert.deepEqual(sortKey(`120`), { kind: `number`, value: 120 });
  assert.deepEqual(sortKey(`35,5`), { kind: `number`, value: 35.5 });
  assert.deepEqual(sortKey(`-2.25`), { kind: `number`, value: -2.25 });
  assert.deepEqual(sortKey(`1 234,5`), { kind: `number`, value: 1234.5 });
  assert.deepEqual(sortKey(`1\u202f234`), { kind: `number`, value: 1234 });
  assert.deepEqual(sortKey(`60 %`), { kind: `number`, value: 60 });
  assert.deepEqual(sortKey(`12 kWh`), { kind: `number`, value: 12 });
  assert.deepEqual(sortKey(`**295,5**`), { kind: `number`, value: 295.5 });
  assert.deepEqual(sortKey(`31/12/2026`), { kind: `number`, value: 20261231 });
  assert.deepEqual(sortKey(`2026-01-05`), { kind: `number`, value: 20260105 });
  assert.deepEqual(sortKey(`Chauffage`), { kind: `text`, value: `Chauffage` });
  assert.deepEqual(sortKey(`Bât 3`), { kind: `text`, value: `Bât 3` });
  assert.deepEqual(sortKey(`  `), { kind: `empty` });
  assert.deepEqual(sortKey(``), { kind: `empty` });
});

const ROWS = [[`Poste`, `Valeur`], [`Eau`, `40`], [`chauffage`, `120`], [`Éclairage`, ``], [`Air`, `35,5`], [`Gaz`, `texte`]];

function order(col: number, dir: `asc` | `desc`, rows = ROWS): string[] {
  const plan = planSort(rows, col, dir, rows.length - 1);
  return (plan ? applyOrder(rows, plan) : rows).map((r) => r[0]);
}

test(`les nombres se rangent comme des nombres, avant les textes, et les cellules vides restent en bas`, () => {
  assert.deepEqual(order(1, `asc`), [`Poste`, `Air`, `Eau`, `chauffage`, `Gaz`, `Éclairage`]);
  assert.deepEqual(order(1, `desc`), [`Poste`, `chauffage`, `Eau`, `Air`, `Gaz`, `Éclairage`]);
});

test(`les textes se rangent dans l'ordre alphabetique francais, sans tenir compte des capitales ni des accents`, () => {
  assert.deepEqual(order(0, `asc`), [`Poste`, `Air`, `chauffage`, `Eau`, `Éclairage`, `Gaz`]);
  assert.deepEqual(order(0, `desc`), [`Poste`, `Gaz`, `Éclairage`, `Eau`, `chauffage`, `Air`]);
  const numbered = [[`T`], [`Bât 12`], [`Bât 3`], [`Bât 1`]];
  assert.deepEqual(order(0, `asc`, numbered), [`T`, `Bât 1`, `Bât 3`, `Bât 12`]);
});

test(`le tri est stable, ne fait rien quand l'ordre est deja le bon et laisse les lignes apres la derniere`, () => {
  const ties = [[`T`, `k`], [`b`, `1`], [`a`, `1`], [`c`, `0`]];
  assert.deepEqual(order(1, `asc`, ties), [`T`, `c`, `b`, `a`]);
  assert.equal(planSort([[`T`], [`a`], [`b`]], 0, `asc`, 2), null);
  assert.equal(planSort([[`T`], [`a`]], 0, `asc`, 1), null);
  // The last row (a row of totals) is not part of the sort.
  const withTotals = [[`T`, `v`], [`x`, `3`], [`y`, `1`], [`Somme`, `4`]];
  const plan = planSort(withTotals, 1, `asc`, 2)!;
  assert.deepEqual(applyOrder(withTotals, plan).map((r) => r[0]), [`T`, `y`, `x`, `Somme`]);
  assert.equal(plan.mapRow(1), 2);
  assert.equal(plan.mapRow(2), 1);
  assert.equal(plan.mapRow(0), 0);
  assert.equal(plan.mapRow(3), 3);
});

test(`dans la fenetre, les formules tapees suivent leur ligne et les cellules citees suivent leurs lignes`, () => {
  const cells = [[`P`, `Q`, `Total`], [`b`, `5`, `=B1*2`], [`a`, `2`, `=B2*2`], [`c`, `9`, `=B1+B2`]];
  const keys = [[`P`, `Q`, `Total`], [`b`, `5`, `10`], [`a`, `2`, `4`], [`c`, `9`, `15`]];
  const sorted = sortGrid(cells, keys, 1, `asc`, 3)!;
  assert.deepEqual(sorted.map((r) => r[0]), [`P`, `a`, `b`, `c`]);
  // =B1*2 was on the row of b (now row 2), =B2*2 on the row of a (now row 1), and =B1+B2 uses the two rows that swapped.
  assert.deepEqual(sorted.map((r) => r[2]), [`Total`, `=B1*2`, `=B2*2`, `=B2+B1`]);
  const sortedKeys = [[`P`, `Q`, `Total`], [`a`, `2`, `4`], [`b`, `5`, `10`], [`c`, `9`, `15`]];
  assert.equal(sortGrid(sorted, sortedKeys, 1, `asc`, 3), null);
  // The original cells are not changed.
  assert.equal(cells[1][0], `b`);
});

const NOTE = `%% mmw-table {"formulas":{"C1":"=B1*2","C2":"=B2*2"},"totalRow":{"row":4,"fn":"SOMME"}} %%\n\n| Poste | Valeur | Double |\n| --- | --- | --- |\n| Eau | 40 | 80 |\n| Air | 10 | 20 |\n| Gaz | 25 | 50 |\n| **Somme** | **75** | **150** |`;

function entry(items: MenuSpec[], title: string): MenuSpec {
  const found = items.find((i) => i.title === title);
  assert.ok(found, title);
  return found!;
}

test(`le menu trie les lignes de donnees, garde les titres et la ligne de totaux et fait suivre les formules`, () => {
  const at = NOTE.indexOf(`| Poste`);
  const items = tableMenu(NOTE, at, { row: 1, col: 1 })!;
  const asc = entry(items, `Trier la colonne par ordre croissant`).run!(NOTE)!;
  assert.ok(asc.includes(`| Poste | Valeur | Double |\n| --- | --- | --- |\n| Air | 10 | 20 |\n| Gaz | 25 | 50 |\n| Eau | 40 | 80 |\n| **Somme** | **75** | **150** |`));
  // The formulas of the marker follow the rows: the formula of Eau (row 1) is now on row 3 and the one of Air (row 2) on row 1.
  const ctx = tableContext(asc, findTable(asc, asc.indexOf(`| Poste`))!);
  assert.deepEqual(ctx.style.formulas, { C1: `=B1*2`, C3: `=B3*2` });
  assert.deepEqual(ctx.style.totalRow, { row: 4, fn: `SOMME` });
  const desc = entry(items, `Trier la colonne par ordre décroissant`).run!(NOTE)!;
  assert.ok(desc.includes(`| Eau | 40 | 80 |\n| Gaz | 25 | 50 |\n| Air | 10 | 20 |\n| **Somme** |`));
  // Sorted by the first column, in the French alphabetical order.
  const byName = entry(tableMenu(NOTE, at, { row: 2, col: 0 })!, `Trier la colonne par ordre croissant`).run!(NOTE)!;
  assert.ok(byName.includes(`| Air | 10 | 20 |\n| Eau | 40 | 80 |\n| Gaz | 25 | 50 |`));
  // Already sorted: nothing to write.
  assert.equal(entry(tableMenu(asc, asc.indexOf(`| Poste`), { row: 1, col: 1 })!, `Trier la colonne par ordre croissant`).run!(asc), null);
});

test(`le tri est grise quand il n'y a pas deux lignes de donnees`, () => {
  const small = `| A | B |\n| --- | --- |\n| 1 | 2 |`;
  const items = tableMenu(small, 0, { row: 1, col: 0 })!;
  assert.equal(entry(items, `Trier la colonne par ordre croissant`).disabled, true);
  const alone = `| A | B |\n| --- | --- |\n| 1 | 2 |\n| 0 | 3 |\n| **Somme** | **5** |`;
  const withTotals = `%% mmw-table {"totalRow":{"row":3,"fn":"SOMME"}} %%\n\n${alone}`;
  assert.equal(entry(tableMenu(withTotals, withTotals.indexOf(`| A`), { row: 1, col: 0 })!, `Trier la colonne par ordre croissant`).disabled, false);
});
