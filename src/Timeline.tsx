// Timeline.tsx
import React from "react";
import { createPortal } from "react-dom";
import { DndContext, DragOverlay, PointerSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { useAppModal } from "./AppModal";
import { useLang } from "./i18n";
import { UiIcon } from "./appMenu";
import { PickerPopover, Tip, type PickerItem } from "./mapUi";
import { entityLabel } from "./entityLabel";
import type { Collection, Document, Id, TimelineLineDoc, TimelineLinePin } from "./types";

type TimelineEntityLabel = {
  id: Id;
  position: number;
  collectionId: Id;
  entityId: Id;
};

// Section drop target. dnd-kit (pointer events) rather than native HTML5 drag, which the
// Tauri webview swallows, so moving docs between sections works on desktop too.
const TimelineSlot: React.FC<{ beat: number; children: React.ReactNode }> = ({ beat, children }) => {
  const { setNodeRef, isOver } = useDroppable({ id: `beat:${beat}` });
  return (
    <div ref={setNodeRef} className={isOver ? "timelineSlot timelineSlotOver" : "timelineSlot"}>
      {children}
    </div>
  );
};

const TimelineDocChip: React.FC<{ docId: Id; title: string; onClick: () => void; children: React.ReactNode }> = ({ docId, title, onClick, children }) => {
  const { setNodeRef, attributes, listeners, isDragging } = useDraggable({ id: docId });
  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      className="timelineDocChip"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      title={title}
      style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 8, opacity: isDragging ? 0.4 : 1, touchAction: "none" }}
    >
      {children}
    </div>
  );
};

interface TimelineProps {
  enabled: boolean;

  // When true (popped-out window), render edge-to-edge without the panel margin/border chrome.
  bare?: boolean;

  documents: Document[];
  collections: Collection[];

  labels: TimelineEntityLabel[];

  beatCount?: number;
  onInsertBeat: (afterBeat: number) => void;
  onRemoveBeat: (beat: number) => void;

  onMoveDoc: (docId: Id, newPos: number) => void;
  onOpenDoc: (docId: Id) => void;

  timelineCovers: Record<number, string>;
  onUploadCover: (beat: number, file: File) => void;
  onRemoveCover: (beat: number) => void;

  // Custom section titles (beat -> title). Falls back to "Section N" when unset.
  sectionTitles?: Record<number, string>;
  onRenameSection?: (beat: number, title: string) => void;

  onAddEntityLabel: (position: number, collectionId: Id, entityId: Id) => void;
  onDeleteLabel: (labelId: Id) => void;

  onSelectEntity: (collectionId: Id, entityId: Id) => void;

  // ── Line-style (Gantt) layout. When onSetStyle is provided, a Sections/Line
  // toggle appears. Line data + handlers drive the alternative single-line view.
  style?: "section" | "line";
  onSetStyle?: (s: "section" | "line") => void;
  lineDocs?: TimelineLineDoc[];
  linePins?: TimelineLinePin[];
  onAddLineDoc?: (docId: Id, start: number, order?: number) => void;
  onUpdateLineDoc?: (docId: Id, start: number, end?: number) => void;
  onRemoveLineDoc?: (docId: Id) => void;
  onAddLinePin?: (collectionId: Id, entityId: Id, start: number, order?: number) => void;
  onUpdateLinePin?: (id: Id, start: number, end?: number) => void;
  onRemoveLinePin?: (id: Id) => void;
  onSetLineOrder?: (kind: "doc" | "pin", id: Id, order: number) => void;

  // When provided (in-app web strip), shows a Close button in the header.
  onClose?: () => void;
}

function computeDefaultBeatCount(documents: Document[], labels: TimelineEntityLabel[]) {
  const assignedDocs = documents.filter((d: any) => d.timelinePos != null);
  const maxDocPos = assignedDocs.reduce((m, d: any) => Math.max(m, d.timelinePos ?? 0), 0);
  const maxLabelPos = labels.reduce((m, l) => Math.max(m, l.position ?? 0), 0);

  // New users: start with 5 sections.
  // Always include enough sections to show the highest assigned doc/label position.
  return Math.max(5, Math.max(maxDocPos, maxLabelPos) + 1);
}

export default function Timeline({
  enabled,
  bare,
  documents,
  collections,
  labels,
  beatCount,
  timelineCovers,
  onUploadCover,
  onRemoveCover,
  sectionTitles,
  onRenameSection,
  onInsertBeat,
  onRemoveBeat,
  onMoveDoc,
  onOpenDoc,
  onAddEntityLabel,
  onDeleteLabel,
  onSelectEntity,
  style,
  onSetStyle,
  lineDocs,
  linePins,
  onAddLineDoc,
  onUpdateLineDoc,
  onRemoveLineDoc,
  onAddLinePin,
  onUpdateLinePin,
  onRemoveLinePin,
  onSetLineOrder,
  onClose,
}: TimelineProps) {
  const appModal = useAppModal();
  const { t } = useLang();
  const lineMode = style === "line" && !!onSetStyle;
  const [editingSection, setEditingSection] = React.useState<number | null>(null);
  const [sectionDraft, setSectionDraft] = React.useState("");
  const [draggingDocId, setDraggingDocId] = React.useState<Id | null>(null);
  const dndSensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));
  // The one open popover: a section's + menu, its ⋯ menu, or a document / record picker.
  const [pop, setPop] = React.useState<{ kind: "add" | "more" | "doc" | "record"; beat: number; rect: DOMRect } | null>(null);
  const openPop = (kind: "add" | "more" | "doc" | "record", beat: number, el: HTMLElement) => setPop({ kind, beat, rect: el.getBoundingClientRect() });
  const closePop = React.useCallback(() => setPop(null), []);
  const coverInputRef = React.useRef<HTMLInputElement | null>(null);
  const coverBeatRef = React.useRef<number | null>(null);

  const sectionTitleFor = (beat: number) => (sectionTitles?.[beat]?.trim() || `${t("tl.sectionWord")} ${beat + 1}`);

  const startRename = (beat: number) => {
    if (!onRenameSection) return;
    setSectionDraft(sectionTitles?.[beat] ?? "");
    setEditingSection(beat);
  };

  const commitSectionTitle = (beat: number) => {
    onRenameSection?.(beat, sectionDraft.trim());
    setEditingSection(null);
  };

  const effectiveBeatCount = beatCount ?? computeDefaultBeatCount(documents, labels);
  const beats = React.useMemo(() => Array.from({ length: effectiveBeatCount }, (_, i) => i), [effectiveBeatCount]);

  const assignedDocs = React.useMemo(() => documents.filter((d: any) => d.timelinePos != null), [documents]);

  const docsByBeat = React.useMemo(() => {
    const map = new Map<number, Document[]>();
    for (const d of assignedDocs as any[]) {
      const pos = d.timelinePos as number;
      const arr = map.get(pos) ?? [];
      arr.push(d);
      map.set(pos, arr);
    }
    for (const [k, arr] of map.entries()) {
      arr.sort((a, b) => a.title.localeCompare(b.title));
      map.set(k, arr);
    }
    return map;
  }, [assignedDocs]);

  const labelsByBeat = React.useMemo(() => {
    const map = new Map<number, TimelineEntityLabel[]>();
    for (const l of labels) {
      const arr = map.get(l.position) ?? [];
      arr.push(l);
      map.set(l.position, arr);
    }
    return map;
  }, [labels]);

  const collectionById = React.useMemo(() => {
    const m = new Map<Id, Collection>();
    for (const c of collections) m.set(c.id, c);
    return m;
  }, [collections]);

  const removeSection = async (beat: number) => {
    const ok = await appModal.confirm({
      title: t("tl.removeSectionQ"),
      message: t("tl.removeSectionMsg"),
      confirmText: t("common.remove"),
      cancelText: t("common.cancel"),
      danger: true,
    });
    if (!ok) return;
    onRemoveBeat(beat);
  };

  const onDocDragEnd = ({ active, over }: DragEndEvent) => {
    setDraggingDocId(null);
    const target = typeof over?.id === "string" && over.id.startsWith("beat:") ? Number(over.id.slice(5)) : NaN;
    if (Number.isNaN(target)) return;
    const doc = documents.find((d) => d.id === active.id);
    if (!doc || doc.timelinePos === target) return;
    onMoveDoc(doc.id, target);
  };

  // ── Pickers + menus (one shared popover at a time) ─────────────────────────
  const docPickerItems = (beat: number): PickerItem[] =>
    documents
      .filter((d) => d.timelinePos !== beat)
      .slice()
      .sort((a, b) => (a.timelinePos == null ? 0 : 1) - (b.timelinePos == null ? 0 : 1) || a.title.localeCompare(b.title))
      .map((d) => ({
        id: d.id,
        label: d.title || d.id,
        sub: (d.folderPath ?? []).join(" / ") || undefined,
        tag: d.timelinePos != null && d.timelinePos >= 0 ? t("tl.inSection", "In {s}").replace("{s}", sectionTitleFor(d.timelinePos)) : undefined,
      }));
  const recordPickerItems = (beat: number): PickerItem[] => {
    const here = new Set((labelsByBeat.get(beat) ?? []).map((l) => `${l.collectionId}::${l.entityId}`));
    return collections.flatMap((c) =>
      c.rows
        .filter((r) => !here.has(`${c.id}::${r.id}`))
        .map((r) => ({ id: `${c.id}::${r.id}`, label: entityLabel(r), sub: c.name, group: c.id, color: c.color }))
    );
  };

  const openCoverPicker = (beat: number) => {
    coverBeatRef.current = beat;
    coverInputRef.current?.click();
  };

  if (!enabled) return null;

  const popBeat = pop?.beat ?? 0;

  return (
    <div className={"timelineWrap" + (bare ? " timelineWrapBare" : "")} style={{ height: "100%", display: "flex", flexDirection: "column" }}>
      <div className="timelineHeader">
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <div className="timelineTitle">{t("term.timeline")}</div>
          <span className="infoIcon tl-help" tabIndex={0} role="button" aria-label={t("tl.infoLabel")}>
            <UiIcon name="help" size={15} />
            <span className="infoTooltip" role="tooltip">
              {lineMode ? t("tl.infoLine") : t("tl.infoSection")}
            </span>
          </span>
        </div>

        <div className="timelineHeaderRight">
          {/* Add section sits before the view toggle so the toggle stays anchored at the
              end and doesn't jump when this button shows/hides between modes. */}
          {!lineMode && (
            <button type="button" className="wm-ghost" onClick={() => onInsertBeat(effectiveBeatCount - 1)}>
              <UiIcon name="plus" size={15} />
              {t("tl.addSection")}
              <Tip label={t("tl.addSectionTitle")} align="end" />
            </button>
          )}
          {onSetStyle && (
            <div className="tl-seg" role="group" aria-label={t("term.timeline")}>
              {([
                { val: "section" as const, label: t("tl.toggleSections"), icon: "tiles" as const },
                { val: "line" as const, label: t("tl.toggleLine"), icon: "timeline" as const },
              ]).map((opt) => {
                const sel = (style ?? "section") === opt.val;
                return (
                  <button key={opt.val} type="button" className={"tl-seg-btn" + (sel ? " is-active" : "")} aria-pressed={sel} onClick={() => onSetStyle(opt.val)}>
                    <UiIcon name={opt.icon} size={14} />
                    {opt.label}
                  </button>
                );
              })}
            </div>
          )}
          {onClose && (
            <button type="button" className="wm-tool" aria-label={t("tl.closeTimeline")} onClick={onClose}>
              <UiIcon name="x" size={16} />
              <Tip label={t("tl.closeTimeline")} align="end" />
            </button>
          )}
        </div>
      </div>

      {lineMode ? (
        <LineTimeline
          documents={documents}
          collections={collections}
          lineDocs={lineDocs ?? []}
          linePins={linePins ?? []}
          onAddLineDoc={onAddLineDoc!}
          onUpdateLineDoc={onUpdateLineDoc!}
          onRemoveLineDoc={onRemoveLineDoc!}
          onAddLinePin={onAddLinePin!}
          onUpdateLinePin={onUpdateLinePin!}
          onRemoveLinePin={onRemoveLinePin!}
          onSetLineOrder={onSetLineOrder!}
          onOpenDoc={onOpenDoc}
          onSelectEntity={onSelectEntity}
        />
      ) : (
      <DndContext
        sensors={dndSensors}
        onDragStart={({ active }) => setDraggingDocId(String(active.id))}
        onDragEnd={onDocDragEnd}
        onDragCancel={() => setDraggingDocId(null)}
      >
      <div className="timelineScroller" style={{ flex: 1, minHeight: 0 }}>
        <div className="timelineGrid">
          {beats.map((beat) => {
            const beatLabels = labelsByBeat.get(beat) ?? [];
            const beatDocs = docsByBeat.get(beat) ?? [];
            const title = sectionTitleFor(beat);
            const isOpen = pop?.beat === beat;

            return (
              <TimelineSlot key={beat} beat={beat}>
                {timelineCovers[beat] && (
                  <div className="tl-cover">
                    <img src={timelineCovers[beat]} alt="" />
                    <div className="tl-cover-actions">
                      <button type="button" className="tl-cover-btn" aria-label={t("tl.replaceCover")} title={t("tl.replaceCover")} onClick={() => openCoverPicker(beat)}>
                        <UiIcon name="image" size={14} />
                      </button>
                      <button type="button" className="tl-cover-btn" aria-label={t("tl.removeCover")} title={t("tl.removeCover")} onClick={(e) => { e.stopPropagation(); onRemoveCover(beat); }}>
                        <UiIcon name="trash" size={14} />
                      </button>
                    </div>
                  </div>
                )}

                <div className="timelineSlotTop">
                  {editingSection === beat ? (
                    <input
                      autoFocus
                      className="tl-title-input"
                      value={sectionDraft}
                      placeholder={`${t("tl.sectionWord")} ${beat + 1}`}
                      onChange={(e) => setSectionDraft(e.target.value)}
                      onBlur={() => commitSectionTitle(beat)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") { e.preventDefault(); commitSectionTitle(beat); }
                        else if (e.key === "Escape") { e.preventDefault(); setEditingSection(null); }
                      }}
                    />
                  ) : (
                    <button
                      type="button"
                      className="tl-title"
                      title={onRenameSection ? t("tl.renameSection") : undefined}
                      onClick={() => startRename(beat)}
                      style={{ cursor: onRenameSection ? "text" : "default" }}
                    >
                      <span className="tl-title-text">{title}</span>
                      {onRenameSection && <UiIcon name="pencil" size={12} className="tl-title-pen" />}
                    </button>
                  )}
                  <div className={"timelineSlotActions" + (isOpen ? " is-open" : "")}>
                    <button
                      type="button"
                      className={"wm-tool tl-mini" + (isOpen && pop?.kind === "add" ? " is-active no-tip" : "")}
                      aria-label={t("tl.addTo", "Add to this section")}
                      aria-haspopup="menu"
                      onClick={(e) => openPop("add", beat, e.currentTarget)}
                    >
                      <UiIcon name="plus" size={15} />
                      <Tip label={t("tl.addTo", "Add to this section")} align="end" />
                    </button>
                    <button
                      type="button"
                      className={"wm-tool tl-mini" + (isOpen && pop?.kind === "more" ? " is-active no-tip" : "")}
                      aria-label={t("tl.sectionMenu", "Section options")}
                      aria-haspopup="menu"
                      onClick={(e) => openPop("more", beat, e.currentTarget)}
                    >
                      <UiIcon name="more" size={15} />
                      <Tip label={t("tl.sectionMenu", "Section options")} align="end" />
                    </button>
                  </div>
                </div>

                {beatLabels.length > 0 && (
                  <div className="timelineLabels">
                    {beatLabels.map((l) => {
                      const col = collectionById.get(l.collectionId);
                      const row = col?.rows.find((r) => r.id === l.entityId) ?? null;
                      const text = row ? entityLabel(row) : `${l.collectionId}:${l.entityId}`;
                      const color = col?.color ?? "var(--text-2)";
                      return (
                        <div key={l.id} className="tl-rec" title={t("tl.openRecord", "Open record")}>
                          <button type="button" className="tl-rec-open" onClick={(e) => { e.stopPropagation(); onSelectEntity(l.collectionId, l.entityId); }}>
                            <span className="tl-rec-dot" style={{ background: color }} />
                            <span className="tl-rec-name">{text}</span>
                          </button>
                          <button
                            type="button"
                            className="tl-rec-x"
                            aria-label={t("tl.removeRecordTitle")}
                            title={t("tl.removeRecordTitle")}
                            onClick={async (e) => {
                              e.stopPropagation();
                              const ok = await appModal.confirm({
                                title: t("tl.removeRecordQ"),
                                message: t("tl.removeRecordMsg"),
                                confirmText: t("common.remove"),
                                cancelText: t("common.cancel"),
                                danger: true,
                              });
                              if (!ok) return;
                              onDeleteLabel(l.id);
                            }}
                          >
                            <UiIcon name="x" size={12} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="timelineDocs">
                  {beatDocs.length === 0 && beatLabels.length === 0 ? (
                    <button type="button" className="tl-empty" onClick={(e) => openPop("doc", beat, e.currentTarget)}>
                      <UiIcon name="plus" size={14} />
                      {t("tl.emptySection", "Add or drop a document")}
                    </button>
                  ) : (
                    beatDocs.map((d) => (
                      <TimelineDocChip key={d.id} docId={d.id} title={t("tl.dragOrOpen")} onClick={() => onOpenDoc(d.id)}>
                        <UiIcon name="file" size={14} className="tl-doc-icon" />
                        <span className="tl-doc-title">{d.title}</span>
                        <button
                          type="button"
                          className="timelineDocRemove"
                          aria-label={t("tl.removeFromTimeline")}
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            onMoveDoc(d.id, -1);
                          }}
                          title={t("tl.removeFromTimeline")}
                        >
                          <UiIcon name="x" size={13} />
                        </button>
                      </TimelineDocChip>
                    ))
                  )}
                </div>
              </TimelineSlot>
            );
          })}
        </div>
      </div>
      <DragOverlay>
        {draggingDocId ? (
          <div className="timelineDocChip" style={{ cursor: "grabbing", boxShadow: "0 6px 18px rgba(0,0,0,0.25)" }}>
            <UiIcon name="file" size={14} className="tl-doc-icon" />
            <span className="tl-doc-title">{documents.find((d) => d.id === draggingDocId)?.title}</span>
          </div>
        ) : null}
      </DragOverlay>
      </DndContext>
      )}

      <input
        ref={coverInputRef}
        type="file"
        accept="image/*"
        style={{ display: "none" }}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f && coverBeatRef.current != null) onUploadCover(coverBeatRef.current, f);
          e.currentTarget.value = "";
        }}
      />

      {pop && pop.kind === "add" && (
        <Anchored rect={pop.rect} onClose={closePop} menu>
          <div className="app-menu tl-menu" role="menu" aria-label={t("tl.addTo", "Add to this section")} onKeyDown={menuKeys}>
            <button type="button" role="menuitem" className="app-menu-item" onClick={() => setPop({ ...pop, kind: "doc" })}>
              <UiIcon name="file" />
              <span className="app-menu-label">{t("tl.addDocItem", "Document…")}</span>
            </button>
            <button type="button" role="menuitem" className="app-menu-item" onClick={() => setPop({ ...pop, kind: "record" })}>
              <UiIcon name="table" />
              <span className="app-menu-label">{t("tl.addRecordItem", "Record…")}</span>
            </button>
            <button type="button" role="menuitem" className="app-menu-item" onClick={() => { closePop(); openCoverPicker(popBeat); }}>
              <UiIcon name="image" />
              <span className="app-menu-label">{timelineCovers[popBeat] ? t("tl.replaceCover") : t("tl.addCoverItem", "Cover image…")}</span>
            </button>
          </div>
        </Anchored>
      )}
      {pop && pop.kind === "more" && (
        <Anchored rect={pop.rect} onClose={closePop} menu>
          <div className="app-menu tl-menu" role="menu" aria-label={t("tl.sectionMenu", "Section options")} onKeyDown={menuKeys}>
            {onRenameSection && (
              <button type="button" role="menuitem" className="app-menu-item" onClick={() => { closePop(); startRename(popBeat); }}>
                <UiIcon name="pencil" />
                <span className="app-menu-label">{t("tl.renameSection")}</span>
              </button>
            )}
            <button type="button" role="menuitem" className="app-menu-item" onClick={() => { closePop(); onInsertBeat(popBeat); }}>
              <UiIcon name="plus" />
              <span className="app-menu-label">{t("tl.insertSectionTitle")}</span>
            </button>
            <button type="button" role="menuitem" className="app-menu-item" onClick={() => { closePop(); openCoverPicker(popBeat); }}>
              <UiIcon name="image" />
              <span className="app-menu-label">{timelineCovers[popBeat] ? t("tl.replaceCover") : t("tl.addCoverItem", "Cover image…")}</span>
            </button>
            {timelineCovers[popBeat] && (
              <button type="button" role="menuitem" className="app-menu-item" onClick={() => { closePop(); onRemoveCover(popBeat); }}>
                <UiIcon name="eyeOff" />
                <span className="app-menu-label">{t("tl.removeCover")}</span>
              </button>
            )}
            <div className="app-menu-sep" />
            <button type="button" role="menuitem" className="app-menu-item is-danger" onClick={() => { closePop(); removeSection(popBeat); }}>
              <UiIcon name="trash" />
              <span className="app-menu-label">{t("tl.removeSectionTitle")}</span>
            </button>
          </div>
        </Anchored>
      )}
      {pop && pop.kind === "doc" && (
        <Anchored rect={pop.rect} onClose={closePop}>
          <PickerPopover
            title={t("tl.pickDocTitle", "Add a document to {s}").replace("{s}", sectionTitleFor(popBeat))}
            icon="file"
            placeholder={t("wmap.searchDocs")}
            items={docPickerItems(popBeat)}
            emptyText={t("tl.noDocsYet", "No documents yet. Write one first, then add it here.")}
            noMatchText={t("wmap.noMatches")}
            footer={t("wmap.pickerFooter")}
            onPick={(it) => { onMoveDoc(it.id as Id, popBeat); closePop(); }}
            onClose={closePop}
          />
        </Anchored>
      )}
      {pop && pop.kind === "record" && (
        <Anchored rect={pop.rect} onClose={closePop}>
          <PickerPopover
            title={t("tl.pickRecordTitle", "Add a record to {s}").replace("{s}", sectionTitleFor(popBeat))}
            icon="database"
            placeholder={t("wmap.searchRecords")}
            items={recordPickerItems(popBeat)}
            filters={collections.filter((c) => c.rows.length > 0).map((c) => ({ id: c.id, label: c.name, color: c.color }))}
            allLabel={t("wmap.allTables")}
            emptyText={t("tl.noRecordsYet", "No records yet. Add some in the Database first.")}
            noMatchText={t("wmap.noMatches")}
            footer={t("wmap.pickerFooter")}
            onPick={(it) => {
              const [colId, rowId] = it.id.split("::");
              onAddEntityLabel(popBeat, colId as Id, rowId as Id);
              closePop();
            }}
            onClose={closePop}
          />
        </Anchored>
      )}
    </div>
  );
}

// Arrow keys / Home / End / Esc inside a small app-menu.
function menuKeys(e: React.KeyboardEvent<HTMLDivElement>) {
  const items = Array.from(e.currentTarget.querySelectorAll<HTMLElement>(".app-menu-item"));
  const i = items.indexOf(document.activeElement as HTMLElement);
  let next = -1;
  if (e.key === "ArrowDown") next = (i + 1) % items.length;
  else if (e.key === "ArrowUp") next = (i - 1 + items.length) % items.length;
  else if (e.key === "Home") next = 0;
  else if (e.key === "End") next = items.length - 1;
  if (next >= 0) { e.preventDefault(); items[next]?.focus(); }
}

// A popover or menu anchored to a button's on-screen rect, rendered in a portal so the
// timeline's scrolling cards (and the bottom strip on web) never clip it. It opens
// upwards when there isn't room below and lines up with the anchor's end edge when it
// would run off the side.
const Anchored: React.FC<{ rect: DOMRect; onClose: () => void; menu?: boolean; children: React.ReactNode }> = ({ rect, onClose, menu, children }) => {
  const ref = React.useRef<HTMLDivElement | null>(null);
  const need = menu ? 220 : 430;
  const up = window.innerHeight - rect.bottom < need && rect.top > window.innerHeight - rect.bottom;
  const rtl = document.documentElement.dir === "rtl";
  const width = menu ? 240 : 340;
  const end = rtl ? rect.right - width < 8 : rect.left + width > window.innerWidth - 8;
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); onClose(); } };
    window.addEventListener("keydown", onKey);
    // Menus: put the keyboard on the first row, like the top bar menus.
    if (menu) ref.current?.querySelector<HTMLElement>(".app-menu-item")?.focus();
    return () => window.removeEventListener("keydown", onKey);
  }, [menu, onClose]);
  return createPortal(
    <div
      ref={ref}
      className={"tl-anchor" + (up ? " is-up" : "") + (end ? " is-end" : "")}
      style={{ left: rect.left, top: rect.top, width: rect.width, height: rect.height }}
    >
      {menu && <div className="wm-scrim" onMouseDown={onClose} />}
      {children}
    </div>,
    document.body
  );
};

// ── Line-style (Gantt) timeline ───────────────────────────────────────────────
interface LineTimelineProps {
  documents: Document[];
  collections: Collection[];
  lineDocs: TimelineLineDoc[];
  linePins: TimelineLinePin[];
  onAddLineDoc: (docId: Id, start: number, order?: number) => void;
  onUpdateLineDoc: (docId: Id, start: number, end?: number) => void;
  onRemoveLineDoc: (docId: Id) => void;
  onAddLinePin: (collectionId: Id, entityId: Id, start: number, order?: number) => void;
  onUpdateLinePin: (id: Id, start: number, end?: number) => void;
  onRemoveLinePin: (id: Id) => void;
  onSetLineOrder: (kind: "doc" | "pin", id: Id, order: number) => void;
  onOpenDoc: (docId: Id) => void;
  onSelectEntity: (collectionId: Id, entityId: Id) => void;
}

type LineDrag = { kind: "doc" | "pin"; id: string; handle: "move" | "start" | "end"; offset: number; width: number };
type LineItem = { kind: "doc" | "pin"; id: string; label: string; color: string; start: number; end?: number; order: number; open: () => void };

function LineTimeline({
  documents,
  collections,
  lineDocs,
  linePins,
  onAddLineDoc,
  onUpdateLineDoc,
  onRemoveLineDoc,
  onAddLinePin,
  onUpdateLinePin,
  onRemoveLinePin,
  onSetLineOrder,
  onOpenDoc,
  onSelectEntity,
}: LineTimelineProps) {
  const appModal = useAppModal();
  const { t } = useLang();
  const trackRef = React.useRef<HTMLDivElement | null>(null);
  const lanesRef = React.useRef<HTMLDivElement | null>(null);
  const dragRef = React.useRef<LineDrag | null>(null);
  const didDragRef = React.useRef(false);
  const [dragging, setDragging] = React.useState(false);
  const [trackW, setTrackW] = React.useState(0);
  const [menu, setMenu] = React.useState<{ kind: "doc" | "pin"; id: string; x: number; y: number } | null>(null);

  // Placement flow, mirroring the world map: pick what to add, then click the line to
  // drop it. `armedRef` blocks a duplicate drop before React re-renders.
  const [placeMode, setPlaceMode] = React.useState<"none" | "doc" | "record">("none");
  const [pendingDocId, setPendingDocId] = React.useState("");
  const [pendingColId, setPendingColId] = React.useState("");
  const [pendingEntId, setPendingEntId] = React.useState("");
  const [cursorPct, setCursorPct] = React.useState<number | null>(null);
  const armedRef = React.useRef(false);
  const [picker, setPicker] = React.useState<"doc" | "record" | null>(null);
  const [pickerRect, setPickerRect] = React.useState<DOMRect | null>(null);
  const openPicker = (kind: "doc" | "record", el: HTMLElement) => {
    setPickerRect(el.getBoundingClientRect());
    setPicker(kind);
  };

  const clamp01 = (n: number) => Math.max(0, Math.min(100, n));
  const pctFromX = (clientX: number) => {
    const r = trackRef.current?.getBoundingClientRect();
    if (!r || r.width === 0) return 0;
    return clamp01(((clientX - r.left) / r.width) * 100);
  };

  React.useEffect(() => {
    const el = trackRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => setTrackW(entries[0].contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const collectionById = React.useMemo(() => {
    const m = new Map<Id, Collection>();
    for (const c of collections) m.set(c.id, c);
    return m;
  }, [collections]);

  const docById = React.useMemo(() => {
    const m = new Map<Id, Document>();
    for (const d of documents) m.set(d.id, d);
    return m;
  }, [documents]);

  const unplacedDocs = React.useMemo(
    () => documents.filter((d) => !lineDocs.some((ld) => ld.docId === d.id)).sort((a, b) => a.title.localeCompare(b.title)),
    [documents, lineDocs]
  );

  // One unified list so docs and records share rendering + interactions. Items are
  // stacked into vertical lanes sorted by `order` (items without one keep their
  // natural position: docs first, then pins).
  const items: LineItem[] = React.useMemo(() => {
    const out: LineItem[] = [];
    let i = 0;
    for (const ld of lineDocs) {
      const doc = docById.get(ld.docId);
      out.push({ kind: "doc", id: ld.docId, label: doc?.title || ld.docId, color: "var(--accent)", start: ld.start, end: ld.end, order: ld.order ?? i, open: () => onOpenDoc(ld.docId as Id) });
      i++;
    }
    for (const pin of linePins) {
      const col = collectionById.get(pin.collectionId);
      const row = col?.rows.find((r) => r.id === pin.entityId) ?? null;
      out.push({ kind: "pin", id: pin.id, label: row ? entityLabel(row) : pin.entityId, color: col?.color ?? "var(--text-2)", start: pin.start, end: pin.end, order: pin.order ?? i, open: () => onSelectEntity(pin.collectionId, pin.entityId) });
      i++;
    }
    out.sort((a, b) => a.order - b.order);
    return out;
  }, [lineDocs, linePins, docById, collectionById, onOpenDoc, onSelectEntity]);

  const ROW_H = 46;
  const LANE_TOP = 9; // measurement strip height (1) + its marginBottom (8)

  // Which lane index a pointer Y falls over (0..count). `exclude` drops the dragged
  // item from the count so it can settle into its own gap cleanly.
  const laneFromY = (clientY: number, exclude?: { kind: "doc" | "pin"; id: string }) => {
    const rect = lanesRef.current?.getBoundingClientRect();
    if (!rect) return 0;
    const scrollTop = lanesRef.current?.scrollTop ?? 0;
    const y = clientY - rect.top + scrollTop - LANE_TOP;
    const count = exclude ? items.filter((it) => !(it.kind === exclude.kind && it.id === exclude.id)).length : items.length;
    return Math.max(0, Math.min(count, Math.round(y / ROW_H)));
  };

  // A fractional order value that places an item at lane index `target`.
  const orderForLane = (target: number, exclude?: { kind: "doc" | "pin"; id: string }) => {
    const list = exclude ? items.filter((it) => !(it.kind === exclude.kind && it.id === exclude.id)) : items;
    if (list.length === 0) return 0;
    if (target <= 0) return list[0].order - 1;
    if (target >= list.length) return list[list.length - 1].order + 1;
    return (list[target - 1].order + list[target].order) / 2;
  };

  const updateItem = (kind: "doc" | "pin", id: string, start: number, end?: number) => {
    if (kind === "doc") onUpdateLineDoc(id as Id, start, end);
    else onUpdateLinePin(id as Id, start, end);
  };

  // Latest values for the drag listeners, so the global mousemove handler can be bound
  // once (no churn / stale closures) while always reading current data.
  const liveRef = React.useRef({ lineDocs, linePins, laneFromY, orderForLane, updateItem, onSetLineOrder });
  liveRef.current = { lineDocs, linePins, laneFromY, orderForLane, updateItem, onSetLineOrder };

  React.useEffect(() => {
    const onMove = (e: MouseEvent) => {
      const d = dragRef.current;
      if (!d) return;
      const L = liveRef.current;
      didDragRef.current = true;
      const pct = pctFromX(e.clientX);
      const item = d.kind === "doc" ? L.lineDocs.find((x) => x.docId === d.id) : L.linePins.find((x) => x.id === d.id);
      if (!item) return;
      const isPoint = item.end == null;

      // Vertical reorder: dragging the body across lanes moves it to that layer.
      if (d.handle === "move") {
        const target = L.laneFromY(e.clientY, { kind: d.kind, id: d.id });
        L.onSetLineOrder(d.kind, d.id as Id, L.orderForLane(target, { kind: d.kind, id: d.id }));
      }

      // Horizontal position
      if (isPoint) {
        L.updateItem(d.kind, d.id, pct - d.offset, undefined);
      } else if (d.handle === "move") {
        let s = pct - d.offset;
        let en = s + d.width;
        if (s < 0) { s = 0; en = d.width; }
        if (en > 100) { en = 100; s = 100 - d.width; }
        L.updateItem(d.kind, d.id, s, en);
      } else if (d.handle === "start") {
        L.updateItem(d.kind, d.id, Math.min(pct, (item.end ?? 0) - 1), item.end);
      } else {
        L.updateItem(d.kind, d.id, item.start, Math.max(pct, item.start + 1));
      }
    };
    const onUp = () => { dragRef.current = null; setDragging(false); };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, []);

  const startDrag = (
    kind: "doc" | "pin",
    id: string,
    handle: "move" | "start" | "end",
    e: React.MouseEvent,
    start: number,
    end?: number
  ) => {
    if (e.button === 2) return;
    e.preventDefault();
    e.stopPropagation();
    const pct = pctFromX(e.clientX);
    didDragRef.current = false;
    dragRef.current = { kind, id, handle, offset: pct - start, width: end != null ? end - start : 0 };
    setDragging(true);
  };

  const toggleRange = (it: LineItem) => {
    if (it.end == null) {
      const s = Math.min(it.start, 85);
      updateItem(it.kind, it.id, s, s + 15);
    } else {
      updateItem(it.kind, it.id, it.start, undefined);
    }
  };

  const removeItem = async (it: LineItem) => {
    const ok = await appModal.confirm({
      title: t("tl.removeFromLineQ"),
      message: t("tl.removeFromLineMsg"),
      confirmText: t("common.remove"),
      cancelText: t("common.cancel"),
      danger: true,
    });
    if (!ok) return;
    if (it.kind === "doc") onRemoveLineDoc(it.id as Id);
    else onRemoveLinePin(it.id as Id);
  };

  // ── Placement (pick → click the line to drop) ──────────────────────────────
  const armed =
    (placeMode === "doc" && !!pendingDocId) ||
    (placeMode === "record" && !!pendingColId && !!pendingEntId);

  const placeName =
    placeMode === "doc"
      ? docById.get(pendingDocId as Id)?.title || ""
      : (() => {
          const r = collectionById.get(pendingColId as Id)?.rows.find((x) => x.id === pendingEntId);
          return r ? entityLabel(r) : "";
        })();

  const placeColor = placeMode === "record" ? (collectionById.get(pendingColId as Id)?.color ?? "var(--accent)") : "var(--accent)";

  React.useEffect(() => { armedRef.current = armed; }, [armed]);

  const cancelPlace = () => {
    armedRef.current = false;
    setPlaceMode("none");
    setPendingDocId("");
    setPendingColId("");
    setPendingEntId("");
    setCursorPct(null);
  };

  const placeAt = (clientX: number, clientY: number) => {
    if (!armedRef.current) return;
    const pct = pctFromX(clientX);
    const order = orderForLane(laneFromY(clientY));
    armedRef.current = false;
    if (placeMode === "doc" && pendingDocId) onAddLineDoc(pendingDocId as Id, pct, order);
    else if (placeMode === "record" && pendingColId && pendingEntId) onAddLinePin(pendingColId as Id, pendingEntId as Id, pct, order);
    cancelPlace();
  };

  React.useEffect(() => {
    if (placeMode === "none" || picker) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") cancelPlace(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [placeMode, picker]);

  const ticks = [0, 25, 50, 75, 100];
  const rowH = ROW_H;
  const barTop = 20;
  const barH = 20;
  const handleW = 10;

  const rulerAndGrid = (
    <>
      {ticks.map((t) => (
        <div key={"g" + t} style={{ position: "absolute", left: `${t}%`, top: 0, bottom: 0, width: 1, background: "var(--border-2)", opacity: 0.5 }} />
      ))}
    </>
  );


  return (
    <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column", padding: "10px 16px", boxSizing: "border-box", gap: 12, userSelect: dragging ? "none" : "auto" }}>
      {/* Pick what to add, then click the line to drop it (same flow as the world map). */}
      <div className="tl-linebar">
        <button
          type="button"
          className={"wm-ghost" + (picker === "doc" || placeMode === "doc" ? " is-open" : "")}
          onClick={(e) => openPicker("doc", e.currentTarget)}
        >
          <UiIcon name="file" size={15} />
          {t("tl.addDocument")}
        </button>
        <button
          type="button"
          className={"wm-ghost" + (picker === "record" || placeMode === "record" ? " is-open" : "")}
          onClick={(e) => openPicker("record", e.currentTarget)}
        >
          <UiIcon name="table" size={15} />
          {t("tl.addRecordLine")}
        </button>
        {armed && (
          <div className="tl-placing" role="status">
            <UiIcon name={placeMode === "doc" ? "file" : "table"} size={15} style={{ color: placeColor }} />
            <b>{placeName}</b>
            <span>{t("tl.clickLineWhere", "Click the line where it goes")}</span>
            <button type="button" className="wm-ghost" onClick={(e) => openPicker(placeMode === "doc" ? "doc" : "record", e.currentTarget)}>{t("wmap.changePick")}</button>
            <button type="button" className="wm-ghost" onClick={cancelPlace}>
              {t("common.cancel")} <kbd>Esc</kbd>
            </button>
          </div>
        )}
      </div>

      {picker && pickerRect && (
        <Anchored rect={pickerRect} onClose={() => setPicker(null)}>
          {picker === "doc" ? (
            <PickerPopover
              title={t("tl.placeDocTitle", "Put a document on the line")}
              icon="file"
              placeholder={t("wmap.searchDocs")}
              items={unplacedDocs.map((d) => ({ id: d.id, label: d.title || d.id, sub: (d.folderPath ?? []).join(" / ") || undefined }))}
              emptyText={documents.length ? t("tl.allDocsAdded") : t("tl.noDocsYet", "No documents yet. Write one first, then add it here.")}
              noMatchText={t("wmap.noMatches")}
              footer={t("wmap.pickerFooter")}
              onPick={(it) => { setPicker(null); armedRef.current = true; setPendingColId(""); setPendingEntId(""); setPendingDocId(it.id); setPlaceMode("doc"); }}
              onClose={() => setPicker(null)}
            />
          ) : (
            <PickerPopover
              title={t("tl.placeRecordTitle", "Put a record on the line")}
              icon="database"
              placeholder={t("wmap.searchRecords")}
              items={collections.flatMap((c) => c.rows.map((r) => ({
                id: `${c.id}::${r.id}`,
                label: entityLabel(r),
                sub: c.name,
                group: c.id,
                color: c.color,
                tag: linePins.some((p) => p.collectionId === c.id && p.entityId === r.id) ? t("tl.onLineTag", "On the line") : undefined,
              })))}
              filters={collections.filter((c) => c.rows.length > 0).map((c) => ({ id: c.id, label: c.name, color: c.color }))}
              allLabel={t("wmap.allTables")}
              emptyText={t("tl.noRecordsYet", "No records yet. Add some in the Database first.")}
              noMatchText={t("wmap.noMatches")}
              footer={t("wmap.pickerFooter")}
              onPick={(it) => {
                const [colId, rowId] = it.id.split("::");
                setPicker(null);
                armedRef.current = true;
                setPendingDocId("");
                setPendingColId(colId);
                setPendingEntId(rowId);
                setPlaceMode("record");
              }}
              onClose={() => setPicker(null)}
            />
          )}
        </Anchored>
      )}

      {/* Scrollable lanes */}
      <div
        ref={lanesRef}
        style={{ flex: 1, minHeight: 0, overflowY: "auto", position: "relative", cursor: armed ? "crosshair" : undefined }}
        onMouseMove={armed ? (e) => setCursorPct(pctFromX(e.clientX)) : undefined}
        onMouseLeave={armed ? () => setCursorPct(null) : undefined}
        onClick={armed ? (e) => placeAt(e.clientX, e.clientY) : undefined}
      >
        {/* Measurement strip (maps pointer X → %); no visible scale numbers. */}
        <div ref={trackRef} style={{ position: "relative", height: 1, marginBottom: 8 }} />

        {/* Placement guide line following the cursor */}
        {armed && cursorPct != null && (
          <div style={{ position: "absolute", left: `${cursorPct}%`, top: 0, bottom: 0, width: 2, background: "var(--accent)", opacity: 0.8, pointerEvents: "none", zIndex: 5 }} />
        )}

        {items.length === 0 && !armed && (
          <button type="button" className="tl-empty" onClick={(e) => openPicker("doc", e.currentTarget)}>
            <UiIcon name="file" size={15} />
            {t("tl.lineEmpty")}
          </button>
        )}

        {items.map((it) => {
          const isSpan = it.end != null;
          const pxW = isSpan ? ((it.end! - it.start) / 100) * trackW : 0;
          const labelOutside = isSpan && pxW < 64; // too narrow to read text inside
          const solid = it.kind === "doc";
          const onCtx = (e: React.MouseEvent) => { e.preventDefault(); e.stopPropagation(); setMenu({ kind: it.kind, id: it.id, x: e.clientX, y: e.clientY }); };
          return (
            <div key={it.kind + it.id} style={{ position: "relative", height: rowH, pointerEvents: armed ? "none" : undefined }}>
              {rulerAndGrid}

              {/* Caption shown above the bar when it's too narrow to fit the text inside. */}
              {isSpan && labelOutside && (
                <div style={{ position: "absolute", left: `${it.start}%`, top: 0, fontSize: 11, fontWeight: 700, color: it.color, whiteSpace: "nowrap", pointerEvents: "none", maxWidth: "60%", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {it.label}
                </div>
              )}

              {isSpan ? (
                <div
                  onMouseDown={(e) => { if (e.button === 2) { e.preventDefault(); return; } startDrag(it.kind, it.id, "move", e, it.start, it.end); }}
                  onClick={() => { if (!didDragRef.current) it.open(); }}
                  onContextMenu={onCtx}
                  title={`${it.label} · ${t("tl.dragMoveResize")}`}
                  style={{
                    position: "absolute",
                    left: `${it.start}%`,
                    width: `${Math.max(it.end! - it.start, 0)}%`,
                    minWidth: 6,
                    top: barTop,
                    height: barH,
                    userSelect: "none",
                    WebkitUserSelect: "none",
                    background: solid ? it.color : `color-mix(in srgb, ${it.color} 32%, transparent)`,
                    border: solid ? "none" : `2px solid ${it.color}`,
                    color: solid ? "#fff" : it.color,
                    borderRadius: solid ? 7 : 999,
                    display: "flex",
                    alignItems: "center",
                    padding: "0 10px",
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: "grab",
                    boxShadow: solid ? "0 1px 4px rgba(0,0,0,0.3)" : "none",
                    overflow: "hidden",
                    whiteSpace: "nowrap",
                    boxSizing: "border-box",
                  }}
                >
                  <div onMouseDown={(e) => startDrag(it.kind, it.id, "start", e, it.start, it.end)} style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: handleW, cursor: "ew-resize" }} />
                  {!labelOutside && <span style={{ overflow: "hidden", textOverflow: "ellipsis", pointerEvents: "none" }}>{it.label}</span>}
                  <div onMouseDown={(e) => startDrag(it.kind, it.id, "end", e, it.start, it.end)} style={{ position: "absolute", right: 0, top: 0, bottom: 0, width: handleW, cursor: "ew-resize" }} />
                </div>
              ) : (
                <div style={{ position: "absolute", left: `${it.start}%`, top: 0, bottom: 0, display: "flex", alignItems: "center", gap: 6, userSelect: "none", WebkitUserSelect: "none" }}>
                  {/* marginLeft:-8 centers the 16px diamond exactly on the placed position. */}
                  <div
                    onMouseDown={(e) => { if (e.button === 2) { e.preventDefault(); return; } startDrag(it.kind, it.id, "move", e, it.start); }}
                    onClick={() => { if (!didDragRef.current) it.open(); }}
                    onContextMenu={onCtx}
                    title={`${it.label} · ${t("tl.dragMove")}`}
                    style={{ width: 16, height: 16, marginLeft: -8, background: it.color, transform: "rotate(45deg)", borderRadius: 3, border: "2px solid var(--bg-surface)", cursor: "grab", flexShrink: 0, boxShadow: "0 1px 3px rgba(0,0,0,0.4)" }}
                  />
                  <span onContextMenu={onCtx} style={{ fontSize: 12, fontWeight: 700, color: it.color, whiteSpace: "nowrap" }}>{it.label}</span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Right-click menu */}
      {menu && (() => {
        const it = items.find((x) => x.kind === menu.kind && x.id === menu.id);
        if (!it) return null;
        const MW = 220, MH = 130;
        const left = Math.min(menu.x, window.innerWidth - MW - 8);
        const top = Math.min(menu.y, window.innerHeight - MH - 8);
        return createPortal(
          <>
            <div className="wm-scrim" style={{ zIndex: 300 }} onMouseDown={() => setMenu(null)} onContextMenu={(e) => { e.preventDefault(); setMenu(null); }} />
            <div className="app-menu" role="menu" style={{ position: "fixed", left, top, width: MW, zIndex: 301 }} onKeyDown={(e) => { if (e.key === "Escape") setMenu(null); else menuKeys(e); }}>
              <button type="button" role="menuitem" className="app-menu-item" autoFocus onClick={() => { setMenu(null); it.open(); }}>
                <UiIcon name={it.kind === "doc" ? "file" : "table"} />
                <span className="app-menu-label">{t("tl.openItem", "Open")}</span>
              </button>
              <button type="button" role="menuitem" className="app-menu-item" onClick={() => { toggleRange(it); setMenu(null); }}>
                <UiIcon name="timeline" />
                <span className="app-menu-label">{it.end == null ? t("tl.allowRange") : t("tl.turnOffRange")}</span>
              </button>
              <div className="app-menu-sep" />
              <button type="button" role="menuitem" className="app-menu-item is-danger" onClick={() => { const x = it; setMenu(null); removeItem(x); }}>
                <UiIcon name="trash" />
                <span className="app-menu-label">{t("tl.removeFromLine")}</span>
              </button>
            </div>
          </>,
          document.body
        );
      })()}
    </div>
  );
}
