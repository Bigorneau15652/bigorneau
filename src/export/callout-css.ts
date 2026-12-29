// Colours of the callouts written in the CSS snippets of a vault (the ones that Callout Manager writes, or that a person writes by hand):
// a rule whose selector is a callout (`.callout[data-callout="type"]`) and that gives `--callout-color` as red, green and blue, as a
// `#rrggbb` colour or as `rgb(...)`. A value that cannot be resolved without the theme (`var(--color-red-rgb)`) is ignored, and so is any
// rule that is not about one callout type. The last rule written for a type wins, as in a style sheet. It also writes the rule that gives a
// colour to the callouts that carry the metadata of that colour. This module does not depend on Obsidian.
import { calloutMetaOf } from "./callout";

const COMMENT_RE = /\/\*[\s\S]*?\*\//g;
const RULE_RE = /([^{}]+)\{([^{}]*)\}/g;
const SELECTOR_RE = /^(?:body\s+)?(?:\.callout)?\[data-callout=(?:"([A-Za-z0-9_-]+)"|'([A-Za-z0-9_-]+)'|([A-Za-z0-9_-]+))\]$/;
const COLOR_RE = /(?:^|[;\s])--callout-color\s*:\s*([^;}]+)/i;

const hex = (n: number): string => n.toString(16).padStart(2, `0`);

// A colour value of the style sheet as `#rrggbb`, or null when it is not a plain colour.
export function parseCssColor(raw: string): string | null {
  const value = raw.replace(/!important/i, ``).trim().toLowerCase();
  const six = /^#([0-9a-f]{6})$/.exec(value);
  if (six) return `#${six[1]}`;
  const three = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(value);
  if (three) return `#${three[1]}${three[1]}${three[2]}${three[2]}${three[3]}${three[3]}`;
  const triple = /^(?:rgba?\(\s*)?(\d{1,3})\s*[, ]\s*(\d{1,3})\s*[, ]\s*(\d{1,3})\s*(?:[,/]\s*[\d.]+%?\s*)?\)?$/.exec(value);
  if (!triple) return null;
  const channels = [Number(triple[1]), Number(triple[2]), Number(triple[3])];
  return channels.every((c) => c >= 0 && c <= 255) ? `#${channels.map(hex).join(``)}` : null;
}

// Colour of each callout type that the style sheet gives (`{ warning: "#ff8800" }`), the types being in lower case.
export function parseCalloutColors(css: string): Record<string, string> {
  const out: Record<string, string> = {};
  const text = css.replace(COMMENT_RE, ``);
  for (const rule of text.matchAll(RULE_RE)) {
    const color = COLOR_RE.exec(rule[2]);
    const parsed = color ? parseCssColor(color[1]) : null;
    if (!parsed) continue;
    for (const selector of rule[1].split(`,`)) {
      const m = SELECTOR_RE.exec(selector.trim());
      if (m) out[(m[1] ?? m[2] ?? m[3]).toLowerCase()] = parsed;
    }
  }
  return out;
}

// The CSS rule that makes Obsidian paint in `color` (`#rrggbb`) the callouts whose head carries the metadata of that colour (`[!note|mmw-6bcb5f]`).
// The rule asks for `[data-callout]` too, so that it is more specific than the rule of any type and wins over the snippet of Callout Manager.
// An empty text when the colour is not valid, so that nothing but plain values can reach a style sheet.
export function calloutColorRule(color: string): string {
  const meta = calloutMetaOf(color);
  if (meta === ``) return ``;
  const rgb = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16)).join(`, `);
  return `.callout[data-callout][data-callout-metadata="${meta}"] {\n  --callout-color: rgb(${rgb});\n}\n`;
}

// Rewrites the values `--callout-color: r, g, b;` of a snippet as `--callout-color: rgb(r, g, b);`. Obsidian reads the variable as a whole colour (the
// way Callout Manager writes it); three bare numbers are not a colour for it and take every colour off the callout. Versions 0.50.1 to 0.51.0 of the
// plugin wrote them that way, so the snippet of the plugin is repaired when a colour is written into it again.
export function fixCalloutColorValues(css: string): string {
  return css.replace(/(--callout-color\s*:\s*)(\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3})(\s*[;}])/g, (_m, head: string, rgb: string, tail: string) => `${head}rgb(${rgb.replace(/\s+/g, ``).replace(/,/g, `, `)})${tail}`);
}

// Whether the text of a snippet already holds the rule of this colour.
export function hasCalloutColorRule(css: string, color: string): boolean {
  const meta = calloutMetaOf(color);
  return meta !== `` && css.includes(`data-callout-metadata="${meta}"`);
}

// First lines of the snippet that the plugin creates.
export const CALLOUT_SNIPPET_HEADER = `/* Colours of single callouts, written by the plugin Bigorneau when a colour is chosen in the callout editor ([!note|mmw-6bcb5f]). Rules are only added. If the file is deleted, those colours show in the export but no more in Obsidian. */\n`;
