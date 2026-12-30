// Tableaux de l'apercu en direct d'Obsidian : le style choisi (en-tete fonce, alternance, colonnes egales) y est applique, un petit
// triangle apparait au survol a droite et en bas du tableau pour ajouter une colonne ou une ligne, et le clic droit sur une cellule
// ouvre le menu du tableau. Obsidian dessine ces tableaux lui-meme ; l'extension les reconnait dans le DOM de l'editeur, sans s'appuyer
// sur autre chose que leur element table, et ne fait rien quand elle n'en trouve pas.
import { Extension } from "@codemirror/state";
import { EditorView, ViewPlugin, ViewUpdate } from "@codemirror/view";
import { record } from "./diagnostics";
import { currentLang } from "./i18n";
import { openTableBar, TableBar } from "./table-bar";
import { CellRect, rectOf, styleCells } from "./table-cells";
import { appendColumn, appendRow, findTable, tableContext } from "./table-edit";
import { MenuSpec, tableMenu } from "./table-menu";
import { paintTable } from "./table-paint";
import { looksLikeSpreadsheet, pasteIntoTable } from "./table-paste";

export interface TableWidgetHost {
  // Affiche le menu a l'endroit du clic ; `access` donne le texte actuel de la note et en ecrit le nouveau texte d'une entree choisie.
  showMenu(event: MouseEvent, items: MenuSpec[], access: { text(): string; apply(text: string): void }): void;
  // Affiche un court message a l'utilisateur.
  notify(message: string): void;
}

// Plus petit changement qui transforme l'ancien texte en le nouveau (le debut et la fin communs sont gardes).
export function diffChange(oldText: string, newText: string): { from: number; to: number; insert: string } | null {
  if (oldText === newText) return null;
  let start = 0;
  const max = Math.min(oldText.length, newText.length);
  while (start < max && oldText[start] === newText[start]) start++;
  let endOld = oldText.length;
  let endNew = newText.length;
  while (endOld > start && endNew > start && oldText[endOld - 1] === newText[endNew - 1]) {
    endOld--;
    endNew--;
  }
  return { from: start, to: endOld, insert: newText.slice(start, endNew) };
}

// Movement of the pointer, in pixels, from which a press and release inside one cell counts as a selection of that cell.
const DRAG_PIXELS = 5;

class TableWidgets {
  private scheduled = false;
  private observer: MutationObserver;
  // Small bar of a selection of cells, when it is shown.
  private bar: TableBar | null = null;

  constructor(private view: EditorView, private host: TableWidgetHost) {
    this.observer = new MutationObserver(() => this.schedule());
    this.observer.observe(view.contentDOM, { childList: true, subtree: true });
    this.schedule();
  }

  update(u: ViewUpdate): void {
    if (u.docChanged || u.viewportChanged) this.schedule();
  }

  destroy(): void {
    this.bar?.close();
    this.observer.disconnect();
  }

  // Un seul passage pour une rafale de changements du DOM de l'editeur.
  private schedule(): void {
    if (this.scheduled) return;
    this.scheduled = true;
    window.setTimeout(() => {
      this.scheduled = false;
      this.scan();
    }, 120);
  }

  private applyText(newText: string): void {
    const change = diffChange(this.view.state.doc.toString(), newText);
    if (change) this.view.dispatch({ changes: change });
  }

  // Position, dans la note, du debut du tableau dessine dans l'element donne.
  private posOf(el: HTMLElement): number | null {
    try {
      return this.view.posAtDOM(el);
    } catch {
      return null;
    }
  }

  private scan(): void {
    const started = performance.now();
    this.scanNow();
    record(`Éditeur : repérage des tableaux`, performance.now() - started);
  }

  private scanNow(): void {
    const tables = Array.from(this.view.contentDOM.querySelectorAll<HTMLTableElement>(`table`));
    // Pas de tableau affiche : la note n'est meme pas lue.
    if (tables.length === 0) return;
    const text = this.view.state.doc.toString();
    for (const table of tables) {
      const host = table.closest<HTMLElement>(`.cm-table-widget, .cm-embed-block`) ?? table.parentElement;
      if (!host) continue;
      const pos = this.posOf(host);
      if (pos === null) continue;
      const span = findTable(text, pos);
      if (!span) continue;
      host.classList.add(`mmw-t-host`);
      const style = tableContext(text, span).style;
      host.classList.toggle(`mmw-t-header`, style.header === true);
      host.classList.toggle(`mmw-t-stripes`, style.stripes === true);
      host.classList.toggle(`mmw-t-equal`, style.equal === true);
      paintTable(table, style.colors);
      if (host.dataset.mmwBound !== `1`) {
        host.dataset.mmwBound = `1`;
        this.bind(host, table);
      }
    }
  }

  // Row and column of the cell of this table that holds the element, or null.
  private cellOf(host: HTMLElement, el: Element | null): { row: number; col: number } | null {
    const cell = el?.closest(`td, th`) as HTMLTableCellElement | null;
    const row = cell?.closest(`tr`) as HTMLTableRowElement | null;
    return cell && row && host.contains(cell) ? { row: row.rowIndex, col: cell.cellIndex } : null;
  }

  // Shows the small bar for the cells of the table that starts at `from`; the bar stays open after an action.
  private showBar(host: HTMLElement, from: number, rect: CellRect): void {
    const rows = host.querySelector(`table`)?.rows;
    const a = rows?.[rect.row1]?.cells[rect.col1]?.getBoundingClientRect();
    const b = rows?.[rect.row2]?.cells[rect.col2]?.getBoundingClientRect();
    if (!a || !b) return;
    this.bar?.close();
    let at = from;
    this.bar = openTableBar(
      host.ownerDocument,
      { x: (a.left + b.right) / 2, top: a.top, bottom: b.bottom },
      (action) => {
        const done = styleCells(this.view.state.doc.toString(), at, rect, action);
        if (!done) return;
        at = done.from;
        this.applyText(done.text);
      },
      () => (this.bar = null)
    );
  }

  private bind(host: HTMLElement, table: HTMLTableElement): void {
    const arrows = host.createDiv({ cls: `mmw-t-arrows` });
    arrows.contentEditable = `false`;
    const make = (cls: string, label: string, run: () => void): HTMLElement => {
      const a = arrows.createDiv({ cls: `mmw-t-arrow ${cls}` });
      a.setAttribute(`aria-label`, label);
      a.addEventListener(`mousedown`, (e) => e.preventDefault());
      a.addEventListener(`click`, (e) => {
        e.preventDefault();
        e.stopPropagation();
        run();
      });
      return a;
    };
    const current = (): { text: string; span: NonNullable<ReturnType<typeof findTable>> } | null => {
      const pos = this.posOf(host);
      const text = this.view.state.doc.toString();
      const span = pos === null ? null : findTable(text, pos);
      return span ? { text, span } : null;
    };
    const place = (): void => {
      const t = host.querySelector<HTMLElement>(`table`) ?? table;
      const hr = host.getBoundingClientRect();
      const tr = t.getBoundingClientRect();
      const colArrow = arrows.querySelector<HTMLElement>(`.mmw-t-arrow-col`);
      const rowArrow = arrows.querySelector<HTMLElement>(`.mmw-t-arrow-row`);
      colArrow?.style.setProperty(`left`, `${Math.min(tr.right - hr.left + 2, hr.width - 18)}px`);
      colArrow?.style.setProperty(`top`, `${tr.top - hr.top + tr.height / 2 - 9}px`);
      rowArrow?.style.setProperty(`left`, `${tr.left - hr.left + tr.width / 2 - 9}px`);
      rowArrow?.style.setProperty(`top`, `${Math.min(tr.bottom - hr.top + 2, hr.height - 18)}px`);
    };
    make(`mmw-t-arrow-col`, `+`, () => {
      const c = current();
      const next = c ? appendColumn(c.text, c.span.from, currentLang() === `fr`) : null;
      if (next !== null) this.applyText(next);
    });
    make(`mmw-t-arrow-row`, `+`, () => {
      const c = current();
      const next = c ? appendRow(c.text, c.span.from, currentLang() === `fr`) : null;
      if (next !== null) this.applyText(next);
    });
    host.addEventListener(`mouseenter`, place);
    // Cells selected with the mouse show the small bar: from one cell to another, or one cell alone, empty or not, by a small drag inside it,
    // a selection of its text or a double click. A simple click only places the cursor.
    host.addEventListener(
      `pointerdown`,
      (e) => {
        if (e.button !== 0) return;
        const first = this.cellOf(host, e.target as Element | null);
        if (!first) return;
        const doc = host.ownerDocument;
        const release = (up: PointerEvent): void => {
          doc.removeEventListener(`pointerup`, release, true);
          const last = this.cellOf(host, doc.elementFromPoint(up.clientX, up.clientY));
          if (!last) return;
          const several = first.row !== last.row || first.col !== last.col;
          // A short delay: the selection of text is complete only after the release.
          const dragged = Math.hypot(up.clientX - e.clientX, up.clientY - e.clientY) >= DRAG_PIXELS;
          window.setTimeout(() => {
            if (!several && !dragged && (doc.getSelection()?.toString().trim() ?? ``) === ``) return;
            const c = current();
            if (c) this.showBar(host, c.span.from, rectOf(first, last));
          }, 30);
        };
        doc.addEventListener(`pointerup`, release, true);
      },
      true
    );
    host.addEventListener(
      `dblclick`,
      (e) => {
        const cell = this.cellOf(host, e.target as Element | null);
        const c = cell ? current() : null;
        if (cell && c) window.setTimeout(() => this.showBar(host, c.span.from, rectOf(cell, cell)), 30);
      },
      true
    );
    host.addEventListener(
      `contextmenu`,
      (e) => {
        const cell = (e.target as Element | null)?.closest(`td, th`) as HTMLTableCellElement | null;
        const row = cell?.closest(`tr`) as HTMLTableRowElement | null;
        if (!cell || !row) return;
        const c = current();
        if (!c) return;
        const items = tableMenu(c.text, c.span.from, { row: row.rowIndex, col: cell.cellIndex });
        if (!items) return;
        e.preventDefault();
        e.stopPropagation();
        this.host.showMenu(e, items, { text: () => this.view.state.doc.toString(), apply: (text) => this.applyText(text) });
      },
      true
    );
    // Ctrl + V de cellules copiees dans un tableur : elles remplissent le tableau a partir de la cellule du curseur.
    host.addEventListener(
      `paste`,
      (e) => {
        const data = e.clipboardData;
        if (!data) return;
        const plain = data.getData(`text/plain`);
        if (!looksLikeSpreadsheet(plain, data.getData(`text/html`))) return;
        const cell = (e.target as Element | null)?.closest(`td, th`) as HTMLTableCellElement | null;
        const row = cell?.closest(`tr`) as HTMLTableRowElement | null;
        if (!cell || !row) return;
        const c = current();
        if (!c) return;
        const done = pasteIntoTable(c.text, c.span.from, { row: row.rowIndex, col: cell.cellIndex }, plain);
        if (!done) return;
        e.preventDefault();
        e.stopPropagation();
        this.applyText(done.text);
        this.host.notify(done.message);
      },
      true
    );
  }
}

export function tableWidgetExtension(host: TableWidgetHost): Extension {
  return ViewPlugin.define((view) => new TableWidgets(view, host));
}
