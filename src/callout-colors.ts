// Colours of the callouts of the vault. Two sources are read: the CSS snippets that are enabled in the settings of Obsidian (Appearance),
// where Callout Manager and hand-written styles give their colour to a callout type, and the snippet of the plugin itself (`bigorneau-callouts`),
// where rules written by versions 0.50.1 to 0.50.3 of the plugin may give a colour to a type (the one of the plugin snippet wins because it is
// read last). The callout editor also writes into that snippet the rule of the colour chosen for one callout, so that Obsidian shows it too.
// Only files of the vault are read and written; nothing is executed.
import type { App } from "obsidian";
import { CALLOUT_SNIPPET_HEADER, calloutColorRule, fixCalloutColorValues, hasCalloutColorRule, parseCalloutColors } from "./export/callout-css";

// Name (without `.css`) of the snippet written by the plugin, in the folder of the snippets of the vault.
export const OWN_SNIPPET = `bigorneau-callouts`;

// A snippet bigger than this is not read: a callout style does not need it.
const MAX_SNIPPET_BYTES = 2_000_000;

// Name of a snippet as a safe file name: no folder, no path going up.
function safeName(name: unknown): name is string {
  return typeof name === `string` && name !== `` && !/[\\/]/.test(name) && !name.includes(`..`);
}

// Names of the snippets that are enabled in the settings of Obsidian, or an empty list when they cannot be read.
async function enabledSnippets(app: App): Promise<string[]> {
  try {
    const adapter = app.vault.adapter;
    const appearance = `${app.vault.configDir}/appearance.json`;
    if (!(await adapter.exists(appearance))) return [];
    const parsed: unknown = JSON.parse(await adapter.read(appearance));
    const enabled = typeof parsed === `object` && parsed !== null ? (parsed as { enabledCssSnippets?: unknown }).enabledCssSnippets : undefined;
    return Array.isArray(enabled) ? enabled.filter(safeName) : [];
  } catch {
    return [];
  }
}

// Colours of the callout types written in a snippet of the vault, or none when the file does not exist or cannot be read.
async function readSnippet(app: App, name: string): Promise<Record<string, string>> {
  try {
    const adapter = app.vault.adapter;
    const path = `${app.vault.configDir}/snippets/${name}.css`;
    if (!(await adapter.exists(path))) return {};
    const css = await adapter.read(path);
    return css.length <= MAX_SNIPPET_BYTES ? parseCalloutColors(css) : {};
  } catch {
    return {};
  }
}

// Colour of each callout type given by the enabled snippets of the vault (the last one wins), then by the snippet of the plugin; an empty
// object when there is none or when the files cannot be read.
export async function loadCalloutColors(app: App): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  const names = (await enabledSnippets(app)).filter((n) => n !== OWN_SNIPPET);
  for (const name of [...names, OWN_SNIPPET]) Object.assign(out, await readSnippet(app, name));
  return out;
}

// Makes sure that the snippet of the plugin holds the rule that paints in `color` (`#rrggbb`) the callouts that carry the metadata of that colour
// (`[!note|mmw-6bcb5f]`), and tells whether that snippet is enabled in Obsidian (the colour is seen in the notes only when it is). The rule is
// added at the end of the file, which is created if needed; what the file already holds, rules of a type included, is kept (only the colour
// values written as three bare numbers by older versions are rewritten as `rgb(r, g, b)`, which is what Obsidian reads), and the
// other snippets of the vault are never touched. Returns null when the colour is not valid, and nothing is written then.
export async function ensureColorRule(app: App, color: string): Promise<boolean | null> {
  const rule = calloutColorRule(color);
  if (rule === ``) return null;
  const adapter = app.vault.adapter;
  const folder = `${app.vault.configDir}/snippets`;
  const path = `${folder}/${OWN_SNIPPET}.css`;
  const exists = await adapter.exists(path);
  const read = exists ? await adapter.read(path) : ``;
  // The colours written by older versions as three bare numbers are repaired; nothing else in the file is changed.
  const css = fixCalloutColorValues(read);
  if (!hasCalloutColorRule(css, color)) {
    if (!(await adapter.exists(folder))) await adapter.mkdir(folder);
    const head = css === `` ? CALLOUT_SNIPPET_HEADER : css.endsWith(`\n`) ? css : `${css}\n`;
    await adapter.write(path, `${head}\n${rule}`);
  } else if (css !== read) {
    await adapter.write(path, css);
  }
  return (await enabledSnippets(app)).includes(OWN_SNIPPET);
}
