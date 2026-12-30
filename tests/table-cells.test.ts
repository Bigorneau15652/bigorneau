import { test } from "node:test";
import assert from "node:assert/strict";
import { rectOf, styleCells } from "../src/table-cells";
import { findTable, tableContext } from "../src/table-edit";

const NOTE = `Avant\n\n%% mmw-table {"header":true,"formulas":{"C1":"=B1*2"}} %%\n\n| Poste | Prix | Double |\n| --- | --- | --- |\n| a | 10 | 20 |\n| b | 30 | 40 |\n`;
const at = NOTE.indexOf(`| Poste`);
const styleOf = (text: string, from: number): ReturnType<typeof tableContext> => {
  const found = findTable(text, from);
  assert.ok(found);
  return tableContext(text, found);
};

test(`colours of a rectangle of cells are written in the comment of the table and taken away again`, () => {
  const rect = rectOf({ row: 2, col: 1 }, { row: 1, col: 0 });
  assert.deepEqual(rect, { row1: 1, col1: 0, row2: 2, col2: 1 });
  const done = styleCells(NOTE, at, rect, { kind: `ground`, color: `#d5f0c9` });
  assert.ok(done && done.text.slice(done.from).startsWith(`| Poste`));
  const style = styleOf(done.text, done.from).style;
  assert.deepEqual(Object.keys(style.colors ?? {}), [`1,0`, `1,1`, `2,0`, `2,1`]);
  assert.equal(style.header, true);
  assert.deepEqual(style.formulas, { C1: `=B1*2` });
  const ink = styleCells(done.text, done.from, rect, { kind: `text`, color: `#c00000` });
  assert.ok(ink);
  assert.deepEqual(styleOf(ink.text, ink.from).style.colors?.[`1,0`], { b: `#d5f0c9`, t: `#c00000` });
  const noGround = styleCells(ink.text, ink.from, rect, { kind: `ground`, color: undefined });
  assert.ok(noGround);
  const none = styleCells(noGround.text, noGround.from, rect, { kind: `text`, color: undefined });
  assert.ok(none && !none.text.includes(`colors`));
});

test(`bold and italic are written in the typed cells and taken away when all have them, formulas left as they are`, () => {
  const rect = rectOf({ row: 1, col: 1 }, { row: 2, col: 2 });
  const bold = styleCells(NOTE, at, rect, { kind: `bold` });
  assert.ok(bold && bold.text.includes(`| a | **10** | 20 |`) && bold.text.includes(`| b | **30** | **40** |`));
  const both = styleCells(bold.text, bold.from, rect, { kind: `italic` });
  assert.ok(both && both.text.includes(`***10***`));
  const italic = styleCells(both.text, both.from, rect, { kind: `bold` });
  assert.ok(italic && italic.text.includes(`| a | *10* | 20 |`));
  assert.equal(styleCells(NOTE, 0, rect, { kind: `bold` }), null);
});
