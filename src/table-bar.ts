// Place of the selection in the window: its horizontal middle, its top and its bottom, in pixels.
export interface BarAnchor {
  x: number;
  top: number;
  bottom: number;
}

// Small bar shown above a selection of cells of a table in live preview: bold, italic, colour of the text and colour of the ground. A click
// on one of the two colour buttons opens the choice of the colour. The bar lives in the body of the window and closes when the user clicks
// elsewhere, presses Escape or scrolls.
import { t } from "./i18n";
import type { CellAction } from "./table-cells";
import { GROUND_SWATCHES, TEXT_SWATCHES } from "./table-colors";

export interface TableBar {
  close(): void;
}

// Shows the bar above the selection, or under it when there is no room above; `run` applies an action to the selected cells.
export function openTableBar(doc: Document, at: BarAnchor, run: (action: CellAction) => void, onClose: () => void): TableBar {
  const bar = doc.body.createDiv({ cls: `mmw-tbar` });
  // A press on the bar must not take the focus away from the table.
  bar.addEventListener(`mousedown`, (e) => e.preventDefault());
  const line = bar.createDiv({ cls: `mmw-tbar-line` });
  let palette: HTMLElement | null = null;
  let open: `ground` | `text` | null = null;

  const button = (parent: HTMLElement, label: string, cls: string, onClick: () => void): HTMLElement => {
    const b = parent.createEl(`button`, { cls, attr: { type: `button`, title: label, "aria-label": label } });
    b.addEventListener(`click`, (e) => {
      e.preventDefault();
      e.stopPropagation();
      onClick();
    });
    return b;
  };

  const showPalette = (kind: `ground` | `text`): void => {
    palette?.remove();
    palette = null;
    open = open === kind ? null : kind;
    if (!open) return;
    const box = bar.createDiv({ cls: `mmw-tbar-colors` });
    palette = box;
    for (const color of kind === `ground` ? GROUND_SWATCHES : TEXT_SWATCHES) {
      button(box, color, `mmw-cswatch`, () => run({ kind, color })).style.background = color;
    }
    const picker = box.createEl(`input`, { cls: `mmw-picker-hidden`, attr: { type: `color` } });
    picker.addEventListener(`change`, () => run({ kind, color: picker.value }));
    button(box, t(`Plus de couleurs`), `mmw-tbar-button`, () => picker.click()).setText(`+`);
    button(box, t(`Aucune`), `mmw-tbar-button`, () => run({ kind, color: undefined })).setText(t(`Aucune`));
  };

  button(line, t(`Gras`), `mmw-tbar-button mmw-tbar-bold`, () => run({ kind: `bold` })).setText(t(`G`));
  button(line, t(`Italique`), `mmw-tbar-button mmw-tbar-italic`, () => run({ kind: `italic` })).setText(`I`);
  button(line, t(`Couleur du texte`), `mmw-tbar-button mmw-tbar-text`, () => showPalette(`text`)).setText(`A`);
  button(line, t(`Couleur de remplissage`), `mmw-tbar-button mmw-tbar-ground`, () => showPalette(`ground`)).createSpan({ cls: `mmw-tbar-bucket` });

  const view = doc.defaultView ?? window;
  bar.style.left = `${Math.max(4, Math.min(at.x - bar.offsetWidth / 2, view.innerWidth - 270))}px`;
  // Above the selection the bar is held by its bottom, so that the choice of colours opens upwards and never covers the cells.
  if (at.top > 130) bar.style.bottom = `${view.innerHeight - at.top + 6}px`;
  else bar.style.top = `${at.bottom + 6}px`;

  const outside = (e: Event): void => {
    if (!bar.contains(e.target as Node)) close();
  };
  const key = (e: KeyboardEvent): void => {
    if (e.key === `Escape`) close();
  };
  const close = (): void => {
    doc.removeEventListener(`pointerdown`, outside, true);
    doc.removeEventListener(`keydown`, key, true);
    doc.removeEventListener(`wheel`, outside, true);
    bar.remove();
    onClose();
  };
  doc.addEventListener(`pointerdown`, outside, true);
  doc.addEventListener(`keydown`, key, true);
  doc.addEventListener(`wheel`, outside, true);
  return { close };
}
