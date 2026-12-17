// Messages du compte rendu d'export, d'apres les signalements de la composition. Ce module ne depend pas d'Obsidian.
import { isExcalidrawTarget, isSketchnoteTarget } from "./export/image";
import { t } from "./i18n";

export interface ReportOptions {
  // Faux quand le script Formules est desactive : les formules restent ecrites telles quelles, ce que le compte rendu dit une seule
  // fois au lieu de signaler chaque formule.
  formulasEnabled: boolean;
}

export function warningLines(warnings: string[], opts: ReportOptions = { formulasEnabled: true }): string[] {
  const out: string[] = [];
  let formulas = false;
  for (const w of warnings) {
    if (w.startsWith(`note:`)) out.push(t(`Note de bas de page sans définition : {0}`, w.slice(5)));
    else if (w.startsWith(`image:`)) {
      const target = w.slice(6);
      if (isExcalidrawTarget(target)) out.push(t(`Dessin Excalidraw sans image : {0}. Excalidraw n'a pas pu la fournir à Bigorneau. Dans les réglages d'Excalidraw, activez l'export automatique en SVG ou en PNG, puis ouvrez et refermez le dessin.`, target));
      else if (isSketchnoteTarget(target)) out.push(t(`Sketchnote sans image : {0}. Ouvrez la sketchnote avec le plugin Sketchnote puis enregistrez-la : le plugin écrit son image (page.sketchnote.svg) à côté de la page. Sinon, exportez-la en SVG dans le même dossier.`, target));
      else out.push(t(`Image introuvable ou illisible : {0}. La raison est notée dans le diagnostic.`, target));
    }
    else if (w.startsWith(`webimage:`)) out.push(t(`Image du web non téléchargée, remplacée par son adresse : {0}`, w.slice(9)));
    else if (w.startsWith(`renvoi:`)) out.push(t(`Renvoi sans cible dans la note : {0}`, w.slice(7)));
    else if (w.startsWith(`formule:`)) {
      if (opts.formulasEnabled) out.push(t(`Formule non dessinée, son texte est gardé tel quel : {0}`, w.slice(8)));
      else formulas = true;
    } else if (w.startsWith(`media:`)) out.push(t(`Média remplacé par un cadre avec son adresse : {0}`, w.slice(6)));
    else if (w.startsWith(`inlineimage:`)) out.push(t(`Image ou fichier intégré non imprimé : il n'est pas seul sur sa ligne (phrase, liste ou tableau) : {0}`, w.slice(12)));
    else if (w.startsWith(`embed:`)) out.push(t(`Note intégrée non reprise, remplacée par un repère : {0}`, w.slice(6)));
    else if (w.startsWith(`callout:`)) out.push(t(`Contenu d'un callout imprimé comme texte (image, média, tableau ou formule en bloc non pris en charge dans un callout) : {0}`, w.slice(8)));
    else if (w.startsWith(`block:`)) out.push(t(`Bloc {0} imprimé comme texte source : Bigorneau n'exécute pas les requêtes ni les diagrammes.`, w.slice(6)));
  }
  if (formulas) out.push(t(`Le script Formules est désactivé : les formules restent écrites telles quelles. Activez-le avec le bouton bigorneau du panneau.`));
  return out;
}

// Line of the report about the characters that the embedded font does not contain: each one is named by its sign and its code, and the
// line says what the PDF prints instead (a question mark). The preview may show them with another font of the system.
export function missingCharsLine(missing: number[]): string {
  const shown = missing.map((c) => `${String.fromCodePoint(c)} (U+${c.toString(16).toUpperCase().padStart(4, `0`)})`).join(`, `);
  return t(`Caractères absents de la police, imprimés « ? » dans le PDF : {0}. Un signe mathématique peut s'écrire dans une formule, entre dollars.`, shown);
}
