import { test } from "node:test";
import assert from "node:assert/strict";
import { addedDrawing, captionRange, cleanFigureName, drawingEmbeds, figureLines, figureMarkup, isolateFigure, nameDrawing, parseFigureLine, pluginCommandId, tableCaptionLines } from "../src/figure-insert";
import { composeNote } from "../src/export/compose";
import { DEFAULT_PAGE_STYLE } from "../src/export/typeset";
import { imageCandidates, isExcalidrawTarget, isImageTarget, isSketchnoteTarget } from "../src/export/image";
import { buildExportDoc } from "../src/export/doc-tree";
import { warningLines } from "../src/export-report";
import { warningLines } from "../src/export-report";

test(`le nom d'une figure s'ecrit apres la barre verticale, nettoye de ce qui casserait le lien`, () => {
  assert.equal(figureMarkup(`plan.png`, `Plan du site`), `![[plan.png|Plan du site]]`);
  assert.equal(figureMarkup(`plan.png`, `  `), `![[plan.png]]`);
  assert.equal(cleanFigureName(`A|B [x]\nsuite`), `A-B -x- suite`);
});

test(`un dessin Excalidraw ajoute dans la note est retrouve, et recoit son nom en gardant sa taille`, () => {
  const before = `# T\n\n![[Ancien.excalidraw]]\n\nTexte`;
  const after = `# T\n\n![[Ancien.excalidraw]]\n\n![[Dessin 2026-10-05.excalidraw|300]]\n\nTexte`;
  assert.equal(drawingEmbeds(after).length, 2);
  const added = addedDrawing(before, after);
  assert.equal(added?.target, `Dessin 2026-10-05.excalidraw`);
  assert.equal(addedDrawing(before, before), null);
  const edit = nameDrawing(added!, `Schéma de principe`);
  const result = after.slice(0, edit.from) + edit.insert + after.slice(edit.to);
  assert.ok(result.includes(`![[Dessin 2026-10-05.excalidraw|Schéma de principe|300]]`));
  assert.equal(nameDrawing(added!, ``).insert, `![[Dessin 2026-10-05.excalidraw|300]]`);
});

test(`un dessin Excalidraw se lit par son export image`, () => {
  assert.ok(isExcalidrawTarget(`Dessin.excalidraw`) && isExcalidrawTarget(`Dessin.excalidraw.md`) && !isExcalidrawTarget(`plan.png`));
  assert.ok(isImageTarget(`Dessin.excalidraw`));
  assert.deepEqual(imageCandidates(`Dessin.excalidraw`), [`Dessin.excalidraw.svg`, `Dessin.excalidraw.png`]);
  assert.deepEqual(imageCandidates(`Dessin.excalidraw.md`), [`Dessin.excalidraw.svg`, `Dessin.excalidraw.png`]);
  assert.deepEqual(imageCandidates(`plan.png`), [`plan.png`]);
});

const inline = { ...DEFAULT_PAGE_STYLE, floats: `inline` as const };

test(`une figure sans nom n'a ni legende ni numero, une figure nommee est numerotee`, () => {
  const c = composeNote(`# T\n\n![[a.excalidraw]]\n\n![[b.excalidraw|Schéma B]]\n\n![[c.png|Plan C]]`, `N.md`, undefined, inline);
  const captions = c.typeset.rows.filter((r) => r.kind === `caption`).map((r) => r.text.replace(/[\u00a0\u202f]/g, ` `));
  assert.deepEqual(captions, [`Figure 1 : Schéma B`, `Figure 2 : Plan C`]);
});

test(`la legende peut se placer au-dessus de la figure`, () => {
  const kinds = (position: `below` | `above`): string[] => composeNote(`# T\n\n![[b.excalidraw|Schéma B]]`, `N.md`, undefined, { ...inline, figureCaption: position }).typeset.rows.map((r) => r.kind);
  const below = kinds(`below`);
  const above = kinds(`above`);
  assert.ok(below.indexOf(`caption`) > below.indexOf(`figure`));
  assert.ok(above.indexOf(`caption`) < above.indexOf(`figure`));
});

test(`le compte rendu explique comment obtenir l'export image d'un dessin Excalidraw`, () => {
  const lines = warningLines([`image:Schema.excalidraw`, `image:plan.png`]);
  assert.ok(lines[0].includes(`Excalidraw`) && lines[0].includes(`Schema.excalidraw`));
  assert.ok(lines[1].includes(`plan.png`) && !lines[1].includes(`Excalidraw`));
});

test(`un dessin insere au milieu d'une ligne est mis seul sur sa ligne`, () => {
  const text = `Voir le schéma ![[Dessin.excalidraw]] ci-dessous.\nSuite`;
  const e = drawingEmbeds(text)[0];
  const edit = isolateFigure(text, nameDrawing(e, `Schéma`));
  const result = text.slice(0, edit.from) + edit.insert + text.slice(edit.to);
  assert.equal(result, `Voir le schéma\n\n![[Dessin.excalidraw|Schéma]]\n\nci-dessous.\nSuite`);
  const alone = `Avant\n\n![[Dessin.excalidraw]]\n\nAprès`;
  const e2 = drawingEmbeds(alone)[0];
  const edit2 = isolateFigure(alone, nameDrawing(e2, `Nom`));
  assert.equal(alone.slice(0, edit2.from) + edit2.insert + alone.slice(edit2.to), `Avant\n\n![[Dessin.excalidraw|Nom]]\n\nAprès`);
});

test(`les figures nommees d'une note sont numerotees comme a l'export, les autres ne comptent pas`, () => {
  const text = [`# T`, ``, `![[a.excalidraw]]`, ``, `![[b.excalidraw|Toto]]`, ``, "```", `![[c.png|Dans un code]]`, "```", ``, `![](d.png)`, ``, `![[e.png|Plan|300]]`, ``, `![[video.mp4|Une vidéo]]`, ``, `![[f.png|400]]`].join(`\n`);
  const figs = figureLines(text);
  assert.deepEqual(figs.map((f) => [f.line, f.number, f.caption]), [[4, 1, `Toto`], [12, 2, `Plan`]]);
  assert.equal(figs[0].text, `Figure 1\u00a0: Toto`);
  assert.equal(figs[0].label, `Figure 1`);
  const en = figureLines(`---\nlang: en\n---\n\n![[b.png|Site plan]]`);
  assert.equal(en[0].text, `Figure 1: Site plan`);
  assert.deepEqual(parseFigureLine(`![[x.png|300]]`), { target: `x.png`, caption: `` });
  assert.equal(parseFigureLine(`Texte ![[x.png|Nom]]`), null);
});

test(`les tableaux nommes sont numerotes comme a l'export : legende au-dessus, avec ou sans ligne de style`, () => {
  const text = [`# T`, ``, `Tableau : Premier`, `%% mmw-table {"header":true} %%`, `| A | B |`, `|---|---|`, `| 1 | 2 |`, ``, `Tableau :`, `| X |`, `|---|`, `| 1 |`, ``, `| Y | Z |`, `| :-- | --: |`, `| 3 | 4 |`, ``, `Table: Deuxième`, ``, `| C | D |`, `|---|---|`, `| 5 | 6 |`, ``, "```", `Tableau : Dans un code`, `| E |`, `|---|`, "```"].join(`\n`);
  const caps = tableCaptionLines(text);
  assert.deepEqual(caps.map((c) => [c.line, c.number, c.wordEnd]), [[2, 1, 7], [17, 2, 5]]);
  // Une ligne « Tableau : » collee au bout d'un paragraphe n'est pas une legende.
  assert.deepEqual(tableCaptionLines(`Du texte\nTableau : Pas une legende\n| A |\n|---|`), []);
});

test(`place du nom d'une figure dans sa ligne`, () => {
  const at = (line: string): string | null => {
    const r = captionRange(line);
    return r ? line.slice(r.from, r.to) : null;
  };
  assert.equal(at(`![[image.png|Mon image]]`), `Mon image`);
  assert.equal(at(`![[image.png|Mon image|300]]`), `Mon image`);
  assert.equal(at(`![[dessin.excalidraw|Dessin d'Olivier]]`), `Dessin d'Olivier`);
  assert.equal(at(`![Nom](chemin/image.png)`), `Nom`);
  assert.equal(at(`![[image.png|300]]`), null);
  assert.equal(at(`![[image.png]]`), null);
  assert.equal(at(`du texte`), null);
});

test(`une image collee sans nom est reperee apres le collage`, async () => {
  const { addedPicture, pastedImageName, nameDrawing } = await import(`../src/figure-insert`);
  const before = `Texte\n\n![[ancienne.png|Nom]]\n`;
  const after = `Texte\n\n![[ancienne.png|Nom]]\n![[Pasted image 20261010111529.png]]\n`;
  const added = addedPicture(before, after);
  assert.ok(added);
  assert.equal(added.target, `Pasted image 20261010111529.png`);
  assert.equal(addedPicture(after, after), null);
  assert.equal(addedPicture(before, before + `![[doc.pdf]]\n`), null);
  assert.deepEqual(nameDrawing(added, `Ma capture`).insert, `![[Pasted image 20261010111529.png|Ma capture]]`);
  assert.equal(pastedImageName(new Date(2026, 9, 10, 11, 15, 29)), `Pasted image 20261010111529`);
});

test(`une sketchnote est une figure imprimee par son image ecrite a cote de la page`, () => {
  assert.ok(isSketchnoteTarget(`Page.sketchnote`) && !isSketchnoteTarget(`Page.sketchnote.svg`) && !isSketchnoteTarget(`plan.png`));
  assert.ok(isImageTarget(`Page.sketchnote`));
  assert.deepEqual(imageCandidates(`Page.sketchnote`), [`Page.sketchnote.svg`, `Page.sketchnote.png`]);
  assert.deepEqual(imageCandidates(`Page.sketchnote.svg`), [`Page.sketchnote.svg`]);
  const doc = buildExportDoc(`![[Page.sketchnote|Mon dessin]]\n\n![[plan.png|Un plan]]\n`, `N.md`);
  assert.deepEqual(doc.blocks.map((b) => b.type), [`figure`, `figure`]);
  assert.equal(doc.blocks[0].type === `figure` ? doc.blocks[0].caption : ``, `Mon dessin`);
});

test(`une sketchnote sans image est signalee avec ce qu'il faut faire`, () => {
  const lines = warningLines([`image:Page.sketchnote`, `image:plan.png`]);
  assert.ok(lines[0].includes(`Sketchnote sans image`) && lines[0].includes(`Page.sketchnote`));
  assert.ok(lines[1].includes(`Image introuvable`));
});

test(`la commande d'un autre plugin n'est appelee que si elle existe`, () => {
  const ids = [`sketchnote:create-sketchnote`, `sketchnote:create-and-embed`, `obsidian-excalidraw-plugin:autocreate-and-embed`];
  assert.equal(pluginCommandId(ids, `sketchnote`, `create-and-embed`), `sketchnote:create-and-embed`);
  assert.equal(pluginCommandId(ids.slice(0, 1), `sketchnote`, `create-and-embed`), null);
  assert.equal(pluginCommandId([], `sketchnote`, `create-and-embed`), null);
  assert.equal(pluginCommandId(ids, `autre`, `create-and-embed`), null);
});
