// Stroke icons for the app's top bar and menus (same 24px grid, 1.75 stroke as the
// world map's MapIcon in mapUi.tsx, so both sets look like one family).
import React from "react";

export type UiIconName =
  | "cube" | "floor" | "rotate" | "wireframe" | "bones" | "focus"
  | "save" | "globe" | "settings" | "eye" | "eyeOff" | "plus" | "conditions" | "replace" | "sparkle"
  | "upload" | "download" | "export" | "chevronRight" | "chevronDown" | "chevronsUpDown"
  | "trash" | "layout" | "sidebar" | "sun" | "moon" | "monitor" | "timeline" | "map"
  | "laptop" | "user" | "heart" | "help" | "logOut" | "cloud" | "refresh" | "history"
  | "folder" | "folderOpen" | "table" | "pencil" | "language" | "star" | "externalLink" | "check"
  | "search" | "more" | "x" | "grip" | "code" | "copy" | "script" | "grid"
  | "play" | "pause" | "stepBack" | "stepForward" | "film" | "music" | "image" | "file" | "wand" | "chevronLeft" | "splitView" | "swap" | "video" | "tiles" | "list" | "cloudOff" | "alert" | "engine" | "move" | "gift" | "link" | "keyboard" | "book" | "mail" | "columns" | "database";

const P: Record<UiIconName, React.ReactNode> = {
  save: (
    <>
      <path d="M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" />
      <path d="M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7M7 3v4a1 1 0 0 0 1 1h7" />
    </>
  ),
  globe: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
    </>
  ),
  settings: (
    <>
      <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
      <circle cx="16" cy="7" r="2" />
      <circle cx="10" cy="17" r="2" />
    </>
  ),
  eyeOff: (
    <>
      <path d="M10.7 5.1A10.7 10.7 0 0 1 21.9 11.7a1 1 0 0 1 0 .7 10.8 10.8 0 0 1-1.4 2.5M14.1 14.2a3 3 0 0 1-4.2-4.2" />
      <path d="M17.5 17.5a10.7 10.7 0 0 1-15.4-5.1 1 1 0 0 1 0-.7 10.8 10.8 0 0 1 4.4-5.2M2 2l20 20" />
    </>
  ),
  eye: <path d="M2.1 12.3a1 1 0 0 1 0-.7 10.8 10.8 0 0 1 19.8 0 1 1 0 0 1 0 .7 10.8 10.8 0 0 1-19.8 0ZM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z" />,
  columns: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path d="M9 3v18M15 3v18" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  database: (
    <>
      <ellipse cx="12" cy="5" rx="9" ry="3" />
      <path d="M3 5v14a9 3 0 0 0 18 0V5M3 12a9 3 0 0 0 18 0" />
    </>
  ),
  conditions: (
    <>
      <circle cx="6" cy="6" r="2.5" />
      <circle cx="6" cy="18" r="2.5" />
      <circle cx="18" cy="9" r="2.5" />
      <path d="M6 8.5v7M18 11.5a6 6 0 0 1-6 6H8.5" />
    </>
  ),
  replace: (
    <>
      <path d="M14 4a2 2 0 0 1 2-2M16 10a2 2 0 0 1-2-2M20 2a2 2 0 0 1 2 2M22 8a2 2 0 0 1-2 2" />
      <path d="m3 7 3 3 3-3M6 10V5a3 3 0 0 1 3-3h1" />
      <rect x="2" y="14" width="8" height="8" rx="2" />
    </>
  ),
  sparkle: <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" />,
  upload: <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12" />,
  download: <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" />,
  export: (
    <>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
      <path d="M14 2v6h6M12 18v-6M9 15l3 3 3-3" />
    </>
  ),
  chevronRight: <path d="m9 18 6-6-6-6" />,
  chevronDown: <path d="m6 9 6 6 6-6" />,
  chevronsUpDown: <path d="m7 15 5 5 5-5M7 9l5-5 5 5" />,
  trash: <path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M10 11v6M14 11v6" />,
  layout: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path d="M12 3v18" />
    </>
  ),
  sidebar: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path d="M9 3v18M5.5 8h1M5.5 11h1" />
    </>
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M6.3 17.7l-1.4 1.4M19.1 4.9l-1.4 1.4" />
    </>
  ),
  moon: <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />,
  monitor: (
    <>
      <rect x="2" y="3" width="20" height="14" rx="2" />
      <path d="M8 21h8M12 17v4" />
    </>
  ),
  timeline: (
    <>
      <path d="M3 12h18" />
      <circle cx="7" cy="12" r="2" />
      <circle cx="17" cy="12" r="2" />
      <path d="M12 5v4M12 15v4" />
    </>
  ),
  map: <path d="M14.1 6.3 9.9 4.2a2 2 0 0 0-1.8 0L3.6 6.5A1 1 0 0 0 3 7.4v12.4a.5.5 0 0 0 .7.4l4.4-2.2a2 2 0 0 1 1.8 0l4.2 2.1a2 2 0 0 0 1.8 0l4.5-2.3a1 1 0 0 0 .6-.9V4.6a.5.5 0 0 0-.7-.4l-4.4 2.2a2 2 0 0 1-1.8 0zM15 6.6v14M9 3.6v14" />,
  laptop: <path d="M20 16V7a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v9m16 0H4m16 0 1.3 2.6a1 1 0 0 1-.9 1.4H3.6a1 1 0 0 1-.9-1.4L4 16" />,
  user: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21a8 8 0 0 1 16 0" />
    </>
  ),
  gift: (
    <>
      <rect x="3" y="8" width="18" height="4" rx="1" />
      <path d="M12 8v13M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7" />
      <path d="M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5" />
    </>
  ),
  heart: <path d="M19 14c1.5-1.4 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.1 3 5.5l7 7Z" />,
  help: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01" />
    </>
  ),
  logOut: <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />,
  cloud: <path d="M17.5 19H9a7 7 0 1 1 6.7-9h1.8a4.5 4.5 0 1 1 0 9Z" />,
  refresh: <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.7 2.7L21 8M21 3v5h-5M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.7-2.7L3 16M8 16H3v5" />,
  cloudOff: <path d="m2 2 20 20M5.8 5.8A7 7 0 0 0 9 19h8.5a4.5 4.5 0 0 0 1.3-.2M21.5 16.3A4.5 4.5 0 0 0 17.5 10h-1.8A7 7 0 0 0 10 5.1" />,
  alert: <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0ZM12 9v4M12 17h.01" />,
  engine: <path d="M12 2.5 3.5 7v10l8.5 4.5 8.5-4.5V7zM3.5 7l8.5 4.5L20.5 7M12 11.5v10" />,
  history: <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.7 2.7L3 8M3 3v5h5M12 7v5l4 2" />,
  table: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path d="M3 9h18M3 15h18M9 3v18" />
    </>
  ),
  folder: <path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.7-.9l-.8-1.2A2 2 0 0 0 7.9 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z" />,
  folderOpen: <path d="m6 14 1.5-2.9A2 2 0 0 1 9.2 10H20a2 2 0 0 1 1.9 2.5l-1.5 6a2 2 0 0 1-1.9 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.7.9l.8 1.2a2 2 0 0 0 1.7.9H18a2 2 0 0 1 2 2v2" />,
  pencil: <path d="M21.2 6.8a2.8 2.8 0 0 0-4-4L3.8 16.2a2 2 0 0 0-.5.8l-1.3 4.4a.5.5 0 0 0 .6.6l4.4-1.3a2 2 0 0 0 .8-.5zM15 5l4 4" />,
  language: <path d="m5 8 6 6M4 14l6-6 2-3M2 5h12M7 2h1M22 22l-5-10-5 10M14 18h6" />,
  star: <path d="M11.5 2.3a.5.5 0 0 1 1 0l2.3 4.7a2 2 0 0 0 1.5 1.1l5.2.8a.5.5 0 0 1 .3.9l-3.8 3.7a2 2 0 0 0-.6 1.8l.9 5.2a.5.5 0 0 1-.8.6l-4.6-2.5a2 2 0 0 0-1.9 0l-4.6 2.5a.5.5 0 0 1-.8-.6l.9-5.2a2 2 0 0 0-.6-1.8L1.6 9.8a.5.5 0 0 1 .3-.9l5.2-.8a2 2 0 0 0 1.5-1.1z" />,
  check: <path d="M20 6 9 17l-5-5" />,
  search: <path d="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM21 21l-4.3-4.3" />,
  more: <path d="M5 12h.01M12 12h.01M19 12h.01" strokeWidth={3} />,
  x: <path d="M18 6 6 18M6 6l12 12" />,
  move: <path d="M12 2v20M2 12h20M12 2l-3 3M12 2l3 3M12 22l-3-3M12 22l3-3M2 12l3-3M2 12l3 3M22 12l-3-3M22 12l-3 3" />,
  grip: <path d="M9 5h.01M9 12h.01M9 19h.01M15 5h.01M15 12h.01M15 19h.01" strokeWidth={3} />,
  code: <path d="m16 18 6-6-6-6M8 6l-6 6 6 6" />,
  copy: <path d="M8 8h12v12H8zM16 8V4H4v12h4" />,
  script: <path d="M4 6h16M4 10h10M4 14h16M4 18h10" />,
  grid: <path d="M3 5h18v14H3zM3 10h18M3 15h18M9 5v14" />,
  tiles: <path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" />,
  list: <path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" />,
  externalLink: <path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />,
  play: <path d="M7 4.5v15a.8.8 0 0 0 1.2.7l12-7.5a.8.8 0 0 0 0-1.4l-12-7.5A.8.8 0 0 0 7 4.5Z" fill="currentColor" />,
  pause: <path d="M7 4h3v16H7zM14 4h3v16h-3z" fill="currentColor" />,
  stepBack: <path d="M18 6 10 12l8 6zM6 5v14" />,
  stepForward: <path d="m6 6 8 6-8 6zM18 5v14" />,
  film: <path d="M3 5h18v14H3zM7 5v14M17 5v14M3 9.5h4M3 14.5h4M17 9.5h4M17 14.5h4" />,
  music: <path d="M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />,
  image: <path d="M3 5h18v14H3zM21 15l-5-5-11 9M9.5 10a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z" />,
  file: <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5" />,
  wand: <path d="m14 4 6 6L9 21l-6-6zM11 7l6 6M4 4l1.5 1.5M2 9h2M9 2v2" />,
  chevronLeft: <path d="m15 18-6-6 6-6" />,
  splitView: <path d="M3 4h18v16H3zM12 4v16" />,
  swap: <path d="M4 8h14l-3.5-3.5M20 16H6l3.5 3.5" />,
  video: <path d="M3 6h13v12H3zM16 10l5-3v10l-5-3" />,
  cube: <path d="M12 2.5 3.5 7v10l8.5 4.5 8.5-4.5V7zM3.5 7l8.5 4.5L20.5 7M12 11.5v10" />,
  floor: <path d="M2 19 6.5 8h11L22 19zM4.2 13.5h15.6M10 8l-1.6 11M14 8l1.6 11" />,
  rotate: <path d="M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5" />,
  wireframe: <path d="M12 2.5 3.5 7v10l8.5 4.5 8.5-4.5V7zM3.5 7l17 10M20.5 7l-17 10M12 2.5v19" />,
  bones: <path d="M12 3a2 2 0 1 1 0 4 2 2 0 0 1 0-4ZM12 7v7M7 10h10M12 14l-3.5 6.5M12 14l3.5 6.5" />,
  link: <path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" />,
  keyboard: <path d="M2 6h20v12H2zM6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10" />,
  book: <path d="M4 19.5V5a2 2 0 0 1 2-2h14v16H6.5a2.5 2.5 0 0 0 0 5H20M8 7h8" />,
  mail: <path d="M3 5h18v14H3zM3 6l9 7 9-7" />,
  focus: <path d="M3 8V5a2 2 0 0 1 2-2h3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z" />,
};

export const UiIcon: React.FC<{ name: UiIconName; size?: number; className?: string; style?: React.CSSProperties }> = ({ name, size = 16, className, style }) => (
  <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0, ...style }}>
    {P[name]}
  </svg>
);

/** A menu row that opens a side menu: hover or click opens it, ArrowRight (ArrowLeft in
 *  RTL) opens it and focuses its first item, ArrowLeft (ArrowRight in RTL) goes back. */
export const Submenu: React.FC<{
  icon: UiIconName;
  label: string;
  hint?: React.ReactNode;
  open: boolean;
  setOpen: (v: boolean) => void;
  width?: number;
  children: React.ReactNode;
}> = ({ icon, label, hint, open, setOpen, width = 248, children }) => {
  const isRtl = () => document.documentElement.dir === "rtl";
  return (
    <div style={{ position: "relative" }} onMouseLeave={() => setOpen(false)}>
      <button
        type="button"
        role="menuitem"
        aria-haspopup="menu"
        aria-expanded={open}
        onMouseEnter={() => setOpen(true)}
        onClick={() => setOpen(!open)}
        onKeyDown={(e) => {
          if (e.key !== (isRtl() ? "ArrowLeft" : "ArrowRight")) return;
          e.preventDefault();
          setOpen(true);
          const wrap = e.currentTarget.parentElement;
          window.setTimeout(() => wrap?.querySelector<HTMLElement>(".app-menu .app-menu-item")?.focus(), 0);
        }}
        className={"app-menu-item" + (open ? " is-active" : "")}
      >
        <UiIcon name={icon} />
        <span className="app-menu-label">{label}</span>
        {hint != null && <span className="app-menu-hint">{hint}</span>}
        <UiIcon name="chevronRight" size={14} className="flip-rtl" style={{ opacity: 0.6, marginInlineStart: hint != null ? 0 : "auto" }} />
      </button>
      {open && (
        <div
          className="app-menu"
          role="menu"
          aria-label={label}
          style={{ insetInlineStart: "100%", top: -5, width, zIndex: 70 }}
          onMouseEnter={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key !== (isRtl() ? "ArrowRight" : "ArrowLeft")) return;
            e.preventDefault();
            e.stopPropagation();
            const btn = e.currentTarget.parentElement?.querySelector<HTMLElement>("button");
            setOpen(false);
            btn?.focus();
          }}
        >
          {children}
        </div>
      )}
    </div>
  );
};
