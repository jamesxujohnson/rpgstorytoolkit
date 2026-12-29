import React, { useMemo, useRef, useState, useEffect, useCallback } from "react";
import { useLang } from "./i18n";
import { trackFeature } from "./analytics";
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type {
  Dataset,
  DatasetEntry,
  DatasetResult,
  DatasetFieldDef,
  DatasetFieldType,
  Collection,
  CollectionRow,
  CollectionField,
  Id,
} from "./types";
import {
  MAX_DATASET_FIELDS,
  makeDatasetFieldId,
  makeUniqueDatasetFieldId,
  buildDefaultFieldValues,
  ensureFieldValues,
} from "./datasetFields";
import { buildDatasetFile, fieldLevelValue } from "./dialogueExport";
import { ToolbarSelect } from "./TableToolbar";
import LinkedTextField, { type LinkableRecord } from "./editor/LinkedTextField";
import { toSlug } from "./platform/slugify";
import { UiIcon, type UiIconName } from "./appMenu";
import {
  groupBlocks,
  groupSections,
  defaultGroupDepth,
  entryMatches,
  nextBlockFields,
  speakerColor,
  speakerKey,
  sameAsAbove,
  type ConditionBlock,
} from "./conditionView";
import type { Project } from "./types";

// The conditions editor (UI "Conditions"; Dialogue is one). Two views of the same entries:
//  - Script: lines under their speaker in blocks (consecutive entries with the same speaker and
//    field values), blocks under headings made of the first fields ("Act 1 › Stage 2"), with an
//    outline to jump around. Enter starts the next line, Backspace in an empty line removes it.
//  - Grid: one row per entry, a column per field, the result last; repeated values are dimmed.
// Fields live in a popover and the engine JSON in a side drawer. Styles: `cv-*` in index.css.

type Props = {
  dataset: Dataset;
  collections: Collection[];
  onChange: (next: Dataset) => void;
  onRename: () => void;
  onDelete: () => void;
  getRowLabel: (row: CollectionRow) => string;
  reveal?: { entryId: Id } | null; // a line the search box just opened
};

type ViewMode = "script" | "grid";

const newEntryId = () => `de_${Date.now()}_${Math.random().toString(16).slice(2)}`;

// CollectionField type -> the value type used when coupling a result to a column.
const columnValueType = (t: CollectionField["type"] | undefined): DatasetFieldType =>
  t === "number" ? "number" : t === "bool" ? "bool" : "string";

const readLocal = (key: string): string | null => {
  try { return localStorage.getItem(key); } catch { return null; }
};
const writeLocal = (key: string, v: string) => {
  try { localStorage.setItem(key, v); } catch { /* ignore */ }
};

// Closes a popover on an outside click or Escape.
function useDismiss(ref: React.RefObject<HTMLElement | null>, open: boolean, close: () => void) {
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [ref, open, close]);
}

const IconBtn: React.FC<{ icon: UiIconName; title: string; onClick: () => void; active?: boolean; danger?: boolean; size?: number }> = ({ icon, title, onClick, active, danger, size = 15 }) => (
  <button type="button" className={`cv-icon${active ? " is-on" : ""}${danger ? " is-danger" : ""}`} onClick={onClick} title={title} aria-label={title}>
    <UiIcon name={icon} size={size} />
  </button>
);

// A value editor whose control follows the value type.
const TypedValueInput: React.FC<{
  type: DatasetFieldType;
  value: string | number;
  onChange: (v: string | number) => void;
  className?: string;
  ariaLabel?: string;
  width?: number;
}> = ({ type, value, onChange, className = "cv-input", ariaLabel, width }) => {
  if (type === "bool") {
    return (
      <input
        type="checkbox"
        aria-label={ariaLabel}
        checked={value === "true" || value === 1}
        onChange={(e) => onChange(e.target.checked ? "true" : "false")}
        className="cv-check"
      />
    );
  }
  if (type === "number") {
    return (
      <input
        type="number"
        aria-label={ariaLabel}
        className={className}
        value={Number(value) || 0}
        onChange={(e) => onChange(Number(e.target.value) || 0)}
        style={{ width: width ?? 64 }}
      />
    );
  }
  return (
    <input
      type="text"
      aria-label={ariaLabel}
      className={className}
      value={String(value ?? "")}
      onChange={(e) => onChange(e.target.value)}
      style={{ width: width ?? 140 }}
    />
  );
};

// Drag-and-drop wrapper: renders its child with the sortable ref, style and the handle's props.
type SortRender = (p: {
  setNodeRef: (el: HTMLElement | null) => void;
  style: React.CSSProperties;
  handle: React.ReactNode;
  dragging: boolean;
}) => React.ReactNode;
const Sortable: React.FC<{ id: Id; children: SortRender }> = ({ id, children }) => {
  const { t } = useLang();
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id });
  const handle = (
    <button type="button" ref={setActivatorNodeRef} {...attributes} {...listeners} className="cv-grip" title={t("common.dragReorder")} aria-label={t("common.dragReorder")}>
      <UiIcon name="grip" size={14} />
    </button>
  );
  return (
    <>
      {children({
        setNodeRef,
        handle,
        dragging: isDragging,
        style: {
          transform: CSS.Transform.toString(transform),
          transition,
          position: "relative",
          zIndex: isDragging ? 2 : undefined,
          opacity: isDragging ? 0.85 : undefined,
        },
      })}
    </>
  );
};

const DatasetView: React.FC<Props> = ({ dataset, collections, onChange, onRename, onDelete, getRowLabel, reveal }) => {
  const { t } = useLang();
  const fieldDefs = useMemo(() => dataset.fieldDefs ?? [], [dataset.fieldDefs]);

  // Width decides whether the outline and the JSON drawer fit beside the lines.
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [viewWidth, setViewWidth] = useState(0);
  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => setViewWidth(entries[0].contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // ---- Per-device view prefs --------------------------------------------------
  const [viewMode, setViewModeState] = useState<ViewMode>(() => (readLocal("evenstory_cond_view") === "grid" ? "grid" : "script"));
  const setViewMode = (m: ViewMode) => { trackFeature("condition_view", { mode: m }); setViewModeState(m); writeLocal("evenstory_cond_view", m); };
  const [jsonOpen, setJsonOpenState] = useState<boolean>(() => readLocal("evenstory_cond_json") === "1");
  const setJsonOpen = (v: boolean) => { setJsonOpenState(v); writeLocal("evenstory_cond_json", v ? "1" : "0"); };
  const groupKeyLs = `evenstory_cond_group_${dataset.id}`;
  const readDepth = useCallback(() => {
    const raw = readLocal(groupKeyLs);
    return raw == null ? defaultGroupDepth(fieldDefs) : Math.max(0, Number(raw) || 0);
  }, [groupKeyLs, fieldDefs]);
  const [groupDepthPref, setGroupDepthPref] = useState<number>(readDepth);
  useEffect(() => { setGroupDepthPref(readDepth()); }, [dataset.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const groupDepth = Math.min(groupDepthPref, fieldDefs.length, 3);
  const setGroupDepth = (d: number) => { setGroupDepthPref(d); writeLocal(groupKeyLs, String(d)); };

  // ---- Transient UI state -----------------------------------------------------
  const [query, setQuery] = useState("");
  const [speaker, setSpeaker] = useState(""); // speakerKey filter, "" = all
  const [editingBlock, setEditingBlock] = useState<Id | null>(null); // head entry id of the block being edited
  const [openEntry, setOpenEntry] = useState<Id | null>(null); // one line's own speaker / conditions
  const [lineMenu, setLineMenu] = useState<Id | null>(null);
  const [focusId, setFocusId] = useState<Id | null>(null); // a new line to focus once mounted
  const [fieldsOpen, setFieldsOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const fieldsRef = useRef<HTMLDivElement | null>(null);
  const moreRef = useRef<HTMLDivElement | null>(null);
  const lineMenuRef = useRef<HTMLDivElement | null>(null);
  useDismiss(fieldsRef, fieldsOpen, useCallback(() => setFieldsOpen(false), []));
  useDismiss(moreRef, moreOpen, useCallback(() => setMoreOpen(false), []));
  useDismiss(lineMenuRef, !!lineMenu, useCallback(() => setLineMenu(null), []));
  useEffect(() => {
    setQuery(""); setSpeaker(""); setEditingBlock(null); setOpenEntry(null); setLineMenu(null);
  }, [dataset.id]);
  // A search result: drop the filters so its line is on screen (App scrolls to it).
  useEffect(() => {
    if (reveal && dataset.entries.some((e) => e.id === reveal.entryId)) { setQuery(""); setSpeaker(""); }
  }, [reveal]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!focusId) return;
    const h = window.setTimeout(() => setFocusId(null), 400);
    return () => window.clearTimeout(h);
  }, [focusId]);

  // ---- Lookups ----------------------------------------------------------------
  const linkableRecords = useMemo<LinkableRecord[]>(
    () =>
      collections.flatMap((c) =>
        c.rows.map((row) => ({
          collectionId: c.id,
          collectionName: c.name,
          color: c.color,
          entityId: row.id,
          displayId: String(row.values["id"] ?? ""),
          label: getRowLabel(row),
        }))
      ),
    [collections, getRowLabel]
  );
  const subjectRow = (e: DatasetEntry) =>
    collections.find((c) => c.id === e.subjectCollectionId)?.rows.find((r) => r.id === e.subjectEntityId);
  const speakerName = (e: DatasetEntry) => {
    const row = subjectRow(e);
    return row ? getRowLabel(row) : "";
  };
  const recordLabel = (def: DatasetFieldDef, raw: string | number | undefined) => {
    const row = collections.find((c) => c.id === def.collectionId)?.rows.find((r) => r.id === raw);
    return row ? getRowLabel(row) : raw ? fieldLevelValue(collections, def, raw) : "—";
  };
  const fmtValue = (def: DatasetFieldDef, v: string | number | undefined) =>
    def.type === "record" ? recordLabel(def, v) : def.type === "bool" ? (v === "true" ? t("cond.yes") : t("cond.no")) : String(v ?? "");

  // Live preview of the engine-readable JSON this condition exports.
  const engineJson = useMemo(() => {
    if (!jsonOpen) return "";
    try {
      const proj = { collections } as unknown as Project;
      return JSON.stringify(buildDatasetFile(proj, dataset), null, 2);
    } catch {
      return "{}";
    }
  }, [dataset, collections, jsonOpen]);

  // ---- What is shown ----------------------------------------------------------
  const filtering = !!query.trim() || !!speaker;
  const visible = useMemo(
    () => (filtering ? dataset.entries.filter((e) => entryMatches(e, query, speaker, speakerName(e))) : dataset.entries),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dataset.entries, query, speaker, filtering, collections]
  );
  const blocks = useMemo(() => groupBlocks(visible, fieldDefs), [visible, fieldDefs]);
  const sections = useMemo(() => groupSections(blocks, fieldDefs, groupDepth), [blocks, fieldDefs, groupDepth]);
  const speakers = useMemo(() => {
    const m = new Map<string, { key: string; entry: DatasetEntry; n: number }>();
    for (const e of dataset.entries) {
      const k = speakerKey(e);
      if (!k) continue;
      const cur = m.get(k);
      if (cur) cur.n++;
      else m.set(k, { key: k, entry: e, n: 1 });
    }
    return [...m.values()];
  }, [dataset.entries]);

  // ---- Field-def editing ------------------------------------------------------
  const setFieldDefs = (defs: DatasetFieldDef[]) => {
    const entries = dataset.entries.map((e) => ({ ...e, fields: ensureFieldValues(defs, e.fields) }));
    onChange({ ...dataset, fieldDefs: defs, entries });
  };
  const addField = () => {
    if (fieldDefs.length >= MAX_DATASET_FIELDS) return;
    const used = new Set(fieldDefs.map((d) => d.id));
    const id = makeUniqueDatasetFieldId(makeDatasetFieldId("New Field"), used);
    setFieldDefs([...fieldDefs, { id, label: "New Field", type: "number", defaultValue: 1 }]);
  };
  const updateField = (idx: number, patch: Partial<DatasetFieldDef>) =>
    setFieldDefs(fieldDefs.map((d, i) => (i === idx ? { ...d, ...patch } : d)));
  const removeField = (idx: number) => setFieldDefs(fieldDefs.filter((_, i) => i !== idx));

  // ---- Entry editing ----------------------------------------------------------
  const blankText: DatasetResult = { kind: "text", value: "" };
  const subjectOf = (e: DatasetEntry | undefined) =>
    e?.subjectCollectionId ? { subjectCollectionId: e.subjectCollectionId, subjectEntityId: e.subjectEntityId } : {};
  const insertAt = (at: number, entry: DatasetEntry) => {
    const entries = [...dataset.entries];
    entries.splice(at, 0, entry);
    onChange({ ...dataset, entries });
    setFocusId(entry.id);
  };

  // Grid "Add row" / first line: carries on from the last entry (same speaker and values).
  const addEntry = () => {
    const last = dataset.entries[dataset.entries.length - 1];
    insertAt(dataset.entries.length, {
      id: newEntryId(),
      ...subjectOf(last),
      fields: last ? ensureFieldValues(fieldDefs, { ...last.fields }) : buildDefaultFieldValues(fieldDefs),
      result: blankText,
    });
  };
  // Script "New block": same speaker, the last number field + 1, and its header open for editing.
  const addBlock = () => {
    const last = dataset.entries[dataset.entries.length - 1];
    const id = newEntryId();
    insertAt(dataset.entries.length, {
      id,
      ...subjectOf(last),
      fields: last ? nextBlockFields(fieldDefs, ensureFieldValues(fieldDefs, { ...last.fields })) : buildDefaultFieldValues(fieldDefs),
      result: blankText,
    });
    setEditingBlock(id);
    setQuery(""); setSpeaker("");
  };
  // Another line right after `afterId`, with its speaker and values (Enter in a line, "+ Add a line").
  const addLineAfter = (afterId: Id) => {
    const i = dataset.entries.findIndex((e) => e.id === afterId);
    if (i < 0) return;
    const src = dataset.entries[i];
    insertAt(i + 1, { id: newEntryId(), ...subjectOf(src), fields: { ...src.fields }, result: blankText });
  };
  const updateBlock = (block: ConditionBlock, patch: Partial<DatasetEntry>) => {
    const ids = new Set(block.entries.map((e) => e.id));
    onChange({ ...dataset, entries: dataset.entries.map((e) => (ids.has(e.id) ? { ...e, ...patch } : e)) });
  };
  const deleteBlock = (block: ConditionBlock) => {
    const ids = new Set(block.entries.map((e) => e.id));
    onChange({ ...dataset, entries: dataset.entries.filter((e) => !ids.has(e.id)) });
    setEditingBlock(null);
  };
  const updateEntry = (id: Id, patch: Partial<DatasetEntry>) =>
    onChange({ ...dataset, entries: dataset.entries.map((e) => (e.id === id ? { ...e, ...patch } : e)) });
  const removeEntry = (id: Id) => {
    onChange({ ...dataset, entries: dataset.entries.filter((e) => e.id !== id) });
    setLineMenu(null);
  };
  // Backspace in an empty line: remove it and continue in the line above (same block only).
  const removeEmptyLine = (block: ConditionBlock, id: Id) => {
    const idx = block.entries.findIndex((e) => e.id === id);
    if (block.entries.length < 2 || idx < 0) return;
    const prev = block.entries[idx === 0 ? 1 : idx - 1];
    onChange({ ...dataset, entries: dataset.entries.filter((e) => e.id !== id) });
    setFocusId(prev.id);
  };

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );
  // Reordering entries reorders the engine file too (buildDatasetFile keeps array order).
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const from = dataset.entries.findIndex((e) => e.id === active.id);
    const to = dataset.entries.findIndex((e) => e.id === over.id);
    if (from < 0 || to < 0) return;
    onChange({ ...dataset, entries: arrayMove(dataset.entries, from, to) });
  };

  const changeResultKind = (entry: DatasetEntry, kind: DatasetResult["kind"]) => {
    if (entry.result.kind === kind) return;
    let result: DatasetResult;
    if (kind === "text") result = { kind: "text", value: "" };
    else if (kind === "value") result = { kind: "value", valueType: "string", value: "" };
    else result = { kind: "column", collectionId: "", entityId: "", fieldId: "", value: "" };
    updateEntry(entry.id, { result });
  };

  // ---- Small editors ----------------------------------------------------------
  // Speaker: one select, records grouped by table.
  const renderSpeakerSelect = (e: DatasetEntry, set: (patch: Partial<DatasetEntry>) => void, className = "cv-select") => (
    <select
      className={`themed-select ${className}`}
      aria-label={t("cond.speaker")}
      value={speakerKey(e)}
      onChange={(ev) => {
        const [c, r] = ev.target.value.split("|");
        set(c && r ? { subjectCollectionId: c, subjectEntityId: r } : { subjectCollectionId: undefined, subjectEntityId: undefined });
      }}
    >
      <option value="">{t("cond.noSpeaker")}</option>
      {collections.filter((c) => c.rows.length).map((c) => (
        <optgroup key={c.id} label={c.name}>
          {c.rows.map((row) => (
            <option key={row.id} value={`${c.id}|${row.id}`}>{getRowLabel(row)}</option>
          ))}
        </optgroup>
      ))}
    </select>
  );

  const renderFieldInput = (def: DatasetFieldDef, e: DatasetEntry, set: (fields: DatasetEntry["fields"]) => void, className = "cv-input") =>
    def.type === "record" ? (
      <select
        className={`themed-select ${className === "cv-input" ? "cv-select" : className}`}
        aria-label={def.label}
        value={String(e.fields?.[def.id] ?? "")}
        onChange={(ev) => set({ ...e.fields, [def.id]: ev.target.value })}
      >
        <option value="">{t("cond.phRecord")}</option>
        {(collections.find((c) => c.id === def.collectionId)?.rows ?? []).map((row) => (
          <option key={row.id} value={row.id}>{getRowLabel(row)}</option>
        ))}
      </select>
    ) : (
      <TypedValueInput
        type={def.type}
        ariaLabel={def.label}
        className={className}
        value={e.fields?.[def.id] ?? (def.type === "number" ? 1 : def.type === "bool" ? "false" : "")}
        width={def.type === "number" ? 58 : 110}
        onChange={(v) => set({ ...e.fields, [def.id]: v })}
      />
    );

  // Speaker + every field, labelled (block header editor, one line's own conditions).
  const renderConditionsEditor = (e: DatasetEntry, setSubject: (p: Partial<DatasetEntry>) => void, setFields: (f: DatasetEntry["fields"]) => void) => (
    <div className="cv-cond-editor">
      <label className="cv-labelled">
        <span>{t("cond.speaker")}</span>
        {renderSpeakerSelect(e, setSubject)}
      </label>
      {fieldDefs.map((def) => (
        <label key={def.id} className="cv-labelled">
          <span>{def.label}</span>
          {renderFieldInput(def, e, setFields)}
        </label>
      ))}
    </div>
  );

  const renderResult = (entry: DatasetEntry, block: ConditionBlock | null) => {
    const r = entry.result;
    if (r.kind === "text") {
      return (
        <LinkedTextField
          key={entry.id}
          fieldKey={entry.id}
          value={r.value}
          richValue={r.richValue}
          records={linkableRecords}
          autoFocus={focusId === entry.id}
          onEnter={() => addLineAfter(entry.id)}
          onBackspaceEmpty={block ? () => removeEmptyLine(block, entry.id) : undefined}
          onChange={({ value, richValue, links }) =>
            updateEntry(entry.id, { result: links.length ? { kind: "text", value, richValue, links } : { kind: "text", value } })
          }
          placeholder={t("cond.enterHint")}
          style={{ flex: 1, minWidth: 0 }}
        />
      );
    }
    if (r.kind === "value") {
      return (
        <div className="cv-result">
          <span className="cv-kind">{t("cond.tagValue")}</span>
          <select
            className="themed-select cv-select"
            aria-label={t("cond.resValue")}
            value={r.valueType}
            onChange={(e) => {
              const vt = e.target.value as DatasetFieldType;
              updateEntry(entry.id, { result: { kind: "value", valueType: vt, value: vt === "number" ? 0 : vt === "bool" ? "false" : "" } });
            }}
          >
            <option value="string">{t("cond.typeString")}</option>
            <option value="number">{t("cond.typeNumber")}</option>
            <option value="bool">{t("cond.typeBool")}</option>
          </select>
          <span className="cv-op">=</span>
          <TypedValueInput type={r.valueType} value={r.value} onChange={(v) => updateEntry(entry.id, { result: { ...r, value: v } })} />
        </div>
      );
    }
    const col = collections.find((c) => c.id === r.collectionId);
    const field = col?.schema.find((f) => f.id === r.fieldId);
    return (
      <div className="cv-result">
        <span className="cv-kind">{t("cond.tagSet")}</span>
        <select
          className="themed-select cv-select"
          aria-label={t("cond.phTable")}
          value={r.collectionId}
          onChange={(e) => updateEntry(entry.id, { result: { kind: "column", collectionId: e.target.value, entityId: "", fieldId: "", value: "" } })}
        >
          <option value="">{t("cond.phTable")}</option>
          {collections.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select
          className="themed-select cv-select"
          aria-label={t("cond.phRecord")}
          value={r.entityId}
          disabled={!col}
          onChange={(e) => updateEntry(entry.id, { result: { ...r, entityId: e.target.value } })}
        >
          <option value="">{t("cond.phRecord")}</option>
          {(col?.rows ?? []).map((row) => <option key={row.id} value={row.id}>{getRowLabel(row)}</option>)}
        </select>
        <span className="cv-op">.</span>
        <select
          className="themed-select cv-select"
          aria-label={t("cond.phColumn")}
          value={r.fieldId}
          disabled={!col}
          onChange={(e) => updateEntry(entry.id, { result: { ...r, fieldId: e.target.value, value: "" } })}
        >
          <option value="">{t("cond.phColumn")}</option>
          {(col?.schema ?? []).filter((f) => f.id !== "name").map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
        </select>
        <span className="cv-op">=</span>
        <TypedValueInput type={columnValueType(field?.type)} value={r.value} onChange={(v) => updateEntry(entry.id, { result: { ...r, value: v } })} />
      </div>
    );
  };

  // ⋯ on a line: its type, its own conditions, delete.
  const renderLineMenu = (entry: DatasetEntry) => (
    <div ref={lineMenuRef} className="app-menu cv-pop-end" role="menu">
      <div className="app-menu-heading">{t("cond.lineType")}</div>
      {([["text", t("cond.resText")], ["value", t("cond.resValue")], ["column", t("cond.resColumnLong")]] as const).map(([k, label]) => (
        <button key={k} type="button" role="menuitemradio" aria-checked={entry.result.kind === k}
          className={`app-menu-item${entry.result.kind === k ? " is-active" : ""}`}
          onClick={() => { changeResultKind(entry, k); setLineMenu(null); }}>
          <span className="app-menu-label">{label}</span>
          {entry.result.kind === k && <UiIcon name="check" size={14} />}
        </button>
      ))}
      <div className="app-menu-sep" />
      <button type="button" role="menuitem" className="app-menu-item" onClick={() => { setOpenEntry(openEntry === entry.id ? null : entry.id); setLineMenu(null); }}>
        <UiIcon name="settings" size={15} /><span className="app-menu-label">{t("cond.ownConditions")}</span>
      </button>
      <button type="button" role="menuitem" className="app-menu-item is-danger" onClick={() => removeEntry(entry.id)}>
        <UiIcon name="trash" size={15} /><span className="app-menu-label">{t("cond.deleteLine")}</span>
      </button>
    </div>
  );

  const lineActions = (entry: DatasetEntry) => (
    <div className="cv-acts" style={{ position: "relative" }}>
      <IconBtn icon="more" title={t("cond.lineMenu")} active={lineMenu === entry.id} onClick={() => setLineMenu(lineMenu === entry.id ? null : entry.id)} />
      <IconBtn icon="trash" title={t("cond.deleteLine")} danger onClick={() => removeEntry(entry.id)} />
      {lineMenu === entry.id && renderLineMenu(entry)}
    </div>
  );

  // ---- Script view ------------------------------------------------------------
  const sectionEls = useRef<Map<number, HTMLElement>>(new Map());
  const scrollToSection = (i: number) => sectionEls.current.get(i)?.scrollIntoView({ block: "start", behavior: "smooth" });

  const avatar = (e: DatasetEntry) => {
    const name = speakerName(e);
    return (
      <span className="cv-av" style={{ background: speakerColor(e.subjectEntityId) }} aria-hidden>
        {name ? Array.from(name)[0].toUpperCase() : "·"}
      </span>
    );
  };

  const renderBlock = (block: ConditionBlock) => {
    const head = block.entries[0];
    const editing = editingBlock === head.id;
    const rest = fieldDefs.slice(groupDepth);
    return (
      <div key={head.id} className={`cv-block${editing ? " is-editing" : ""}`} style={{ ["--cv-c" as string]: speakerColor(head.subjectEntityId) }}>
        <div className="cv-bh">
          {avatar(head)}
          <span className="cv-name">{speakerName(head) || t("cond.noSpeaker")}</span>
          <span className="cv-when">
            {rest.map((def) => {
              const v = head.fields?.[def.id];
              if (def.type === "bool") return v === "true" ? <span key={def.id} className="cv-flag">✓ {def.label}</span> : null;
              return <span key={def.id} className="cv-wv">{def.label} <b>{fmtValue(def, v)}</b></span>;
            })}
          </span>
          <div className="cv-acts cv-acts-block">
            <IconBtn icon="plus" title={t("cond.addLine")} onClick={() => addLineAfter(block.entries[block.entries.length - 1].id)} />
            <IconBtn icon={editing ? "check" : "pencil"} active={editing} title={editing ? t("cond.doneEditing") : t("cond.editBlockShort")} onClick={() => setEditingBlock(editing ? null : head.id)} />
          </div>
        </div>
        {editing && (
          <div className="cv-block-editor">
            {renderConditionsEditor(head, (p) => updateBlock(block, p), (fields) => updateBlock(block, { fields }))}
            <div className="cv-block-editor-foot">
              <button type="button" className="cv-btn is-danger-ghost" onClick={() => deleteBlock(block)}>
                <UiIcon name="trash" size={14} /> {t("cond.deleteBlock")}
              </button>
              <span style={{ flex: 1 }} />
              <button type="button" className="cv-btn" onClick={() => setEditingBlock(null)}>{t("cond.doneEditing")}</button>
            </div>
          </div>
        )}
        <div className="cv-lines">
          {block.entries.map((entry) => (
            <Sortable key={entry.id} id={entry.id}>
              {({ setNodeRef, style, handle, dragging }) => (
                <div ref={setNodeRef} style={style} className={`cv-line${dragging ? " is-dragging" : ""}`} data-entry={entry.id}>
                  <div className="cv-line-row">
                    {handle}
                    {renderResult(entry, block)}
                    {lineActions(entry)}
                  </div>
                  {openEntry === entry.id && (
                    <div className="cv-own">
                      {renderConditionsEditor(entry, (p) => updateEntry(entry.id, p), (fields) => updateEntry(entry.id, { fields }))}
                      <IconBtn icon="x" title={t("cond.close")} onClick={() => setOpenEntry(null)} />
                    </div>
                  )}
                </div>
              )}
            </Sortable>
          ))}
        </div>
      </div>
    );
  };

  const headingLabel = (values: (string | number | undefined)[]) =>
    values.map((v, i) => `${fieldDefs[i].label} ${fmtValue(fieldDefs[i], v)}`).join(" › ");

  const scriptBody = (
    <>
      {sections.map((s, i) => (
        <section key={`${i}:${s.key}`} className="cv-section">
          {groupDepth > 0 && (
            <h3 className="cv-h" ref={(el) => { if (el) sectionEls.current.set(i, el); else sectionEls.current.delete(i); }}>
              <span>{headingLabel(s.values)}</span>
              <span className="cv-count">{t("cond.nLines").replace("{n}", String(s.lines))}</span>
            </h3>
          )}
          {s.blocks.map(renderBlock)}
        </section>
      ))}
      {!filtering && dataset.entries.length > 0 && (
        <button type="button" className="cv-newblock" onClick={addBlock} title={t("cond.newBlockTitle")}>
          <UiIcon name="plus" size={14} /> {t("cond.newBlock")}
        </button>
      )}
    </>
  );

  // Outline: headings as a small tree (a row each time a level's value changes) + speakers.
  const outline = useMemo(() => {
    const rows: { level: number; label: string; section: number; n: number }[] = [];
    let prev: (string | number | undefined)[] | null = null;
    sections.forEach((s, si) => {
      let changedAt = prev ? s.values.findIndex((v, i) => v !== prev![i]) : 0;
      if (changedAt < 0) changedAt = s.values.length - 1; // same heading again (entries out of order)
      for (let lvl = changedAt; lvl < s.values.length; lvl++) {
        rows.push({ level: lvl, label: `${fieldDefs[lvl].label} ${fmtValue(fieldDefs[lvl], s.values[lvl])}`, section: si, n: 0 });
      }
      // Count lines into every open row of this section's path.
      for (let lvl = 0; lvl < s.values.length; lvl++) {
        for (let k = rows.length - 1; k >= 0; k--) if (rows[k].level === lvl) { rows[k].n += s.lines; break; }
      }
      prev = s.values;
    });
    return rows;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sections, fieldDefs, collections]);
  const showOutline = viewMode === "script" && (viewWidth === 0 || viewWidth >= (jsonOpen ? 1100 : 780)) && (outline.length > 0 || speakers.length > 1);

  const outlineNav = showOutline && (
    <nav className="cv-nav" aria-label={t("cond.outline")}>
      {outline.length > 0 && (
        <>
          <div className="cv-nav-h">{t("cond.outline")}</div>
          {outline.map((r, i) => (
            <button key={i} type="button" className="cv-nv" style={{ paddingInlineStart: 8 + r.level * 14 }} onClick={() => scrollToSection(r.section)}>
              <span className="cv-nv-l">{r.label}</span><span className="cv-nv-n">{r.n}</span>
            </button>
          ))}
        </>
      )}
      {speakers.length > 1 && (
        <>
          <div className="cv-nav-h" style={{ marginTop: outline.length ? 14 : 0 }}>{t("cond.speakers")}</div>
          {speakers.map((s) => (
            <button key={s.key} type="button" className={`cv-nv${speaker === s.key ? " is-sel" : ""}`} aria-pressed={speaker === s.key} onClick={() => setSpeaker(speaker === s.key ? "" : s.key)}>
              {avatar(s.entry)}<span className="cv-nv-l">{speakerName(s.entry) || "—"}</span><span className="cv-nv-n">{s.n}</span>
            </button>
          ))}
        </>
      )}
    </nav>
  );

  // ---- Grid view --------------------------------------------------------------
  const gridBody = (
    <table className="cv-grid">
      <thead>
        <tr>
          <th aria-hidden />
          <th>{t("cond.speaker")}</th>
          {fieldDefs.map((d) => <th key={d.id} className={d.type === "number" || d.type === "bool" ? "is-num" : ""}>{d.label}</th>)}
          <th className="is-result">{t("cond.result")}</th>
          <th aria-hidden />
        </tr>
      </thead>
      <tbody>
        {visible.map((entry, i) => {
          const prev = visible[i - 1];
          return (
            <Sortable key={entry.id} id={entry.id}>
              {({ setNodeRef, style, handle, dragging }) => (
                <tr ref={setNodeRef as (el: HTMLTableRowElement | null) => void} style={style} className={`cv-row${dragging ? " is-dragging" : ""}`} data-entry={entry.id}>
                  <td className="cv-td-grip">{handle}</td>
                  <td className={sameAsAbove(prev, entry, "subject") ? "is-same" : ""}>
                    <div className="cv-cellspk">{avatar(entry)}{renderSpeakerSelect(entry, (p) => updateEntry(entry.id, p), "cv-cell")}</div>
                  </td>
                  {fieldDefs.map((d) => (
                    <td key={d.id} className={`${d.type === "number" || d.type === "bool" ? "is-num " : ""}${sameAsAbove(prev, entry, d.id) ? "is-same" : ""}`}>
                      {renderFieldInput(d, entry, (fields) => updateEntry(entry.id, { fields }), "cv-cell")}
                    </td>
                  ))}
                  <td className="is-result">
                    <div className="cv-cellres">{renderResult(entry, null)}</div>
                  </td>
                  <td className="cv-td-acts">{lineActions(entry)}</td>
                </tr>
              )}
            </Sortable>
          );
        })}
      </tbody>
    </table>
  );

  // ---- Layout -----------------------------------------------------------------
  const lineCount = t("cond.nLines").replace("{n}", String(visible.length));
  const showJson = jsonOpen && (viewWidth === 0 || viewWidth >= 560);

  return (
    <div ref={rootRef} className="cv-root">
      {/* Header */}
      <div className="cv-top">
        <div className="cv-title" title={dataset.name}>{dataset.name}</div>
        <IconBtn icon="pencil" title={t("cond.rename")} onClick={onRename} size={14} />
        <span style={{ flex: 1 }} />
        <div className="cv-seg" role="group" aria-label={t("cond.viewTitle")}>
          <button type="button" className={viewMode === "script" ? "is-on" : ""} aria-pressed={viewMode === "script"} onClick={() => setViewMode("script")}>
            <UiIcon name="script" size={14} /> {t("cond.viewScript")}
          </button>
          <button type="button" className={viewMode === "grid" ? "is-on" : ""} aria-pressed={viewMode === "grid"} onClick={() => setViewMode("grid")}>
            <UiIcon name="grid" size={14} /> {t("cond.viewGrid")}
          </button>
        </div>
        <div ref={fieldsRef} style={{ position: "relative" }}>
          <button type="button" className={`cv-ghost${fieldsOpen ? " is-on" : ""}`} aria-expanded={fieldsOpen} onClick={() => setFieldsOpen((v) => !v)}>
            <UiIcon name="settings" size={14} /> {t("cond.fields")} <span className="cv-count">{fieldDefs.length}</span>
          </button>
          {fieldsOpen && (
            <div className="cv-pop cv-pop-end cv-fields" role="dialog" aria-label={t("cond.fields")}>
              <div className="cv-fields-h">
                <b>{t("cond.fields")}</b><span style={{ flex: 1 }} /><span className="cv-count">{fieldDefs.length} / {MAX_DATASET_FIELDS}</span>
              </div>
              {fieldDefs.length === 0 && <div className="cv-hint">{t("cond.noFields")}</div>}
              {fieldDefs.map((def, idx) => (
                <div key={def.id} className="cv-field-row">
                  <input className="cv-input" style={{ flex: 1, minWidth: 0 }} value={def.label} placeholder={t("cond.label")} aria-label={t("cond.label")}
                    onChange={(e) => updateField(idx, { label: e.target.value })} />
                  <select className="themed-select cv-select" value={def.type} aria-label={t("cond.lineType")}
                    onChange={(e) => {
                      const type = e.target.value as DatasetFieldDef["type"];
                      updateField(idx, type === "record"
                        ? { type, collectionId: def.collectionId ?? collections[0]?.id, defaultValue: undefined }
                        : { type, collectionId: undefined, defaultValue: undefined });
                    }}>
                    <option value="number">{t("cond.typeNumber")}</option>
                    <option value="string">{t("cond.typeString")}</option>
                    <option value="bool">{t("cond.typeBool")}</option>
                    <option value="record">{t("cond.typeRecord")}</option>
                  </select>
                  {def.type === "record" && (
                    <select className="themed-select cv-select" value={def.collectionId ?? ""} title={t("cond.recordTable")} aria-label={t("cond.recordTable")}
                      onChange={(e) => updateField(idx, { collectionId: e.target.value || undefined })}>
                      <option value="">{t("cond.phTable")}</option>
                      {collections.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  )}
                  <IconBtn icon="trash" danger title={t("cond.removeField")} onClick={() => removeField(idx)} />
                </div>
              ))}
              <button type="button" className="cv-addline" disabled={fieldDefs.length >= MAX_DATASET_FIELDS}
                title={fieldDefs.length >= MAX_DATASET_FIELDS ? t("cond.maxFields") : t("cond.addFieldTitle")} onClick={addField}>
                <UiIcon name="plus" size={13} /> {t("cond.addFieldTitle")}
              </button>
              <div className="cv-hint">{t("cond.fieldsHint")}</div>
            </div>
          )}
        </div>
        <button type="button" className={`cv-ghost${jsonOpen ? " is-on" : ""}`} aria-pressed={jsonOpen} title={t("cond.jsonTitle")} onClick={() => setJsonOpen(!jsonOpen)}>
          <UiIcon name="code" size={14} /> JSON
        </button>
        <div ref={moreRef} style={{ position: "relative" }}>
          <IconBtn icon="more" title={t("cond.more")} active={moreOpen} onClick={() => setMoreOpen((v) => !v)} />
          {moreOpen && (
            <div className="app-menu cv-pop-end" role="menu">
              <button type="button" role="menuitem" className="app-menu-item" onClick={() => { setMoreOpen(false); onRename(); }}>
                <UiIcon name="pencil" size={15} /><span className="app-menu-label">{t("cond.rename")}</span>
              </button>
              <div className="app-menu-sep" />
              <button type="button" role="menuitem" className="app-menu-item is-danger" onClick={() => { setMoreOpen(false); onDelete(); }}>
                <UiIcon name="trash" size={15} /><span className="app-menu-label">{t("cond.delete")}</span>
              </button>
            </div>
          )}
        </div>
        <button type="button" className="cv-primary" onClick={viewMode === "grid" || dataset.entries.length === 0 ? addEntry : addBlock}
          title={viewMode === "grid" ? undefined : t("cond.newBlockTitle")}>
          <UiIcon name="plus" size={14} /> {viewMode === "grid" ? t("cond.addRow") : t("cond.newBlock")}
        </button>
      </div>

      {/* Search, speaker filter, grouping */}
      <div className="cv-bar">
        <label className="cv-search">
          <UiIcon name="search" size={14} />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("cond.search")} aria-label={t("cond.search")} />
          {query && <IconBtn icon="x" title={t("cond.close")} onClick={() => setQuery("")} size={13} />}
        </label>
        <ToolbarSelect
          label={t("cond.speaker")}
          testId="cond-speaker-filter"
          value={speaker}
          onChange={setSpeaker}
          options={[{ value: "", label: t("cond.allSpeakers") }, ...speakers.map((s) => ({ value: s.key, label: speakerName(s.entry) || "—" }))]}
        />
        {viewMode === "script" && fieldDefs.length > 0 && (
          <ToolbarSelect
            label={t("cond.groupBy")}
            showLabel
            testId="cond-group-by"
            value={String(groupDepth)}
            onChange={(v) => setGroupDepth(Number(v))}
            options={[
              { value: "0", label: t("cond.groupNone") },
              ...fieldDefs.slice(0, 3).map((_, i) => ({ value: String(i + 1), label: fieldDefs.slice(0, i + 1).map((d) => d.label).join(" › ") })),
            ]}
          />
        )}
        <span style={{ flex: 1 }} />
        <span className="cv-count">
          {lineCount}{viewMode === "script" && blocks.length > 0 ? ` · ${t("cond.nBlocks").replace("{n}", String(blocks.length))}` : ""}
        </span>
      </div>

      <div className="cv-split">
        {outlineNav}
        <div className={`cv-main${viewMode === "grid" ? " is-grid" : ""}`}>
          {dataset.entries.length === 0 ? (
            <div className="cv-empty">
              <div>{t("cond.noEntries")}</div>
              <button type="button" className="cv-primary" onClick={addEntry}><UiIcon name="plus" size={14} /> {t("cond.firstLine")}</button>
            </div>
          ) : visible.length === 0 ? (
            <div className="cv-empty"><div>{t("cond.noMatches")}</div></div>
          ) : (
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
              <SortableContext items={visible.map((e) => e.id)} strategy={verticalListSortingStrategy}>
                {viewMode === "grid" ? gridBody : scriptBody}
              </SortableContext>
            </DndContext>
          )}
          {viewMode === "grid" && dataset.entries.length > 0 && !filtering && (
            <button type="button" className="cv-addline" style={{ marginTop: 6 }} onClick={addEntry}>
              <UiIcon name="plus" size={13} /> {t("cond.addRow")}
            </button>
          )}
        </div>
        {showJson && (
          <aside className="cv-drawer">
            <div className="cv-drawer-h" dir="ltr">
              <b>conditions/{toSlug(dataset.name) || dataset.id}.json</b>
              <span style={{ flex: 1 }} />
              <button type="button" className="cv-ghost" onClick={() => {
                navigator.clipboard?.writeText(engineJson).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 1500); }, () => {});
              }}>
                <UiIcon name={copied ? "check" : "copy"} size={13} /> {copied ? t("cond.copied") : t("cond.copy")}
              </button>
              <IconBtn icon="x" title={t("cond.close")} onClick={() => setJsonOpen(false)} />
            </div>
            <pre dir="ltr">{engineJson}</pre>
          </aside>
        )}
      </div>
    </div>
  );
};

export default DatasetView;
