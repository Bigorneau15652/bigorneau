// Export de haute qualite, cote Obsidian : choix de mise en page tires des reglages, chargement des images des figures et
// libelles du compte rendu. Le calcul de la mise en page est dans src/export (sans Obsidian).
import { App, TFile } from "obsidian";
import { formulaTargets, imageTargets } from "./export/compose";
import { displaySize, figureBounds, ImageAsset, imageCandidates, isImageTarget, isWebTarget, jpegInfo, stripJpegMetadata, targetPixels } from "./export/image";
import { noteError } from "./diagnostics";
import { chartSvgs } from "./chart/figures";
import { isChartTarget } from "./chart/spec";
import { currentLang } from "./i18n";
import { excalidrawSvg } from "./excalidraw-export";
import { isExcalidrawTarget } from "./export/image";
import { MathAsset, mathKey } from "./export/math";
import type { HtmlImage } from "./export/html/html-doc";
import { dataUri, ExportFile, exportFileName, isAnimatedImage, isPanorama } from "./export/html/html-assets";
import { DEFAULT_PAGE_STYLE, PageStyle } from "./export/typeset";
import { columnSetupOf, defaultLayout } from "./page-layout";
import { configImages, findPageConfig, IMAGE_MAX_HEIGHT_PX, IMAGE_MAX_WIDTH_PX } from "./page-config";
import type { MathRenderer } from "./script-formulas";
import type { MmSettings } from "./settings";

export function pageStyleOf(settings: Pick<MmSettings, `exportFloats` | `exportFigureCaption` | `exportPageRefs` | `exportMedia` | `exportCallouts` | `exportHeader` | `exportFooter` | `exportFlushBottom` | `exportChapterBreak` | `exportFootnoteNumbering` | `exportProtrusion` | `exportBullets` | `paragraphs` | `exportToc` | `exportTocDepth` | `exportChapterToc` | `exportChapterTocDepth` | `typography`>): PageStyle {
  return {
    ...DEFAULT_PAGE_STYLE,
    header: settings.exportHeader,
    footer: settings.exportFooter,
    flushBottom: settings.exportFlushBottom,
    chapterBreak: settings.exportChapterBreak,
    footnoteNumbering: settings.exportFootnoteNumbering,
    floats: settings.exportFloats,
    figureCaption: settings.exportFigureCaption,
    pageRefs: settings.exportPageRefs,
    media: settings.exportMedia,
    callouts: settings.exportCallouts,
    protrusion: settings.exportProtrusion,
    bullets: settings.exportBullets,
    paragraphs: settings.paragraphs,
    toc: settings.exportToc,
    tocDepth: settings.exportTocDepth,
    chapterToc: settings.exportChapterToc,
    chapterTocDepth: settings.exportChapterTocDepth,
    typography: settings.typography,
  };
}

export interface LoadedAssets {
  images: Map<string, ImageAsset>;
  formulas: Map<string, MathAsset>;
  // Adresses a liberer quand l'apercu se ferme.
  urls: string[];
}

const MIME: Record<string, string> = { png: `image/png`, jpg: `image/jpeg`, jpeg: `image/jpeg`, webp: `image/webp`, gif: `image/gif`, svg: `image/svg+xml`, bmp: `image/bmp`, avif: `image/avif` };

function fileFor(app: App, target: string, sourcePath: string): TFile | null {
  const clean = target.split(`#`)[0];
  let decoded = clean;
  try {
    decoded = decodeURIComponent(clean);
  } catch {
    // Adresse deja en clair.
  }
  const found = app.metadataCache.getFirstLinkpathDest(decoded, sourcePath) ?? app.metadataCache.getFirstLinkpathDest(clean, sourcePath);
  if (found) return found;
  // The index of the links does not know the file (for instance a picture that has just been added): the files of the vault are
  // searched by their path, then by their name, without regard to the case.
  const wanted = decoded.replace(/^\/+/, ``).toLowerCase();
  const files = app.vault.getFiles();
  return files.find((f) => f.path.toLowerCase() === wanted) ?? files.find((f) => f.name.toLowerCase() === wanted.split(`/`).pop()) ?? null;
}

// Charge les images des figures de la note : lues dans le coffre, decodees par le navigateur, reduites a 300 points par pouce au
// plus de la taille affichee. Les JPEG en couleurs sont gardes tels quels. Les images absentes ou illisibles n'ont pas d'entree :
// la composition les remplace par un repere et les signale.
export async function loadAssets(app: App, text: string, fileName: string, sourcePath: string, math?: MathRenderer): Promise<LoadedAssets> {
  const formulas = math ? await loadFormulas(text, fileName, math) : new Map<string, MathAsset>();
  const images = new Map<string, ImageAsset>();
  const urls: string[] = [];
  // Zone des figures : la largeur d'une colonne de la mise en page de la note.
  const bounds = figureBounds(columnSetupOf(findPageConfig(text)?.config.layout ?? defaultLayout()));
  const widths = new Map<string, number | undefined>();
  for (const { target, width } of imageTargets(text, fileName)) if (!widths.has(target) || widths.get(target) === undefined) widths.set(target, width);
  const charts = chartSvgs(text, currentLang() === `fr` ? `,` : `.`);
  for (const [target, width] of widths) {
    // A chart of the note is drawn from its numbers (no file): its SVG picture is turned into pixels like any other vector picture.
    if (isChartTarget(target)) {
      const svg = charts.get(target);
      if (!svg) continue;
      try {
        const drawn = await cachedImage(`chart|${target}|${width ?? ``}|${boundsKey(bounds)}`, urls, async () => loadBytes(new TextEncoder().encode(svg), `svg`, width, bounds, urls));
        if (drawn) images.set(target, drawn);
      } catch (e) {
        noteError(`Graphique de l'export`, e);
      }
      continue;
    }
    if (!isImageTarget(target) || isWebTarget(target)) continue;
    // Un dessin Excalidraw se lit par son export image (.excalidraw.svg ou .excalidraw.png), sinon la cible elle-meme.
    for (const name of imageCandidates(target)) {
      const file = fileFor(app, name, sourcePath);
      if (!file) {
        noteError(`Image de l'export`, new Error(`fichier introuvable dans le coffre : ${name}`));
        continue;
      }
      if (!isImageTarget(file.name) || /\.excalidraw(\.md)?$/i.test(file.name)) continue;
      try {
        const asset = await loadOne(app, file, width, bounds, urls);
        if (asset) {
          images.set(target, asset);
          break;
        }
      } catch (e) {
        // Image illisible : traitee comme absente, avec la raison dans le diagnostic.
        noteError(`Image de l'export (${file.path})`, e);
      }
    }
    // Dessin Excalidraw sans fichier d'export : l'image est demandee au plugin Excalidraw.
    if (!images.has(target) && isExcalidrawTarget(target)) {
      const drawn = await loadDrawing(app, target, sourcePath, width, bounds, urls);
      if (drawn) images.set(target, drawn);
    }
  }
  // Images de l'en-tete et du pied de page. Un dessin Excalidraw est lu par son export image (.excalidraw.svg ou .excalidraw.png).
  const found = findPageConfig(text);
  if (found) {
    for (const { target, width } of configImages(found.config)) {
      if (images.has(target) || isWebTarget(target)) continue;
      for (const name of imageCandidates(target)) {
        const file = fileFor(app, name, sourcePath);
        if (!file || !isImageTarget(file.name)) continue;
        try {
          const asset = await loadOne(app, file, width, { maxWidth: IMAGE_MAX_WIDTH_PX * 0.75, maxHeight: IMAGE_MAX_HEIGHT_PX * 0.75 }, urls);
          if (asset) {
            images.set(target, asset);
            break;
          }
        } catch {
          // Image illisible : traitee comme absente.
        }
      }
      if (!images.has(target) && isExcalidrawTarget(target)) {
        const drawn = await loadDrawing(app, target, sourcePath, width, { maxWidth: IMAGE_MAX_WIDTH_PX * 0.75, maxHeight: IMAGE_MAX_HEIGHT_PX * 0.75 }, urls);
        if (drawn) images.set(target, drawn);
      }
    }
  }
  return { images, formulas, urls };
}

// Images deja decodees, gardees d'une composition a l'autre : l'apercu de l'export est recompose a chaque pause de frappe, et relire,
// decoder et reduire chaque image (ou redemander son dessin a Excalidraw) a chaque fois le rendrait tres lent. Une image garde son entree
// tant que son fichier, sa taille d'affichage et sa date de modification ne changent pas. La memoire reservee est plafonnee.
const IMAGE_CACHE_LIMIT_BYTES = 120 * 1024 * 1024;
const imageCache = new Map<string, { asset: ImageAsset; blob: Blob | null; bytes: number }>();
// Fichier d'origine de chaque image decodee, pour redonner une adresse d'apercu valide quand elle est reprise du cache.
const sourceBlobs = new WeakMap<ImageAsset, Blob>();

const sizeOf = (asset: ImageAsset, blob: Blob | null): number => asset.data.length + (asset.alpha?.length ?? 0) + (blob?.size ?? 0);

async function cachedImage(key: string, urls: string[], make: () => Promise<ImageAsset | null>): Promise<ImageAsset | null> {
  const hit = imageCache.get(key);
  if (hit) {
    // Entree reprise : elle devient la plus recente, et l'apercu recoit une adresse neuve (les anciennes sont liberees a chaque recomposition).
    imageCache.delete(key);
    imageCache.set(key, hit);
    if (!hit.blob) return hit.asset;
    const url = URL.createObjectURL(hit.blob);
    urls.push(url);
    return { ...hit.asset, previewUrl: url };
  }
  const asset = await make();
  if (!asset) return null;
  const blob = sourceBlobs.get(asset) ?? null;
  imageCache.set(key, { asset, blob, bytes: sizeOf(asset, blob) });
  let total = 0;
  for (const e of imageCache.values()) total += e.bytes;
  for (const k of Array.from(imageCache.keys())) {
    if (total <= IMAGE_CACHE_LIMIT_BYTES || imageCache.size <= 1) break;
    total -= imageCache.get(k)?.bytes ?? 0;
    imageCache.delete(k);
  }
  return asset;
}

const boundsKey = (b: { maxWidth: number; maxHeight: number }): string => `${Math.round(b.maxWidth)}x${Math.round(b.maxHeight)}`;

// Dessin Excalidraw dont l'image n'a pas ete exportee : le plugin Excalidraw en fournit le SVG.
async function loadDrawing(app: App, target: string, sourcePath: string, requestedWidth: number | undefined, bounds: { maxWidth: number; maxHeight: number }, urls: string[]): Promise<ImageAsset | null> {
  const file = fileFor(app, target, sourcePath) ?? fileFor(app, `${target.replace(/\.md$/i, ``)}.md`, sourcePath);
  if (!file) return null;
  return cachedImage(`drawing|${file.path}|${file.stat.mtime}|${file.stat.size}|${requestedWidth ?? ``}|${boundsKey(bounds)}`, urls, async () => {
    const svg = await excalidrawSvg(app, file);
    if (!svg) return null;
    try {
      return await loadBytes(new TextEncoder().encode(svg), `svg`, requestedWidth, bounds, urls);
    } catch {
      return null;
    }
  });
}

async function loadOne(app: App, file: TFile, requestedWidth: number | undefined, bounds: { maxWidth: number; maxHeight: number }, urls: string[]): Promise<ImageAsset | null> {
  return cachedImage(`file|${file.path}|${file.stat.mtime}|${file.stat.size}|${requestedWidth ?? ``}|${boundsKey(bounds)}`, urls, async () =>
    loadBytes(new Uint8Array(await app.vault.readBinary(file)), file.extension.toLowerCase(), requestedWidth, bounds, urls)
  );
}

function remember(asset: ImageAsset, blob: Blob): ImageAsset {
  sourceBlobs.set(asset, blob);
  return asset;
}

async function loadBytes(bytes: Uint8Array<ArrayBuffer>, ext: string, requestedWidth: number | undefined, bounds: { maxWidth: number; maxHeight: number }, urls: string[]): Promise<ImageAsset | null> {
  const blob = new Blob([bytes], { type: MIME[ext] ?? `application/octet-stream` });
  const url = URL.createObjectURL(blob);
  urls.push(url);
  const img = new Image();
  img.src = url;
  await img.decode();
  // Un SVG sans dimensions s'affiche en 300 par 150 pixels.
  const naturalWidth = img.naturalWidth > 0 ? img.naturalWidth : 300;
  const naturalHeight = img.naturalHeight > 0 ? img.naturalHeight : 150;
  const d = displaySize(naturalWidth, naturalHeight, requestedWidth, bounds.maxWidth, bounds.maxHeight);

  // JPEG en couleurs, non tourne par ses metadonnees : le fichier est repris tel quel.
  if (ext === `jpg` || ext === `jpeg`) {
    const info = jpegInfo(bytes);
    if (info && info.components === 3 && info.width === naturalWidth && info.height === naturalHeight) {
      // The metadata (GPS position, camera, date) stay out of the PDF; a file that cannot be cleaned is drawn again below.
      const clean = stripJpegMetadata(bytes);
      if (clean) return remember({ naturalWidth, naturalHeight, pixelWidth: info.width, pixelHeight: info.height, kind: `jpeg`, data: clean, previewUrl: url }, blob);
    }
  }

  // Autres formats (et SVG) : on trace l'image a la resolution voulue et on garde les pixels.
  const pw = ext === `svg` ? Math.max(1, Math.ceil((d.width / 72) * 300)) : targetPixels(naturalWidth, d.width);
  const ph = Math.max(1, Math.round((pw * naturalHeight) / naturalWidth));
  const canvas = createEl(`canvas`);
  canvas.width = pw;
  canvas.height = ph;
  const ctx = canvas.getContext(`2d`);
  if (!ctx) throw new Error(`le navigateur n'a pas fourni de surface de dessin pour ${pw} x ${ph} pixels`);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = `high`;
  ctx.drawImage(img, 0, 0, pw, ph);
  const rgba = ctx.getImageData(0, 0, pw, ph).data;
  const rgb = new Uint8Array(pw * ph * 3);
  const alpha = new Uint8Array(pw * ph);
  let translucent = false;
  for (let p = 0, q = 0; p < pw * ph; p++, q += 4) {
    rgb[p * 3] = rgba[q];
    rgb[p * 3 + 1] = rgba[q + 1];
    rgb[p * 3 + 2] = rgba[q + 2];
    alpha[p] = rgba[q + 3];
    if (rgba[q + 3] !== 255) translucent = true;
  }
  return remember({ naturalWidth, naturalHeight, pixelWidth: pw, pixelHeight: ph, kind: `rgb`, data: rgb, ...(translucent ? { alpha } : {}), previewUrl: url }, blob);
}

// Dessin des formules de la note par le service du script Formules. Une formule que MathJax refuse n'a pas d'entree : la composition
// garde son texte et le signale.
export async function loadFormulas(text: string, fileName: string, render: MathRenderer): Promise<Map<string, MathAsset>> {
  const out = new Map<string, MathAsset>();
  for (const { tex, display } of formulaTargets(text, fileName)) {
    const asset = await render(tex, display);
    if (asset) out.set(mathKey(tex, display), asset);
  }
  return out;
}

// Widest picture written into an HTML page, in pixels (a panorama may be wider), and size under which a file is kept as it is.
const HTML_MAX_WIDTH = 1600;
const HTML_PANORAMA_MAX_WIDTH = 4096;
const HTML_KEEP_BYTES = 700 * 1024;

// A picture ready for an HTML page: kept as it is when small (or vector, or animated, of any size), otherwise reduced and written again as JPEG, or as
// PNG when it has transparent parts. The page needs no other file, so the picture travels inside it as a data: address.
async function htmlImageOf(bytes: Uint8Array<ArrayBuffer>, ext: string, panoramas: boolean): Promise<HtmlImage | null> {
  const mime = MIME[ext] ?? `application/octet-stream`;
  const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const width = img.naturalWidth > 0 ? img.naturalWidth : 300;
    const height = img.naturalHeight > 0 ? img.naturalHeight : 150;
    // An animated picture is kept as it is, whatever its size, otherwise only its first image would be written; it is never a panorama.
    const animated = ext === `gif` || isAnimatedImage(bytes, ext);
    const panorama = panoramas && ext !== `svg` && !animated && isPanorama(width, height);
    const maxWidth = panorama ? HTML_PANORAMA_MAX_WIDTH : HTML_MAX_WIDTH;
    if (ext === `svg` || animated || (width <= maxWidth && bytes.length <= HTML_KEEP_BYTES)) return { src: dataUri(mime, bytes), width, height, panorama };
    const scale = Math.min(1, maxWidth / width);
    const canvas = createEl(`canvas`);
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const ctx = canvas.getContext(`2d`);
    if (!ctx) return null;
    ctx.imageSmoothingQuality = `high`;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let opaque = true;
    for (let i = 3; i < pixels.length; i += 28) {
      if (pixels[i] !== 255) {
        opaque = false;
        break;
      }
    }
    return { src: opaque ? canvas.toDataURL(`image/jpeg`, 0.86) : canvas.toDataURL(`image/png`), width, height, panorama };
  } finally {
    URL.revokeObjectURL(url);
  }
}

// A picture for the mode with separate folders: the file is kept as it is (no reduction) and goes into the media folder; the page links
// to it. Only its size is read, to reserve its place and to recognise a panorama.
async function htmlFileOf(bytes: Uint8Array<ArrayBuffer>, ext: string, panoramas: boolean, wanted: string, sink: HtmlMediaSink): Promise<HtmlImage | null> {
  const mime = MIME[ext] ?? `application/octet-stream`;
  const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const width = img.naturalWidth > 0 ? img.naturalWidth : 300;
    const height = img.naturalHeight > 0 ? img.naturalHeight : 150;
    const name = exportFileName(wanted, sink.taken);
    sink.files.push({ name, bytes });
    return { src: `medias/${encodeURIComponent(name)}`, width, height, panorama: panoramas && ext !== `svg` && ext !== `gif` && !isAnimatedImage(bytes, ext) && isPanorama(width, height) };
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Files written beside the page in the mode with separate folders, and the names already given to them.
export interface HtmlMediaSink {
  files: ExportFile[];
  taken: Set<string>;
}

// Pictures of the note for the HTML export, by the name written in the note. An Excalidraw drawing is read through its image export or,
// failing that, asked of the Excalidraw plugin. A picture that cannot be read has no entry: the page says so and the report lists it.
export async function loadHtmlImages(app: App, text: string, fileName: string, sourcePath: string, panoramas: boolean, sink?: HtmlMediaSink): Promise<Map<string, HtmlImage>> {
  const out = new Map<string, HtmlImage>();
  const targets = new Set<string>();
  for (const { target } of imageTargets(text, fileName)) targets.add(target);
  const charts = chartSvgs(text, currentLang() === `fr` ? `,` : `.`);
  for (const target of targets) {
    // A chart of the note: its SVG picture is written in the page (or in the folder of media).
    if (isChartTarget(target)) {
      const svg = charts.get(target);
      if (!svg) continue;
      try {
        const bytes = new TextEncoder().encode(svg);
        const image = sink ? await htmlFileOf(bytes, `svg`, false, `graphique-${target.split(`:`)[1]}.svg`, sink) : await htmlImageOf(bytes, `svg`, false);
        if (image) out.set(target, image);
      } catch (e) {
        noteError(`Export HTML : graphique illisible`, e);
      }
      continue;
    }
    if (!isImageTarget(target) || isWebTarget(target)) continue;
    for (const name of imageCandidates(target)) {
      const file = fileFor(app, name, sourcePath);
      if (!file || !isImageTarget(file.name) || /\.excalidraw(\.md)?$/i.test(file.name)) continue;
      try {
        const bytes = new Uint8Array(await app.vault.readBinary(file));
        const image = sink ? await htmlFileOf(bytes, file.extension.toLowerCase(), panoramas, file.name, sink) : await htmlImageOf(bytes, file.extension.toLowerCase(), panoramas);
        if (image) {
          out.set(target, image);
          break;
        }
      } catch (e) {
        noteError(`Export HTML : image illisible (${file.path})`, e);
      }
    }
    if (!out.has(target) && isExcalidrawTarget(target)) {
      const file = fileFor(app, target, sourcePath) ?? fileFor(app, `${target.replace(/\.md$/i, ``)}.md`, sourcePath);
      const svg = file ? await excalidrawSvg(app, file) : null;
      if (svg) {
        try {
          const svgBytes = new TextEncoder().encode(svg);
          const image = sink ? await htmlFileOf(svgBytes, `svg`, false, `${file?.basename ?? `dessin`}.svg`, sink) : await htmlImageOf(svgBytes, `svg`, false);
          if (image) out.set(target, image);
        } catch (e) {
          noteError(`Export HTML : dessin Excalidraw illisible (${target})`, e);
        }
      }
    }
  }
  return out;
}
