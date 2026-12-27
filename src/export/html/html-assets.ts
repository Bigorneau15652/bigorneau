// HTML export: small helpers that turn bytes into the text of a page (data: addresses, font rules, panorama viewer). Pure functions,
// tested with node --test.
import { FONT_FILES } from "../fonts-libertinus";
import type { Variant } from "../font-metrics";
import type { OpenTypeFont } from "../font";
import type { TypographyStyle } from "../../text-style";

// Base 64 text of some bytes (the browser function btoa works on strings, so the bytes are cut in blocks).
export function toBase64(bytes: Uint8Array): string {
  let binary = ``;
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

// data: address of some bytes.
export const dataUri = (mime: string, bytes: Uint8Array): string => `data:${mime};base64,${toBase64(bytes)}`;

// Four characters of the bytes, from an offset (the name of a chunk or of a format).
function tag(bytes: Uint8Array, at: number): string {
  return String.fromCharCode(bytes[at] ?? 0, bytes[at + 1] ?? 0, bytes[at + 2] ?? 0, bytes[at + 3] ?? 0);
}

// True when the file is an animated picture whose frames must not be flattened: an animated WebP (the Windows GIF panel and many sites
// give this format even for a GIF), an animated PNG (APNG) or an animated AVIF. A GIF is always kept as it is, so it is not read here.
export function isAnimatedImage(bytes: Uint8Array, ext: string): boolean {
  const kind = ext.toLowerCase();
  if (kind === `webp`) {
    // RIFF container: after the size, "WEBP" then the chunks; the extended header VP8X carries a flag for the animation.
    if (tag(bytes, 0) !== `RIFF` || tag(bytes, 8) !== `WEBP`) return false;
    return tag(bytes, 12) === `VP8X` && ((bytes[20] ?? 0) & 0x02) !== 0;
  }
  if (kind === `png`) {
    // The chunk acTL, before the first IDAT, announces the frames of an animated PNG.
    const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    if (bytes.length < 16 || signature.some((b, i) => bytes[i] !== b)) return false;
    let at = 8;
    while (at + 8 <= bytes.length) {
      const length = ((bytes[at] << 24) | (bytes[at + 1] << 16) | (bytes[at + 2] << 8) | bytes[at + 3]) >>> 0;
      const name = tag(bytes, at + 4);
      if (name === `acTL`) return true;
      if (name === `IDAT`) return false;
      at += 12 + length;
    }
    return false;
  }
  if (kind === `avif`) return tag(bytes, 4) === `ftyp` && (tag(bytes, 8) === `avis` || tag(bytes, 8) === `msf1`);
  return false;
}

// A picture is read as a 360 degree panorama when it is twice as wide as high and wide enough to look around in.
export function isPanorama(width: number, height: number): boolean {
  return height > 0 && width >= 1500 && Math.abs(width / height - 2) < 0.03;
}

// @font-face rules of the font of the export (Libertinus Serif), written into every page so that it reads the same on any machine.
export function builtinFontCss(): string {
  const faces: [string, string, string][] = [
    [`regular`, `normal`, `400`],
    [`italic`, `italic`, `400`],
    [`bold`, `normal`, `700`],
    [`boldItalic`, `italic`, `700`],
  ];
  return faces.map(([key, style, weight]) => `@font-face{font-family:"MMW Libertinus Serif";font-style:${style};font-weight:${weight};src:url(data:font/otf;base64,${FONT_FILES[key]}) format("opentype")}`).join(``);
}

// A family of fonts added to the vault, as the page needs it.
export interface FamilyFonts {
  id: string;
  fonts: Partial<Record<Variant, OpenTypeFont>>;
}

// @font-face rules of the fonts added to the vault that the typography of the note uses.
export function userFontCss(ty: TypographyStyle, families: FamilyFonts[]): string {
  const used = new Set([ty.body.family, ty.title.family, ty.caption.family, ty.footnote.family, ...ty.headings.map((h) => h.family)]);
  const variants: [Variant, string, string][] = [
    [`regular`, `normal`, `400`],
    [`italic`, `italic`, `400`],
    [`bold`, `normal`, `700`],
    [`boldItalic`, `italic`, `700`],
  ];
  let css = ``;
  for (const family of families) {
    if (!used.has(family.id)) continue;
    for (const [variant, style, weight] of variants) {
      const font = family.fonts[variant];
      if (!font) continue;
      const truetype = font.flavor === `truetype`;
      css += `@font-face{font-family:"mmwu-${family.id}";font-style:${style};font-weight:${weight};src:url(data:font/${truetype ? `ttf` : `otf`};base64,${toBase64(font.data)}) format("${truetype ? `truetype` : `opentype`}")}`;
    }
  }
  return css;
}

// A file of the exported folder: its name inside the folder of its kind, and its bytes.
export interface ExportFile {
  name: string;
  bytes: Uint8Array;
}

// Bytes of a base 64 text.
export function fromBase64(text: string): Uint8Array {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

// Fonts as files for the mode with separate folders: the @font-face rules point at `polices/<name>`, and the files go with them.
export interface FontFiles {
  css: string;
  files: ExportFile[];
}

// Font of the export (Libertinus Serif) as files.
export function builtinFontFiles(): FontFiles {
  const faces: [string, string, string][] = [
    [`regular`, `normal`, `400`],
    [`italic`, `italic`, `400`],
    [`bold`, `normal`, `700`],
    [`boldItalic`, `italic`, `700`],
  ];
  const files: ExportFile[] = [];
  let css = ``;
  for (const [key, style, weight] of faces) {
    const name = `libertinus-${key.toLowerCase()}.otf`;
    files.push({ name, bytes: fromBase64(FONT_FILES[key]) });
    css += `@font-face{font-family:"MMW Libertinus Serif";font-style:${style};font-weight:${weight};src:url(polices/${name}) format("opentype")}`;
  }
  return { css, files };
}

// Fonts added to the vault that the typography of the note uses, as files.
export function userFontFiles(ty: TypographyStyle, families: FamilyFonts[]): FontFiles {
  const used = new Set([ty.body.family, ty.title.family, ty.caption.family, ty.footnote.family, ...ty.headings.map((h) => h.family)]);
  const variants: [Variant, string, string][] = [
    [`regular`, `normal`, `400`],
    [`italic`, `italic`, `400`],
    [`bold`, `normal`, `700`],
    [`boldItalic`, `italic`, `700`],
  ];
  const files: ExportFile[] = [];
  let css = ``;
  let n = 0;
  for (const family of families) {
    if (!used.has(family.id)) continue;
    for (const [variant, style, weight] of variants) {
      const font = family.fonts[variant];
      if (!font) continue;
      const truetype = font.flavor === `truetype`;
      const name = `police-${++n}-${variant.toLowerCase()}.${truetype ? `ttf` : `otf`}`;
      files.push({ name, bytes: font.data });
      css += `@font-face{font-family:"mmwu-${family.id}";font-style:${style};font-weight:${weight};src:url(polices/${name}) format("${truetype ? `truetype` : `opentype`}")}`;
    }
  }
  return { css, files };
}

// Name for a file of the exported folder, from the name of the file in the vault: no character a web address would break, and a
// number added when the name is already taken (without regard to the case).
export function exportFileName(wanted: string, taken: Set<string>): string {
  const dot = wanted.lastIndexOf(`.`);
  const stem = (dot > 0 ? wanted.slice(0, dot) : wanted).normalize(`NFC`).replace(/[^\p{L}\p{N}._-]+/gu, `-`).replace(/^[-.]+|[-.]+$/g, ``) || `fichier`;
  const ext = dot > 0 ? wanted.slice(dot + 1).toLowerCase().replace(/[^a-z0-9]/g, ``) : ``;
  let name = ext ? `${stem}.${ext}` : stem;
  for (let i = 2; taken.has(name.toLowerCase()); i++) name = ext ? `${stem}-${i}.${ext}` : `${stem}-${i}`;
  taken.add(name.toLowerCase());
  return name;
}
