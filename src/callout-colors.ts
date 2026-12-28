// Colours of the callouts of the vault: reads the CSS snippets that are enabled in the settings of Obsidian (Appearance) and keeps the
// `--callout-color` of each callout type (see `parseCalloutColors`), so that the export prints a custom callout, such as the ones of
// Callout Manager, in the colour that Obsidian shows. Only files of the vault are read; nothing is executed and nothing is written.
import type { App } from "obsidian";
import { parseCalloutColors } from "./export/callout-css";

// A snippet bigger than this is not read: a callout style does not need it.
const MAX_SNIPPET_BYTES = 2_000_000;

// Name of a snippet as a safe file name: no folder, no path going up.
function safeName(name: unknown): name is string {
  return typeof name === `string` && name !== `` && !/[\\/]/.test(name) && !name.includes(`..`);
}

// Colour of each callout type given by the enabled snippets of the vault (the last snippet wins); an empty object when there is none or
// when the files cannot be read.
export async function loadCalloutColors(app: App): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  try {
    const adapter = app.vault.adapter;
    const dir = app.vault.configDir;
    const appearance = `${dir}/appearance.json`;
    if (!(await adapter.exists(appearance))) return out;
    const parsed: unknown = JSON.parse(await adapter.read(appearance));
    const enabled = typeof parsed === `object` && parsed !== null ? (parsed as { enabledCssSnippets?: unknown }).enabledCssSnippets : undefined;
    if (!Array.isArray(enabled)) return out;
    for (const name of enabled) {
      if (!safeName(name)) continue;
      try {
        const path = `${dir}/snippets/${name}.css`;
        if (!(await adapter.exists(path))) continue;
        const css = await adapter.read(path);
        if (css.length <= MAX_SNIPPET_BYTES) Object.assign(out, parseCalloutColors(css));
      } catch {
        // A snippet that cannot be read is skipped.
      }
    }
  } catch {
    return {};
  }
  return out;
}
