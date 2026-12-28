// Colours of the callouts written in the CSS snippets of a vault (the ones that Callout Manager writes, or that a person writes by hand):
// a rule whose selector is a callout (`.callout[data-callout="type"]`) and that gives `--callout-color` as red, green and blue, as a
// `#rrggbb` colour or as `rgb(...)`. A value that cannot be resolved without the theme (`var(--color-red-rgb)`) is ignored, and so is any
// rule that is not about one callout type. The last rule written for a type wins, as in a style sheet. This module does not depend on Obsidian.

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

// Text of a CSS snippet that gives their colour to callout types, one rule for each type, as Obsidian and Callout Manager write them
// (`--callout-color` as red, green and blue). Types that are not made of letters, digits, hyphens and underscores, and colours that are not
// `#rrggbb`, are left out, so that nothing but plain values can be written into a style sheet.
export function formatCalloutSnippet(colors: Record<string, string>): string {
  const rules: string[] = [];
  for (const type of Object.keys(colors).sort()) {
    const color = /^#[0-9a-fA-F]{6}$/.test(colors[type]) ? colors[type].toLowerCase() : null;
    if (!color || !/^[a-z0-9_-]{1,40}$/.test(type)) continue;
    const rgb = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16)).join(`, `);
    rules.push(`.callout[data-callout="${type}"] {\n  --callout-color: ${rgb};\n}\n`);
  }
  const header = `/* Colours of the custom callouts, written by the plugin Bigorneau. Change them from the window of the callout editor: this file is written again each time. */\n`;
  return rules.length === 0 ? header : `${header}\n${rules.join(`\n`)}`;
}
