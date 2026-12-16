// The bar a read-only copy shows while the project is being edited somewhere else
// (src/openHere.ts), and the "Open right now" list for the sync panel.
import { useLang } from "./i18n";
import { UiIcon } from "./appMenu";
import { placeName, type OpenSession } from "./openHere";

export function OpenHereBar(props: {
  editor: OpenSession | null;
  takingOver: boolean;
  nudge: number;
  onClaim: () => void;
}) {
  const { t } = useLang();
  if (props.takingOver) {
    return (
      <div className="oh-bar is-busy" role="status" data-testid="open-here-bar" data-state="taking-over">
        <span className="oh-ic"><span className="sp-spin" aria-hidden /></span>
        <div className="oh-text">
          <div className="oh-title">{t("oh.takingOver")}</div>
          <div className="oh-sub">{t("oh.takingOverSub")}</div>
        </div>
      </div>
    );
  }
  if (!props.editor) return null;
  const place = placeName(props.editor, t);
  return (
    <div
      key={props.nudge}
      className={`oh-bar ${props.nudge ? "is-nudge" : ""}`}
      role="status"
      data-testid="open-here-bar"
      data-state="viewing"
    >
      <span className="oh-ic"><UiIcon name={props.editor.where === "desktop" ? "laptop" : "globe"} size={17} /></span>
      <div className="oh-text">
        <div className="oh-title">{t("oh.editingThere").replace("{place}", place)}</div>
        <div className="oh-sub">{t("oh.viewingSub")}</div>
      </div>
      <button type="button" className="sp-btn is-primary oh-claim" data-testid="open-here-claim" onClick={props.onClaim}>
        <UiIcon name="pencil" size={14} />{t("oh.editHere")}
      </button>
    </div>
  );
}

/** Sync panel row: every copy open right now and which one edits. */
export function OpenNowLines(props: { where: "desktop" | "web"; editing: boolean; peers: OpenSession[]; editorSid: string | null }) {
  const { t } = useLang();
  const tag = (edit: boolean) => (
    <span className={`oh-tag ${edit ? "is-edit" : ""}`}>
      <UiIcon name={edit ? "pencil" : "eye"} size={11} />{edit ? t("oh.tagEditing") : t("oh.tagViewing")}
    </span>
  );
  return (
    <div className="oh-now" data-testid="open-now">
      <div className="oh-nowline">
        <UiIcon name={props.where === "desktop" ? "laptop" : "globe"} size={13} />
        <span>{props.where === "desktop" ? t("oh.thisApp") : t("oh.thisTab")}</span>
        {tag(props.editing)}
      </div>
      {props.peers.map((p) => (
        <div key={p.sid} className="oh-nowline">
          <UiIcon name={p.where === "desktop" ? "laptop" : "globe"} size={13} />
          <span>{placeName(p, t, true)}</span>
          {tag(p.sid === props.editorSid)}
        </div>
      ))}
    </div>
  );
}
