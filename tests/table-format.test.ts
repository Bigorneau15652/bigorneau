import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanFormats, isValidUnit, readDigits, reformatCell, writeDigits } from "../src/table-format";
import { formatTableMarker, parseTableMarker } from "../src/table-marker";
import { newTableBlock, recalcTable, remapStyle, rewriteTable } from "../src/table-edit";
import { planSort } from "../src/table-sort";
import { resolveTable } from "../src/table-totals";

const S = `\u00a0`;
const EURO = { u: `€`, t: true };

test(`a typed number is read and written with a format without losing a digit`, () => {
  assert.equal(readDigits(`12${S}345,6${S}€`, `€`), `12345.6`);
  assert.equal(readDigits(`-0,5 %`, `%`), `-0.5`);
  assert.equal(readDigits(`douze`, `€`), null);
  assert.equal(readDigits(``, ``), null);
  assert.equal(writeDigits(`12345.6`, EURO, 2, true), `12${S}345,60${S}€`);
  assert.equal(writeDigits(`1234567.891`, { u: `kWh`, t: false }, 2, true), `1234567,891${S}kWh`);
  assert.equal(writeDigits(`-1234`, { u: ``, t: true }, 0, false), `-1${S}234`);
  assert.equal(reformatCell(`3,14159`, { u: ``, t: true }, { u: ``, t: true }, 1, true), `3,14159`);
  assert.equal(reformatCell(`**1234,5**`, undefined, EURO, null, true), `**1${S}234,50${S}€**`);
  assert.equal(reformatCell(`1${S}234,50${S}€`, EURO, undefined, null, true), `1234,50`);
  assert.equal(reformatCell(`Poste`, undefined, EURO, null, true), `Poste`);
});

test(`units and formats that could break the note are refused`, () => {
  for (const u of [``, `%`, `€`, `kWh/m².an`, `°C`, `kg CO₂`, `DJU`]) assert.ok(isValidUnit(u), u);
  for (const u of [`a|b`, `}`, `12`, `%%`, `x`.repeat(13), ` kWh`]) assert.ok(!isValidUnit(u), u);
  assert.deepEqual(cleanFormats({ 1: EURO, 2: { u: `|`, t: true }, x: EURO }), { 1: EURO });
  const marker = formatTableMarker({ formats: { 1: EURO } });
  assert.deepEqual(parseTableMarker(marker ?? ``)?.formats, { 1: EURO });
});

test(`formulas and totals read the numbers of a formatted column, a percentage counting as in a spreadsheet`, () => {
  const cells = [[`Poste`, `Montant`, `Taux`, `Part`], [`a`, `1000`, `20`, `=B1*C1`], [`b`, `2${S}500${S}€`, `10${S}%`, `=B2*C2`], [`Somme`, ``, ``, ``]];
  const style = { formats: { 1: EURO, 2: { u: `%`, t: false }, 3: EURO }, totalRow: { row: 3, fn: `SOMME` } };
  const out = resolveTable(cells, style, { decimals: null, comma: true }).values;
  assert.equal(out[1][1], `1${S}000,00${S}€`);
  assert.equal(out[1][2], `20${S}%`);
  assert.equal(out[1][3], `200,00${S}€`);
  assert.equal(out[2][3], `250,00${S}€`);
  assert.equal(out[3][1], `**3${S}500,00${S}€**`);
  assert.equal(out[3][2], `**30${S}%**`);
  assert.equal(out[3][3], `**450,00${S}€**`);
  const count = resolveTable([[`A`, `B`], [`x`, `5`], [``, `=NB(B1)`]], { formats: { 1: EURO } }, { decimals: null, comma: true }).values;
  assert.equal(count[2][1], `1`);
});

test(`a table writes its formats in the note, keeps them when recalculated and follows moved columns`, () => {
  const block = newTableBlock({ rows: 2, cols: 2, style: { formats: { 1: EURO } }, caption: false, cells: [[`Poste`, `Montant`], [`a`, `12345,6`]] });
  assert.ok(block.text.includes(`12${S}345,60${S}€`) && block.text.includes(`"formats"`));
  const edited = block.text.replace(`12${S}345,60${S}€`, `999`);
  const again = recalcTable(edited, edited.indexOf(`999`), true);
  assert.ok(again?.includes(`999,00${S}€`));
  const rewritten = rewriteTable(block.text, block.text.indexOf(`|`), { data: { rows: [[`Poste`, `Montant`], [`a`, `7`]], align: [`none`, `none`] }, style: {}, caption: null });
  assert.ok(rewritten && !rewritten.includes(`formats`) && rewritten.includes(`| 7`));
  assert.deepEqual(remapStyle({ formats: { 1: EURO } }, { row: (r) => r, col: (c) => (c === 1 ? 2 : c) }).formats, { 2: EURO });
  assert.equal(remapStyle({ formats: { 1: EURO } }, { row: (r) => r, col: () => null }).formats, undefined);
});

test(`formatted numbers are sorted as numbers`, () => {
  const rows = [[`h`], [`1${S}200,00${S}€`], [`90,00${S}€`], [`15${S}000,00${S}€`]];
  assert.deepEqual(planSort(rows, 0, `asc`, 3)?.order, [1, 0, 2]);
  const energy = [[`h`], [`120${S}kWh/m².an`], [`45${S}kWh/m².an`]];
  assert.deepEqual(planSort(energy, 0, `asc`, 2)?.order, [1, 0]);
});
