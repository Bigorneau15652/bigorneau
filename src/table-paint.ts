// Colours of the cells painted by the plugin on a table that Obsidian draws (live preview and reading mode): a CSS snippet cannot target one
// cell of one table.
import { CellColor, cellTextColor } from "./table-colors";

const PAINTED = `mmw-t-painted`;
const INK = `mmw-t-ink`;

// Paints the cells of a table (row 0 holds the titles) and gives back their usual look to the ones that have no colour any more.
export function paintTable(table: HTMLTableElement, colors: Record<string, CellColor> | undefined): void {
  if (!colors && !table.querySelector(`.${PAINTED}`)) return;
  Array.from(table.rows).forEach((row, r) => {
    Array.from(row.cells).forEach((cell, c) => {
      const color = colors?.[`${r},${c}`];
      if (!color) {
        if (!cell.classList.contains(PAINTED)) return;
        for (const name of [`background-color`, `color`, `--bold-color`, `--italic-color`]) cell.style.removeProperty(name);
        cell.classList.remove(PAINTED, INK);
        return;
      }
      cell.classList.add(PAINTED);
      if (color.b) cell.style.setProperty(`background-color`, color.b, `important`);
      else cell.style.removeProperty(`background-color`);
      const ink = cellTextColor(color);
      cell.classList.toggle(INK, ink !== undefined);
      for (const name of [`color`, `--bold-color`, `--italic-color`]) {
        if (ink) cell.style.setProperty(name, ink, `important`);
        else cell.style.removeProperty(name);
      }
    });
  });
}
