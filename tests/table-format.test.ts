import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanColors, textOn } from "../src/table-colors";
import { cleanFormats, isValidUnit, readDigits, reformatCell, separateThousands, writeDigits } from "../src/table-format";
import { formatTableMarker, parseTableMarker } from "../src/table-marker";
import { newTableBlock, recalcTable, remapStyle, rewriteTable } from "../src/table-edit";
import { planSort } from "../src/table-sort";
import { composeNote } from "../src/export/compose";
import { measureText } from "../src/export/font-metrics";
import { buildExportDoc } from "../src/export/doc-tree";
import { renderHtml } from "../src/export/html/html-doc";
import { resolveTable } from "../src/table-totals";

const S = `\u00a0`;
const EURO = { u: `€` };

test(`a typed number is read and written with a format without losing a digit`, () => {
  assert.equal(readDigits(`12${S}345,6${S}€`, `€`), `12345.6`);
  assert.equal(readDigits(`-0,5 %`, `%`), `-0.5`);
  assert.equal(readDigits(`douze`, `€`), null);
  assert.equal(readDigits(``, ``), null);
  assert.equal(writeDigits(`12345.6`, EURO, 2, true, true), `12${S}345,60${S}€`);
  assert.equal(writeDigits(`1234567.891`, { u: `kWh` }, 2, true, false), `1234567,891${S}kWh`);
  assert.equal(writeDigits(`-1234`, { u: `` }, 0, false, true), `-1${S}234`);
  assert.equal(reformatCell(`3,14159`, { u: `` }, { u: `` }, 1, true, true), `3,14159`);
  assert.equal(reformatCell(`**1234,5**`, undefined, EURO, null, true, true), `**1${S}234,50${S}€**`);
  assert.equal(reformatCell(`1${S}234,50${S}€`, EURO, undefined, null, true, false), `1234,50`);
  assert.equal(reformatCell(`Poste`, undefined, EURO, null, true, true), `Poste`);
});

test(`units and formats that could break the note are refused`, () => {
  for (const u of [``, `%`, `€`, `kWh/m².an`, `°C`, `kg CO₂`, `DJU`]) assert.ok(isValidUnit(u), u);
  for (const u of [`a|b`, `}`, `12`, `%%`, `x`.repeat(13), ` kWh`]) assert.ok(!isValidUnit(u), u);
  assert.deepEqual(cleanFormats({ 1: EURO, 2: { u: `|` }, x: EURO }), { 1: EURO });
  const marker = formatTableMarker({ formats: { 1: EURO } });
  assert.deepEqual(parseTableMarker(marker ?? ``)?.formats, { 1: EURO });
});

test(`formulas and totals read the numbers of a formatted column, a percentage counting as in a spreadsheet`, () => {
  const cells = [[`Poste`, `Montant`, `Taux`, `Part`], [`a`, `1000`, `20`, `=B1*C1`], [`b`, `2${S}500${S}€`, `10${S}%`, `=B2*C2`], [`Somme`, ``, ``, ``]];
  const style = { formats: { 1: EURO, 2: { u: `%` }, 3: EURO }, totalRow: { row: 3, fn: `SOMME` }, thousands: true };
  const out = resolveTable(cells, style, { decimals: null, comma: true }).values;
  assert.equal(out[1][1], `1${S}000,00${S}€`);
  assert.equal(out[1][2], `20${S}%`);
  assert.equal(out[1][3], `200,00${S}€`);
  assert.equal(out[2][3], `250,00${S}€`);
  assert.equal(out[3][1], `**3${S}500,00${S}€**`);
  assert.equal(out[3][2], `**30${S}%**`);
  assert.equal(out[3][3], `**450,00${S}€**`);
  const count = resolveTable([[`A`, `B`], [`x`, `5`], [``, `=NB(B1)`]], { formats: { 1: EURO }, thousands: true }, { decimals: null, comma: true }).values;
  assert.equal(count[2][1], `1`);
});

test(`a table writes its formats in the note, keeps them when recalculated and follows moved columns`, () => {
  const block = newTableBlock({ rows: 2, cols: 2, style: { formats: { 1: EURO }, thousands: true }, caption: false, cells: [[`Poste`, `Montant`], [`a`, `12345,6`]] });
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

test(`the thousands of every number of a table are separated, except the years, the codes and the texts`, () => {
  assert.equal(separateThousands(`12345,6`, true, true), `12${S}345,6`);
  assert.equal(separateThousands(`**-1234567.5**`, true, true), `**-1${S}234${S}567.5**`);
  assert.equal(separateThousands(`2026`, true, true), `2026`);
  assert.equal(separateThousands(`2026`, true, false), `2${S}026`);
  for (const kept of [`007`, `0612345678`, `06 12 34 56 78`, `12 kWh`, `31/12/2026`, `lot 1234`, ``]) assert.equal(separateThousands(kept, true, true), kept);
  assert.equal(separateThousands(`12${S}345`, false, true), `12345`);
  const out = resolveTable([[`A`, `B`, `C`], [`2026`, `1500`, `=B1+500`]], { thousands: true }, { decimals: null, comma: true }).values;
  assert.deepEqual(out[1], [`2026`, `1${S}500`, `2${S}000`]);
  const read = resolveTable([[`A`, `B`], [`1${S}500`, `=A1*2`]], {}, { decimals: null, comma: true }).values;
  assert.equal(read[1][1], `3000`);
  const marker = formatTableMarker({ thousands: true });
  assert.equal(parseTableMarker(marker ?? ``)?.thousands, true);
  // A table written by version 0.52.0, where the separator was kept in each format.
  const old = parseTableMarker(`%% mmw-table {"formats":{"1":{"u":"€","t":true}}} %%`);
  assert.equal(old?.thousands, true);
  assert.deepEqual(old?.formats, { 1: EURO });
});

test(`colours of cells are checked, kept in the note and follow their rows and columns`, () => {
  assert.deepEqual(cleanColors({ '1,0': { b: `#FFF2A8`, t: `red` }, '0,1': { t: `#000000` }, x: { b: `#000000` }, '2,2': { b: `url(x)` } }), { '0,1': { t: `#000000` }, '1,0': { b: `#fff2a8` } });
  assert.equal(textOn(`#1f4e79`), `#ffffff`);
  assert.equal(textOn(`#fff2a8`), `#000000`);
  const style = { colors: { '2,1': { b: `#d5f0c9` } } };
  assert.deepEqual(parseTableMarker(formatTableMarker(style) ?? ``)?.colors, style.colors);
  assert.deepEqual(remapStyle(style, { row: (r) => (r === 2 ? 1 : r), col: (c) => c + 1 }).colors, { '1,2': { b: `#d5f0c9` } });
  assert.equal(remapStyle(style, { row: () => null, col: (c) => c }).colors, undefined);
});

test(`the export draws the colours of the cells, black or white being chosen on a coloured ground`, async () => {
  const text = `%% mmw-table {"colors":{"1,0":{"b":"#1f4e79"},"1,1":{"t":"#c00000"}}} %%\n\n| a | b |\n| --- | --- |\n| x | y |\n`;
  const doc = buildExportDoc(text, `N.md`);
  const html = renderHtml(doc, { images: new Map(), formulas: new Map() }).html;
  assert.ok(html.includes(`<td style="background:#1f4e79;color:#ffffff;">x</td>`));
  assert.ok(html.includes(`<td style="color:#c00000;">y</td>`));
  const pages = composeNote(text, `N.md`).pages;
  const rows = pages.flatMap((p) => p.rows).filter((r) => r.kind === `table`);
  assert.equal(rows[1].fills?.[0]?.color, `#1f4e79`);
  assert.deepEqual(rows[1].cells?.map((c) => c.color), [`#ffffff`, `#c00000`]);
  assert.equal(rows[0].fills, undefined);
});

test(`a number with separated thousands is never wider than its column in the export, bold or not`, () => {
  for (const columns of [6, 8, 11]) {
    const value = `1${S}400,00${S}€`;
    const line = (cells: string[]): string => `| ${cells.join(` | `)} |`;
    const head = line(Array.from({ length: columns }, (_c, i) => `Conséquences ${i}`));
    const rule = line(Array.from({ length: columns }, () => `---`));
    const row = line(Array.from({ length: columns }, (_c, i) => (i % 2 === 0 ? `**${value}**` : value)));
    const rows = composeNote(`${head}\n${rule}\n${row}\n`, `N.md`).pages.flatMap((p) => p.rows).filter((r) => r.kind === `table`);
    const last = rows[rows.length - 1];
    assert.equal(last.cells?.length, columns);
    last.cells?.forEach((cell, c) => assert.ok(measureText(cell.text, last.fontSize, c % 2 === 0 ? `bold` : `regular`).width <= cell.width + 0.01, `${columns} columns, column ${c}`));
  }
});
