import { test } from "node:test";
import assert from "node:assert/strict";
import { canCombine, chartBlock, chartTarget, cleanColor, defaultChart, findCharts, parseChart, parseNumber, parseSeriesOptions, parseTable, replaceChart, serializeChart, shapeOf, sideOf, usesRightAxis } from "../src/chart/spec";
import { buildExportDoc } from "../src/export/doc-tree";
import { isImageTarget } from "../src/export/image";
import { boundedScale, formatNumber, niceScale, renderChart, valueText } from "../src/chart/render";
import { paletteColor } from "../src/chart/spec";

// Light check that the SVG is well formed: every opening tag is closed (no XML parser needed).
function wellFormed(svg: string): void {
  const stack: string[] = [];
  for (const m of svg.matchAll(/<(\/?)([a-zA-Z]+)([^>]*?)(\/?)>/g)) {
    if (m[4] === `/`) continue;
    if (m[1] === `/`) assert.equal(stack.pop(), m[2]);
    else stack.push(m[2]);
  }
  assert.equal(stack.length, 0);
}

test(`graphique : lecture et ecriture du bloc`, () => {
  const spec = parseChart([`type: line`, `title: Ventes de l'annee`, `x-title: Mois`, `legend: oui`, `values: true`, `colors: #f00, zzz, #00ff00`, `data:`, `;Serie A;Serie B;Serie C`, `Jan;1,5;2;`, `Fev;3;x;4`].join(`\n`));
  assert.equal(spec.type, `line`);
  assert.equal(spec.title, `Ventes de l'annee`);
  assert.equal(spec.valueMode, `value`);
  assert.equal(spec.legend, `bottom`);
  assert.deepEqual(spec.categories, [`Jan`, `Fev`]);
  assert.deepEqual(spec.series.map((s) => s.name), [`Serie A`, `Serie B`, `Serie C`]);
  assert.deepEqual(spec.series[0].values, [1.5, 3]);
  assert.deepEqual(spec.series[1].values, [2, null]);
  assert.deepEqual(spec.series[2].values, [null, 4]);
  assert.deepEqual(spec.colors, [`#ff0000`, ``, `#00ff00`]);
  // Writing then reading gives the same chart.
  assert.deepEqual(parseChart(serializeChart(spec)), spec);
  assert.ok(chartBlock(spec).startsWith("```bigorneau-chart\n"));
});

test(`graphique : valeurs invalides, couleurs et blocs trouves dans une note`, () => {
  assert.equal(parseNumber(`1 234,5`), 1234.5);
  assert.equal(parseNumber(``), null);
  assert.ok(Number.isNaN(parseNumber(`abc`)));
  assert.equal(cleanColor(`#ABC`), `#aabbcc`);
  assert.equal(cleanColor(`red`), null);
  assert.equal(cleanColor(`#12345`), null);
  // An empty block gives the default chart; unknown lines are ignored.
  assert.deepEqual(parseChart(``), defaultChart());
  assert.equal(parseChart(`type: camembert\nfoo: bar`).type, `bar`);
  const note = [`# T`, ``, "```bigorneau-chart", `type: pie`, `data:`, `;V`, `A;1`, "```", ``, "```js", `x`, "```", "```bigorneau-chart", `type: bar`].join(`\n`);
  const found = findCharts(note);
  assert.equal(found.length, 1);
  assert.deepEqual([found[0].startLine, found[0].endLine], [2, 7]);
  assert.equal(chartTarget(found[0].source), chartTarget(`${found[0].source}\n`));
  assert.notEqual(chartTarget(`type: pie`), chartTarget(`type: bar`));
});

test(`graphique : echelle lisible et dessin des trois types`, () => {
  const s = niceScale(0, 47);
  assert.deepEqual([s.min, s.max, s.step], [0, 50, 10]);
  assert.deepEqual(niceScale(-3, 8).ticks, [-5, 0, 5, 10]);
  assert.ok(niceScale(5, 5).max > niceScale(5, 5).min);
  assert.equal(formatNumber(1.234, `,`), `1,23`);
  const base = parseChart([`type: bar`, `values: true`, `data:`, `;A;B`, `x;1;2`, `y;3;-4`, `z;;5`].join(`\n`));
  for (const type of [`bar`, `line`, `pie`] as const) {
    for (const extra of [{}, { horizontal: true }, { stacked: true }]) {
      const svg = renderChart({ ...base, type, ...extra, xTitle: `Axe <x>`, yTitle: `Y` }, { decimal: `,` });
      assert.ok(svg.startsWith(`<svg `) && svg.endsWith(`</svg>`), type);
      assert.ok(!/NaN|undefined|Infinity/.test(svg), `${type} ${JSON.stringify(extra)}`);
      wellFormed(svg);
    }
  }
  // The text is escaped.
  assert.ok(renderChart({ ...base, xTitle: `a<b&c` }).includes(`a&lt;b&amp;c`));
  // Empty and one-slice charts do not fail.
  assert.ok(renderChart({ ...defaultChart(), type: `pie`, series: [{ name: ``, values: [0, 0, 0] }] }).includes(`—`));
  assert.ok(renderChart({ ...defaultChart(), type: `pie`, series: [{ name: ``, values: [4, 0, 0] }] }).includes(`<circle`));
});

test(`graphique : cellules collees, remplacement du bloc et figure de l'export`, () => {
  const table = parseTable(`\tA\tB\nx\t1,5\t2\ny\t3\t`);
  assert.deepEqual(table?.categories, [`x`, `y`]);
  assert.deepEqual(table?.series.map((s) => s.values), [[1.5, 3], [2, null]]);
  assert.equal(parseTable(`seulement une ligne`), null);
  // Without a row of names, the first row is data (it holds numbers): nothing is lost.
  const days = parseTable(`Lundi\t35\t14\nMardi\t25\t53\nMercredi\t15\t86`);
  assert.deepEqual(days?.categories, [`Lundi`, `Mardi`, `Mercredi`]);
  assert.deepEqual(days?.series.map((x) => [x.name, x.values]), [[``, [35, 25, 15]], [``, [14, 53, 86]]]);
  // A row of names stays a row of names; the choice can be forced.
  assert.deepEqual(parseTable(`\tT1\tT2\nMardi\t25\t53`)?.series.map((x) => x.name), [`T1`, `T2`]);
  assert.deepEqual(parseTable(`2020\t2021\nx\t1`, { header: true })?.series.map((x) => x.name), [`2021`]);
  assert.equal(parseTable(`Lundi\t35\t14`)?.categories.length, 1);
  assert.deepEqual(parseTable(`A\tB\nx\t1`, { header: false })?.categories, [`A`, `x`]);
  const note = [`avant`, "```bigorneau-chart", `type: pie`, "```", `apres`].join(`\n`);
  const found = findCharts(note)[0];
  const next = replaceChart(note, found, chartBlock({ ...defaultChart(), type: `line`, title: `T` }));
  assert.ok(next.startsWith(`avant\n`) && next.endsWith(`\napres`));
  assert.equal(findCharts(next)[0].source.includes(`type: line`), true);
  // In the export, the chart is a figure whose caption is its title and whose target stands for the chart.
  const doc = buildExportDoc([`# N`, ``, "```bigorneau-chart", `type: bar`, `title: Ventes`, `data:`, `;A`, `x;1`, "```", ``, `texte`].join(`\n`), `N.md`);
  const fig = doc.sections[0].blocks.find((b) => b.type === `figure`) ?? doc.blocks.find((b) => b.type === `figure`);
  assert.ok(fig && fig.type === `figure`);
  if (fig && fig.type === `figure`) {
    assert.equal(fig.caption, `Ventes`);
    assert.equal(isImageTarget(fig.target), true);
    assert.ok(fig.target.startsWith(`bigorneau-chart:`));
  }
});

test(`graphique : styles de couleurs, legende placee, valeurs et pourcentages`, () => {
  // Old files: `values: true` and `legend: false` keep their meaning, the new words are read.
  assert.equal(parseChart(`values: false`).valueMode, `none`);
  assert.equal(parseChart(`values: pourcentages`).valueMode, `percent`);
  assert.equal(parseChart(`values: both`).valueMode, `both`);
  assert.equal(parseChart(`legend: false`).legend, `none`);
  assert.equal(parseChart(`legend: gauche`).legend, `left`);
  assert.equal(parseChart(`legend: dessus`).legend, `top`);
  assert.equal(parseChart(`palette: pastel`).palette, `pastel`);
  assert.equal(parseChart(`palette: inconnu`).palette, `default`);
  const spec = parseChart(`type: bar\nvalues: both\nlegend: right\npalette: gray\ndata:\n;A;B\nx;1;3\ny;2;2`);
  assert.deepEqual(parseChart(serializeChart(spec)), spec);
  // The ramps spread their colours from dark to light over the series.
  assert.notEqual(paletteColor(`blue`, 0, 4), paletteColor(`blue`, 3, 4));
  assert.equal(paletteColor(`acid`, 0, 3), paletteColor(`acid`, 12, 3));
  // Values: nothing, data, percentage of the total, or both.
  assert.equal(valueText(`none`, 5, 20, `,`), ``);
  assert.equal(valueText(`value`, 5, 20, `,`), `5`);
  assert.equal(valueText(`percent`, 5, 20, `,`), `25 %`);
  assert.equal(valueText(`both`, 1.5, 6, `,`), `1,5 (25 %)`);
  assert.equal(valueText(`percent`, 1, 0, `.`), `0 %`);
  // Every legend place, every style and every value mode give a clean picture; the grey style is hatched.
  for (const type of [`bar`, `line`, `pie`] as const) {
    for (const legend of [`top`, `bottom`, `left`, `right`, `none`] as const) {
      for (const palette of [`default`, `acid`, `pastel`, `blue`, `red`, `green`, `gray`] as const) {
        const svg = renderChart({ ...spec, type, legend, palette, valueMode: `both` }, { decimal: `,` });
        assert.ok(!/NaN|undefined|Infinity/.test(svg), `${type} ${legend} ${palette}`);
        wellFormed(svg);
        if (palette === `gray`) assert.ok(svg.includes(`<pattern`) && (type === `line` || svg.includes(`url(#mmw-hatch-0)`)));
        else assert.ok(!svg.includes(`<pattern`));
      }
    }
  }
  // No legend: the names of the series are not drawn.
  assert.ok(!renderChart({ ...spec, legend: `none`, palette: `default`, series: spec.series.map((x, i) => ({ ...x, name: `Zorglub${i}` })) }).includes(`Zorglub`));
  assert.ok(renderChart({ ...spec, legend: `left`, palette: `default`, series: spec.series.map((x, i) => ({ ...x, name: `Zorglub${i}` })) }).includes(`Zorglub0`));
});

test(`graphique : aires, anneau, nuage de points et radar`, () => {
  const base = parseChart([`type: area`, `stacked: true`, `values: both`, `legend: top`, `data:`, `;A;B`, `x;1;3`, `y;2;`, `z;4;2`, `w;3;1`].join(`\n`));
  assert.equal(base.type, `area`);
  assert.equal(base.stacked, true);
  for (const type of [`bar`, `line`, `area`, `pie`, `donut`, `scatter`, `radar`] as const) {
    // The type is written and read back; the grid and the stacking are written only where they mean something.
    const spec = { ...base, type };
    assert.deepEqual(parseChart(serializeChart(spec)).type, type);
    assert.equal(serializeChart(spec).includes(`stacked:`), type === `bar` || type === `area`, type);
    assert.equal(serializeChart(spec).includes(`grid:`), type !== `pie` && type !== `donut`, type);
    for (const legend of [`top`, `bottom`, `left`, `right`, `none`] as const) {
      for (const palette of [`default`, `gray`, `pastel`] as const) {
        for (const stacked of [false, true]) {
          const svg = renderChart({ ...spec, legend, palette, stacked }, { decimal: `,` });
          assert.ok(!/NaN|undefined|Infinity/.test(svg), `${type} ${legend} ${palette}`);
          wellFormed(svg);
        }
      }
    }
  }
  // Areas are filled surfaces; the grey style hatches them; a donut has its total in the hole; a radar needs three axes.
  assert.ok(renderChart({ ...base, type: `area`, stacked: false, palette: `default` }).includes(`fill-opacity="0.55"`));
  assert.ok(renderChart({ ...base, type: `area`, palette: `gray` }).includes(`url(#mmw-hatch-0)`));
  assert.ok(renderChart({ ...base, type: `donut`, series: [{ name: ``, values: [1, 2, 3, 4] }] }).includes(`>10</text>`));
  assert.ok(renderChart({ ...defaultChart(), type: `donut`, series: [{ name: ``, values: [4, 0, 0] }] }).includes(`fill-rule="evenodd"`));
  assert.ok(renderChart({ ...base, type: `radar`, categories: [`a`, `b`], series: [{ name: `s`, values: [1, 2] }] }).includes(`—`));
  // Scatter: the first column gives X, a text that is not a number is replaced by the rank of the row, a series can have empty cells.
  const scatter = renderChart({ ...base, type: `scatter`, categories: [`1,5`, `abc`, `4`, `10`], showGrid: true });
  assert.ok(scatter.includes(`<circle`) && !/NaN/.test(scatter));
  assert.ok(renderChart({ ...base, type: `scatter`, palette: `gray`, series: [0, 1, 2, 3].map((i) => ({ name: `s${i}`, values: [1, 2, 3, 4] })) }).includes(`<rect x=`));
  // Empty data does not fail.
  for (const type of [`area`, `donut`, `scatter`, `radar`] as const) assert.ok(renderChart({ ...defaultChart(), type, categories: [``], series: [{ name: ``, values: [null] }] }).startsWith(`<svg`));
});

test(`graphique : taille, unite, decimales et lignes de seuil dans le bloc`, () => {
  const text = [`type: bar`, `values: value`, `width: 900`, `height: 5000`, `unit: €`, `decimals: 1`, `line: 4 | Objectif`, `line: moyenne | Moy`, `line: abc`, `data:`, `;A`, `x;2`, `y;6`].join(`\n`);
  const spec = parseChart(text);
  assert.equal(spec.width, 900);
  assert.equal(spec.height, 1200);
  assert.equal(spec.unit, `€`);
  assert.equal(spec.decimals, 1);
  assert.deepEqual(spec.lines.map((l) => l.kind), [`value`, `mean`]);
  // Written and read again, the same values come back; the default size is not written.
  const again = parseChart(serializeChart(spec));
  assert.deepEqual([again.width, again.height, again.unit, again.decimals, again.lines.length], [900, 1200, `€`, 1, 2]);
  assert.ok(!serializeChart(defaultChart()).includes(`width:`));
  // An old block without these lines keeps the default values.
  const old = parseChart([`type: bar`, `data:`, `;A`, `x;1`].join(`\n`));
  assert.deepEqual([old.width, old.height, old.unit, old.decimals, old.lines.length], [640, 380, ``, null, 0]);
  // The size changes the picture but not the size of the text.
  const small = renderChart({ ...spec, width: 400, height: 300 }, { decimal: `,` });
  const big = renderChart({ ...spec, width: 900, height: 600 }, { decimal: `,` });
  assert.ok(small.includes(`viewBox="0 0 400 300"`) && big.includes(`viewBox="0 0 900 600"`));
  assert.ok(small.includes(`font-size="12"`) && big.includes(`font-size="12"`));
  // Unit, decimals and lines are drawn; the mean of 2 and 6 is 4.
  assert.ok(big.includes(`2,0 €`) && big.includes(`6,0 €`));
  assert.ok(big.includes(`Objectif`) && big.includes(`Moy (4,0 €)`));
  assert.ok(big.includes(`stroke-dasharray`));
  wellFormed(big);
  assert.equal(valueText(`value`, 5, 20, `,`, { unit: `%`, decimals: 0 }), `5 %`);
  assert.equal(formatNumber(2, `.`, 2), `2.00`);
  // Lines are also drawn for horizontal bars, lines and scatter charts.
  for (const extra of [{ horizontal: true }, { type: `line` as const }, { type: `scatter` as const }]) wellFormed(renderChart({ ...spec, ...extra }, { decimal: `.` }));
});

test(`graphique : axes avec minimum, maximum et pas choisis`, () => {
  // The block keeps what is fixed and nothing else; a decimal comma is read.
  const text = [`type: bar`, `min: 10`, `max: 50,5`, `step: 10`, `x-min: 3`, `data:`, `;A`, `x;20`, `y;60`].join(`\n`);
  const spec = parseChart(text);
  assert.deepEqual(spec.axis, { min: 10, max: 50.5, step: 10 });
  // The X axis only belongs to scatter charts: it is not written for bars.
  const out = serializeChart(spec);
  assert.ok(out.includes(`min: 10`) && out.includes(`max: 50.5`) && out.includes(`step: 10`) && !out.includes(`x-min`));
  const scatter = parseChart(serializeChart({ ...parseChart(text), type: `scatter` }));
  assert.equal(scatter.xAxis.min, 3);
  assert.deepEqual(parseChart(serializeChart(scatter)), scatter);
  // Nothing fixed: nothing written, and a step that is not positive is dropped.
  assert.ok(!/(^|\n)(min|max|step):/.test(serializeChart(defaultChart())));
  assert.equal(parseChart([`type: bar`, `step: -2`, `data:`, `;A`, `x;1`].join(`\n`)).axis.step, null);
  // The scale takes exactly the bounds fixed, with graduations from the minimum.
  const s = boundedScale(0, 100, { min: 10, max: 50, step: 10 });
  assert.deepEqual([s.min, s.max, s.ticks.join(`,`)], [10, 50, `10,20,30,40,50`]);
  // Only a maximum fixed: the minimum stays automatic.
  const m = boundedScale(0, 100, { min: null, max: 40, step: null });
  assert.equal(m.max, 40);
  assert.ok(m.min <= 0 && m.ticks[m.ticks.length - 1] <= 40);
  // A minimum that is not under the maximum is ignored, so is a step that gives too many graduations.
  assert.deepEqual(boundedScale(0, 100, { min: 80, max: 20, step: null }).ticks, niceScale(0, 100).ticks);
  assert.ok(boundedScale(0, 100, { min: 0, max: 100, step: 0.5 }).ticks.length <= 51);
  assert.equal(boundedScale(0, 100, { min: 0, max: 100, step: 0.5 }).step, niceScale(0, 100).step);
  // Without any choice the scale is the automatic one.
  assert.deepEqual(boundedScale(0, 87, { min: null, max: null, step: null }), niceScale(0, 87));
});

test(`graphique : donnees coupees au bord quand les bornes sont fixees`, () => {
  const base = parseChart([`type: bar`, `data:`, `;A`, `bas;5`, `haut;200`].join(`\n`));
  const auto = renderChart(base, { decimal: `.` });
  const fixed = renderChart({ ...base, axis: { min: 0, max: 50, step: 10 } }, { decimal: `.` });
  wellFormed(fixed);
  // The tick labels follow the bounds: 0 to 50, not the automatic 0 to 200.
  assert.ok(fixed.includes(`>50<`) && !fixed.includes(`>200<`) && auto.includes(`>200<`));
  // The long bar stops at the frame: no rectangle is taller than the plot, and no rectangle starts above it.
  const heights = [...fixed.matchAll(/<rect [^>]*y="([\d.-]+)" width="[\d.]+" height="([\d.]+)"/g)].map((x) => [Number(x[1]), Number(x[2])]);
  const top = Math.min(...heights.map(([y]) => y));
  assert.ok(top >= 0 && heights.every(([y, h]) => y + h <= base.height));
  // Lines and areas are clipped to the frame; without bounds there is no clip.
  const line = renderChart({ ...base, type: `line`, axis: { min: 0, max: 50, step: null } }, { decimal: `.` });
  wellFormed(line);
  assert.ok(line.includes(`<clipPath`) && line.includes(`clip-path="url(#`));
  assert.ok(!renderChart({ ...base, type: `line` }, { decimal: `.` }).includes(`<clipPath`));
  // A threshold line outside the bounds is not drawn; one inside is.
  const marks = { ...base, axis: { min: 0, max: 50, step: null }, lines: [{ kind: `value` as const, value: 400, label: `Hors` }, { kind: `value` as const, value: 20, label: `Dedans` }] };
  const withLines = renderChart(marks, { decimal: `.` });
  assert.ok(!withLines.includes(`Hors`) && withLines.includes(`Dedans`));
  // Scatter: a point outside the fixed bounds is not drawn; radar and horizontal bars stay well formed.
  const scatter = parseChart([`type: scatter`, `data:`, `;A`, `1;5`, `2;500`].join(`\n`));
  const cut = renderChart({ ...scatter, axis: { min: 0, max: 10, step: null } }, { decimal: `.` });
  assert.equal([...cut.matchAll(/<circle /g)].length, 1);
  for (const extra of [{ type: `radar` as const }, { horizontal: true }, { type: `area` as const }]) wellFormed(renderChart({ ...base, ...extra, categories: [`a`, `b`, `c`], series: [{ name: `A`, values: [5, 200, 30] }], axis: { min: 0, max: 50, step: 10 } }, { decimal: `.` }));
});

test(`graphique combine : forme et axe de chaque serie dans le bloc`, () => {
  const source = [`type: bar`, `y2-title: Temperature`, `y2-unit: °C`, `y2-min: 0`, `y2-max: 30`, `y2-step: 10`, `series-2: line, right`, `series-3: aire, gauche`, `series-9: line, right`, `data:`, `;kWh;Temp;Surface`, `Jan;100;5;7`, `Fev;120;7;8`].join(`\n`);
  const spec = parseChart(source);
  assert.deepEqual([0, 1, 2].map((i) => shapeOf(spec, i)), [`bar`, `line`, `area`]);
  assert.deepEqual([0, 1, 2].map((i) => sideOf(spec, i)), [`left`, `right`, `left`]);
  assert.ok(usesRightAxis(spec) && canCombine(spec));
  assert.equal(spec.y2Title, `Temperature`);
  assert.equal(spec.y2Unit, `°C`);
  assert.deepEqual(spec.axis2, { min: 0, max: 30, step: 10 });
  // A line for a series that does not exist is ignored; the written block reads back the same.
  assert.equal(spec.series.length, 3);
  const text = serializeChart(spec);
  assert.ok(text.includes(`series-2: line, right`) && text.includes(`series-3: area, left`) && !text.includes(`series-1`) && !text.includes(`series-9`));
  assert.ok(text.includes(`y2-title: Temperature`) && text.includes(`y2-unit: °C`) && text.includes(`y2-min: 0`) && text.includes(`y2-step: 10`));
  assert.equal(serializeChart(parseChart(text)), text);
  // Words of both languages, in any order, and words that mean nothing.
  assert.deepEqual(parseSeriesOptions(`droite, courbe`), { shape: `line`, side: `right` });
  assert.deepEqual(parseSeriesOptions(`bars`), { shape: `bar` });
  assert.deepEqual(parseSeriesOptions(`zzz`), {});
});

test(`graphique combine : barres toujours a gauche, et aucun melange pour les barres horizontales ou les autres types`, () => {
  const spec = parseChart([`type: bar`, `series-1: bar, right`, `data:`, `;A;B`, `x;1;2`].join(`\n`));
  assert.equal(sideOf(spec, 0), `left`);
  // The right axis is not offered for horizontal bars, nor for a pie: the choices are ignored and not written.
  const horizontal = parseChart([`type: bar`, `horizontal: true`, `series-2: line, right`, `data:`, `;A;B`, `x;1;2`].join(`\n`));
  assert.ok(!canCombine(horizontal) && shapeOf(horizontal, 1) === `bar` && !usesRightAxis(horizontal));
  assert.ok(!serializeChart(horizontal).includes(`series-`));
  const svg = renderChart(horizontal, { decimal: `.` });
  wellFormed(svg);
  assert.ok(!svg.includes(`<circle`) && !svg.includes(`rotate(90`));
  const pie = parseChart([`type: pie`, `series-1: line, right`, `data:`, `;A`, `x;1`, `y;2`].join(`\n`));
  assert.ok(!canCombine(pie) && !serializeChart(pie).includes(`series-`));
});

test(`graphique combine : barres et courbe sur deux axes`, () => {
  const spec = parseChart([`type: bar`, `values: value`, `unit: kWh`, `y2-unit: °C`, `y2-title: Temperature`, `series-2: line, right`, `data:`, `;Conso;Temp`, `Jan;2000;5`, `Fev;1500;8`, `Mar;900;14`].join(`\n`));
  const svg = renderChart(spec, { decimal: `.` });
  wellFormed(svg);
  // Bars on the left axis, a line with markers on the right one, the title of the right axis turned the other way, and each unit on its numbers.
  assert.equal([...svg.matchAll(/<circle /g)].length, 3);
  assert.ok(svg.includes(`rotate(90`) && svg.includes(`Temperature`));
  // A no-break space (U+00A0) separates a number from its unit.
  assert.ok(svg.includes(`2000\u00a0kWh`) && svg.includes(`14\u00a0°C`) && !svg.includes(`14\u00a0kWh`));
  // The two scales are independent: 14 degrees is far from the top of a scale that goes up to 2000, and the margin makes room for the right axis.
  const without = renderChart({ ...spec, series: spec.series.map((x) => ({ ...x, side: undefined })) }, { decimal: `.` });
  assert.ok(!without.includes(`rotate(90`));
  const barX = (text: string): number => Math.max(...[...text.matchAll(/<rect [^>]*x="([\d.]+)" y="[\d.]+" width="([\d.]+)"/g)].map((x) => Number(x[1]) + Number(x[2])));
  assert.ok(barX(svg) < barX(without));
  // The right axis follows its own bounds, and clips what goes beyond them.
  const fixed = renderChart({ ...spec, axis2: { min: 0, max: 10, step: null } }, { decimal: `.` });
  wellFormed(fixed);
  assert.ok(fixed.includes(`<clipPath`));
  // Piled bars and an area on the right axis, in grey, with the mean line on the left axis.
  const mixed = parseChart([`type: bar`, `stacked: true`, `palette: gray`, `line: mean | Moyenne`, `series-3: area, right`, `series-4: line, left`, `data:`, `;A;B;C;D`, `x;1;2;30;4`, `y;2;3;40;5`].join(`\n`));
  const mixedSvg = renderChart(mixed, { decimal: `,` });
  wellFormed(mixedSvg);
  assert.ok(mixedSvg.includes(`Moyenne`) && mixedSvg.includes(`pattern`));
  // A line chart with one series on the right axis, and an area chart with a bar: all well formed.
  wellFormed(renderChart(parseChart([`type: line`, `series-2: line, right`, `data:`, `;A;B`, `x;1;50`, `y;2;60`].join(`\n`)), { decimal: `.` }));
  wellFormed(renderChart(parseChart([`type: area`, `series-2: bar`, `data:`, `;A;B`, `x;1;50`, `y;2;60`].join(`\n`)), { decimal: `.` }));
});
