# Working notes for Claude Code sessions

Bigorneau is an Obsidian plugin (TypeScript, one bundled `main.js`, desktop only). This file holds the rules to follow when working on the repository. The maintainer is not a programmer.

## Dialogue

- Talk to the maintainer in French, in plain words, without flattery. Explain every step that the maintainer has to do (merging a pull request, publishing a release, updating the plugin), with the exact names of the buttons.
- Before programming, ask the questions that remove ambiguity, in small groups, with a recommendation. Work by small versions that the maintainer can test one by one.
- Texts meant to be pasted into Word contain no emoji, no horizontal rules and no needless bullets. In French, never put a comma before "et" and avoid long dashes in the middle of a sentence.

## Code rules

- All strings are written as template literals (backticks), never with single or double quotes, so that French apostrophes cause no syntax error.
- Code identifiers are in English. Comments are written in English: one short block above every function, method, class and file, in the present tense. Messages shown to the user are not comments: they go through `t()` in `src/i18n.ts` with their English text in `src/i18n-en.ts` (French text is the key; a French text must not be translated twice).
- Never turn text into code (`new Function`, `eval`): a test forbids it. No network access in the plugin (no `fetch`, `XMLHttpRequest`, `requestUrl`, `WebSocket`): a test forbids it. The plugin loads no code other than its own `main.js`.
- Colours and values read from notes, settings or profiles are validated before use (see `src/style.ts`, `src/settings.ts`, `src/text-style.ts`).
- Do not rename CSS classes `mmw-`, view types, command identifiers or setting keys: shortcuts and saved layouts depend on them.
- Do not touch the parser `src/model.ts`, the checks after writing in `src/edit.ts` or the sequential edit queue without a very good reason: they were tested with tens of thousands of random operations.
- When the interface shows an element that hides its source text (for example a picture whose link text is hidden by Obsidian), a click on it must let the maintainer edit that text.
- Never give a maximum height to a preview, a frame or a line that can cut a border or a rule.
- Before building a feature that depends on a host or an external service, write a small test file and ask the maintainer to try it on that host first.
- No new dependency, font or data file without the agreement of the maintainer. Each one is recorded with its licence in `docs/DEPENDANCES.md` and `NOTICE`.

## Architecture of the export

The PDF export is a layout engine written for the plugin, in independent stages that can be tested without Obsidian (`node --test`): document tree (`src/export/doc-tree.ts`), style (`src/text-style.ts`, `src/page-config.ts`), measuring and typesetting (`src/export/typeset.ts`, `font.ts`, `paragraph.ts`), line breaking with the Knuth and Plass algorithm (`line-break.ts`), page assembly (`paginate.ts`), then two outputs that consume the same pages: the preview (`src/export-view.ts`) and the PDF writer (`src/export/pdf.ts`). The preview and the PDF must stay identical. The algorithms are reimplemented from their published descriptions, without reuse of code under another licence (never copy GPL code).

## Tests and checks

- `npm test` builds and runs all test files listed in `package.json`; add every new test file to that list. `npm run build` type-checks (unused variables and parameters are errors) and writes `main.js`. No test is disabled or weakened to get a green result.
- A test checks that `manifest.json`, `package.json`, `package-lock.json` (two places) and `versions.json` carry the same version.

## Versions, commits and releases

- One small version at a time. Commit message: `Version 0.21.0 : short description in French`.
- Every version has a section `## X.Y.Z` in `CHANGELOG.md`, in English then in French (a test checks it). The release workflow copies it onto the GitHub release page.
- To change the version, edit `manifest.json`, `package.json`, `package-lock.json` (the `version` at the top and the one under `packages[""]`) and add a line to `versions.json` with the minimum Obsidian version.
- A release is a GitHub release whose tag is the version number without `v`, with `main.js`, `manifest.json` and `styles.css` attached. The maintainer publishes it from GitHub after merging the pull request.
- The community directory of Obsidian (community.obsidian.md) reads the `version` of `manifest.json` on `main` and needs a normal GitHub release with the same tag: a pre-release is not counted, and a version on `main` without its release is an error that takes the plugin out of the catalogue (it happened from 31 October to 10 November 2026). So never advise a pre-release, and tell the maintainer to publish the release right after merging, before anything else is merged. A change that does not touch the version (documentation only) needs no release.
- Work on the branch given by the session, push, and open a draft pull request.
- The Sketchnote plugin (repositories Bigorneau15652/sketchnote and Bigorneau15652/sketchnote-obsidian) is developed only in the separate session named Plugin Obsidian Sketchnote. A session working on Bigorneau never changes, versions, copies or releases anything in those repositories, even when a feature needs a change on the Sketchnote side: it tells the maintainer what is needed, and the Sketchnote session does it. The only link between the two plugins in Bigorneau is the picture printed beside the page and the command `sketchnote:create-and-embed`.
- One release in progress at a time across all the plugins of the maintainer: wait for the confirmation and the check of the previous release (tag, three files, workflow) before preparing the next version, and never prepare a version while another session has an open release.

## Decisions of the maintainer

- HTML export: one self-contained HTML file (version 0.29.0), then a mode with a folder and separate media (version 0.31.0: index.html, `medias` with the original pictures, `polices`, `lib`; a panorama turns only from a website, from a file of the computer it stays a flat picture with a note). The page is a reader: menus of the headings and of the thumbnails on the left (each opens on its own, or both), light and dark mode, full screen (Escape brings the buttons back) and wide mode on the right. A Nextcloud public link shows an HTML file as text, so the file is meant for a web host (for example GitHub Pages), a download or a local opening.
- In the HTML export a video is a player embedded from an online link (YouTube, Vimeo), never a video file loaded into the document. The thumbnails are those of the figures and pictures, not of pages. A picture twice as wide as high is read as a 360 degree panorama with Pannellum (MIT licence, agreed by the maintainer).

- Charts (version 0.35.0): a chart is a fenced block named `bigorneau-chart` in the note (type, title, style lines, then the numbers as a table with `;`), drawn by a generator written for the plugin (`src/chart/`, SVG, no library; Mermaid and TeX were refused). The Charts module (off by default) adds the editor, the button and the drawing in the note; the export draws the charts whether the module is on or not. Numbers are copied into the chart (typed, or pasted from a spreadsheet); version 0.36.0 adds the import of CSV, xlsx and ods files (`src/chart/spreadsheet.ts`, hand-written readers on the zip reader of the fonts, no library; xls is refused), with the source recorded in the block and an Update button; 0.37.0 adds the areas, donut, scatter and radar types; 0.38.0 adds resizing of the picture by its corners (width and height written in the block, the text keeps its size), unit and decimals, and threshold or mean lines.

- Callouts (version 0.39.0): a quote that starts with `[!type]` becomes a `callout` block of the document tree (`src/export/callout.ts` gives the kinds, aliases and colours of the default theme of Obsidian; an unknown type is a note; folded callouts are printed open; media inside a callout are printed as text with a warning; since version 0.43.0 pictures and tables are drawn inside the box, numbered and listed like the others, never floating out of it, and since version 0.43.1 display formulas too). The rows of a callout carry `callouts` (box, bar and ground), drawn by `pdf.ts`, `export-view.ts` (preview and print) and `html-doc.ts`. Small pictograms drawn by the plugin for each type (`callout-icons.ts`, version 0.39.2). Version 0.40.0: the export setting `exportCallouts` (`color`, `gray` = black bar and light grey ground, `frame` = black frame with an empty inside, `bar` = black bar alone) and, per callout, a line of comment `> %% callout: bw|color|#rrggbb %%` under its first line (read by `markCalloutOverrides`, never printed). Versions 0.40.1 and 0.40.2: the callout editor (`src/callout-command.ts`, `callout-modal.ts`, `callout-edit.ts`), a function of the plugin that is always there (button of the panel, hideable and movable like the others, and command of the palette; it was a module in 0.40.1 and showed twice in the window of the modules, so it is not a module any more) with a window to create or edit a callout (the 13 types with pictogram and colour or a free type name, title, text, foldable or not, look by default, in colour, black and white or a free colour); the callout is written exactly as Obsidian and Callout Manager write it, and the window edits the callout under the cursor. Not planned: reading the colours of Callout Manager.

- Sketchnote (version 0.41.0): a sketchnote of the plugin Sketchnote (repository Bigorneau15652/sketchnote, files `.sketchnote`) is a figure `![[page.sketchnote|Name]]` printed by its picture `page.sketchnote.svg` or `.png` beside the page (`isSketchnoteTarget`, `imageCandidates` in `src/export/image.ts`); the picture is written by Sketchnote from its version 1.2.0 at each save (published) or exported by the maintainer. Bigorneau never reads the `.sketchnote` file itself. Version 0.42.0: the button Sketchnote of the panel (function `sketchnote`, hideable and movable like the others, offered only when the Sketchnote plugin is enabled) runs the command `sketchnote:create-and-embed` of Sketchnote 1.2.0 or later (`drawSketchnote`, `pluginCommandId`): the command asks a name, creates the page in a folder of the pages, writes the link in the note and opens the page on the right of the note. The id of that command is a convention between the two plugins. Planned in Sketchnote 1.3.0 (not Bigorneau): show the picture in the note in place of the link, with a click that opens the page.

- The plugin is for the desktop version of Obsidian only (`isDesktopOnly: true`). The public author name in `manifest.json` is `Bigorneau`; the copyright holder in `LICENSE` is the real author.
- Modules (Formulas, Page layout) are built into the plugin. Loading scripts from files is not supported.
- The metadata of the PDF holds only the title, the author typed by the user, the dates and the name of the plugin: nothing about the machine or the user's account.
