// The app's large dialog: fixed title with an x, a body that scrolls, an optional footer that
// stays in view, Esc closes (mdl-* CSS). Use it for any new big dialog.
import React, { useEffect, useRef } from "react";
import { useLang } from "./i18n";
import { UiIcon } from "./appMenu";

export const Modal: React.FC<{
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode; // stays in view while the body scrolls
  width?: number;
  title?: string;
}> = ({ onClose, children, footer, width = 860, title }) => {
  const { t } = useLang();
  const panelRef = useRef<HTMLDivElement>(null);
  useEffect(() => { panelRef.current?.focus(); }, []);
  return (
    <div className="mdl-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div
        ref={panelRef}
        className="mdl"
        role="dialog"
        aria-modal="true"
        aria-label={title ?? t("nav.assets")}
        tabIndex={-1}
        style={{ width }}
        onKeyDown={(e) => {
          // Dialogs opened on top of this one (preview, cover picker) handle Esc themselves.
          if (e.key === "Escape" && !e.defaultPrevented && (e.target as HTMLElement).closest('[role="dialog"]') === panelRef.current) onClose();
        }}
      >
        <div className="mdl-head">
          <h2>{title ?? t("nav.assets")}</h2>
          <button type="button" className="sp-x" onClick={onClose} aria-label={t("common.close")} title={`${t("common.close")} (Esc)`}>
            <UiIcon name="x" size={16} />
          </button>
        </div>
        <div className="mdl-body">{children}</div>
        {footer && <div className="mdl-foot">{footer}</div>}
      </div>
    </div>
  );
};
