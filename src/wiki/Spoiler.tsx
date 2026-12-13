// Click-to-reveal spoiler for the public wiki (see SPOILER_FORMAT in redact.ts).
import React from "react";

// A spoiler: blurred until the reader clicks (or presses Enter on) it. Neighbouring
// pieces of one spoiler (e.g. a bold word inside it) share a group and open together.
const SPOILER_EVENT = "pw-spoiler-reveal";
export function Spoiler({ label, group, children }: { label: string; group?: string; children: React.ReactNode }) {
  const [open, setOpen] = React.useState(false);
  React.useEffect(() => {
    if (!group || open) return;
    const on = (e: Event) => { if ((e as CustomEvent).detail === group) setOpen(true); };
    window.addEventListener(SPOILER_EVENT, on);
    return () => window.removeEventListener(SPOILER_EVENT, on);
  }, [group, open]);
  const reveal = (e: React.SyntheticEvent) => {
    if (open) return;
    e.preventDefault();
    e.stopPropagation();
    setOpen(true);
    if (group) window.dispatchEvent(new CustomEvent(SPOILER_EVENT, { detail: group }));
  };
  if (open) return <span className="pw-spoiler is-revealed">{children}</span>;
  return (
    <span
      className="pw-spoiler"
      role="button"
      tabIndex={0}
      title={label}
      aria-label={label}
      onClick={reveal}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") reveal(e); }}
    >
      <span aria-hidden="true">{children}</span>
    </span>
  );
}
