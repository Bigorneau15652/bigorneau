import { test } from "node:test";
import assert from "node:assert/strict";
import { calloutColors, calloutKindOf, calloutNaturalColor, calloutPaint, contrastRatio, defaultCalloutTitle, formatCalloutOverride, parseCalloutHead, parseCalloutOverride } from "../src/export/callout";
import { composeNote, composeToPdf } from "../src/export/compose";
import { buildExportDoc } from "../src/export/doc-tree";
import { renderHtml } from "../src/export/html/html-doc";
import { DEFAULT_PAGE_STYLE } from "../src/export/typeset";

const NOTE = `# Titre\n\nAvant.\n\n> [!tip] Astuce utile\n> Premier paragraphe du callout.\n>\n> - une puce\n> - une autre\n\nApres.\n`;

test(`callout : lecture de la premiere ligne, types, alias et titre par defaut`, () => {
  assert.equal(parseCalloutHead(`[!note]`)?.title, `Note`);
  assert.equal(parseCalloutHead(`[!tip] Mon titre`)?.title, `Mon titre`);
  assert.equal(parseCalloutHead(`[!warning]- Replie`)?.fold, `closed`);
  assert.equal(parseCalloutHead(`[!warning]+ Ouvert`)?.fold, `open`);
  assert.equal(parseCalloutHead(`Une citation normale`), null);
  assert.equal(calloutKindOf(`HINT`), `tip`);
  assert.equal(calloutKindOf(`caution`), `warning`);
  assert.equal(calloutKindOf(`mon-type`), `note`);
  assert.equal(defaultCalloutTitle(`mon-type`), `Mon type`);
  const c = calloutColors(`danger`);
  assert.ok(/^#[0-9a-f]{6}$/.test(c.bar) && /^#[0-9a-f]{6}$/.test(c.fill) && /^#[0-9a-f]{6}$/.test(c.ink));
});

test(`callout : l'arbre du document le distingue d'une citation`, () => {
  const doc = buildExportDoc(`> [!tip] Astuce\n> Texte\n>\n> - a\n> - b\n\n> Citation simple\n\n> [!note]\n> > [!danger] Dedans\n> > Alerte\n`, `N.md`);
  const types = doc.blocks.map((b) => b.type);
  assert.deepEqual(types, [`callout`, `quote`, `callout`]);
  const first = doc.blocks[0];
  assert.ok(first.type === `callout` && first.kind === `tip` && first.title === `Astuce`);
  assert.deepEqual(first.type === `callout` ? first.blocks.map((b) => b.type) : [], [`paragraph`, `list`]);
  const outer = doc.blocks[2];
  assert.ok(outer.type === `callout` && outer.blocks[0].type === `callout` && outer.blocks[0].kind === `danger`);
});

test(`callout : les images, tableaux et formules en bloc restent dans le callout, les medias sont imprimes comme texte`, () => {
  const kept = buildExportDoc(`> [!note] Titre\n> ![[photo.png|Une photo]]\n>\n> | a | b |\n> |---|---|\n> | 1 | 2 |\n`, `N.md`).blocks[0];
  assert.ok(kept.type === `callout`);
  if (kept.type !== `callout`) return;
  assert.equal(kept.degraded, undefined);
  assert.deepEqual(kept.blocks.map((x) => x.type), [`figure`, `table`]);
  const text = buildExportDoc(`> [!note] Titre\n> ![[clip.mp4|Une video]]\n>\n> $$\n> x^2\n> $$\n`, `N.md`).blocks[0];
  assert.ok(text.type === `callout`);
  if (text.type !== `callout`) return;
  assert.deepEqual(text.degraded, [`media`]);
  assert.deepEqual(text.blocks.map((x) => x.type), [`paragraph`, `math`]);
});

test(`callout : les lignes composees portent le cadre et sont decalees`, () => {
  const c = composeNote(NOTE, `N.md`);
  const rows = c.typeset.rows;
  const inside = rows.filter((r) => r.callouts !== undefined);
  assert.ok(inside.length >= 4, `titre, paragraphe et deux puces`);
  assert.ok(inside.every((r) => r.x >= 11 && r.callouts![0].width > 100));
  // The title is in bold colour and stays with what follows.
  assert.ok(inside[0].text.includes(`Astuce utile`));
  assert.ok(inside[0].color !== undefined && inside[0].breakAfter >= 10000);
  // The text before and after is not in the box.
  assert.ok(rows.filter((r) => r.text.startsWith(`Avant`) || r.text.startsWith(`Apres`)).every((r) => r.callouts === undefined));
});

test(`callout : un callout imbrique est decale deux fois et le PDF se produit`, async () => {
  const c = composeNote(`> [!note] Dehors\n> Texte dehors.\n>\n> > [!danger] Dedans\n> > Texte dedans.\n`, `N.md`);
  const nested = c.typeset.rows.filter((r) => (r.callouts?.length ?? 0) === 2);
  assert.ok(nested.length >= 2);
  assert.ok(nested[0].callouts![1].x > nested[0].callouts![0].x);
  const bytes = await composeToPdf(c, { creator: `Bigorneau`, created: new Date(`2026-10-01T15:00:00Z`) });
  const pdf = Buffer.from(bytes).toString(`latin1`);
  assert.ok(pdf.startsWith(`%PDF`));
});

test(`callout : un contenu non pris en charge est signale dans le compte rendu`, () => {
  const c = composeNote(`> [!note] T\n> ![[x.mp4|Legende]]\n`, `N.md`);
  assert.ok(c.typeset.warnings.includes(`callout:media`));
  // A picture is printed in the box: nothing to report.
  const pic = composeNote(`> [!note] T\n> ![[x.png|Legende]]\n`, `N.md`);
  assert.ok(!pic.typeset.warnings.some((w) => w.startsWith(`callout:`)));
});

const photo = { naturalWidth: 1200, naturalHeight: 600, pixelWidth: 2, pixelHeight: 2, kind: `rgb` as const, data: new Uint8Array(12), alpha: new Uint8Array(4) };

test(`callout : une image est dessinee dans le cadre, dans sa colonne, avec son numero de figure`, () => {
  const note = `Avant.\n\n![[photo.png|Premiere]]\n\n> [!tip] Avec image\n> Texte.\n>\n> ![[photo.png|Seconde]]\n`;
  const assets = { images: new Map([[`photo.png`, photo]]) };
  const c = composeNote(note, `N.md`, undefined, { ...DEFAULT_PAGE_STYLE, floats: `inline` }, assets);
  const rows = c.typeset.rows;
  const picture = rows.filter((r) => r.image !== undefined);
  assert.equal(picture.length, 2);
  const inside = picture.find((r) => r.callouts !== undefined)!;
  const outside = picture.find((r) => r.callouts === undefined)!;
  assert.ok(inside, `the picture of the callout carries the box`);
  // The picture fits the narrower column of the box and stays inside it.
  assert.ok(inside.image!.width < outside.image!.width);
  assert.ok(inside.x >= 11 && inside.x + inside.image!.width <= inside.callouts![0].width);
  // The caption goes on in the numbering of the document and the picture is not floated out of the box.
  assert.ok(rows.some((r) => r.callouts !== undefined && r.text.includes(`Figure 2`)));
  // With floating pictures, only the one outside the box floats: the one of the callout is written in place.
  const floating = composeNote(note, `N.md`, undefined, DEFAULT_PAGE_STYLE, assets).typeset.rows;
  assert.equal(floating.filter((r) => r.kind === `float`).length, 1);
  assert.ok(floating.some((r) => r.image !== undefined && r.callouts !== undefined));
});

test(`callout : un tableau est dessine dans le cadre et une image du callout est chargee pour l'export`, async () => {
  const c = composeNote(`> [!note] Chiffres\n>\n> | Mois | Total |\n> |---|---|\n> | Mai | 12 |\n> | Juin | 15 |\n`, `N.md`);
  const cells = c.typeset.rows.filter((r) => r.cells !== undefined && r.cells.length > 0);
  assert.ok(cells.length >= 3, `one row per line of the table`);
  assert.ok(cells.every((r) => r.callouts !== undefined && r.x >= 11 && r.x + r.width <= r.callouts![0].width));
  const { imageTargets } = await import(`../src/export/compose`);
  assert.deepEqual(imageTargets(`> [!note] T\n> ![[photo.png|Une photo|300]]\n`, `N.md`), [{ target: `photo.png`, width: 300 }]);
});

test(`callout : la page HTML met l'image et le tableau dans le corps du callout`, () => {
  const doc = buildExportDoc(`> [!note] Titre\n> ![[photo.png|Une photo]]\n>\n> | a | b |\n> |---|---|\n> | 1 | 2 |\n`, `Note.md`);
  const html = renderHtml(doc, { images: new Map(), formulas: new Map() }).html;
  const body = html.slice(html.indexOf(`<div class="callout-corps">`));
  assert.ok(body.includes(`<figure`) && body.includes(`<table`));
});

test(`callout : la page HTML dessine le cadre avec sa couleur et son titre`, () => {
  const html = renderHtml(buildExportDoc(NOTE, `Note.md`), { images: new Map(), formulas: new Map() }).html;
  assert.ok(html.includes(`class="callout callout-tip callout-look-color"`));
  assert.ok(html.includes(`<span>Astuce utile</span>`));
  assert.ok(html.includes(`<li>`) && html.includes(`une puce`));
  assert.ok(!html.includes(`[!tip]`));
});

test(`callout : chaque type a son pictogramme et le titre est decale a droite de lui`, async () => {
  const { CALLOUT_ICONS, iconPdfPath } = await import(`../src/export/callout-icons`);
  for (const kind of Object.keys(CALLOUT_ICONS) as (keyof typeof CALLOUT_ICONS)[]) {
    const ops = iconPdfPath(kind);
    assert.ok(/ m /.test(` ${ops}`) && !/NaN|undefined/.test(ops), kind);
  }
  const c = composeNote(`> [!note] Un titre\n> Du texte.\n`, `N.md`);
  const title = c.typeset.rows.find((r) => r.calloutIcon !== undefined);
  assert.ok(title && title.calloutIcon!.kind === `note` && title.x > title.calloutIcon!.x + title.calloutIcon!.size);
  const nested = composeNote(`> [!note] Dehors\n>\n> > [!danger] Dedans\n> > Texte.\n`, `N.md`);
  const icons = nested.typeset.rows.filter((r) => r.calloutIcon !== undefined);
  assert.equal(icons.length, 2);
  assert.ok(icons[1].calloutIcon!.x > icons[0].calloutIcon!.x);
});

test(`callout : la page HTML met le pictogramme devant le titre`, () => {
  const html = renderHtml(buildExportDoc(`> [!warning] Attention\n> Texte\n`, `Note.md`), { images: new Map(), formulas: new Map() }).html;
  assert.ok(/<div class="callout-titre"><svg class="callout-icone"[^>]*><path d="M 12 3.5/.test(html));
  assert.ok(html.includes(`<span>Attention</span>`));
});

test(`callout : lecture et ecriture de la ligne de commentaire qui choisit l'aspect`, () => {
  assert.deepEqual(parseCalloutOverride(`bw`), { mode: `bw` });
  assert.deepEqual(parseCalloutOverride(` Noir et Blanc `), { mode: `bw` });
  assert.deepEqual(parseCalloutOverride(`couleur`), { mode: `color` });
  assert.deepEqual(parseCalloutOverride(`#3366CC`), { mode: `color`, color: `#3366cc` });
  assert.deepEqual(parseCalloutOverride(`#36c`), { mode: `color`, color: `#3366cc` });
  assert.equal(parseCalloutOverride(`n'importe quoi`), null);
  assert.equal(parseCalloutOverride(`#12`), null);
  for (const o of [{ mode: `bw` as const }, { mode: `color` as const }, { mode: `color` as const, color: `#3366cc` }]) {
    const line = formatCalloutOverride(o);
    const spec = /%% callout: (.*) %%/.exec(line)![1];
    assert.deepEqual(parseCalloutOverride(spec), o);
  }
});

test(`callout : aspect choisi par l'export puis par le callout`, () => {
  assert.equal(calloutPaint(`tip`, `color`).look, `color`);
  assert.equal(calloutPaint(`tip`, `color`, { mode: `bw` }).look, `gray`);
  assert.equal(calloutPaint(`tip`, `frame`, { mode: `bw` }).look, `frame`);
  assert.equal(calloutPaint(`tip`, `frame`, { mode: `color` }).look, `color`);
  const custom = calloutPaint(`tip`, `bar`, { mode: `color`, color: `#336699` });
  assert.ok(custom.look === `color` && custom.bar === `#336699`);
  const frame = calloutPaint(`note`, `frame`);
  assert.ok(frame.frame === `#000000` && frame.fill === `` && frame.bar === ``);
  const gray = calloutPaint(`note`, `gray`);
  assert.ok(gray.bar === `#000000` && gray.fill !== `` && gray.frame === ``);
  const bar = calloutPaint(`note`, `bar`);
  assert.ok(bar.bar === `#000000` && bar.fill === `` && bar.frame === ``);
});

test(`callout : la ligne de commentaire n'est jamais imprimee et fixe l'aspect`, () => {
  const doc = buildExportDoc(`> [!tip] Titre\n> %% callout: bw %%\n> Texte.\n\n> [!note] Autre\n> Texte.\n\n> Citation\n> %% callout: bw %%\n> suite\n`, `N.md`);
  const first = doc.blocks[0];
  assert.ok(first.type === `callout` && first.override?.mode === `bw` && first.blocks.length === 1);
  const second = doc.blocks[1];
  assert.ok(second.type === `callout` && second.override === undefined);
  const quote = doc.blocks[2];
  assert.ok(quote.type === `quote` && !quote.text.includes(`callout`) && !/[\u0002\u0003]/.test(quote.text));
});

test(`callout : les lignes d'un callout en cadre portent les bords haut et bas aux extremites`, () => {
  const c = composeNote(`> [!note] Titre\n> Un.\n>\n> Deux.\n`, `N.md`, undefined, { ...DEFAULT_PAGE_STYLE, callouts: `frame` });
  const rows = c.typeset.rows.filter((r) => r.callouts !== undefined);
  assert.ok(rows.length >= 3);
  assert.equal(rows[0].callouts![0].top, true);
  assert.equal(rows[rows.length - 1].callouts![0].bottom, true);
  assert.ok(rows.slice(1).every((r) => r.callouts![0].top !== true));
  assert.ok(rows.every((r) => r.callouts![0].fill === `` && r.callouts![0].frame === `#000000`));
});

test(`callout : la page HTML suit l'aspect de l'export et celui du callout`, () => {
  const note = `> [!tip] Un\n> a\n\n> [!tip] Deux\n> %% callout: color %%\n> b\n`;
  const html = renderHtml(buildExportDoc(note, `Note.md`), { images: new Map(), formulas: new Map(), callouts: `frame` }).html;
  assert.ok(html.includes(`callout callout-tip callout-look-frame`));
  assert.ok(html.includes(`callout callout-tip callout-look-color`));
  assert.ok(!html.includes(`callout:`));
});

test(`editeur de callouts : un callout se retrouve sous le curseur`, async () => {
  const { findCalloutRange } = await import(`../src/callout-edit`);
  const lines = [`Avant`, ``, `> [!tip] Astuce`, `> ligne`, `>`, `> > citation`, ``, `> Une citation`, `> suite`, `Apres`];
  assert.deepEqual(findCalloutRange(lines, 3), { start: 2, end: 5 });
  assert.deepEqual(findCalloutRange(lines, 2), { start: 2, end: 5 });
  assert.equal(findCalloutRange(lines, 7), null);
  assert.equal(findCalloutRange(lines, 0), null);
  assert.equal(findCalloutRange(lines, 99), null);
});

test(`editeur de callouts : les champs se lisent et s'ecrivent comme Obsidian`, async () => {
  const { cleanType, emptyForm, formFromLines, linesFromForm } = await import(`../src/callout-edit`);
  const lines = linesFromForm({ ...emptyForm(), type: `tip`, title: `Mon titre`, fold: `closed`, text: `Un.\n\n- a\n- b\n> citation`, look: `color`, color: `#336699` });
  assert.deepEqual(lines, [`> [!tip|mmw-336699]- Mon titre`, `> %% callout: color %%`, `> Un.`, `>`, `> - a`, `> - b`, `> > citation`]);
  const back = formFromLines(lines)!;
  assert.deepEqual([back.type, back.title, back.fold, back.look, back.color], [`tip`, `Mon titre`, `closed`, `color`, `#336699`]);
  assert.equal(back.text, `Un.\n\n- a\n- b\n> citation`);
  // Without title, text or choice of look, the callout is its first line only.
  assert.deepEqual(linesFromForm(emptyForm()), [`> [!note]`]);
  assert.deepEqual(linesFromForm({ ...emptyForm(), type: `Mon Type!`, fold: `open`, look: `bw`, text: `x` }), [`> [!mon-type]+`, `> %% callout: bw %%`, `> x`]);
  assert.equal(cleanType(`  `), `note`);
  // A callout written by hand: any spacing, no comment line.
  const hand = formFromLines([`>[!warning]+`, `>texte`, `> `])!;
  assert.deepEqual([hand.type, hand.title, hand.fold, hand.look, hand.text], [`warning`, ``, `open`, `default`, `texte`]);
  assert.equal(formFromLines([`> pas un callout`]), null);
  // What the window writes is read again by the export.
  const doc = buildExportDoc(`${lines.join(`\n`)}\n`, `N.md`);
  const b = doc.blocks[0];
  assert.ok(b.type === `callout` && b.kind === `tip` && b.title === `Mon titre` && b.override?.paint === `#336699` && b.override?.mode === `color`);
});

test(`couleur d'un seul callout : ecrite dans l'en-tete, lue par l'export, ignoree en noir et blanc`, async () => {
  const { emptyForm, formFromLines, linesFromForm, paintOverrideOfForm } = await import(`../src/callout-edit`);
  // No colour chosen: the head is the one that Obsidian writes. An invalid colour writes nothing.
  assert.deepEqual(linesFromForm({ ...emptyForm(), type: `note`, text: `x` }), [`> [!note]`, `> x`]);
  assert.deepEqual(linesFromForm({ ...emptyForm(), type: `note`, color: `rouge` }), [`> [!note]`]);
  // The head with metadata is a callout for the export, with or without a title or a folding sign.
  const head = parseCalloutHead(`[!note|mmw-6bcb5f]+ Titre`)!;
  assert.deepEqual([head.type, head.kind, head.title, head.fold, head.color], [`note`, `note`, `Titre`, `open`, `#6bcb5f`]);
  assert.equal(parseCalloutHead(`[!note|autre]`)?.color, undefined);
  assert.equal(parseCalloutHead(`[!note|autre mmw-ABCDEF]`)?.color, `#abcdef`);
  // Read again by the window, with the colour of the head.
  const back = formFromLines([`> [!warning|mmw-6bcb5f] Attention`, `> texte`])!;
  assert.deepEqual([back.type, back.title, back.color, back.look, back.text], [`warning`, `Attention`, `#6bcb5f`, `default`, `texte`]);
  // The export paints this callout with that colour, whatever the colour of its type; the black and white looks ignore it.
  const green = calloutPaint(`warning`, `color`, { paint: `#6bcb5f` });
  assert.equal(green.bar, `#6bcb5f`);
  assert.equal(green.look, `color`);
  assert.equal(calloutPaint(`warning`, `gray`, { paint: `#6bcb5f` }).look, `gray`);
  assert.equal(calloutPaint(`warning`, `color`, { paint: `#6bcb5f` }, `#112233`).bar, `#6bcb5f`);
  assert.equal(calloutPaint(`warning`, `color`, { color: `#445566`, paint: `#6bcb5f` }).bar, `#445566`);
  assert.deepEqual(paintOverrideOfForm({ ...emptyForm(), color: `#6BCB5F`, look: `bw` }), { mode: `bw`, paint: `#6bcb5f` });
  const doc = buildExportDoc(`> [!note|mmw-6bcb5f] Vert\n> texte\n`, `N.md`);
  const b = doc.blocks[0];
  assert.ok(b.type === `callout` && b.title === `Vert` && b.override?.paint === `#6bcb5f` && b.override?.mode === undefined);
  const html = renderHtml(doc, { images: new Map(), formulas: new Map() }).html;
  assert.ok(html.includes(`107, 203, 95`));
});

test(`ancienne ligne de commentaire avec une couleur : la couleur passe dans l'en-tete a la prochaine ecriture`, async () => {
  const { formFromLines, linesFromForm } = await import(`../src/callout-edit`);
  const old = formFromLines([`> [!tip] Astuce`, `> %% callout: #336699 %%`, `> texte`])!;
  assert.deepEqual([old.look, old.color], [`color`, `#336699`]);
  assert.deepEqual(linesFromForm(old), [`> [!tip|mmw-336699] Astuce`, `> %% callout: color %%`, `> texte`]);
});

test(`le titre d'un callout reste lisible : noir quand sa couleur est trop claire`, () => {
  for (const kind of [`note`, `abstract`, `tip`, `success`, `question`, `failure`, `example`, `quote`] as const) {
    assert.notEqual(calloutPaint(kind, `color`).ink, `#000000`, kind);
  }
  assert.equal(calloutPaint(`note`, `color`, { paint: `#ffee00` }).ink, `#000000`);
  assert.equal(calloutPaint(`note`, `color`, { paint: `#ffffff` }).ink, `#000000`);
  assert.ok(contrastRatio(calloutPaint(`note`, `color`, { paint: `#6bcb5f` }).ink, calloutPaint(`note`, `color`, { paint: `#6bcb5f` }).fill) >= 4.5);
  assert.equal(calloutNaturalColor(`warning`), `#e9973f`);
  assert.equal(calloutNaturalColor(`grist`, `#0A8C64`), `#0a8c64`);
  assert.equal(calloutNaturalColor(`grist`), `#448aff`);
});
