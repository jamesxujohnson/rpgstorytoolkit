// Moving between table cells (and record page properties) with the keyboard, the way a
// spreadsheet does: Enter / Shift+Enter and the up / down arrows go to the row below / above,
// Esc leaves the cell and Ctrl/Cmd+Enter opens the record. Which key does what is the pure
// `cellMove`; the rest is a little DOM walking over `[data-cell]` boxes.

export type CellKind = "text" | "number" | "multiline" | "check" | "button";
export type CellMove = "up" | "down" | "open" | "leave" | null;

export type CellKey = {
  key: string;
  shiftKey?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  isComposing?: boolean; // picking a word in a Japanese / Chinese input method
};

export function cellMove(e: CellKey, kind: CellKind): CellMove {
  if (e.isComposing) return null;
  if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) return "open";
  if (e.ctrlKey || e.metaKey || e.altKey) return null;
  if (e.key === "Escape") return "leave";
  // Long text keeps Enter and the arrows for itself; a button is pressed by Enter.
  if (kind === "multiline") return null;
  if (e.key === "Enter") return kind === "button" ? null : e.shiftKey ? "up" : "down";
  // In a number cell the arrows step the number, as before.
  if (e.shiftKey || kind === "number") return null;
  if (e.key === "ArrowDown") return "down";
  if (e.key === "ArrowUp") return "up";
  return null;
}

export function cellKindOf(el: Element): CellKind {
  if (el instanceof HTMLTextAreaElement) return "multiline";
  if (el instanceof HTMLInputElement) return el.type === "checkbox" ? "check" : el.type === "number" ? "number" : "text";
  return el.getAttribute("role") === "button" ? "button" : "text";
}

const FOCUSABLE = 'input, textarea, [contenteditable="true"], [data-cell-focus]';

/** Moves focus to the same column one row up / down (or to the previous / next property). */
export function moveCellFocus(from: Element | null, dir: "up" | "down"): boolean {
  const cell = from?.closest<HTMLElement>("[data-cell]");
  const group = cell?.closest<HTMLElement>("[data-cells]");
  if (!cell || !group) return false;
  const col = cell.dataset.cell ?? "";
  const cells = Array.from(group.querySelectorAll<HTMLElement>("[data-cell]"))
    .filter((c) => group.dataset.cells === "list" || c.dataset.cell === col);
  const target = cells[cells.indexOf(cell) + (dir === "down" ? 1 : -1)]?.querySelector<HTMLElement>(FOCUSABLE);
  if (!target) return false;
  target.focus();
  if (target instanceof HTMLInputElement && target.type !== "checkbox") target.select();
  return true;
}
