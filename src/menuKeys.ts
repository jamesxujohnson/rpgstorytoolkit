// Keyboard helper shared by the app menus (appMenu.tsx). Kept apart from the components
// so React fast refresh keeps working.
import type React from "react";

/** Arrow keys / Home / End move focus between the items of an open menu. */
export function menuKeyNav(e: React.KeyboardEvent<HTMLElement>) {
  if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
  const items = Array.from(e.currentTarget.querySelectorAll<HTMLElement>(".app-menu-item:not(:disabled)"));
  if (items.length === 0) return;
  e.preventDefault();
  e.stopPropagation();
  const i = items.indexOf(document.activeElement as HTMLElement);
  let next = 0;
  if (e.key === "End") next = items.length - 1;
  else if (e.key === "ArrowDown") next = i < 0 ? 0 : (i + 1) % items.length;
  else if (e.key === "ArrowUp") next = i < 0 ? items.length - 1 : (i - 1 + items.length) % items.length;
  items[next].focus();
}
