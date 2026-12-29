import { test } from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { ensureColorRule, loadCalloutColors } from "../src/callout-colors";
import { CALLOUT_SWATCHES, calloutPaint } from "../src/export/callout";
import { CALLOUT_SNIPPET_HEADER, calloutColorRule, fixCalloutColorValues, hasCalloutColorRule, parseCalloutColors, parseCssColor } from "../src/export/callout-css";
import { composeNote } from "../src/export/compose";
import { buildExportDoc } from "../src/export/doc-tree";
import { renderHtml } from "../src/export/html/html-doc";
import { DEFAULT_PAGE_STYLE } from "../src/export/typeset";

test(`une couleur de feuille de style se lit en rouge vert bleu, en hexadecimal ou en rgb()`, () => {
  assert.equal(parseCssColor(`255, 136, 0`), `#ff8800`);
  assert.equal(parseCssColor(`255 136 0`), `#ff8800`);
  assert.equal(parseCssColor(`rgb(255, 136, 0)`), `#ff8800`);
  assert.equal(parseCssColor(`rgba(255, 136, 0, 0.5)`), `#ff8800`);
  assert.equal(parseCssColor(`#F80`), `#ff8800`);
  assert.equal(parseCssColor(`#FF8800 !important`), `#ff8800`);
  assert.equal(parseCssColor(`var(--color-red-rgb)`), null);
  assert.equal(parseCssColor(`300, 0, 0`), null);
  assert.equal(parseCssColor(`red`), null);
  assert.equal(parseCssColor(``), null);
});

const SNIPPET = `/* Callout Manager */
body {
  --x: 1;
}
.callout[data-callout="grist"] {
  --callout-color: 0, 128, 96;
  --callout-icon: lucide-database;
}
.callout[data-callout=Remarque],
.callout[data-callout='attention'] {
  --callout-color: #cc3300;
}
.callout[data-callout="theme"] {
  --callout-color: var(--color-red-rgb);
}
.callout[data-callout="warning"] .callout-title {
  --callout-color: 1, 2, 3;
}
.theme-dark .callout[data-callout="grist"] {
  --callout-color: 9, 9, 9;
}
.callout[data-callout="grist"] {
  --callout-color: 10, 140, 100;
}
.callout[data-callout="nocolor"] {
  --callout-icon: lucide-star;
}
`;

test(`les couleurs des callouts se lisent dans les regles d'un extrait CSS, la derniere regle l'emportant`, () => {
  assert.deepEqual(parseCalloutColors(SNIPPET), { grist: `#0a8c64`, remarque: `#cc3300`, attention: `#cc3300` });
  assert.deepEqual(parseCalloutColors(``), {});
  assert.deepEqual(parseCalloutColors(`.callout[data-callout="a"] { --callout-color: 1, 2, 3 }`), { a: `#010203` });
  assert.deepEqual(parseCalloutColors(`/* .callout[data-callout="a"] { --callout-color: 1, 2, 3; } */`), {});
  assert.deepEqual(parseCalloutColors(`body .callout[data-callout="b"] { --callout-color: 4,5,6; }`), { b: `#040506` });
});

test(`la couleur du callout lui-meme l'emporte sur celle de l'extrait CSS, qui l'emporte sur celle du type`, () => {
  const base = calloutPaint(`note`, `color`);
  const custom = calloutPaint(`note`, `color`, undefined, `#0a8c64`);
  assert.equal(base.bar, `#448aff`);
  assert.equal(custom.bar, `#0a8c64`);
  assert.equal(custom.rgb, `10, 140, 100`);
  assert.notEqual(custom.fill, base.fill);
  assert.equal(calloutPaint(`note`, `color`, { color: `#336699` }, `#0a8c64`).bar, `#336699`);
  // The black and white looks ignore the colour of the snippet.
  assert.equal(calloutPaint(`note`, `gray`, undefined, `#0a8c64`).bar, `#000000`);
  assert.equal(calloutPaint(`note`, `color`, { mode: `bw` }, `#0a8c64`).look, `gray`);
  // A value that is not a colour is ignored.
  assert.equal(calloutPaint(`note`, `color`, undefined, `javascript:1`).bar, `#448aff`);
});

const NOTE = `# T\n\n> [!grist] Table Grist\n> Texte.\n\n> [!tip] Astuce\n> Texte.\n`;

test(`l'apercu et le PDF dessinent un callout personnalise dans sa couleur`, () => {
  const style = { ...DEFAULT_PAGE_STYLE, calloutColors: { grist: `#0a8c64` } };
  const rows = composeNote(NOTE, `N.md`, undefined, style).typeset.rows.filter((r) => r.callouts !== undefined);
  const bars = rows.map((r) => r.callouts![0].bar);
  assert.ok(bars.includes(`#0a8c64`));
  assert.ok(bars.includes(`#00bfbc`));
  const plain = composeNote(NOTE, `N.md`).typeset.rows.filter((r) => r.callouts !== undefined).map((r) => r.callouts![0].bar);
  assert.ok(!plain.includes(`#0a8c64`));
});

test(`la page HTML dessine un callout personnalise dans sa couleur`, () => {
  const html = renderHtml(buildExportDoc(NOTE, `N.md`), { images: new Map(), formulas: new Map(), calloutColors: { grist: `#0a8c64` } }).html;
  assert.ok(html.includes(`10, 140, 100`));
  const plain = renderHtml(buildExportDoc(NOTE, `N.md`), { images: new Map(), formulas: new Map() }).html;
  assert.ok(!plain.includes(`10, 140, 100`));
});

// The rule that the callout editor writes for the colour of one callout: valid CSS that Obsidian applies to the metadata of the head, never read
// as the colour of a type, and nothing but plain values can reach the style sheet.
test(`calloutColorRule writes the rule of one colour and nothing for an invalid colour`, () => {
  const rule = calloutColorRule(`#0A8C64`);
  assert.ok(rule.includes(`.callout[data-callout][data-callout-metadata="mmw-0a8c64"]`));
  assert.ok(rule.includes(`--callout-color: rgb(10, 140, 100);`));
  assert.equal(calloutColorRule(`red`), ``);
  assert.equal(calloutColorRule(`#fff`), ``);
  assert.equal(calloutColorRule(`#12345"}`), ``);
  assert.deepEqual(parseCalloutColors(`${CALLOUT_SNIPPET_HEADER}\n${rule}`), {});
  assert.ok(hasCalloutColorRule(`${CALLOUT_SNIPPET_HEADER}\n${rule}`, `#0a8c64`));
  assert.ok(!hasCalloutColorRule(`${CALLOUT_SNIPPET_HEADER}\n${rule}`, `#0a8c65`));
});

// The ready-made colours of the editor are eight different colours of the theme of Obsidian, each one written as #rrggbb.
test(`CALLOUT_SWATCHES holds the eight classic colours of the callouts`, () => {
  assert.equal(CALLOUT_SWATCHES.length, 8);
  assert.equal(new Set(CALLOUT_SWATCHES).size, 8);
  for (const c of CALLOUT_SWATCHES) assert.match(c, /^#[0-9a-f]{6}$/);
  assert.deepEqual(CALLOUT_SWATCHES.slice(0, 2), [`#448aff`, `#00b0ff`]);
  assert.equal(CALLOUT_SWATCHES[7], `#767676`);
});

// The buttons of the callout editor have classes of their own: the palette of the panel of controls uses `mmw-swatch`, and sharing the name
// changed the look of that palette in version 0.50.2.
test(`the callout editor does not reuse the classes of the palette of the panel of controls`, () => {
  const modal = readFileSync(`src/callout-modal.ts`, `utf8`);
  assert.ok(!/mmw-swatch/.test(modal));
  assert.ok(/mmw-cswatch/.test(modal));
});

// A vault in memory, with the folder of the settings, to try the reading and the writing of the snippets without Obsidian.
function fakeVault(files: Record<string, string>) {
  const folders = new Set<string>([`.obsidian`]);
  const adapter = {
    exists: async (p: string) => p in files || folders.has(p),
    read: async (p: string) => files[p],
    write: async (p: string, d: string) => {
      files[p] = d;
    },
    mkdir: async (p: string) => {
      folders.add(p);
    },
    remove: async (p: string) => {
      delete files[p];
    },
  };
  return { vault: { adapter, configDir: `.obsidian` } } as never;
}

test(`ensureColorRule creates the snippet, adds each rule once and keeps what the file already holds`, async () => {
  const files: Record<string, string> = { [`.obsidian/appearance.json`]: JSON.stringify({ enabledCssSnippets: [`callout-manager`] }) };
  const app = fakeVault(files);
  // First colour: the file is created, and the snippet is not enabled yet.
  assert.equal(await ensureColorRule(app, `#6bcb5f`), false);
  const path = `.obsidian/snippets/bigorneau-callouts.css`;
  assert.ok(files[path].startsWith(`/* Colours of single callouts`));
  assert.ok(files[path].includes(`[data-callout-metadata="mmw-6bcb5f"]`));
  // The same colour again writes nothing more; another colour adds a rule after the first one.
  const before = files[path];
  await ensureColorRule(app, `#6BCB5F`);
  assert.equal(files[path], before);
  await ensureColorRule(app, `#a882ff`);
  assert.ok(files[path].startsWith(before) && files[path].includes(`mmw-a882ff`));
  // A file written by an older version, with the colour of a type as three bare numbers (which Obsidian does not read as a colour), is kept
  // except for that value, rewritten as a whole colour.
  files[path] = `.callout[data-callout="grist"] {\n  --callout-color: 10, 140, 100;\n}\n`;
  await ensureColorRule(app, `#336699`);
  assert.ok(files[path].startsWith(`.callout[data-callout="grist"] {\n  --callout-color: rgb(10, 140, 100);\n}`) && files[path].includes(`mmw-336699`));
  assert.deepEqual(await loadCalloutColors(app), { grist: `#0a8c64` });
  // The repair also happens when the rule of the colour is already there.
  files[path] = `${calloutColorRule(`#336699`).replace(`rgb(51, 102, 153)`, `51, 102, 153`)}`;
  await ensureColorRule(app, `#336699`);
  assert.ok(files[path].includes(`--callout-color: rgb(51, 102, 153);`));
  // The snippet is reported as enabled once it is in the list of Obsidian.
  files[`.obsidian/appearance.json`] = JSON.stringify({ enabledCssSnippets: [`callout-manager`, `bigorneau-callouts`] });
  assert.equal(await ensureColorRule(app, `#336699`), true);
  // A colour that is not `#rrggbb` writes nothing.
  assert.equal(await ensureColorRule(app, `red`), null);
});

test(`fixCalloutColorValues rewrites bare triplets as colours and leaves the rest alone`, () => {
  const css = `a { --callout-color: 1,2 , 3; }\nb { --callout-color: rgb(4, 5, 6); }\nc { --callout-color: var(--color-red-rgb); }\nd { color: 7, 8, 9; }\ne{--callout-color:10, 11, 12}`;
  assert.equal(fixCalloutColorValues(css), `a { --callout-color: rgb(1, 2, 3); }\nb { --callout-color: rgb(4, 5, 6); }\nc { --callout-color: var(--color-red-rgb); }\nd { color: 7, 8, 9; }\ne{--callout-color:rgb(10, 11, 12)}`);
  assert.equal(fixCalloutColorValues(fixCalloutColorValues(css)), fixCalloutColorValues(css));
});
