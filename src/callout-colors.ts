// Colours of the callouts of the vault. Two sources are read: the CSS snippets that are enabled in the settings of Obsidian (Appearance),
// where Callout Manager and hand-written styles give their colour to a callout type, and the snippet of the plugin itself (`bigorneau-callouts`),
// where the callout editor writes the colour that a person chooses for a type. The export prints a custom callout in the colour found there,
// the one of the plugin snippet winning because it is read last. Only files of the vault are read and written; nothing is executed.
import type { App } from "obsidian";
import { formatCalloutSnippet, parseCalloutColors } from "./export/callout-css";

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

// Gives a colour (`#rrggbb`) to a callout type, or takes it back with null, in the snippet of the plugin, and tells whether that snippet is
// enabled in Obsidian (the colour is seen in the notes only when it is). The other snippets of the vault are never touched. Returns null
// when the type or the colour is not valid, and nothing is written then.
export async function saveTypeColor(app: App, type: string, color: string | null): Promise<boolean | null> {
  const key = type.trim().toLowerCase();
  if (!/^[a-z0-9_-]{1,40}$/.test(key)) return null;
  if (color !== null && !/^#[0-9a-fA-F]{6}$/.test(color)) return null;
  const adapter = app.vault.adapter;
  const folder = `${app.vault.configDir}/snippets`;
  const path = `${folder}/${OWN_SNIPPET}.css`;
  const colors = await readSnippet(app, OWN_SNIPPET);
  if (color === null) delete colors[key];
  else colors[key] = color.toLowerCase();
  if (Object.keys(colors).length === 0) {
    if (await adapter.exists(path)) await adapter.remove(path);
  } else {
    if (!(await adapter.exists(folder))) await adapter.mkdir(folder);
    await adapter.write(path, formatCalloutSnippet(colors));
  }
  return (await enabledSnippets(app)).includes(OWN_SNIPPET);
}
