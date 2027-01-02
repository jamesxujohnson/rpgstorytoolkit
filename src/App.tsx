import React, { useEffect, useLayoutEffect, useMemo, useRef, useState, useCallback } from "react";
import { createPortal, flushSync } from "react-dom";
import { Panel, PanelGroup, PanelResizeHandle, type ImperativePanelGroupHandle } from "react-resizable-panels";
import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
  useDraggable,
  useDroppable,
  DragOverlay,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type {
  Project,
  EngineFormats,
  MapScale,
  MapFog,
  MapTextLabel,
  MapPinPatch,
  Document as Doc,
  Collection,
  CollectionRow,
  CollectionField,
  AssetFile,
  Id,
  EntityLink,
  DialogueFieldDef,
  Dataset,
  DatasetEntry,
  DatasetResult,
  DatasetFieldType,
  WorldMapDocPin,
  WorldMapLabelPin,
  WorldMapEntry,
  WorldNameCtx,
  TimelineLine,
  WikiFieldVisibility,
  AssetSpriteSettings,
} from "./types";
import StoryEditor from "./StoryEditor";
import { AssetGallery, AssetViewer, AssetStack, AssetThumb } from "./AssetViewer";
import { Modal } from "./Modal";
import { QuickOpen, type QuickItem } from "./QuickOpen";
import type { TextHit, TextTarget } from "./projectSearch";
import { LaunchChip } from "./LaunchChip";
import { AiConnectMenu } from "./AiConnectMenu";
import { lazyScreen, preloadScreens } from "./lazyScreen";
import { supabase } from "./supabaseClient";
import {
  platform,
  getVaultPath,
  pickVaultFolder,
  createVaultFolder,
  renameVaultFolder,
  moveVaultFolder,
  NOT_A_VAULT_ERROR,
  getRecentVaults,
  removeRecentVault,
  updateRecentVaultName,
  openRecentVault,
  vaultExists,
  getVaultSyncMeta,
  setVaultSyncMeta,
  getVaultSyncBase,
  setVaultSyncBase,
  writeVaultBackup,
  listVaultBackups,
  readVaultBackup,
  vaultAssetExists,
  listVaultAssetFiles,
  reconcileVaultAssets,
  readExternalEditStamp,
  readVaultProject,
  syncAgentRegistry,
  readAiPresenceFiles,
  detectVaultEngine,
  pullVaultRpgMaker,
  getRpgMakerProject,
  pickRpgMakerProject,
  unlinkRpgMakerProject,
  countRpgMakerUnclaimed,
  importFromRpgMaker,
  type RecentVault,
} from "./platform";
import { switchMainWindow, syncWindowBackground, wantedMainWindow, type MainWindowKind } from "./platform/mainWindow";
import { mergeProjects, DEVICE_VIEW_KEYS, type MergeConflict } from "./syncMerge";
import { SyncPanel, SyncToast, SyncWaysDialog, type SyncToastData, type SyncWay } from "./SyncPanel";
import { useOpenHere, type OpenHereState } from "./useOpenHere";
import { OpenHereBar, OpenNowLines } from "./OpenHereBar";
import { editingSid, placeName } from "./openHere";
import { SyncReview } from "./SyncReview";
import { addActivity, activityStorageKey, desktopSyncStamp, openReviews, readActivity, resolveReview, syncPillState, type ReviewChoice, type SyncActivity } from "./syncStatus";
import { webPlatform, loadWebAiPresence, getWebRowVersion, setWebRowVersion, fetchWebProjectRow, fetchWebRowUpdatedAt, WebProjectChangedError } from "./platform/web";
import { createSeedProject } from "./platform/seedProject";
import type { ProjectSummary } from "./platform/types";
import { openTimelineWindow } from "./platform/timelineWindow";
import { applyNativeMenu, buildNativeMenuSpec, nativeMenuKey } from "./nativeMenu";
import {
  emitTimelineState,
  onTimelineMutation,
  onTimelineStateRequest,
} from "./platform/timelineBridge";
import { openWorldMapWindow } from "./platform/worldMapWindow";
import {
  emitWorldMapState,
  onWorldMapMutation,
  onWorldMapStateRequest,
} from "./platform/worldMapBridge";
import { parseTitlePath, docVaultSegments, colVaultSegments, toSlug } from "./platform/slugify";
import { richContentToMarkdown } from "./platform/docMarkdown";
import {
  buildDatasetFile,
  datasetSubjectKey,
  fieldLevelValue,
  DIALOGUE_DATASET_ID,
} from "./dialogueExport";
import LinkedTextField, { LinkedTextPreview, type LinkableRecord, type LinkedTextChange } from "./editor/LinkedTextField";
import type { LinkEditorApi } from "./StoryEditor";
import {
  migrateDocToChips,
  reconcileDocChips,
  replaceTextInDoc,
  richContentHasChips,
  type LabelResolver,
} from "./editor/linkEngine";
import { chipModeFor } from "./editor/chipText";
import RecordPicker, { LinkPickerContext, RecordAvatar, type LinkPickerServices, type PickerAnchor } from "./editor/RecordPicker";
import { fromLinkItems, pushRecentLink, readRecentLinks, recKey, suggestForText, type PickerRecord } from "./editor/recordPickerLogic";
import {
  DEFAULT_DIALOGUE_FIELD_DEFS,
  ensureFieldValues as ensureDialogueFieldValues,
  summarizeResult,
} from "./datasetFields";
import { buildProjectArchive, readProjectArchive, collectAssetPaths, PROJECT_FILE_EXT } from "./projectTransfer";

const isDesktop = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
import { useAppModal } from "./AppModal";
import { UiIcon, Submenu, type UiIconName } from "./appMenu";
import { menuKeyNav } from "./menuKeys";
import { buildWikiSnapshot } from "./wiki/wikiSnapshot";
import { cleanAppearance, type WikiAppearance } from "./wiki/appearance";
import { WikiStatusLine, WikiStatusPill } from "./wiki/WikiStatusPill";
import { wikiStatus } from "./wiki/wikiStatus";
import { redactForWiki } from "./wiki/redact";
import { WikiVisibilityButton } from "./wiki/WikiVisibilityButton";
import { descriptionHiddenOnWiki, loadColumnSettings, visibleFields, withColumnHidden, withColumnWikiVisibility } from "./columnVisibility";
import { TableFind, TableColumnsMenu, TableColorButton, ColumnMenuButton, SortMark } from "./TableToolbar";
import { cellKindOf, cellMove, moveCellFocus, type CellMove } from "./tableCells";
import { isTablePaste, newRecordId, parseClipboardTable, planIsEmpty, planPaste, type CellChange, type PastePlan } from "./tablePaste";
import { EMPTY_TABLE_VIEW, canReorder, visibleRows, type TableViewState } from "./tableView";
import { LANGS, useLang } from "./i18n";
import { Launcher } from "./Launcher";
import { PersonaPrompt } from "./PersonaPrompt";
import { WelcomeFlow } from "./WelcomeFlow";
import { FirstStepsCard, CoachTips, FIRST_STEPS, type FirstStepId } from "./FirstSteps";
import { StartOverDialog, GuideDialog, type StartOverChoice } from "./StartOverDialog";
import type { ImportChoice, ImportTools } from "./ImportDialog";
import type { ImportItem, RawFile } from "./importFiles";
import { droppedFiles } from "./importDrop";
import type { DetectedEngine } from "./EngineFilesDialog";
import { cleanEngineFormats, resolveFormats } from "./engineFormats";
import type { RmChange, RmConflict } from "./rmDatabase";
import { writeGameFiles, type VaultFs } from "./platform/vaultFiles";
import { createStarterProject, type StarterAnswers } from "./platform/starterProject";
import { isSeedDocTitle } from "./platform/seedText";
import { FREE_DOC_LIMIT, ownDocCount } from "./planLimits";
import { getPersona, setPersona, experienceFor, type PersonaId } from "./persona";
import { track, trackFeature, trackFirstLink } from "./analytics";
import { helpArticleForEngine, type HelpAction } from "./help/helpContent";
// Screens that open on demand are their own downloads, so the editor is on screen
// sooner. Once the project is open the rest is fetched in the background
// (preloadScreens), so opening one doesn't wait and still works offline.
const Timeline = lazyScreen(() => import("./Timeline"), (m) => m.default);
const WorldMap = lazyScreen(() => import("./WorldMap"), (m) => m.default);
const DatasetView = lazyScreen(() => import("./DatasetView"), (m) => m.default);
const AssetBrowser = lazyScreen(() => import("./AssetBrowser"), (m) => m.AssetBrowser);
const ImportDialog = lazyScreen(() => import("./ImportDialog"), (m) => m.ImportDialog, { dialog: true });
const EngineFilesDialog = lazyScreen(() => import("./EngineFilesDialog"), (m) => m.EngineFilesDialog, { dialog: true });
const AiConnectDialog = lazyScreen(() => import("./AiConnectDialog"), (m) => m.AiConnectDialog, { dialog: true });
const ReferralDialog = lazyScreen(() => import("./ReferralDialog"), (m) => m.ReferralDialog, { dialog: true });
const HelpCenter = lazyScreen(() => import("./HelpCenter"), (m) => m.default, { dialog: true });
const WikiAppearanceControls = lazyScreen(() => import("./wiki/WikiAppearanceEditor"), (m) => m.WikiAppearanceControls);
const WikiPreviewOverlay = lazyScreen(() => import("./wiki/WikiAppearanceEditor"), (m) => m.WikiPreviewOverlay, { dialog: true });
const SUPPORT_EMAIL = "hello@rpgstorytoolkit.com";
import { claimPendingReferral, fetchReferralStats } from "./referral";
import { claimPendingAffiliate } from "./affiliate";

// Shown next to "Save now" in the File menu (the shortcut itself accepts Cmd or Ctrl).
const IS_MAC = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const BESIDE_KEYS = IS_MAC ? "⌘\\" : "Ctrl+\\";
// Alt is "Option" on a Mac keyboard.
const ALT_CLICK = IS_MAC ? "⌥+Click" : "Alt+Click";
const SAVE_KEYS = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? "⌘S" : "Ctrl+S";

/** =========================
 *  Colors / starter data
 *  ========================= */

const COLOR_PALETTE = [
  { value: "#4f8cff", label: "Blue" },
  { value: "#e67e22", label: "Orange" },
  { value: "#27ae60", label: "Green" },
  { value: "#9b59b6", label: "Purple" },
  { value: "#e74c3c", label: "Red" },
  { value: "#f1c40f", label: "Yellow" },
];

const getDefaultColor = (index: number): string =>
  COLOR_PALETTE[index % COLOR_PALETTE.length].value;

// Upsert the currently-open world map (legacy live fields) into project.worldMaps.
// Returns the updated maps array + the active map's id (generating one if needed).
const archiveActiveWorldMap = (p: Project): { worldMaps: WorldMapEntry[]; activeId: string } => {
  const v = p.view ?? {};
  const hasActive = !!(
    v.worldMapImagePath ||
    v.worldMapName ||
    (p.worldMapDocPins?.length ?? 0) > 0 ||
    (p.worldMapLabelPins?.length ?? 0) > 0 ||
    (p.worldMapTexts?.length ?? 0) > 0
  );
  const maps = [...(p.worldMaps ?? [])];
  let activeId = v.activeWorldMapId ?? "";
  if (hasActive) {
    if (!activeId) activeId = "wm_" + Date.now();
    const entry: WorldMapEntry = {
      id: activeId,
      collectionId: v.worldMapNameCollectionId ?? "",
      entityId: v.worldMapNameEntityId ?? "",
      name: v.worldMapName ?? "",
      imagePath: v.worldMapImagePath,
      docPins: p.worldMapDocPins ?? [],
      labelPins: p.worldMapLabelPins ?? [],
      includeInWiki: v.worldMapIncludeInWiki ?? false,
      ...(v.worldMapScale ? { scale: v.worldMapScale } : {}),
      ...(v.worldMapFog ? { fog: v.worldMapFog } : {}),
      ...((p.worldMapTexts?.length ?? 0) > 0 ? { texts: p.worldMapTexts } : {}),
    };
    const idx = maps.findIndex((m) => m.id === activeId);
    if (idx >= 0) maps[idx] = entry;
    else maps.push(entry);
  }
  return { worldMaps: maps, activeId };
};


// Desktop has no account to make, so its first-steps card leaves that step out.
const DESKTOP_FIRST_STEPS: FirstStepId[] = FIRST_STEPS.filter((s) => s !== "account");
// An untouched example project (what a brand-new guest gets): safe to replace with
// the welcome flow's own world.
const looksLikeFreshExample = (p: Project) =>
  p.documents.length <= 2 &&
  p.documents.every((d) => isSeedDocTitle(d.title)) &&
  p.collections.length <= 3 &&
  p.collections.reduce((n, c) => n + c.rows.length, 0) <= 7 &&
  p.collections.every((c) => c.rows.every((r) => !(r.assets?.length))) &&
  !(p.worldMaps?.length) && !(p as any).view?.worldMapImagePath;
// Table cells show a truncated description preview; the full text is edited in the record page.
const DESCRIPTION_PREVIEW_CHARS = 70;

// Free (non-Pro) plan: number of uploaded images allowed PER PROJECT on the web
// (across record assets, world-map images, and timeline covers) before Pro is
// required. Desktop is always unlimited. Change this single number to taste.
const FREE_PROJECT_ASSET_LIMIT = 3;

// Transparency widget (web, free tier): rough monthly running costs + current
// earnings. Edit these as the real numbers change.
// Cost breakdown as a share of the monthly break-even goal (percentages, summing
// to 100). The infra costs take ~80% (in their real proportions); the rest funds
// the solo dev. Kept as percentages rather than dollars so we don't expose exact
// figures while still being transparent about where the money goes.
// `key` maps to i18n labels under `breakEven.cost.<key>` (and `.note` when noted).
const MONTHLY_COSTS: { key: string; pct: number; color: string; noted?: boolean }[] = [
  { key: "hosting", pct: 34, color: "#4f8cff" },
  { key: "backend", pct: 43, color: "#22b07d" },
  { key: "domain", pct: 3, color: "#b070ff" },
  { key: "work", pct: 20, color: "#e8a33d", noted: true },
];
// One-off, pay-what-you-want tip (Stripe Payment Link, from $1). Shown in the quiet
// "Support development" dialog in the profile menu, after Pro. Never a popup or nag.
const TIP_URL = "https://buy.stripe.com/bJe14m2KpdpZ8PLfew2Ji01";
const MONTHLY_EARNINGS_PCT = 6; // how far Pro revenue currently gets us toward break-even

// A small "are we breaking even yet?" bar. The full width is the monthly goal
// (sum of costs, shown as faded color-coded segments); the fill is current
// earnings, going red -> green as it approaches the goal.
const BreakEvenBar: React.FC<{
  costs: { key: string; pct: number; color: string; noted?: boolean }[];
  earningsPct: number;
}> = ({ costs, earningsPct }) => {
  const { t } = useLang();
  const ratio = Math.max(0, Math.min(1, earningsPct / 100));
  const hue = Math.round(ratio * 120); // 0 = red, 120 = green
  const earnColor = `hsl(${hue}, 90%, 50%)`; // vivid red -> green

  return (
    <div style={{ marginBottom: 14, paddingBottom: 14, borderBottom: "1px solid var(--border)" }}>
      <div style={{ fontSize: 14, fontWeight: 800, marginBottom: 4 }}>
        {t("breakEven.title")}
      </div>
      <div style={{ fontSize: 12, opacity: 0.75, marginBottom: 10, lineHeight: 1.45 }}>
        {t("breakEven.subtitle")}
      </div>

      {/* Wrapper is not clipped, so the radar rings can spill past the bar */}
      <div style={{ position: "relative" }} title={`${t("breakEven.weAre")} ${earningsPct}% ${t("breakEven.towardBreakEven")}`}>
        <div
          style={{
            position: "relative",
            height: 40,
            borderRadius: 10,
            overflow: "hidden",
            border: "1px solid var(--border-2)",
            display: "flex",
          }}
        >
          {/* Cost breakdown: faded, color-coded segments summing to the goal */}
          {costs.map((c) => (
            <div
              key={c.key}
              title={`${t("breakEven.cost." + c.key)}: ${c.pct}%`}
              style={{ flexGrow: c.pct, flexBasis: 0, background: c.color, opacity: 0.4 }}
            />
          ))}
          {/* Earnings fill (vivid red -> green) */}
          <div
            style={{
              position: "absolute",
              left: 0,
              top: 0,
              bottom: 0,
              width: `${ratio * 100}%`,
              background: earnColor,
              transition: "width 700ms ease, background 700ms ease",
            }}
          />
        </div>
        {/* Radar "ping" at the leading edge of current earnings (outside the clip) */}
        {earningsPct > 0 && (
          <div
            className="breakEvenPing"
            style={{ left: `${ratio * 100}%`, top: 20, color: earnColor }}
          />
        )}
      </div>

      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 6, fontSize: 11, opacity: 0.85 }}>
        <span>{t("breakEven.reached")} <b style={{ color: earnColor }}>{earningsPct}%</b> {t("breakEven.ofTheWay")}</span>
        <span>{t("breakEven.goal")}</span>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
        {costs.map((c) => (
          <span
            key={c.key}
            title={c.noted ? t("breakEven.cost." + c.key + ".note") : `${t("breakEven.cost." + c.key)}: ${c.pct}%`}
            style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 11, opacity: 0.9 }}
          >
            <span style={{ width: 9, height: 9, borderRadius: 2, background: c.color, opacity: 0.7, flexShrink: 0 }} />
            {t("breakEven.cost." + c.key)} {c.pct}%
          </span>
        ))}
      </div>
    </div>
  );
};

const downloadJson = (filename: string, data: unknown) => {
  const jsonStr = JSON.stringify(data, null, 2);
  const blob = new Blob([jsonStr], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
};

const downloadBlob = (filename: string, blob: Blob) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
};

// Base64-encode a Blob (no data: prefix) — used to hand bytes to the Tauri
// write_file_base64 command when saving an exported archive on desktop.
const blobToBase64 = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

// Fast non-cryptographic string hash (cyrb53) for cheap change detection.
const hashString = (str: string): string => {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
};

// Serialize a project for the "unpushed changes" detector. Per-device UI prefs in
// `view` (layout mode, panel sizes, collapse state, active dataset, etc.) are NOT
// content and shouldn't flag a project as out of sync — strip them so a freshly
// created/synced project reads as clean and local UI tweaks don't nag. Everything
// content-bearing (docs, tables, conditions, world maps, timeline, wiki, …) stays.
const syncContentString = (p: Project): string => {
  const { view, ...rest } = p as any;
  let v = view;
  if (view && typeof view === "object") {
    v = { ...view };
    for (const k of DEVICE_VIEW_KEYS) delete (v as any)[k];
  }
  return JSON.stringify({ ...rest, view: v });
};

// Compress/resize an image for WEB storage only (cuts Supabase storage + egress).
// Keeps the original filename, never enlarges, skips non-raster/animated formats,
// and falls back to the original on any failure. Not used for desktop vaults or
// sync (so full-res originals are preserved and round-trip intact).
const compressImageForWeb = async (file: File, maxDim = 2048, quality = 0.85): Promise<File> => {
  if (!file.type.startsWith("image/")) return file;
  if (file.type === "image/gif" || file.type === "image/svg+xml") return file;
  try {
    const bitmap = await createImageBitmap(file);
    const longest = Math.max(bitmap.width, bitmap.height);
    const scale = Math.min(1, maxDim / longest);
    // Already small and not oversized → leave it.
    if (scale >= 1 && file.size < 500_000) { bitmap.close?.(); return file; }
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) { bitmap.close?.(); return file; }
    ctx.drawImage(bitmap, 0, 0, w, h);
    bitmap.close?.();
    const blob: Blob | null = await new Promise((res) => canvas.toBlob(res, "image/webp", quality));
    if (!blob || blob.size >= file.size) return file; // never make it bigger
    return new File([blob], file.name, { type: "image/webp" });
  } catch {
    return file;
  }
};

const guessImageMime = (name: string): string => {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  const map: Record<string, string> = {
    png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg",
    gif: "image/gif", webp: "image/webp", svg: "image/svg+xml",
  };
  return map[ext] ?? "image/*";
};

const getDatasets = (p?: Project | null): Dataset[] => (Array.isArray(p?.datasets) ? p!.datasets : []);

const newDatasetId = () => `ds_${Date.now()}_${Math.random().toString(16).slice(2)}`;
const newDatasetEntryId = () => `de_${Date.now()}_${Math.random().toString(16).slice(2)}`;

// Keep dataset entries referentially clean when a collection or record is deleted:
// drop entries whose column-result target was deleted, and clear dangling subject refs.
const scrubDatasetRefs = (datasets: Dataset[], del: { collectionId?: Id; rowId?: Id }): Dataset[] =>
  (datasets ?? []).map((ds) => ({
    ...ds,
    entries: ds.entries
      .filter((e) => {
        if (e.result.kind !== "column") return true;
        if (del.collectionId && e.result.collectionId === del.collectionId) return false;
        if (del.rowId && e.result.entityId === del.rowId) return false;
        return true;
      })
      .map((e) => {
        const subjGone =
          (del.collectionId && e.subjectCollectionId === del.collectionId) ||
          (del.rowId && e.subjectEntityId === del.rowId);
        return subjGone ? { ...e, subjectCollectionId: undefined, subjectEntityId: undefined } : e;
      }),
  }));

/** =========================
 *  Profile types
 *  ========================= */
// Open beside: what a pane shows (see `split` in App).
type PageRef = { docId: Id } | { collectionId: Id; rowId: Id };
type DataRef = { collectionId: Id; assets: boolean } | { datasetId: Id };
type PaneKind = "page" | "page2" | "data" | "data2" | "tool";
type SplitState = { a: PaneKind; b: PaneKind; focus: 0 | 1 };
type BesideTarget =
  | { kind: "doc"; id: Id }
  | { kind: "record"; collectionId: Id; rowId: Id }
  | { kind: "table"; id: Id; assets?: boolean }
  | { kind: "condition"; id: Id }
  | { kind: "tool"; tool: "timeline" | "worldmap" };
const noopSelection = () => {};
const samePageRef = (a: PageRef | null, b: PageRef | null) =>
  !!a && !!b && ("docId" in a ? "docId" in b && a.docId === b.docId : "rowId" in b && a.collectionId === b.collectionId && a.rowId === b.rowId);

const sameDataRef = (a: DataRef | null, b: DataRef | null) =>
  !!a && !!b && ("datasetId" in a ? "datasetId" in b && a.datasetId === b.datasetId : "collectionId" in b && a.collectionId === b.collectionId && a.assets === b.assets);

type ProfileRow = {
  id: string;
  username: string | null;
  avatar_path: string | null;
  is_pro: boolean;

  stripe_subscription_id: string | null;
  subscription_status: string | null;
  subscription_current_period_end: string | null;

  subscription_cancel_at_period_end: boolean;
  subscription_cancel_at: string | null;
};




const emailToDefaultUsername = (email?: string | null) => {
  if (!email) return "player";
  const at = email.indexOf("@");
  return at === -1 ? email : email.slice(0, at);
};

const normalizeWikiSlug = (raw: string): string => {
  const t = String(raw ?? "")
    .trim()
    .toLowerCase()
    .replace(/['"]/g, "")
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");
  return t || "project";
};

const slugFromProjectName = (name: string): string => normalizeWikiSlug(name);

/** =========================
 *  Sortable sidebar item
 *  ========================= */
// Lucide-style line icons for the sidebar header actions.
const svgProps = {
  width: 16,
  height: 16,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};
const IconNewNote: React.FC = () => (
  <svg {...svgProps}>
    <path d="M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
    <path d="M18.375 2.625a2.121 2.121 0 1 1 3 3L12 15l-4 1 1-4Z" />
  </svg>
);
const IconNewCollection: React.FC = () => (
  <svg {...svgProps}>
    <rect width="18" height="18" x="3" y="3" rx="2" />
    <path d="M3 9h18" />
    <path d="M3 15h18" />
    <path d="M12 3v18" />
  </svg>
);
const IconNewFolder: React.FC = () => (
  <svg {...svgProps}>
    <path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z" />
    <line x1="12" x2="12" y1="10" y2="16" />
    <line x1="9" x2="15" y1="13" y2="13" />
  </svg>
);
const IconFolder: React.FC = () => (
  <svg {...svgProps} width={14} height={14}>
    <path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z" />
  </svg>
);
const IconFile: React.FC = () => (
  <svg {...svgProps} width={13} height={13}>
    <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" />
    <path d="M14 2v5h5" />
    <path d="M10 12h4" />
    <path d="M10 16h4" />
  </svg>
);
const IconChat: React.FC = () => (
  <svg {...svgProps} width={14} height={14}>
    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
  </svg>
);
const IconNewDataset: React.FC = () => (
  <svg {...svgProps}>
    <line x1="3" x2="13" y1="6" y2="6" />
    <line x1="3" x2="13" y1="12" y2="12" />
    <line x1="3" x2="9" y1="18" y2="18" />
    <line x1="17" x2="17" y1="14" y2="20" />
    <line x1="14" x2="20" y1="17" y2="17" />
  </svg>
);
const IconAddColumn: React.FC = () => (
  <svg {...svgProps} width={14} height={14}>
    <rect width="18" height="18" x="3" y="3" rx="2" />
    <path d="M9 3v18" />
    <path d="M14 9h4" />
    <path d="M16 7v4" />
  </svg>
);
const IconAddRow: React.FC = () => (
  <svg {...svgProps} width={14} height={14}>
    <rect width="18" height="18" x="3" y="3" rx="2" />
    <path d="M3 9h18" />
    <path d="M7 14h4" />
    <path d="M9 12v4" />
  </svg>
);

// Folder-tree drag-and-drop row: draggable, and (for folders) a droppable target.
const TreeRow: React.FC<{
  dragId: string;
  dropId?: string;
  selected?: boolean;
  /** The open document / table: accent bar + tint (same look in every section). */
  current?: boolean;
  onClick?: (e: React.MouseEvent) => void;
  onContextMenu?: (e: React.MouseEvent) => void;
  onDoubleClick?: (e: React.MouseEvent) => void;
  /** F2 renames, Delete deletes (when the row has keyboard focus). */
  onRenameKey?: () => void;
  style?: React.CSSProperties;
  children: React.ReactNode;
}> = ({ dragId, dropId, selected, current, onClick, onContextMenu, onDoubleClick, onRenameKey, style, children }) => {
  const drag = useDraggable({ id: dragId });
  const drop = useDroppable({ id: dropId ?? `__nodrop__${dragId}`, disabled: !dropId });
  const setRef = (el: HTMLElement | null) => {
    drag.setNodeRef(el);
    if (dropId) drop.setNodeRef(el);
  };
  return (
    <div
      ref={setRef}
      {...drag.attributes}
      {...drag.listeners}
      data-tree-id={dragId}
      onClick={onClick}
      onContextMenu={onContextMenu}
      // Rename only from a double-click on the name: quick clicks on the chevron, icon,
      // count or + would otherwise read as a double-click and open the rename box.
      onDoubleClick={onDoubleClick && ((e) => {
        if (!(e.target as HTMLElement).closest?.(".sb-name")) return;
        onDoubleClick(e);
      })}
      onKeyDown={(e) => {
        if (e.key === "F2" && onRenameKey) { e.preventDefault(); onRenameKey(); return; }
        (drag.listeners as any)?.onKeyDown?.(e);
      }}
      className={"treeRow" + (selected ? " is-selected" : "") + (current ? " is-current" : "")}
      style={{
        ...style,
        opacity: drag.isDragging ? 0.4 : style?.opacity ?? 1,
        outline: dropId && drop.isOver ? "2px solid var(--accent)" : undefined,
        outlineOffset: -2,
      }}
    >
      {children}
    </div>
  );
};

// Inline rename box for a sidebar row (Enter saves, Esc cancels, clicking away saves).
const InlineRename: React.FC<{ value: string; onDone: (v: string | null) => void }> = ({ value, onDone }) => {
  const [v, setV] = useState(value);
  const ref = useRef<HTMLInputElement>(null);
  const done = useRef(false);
  useEffect(() => { ref.current?.focus(); ref.current?.select(); }, []);
  const finish = (val: string | null) => {
    if (done.current) return;
    done.current = true;
    onDone(val === null || !val.trim() || val.trim() === value ? null : val.trim());
  };
  return (
    <input ref={ref} className="sb-rename" value={v} dir="auto" data-testid="sidebar-rename"
      onChange={(e) => setV(e.target.value)}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") finish(v); if (e.key === "Escape") finish(null); }}
      onBlur={() => finish(v)} />
  );
};

// Table row that can be reordered by dragging its handle (dnd-kit, so it works in the
// Tauri webview too, where native HTML5 drag-and-drop is swallowed by the window).
// Fallback height of a long-text cell where CSS field-sizing isn't supported (it grows with its text).
const textCellRows = (v: string | number | undefined) =>
  Math.min(8, String(v ?? "").split("\n").reduce((n, line) => n + Math.max(1, Math.ceil(line.length / 30)), 0));

type RowDragHandle = {
  ref: (el: HTMLElement | null) => void;
  props: Record<string, unknown>;
  isDragging: boolean;
};
const SortableTableRow: React.FC<{
  id: Id;
  rowKey: string;
  selected: boolean;
  onClick: () => void;
  onContextMenu: (e: React.MouseEvent) => void;
  dragDisabled?: boolean;
  children: (handle: RowDragHandle) => React.ReactNode;
}> = ({ id, rowKey, selected, onClick, onContextMenu, dragDisabled, children }) => {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id, disabled: dragDisabled });
  return (
    <tr
      ref={setNodeRef}
      data-rowkey={rowKey}
      onClick={onClick}
      onContextMenu={onContextMenu}
      className={"tc-row" + (selected ? " is-sel" : "")}
      style={{
        transform: CSS.Translate.toString(transform),
        transition,
        position: "relative",
        zIndex: isDragging ? 2 : undefined,
        background: isDragging ? "var(--bg-row-drag)" : selected ? "var(--bg-row-sel)" : undefined,
        boxShadow: isDragging ? "0 6px 18px rgba(0,0,0,0.25)" : undefined,
        cursor: "pointer",
        opacity: isDragging ? 0.85 : 1,
      }}
    >
      {children({ ref: setActivatorNodeRef, props: { ...attributes, ...listeners }, isDragging })}
    </tr>
  );
};

// Droppable container representing the root (drop here to move to top level).
const TreeRootDroppable: React.FC<{ id: string; children: React.ReactNode }> = ({ id, children }) => {
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <div
      ref={setNodeRef}
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 2,
        marginTop: 10,
        minHeight: 40,
        borderRadius: 8,
        outline: isOver ? "2px dashed var(--accent)" : undefined,
        outlineOffset: -2,
      }}
    >
      {children}
    </div>
  );
};


/** =========================
 *  App
 *  ========================= */
const App: React.FC<{ isGuest?: boolean; onRequestSignup?: () => void }> = ({
  isGuest = false,
  onRequestSignup,
}) => {
  const appModal = useAppModal();
  const { t, lang, setLang } = useLang();

  // Prompt a guest to make an account, with a button that opens the sign-up screen.
  const promptCreateAccount = (message: string, reason: string) => {
    track("account_prompt_shown", { reason });
    void appModal
      .confirm({
        title: t("dlg.createAccountTitle"),
        message,
        confirmText: t("profile.createAccount"),
        cancelText: t("plan.notNow"),
      })
      .then((ok) => {
        if (ok) {
          track("account_prompt_accepted", { reason });
          onRequestSignup?.();
        }
      });
  };

  // Free/guest tier (web, no account yet): some actions require an account.
  // Returns true if allowed; otherwise prompts to create one and returns false.
  const requireAccount = (action: string): boolean => {
    if (!isGuest) return true;
    promptCreateAccount(t("gate." + action.replace(/ /g, "_"), `You'll need to create a free account to ${action}.`), action);
    return false;
  };

  // Gate image uploads on the free web plan: total uploaded images per project
  // (record assets + world-map images + timeline covers) is capped; over the cap we
  // prompt to upgrade. Desktop and Pro are unlimited. Pass `incoming` = 0 for a
  // replacement (no net new asset). Returns true if the upload may proceed.
  const requireAssetCapacity = async (incoming: number): Promise<boolean> => {
    if (isDesktop || incoming <= 0 || profile?.is_pro || !project) return true;
    let current = 0;
    for (const c of project.collections ?? []) {
      for (const r of c.rows ?? []) current += r.assets?.length ?? 0;
    }
    current += Object.keys((project.view as any)?.timelineCovers ?? {}).length;
    if (current + incoming <= FREE_PROJECT_ASSET_LIMIT) return true;
    track("upgrade_prompt_shown", { reason: "asset_limit" });
    const ok = await appModal.confirm({
      title: t("dlg.proFeature"),
      message: t("gate.assetLimit").replace("{n}", String(FREE_PROJECT_ASSET_LIMIT)),
      confirmText: t("profile.upgradePro"),
      cancelText: t("plan.notNow"),
    });
    track("upgrade_prompt_result", { reason: "asset_limit", accepted: ok });
    if (ok) goPro();
    return false;
  };

  /** ---------- Theme ---------- */
  type ThemeMode = "dark" | "light" | "system";
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => {
    return (localStorage.getItem("themeMode") as ThemeMode) ?? "dark";
  });

  // Apply data-theme to <html> whenever themeMode changes
  useEffect(() => {
    const root = document.documentElement;
    if (themeMode === "system") {
      const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
      root.setAttribute("data-theme", prefersDark ? "dark" : "light");
      if (isDesktop) void syncWindowBackground();

      const mq = window.matchMedia("(prefers-color-scheme: dark)");
      const handler = (e: MediaQueryListEvent) => {
        root.setAttribute("data-theme", e.matches ? "dark" : "light");
        if (isDesktop) void syncWindowBackground();
      };
      mq.addEventListener("change", handler);
      return () => mq.removeEventListener("change", handler);
    } else {
      root.setAttribute("data-theme", themeMode);
      if (isDesktop) void syncWindowBackground();
    }
  }, [themeMode]);

  const cycleTheme = () => {
    setThemeMode((prev) => {
      const next = prev === "dark" ? "light" : prev === "light" ? "system" : "dark";
      localStorage.setItem("themeMode", next);
      return next;
    });
  };

  const themeLabel = themeMode === "dark" ? t("theme.dark") : themeMode === "light" ? t("theme.light") : t("theme.system");

  /** ---------- Auth/user ---------- */
  const [userId, setUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);

  // Desktop only: an optional web-account session used for syncing a vault to
  // the web app. Login is free; actual syncing requires Pro.
  const [syncSession, setSyncSession] = useState<import("@supabase/supabase-js").Session | null>(null);
  const [syncIsPro, setSyncIsPro] = useState(false);
  const [signInModalOpen, setSignInModalOpen] = useState(false);
  const signInEmailRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    // After the dialog has taken focus itself.
    if (signInModalOpen) signInEmailRef.current?.focus();
  }, [signInModalOpen]);
  const [signInEmail, setSignInEmail] = useState("");
  const [signInPassword, setSignInPassword] = useState("");
  const [signInBusy, setSignInBusy] = useState(false);
  const [signInError, setSignInError] = useState<string | null>(null);
  // "linkedOpen" = prompted automatically when opening a linked project while signed out.
  const [signInContext, setSignInContext] = useState<"default" | "linkedOpen">("default");
  const [webPickerOpen, setWebPickerOpen] = useState(false);
  const [webPickerProjects, setWebPickerProjects] = useState<ProjectSummary[]>([]);
  const [importChooserOpen, setImportChooserOpen] = useState(false);
  // Launcher: the signed-in account's web projects + which web ids are already local.
  const [launcherWebProjects, setLauncherWebProjects] = useState<ProjectSummary[]>([]);
  const [linkedWebIds, setLinkedWebIds] = useState<Set<string>>(new Set());
  // The current vault's web-sync link (desktop), if any.
  const [syncMeta, setSyncMeta] = useState<{ webProjectId: string; accountId: string; lastSyncedAt?: string; syncedHash?: string } | null>(null);
  // Per-recent-vault sync status (desktop switcher labels).
  const [vaultSyncStatus, setVaultSyncStatus] = useState<Record<string, boolean>>({});
  const [isOffline, setIsOffline] = useState(typeof navigator !== "undefined" && !navigator.onLine);
  const syncMetaRef = useRef(syncMeta);
  syncMetaRef.current = syncMeta;
  // True when the linked web project has been updated more recently than our last sync.
  const [webHasNewer, setWebHasNewer] = useState(false);
  // Web: dismissed the "also on desktop" notice (per project, this browser session).

  /** ---------- Profile ---------- */
  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  // Transparency widget: free web users see a "1" notification on their profile
  // until they open the menu once (persisted so it doesn't nag on every load).
  const [supportSeen, setSupportSeen] = useState(() => {
    try { return localStorage.getItem("breakeven_seen") === "1"; } catch { return false; }
  });
  // The badge waits for the visitor's second visit, so a first look isn't about money.
  const [firstSession] = useState(() => {
    try {
      if (!localStorage.getItem("rpgst_seen_before")) {
        localStorage.setItem("rpgst_seen_before", "1");
        sessionStorage.setItem("rpgst_first_session", "1");
      }
      return sessionStorage.getItem("rpgst_first_session") === "1";
    } catch { return false; }
  });
  const markSupportSeen = () => {
    setSupportSeen(true);
    try { localStorage.setItem("breakeven_seen", "1"); } catch { /* ignore */ }
  };
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [isUpgrading, setIsUpgrading] = useState(false);
  // Pro plan picker (monthly / yearly), opened by goPro before checkout.
  const [planPickerOpen, setPlanPickerOpen] = useState(false);
  // "Support development" dialog (profile menu): Pro first, one-off tip second.
  const [supportOpen, setSupportOpen] = useState(false);
  // Profile menu → Invite a game dev (src/ReferralDialog.tsx).
  const [referralOpen, setReferralOpen] = useState(false);
  // Invited by a friend and not yet paid: the plan picker offers 20% off.
  const [inviteDiscount, setInviteDiscount] = useState(false);
  const [useInvite, setUseInvite] = useState(true);
  // An invite link's code (kept by captureReferralFromUrl in main.tsx) is
  // attached to the account as soon as there is a real one (not a guest).
  const referralAccountId = isDesktop
    ? (syncSession && !syncSession.user?.is_anonymous ? syncSession.user?.id ?? null : null)
    : (!isGuest ? userId : null);
  useEffect(() => {
    if (!referralAccountId) return;
    let cancelled = false;
    // An invite from a friend first; a creator's link (affiliate programme)
    // only when there was no invite (the server allows one or the other).
    claimPendingReferral().then(async (res) => {
      if (cancelled) return;
      if (res === "ok") {
        track("referral_claimed");
        setInviteDiscount(true);
        return;
      }
      const aff = await claimPendingAffiliate();
      if (!cancelled && aff === "ok") {
        track("affiliate_claimed");
        setInviteDiscount(true);
      }
    });
    return () => { cancelled = true; };
  }, [referralAccountId]);
  const [aiConnectOpen, setAiConnectOpen] = useState(false);
  // File → Engine files… (which engine formats the project writes; src/EngineFilesDialog.tsx)
  const [engineFilesOpen, setEngineFilesOpen] = useState(false);
  // File → Import files… (src/ImportDialog.tsx)
  const [importOpen, setImportOpen] = useState(false);
  const [importItems, setImportItems] = useState<ImportItem[] | null>(null);
  const [importBusy, setImportBusy] = useState(false);
  const [filesOver, setFilesOver] = useState(false);
  const [engineDetected, setEngineDetected] = useState<DetectedEngine | null>(null);
  // What the last read of RPG Maker's database brought in (desktop, tables synced into it).
  const [rmReport, setRmReport] = useState<{ changes: RmChange[]; conflicts: RmConflict[] } | null>(null);
  const [rmProject, setRmProject] = useState<{ dir: string; linked: boolean } | null>(null);
  const rmReportKeyRef = useRef("");
  const [pickedPlan, setPickedPlan] = useState<"monthly" | "yearly">("yearly");
  const [isCancelling, setIsCancelling] = useState(false);
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const [cancelScheduledAt, setCancelScheduledAt] = useState<string | null>(null);

  // Derive scheduled-cancel state from the persisted profile fields (survives refresh)
  useEffect(() => {
    if (!profile?.is_pro) {
      setCancelScheduledAt(null);
      return;
    }

    const scheduled = !!profile.subscription_cancel_at_period_end;
    const cancelAtIso = scheduled
      ? (profile.subscription_cancel_at ??
        profile.subscription_current_period_end ??
        null)
      : null;

    setCancelScheduledAt(cancelAtIso);
  }, [
    profile?.is_pro,
    profile?.subscription_cancel_at_period_end,
    profile?.subscription_cancel_at,
    profile?.subscription_current_period_end,
  ]);

  const [cancelSubModalOpen, setCancelSubModalOpen] = useState(false);

  const [deleteAccountModalOpen, setDeleteAccountModalOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [deleteProjectModalOpen, setDeleteProjectModalOpen] = useState(false);
  const [deleteProjectConfirmText, setDeleteProjectConfirmText] = useState("");
  const [isDeletingProject, setIsDeletingProject] = useState(false);


  const [editUsername, setEditUsername] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [savedUsername, setSavedUsername] = useState(""); // original value when modal opened
  const [savedEmail, setSavedEmail] = useState("");       // original value when modal opened
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [profileErr, setProfileErr] = useState<string | null>(null);

  const profileMenuRef = useRef<HTMLDivElement | null>(null);

  // Panel sizes (percentages) — persisted across reloads
  const [panelSizes, setPanelSizes] = useState<number[]>([]);
  const panelGroupRef = useRef<ImperativePanelGroupHandle | null>(null);

  /** ---------- Find & replace across documents ---------- */
  const [replaceModalOpen, setReplaceModalOpen] = useState(false);
  const [replaceFind, setReplaceFind] = useState("");
  const [replaceWith, setReplaceWith] = useState("");
  const [replaceMatchCase, setReplaceMatchCase] = useState(false);
  const [replaceScopeAll, setReplaceScopeAll] = useState(true);
  const [replaceDocIds, setReplaceDocIds] = useState<Id[]>([]);
  const [replaceBusy, setReplaceBusy] = useState(false);

  /** ---------- View menu (Timeline toggle) ---------- */
  const [viewMenuOpen, setViewMenuOpen] = useState(false);
  const viewMenuRef = useRef<HTMLDivElement | null>(null);
  const [toolsMenuOpen, setToolsMenuOpen] = useState(false);
  const toolsMenuRef = useRef<HTMLDivElement | null>(null);
  const [helpMenuOpen, setHelpMenuOpen] = useState(false);
  const helpMenuRef = useRef<HTMLDivElement | null>(null);
  // Help center: null = closed; { id: null } = the start page; else that article.
  const [helpCenter, setHelpCenter] = useState<{ id: string | null } | null>(null);

  /** ---------- World Map ---------- */
  const [worldMapOpen, setWorldMapOpen] = useState(false);
  const [worldMapImageUrl, setWorldMapImageUrl] = useState<string | null>(null);
  const [fileMenuOpen, setFileMenuOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const fileMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!fileMenuOpen) { setExportMenuOpen(false); setLangMenuOpen(false); }
  }, [fileMenuOpen]);


  /** ---------- Export dialogue (settings modal) ---------- */
  const [exportDialogueModalOpen, setExportDialogueModalOpen] = useState(false);
  const [exportDatasetIds, setExportDatasetIds] = useState<Id[]>([]);

  /** ---------- Export collections/documents (format modals) ---------- */
  const [exportCollectionsModalOpen, setExportCollectionsModalOpen] = useState(false);
  const [exportCollectionsFormat, setExportCollectionsFormat] = useState<"csv" | "tsv" | "json" | "md">("csv");
  const [exportCollectionsSelection, setExportCollectionsSelection] = useState<Id[]>([]);
  const [exportDocumentsModalOpen, setExportDocumentsModalOpen] = useState(false);
  const [exportDocumentsFormat, setExportDocumentsFormat] = useState<"txt" | "doc" | "json" | "md">("txt");
  const [exportDocumentsSelection, setExportDocumentsSelection] = useState<Id[]>([]);
  const [exportAssetsModalOpen, setExportAssetsModalOpen] = useState(false);
  const [exportAssetsSelection, setExportAssetsSelection] = useState<Id[]>([]);


  /** ---------- Wiki publish ---------- */
  const [wikiModalOpen, setWikiModalOpen] = useState(false);
  const [wikiBusy, setWikiBusy] = useState(false);
  const [wikiErr, setWikiErr] = useState<string | null>(null);
  const [wikiInfo, setWikiInfo] = useState<string | null>(null);
  const [wikiRowId, setWikiRowId] = useState<string | null>(null);
  // Read by the snapshot refresh after a desktop push, which can run from a timer.
  const wikiRowIdRef = useRef<string | null>(null);
  wikiRowIdRef.current = wikiRowId;
  // When the live wiki last changed (publish or snapshot refresh), for the status pill.
  const [wikiUpdatedAt, setWikiUpdatedAt] = useState<string | null>(null);

  const [wikiDraftSlug, setWikiDraftSlug] = useState("");
  const [wikiDraftSlugOverride, setWikiDraftSlugOverride] = useState(false);
  const [wikiDraftHomeDocId, setWikiDraftHomeDocId] = useState<Id>("");
  const [wikiDraftDocIds, setWikiDraftDocIds] = useState<Id[]>([]);
  const [wikiDraftColIds, setWikiDraftColIds] = useState<Id[]>([]);

  // ✅ SEO / indexing drafts
  const [wikiDraftSeoTitle, setWikiDraftSeoTitle] = useState("");
  const [wikiDraftSeoDescription, setWikiDraftSeoDescription] = useState("");
  const [wikiDraftSeoImageUrl, setWikiDraftSeoImageUrl] = useState("");
  const [wikiDraftAllowIndexing, setWikiDraftAllowIndexing] = useState(true);
  const [wikiDraftAppearance, setWikiDraftAppearance] = useState<WikiAppearance>({});
  const [wikiPreviewSnap, setWikiPreviewSnap] = useState<ReturnType<typeof buildWikiSnapshot> | null>(null); // visitor preview (snapshot built on open)
  // Desktop: the web copy the preview was built from (to show the cover by its web path).
  const [wikiPreviewWeb, setWikiPreviewWeb] = useState<Project | null>(null);

  /** ---------- Project persistence ---------- */
  const [project, setProject] = useState<Project | null>(null);
  const [projectRowId, setProjectRowId] = useState<string | null>(null);
  const [loadingInit, setLoadingInit] = useState(true);
  // A long import from the web account (Launcher → "Available from your web account"): shown full-screen
  // with a progress bar instead of the launcher sitting there looking stuck.
  const [importProgress, setImportProgress] = useState<{ title: string; step: string; done: number; total: number } | null>(null);
  const [initError, setInitError] = useState<string | null>(null);
  const [needsVaultPicker, setNeedsVaultPicker] = useState(false);
  const [vaultPickerBusy, setVaultPickerBusy] = useState(false);
  // Launcher: the project being opened (its row says "Opening…").
  const [openingVault, setOpeningVault] = useState<string | null>(null);
  // Desktop: the screen the main window is sized for right now (null = not shown yet).
  const [windowKind, setWindowKind] = useState<MainWindowKind | null>(null);
  const [recentVaults, setRecentVaults] = useState<RecentVault[]>([]);
  // path -> exists? (undefined while still checking)
  const [vaultStatus, setVaultStatus] = useState<Record<string, boolean>>({});

  const [saving, setSaving] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  // Sync panel (src/SyncPanel.tsx): pill + "Where this project lives", background syncing,
  // toasts instead of pop-ups, the review screen and the recent-changes feed.
  const [syncPanelOpen, setSyncPanelOpen] = useState(false);
  const [syncBusy, setSyncBusy] = useState(false);
  const [syncToast, setSyncToast] = useState<SyncToastData | null>(null);
  const [syncWays, setSyncWays] = useState<string | null>(null); // info line for the "other ways" dialog
  const [reviewOpen, setReviewOpen] = useState(false);
  const [syncActivity, setSyncActivity] = useState<SyncActivity[]>([]);
  const turnOnAfterSignInRef = useRef(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  // Guest "save your work" chip (web only). Guests rarely open the profile menu, so
  // nothing told them their work lives only in this browser. The chip appears once
  // they've actually worked on something (a save at least a minute after load, so
  // the seed project's first save doesn't count) and can be dismissed for the session.
  const appMountedAtRef = useRef(Date.now());
  const [guestNudge, setGuestNudge] = useState<"hidden" | "shown" | "dismissed">(() => {
    try { return sessionStorage.getItem("rpgst_save_nudge") === "dismissed" ? "dismissed" : "hidden"; } catch { return "hidden"; }
  });
  useEffect(() => {
    if (guestNudge === "shown") track("account_prompt_shown", { reason: "save_nudge" });
  }, [guestNudge]);

  // Autosave (debounced)
  const AUTO_SAVE_DELAY_MS = 10000;
  // Auto-sync fires a bit after a save settles, so a burst of edits pushes once.
  const AUTO_SYNC_DELAY_MS = 5000;

  const [isDirty, _setIsDirty] = useState(false);
  const dirtyRef = useRef(false);
  const setIsDirty = (v: boolean) => {
    dirtyRef.current = v;
    _setIsDirty(v);
  };

  const lastSavedJsonRef = useRef<string | null>(null);
  const autoSaveTimerRef = useRef<number | null>(null);
  // Open in two places (src/openHere.ts): this copy is read-only while another one edits.
  const viewOnlyRef = useRef(false);
  const openHereRef = useRef<OpenHereState | null>(null);
  const pendingAutoSaveRef = useRef(false);

  // Desktop: auto-push to the linked web project shortly after each save (Pro only).
  // Per-device preference (applies to all synced projects on this machine).
  // On by default (per device); only off if the user explicitly turned it off.
  const [autoSyncOnSave, setAutoSyncOnSave] = useState<boolean>(() => {
    try { return localStorage.getItem("evenstory_autosync") !== "0"; } catch { return true; }
  });
  const autoSyncTimerRef = useRef<number | null>(null);
  const autoSyncingRef = useRef(false);

  const projectRef = useRef<Project | null>(null);
  useLayoutEffect(() => {
    projectRef.current = project;
  }, [project]);

  const savingRef = useRef(false);
  useEffect(() => {
    savingRef.current = saving;
  }, [saving]);

  // Reset autosave baseline when switching projects
  useEffect(() => {
    lastSavedJsonRef.current = null;
    setIsDirty(false);

    if (autoSaveTimerRef.current != null) {
      window.clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    pendingAutoSaveRef.current = false;
  }, [projectRowId]);

  /** ---------- UI state ---------- */
  const [activeDocId, setActiveDocId] = useState<Id>("");
  const [activeCollectionId, setActiveCollectionId] = useState<Id>("");
  const [activeRowId, setActiveRowId] = useState<Id>(""); // ✅ selected entity row in the right panel
  const [idSuggestionByCell, setIdSuggestionByCell] = useState<Record<string, string>>({});


  // ✅ Fix: keep focus in collection cell inputs while typing (prevents the editor from stealing focus on rerenders)
  // The one String cell currently mounted as a LinkedTextField (`${collectionId}:${rowId}:${fieldId}`).
  const [editingLinkedCell, setEditingLinkedCell] = useState<string | null>(null);
  const pendingCellFocusRestoreRef = useRef<{
    key: string;
    selectionStart: number | null;
    selectionEnd: number | null;
    t: number;
  } | null>(null);

  useEffect(() => {
    const info = pendingCellFocusRestoreRef.current;
    if (!info) return;

    // Only restore immediately after the change that set this baton.
    if (Date.now() - info.t > 1000) {
      pendingCellFocusRestoreRef.current = null;
      return;
    }

    requestAnimationFrame(() => {
      if (pendingCellFocusRestoreRef.current !== info) return; // the user moved on
      const key = info.key.replace(/"/g, '\\"');
      const el = document.querySelector<HTMLInputElement | HTMLTextAreaElement>(
        `input[data-cellkey="${key}"], textarea[data-cellkey="${key}"]`
      );

      if (el && document.activeElement !== el) {
        el.focus();
        if (info.selectionStart != null && info.selectionEnd != null) {
          try {
            el.setSelectionRange(info.selectionStart, info.selectionEnd);
          } catch (_err) {
            // ignore (some input types may not support selection range)
          }
        }
      }

      pendingCellFocusRestoreRef.current = null;
    });
  }, [project]);

  // Moving to another box before the restore above runs cancels it. On a slow computer it
  // used to pull the cursor back, and the next words landed in the box just left.
  useEffect(() => {
    const onFocusIn = (e: FocusEvent) => {
      const info = pendingCellFocusRestoreRef.current;
      if (info && e.target instanceof HTMLElement && e.target.dataset.cellkey !== info.key) pendingCellFocusRestoreRef.current = null;
    };
    document.addEventListener("focusin", onFocusIn);
    return () => document.removeEventListener("focusin", onFocusIn);
  }, []);

  /** ---------- Per-item kebab menus (Docs/Collections) ---------- */
  const [openDocMenuId, setOpenDocMenuId] = useState<Id | null>(null);
  const [openColMenuId, setOpenColMenuId] = useState<Id | null>(null);
  const [treeCtxMenu, setTreeCtxMenu] = useState<{
    x: number;
    y: number;
    kind: "doc" | "col";
    targetType: "folder" | "item";
    path?: string[];
    id?: Id;
  } | null>(null);
  const [dragLabel, setDragLabel] = useState<{ icon: React.ReactNode; text: string } | null>(null);
  // Inline rename in the sidebar (F2 / double-click). id = item id or folder path key.
  const [inlineRename, setInlineRename] = useState<{ kind: "doc" | "col" | "docfolder" | "colfolder"; id: string } | null>(null);
  // Collapsed sidebar sections (per device).
  const [sideCollapsed, setSideCollapsed] = useState<Record<string, boolean>>(() => {
    try { return JSON.parse(localStorage.getItem("rpgst_side_collapsed") || "{}") || {}; } catch { return {}; }
  });
  const toggleSideSection = (key: string) => setSideCollapsed((prev) => {
    const next = { ...prev, [key]: !prev[key] };
    try { localStorage.setItem("rpgst_side_collapsed", JSON.stringify(next)); } catch { /* private mode */ }
    return next;
  });
  // Sidebar style (per device): the tree of collapsible sections, or an icon rail that
  // shows one section at a time (James liked the rail as an option, 13 Dec 2026).
  const [sidebarStyle, setSidebarStyleState] = useState<"tree" | "rail">(() => {
    try { return localStorage.getItem("rpgst_sidebar_style") === "rail" ? "rail" : "tree"; } catch { return "tree"; }
  });
  const setSidebarStyle = (v: "tree" | "rail") => {
    setSidebarStyleState(v);
    try { localStorage.setItem("rpgst_sidebar_style", v); } catch { /* private mode */ }
  };
  const [railSection, setRailSectionState] = useState<string>(() => {
    try { return localStorage.getItem("rpgst_rail_section") || "docs"; } catch { return "docs"; }
  });
  const setRailSection = (v: string) => {
    setRailSectionState(v);
    try { localStorage.setItem("rpgst_rail_section", v); } catch { /* private mode */ }
  };
  const isRail = sidebarStyle === "rail";
  const sectionOpen = (key: string) => (isRail ? railSection === key : !sideCollapsed[key]);
  const [quickOpen, setQuickOpen] = useState<boolean | "beside">(false);
  // Search results (words found inside the text): where to jump, and the words to start the
  // box with next time, so Ctrl/⌘+K goes straight back to the list of results.
  const [searchJump, setSearchJump] = useState<{ target: TextTarget; at: number; text: string; nonce: number } | null>(null);
  const lastSearchRef = useRef("");
  const openSearch = useCallback(() => {
    // Text selected in the page or a box is what gets searched for.
    const el = document.activeElement;
    const picked = (el instanceof HTMLInputElement && el.type === "text") || el instanceof HTMLTextAreaElement
      ? el.value.slice(el.selectionStart ?? 0, el.selectionEnd ?? 0)
      : window.getSelection()?.toString() ?? "";
    const q = picked.trim();
    if (q && q.length <= 80 && !q.includes("\n")) lastSearchRef.current = q;
    setQuickOpen(true);
  }, []);
  // A property or a condition line: scroll to it and flash it once it's on screen (the text
  // editors do their own, see FindTargetPlugin in StoryEditor.tsx).
  useEffect(() => {
    if (!searchJump) return;
    const tg = searchJump.target;
    const sel = tg.kind === "line" ? `.cv-root [data-entry="${window.CSS.escape(tg.entryId)}"]`
      : tg.kind === "record" && tg.fieldId !== "description" ? `[data-rec="${window.CSS.escape(tg.rowId)}"] [data-cell="${window.CSS.escape(tg.fieldId)}"]` : "";
    if (!sel) return;
    let raf = 0;
    let tries = 0;
    const attempt = () => {
      const el = document.querySelector<HTMLElement>(sel);
      if (!el) { if (++tries < 90) raf = requestAnimationFrame(attempt); return; }
      el.scrollIntoView({ block: "center" });
      el.animate([{ backgroundColor: "var(--find-bg)" }, { backgroundColor: "var(--find-bg)", offset: 0.6 }, { backgroundColor: "transparent" }], { duration: 2600, easing: "ease-out" });
    };
    raf = requestAnimationFrame(attempt);
    return () => cancelAnimationFrame(raf);
  }, [searchJump]);
  const editorFind = useMemo(() => {
    const tg = searchJump?.target;
    if (!searchJump || !tg || tg.kind === "line" || (tg.kind === "record" && tg.fieldId !== "description")) return null;
    return { docKey: tg.kind === "doc" ? tg.docId : `rec:${tg.collectionId}:${tg.rowId}`, at: searchJump.at, text: searchJump.text, nonce: searchJump.nonce };
  }, [searchJump]);
  useEffect(() => { if (quickOpen) trackFeature("quick_open", { mode: quickOpen === "beside" ? "beside" : "open" }); }, [quickOpen]);
  const [treeSelection, setTreeSelection] = useState<Set<string>>(new Set());
  const treeAnchorRef = useRef<string | null>(null);

  /** ---------- Sidebar grouping (visual only) ---------- */
  const [collapsedDocumentGroups, setCollapsedDocumentGroups] = useState<Record<string, boolean>>({});
  const [collapsedCollectionGroups, setCollapsedCollectionGroups] = useState<Record<string, boolean>>({});
  const sidebarGroupPrefsLoadedForProject = useRef<Id | null>(null);

  /** =========================
 *  Entity assets
 *  ========================= */
  // Unified asset/entity actions menu (used by the modal and the sidebar Assets tree)
  const [assetCtxMenu, setAssetCtxMenu] = useState<{ kind: "entity" | "asset"; colId: Id; rowId: Id; assetId?: Id; x: number; y: number } | null>(null);
  const [rowCtxMenu, setRowCtxMenu] = useState<{ collectionId: Id; rowId: Id; x: number; y: number } | null>(null);
  // Full-screen asset viewer (plays sprites); key = asset id or a frame-sequence key.
  const [assetViewer, setAssetViewer] = useState<{ collectionId: Id; rowId: Id; key: string } | null>(null);
  // Table "Assets" cell popover (thumbnails + drop zone).
  // Table whose "Assets" view (the asset browser) is showing instead of its rows.
  const [assetBrowserCol, setAssetBrowserCol] = useState<Id | null>(null);
  const [assetPop, setAssetPop] = useState<{ collectionId: Id; rowId: Id; x: number; y: number } | null>(null);
  const [showAssetsTree, setShowAssetsTree] = useState(false);
  const [collapsedAssetGroups, setCollapsedAssetGroups] = useState<Record<string, boolean>>({});
  const [showDialogueTree, setShowDialogueTree] = useState(false);
  const [collapsedDialogueGroups, setCollapsedDialogueGroups] = useState<Record<string, boolean>>({});

  // First-run persona prompt: asks what the user builds, then tailors the workspace
  // (Developer = Conditions + Assets shown; Storyteller = both hidden).
  const [personaPromptOpen, setPersonaPromptOpen] = useState(false);
  // Web: a brand-new guest on the untouched example gets the welcome flow instead
  // (src/WelcomeFlow.tsx), which builds their own world. "restart" = File → Start over.
  const [welcomeMode, setWelcomeMode] = useState<null | "first" | "restart">(null);
  // Desktop: set right before a brand-new project folder is loaded (launcher Create /
  // File → Create new project), so its example content gets the welcome every time.
  const justCreatedVaultRef = useRef(false);
  // Before the first paint, so the example doesn't flash behind the welcome.
  useLayoutEffect(() => {
    if (!project) return;
    const justCreated = justCreatedVaultRef.current;
    justCreatedVaultRef.current = false;
    if (isDesktop && justCreated && looksLikeFreshExample(project)) {
      setPersonaPromptOpen(false);
      setWelcomeMode("first");
      return;
    }
    if (getPersona()) return;
    if (typeof window !== "undefined" && window.localStorage.getItem("evenstory_persona_asked")) return;
    if (looksLikeFreshExample(project)) {
      setWelcomeMode("first");
      if (!isDesktop) track("welcome_shown");
      return;
    }
    setPersonaPromptOpen(true);
    if (!isDesktop) track("persona_prompt_shown");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project?.id]);
  // With the project on screen, fetch the other screens while nothing else is going on.
  const projectOpen = !!project;
  useEffect(() => (projectOpen ? preloadScreens() : undefined), [projectOpen]);
  const handlePersonaDone = (id: PersonaId | null) => {
    if (typeof window !== "undefined") window.localStorage.setItem("evenstory_persona_asked", "1");
    setPersonaPromptOpen(false);
    if (!isDesktop) {
      if (id) track("persona_selected", { persona: id, from: "first_run" });
      else track("persona_skipped");
    }
    if (id) {
      const dev = experienceFor(id) === "developer";
      setShowAssetsTree(dev);
      setShowDialogueTree(dev);
    }
    // Always land a new user on the starter document in focus view — never on the
    // Condition/Dialogue editor (which a stale dual/dataset layout could surface).
    commitSplit(null);
    commitOtherPage(null);
    commitOtherData(null);
    setDualTool(null);
    setFocusView("doc");
    setActiveDatasetId(null);
    setRecordPage(null);
    setActiveDocId(project?.documents[0]?.id ?? "");
  };

  /** ---------- Welcome flow, first steps, start over ---------- */
  // Replace the open project with a new one, keeping its identity and row (web) or
  // folder (desktop), and land on `openDocId` in a single pane. Saves straight away.
  const replaceOpenProject = (next: Project, openDocId: string) => {
    const current = projectRef.current;
    if (isDesktop) {
      // Only ever called on an untouched example (no assets), so just its derived files go:
      // its .md / .json move to the Trash first, then the folder takes the world's name.
      const prev = current;
      const rowId0 = projectRowId;
      const normalizedD = normalizeLoadedProject(next);
      normalizedD.id = prev?.id ?? normalizedD.id;
      normalizedD.name = next.name;
      setProject(normalizedD);
      setIsDirty(true);
      commitSplit(null); commitOtherPage(null); commitOtherData(null); setDualTool(null); setFocusView("doc");
      setActiveDatasetId(null); setRecordPage(null); setAssetBrowserCol(null);
      setShowAssetsTree(!!normalizedD.view?.uiShowAssetsTree);
      setShowDialogueTree(!!normalizedD.view?.uiShowDialogueTree);
      setActiveDocId(openDocId);
      setActiveCollectionId(normalizedD.collections[0]?.id ?? "");
      void (async () => {
        if (prev) {
          for (const d of prev.documents) {
            await platform.trashVaultPath(`documents/${docVaultSegments(d.folderPath, d.title).join("/")}.md`).catch(() => {});
          }
          for (const c of prev.collections) {
            await platform.trashVaultPath(`tables/${colVaultSegments(c.folderPath, c.name).join("/")}.json`).catch(() => {});
          }
        }
        let rowId = rowId0 ?? undefined;
        if (prev?.name !== normalizedD.name) {
          const newPath = await renameVaultFolder(normalizedD.name).catch(() => null);
          if (newPath && newPath !== rowId) { rowId = newPath; setProjectRowId(newPath); }
          setRecentVaults(getRecentVaults());
        }
        await saveProjectToSupabase(normalizedD, rowId);
      })();
      return;
    }
    const normalized = normalizeLoadedProject(next);
    normalized.id = current?.id ?? normalized.id;
    normalized.name = next.name;
    setProject(normalized);
    setIsDirty(true);
    commitSplit(null);
    commitOtherPage(null);
    commitOtherData(null);
    setDualTool(null);
    setFocusView("doc");
    setActiveDatasetId(null);
    setRecordPage(null);
    setAssetBrowserCol(null);
    setShowAssetsTree(!!normalized.view?.uiShowAssetsTree);
    setShowDialogueTree(!!normalized.view?.uiShowDialogueTree);
    setActiveDocId(openDocId);
    setActiveCollectionId(normalized.collections[0]?.id ?? "");
    void saveProjectToSupabase(normalized);
  };

  // First-steps card: on after the welcome flow (per browser). `links` = how many
  // record links the project had when it started, so "link a word" means a new one.
  type FirstStepsState = { on: boolean; links: number; files?: boolean; ai?: boolean; tipsDone?: boolean; done?: Partial<Record<FirstStepId, boolean>> };
  const [firstSteps, setFirstStepsState] = useState<FirstStepsState | null>(() => {
    try { const v = JSON.parse(localStorage.getItem("rpgst_first_steps") || "null"); return v && v.on ? v : null; } catch { return null; }
  });
  const setFirstSteps = (fn: (s: FirstStepsState | null) => FirstStepsState | null) => {
    setFirstStepsState((prev) => {
      const next = fn(prev);
      try { localStorage.setItem("rpgst_first_steps", JSON.stringify(next ?? { on: false })); } catch { /* ignore */ }
      return next;
    });
  };
  const countLinks = (p: Project | null) => (p?.documents ?? []).reduce((n, d) => n + (d.entityLinks?.length ?? 0), 0);
  const firstStepsDone: Record<FirstStepId, boolean> | null = useMemo(() => {
    if (!firstSteps || !project) return null;
    return {
      world: true,
      records: project.collections.reduce((n, c) => n + c.rows.length, 0) > 0,
      link: countLinks(project) > firstSteps.links || !!firstSteps.done?.link,
      files: !!firstSteps.files,
      ai: !!firstSteps.ai,
      account: !isGuest,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firstSteps, project, isGuest]);
  // Remember steps once done (so deleting the link doesn't untick it) and count them.
  useEffect(() => {
    if (!firstStepsDone || !firstSteps) return;
    const newly = FIRST_STEPS.filter((s) => firstStepsDone[s] && !firstSteps.done?.[s]);
    if (!newly.length) return;
    if (!isDesktop) newly.forEach((s) => track("first_step", { step: s }));
    setFirstSteps((st) => (st ? { ...st, done: { ...(st.done ?? {}), ...Object.fromEntries(newly.map((s) => [s, true])) } } : st));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firstStepsDone]);
  // "See your game files" ticks when the Engine files dialog opens, "Connect your AI" when the AI menu opens.
  const markFirstStep = (k: "files" | "ai") => { if (firstSteps && !firstSteps[k]) setFirstSteps((st) => (st ? { ...st, [k]: true } : st)); };
  const [aiMenuNonce, setAiMenuNonce] = useState(0);

  const finishWelcome = (answers: StarterAnswers) => {
    const { project: next, mainDocId } = createStarterProject(answers, lang);
    if (answers.kind !== "blank") {
      setPersona(answers.kind);
      track("persona_selected", { persona: answers.kind, from: "welcome" });
    }
    try { localStorage.setItem("evenstory_persona_asked", "1"); } catch { /* ignore */ }
    track("welcome_done", {
      kind: answers.kind,
      engine: !answers.engine ? "none" : ["Godot", "Unity", "Unreal", "GameMaker", "RPG Maker"].includes(answers.engine) ? answers.engine : "other",
      mode: welcomeMode ?? "first",
      filled: [answers.world, answers.premise, answers.setting, answers.character, answers.place].filter((v) => v && v.trim()).length,
    });
    setWelcomeMode(null);
    replaceOpenProject(next, mainDocId);
    if (answers.kind !== "blank") setFirstSteps(() => ({ on: true, links: countLinks(next), tipsDone: false }));
    if (isGuest) setGuestNudge((g) => (g === "hidden" ? "shown" : g));
  };
  const leaveWelcomeForExample = () => {
    try { localStorage.setItem("evenstory_persona_asked", "1"); } catch { /* ignore */ }
    track("welcome_explore", { mode: welcomeMode ?? "first" });
    const wasRestart = welcomeMode === "restart";
    setWelcomeMode(null);
    if (wasRestart) {
      const ex = createSeedProject(undefined, "developer", lang);
      replaceOpenProject(ex, ex.documents[0]?.id ?? "");
    } else {
      // Same landing as before the welcome existed: the example's guide, one pane.
      commitSplit(null); commitOtherPage(null); commitOtherData(null); setDualTool(null); setFocusView("doc");
      setActiveDatasetId(null); setRecordPage(null);
      setActiveDocId(project?.documents[0]?.id ?? "");
    }
  };

  const [startOverOpen, setStartOverOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  // Guests and free accounts have one project, so Start over replaces it; Pro makes a new one.
  const startOverReplaces = !profile?.is_pro;
  const chooseStartOver = async (c: StartOverChoice) => {
    setStartOverOpen(false);
    track("start_over", { choice: c, replaces: startOverReplaces });
    if (!startOverReplaces) {
      if (!userId) return;
      if (isDirty && !(await saveBeforeLeaving())) return;
      setLoadingInit(true);
      try {
        const fresh = c === "example" ? createSeedProject(undefined, undefined, lang) : createStarterProject({ kind: "blank" }, lang).project;
        const result = await platform.createProject(userId, fresh);
        applyLoadedProject(result.project, result.rowId, userId);
        setWebProjects(await platform.listProjects(userId));
      } catch (e: any) {
        appModal.alert(e?.message ?? t("alert.createProjectFailed"), { title: t("so.title") });
      } finally {
        setLoadingInit(false);
      }
      if (c === "own") setWelcomeMode("restart");
      return;
    }
    if (c === "own") { setWelcomeMode("restart"); return; }
    setFirstSteps(() => null);
    if (c === "blank") {
      const { project: next, mainDocId } = createStarterProject({ kind: "blank" }, lang);
      replaceOpenProject(next, mainDocId);
    } else {
      const ex = createSeedProject(undefined, undefined, lang);
      replaceOpenProject(ex, ex.documents[0]?.id ?? "");
    }
  };
  const welcomeBlank = () => {
    try { localStorage.setItem("evenstory_persona_asked", "1"); } catch { /* ignore */ }
    track("welcome_blank", { mode: welcomeMode ?? "first" });
    setWelcomeMode(null);
    setFirstSteps(() => null);
    const { project: next, mainDocId } = createStarterProject({ kind: "blank" }, lang);
    replaceOpenProject(next, mainDocId);
  };
  const assetUploadInputRef = useRef<HTMLInputElement | null>(null);
  const pendingUploadTargetRef = useRef<{ colId: Id; rowId: Id } | null>(null);

  // cache signed URLs so thumbnails don’t constantly re-sign
  const [assetUrlCache, setAssetUrlCache] = useState<Record<string, string>>({});

  const [uploadingCount, setUploadingCount] = useState(0);

  const sanitizeSegment = (s: string) =>
    (s || "")
      .trim()
      .replace(/[\/\\?%*:|"<>]/g, "_")
      .replace(/\s+/g, " ")
      .slice(0, 80);

  const getSignedAssetUrl = async (path: string) => {
    // cache hit
    const cached = assetUrlCache[path];
    if (cached) return cached;

    const url = await platform.getAssetUrl(path);
    if (!url) return null;
    setAssetUrlCache((prev) => ({ ...prev, [path]: url }));
    return url;
  };

  // Synchronous URL lookup for the asset components: returns the cached URL and asks for
  // it (once) when it isn't there yet; the component re-renders when it arrives.
  const requestedAssetUrls = useRef<Set<string>>(new Set());
  const assetUrlFor = useCallback((path: string): string | undefined => {
    const u = assetUrlCache[path];
    if (!u && path && !requestedAssetUrls.current.has(path)) {
      requestedAssetUrls.current.add(path);
      queueMicrotask(() => {
        void platform.getAssetUrl(path).then((url) => {
          if (url) setAssetUrlCache((prev) => ({ ...prev, [path]: url }));
          else requestedAssetUrls.current.delete(path);
        }).catch(() => requestedAssetUrls.current.delete(path));
      });
    }
    return u;
  }, [assetUrlCache]);

  // ✅ Ensure entity profile images show up after reload:
  // Pre-sign URLs for any row.profileAssetId image so assetUrlCache gets populated.
  useEffect(() => {
    if (!project) return;

    const run = async () => {
      const paths = new Set<string>();

      for (const col of project.collections) {
        for (const row of col.rows) {
          const pid = (row as any).profileAssetId as string | undefined;
          const assets = ((row as any).assets ?? []) as Array<any>;
          if (!pid || assets.length === 0) continue;

          const a = assets.find((x) => x.id === pid);
          if (!a) continue;

          const mime = String(a.mime ?? "");
          const path = String(a.path ?? "");
          if (path && mime.startsWith("image/")) paths.add(path);
        }
      }

      for (const p of paths) {
        await getSignedAssetUrl(p);
      }
    };

    run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project]);

  // Click an asset anywhere (gallery, table popover, sidebar tree): open the viewer.
  const openAssetPreview = (collectionId: Id, rowId: Id, key: string) => {
    setAssetPop(null);
    trackFeature("asset_viewer");
    setAssetViewer({ collectionId, rowId, key });
  };

  // Pick files for a record (sidebar "Upload files…", record icon with no image yet).
  const pickAssetsFor = (colId: Id, rowId: Id) => {
    pendingUploadTargetRef.current = { colId, rowId };
    assetUploadInputRef.current?.click();
  };

  // Asset browser "Upload": ask which record the files belong to, then pick them.
  const pickRecordForUpload = async (colId: Id) => {
    const col = project?.collections.find((c) => c.id === colId);
    if (!col || col.rows.length === 0) return;
    if (col.rows.length === 1) { pickAssetsFor(colId, col.rows[0].id); return; }
    const options = col.rows.map((r) => ({ value: r.id, label: (getRowLabel(r) || String(r.values["id"] ?? "")) + (getRowLabel(r) && getRowLabel(r) !== String(r.values["id"] ?? "") ? ` (${String(r.values["id"] ?? "")})` : "") }));
    const picked = await appModal.select({ title: t("ab.pickRecord"), options, defaultValue: options[0].value, confirmText: t("ab.chooseFiles"), cancelText: t("common.cancel") });
    if (picked) pickAssetsFor(colId, picked);
  };

  const addAssetsToEntity = async (collectionId: Id, rowId: Id, fileList: FileList | File[] | null) => {
    const files = fileList ? Array.from(fileList) : [];
    if (!files.length || !project || !projectRowId || !userId) return;
    if (!requireAccount("upload assets")) return;
    if (!(await requireAssetCapacity(files.length))) return;
    trackFeature("asset_upload");

    // Reveal the Assets sidebar once the user has assets to see.
    if (files.length > 0) setShowAssetsTree(true);

    setUploadingCount((c) => c + files.length);

    const col = project.collections.find((c) => c.id === collectionId);
    const row = col?.rows.find((r) => r.id === rowId);
    if (!col || !row) {
      setUploadingCount((c) => Math.max(0, c - files.length));
      return;
    }

    // Upload sequentially to keep it simple (and nicer error behavior)
    const nextProject: Project = structuredClone(project);

    const nextCol = nextProject.collections.find((c) => c.id === collectionId)!;
    const nextRow = nextCol.rows.find((r) => r.id === rowId)!;
    nextRow.assets = nextRow.assets ?? [];

    for (const f of files) {
      const assetId = crypto.randomUUID();
      const safeName = sanitizeSegment(f.name) || "file";
      // Compress images for web storage; desktop vaults keep full-res originals.
      const uploadFile = isDesktop ? f : await compressImageForWeb(f);

      let path: string;
      if (isDesktop) {
        const colSlug = colVaultSegments(nextCol.folderPath, nextCol.name).join("/");
        const firstField = nextCol.schema[0];
        const entityKey = firstField
          ? String(nextRow.values[firstField.id] ?? "") || rowId
          : rowId;
        path = `${colSlug}/${entityKey}/${safeName}`;
      } else {
        path = `${userId}/${nextProject.id}/${collectionId}/${rowId}/${assetId}_${safeName}`;
      }

      try {
        await platform.uploadAsset(uploadFile, path);
      } catch (uploadErr: any) {
        setUploadingCount((c) => Math.max(0, c - 1));
        await appModal.alert(t("alert.uploadFailedFor").replace("{name}", f.name).replace("{err}", uploadErr.message), { title: t("alert.uploadFailed") });
        continue;
      }

      nextRow.assets.push({
        id: assetId,
        name: f.name,
        mime: uploadFile.type || f.type || "application/octet-stream",
        size: uploadFile.size,
        path,
        createdAt: new Date().toISOString(),
      });

      // Pre-sign image URLs immediately so thumbnails load without clicking "Open"
      if ((f.type || "").startsWith("image/")) {
        getSignedAssetUrl(path);
        if (!nextRow.profileAssetId) {
          nextRow.profileAssetId = assetId;
        }
      }

      setUploadingCount((c) => Math.max(0, c - 1));
    }

    setProject(nextProject);
    await saveProjectToSupabase(nextProject);
  };

  const deleteEntityAsset = async (collectionId: Id, rowId: Id, assetId: Id) => {
    if (!project || !projectRowId) return;

    const col = project.collections.find((c) => c.id === collectionId);
    const row = col?.rows.find((r) => r.id === rowId);
    const asset = row?.assets?.find((a) => a.id === assetId);
    if (!col || !row || !asset) return;

    try {
      await platform.deleteAsset(asset.path);
    } catch (removeErr: any) {
      await appModal.alert(t("alert.deleteFailedErr").replace("{err}", removeErr.message), { title: t("alert.deleteFailed") });
      return;
    }

    const nextProject: Project = structuredClone(project);
    const nextCol = nextProject.collections.find((c) => c.id === collectionId)!;
    const nextRow = nextCol.rows.find((r) => r.id === rowId)!;

    nextRow.assets = (nextRow.assets ?? []).filter((a) => a.id !== assetId);
    if (nextRow.profileAssetId === assetId) {
      nextRow.profileAssetId = nextRow.assets.find((a) => (a.mime || "").startsWith("image/"))?.id ?? undefined;
    }

    // If this asset was used as a world map's image, drop the now-dead reference so
    // nothing stale is persisted. The map shows its "image missing — replace it" prompt.
    if (nextProject.view?.worldMapImagePath === asset.path) {
      delete nextProject.view.worldMapImagePath;
    }
    for (const m of nextProject.worldMaps ?? []) {
      if (m.imagePath === asset.path) delete m.imagePath;
    }

    setProject(nextProject);
    await saveProjectToSupabase(nextProject);
  };

  const renameEntityAsset = async (collectionId: Id, rowId: Id, assetId: Id, typedBase?: string) => {
    if (!project || !projectRowId) return;
    const col = project.collections.find((c) => c.id === collectionId);
    const row = col?.rows.find((r) => r.id === rowId);
    const asset = row?.assets?.find((a) => a.id === assetId);
    if (!col || !row || !asset) return;

    // Preserve the file extension.
    const dot = asset.name.lastIndexOf(".");
    const ext = dot >= 0 ? asset.name.slice(dot) : "";
    const currentBase = dot >= 0 ? asset.name.slice(0, dot) : asset.name;

    const input = typedBase ?? await appModal.prompt({
      title: t("dlg.renameAsset"),
      message: t("dlg.renameAssetMsg"),
      defaultValue: currentBase,
      placeholder: t("dlg.phFileName"),
      confirmText: t("common.rename"),
      cancelText: t("common.cancel"),
    });
    if (!input) return;
    let base = input.trim();
    if (ext && base.toLowerCase().endsWith(ext.toLowerCase())) base = base.slice(0, -ext.length);
    const newName = (sanitizeSegment(base) || "file") + ext;
    if (newName === asset.name) return;

    // New storage path = same directory, new filename.
    const slash = asset.path.lastIndexOf("/");
    const dir = slash >= 0 ? asset.path.slice(0, slash) : "";
    const newPath = (dir ? dir + "/" : "") + newName;

    try {
      await platform.renameAssetFile(asset.path, newPath);
    } catch (e: any) {
      await appModal.alert(t("alert.renameFailedErr").replace("{err}", String(e?.message ?? e)), { title: t("alert.renameFailed") });
      return;
    }

    const nextProject: Project = structuredClone(project);
    const nextAsset = nextProject.collections
      .find((c) => c.id === collectionId)!
      .rows.find((r) => r.id === rowId)!
      .assets!.find((a) => a.id === assetId)!;
    nextAsset.name = newName;
    nextAsset.path = newPath;

    // Update cached signed URL key if present.
    setAssetUrlCache((prev) => {
      if (!prev[asset.path]) return prev;
      const { [asset.path]: url, ...rest } = prev;
      return { ...rest, [newPath]: url };
    });

    setProject(nextProject);
    await saveProjectToSupabase(nextProject);
  };

  const setEntityProfileAsset = async (collectionId: Id, rowId: Id, assetId: Id) => {
    if (!project || !projectRowId) return;

    const nextProject: Project = structuredClone(project);
    const nextCol = nextProject.collections.find((c) => c.id === collectionId);
    const nextRow = nextCol?.rows.find((r) => r.id === rowId);
    if (!nextCol || !nextRow) return;

    nextRow.profileAssetId = assetId;

    setProject(nextProject);
    await saveProjectToSupabase(nextProject);
  };

  // Viewer settings for one image (frames grid, preview FPS, sharp/smooth). null = reset.
  const updateAssetSprite = (collectionId: Id, rowId: Id, assetId: Id, patch: Partial<AssetSpriteSettings> | null) => {
    setProject((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        collections: prev.collections.map((c) => c.id !== collectionId ? c : {
          ...c,
          rows: c.rows.map((r) => r.id !== rowId ? r : {
            ...r,
            assets: (r.assets ?? []).map((a) => {
              if (a.id !== assetId) return a;
              const next: AssetSpriteSettings = patch === null ? {} : { ...(a.sprite ?? {}), ...patch };
              for (const k of Object.keys(next) as (keyof AssetSpriteSettings)[]) if (next[k] === undefined) delete next[k];
              const { sprite: _old, ...rest } = a;
              return Object.keys(next).length ? { ...rest, sprite: next } : rest;
            }),
          }),
        }),
      };
    });
  };

  const confirmDeleteAsset = async (collectionId: Id, rowId: Id, assetId: Id) => {
    const ok = await appModal.confirm({ title: t("asset.deleteQ"), message: t("asset.deleteMsg"), confirmText: t("common.delete"), cancelText: t("common.cancel"), danger: true });
    if (ok) await deleteEntityAsset(collectionId, rowId, assetId);
  };

  // Rename an entity from the Assets tree (renames its ID — the asset folder name —
  // which updateCollectionCell reflects into the collection + moves the vault folder).
  const renameEntity = async (collectionId: Id, rowId: Id) => {
    const col = project?.collections.find((c) => c.id === collectionId);
    const row = col?.rows.find((r) => r.id === rowId);
    if (!col || !row) return;
    const current = String(row.values["id"] ?? "");
    const next = await appModal.prompt({
      title: t("dlg.renameRecord"),
      message: t("dlg.renameRecordMsg"),
      defaultValue: current,
      placeholder: t("dlg.phRecordId"),
      confirmText: t("common.rename"),
      cancelText: t("common.cancel"),
    });
    if (!next || next.trim() === current) return;
    updateCollectionCell(collectionId, rowId, "id", next.trim());
  };

  const exportAssetsZip = async (collectionIds?: Id[]) => {
    if (!project || !userId) return;
    trackFeature("export", { what: "assets", format: "zip" });

    const { default: JSZip } = await import("jszip");
    const zip = new JSZip();
    const cols = collectionIds ? project.collections.filter((c) => collectionIds.includes(c.id)) : project.collections;

    for (const col of cols) {
      const colFolder = zip.folder(sanitizeSegment(col.name) || sanitizeSegment(col.id) || "Table")!;
      for (const row of col.rows) {
        const entityName = getRowLabel(row) || row.id;
        const entityFolder = colFolder.folder(sanitizeSegment(entityName) || sanitizeSegment(row.id) || "Record")!;

        const assets = row.assets ?? [];
        for (const asset of assets) {
          const url = await getSignedAssetUrl(asset.path);
          if (!url) continue;

          const res = await fetch(url);
          if (!res.ok) continue;

          const blob = await res.blob();
          const fileName = sanitizeSegment(asset.name) || `${asset.id}`;
          entityFolder.file(fileName, blob);
        }
      }
    }

    const outBlob = await zip.generateAsync({ type: "blob" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(outBlob);
    a.download = `${sanitizeSegment(project.name) || "project"}_assets.zip`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(a.href);
  };

  const [columnWidths, setColumnWidths] = useState<Record<string, number>>({});
  const columnWidthsLoadedForProject = useRef<Id | null>(null);
  const activeResizeRef = useRef<{ fieldKey: string; startX: number; startWidth: number } | null>(null);


  // Open beside (replaced the Dual view layout, 15 Dec 2026): one pane by default; a
  // document, record, table, condition or (web) the Timeline / World map can open in a
  // second pane (Alt+click, right-click → Open beside, Quick open, Tools menu).
  // Pane kinds: "page" = the active document / record page (owns the link tools),
  // "page2" = a second document / record page, "data" = the active table, asset browser
  // or condition, "data2" = a second one beside it, "tool" = Timeline or World map (web
  // only; desktop keeps its windows). Clicking into a pane focuses it; a "page2" /
  // "data2" pane then becomes the active page / data pane.
  const [split, setSplit] = useState<SplitState | null>(null);
  const [otherPage, setOtherPage] = useState<PageRef | null>(null);
  const [otherData, setOtherData] = useState<DataRef | null>(null);
  // focusView = what the single pane shows when nothing is open beside.
  const [focusView, setFocusViewRaw] = useState<"doc" | "collection" | "dataset">("doc");
  // Phones (≤700px): no side panel; the sidebar opens as a drawer from the top bar.
  const [isPhone, setIsPhone] = useState(() => typeof window !== "undefined" && !!window.matchMedia?.("(max-width: 700px)").matches);
  const [drawerOpen, setDrawerOpen] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia?.("(max-width: 700px)");
    if (!mq) return;
    const on = () => setIsPhone(mq.matches);
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, []);
  // What the data slot shows (table vs condition), kept apart from focusView so opening
  // a document doesn't flip a condition shown beside it back to its table.
  const [dataView, setDataView] = useState<"collection" | "dataset">("collection");
  const [dualTool, setDualTool] = useState<"timeline" | "worldmap" | null>(null);
  const splitRef = useRef<SplitState | null>(split);
  splitRef.current = split;
  const otherPageRef = useRef<PageRef | null>(otherPage);
  otherPageRef.current = otherPage;
  const otherDataRef = useRef<DataRef | null>(otherData);
  otherDataRef.current = otherData;
  const activeDataRef = useRef<DataRef | null>(null);
  const focusViewRef = useRef(focusView);
  focusViewRef.current = focusView;
  const dataViewRef = useRef(dataView);
  dataViewRef.current = dataView;
  const activePageRef = useRef<PageRef | null>(null);
  const closeLinkEditorRef = useRef<() => void>(() => {});
  const openBesideRef = useRef<(t: BesideTarget) => void>(() => {});
  const besideAltAtRef = useRef(0);
  const focusOtherDataRef = useRef<(ref: DataRef) => boolean>(() => false);
  const commitSplit = useCallback((s: SplitState | null) => {
    splitRef.current = s;
    setSplit(s);
  }, []);
  const commitOtherPage = useCallback((r: PageRef | null) => {
    otherPageRef.current = r;
    setOtherPage(r);
  }, []);
  const commitOtherData = useCallback((r: DataRef | null) => {
    otherDataRef.current = r;
    setOtherData(r);
  }, []);
  // Show a table, asset browser or condition in the active data slot.
  const setActiveData = useCallback((ref: DataRef) => {
    const v = "datasetId" in ref ? "dataset" : "collection";
    if ("datasetId" in ref) {
      setActiveDatasetId(ref.datasetId);
    } else {
      setActiveCollectionId(ref.collectionId);
      setAssetBrowserCol(ref.assets ? ref.collectionId : null);
    }
    dataViewRef.current = v;
    setDataView(v);
    activeDataRef.current = ref;
  }, []);
  // The second data pane becomes the active one (its pane is the only data pane left).
  const promoteOtherData = useCallback(() => {
    const o = otherDataRef.current;
    if (o) setActiveData(o);
    commitOtherData(null);
  }, [setActiveData, commitOtherData]);
  // Show a page (document or record) in the active page slot.
  const setActivePage = useCallback((ref: PageRef | null) => {
    if (!ref) { setRecordPage(null); return; }
    if ("docId" in ref) {
      setActiveDocId(ref.docId);
      setRecordPage(null);
    } else {
      // The active table stays as it is: it may be showing in the other pane.
      setRecordPage({ collectionId: ref.collectionId, rowId: ref.rowId });
    }
    activePageRef.current = ref;
  }, []);
  // The second page becomes the active one (its pane is the only page left).
  const promoteOtherPage = useCallback(() => {
    const o = otherPageRef.current;
    if (o) setActivePage(o);
    commitOtherPage(null);
    closeLinkEditorRef.current();
  }, [setActivePage, commitOtherPage]);
  // Every "open" path calls this: with one pane it switches what the pane shows (as
  // before); with two it shows the item in the pane of its kind, or replaces the
  // focused pane.
  const setFocusView = useCallback((arg: "doc" | "collection" | "dataset" | ((p: "doc" | "collection" | "dataset") => "doc" | "collection" | "dataset")) => {
    const v = typeof arg === "function" ? arg(focusViewRef.current) : arg;
    focusViewRef.current = v;
    setFocusViewRaw(v);
    if (v !== "doc") { dataViewRef.current = v; setDataView(v); }
    const s = splitRef.current;
    if (!s) return;
    const want: PaneKind = v === "doc" ? "page" : "data";
    const kinds: PaneKind[] = [s.a, s.b];
    const has = kinds.indexOf(want);
    if (has >= 0) {
      if (s.focus !== has) commitSplit({ ...s, focus: has as 0 | 1 });
      return;
    }
    const f = s.focus;
    const o = (1 - f) as 0 | 1;
    if (kinds[f] === "page" && kinds[o] === "page2") { promoteOtherPage(); kinds[o] = "page"; }
    if (kinds[f] === "data" && kinds[o] === "data2") { promoteOtherData(); kinds[o] = "data"; }
    if (kinds[f] === "tool") setDualTool(null);
    kinds[f] = want;
    commitSplit({ a: kinds[0], b: kinds[1], focus: f });
  }, [commitSplit, promoteOtherPage, promoteOtherData]);
  const [activeDatasetId, setActiveDatasetId] = useState<Id | null>(null);
  // When set, the primary editor slot shows a record "as a page" instead of a document.
  const [recordPage, setRecordPage] = useState<{ collectionId: Id; rowId: Id } | null>(null);
  // Picking something in the drawer closes it.
  useEffect(() => { setDrawerOpen(false); }, [activeDocId, activeCollectionId, recordPage, focusView]);
  // First steps: opening a record as a page ticks that step.

  // Warm signed URLs for every image asset of the open record page (for the carousel).
  useEffect(() => {
    if (!recordPage || !project) return;
    const row = project.collections.find((c) => c.id === recordPage.collectionId)?.rows.find((r) => r.id === recordPage.rowId);
    for (const a of row?.assets ?? []) {
      if ((a.mime || "").startsWith("image/") && a.path) getSignedAssetUrl(a.path);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recordPage, project]);
  const showLeftPanel = true;
  // The panes on screen, in order (one, or two with Open beside).
  const splitKinds: PaneKind[] = split ? [split.a, split.b] : [focusView === "doc" ? "page" : "data"];
  const dualToolActive = !!split && !!dualTool && !isDesktop && splitKinds.includes("tool");
  // The data slot hosts either the table/database editor or the Dataset view.
  const rightShowsDataset = dataView === "dataset";
  const showRightPanel = splitKinds.includes("data");
  // The pane sidebar clicks go to (the one with the accent line). The sidebar marks
  // only what that pane shows, so it's always clear where the next click lands.
  const focusedPaneKind: PaneKind = split ? splitKinds[split.focus] : splitKinds[0];

  // ✅ Timeline overlay height (draggable)
  const defaultTimelineHeight = useMemo(() => {
    const vh = typeof window !== "undefined" ? window.innerHeight : 900;
    return Math.max(240, Math.min(420, Math.round(vh * 0.35)));
  }, []);
  const [timelineHeight, setTimelineHeight] = useState<number>(defaultTimelineHeight);
  const timelineDragRef = useRef<{ startY: number; startH: number } | null>(null);

  const clampTimelineHeight = useCallback((h: number) => {
    const vh = typeof window !== "undefined" ? window.innerHeight : 900;
    // leave room for top bar / browser chrome, prevent going off-screen
    const max = Math.max(260, Math.min(900, vh - 120));
    return Math.max(220, Math.min(max, h));
  }, []);

  // ✅ Load saved panel visibility + timeline height from project.view (once per project)
  const panelPrefsLoadedForProject = useRef<Id | null>(null);
  useEffect(() => {
    if (!project?.id) return;
    if (panelPrefsLoadedForProject.current === project.id) return;
    panelPrefsLoadedForProject.current = project.id;

    const v = project.view ?? {};
    // Open beside panes are per session: every project opens with one pane.
    commitSplit(null);
    commitOtherPage(null);
    commitOtherData(null);
    setDualTool(null);
    setFocusView(v.uiFocusView === "collection" ? "collection" : v.uiFocusView === "dataset" ? "dataset" : "doc");
    setActiveDatasetId(v.activeDatasetId ?? null);
    setShowAssetsTree(v.uiShowAssetsTree === true);
    setShowDialogueTree(v.uiShowDialogueTree === true);

    const savedH = (v as any).uiTimelineHeight;
    if (typeof savedH === "number" && Number.isFinite(savedH)) {
      setTimelineHeight(clampTimelineHeight(savedH));
    } else {
      setTimelineHeight(clampTimelineHeight(defaultTimelineHeight));
    }

    // Restore the saved sidebar / pane sizes (one pane = 2 panels; older Dual view
    // layouts saved 3, which are ignored).
    const savedSizes = (v as any).uiPanelSizes;
    if (Array.isArray(savedSizes) && savedSizes.length === 2) {
      setPanelSizes(savedSizes);
      requestAnimationFrame(() => {
        panelGroupRef.current?.setLayout(savedSizes);
      });
    } else {
      setPanelSizes([]);
    }
  }, [project?.id, clampTimelineHeight, defaultTimelineHeight]);

  // ✅ Persist panel visibility + timeline height into project.view so it survives reloads
  useEffect(() => {
    if (!project) return;

    setProject((prev) => {
      if (!prev) return prev;
      const v = prev.view ?? {};
      const nextH = clampTimelineHeight(timelineHeight);

      if (
        v.uiFocusView === focusView &&
        v.uiShowAssetsTree === showAssetsTree &&
        v.uiShowDialogueTree === showDialogueTree &&
        (v.activeDatasetId ?? null) === (activeDatasetId ?? null) &&
        (v as any).uiTimelineHeight === nextH &&
        JSON.stringify((v as any).uiPanelSizes) === JSON.stringify(panelSizes)
      ) {
        return prev;
      }

      return {
        ...prev,
        view: {
          ...v,
          uiFocusView: focusView,
          uiShowAssetsTree: showAssetsTree,
          uiShowDialogueTree: showDialogueTree,
          activeDatasetId: activeDatasetId ?? undefined,
          uiTimelineHeight: nextH,
          uiPanelSizes: panelSizes.length > 0 ? panelSizes : (v as any).uiPanelSizes,
        },
      };
    });
  }, [project?.id, focusView, showAssetsTree, showDialogueTree, activeDatasetId, timelineHeight, panelSizes, clampTimelineHeight]);

  // Open beside: drop a second page that was deleted or now shows the same thing as
  // the active page, and a tool pane whose tool was closed.
  const closePaneRef = useRef<(i: 0 | 1, reopenTool?: boolean) => void>(() => {});
  useEffect(() => {
    if (!split || !project) return;
    const kinds: PaneKind[] = [split.a, split.b];
    const i2 = kinds.indexOf("page2");
    if (i2 >= 0) {
      const o = otherPage;
      const exists = !!o && ("docId" in o
        ? project.documents.some((d) => d.id === o.docId)
        : !!project.collections.find((c) => c.id === o.collectionId)?.rows.some((r) => r.id === o.rowId));
      if (!exists || samePageRef(activePageRef.current, o)) { closePaneRef.current(i2 as 0 | 1); return; }
    }
    const id2 = kinds.indexOf("data2");
    if (id2 >= 0) {
      const o = otherData;
      const exists = !!o && ("datasetId" in o
        ? getDatasets(project).some((d) => d.id === o.datasetId)
        : project.collections.some((c) => c.id === o.collectionId));
      if (!exists || sameDataRef(activeDataRef.current, o)) { closePaneRef.current(id2 as 0 | 1); return; }
    }
    const it = kinds.indexOf("tool");
    if (it >= 0 && (!dualTool || isDesktop)) closePaneRef.current(it as 0 | 1, false);
  }, [split, otherPage, otherData, activeDocId, recordPage, activeCollectionId, assetBrowserCol, activeDatasetId, dataView, project?.documents, project?.collections, project?.datasets, dualTool]);
  // Two panes start at half each; closing one gives the space back.
  const paneCount = splitKinds.length;
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      const g = panelGroupRef.current;
      if (!g) return;
      const side = g.getLayout()[0] ?? 20;
      try {
        g.setLayout(paneCount === 2 ? [side, (100 - side) / 2, (100 - side) / 2] : [side, 100 - side]);
      } catch { /* layout not ready yet */ }
    });
    return () => cancelAnimationFrame(id);
  }, [paneCount]);

  // ✅ Keep timeline height within the viewport on window resize
  useEffect(() => {
    const onResize = () => setTimelineHeight((h) => clampTimelineHeight(h));
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [clampTimelineHeight]);

  // ✅ Load saved sidebar folder collapse state from project.view (once per project)
  useEffect(() => {
    if (!project?.id) return;
    if (sidebarGroupPrefsLoadedForProject.current === project.id) return;
    sidebarGroupPrefsLoadedForProject.current = project.id;

    const v = project.view ?? {};

    setCollapsedDocumentGroups(
      v.uiCollapsedDocumentGroups && typeof v.uiCollapsedDocumentGroups === "object"
        ? v.uiCollapsedDocumentGroups
        : {}
    );

    setCollapsedCollectionGroups(
      v.uiCollapsedCollectionGroups && typeof v.uiCollapsedCollectionGroups === "object"
        ? v.uiCollapsedCollectionGroups
        : {}
    );
  }, [project?.id]);

  // ✅ Persist sidebar folder collapse state into project.view so it survives reloads
  useEffect(() => {
    if (!project) return;
    if (sidebarGroupPrefsLoadedForProject.current !== project.id) return;

    setProject((prev) => {
      if (!prev) return prev;

      const v = prev.view ?? {};
      const prevDocGroups = v.uiCollapsedDocumentGroups ?? {};
      const prevColGroups = v.uiCollapsedCollectionGroups ?? {};

      if (
        JSON.stringify(prevDocGroups) === JSON.stringify(collapsedDocumentGroups) &&
        JSON.stringify(prevColGroups) === JSON.stringify(collapsedCollectionGroups)
      ) {
        return prev;
      }

      return {
        ...prev,
        view: {
          ...v,
          uiCollapsedDocumentGroups: collapsedDocumentGroups,
          uiCollapsedCollectionGroups: collapsedCollectionGroups,
        },
      };
    });
  }, [project?.id, collapsedDocumentGroups, collapsedCollectionGroups]);

  // ✅ Load saved column widths from project.view (once per project)
  useEffect(() => {
    if (!project?.id) return;
    if (columnWidthsLoadedForProject.current === project.id) return;
    columnWidthsLoadedForProject.current = project.id;

    const saved = (project.view as any)?.uiColumnWidths;
    if (saved && typeof saved === "object") {
      setColumnWidths(saved);
    } else {
      setColumnWidths({});
    }
  }, [project?.id]);

  // ✅ Persist column widths into project.view
  useEffect(() => {
    if (!project) return;
    if (columnWidthsLoadedForProject.current !== project.id) return;

    setProject((prev) => {
      if (!prev) return prev;
      const v = prev.view ?? {};
      const existing = (v as any).uiColumnWidths ?? {};
      if (JSON.stringify(existing) === JSON.stringify(columnWidths)) return prev;
      return { ...prev, view: { ...v, uiColumnWidths: columnWidths } };
    });
  }, [project?.id, columnWidths]);

  const [timelineCoverUrls, setTimelineCoverUrls] = useState<Record<number, string>>({});

  useEffect(() => {
    let cancelled = false;

    const buildCoverUrls = async () => {
      if (!project) {
        setTimelineCoverUrls({});
        return;
      }

      const raw = (project.view as any)?.timelineCovers;

      // Support BOTH shapes (in case your file still has the older array type):
      // - Record<number, string> where value = storage path
      // - TimelineCover[] where each item has { position, asset { path } } OR { position, path }
      const pathByBeat: Record<number, string> = {};

      if (Array.isArray(raw)) {
        for (const item of raw) {
          const beat = Number(item?.position);
          const path = String(item?.path ?? item?.asset?.path ?? "");
          if (!Number.isFinite(beat) || !path) continue;
          pathByBeat[beat] = path;
        }
      } else if (raw && typeof raw === "object") {
        for (const [k, v] of Object.entries(raw)) {
          const beat = Number(k);
          const path = String(v ?? "");
          if (!Number.isFinite(beat) || !path) continue;
          pathByBeat[beat] = path;
        }
      }

      const out: Record<number, string> = {};
      for (const [beatStr, path] of Object.entries(pathByBeat)) {
        const url = await getSignedAssetUrl(path);
        if (url) out[Number(beatStr)] = url;
      }

      if (!cancelled) setTimelineCoverUrls(out);
    };

    buildCoverUrls();

    return () => {
      cancelled = true;
    };
  }, [project]);


  // Sign world map image URL whenever the storage path changes
  useEffect(() => {
    let cancelled = false;
    const path = project?.view?.worldMapImagePath;
    if (!path) { setWorldMapImageUrl(null); return; }
    getSignedAssetUrl(path).then((url) => {
      if (!cancelled) setWorldMapImageUrl(url ?? null);
    });
    return () => { cancelled = true; };
  }, [project?.view?.worldMapImagePath]);

  const beginTimelineResize = (e: React.MouseEvent) => {
    e.preventDefault();
    timelineDragRef.current = { startY: e.clientY, startH: timelineHeight };

    const onMove = (ev: MouseEvent) => {
      if (!timelineDragRef.current) return;
      const dy = timelineDragRef.current.startY - ev.clientY; // drag up increases height
      const next = clampTimelineHeight(timelineDragRef.current.startH + dy);
      setTimelineHeight(next);
    };

    const onUp = () => {
      timelineDragRef.current = null;
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };


  /** ---------- Project name editing (✅ #5) ---------- */
  const [editingProjectName, setEditingProjectName] = useState(false);
  const [projectNameDraft, setProjectNameDraft] = useState("");

  // Web multi-project switcher
  const [webProjects, setWebProjects] = useState<ProjectSummary[]>([]);
  const [projectSwitcherOpen, setProjectSwitcherOpen] = useState(false);
  const projectSwitcherRef = useRef<HTMLDivElement | null>(null);
  const projectNameInputRef = useRef<HTMLInputElement | null>(null);

  /** ---------- Linking flow ---------- */
  type AnchorRect = {
    left: number;
    top: number;
    right: number;
    bottom: number;
    width: number;
    height: number;
  };

  const [linkingSelection, setLinkingSelection] = useState<{
    start: number;
    end: number;
    text: string;
  } | null>(null);

  const [linkPopoverAnchorRect, setLinkPopoverAnchorRect] = useState<AnchorRect | null>(null);
  const [caretLinkId, setCaretLinkId] = useState<Id | null>(null);

  const [, setLinkingCollectionId] = useState<Id | "">("");
  const [, setLinkingEntityId] = useState<Id | "">("");
  const [editingLinkId, setEditingLinkId] = useState<Id | null>(null);
  // The record picker opened for a selection (Link / Ctrl+L) or a chip's "Change…".
  const [linkPicker, setLinkPicker] = useState<{
    anchor: PickerAnchor;
    start: number;
    end: number;
    text: string;
    linkId?: Id;
  } | null>(null);

  const [, setLinkingNotice] = useState<string | null>(null);

  // Imperative handle into the live editor for creating/updating/removing link chips.
  const linkApiRef = useRef<LinkEditorApi | null>(null);

  // Resolve a record's display label (name, id fallback) for link chips.
  const labelResolver = useCallback<LabelResolver>((collectionId, entityId) => {
    const col = projectRef.current?.collections.find((c) => c.id === collectionId);
    const row = col?.rows.find((r) => r.id === entityId);
    if (!row) return null;
    return String(row.values["name"] || row.values["id"] || row.id);
  }, []);
  const colorResolver = useCallback((collectionId: Id) =>
    projectRef.current?.collections.find((c) => c.id === collectionId)?.color, []);

  /** ---------- Derived ---------- */
  const activeDoc = project?.documents.find((d) => d.id === activeDocId) ?? null;

  // The record currently open "as a page" (null when editing a document).
  const recordPageCollection = recordPage ? project?.collections.find((c) => c.id === recordPage.collectionId) ?? null : null;
  const recordPageRow = recordPage ? recordPageCollection?.rows.find((r) => r.id === recordPage.rowId) ?? null : null;
  const showRecordPage = !!(recordPage && recordPageRow);
  // The active page slot's item (what the "page" pane shows).
  const activePage: PageRef | null = showRecordPage ? { collectionId: recordPage!.collectionId, rowId: recordPage!.rowId } : activeDocId ? { docId: activeDocId } : null;
  activePageRef.current = activePage;

  // The active rich-text editing target's links + plain text. Documents and record
  // descriptions share the same linking machinery, keyed off whichever is open.
  const activeEditorLinks: EntityLink[] = showRecordPage ? recordPageRow!.descriptionLinks ?? [] : activeDoc?.entityLinks ?? [];
  const activeEditorContent: string = showRecordPage ? String(recordPageRow!.values["description"] ?? "") : activeDoc?.content ?? "";
  const hasActiveEditor = showRecordPage || !!activeDoc;

  const editingLink =
    editingLinkId && hasActiveEditor
      ? activeEditorLinks.find((l) => l.id === editingLinkId) ?? null
      : null;


  // ✅ Disable "Create link" when the current selection overlaps any existing link.
  // (User should click the highlighted link to edit/unlink instead.)
  const selectionOverlapsExistingLink =
    hasActiveEditor &&
    !!linkingSelection &&
    !editingLinkId &&
    activeEditorLinks.some(
      (l) => !(linkingSelection.end <= l.start || linkingSelection.start >= l.end)
    );

  const activeCollection = project?.collections.find((c) => c.id === activeCollectionId) ?? null;
  // Find box + column sort per table, for this session only (view state, never saved).
  const [tableViews, setTableViews] = useState<Record<string, TableViewState>>({});
  const patchTableView = (collectionId: Id, patch: Partial<TableViewState>) =>
    setTableViews((prev) => ({ ...prev, [collectionId]: { ...(prev[collectionId] ?? EMPTY_TABLE_VIEW), ...patch } }));
  const showAssetBrowser = !!(activeCollection && assetBrowserCol === activeCollection.id && activeCollection.assetsEnabled !== false);
  const timelineEnabled = project?.view?.timelineEnabled ?? false;
  const timelineLabels = project?.timelineLabels ?? [];
  const timelineStyle = project?.view?.timelineStyle ?? "section";
  const timelineLine = project?.timelineLine ?? { docs: [], pins: [] };
  const datasets = getDatasets(project);
  const activeDataset = datasets.find((d) => d.id === activeDatasetId) ?? datasets[0] ?? null;
  // What the active data pane shows.
  const activeData: DataRef | null = rightShowsDataset
    ? activeDataset ? { datasetId: activeDataset.id } : null
    : activeCollection ? { collectionId: activeCollection.id, assets: showAssetBrowser } : null;
  activeDataRef.current = activeData;

  const wikiSettings = project?.view?.wiki;

  // What reaches the published wiki: its pages, its tables' records, and any record
  // linked from those (shown in link previews). Wiki-only controls (Redact, Spoiler,
  // property visibility) appear only there. null = no published wiki.
  const wikiReach = useMemo(() => {
    const w = project?.view?.wiki;
    // Before the first publish, the pages and tables ticked in the publish dialog
    // count too (saved when the dialog closes), so secrets can be marked before
    // anything goes live.
    const planned = !w?.published && Array.isArray(w?.includedDocumentIds) && Array.isArray(w?.includedCollectionIds);
    if (!project || !w || (!w.published && !planned)) return null;
    const docs = new Set<Id>(Array.isArray(w.includedDocumentIds) ? w.includedDocumentIds : project.documents.map((d) => d.id));
    const cols = new Set<Id>(Array.isArray(w.includedCollectionIds) ? w.includedCollectionIds : project.collections.map((c) => c.id));
    const recs = new Set<string>();
    for (const d of project.documents) if (docs.has(d.id)) for (const l of d.entityLinks ?? []) recs.add(`${l.collectionId}:${l.entityId}`);
    for (const c of project.collections) {
      if (!cols.has(c.id)) continue;
      for (const r of c.rows) {
        recs.add(`${c.id}:${r.id}`);
        for (const l of r.descriptionLinks ?? []) recs.add(`${l.collectionId}:${l.entityId}`);
      }
    }
    return { docs, cols, recs };
  }, [project?.documents, project?.collections, project?.view?.wiki]); // eslint-disable-line react-hooks/exhaustive-deps
  const recordOnWiki = (cid: Id, rid: Id) => !!wikiReach?.recs.has(`${cid}:${rid}`);
  const tableOnWiki = (c: Collection) => !!wikiReach && (wikiReach.cols.has(c.id) || c.rows.some((r) => wikiReach.recs.has(`${c.id}:${r.id}`)));
  // Desktop publishes through the linked web copy, so an unlinked vault (e.g. an
  // imported project that once had a wiki) never shows wiki badges.
  const wikiIsPublished = !!wikiSettings?.published && (!isDesktop || !!syncMeta);

  // Free plan caps document count; Pro is unlimited. (Desktop has no Pro gate.)
  const atFreeDocLimit =
    !isDesktop && !profile?.is_pro && ownDocCount(project) >= FREE_DOC_LIMIT;

  // Sidebar section header: click to collapse; actions show on hover / focus. The
  // explanation that used to sit behind an "i" badge is the header's tooltip now.
  const assetFileCount = useMemo(() => (project?.collections ?? []).reduce((n, c) => n + c.rows.reduce((m, r) => m + (r.assets?.length ?? 0), 0), 0), [project]);
  const datasetCount = getDatasets(project).length;
  const renderSideHead = (key: string, label: string, info: string, count: number | null, actions: React.ReactNode) => {
    if (isRail) {
      if (railSection !== key) return null;
      return (
        <div className="sb-head is-rail" data-testid={"side-head-" + key}>
          <span className="sb-head-title" title={info}>{label}{count !== null && <span className="sb-head-count">{count}</span>}</span>
          {actions && <span className="sb-head-acts">{actions}</span>}
        </div>
      );
    }
    const collapsed = !!sideCollapsed[key];
    return (
      <div className="sb-head" data-testid={"side-head-" + key}>
        <button type="button" className="sb-head-toggle" onClick={() => toggleSideSection(key)} aria-expanded={!collapsed} title={info}>
          <UiIcon name="chevronDown" size={12} className={"sb-chev" + (collapsed ? " is-collapsed" : "")} />
          <span>{label}</span>
          {count !== null && <span className="sb-head-count">{count}</span>}
        </button>
        {actions && <span className="sb-head-acts">{actions}</span>}
      </div>
    );
  };

  const publicDocIdSet = useMemo(() => {
    if (!project || !wikiIsPublished) return new Set<Id>();

    const ids = Array.isArray(wikiSettings?.includedDocumentIds)
      ? wikiSettings.includedDocumentIds
      : project.documents.map((d) => d.id);

    return new Set(ids);
  }, [project, wikiIsPublished, wikiSettings?.includedDocumentIds]);

  const publicCollectionIdSet = useMemo(() => {
    if (!project || !wikiIsPublished) return new Set<Id>();

    const ids = Array.isArray(wikiSettings?.includedCollectionIds)
      ? wikiSettings.includedCollectionIds
      : project.collections.map((c) => c.id);

    return new Set(ids);
  }, [project, wikiIsPublished, wikiSettings?.includedCollectionIds]);


  /** =========================
   *  Helpers
   *  ========================= */
  const getRowLabel = useCallback((row: CollectionRow): string => {
    return String(row.values["name"] || row.values["id"] || row.id);
  }, []);



  const slashItems = useMemo(() => {
    if (!project) return [];
    const out: Array<{
      collectionId: Id;
      collectionName: string;
      collectionColor?: string;
      entityId: Id;
      displayId?: string;
      label: string;
      summary?: string;
    }> = [];

    for (const col of project.collections) {
      // A short line under the name in the record picker: the first other text field
      // ("Warrior"), else the description's start.
      const extra = col.schema.filter((f) => f.id !== "id" && f.id !== "name" && f.id !== "description" && f.type !== "number");
      for (const row of col.rows) {
        const first = extra.map((f) => String(row.values[f.id] ?? "").trim()).find((v) => v && !v.startsWith("["));
        const desc = String(row.values["description"] ?? "").replace(/\s+/g, " ").trim();
        const summary = (first || desc).slice(0, 70);
        out.push({
          collectionId: col.id,
          collectionName: col.name,
          collectionColor: col.color,
          entityId: row.id,
          displayId: String(row.values["id"] ?? row.id),
          label: getRowLabel(row),
          summary: summary || undefined,
        });
      }
    }

    return out;
  }, [project, getRowLabel]);

  // Same records, in the shape LinkedTextField ("/" links in String cells) expects.
  const linkableRecords = useMemo<LinkableRecord[]>(
    () => slashItems.map(({ collectionColor, ...r }) => ({ ...r, color: collectionColor })),
    [slashItems]
  );

  // ✅ Timeline label click → open entity in right panel (collection + highlight + scroll)
  const openEntityInCollection = useCallback(
    (collectionId: Id, rowId: Id) => {
      // Ensure the collection editor is visible (focus mode → switch to it).
      setFocusView("collection");
      setAssetBrowserCol(null);

      setActiveCollectionId(collectionId);
      setActiveRowId(rowId);

      // Make the collection the highlighted item (clear any prior doc selection).
      setTreeSelection(new Set(["colitem:" + collectionId]));
      treeAnchorRef.current = "colitem:" + collectionId;

      // Expand the collection's ancestor folders so it's visible in the sidebar.
      const col = projectRef.current?.collections.find((c) => c.id === collectionId);
      const fp = col?.folderPath ?? [];
      if (fp.length) {
        setCollapsedCollectionGroups((prev) => {
          const next = { ...prev };
          for (let i = 1; i <= fp.length; i++) next[fp.slice(0, i).join("/")] = false;
          return next;
        });
      }

      // Wait a moment for the right panel table to render the new collection,
      // then scroll the row into view.
      setTimeout(() => {
        const el = document.querySelector(
          `[data-rowkey="${collectionId}:${rowId}"]`
        ) as HTMLElement | null;

        el?.scrollIntoView({ block: "nearest" });
      }, 50);
    },
    [setFocusView, setActiveCollectionId, setActiveRowId]
  );

  // Open a dataset in the dedicated Dataset view (focus mode swaps to it; dual mode
  // shows it in the right panel in place of the table editor).
  const openDataset = useCallback((id: Id) => {
    if (focusOtherDataRef.current({ datasetId: id })) return;
    setActiveDatasetId(id);
    setFocusView("dataset");
    setTreeSelection(new Set(["dataset:" + id]));
    treeAnchorRef.current = "dataset:" + id;
  }, []);

  const updateDataset = useCallback((next: Dataset) => {
    setProject((prev) =>
      prev ? { ...prev, datasets: getDatasets(prev).map((d) => (d.id === next.id ? next : d)) } : prev
    );
  }, []);

  const addDataset = useCallback(async () => {
    const name = await appModal.prompt({
      title: t("dlg.newCondition"),
      message: t("dlg.conditionName"),
      defaultValue: t("dlg.newCondition"),
      placeholder: t("dlg.phConditionName"),
      confirmText: t("common.create"),
      cancelText: t("common.cancel"),
    });
    if (!name || !name.trim()) return;
    const ds: Dataset = {
      id: newDatasetId(),
      name: name.trim(),
      fieldDefs: DEFAULT_DIALOGUE_FIELD_DEFS.map((d) => ({ ...d })),
      entries: [],
    };
    setProject((prev) => (prev ? { ...prev, datasets: [...getDatasets(prev), ds] } : prev));
    trackFeature("condition");
    setActiveDatasetId(ds.id);
    setFocusView("dataset");
  }, [appModal]);

  const renameDataset = useCallback(
    async (id: Id) => {
      const ds = getDatasets(projectRef.current).find((d) => d.id === id);
      const name = await appModal.prompt({
        title: t("cond.rename"),
        message: t("dlg.conditionName"),
        defaultValue: ds?.name ?? "",
        confirmText: t("common.rename"),
        cancelText: t("common.cancel"),
      });
      if (!name || !name.trim()) return;
      setProject((prev) =>
        prev ? { ...prev, datasets: getDatasets(prev).map((d) => (d.id === id ? { ...d, name: name.trim() } : d)) } : prev
      );
    },
    [appModal]
  );

  const deleteDataset = useCallback(
    async (id: Id) => {
      const ds = getDatasets(projectRef.current).find((d) => d.id === id);
      const ok = await appModal.confirm({
        title: t("dlg.deleteConditionQ"),
        message: t("dlg.deleteConditionMsg").replace("{name}", ds?.name ?? ""),
        confirmText: t("common.delete"),
        cancelText: t("common.cancel"),
        danger: true,
      });
      if (!ok) return;
      setProject((prev) => (prev ? { ...prev, datasets: getDatasets(prev).filter((d) => d.id !== id) } : prev));
      const o = otherDataRef.current;
      if (o && "datasetId" in o && o.datasetId === id) return; // its pane closes by itself
      setActiveDatasetId((cur) => (cur === id ? null : cur));
      setFocusView((fv) => (fv === "dataset" ? "doc" : fv));
    },
    [appModal]
  );

  const getCollectionColor = useCallback(
    (collectionId: Id): string | undefined => {
      const col = project?.collections.find((c) => c.id === collectionId);
      return col?.color;
    },
    [project]
  );

  const normalizeEntityDisplayId = useCallback((raw: string): string => {
    return String(raw ?? "")
      .trim()
      .replace(/\s+/g, "_")
      .replace(/[^a-zA-Z0-9_]+/g, "_")
      .replace(/_+/g, "_")
      .replace(/^_+/g, "")
      .toUpperCase();
  }, []);

  const finalizeEntityDisplayId = useCallback((raw: string): string => {
    return normalizeEntityDisplayId(raw).replace(/_+$/g, "");
  }, [normalizeEntityDisplayId]);

  const getUniqueDisplayIdSuggestion = useCallback(
    (collectionId: Id, rowId: Id, rawValue: string): string => {
      const normalized = finalizeEntityDisplayId(rawValue);
      if (!project) return normalized;

      const col = project.collections.find((c) => c.id === collectionId);
      if (!col) return normalized;

      const used = new Set(
        col.rows
          .filter((r) => r.id !== rowId)
          .map((r) => String(r.values["id"] ?? ""))
          .map((v) => finalizeEntityDisplayId(v))
          .filter(Boolean)
      );

      if (!normalized) return "";
      if (!used.has(normalized)) return normalized;

      let n = 1;
      let next = `${normalized}_${n}`;
      while (used.has(next)) {
        n++;
        next = `${normalized}_${n}`;
      }
      return next;
    },
    [project, finalizeEntityDisplayId]
  );

  // "Create “Mira” in Characters" from the record picker: a normal new row (ID from the
  // name, unique in its table), returned at once so the text can link to it.
  const createRecordFromLink = useCallback((collectionId: Id, name: string): PickerRecord | null => {
    const prev = projectRef.current;
    const col = prev?.collections.find((c) => c.id === collectionId);
    const clean = name.trim();
    if (!prev || !col || !clean) return null;
    const used = new Set(col.rows.map((r) => finalizeEntityDisplayId(String(r.values["id"] ?? ""))).filter(Boolean));
    const displayId = newRecordId(clean, col.name, col.rows.length, used);
    const rowId = `${col.id.toUpperCase()}_${Date.now()}_${col.rows.length + 1}`;
    const values: Record<string, string | number> = {};
    col.schema.forEach((f) => { values[f.id] = f.id === "id" ? displayId : f.id === "name" ? clean : f.type === "number" ? 0 : ""; });
    const hasName = col.schema.some((f) => f.id === "name");
    const row: CollectionRow = { id: rowId, values };
    const next = { ...prev, collections: prev.collections.map((c) => (c.id === col.id ? { ...c, rows: [...c.rows, row] } : c)) };
    projectRef.current = next; // so the chip's label resolves before React re-renders
    setProject((p) => (p ? { ...p, collections: p.collections.map((c) => (c.id === col.id && !c.rows.some((r) => r.id === rowId) ? { ...c, rows: [...c.rows, row] } : c)) } : p));
    trackFeature("record");
    trackFeature("link_picker", { action: "create" });
    return { collectionId: col.id, collectionName: col.name, color: col.color, entityId: rowId, displayId, label: hasName ? clean : displayId };
  }, [finalizeEntityDisplayId]);

  const linkPickerTables = useMemo(
    () => (project?.collections ?? []).map((c) => ({ id: c.id, name: c.name, color: c.color })),
    [project?.collections]
  );
  // Record icons in the picker (profile image, when it's already loaded).
  const pickerIconUrl = useCallback((rec: PickerRecord) => {
    const row = projectRef.current?.collections.find((c) => c.id === rec.collectionId)?.rows.find((r) => r.id === rec.entityId);
    const a = row?.profileAssetId ? row.assets?.find((x) => x.id === row.profileAssetId) : undefined;
    return a && (a.mime || "").startsWith("image/") ? assetUrlCache[a.path] ?? null : null;
  }, [assetUrlCache]);
  const linkPickerServices = useMemo<LinkPickerServices>(
    () => ({ createRecord: createRecordFromLink, iconUrl: pickerIconUrl, tables: linkPickerTables }),
    [createRecordFromLink, pickerIconUrl, linkPickerTables]
  );
  const pickerData = useMemo(() => fromLinkItems(slashItems), [slashItems]);

  const toggleCollectionAssetsEnabled = useCallback((collectionId: Id) => {
    setProject((prev) => {
      if (!prev) return prev;

      return {
        ...prev,
        collections: prev.collections.map((c) =>
          c.id === collectionId
            ? { ...c, assetsEnabled: !(c.assetsEnabled !== false) }
            : c
        ),
      };
    });
  }, []);

  // View only: what the author sees in this table. The wiki has its own setting
  // (setColumnWikiVisibility), so hiding a column here never changes the wiki.
  const setColumnHidden = (collectionId: Id, fieldId: Id, hide: boolean) => {
    if (hide && tableViews[collectionId]?.sort?.fieldId === fieldId) patchTableView(collectionId, { sort: null });
    setProject((prev) => prev && ({
      ...prev,
      collections: prev.collections.map((c) => (c.id === collectionId ? withColumnHidden(c, fieldId, hide) : c)),
    }));
  };

  // Recursive folder tree for documents, flattened to visible rows (respects collapse).
  const documentTreeRows = useMemo(() => {
    type DocTreeRow =
      | { kind: "folder"; path: string[]; name: string; depth: number; count: number; collapsed: boolean }
      | { kind: "doc"; doc: Doc; depth: number };
    if (!project) return [] as DocTreeRow[];

    type Node = { folders: Map<string, Node>; order: string[]; docs: Doc[] };
    const makeNode = (): Node => ({ folders: new Map(), order: [], docs: [] });
    const root = makeNode();

    for (const d of project.documents) {
      let node = root;
      for (const seg of d.folderPath ?? []) {
        if (!node.folders.has(seg)) {
          node.folders.set(seg, makeNode());
          node.order.push(seg);
        }
        node = node.folders.get(seg)!;
      }
      node.docs.push(d);
    }

    // Seed explicit (possibly empty) folders so they persist in the tree.
    for (const folder of project.documentFolders ?? []) {
      let node = root;
      for (const seg of folder) {
        if (!node.folders.has(seg)) {
          node.folders.set(seg, makeNode());
          node.order.push(seg);
        }
        node = node.folders.get(seg)!;
      }
    }

    const countDescendants = (node: Node): number => {
      let n = node.docs.length;
      for (const name of node.order) n += countDescendants(node.folders.get(name)!);
      return n;
    };

    const rows: DocTreeRow[] = [];
    const walk = (node: Node, pathSoFar: string[], depth: number) => {
      for (const name of node.order) {
        const child = node.folders.get(name)!;
        const path = [...pathSoFar, name];
        const collapsed = !!collapsedDocumentGroups[path.join("/")];
        rows.push({ kind: "folder", path, name, depth, count: countDescendants(child), collapsed });
        if (!collapsed) walk(child, path, depth + 1);
      }
      for (const d of node.docs) rows.push({ kind: "doc", doc: d, depth });
    };
    walk(root, [], 0);
    return rows;
  }, [project, collapsedDocumentGroups]);

  // Recursive folder tree for collections, flattened to visible rows (respects collapse).
  const collectionTreeRows = useMemo(() => {
    type ColTreeRow =
      | { kind: "folder"; path: string[]; name: string; depth: number; count: number; collapsed: boolean }
      | { kind: "collection"; collection: Collection; depth: number };
    if (!project) return [] as ColTreeRow[];

    type Node = { folders: Map<string, Node>; order: string[]; cols: Collection[] };
    const makeNode = (): Node => ({ folders: new Map(), order: [], cols: [] });
    const root = makeNode();

    for (const c of project.collections) {
      let node = root;
      for (const seg of c.folderPath ?? []) {
        if (!node.folders.has(seg)) {
          node.folders.set(seg, makeNode());
          node.order.push(seg);
        }
        node = node.folders.get(seg)!;
      }
      node.cols.push(c);
    }

    // Seed explicit (possibly empty) folders so they persist in the tree.
    for (const folder of project.collectionFolders ?? []) {
      let node = root;
      for (const seg of folder) {
        if (!node.folders.has(seg)) {
          node.folders.set(seg, makeNode());
          node.order.push(seg);
        }
        node = node.folders.get(seg)!;
      }
    }

    const countDescendants = (node: Node): number => {
      let n = node.cols.length;
      for (const name of node.order) n += countDescendants(node.folders.get(name)!);
      return n;
    };

    const rows: ColTreeRow[] = [];
    const walk = (node: Node, pathSoFar: string[], depth: number) => {
      for (const name of node.order) {
        const child = node.folders.get(name)!;
        const path = [...pathSoFar, name];
        const collapsed = !!collapsedCollectionGroups[path.join("/")];
        rows.push({ kind: "folder", path, name, depth, count: countDescendants(child), collapsed });
        if (!collapsed) walk(child, path, depth + 1);
      }
      for (const c of node.cols) rows.push({ kind: "collection", collection: c, depth });
    };
    walk(root, [], 0);
    return rows;
  }, [project, collapsedCollectionGroups]);

  // Read-only tree for the sidebar Assets panel: collection -> entity (with assets) -> assets.
  const assetsTreeRows = useMemo(() => {
    type AssetRow =
      | { kind: "collection"; colId: Id; name: string; collapsed: boolean; count: number }
      | { kind: "entity"; colId: Id; rowId: Id; label: string; iconPath: string | null; collapsed: boolean; count: number }
      | { kind: "asset"; colId: Id; rowId: Id; asset: AssetFile };
    if (!project) return [] as AssetRow[];

    const rows: AssetRow[] = [];
    for (const col of project.collections) {
      const entitiesWithAssets = col.rows.filter((r) => (r.assets?.length ?? 0) > 0);
      if (entitiesWithAssets.length === 0) continue;

      const colKey = `col:${col.id}`;
      const colCollapsed = collapsedAssetGroups[colKey] ?? true; // collapsed by default
      const colCount = entitiesWithAssets.reduce((n, r) => n + (r.assets?.length ?? 0), 0);
      rows.push({ kind: "collection", colId: col.id, name: col.name, collapsed: colCollapsed, count: colCount });
      if (colCollapsed) continue;

      for (const r of entitiesWithAssets) {
        const entKey = `ent:${col.id}:${r.id}`;
        const entCollapsed = collapsedAssetGroups[entKey] ?? true; // collapsed by default
        const profile = r.assets?.find((a) => a.id === r.profileAssetId);
        rows.push({
          kind: "entity",
          colId: col.id,
          rowId: r.id,
          label: String(r.values["id"] || getRowLabel(r) || r.id),
          iconPath: profile && (profile.mime || "").startsWith("image/") ? profile.path : null,
          collapsed: entCollapsed,
          count: r.assets?.length ?? 0,
        });
        if (entCollapsed) continue;
        for (const a of r.assets ?? []) {
          rows.push({ kind: "asset", colId: col.id, rowId: r.id, asset: a });
        }
      }
    }
    return rows;
  }, [project, collapsedAssetGroups, getRowLabel]);

  // Sidebar Datasets tree: each dataset is a top-level row; expanding it shows the
  // entries grouped by subject (if any) then field values, with result summaries at
  // the leaves. Collapse keys are namespaced by dataset id.
  const datasetTreeRows = useMemo(() => {
    type Row =
      | { kind: "dataset"; datasetId: Id; name: string; collapsed: boolean; count: number }
      | { kind: "group"; datasetId: Id; label: string; fieldLabel?: string; key: string; depth: number; collapsed: boolean; count: number }
      | { kind: "leaf"; datasetId: Id; text: string; depth: number; key: string; entryId: string };
    if (!project) return [] as Row[];

    const rows: Row[] = [];
    for (const ds of getDatasets(project)) {
      const dsKey = "ds:" + ds.id;
      const dsCollapsed = collapsedDialogueGroups[dsKey] ?? true;
      rows.push({ kind: "dataset", datasetId: ds.id, name: ds.name, collapsed: dsCollapsed, count: ds.entries.length });
      if (dsCollapsed) continue;

      const fieldDefs = ds.fieldDefs ?? [];
      const hasSubject = ds.entries.some((e) => e.subjectEntityId);

      // Build a nested grouping that keeps the entry at each leaf.
      const nested: Record<string, any> = {};
      for (const entry of ds.entries) {
        const levels: string[] = [];
        if (hasSubject) levels.push(datasetSubjectKey(project, entry));
        for (const def of fieldDefs) levels.push(fieldLevelValue(project.collections, def, entry.fields?.[def.id]));

        if (levels.length === 0) {
          if (!Array.isArray(nested["_"])) nested["_"] = [];
          nested["_"].push(entry);
          continue;
        }
        let node: any = nested;
        for (let i = 0; i < levels.length; i++) {
          const k = levels[i];
          if (i === levels.length - 1) {
            if (!Array.isArray(node[k])) node[k] = [];
            node[k].push(entry);
          } else {
            if (!node[k] || Array.isArray(node[k])) node[k] = {};
            node = node[k];
          }
        }
      }

      const countLeaves = (node: any): number =>
        Array.isArray(node) ? node.length : Object.values(node).reduce((n: number, c) => n + countLeaves(c), 0);

      const walk = (node: any, pathSoFar: string[], depth: number) => {
        if (Array.isArray(node)) {
          node.forEach((entry: DatasetEntry, i: number) =>
            rows.push({
              kind: "leaf",
              datasetId: ds.id,
              text: summarizeResult(project.collections, entry.result),
              depth: depth + 1,
              key: ds.id + "/" + pathSoFar.join("/") + ":" + i,
              entryId: String(entry.id),
            })
          );
          return;
        }
        for (const key of Object.keys(node)) {
          const path = [...pathSoFar, key];
          const fullKey = ds.id + "::" + path.join("/");
          const collapsed = collapsedDialogueGroups[fullKey] ?? true;
          // depth 0 = subject (when present); otherwise the field at this level.
          const fieldIdx = hasSubject ? depth - 1 : depth;
          const fieldLabel = !(hasSubject && depth === 0) ? fieldDefs[fieldIdx]?.label : undefined;
          rows.push({
            kind: "group",
            datasetId: ds.id,
            label: key === "_" ? "(all)" : key,
            fieldLabel,
            key: fullKey,
            depth: depth + 1,
            collapsed,
            count: countLeaves(node[key]),
          });
          if (!collapsed) walk(node[key], path, depth + 1);
        }
      };
      walk(nested, [], 0);
    }
    return rows;
  }, [project, collapsedDialogueGroups]);

  const dndSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } })
  );

  /** =========================
 *  Close menus on outside click
 *  ========================= */
  // Top-bar menus (File / View / Tools) behave like a menu bar: click opens, hovering
  // another trigger while one is open switches to it, ArrowDown opens and focuses the
  // first item, Esc closes and puts focus back on the trigger.
  const openTopMenu = (which: "file" | "view" | "tools" | "help" | null) => {
    setFileMenuOpen(which === "file");
    setViewMenuOpen(which === "view");
    setToolsMenuOpen(which === "tools");
    setHelpMenuOpen(which === "help");
    if (which) { setProfileMenuOpen(false); setProjectSwitcherOpen(false); }
  };
  const topMenuTriggerProps = (which: "file" | "view" | "tools" | "help", open: boolean) => ({
    type: "button" as const,
    className: "topbar-btn" + (open ? " is-open" : ""),
    "aria-haspopup": "menu" as const,
    "aria-expanded": open,
    onClick: () => openTopMenu(open ? null : which),
    onMouseEnter: () => {
      if (!open && (fileMenuOpen || viewMenuOpen || toolsMenuOpen || helpMenuOpen)) openTopMenu(which);
    },
    onKeyDown: (e: React.KeyboardEvent<HTMLButtonElement>) => {
      if (e.key !== "ArrowDown") return;
      e.preventDefault();
      const wrap = e.currentTarget.parentElement;
      openTopMenu(which);
      window.setTimeout(() => wrap?.querySelector<HTMLElement>(".app-menu .app-menu-item:not(:disabled)")?.focus(), 0);
    },
  });

  useEffect(() => {
    if (!(fileMenuOpen || viewMenuOpen || toolsMenuOpen || helpMenuOpen || profileMenuOpen || projectSwitcherOpen)) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const wrap = (document.activeElement as HTMLElement | null)?.closest?.("[data-topmenu]");
      setFileMenuOpen(false);
      setViewMenuOpen(false);
      setToolsMenuOpen(false);
      setHelpMenuOpen(false);
      setProfileMenuOpen(false);
      setProjectSwitcherOpen(false);
      wrap?.querySelector<HTMLElement>("button")?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fileMenuOpen, viewMenuOpen, toolsMenuOpen, helpMenuOpen, profileMenuOpen, projectSwitcherOpen]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;

      if (profileMenuOpen) {
        const el = profileMenuRef.current;
        if (el && e.target instanceof Node && !el.contains(e.target)) {
          setProfileMenuOpen(false);
        }
      }

      if (viewMenuOpen) {
        const el = viewMenuRef.current;
        if (el && e.target instanceof Node && !el.contains(e.target)) {
          setViewMenuOpen(false);
        }
      }

      if (toolsMenuOpen) {
        const el = toolsMenuRef.current;
        if (el && e.target instanceof Node && !el.contains(e.target)) {
          setToolsMenuOpen(false);
        }
      }

      if (helpMenuOpen) {
        const el = helpMenuRef.current;
        if (el && e.target instanceof Node && !el.contains(e.target)) {
          setHelpMenuOpen(false);
        }
      }

      if (fileMenuOpen) {
        const el = fileMenuRef.current;
        if (el && e.target instanceof Node && !el.contains(e.target)) {
          setFileMenuOpen(false);
        }
      }

      // Close doc kebab menu if click outside
      if (openDocMenuId && target && !target.closest(`[data-docmenu="${openDocMenuId}"]`)) {
        setOpenDocMenuId(null);
      }

      // Close collection kebab menu if click outside
      if (openColMenuId && target && !target.closest(`[data-colmenu="${openColMenuId}"]`)) {
        setOpenColMenuId(null);
      }

      // Close asset/entity actions menu if click outside
      if (assetCtxMenu && target && !target.closest("[data-assetkebab]") && !target.closest("[data-assetmenupopup]")) {
        setAssetCtxMenu(null);
      }
    };

    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, [profileMenuOpen, viewMenuOpen, toolsMenuOpen, helpMenuOpen, fileMenuOpen, openDocMenuId, openColMenuId, assetCtxMenu]);

  /** =========================
   *  Load profile + project
   *  ========================= */
  const setFavicon = (href: string) => {
    const head = document.head || document.getElementsByTagName("head")[0];
    let link = document.querySelector('link[rel~="icon"]') as HTMLLinkElement | null;
    if (!link) {
      link = document.createElement("link");
      link.rel = "icon";
      head.appendChild(link);
    }
    link.type = "image/png";
    link.href = href;
  };

  const refreshAvatarSignedUrl = async (path: string | null) => {
    if (!path) {
      setAvatarUrl(null);
      return;
    }
    const { data, error } = await supabase.storage.from("avatars").createSignedUrl(path, 60 * 60);
    if (error || !data?.signedUrl) {
      setAvatarUrl(null);
      return;
    }
    setAvatarUrl(data.signedUrl);
  };

  // Use the user's profile picture as the favicon (fallback to /rpst_logo.png)
  useEffect(() => {
    setFavicon(avatarUrl || "/rpgst_logo.png");
  }, [avatarUrl]);

  const loadOrCreateProfile = async (uid: string, email: string | null) => {
    const { data, error } = await supabase
      .from("profiles")
      .select("id, username, avatar_path, is_pro, stripe_subscription_id, subscription_status, subscription_current_period_end, subscription_cancel_at_period_end, subscription_cancel_at")
      .eq("id", uid)
      .maybeSingle();

    if (error) {
      console.warn("Profile load error:", error.message);
      setProfile({
        id: uid,
        username: emailToDefaultUsername(email),
        avatar_path: null,
        is_pro: false,

        stripe_subscription_id: null,
        subscription_status: null,
        subscription_current_period_end: null,

        subscription_cancel_at_period_end: false,
        subscription_cancel_at: null,
      });
      setAvatarUrl(null);
      return;
    }

    if (!data) {
      const username = emailToDefaultUsername(email);
      const { data: inserted, error: insErr } = await supabase
        .from("profiles")
        .insert({ id: uid, username })
        .select("id, username, avatar_path, is_pro, stripe_subscription_id, subscription_status, subscription_current_period_end, subscription_cancel_at_period_end, subscription_cancel_at")
        .single();

      if (insErr) {
        console.warn("Profile create error:", insErr.message);
        setProfile({
          id: uid,
          username,
          avatar_path: null,
          is_pro: false,

          stripe_subscription_id: null,
          subscription_status: null,
          subscription_current_period_end: null,

          subscription_cancel_at_period_end: false,
          subscription_cancel_at: null,
        });
        setAvatarUrl(null);
        return;
      }

      setProfile(inserted as ProfileRow);
      await refreshAvatarSignedUrl((inserted as ProfileRow).avatar_path ?? null);
      return;
    }

    setProfile(data as ProfileRow);
    await refreshAvatarSignedUrl((data as ProfileRow).avatar_path ?? null);
  };
  // --- Newline normalization helpers (prevents link offsets shifting on reload) ---
  const normalizeNewlines = (s: string): string => String(s ?? "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");

  // Builds a mapping from OLD indices -> NEW indices after normalization.
  // Only removes/changes newline sequences, so we can safely remap EntityLink.start/end.
  const normalizeNewlinesWithIndexMap = (rawText: string): { text: string; mapOldToNew: number[] } => {
    const raw = String(rawText ?? "");
    const mapOldToNew: number[] = new Array(raw.length + 1);

    let out = "";
    let newIdx = 0;

    for (let i = 0; i < raw.length; i++) {
      mapOldToNew[i] = newIdx;

      const ch = raw[i];

      // Convert CRLF -> LF (treat as single "\n")
      if (ch === "\r") {
        if (raw[i + 1] === "\n") {
          out += "\n";
          newIdx += 1;
          i += 1; // skip the "\n" in CRLF
          continue;
        }

        // Lone CR -> LF
        out += "\n";
        newIdx += 1;
        continue;
      }

      out += ch;
      newIdx += 1;
    }

    mapOldToNew[raw.length] = newIdx;
    return { text: out, mapOldToNew };
  };

  const remapLinkIndex = (idx: number, mapOldToNew: number[]) => {
    const i = Math.max(0, Math.min(Number(idx) || 0, mapOldToNew.length - 1));
    return mapOldToNew[i] ?? 0;
  };

  // --- Build plain text from Lexical JSON (mirrors root.getTextContent separators) ---
  const lexicalTextFromRichContent = (richJson: string): string | null => {
    if (!richJson || typeof richJson !== "string") return null;

    let parsed: any;
    try {
      parsed = JSON.parse(richJson);
    } catch {
      return null;
    }

    const root = parsed?.root;
    if (!root || typeof root !== "object") return null;

    const nodeType = (n: any) => String(n?.type ?? "");

    const textOf = (n: any): string => {
      const t = nodeType(n);

      // Text nodes (entity-link chips are TextNode subclasses: same text payload)
      if (t === "text" || t === "entity-link") return String(n?.text ?? "");

      // Line breaks and the horizontal rule are one "\n"; a tab is "\t".
      if (t === "linebreak" || t === "horizontalrule") return "\n";
      if (t === "tab") return "\t";

      // Elements: "\n\n" after every block child that isn't the last one, at any depth
      // (top-level blocks, list items), exactly like Lexical. Inline links add nothing.
      const children: any[] = Array.isArray(n?.children) ? n.children : [];
      let out = "";
      children.forEach((c, i) => {
        out += textOf(c);
        const isBlock = Array.isArray(c?.children) && nodeType(c) !== "link" && nodeType(c) !== "autolink";
        if (isBlock && i !== children.length - 1) out += "\n\n";
      });
      return out;
    };

    return normalizeNewlines(textOf(root));
  };

  const lexicalRichContentToRTF = (richJson?: string | null): string | null => {
    if (!richJson || typeof richJson !== "string") return null;

    let parsed: any;
    try {
      parsed = JSON.parse(richJson);
    } catch {
      return null;
    }

    const root = parsed?.root;
    if (!root || typeof root !== "object") return null;

    const esc = (s: string) =>
      String(s ?? "")
        .replace(/\\/g, "\\\\")
        .replace(/{/g, "\\{")
        .replace(/}/g, "\\}");

    const hasFormat = (node: any, flag: number, name: string) => {
      const f = node?.format;

      if (typeof f === "number") return (f & flag) !== 0;
      if (typeof f === "string") {
        const parts = f.split(/\s+/).map((x) => x.trim().toLowerCase());
        return parts.includes(name);
      }

      return node?.[name] === true;
    };

    const renderInline = (node: any): string => {
      const t = String(node?.type ?? "");

      if (t === "text" || t === "entity-link") {
        const text = esc(String(node?.text ?? "").replace(/\u200B/g, ""));
        const bold = hasFormat(node, 1, "bold");
        const italic = hasFormat(node, 2, "italic");

        let prefix = "";
        let suffix = "";

        if (bold) {
          prefix += "\\b ";
          suffix = "\\b0 " + suffix;
        }

        if (italic) {
          prefix += "\\i ";
          suffix = "\\i0 " + suffix;
        }

        return `${prefix}${text}${suffix}`;
      }

      if (t === "linebreak") {
        return "\\line ";
      }

      const children: any[] = Array.isArray(node?.children) ? node.children : [];
      return children.map(renderInline).join("");
    };

    const renderBlock = (node: any): string => {
      const t = String(node?.type ?? "");
      const children: any[] = Array.isArray(node?.children) ? node.children : [];

      if (t === "heading") {
        const tag = String(node?.tag ?? "h1").toLowerCase();
        const size =
          tag === "h1" ? "\\fs40 " :
            tag === "h2" ? "\\fs34 " :
              "\\fs30 ";

        const txt = children.map(renderInline).join("").trim();
        return `\\par ${size}\\b ${txt}\\b0 \\fs24\\par `;
      }

      if (t === "paragraph") {
        return `\\par ${children.map(renderInline).join("")}`;
      }

      if (t === "list") {
        return children
          .map((child: any, i: number) => {
            const text = renderBlock(child).trim();
            const prefix = node?.listType === "number" ? `${i + 1}. ` : "• ";
            return `\\par ${prefix}${text}`;
          })
          .join("");
      }

      if (t === "listitem") {
        return children.map(renderInline).join("");
      }

      return children.map(renderInline).join("");
    };

    const blocks: any[] = Array.isArray(root.children) ? root.children : [];
    const body = blocks.map(renderBlock).join("");

    return body;
  };

  // --- Build an index remapper for oldText -> newText using the same diff model as updateDocumentContent ---
  const makeIndexRemapperForTextChange = (oldText: string, newText: string) => {
    if (oldText === newText) return (idx: number) => idx;

    const oldLen = oldText.length;
    const newLen = newText.length;

    let diffStart = 0;
    while (diffStart < oldLen && diffStart < newLen && oldText[diffStart] === newText[diffStart]) {
      diffStart++;
    }

    let oldEnd = oldLen;
    let newEnd = newLen;
    while (oldEnd > diffStart && newEnd > diffStart && oldText[oldEnd - 1] === newText[newEnd - 1]) {
      oldEnd--;
      newEnd--;
    }

    const removedCount = oldEnd - diffStart;
    const insertedCount = newEnd - diffStart;

    const delStart = diffStart;
    const delEnd = oldEnd;

    const mapIndexAfterDeletion = (idx: number): number => {
      if (removedCount <= 0) return idx;
      if (idx <= delStart) return idx;
      if (idx >= delEnd) return idx - removedCount;
      return delStart;
    };

    const adjustForInsertion = (idx: number): number => {
      if (insertedCount <= 0) return idx;
      const p = diffStart;
      if (idx < p) return idx;
      return idx + insertedCount;
    };

    return (idxRaw: number) => {
      const idx = Math.max(0, Math.min(Number(idxRaw) || 0, oldLen));
      const afterDel = mapIndexAfterDeletion(idx);
      const afterIns = adjustForInsertion(afterDel);
      return Math.max(0, Math.min(afterIns, newLen));
    };
  };

  // --- Greedy old->new index map (handles multiple diffs; robust for long blank-line runs) ---
  const buildGreedyOldToNewIndexMap = (oldText: string, newText: string) => {
    const oldLen = oldText.length;
    const newLen = newText.length;
    const mapOldToNew: number[] = new Array(oldLen + 1);

    let i = 0;
    let j = 0;
    const LOOKAHEAD = 80;

    while (i < oldLen && j < newLen) {
      mapOldToNew[i] = j;

      if (oldText[i] === newText[j]) {
        i++;
        j++;
        continue;
      }

      // Look ahead in new for old[i] (insertion in new)
      let insAt = -1;
      for (let jj = j + 1; jj < Math.min(newLen, j + 1 + LOOKAHEAD); jj++) {
        if (newText[jj] === oldText[i]) {
          insAt = jj;
          break;
        }
      }

      // Look ahead in old for new[j] (deletion from old)
      let delAt = -1;
      for (let ii = i + 1; ii < Math.min(oldLen, i + 1 + LOOKAHEAD); ii++) {
        if (oldText[ii] === newText[j]) {
          delAt = ii;
          break;
        }
      }

      if (insAt !== -1 && (delAt === -1 || insAt - j <= delAt - i)) {
        // Treat as insertion(s): advance new pointer to the match
        j = insAt;
        continue;
      }

      if (delAt !== -1) {
        // Treat as deletion(s): map deleted old chars to current new index
        while (i < delAt) {
          mapOldToNew[i] = j;
          i++;
        }
        continue;
      }

      // Fallback: advance both
      i++;
      j++;
    }

    // Finish mapping remaining old indices to current/new end
    while (i < oldLen) {
      mapOldToNew[i] = j;
      i++;
    }
    mapOldToNew[oldLen] = newLen;

    return mapOldToNew;
  };

  const mapOldIndex = (idxRaw: number, mapOldToNew: number[]) => {
    const idx = Math.max(0, Math.min(Number(idxRaw) || 0, mapOldToNew.length - 1));
    return mapOldToNew[idx] ?? 0;
  };

  // `keepAssetPaths`: leave asset paths untouched (a WEB-form project on desktop, which
  // is re-keyed into the vault separately; the desktop self-heal would break its paths).
  const normalizeLoadedProject = (raw: any, opts?: { keepAssetPaths?: boolean }): Project => {
    const rawDefs = Array.isArray(raw?.dialogueFieldDefs) ? raw.dialogueFieldDefs : [];
    const dialogueFieldDefs: DialogueFieldDef[] =
      rawDefs.length > 0
        ? rawDefs
          .map((d: any) => ({
            id: String(d?.id ?? "").trim(),
            label: String(d?.label ?? "Field").trim() || "Field",
            type: (d?.type === "string" || d?.type === "bool" ? d.type : "number") as "string" | "number" | "bool",
            defaultValue: d?.defaultValue,
          }))
          .filter((d: DialogueFieldDef) => !!d.id)
        : DEFAULT_DIALOGUE_FIELD_DEFS;

    const p: Project = {
      id: String(raw?.id ?? "project_1"),
      name: String(raw?.name ?? "Sample Story"),
      documents: Array.isArray(raw?.documents) ? raw.documents : [],
      collections: Array.isArray(raw?.collections) ? raw.collections : [],
      datasets: Array.isArray(raw?.datasets) ? raw.datasets : [],
      // Legacy fields kept temporarily for migration; stripped before return.
      dialogueEntries: Array.isArray(raw?.dialogueEntries) ? raw.dialogueEntries : [],
      dialogueFieldDefs,

      // ✅ keep view + timeline labels (so beats, enabled/disabled, labels persist)
      view: raw?.view ?? undefined,
      timelineLabels: Array.isArray(raw?.timelineLabels) ? raw.timelineLabels : [],
      timelineLine: raw?.timelineLine && typeof raw.timelineLine === "object"
        ? { docs: Array.isArray(raw.timelineLine.docs) ? raw.timelineLine.docs : [], pins: Array.isArray(raw.timelineLine.pins) ? raw.timelineLine.pins : [] }
        : undefined,

      // ✅ keep explicit (empty) folders and world-map pins across reloads
      documentFolders: Array.isArray(raw?.documentFolders) ? raw.documentFolders : [],
      collectionFolders: Array.isArray(raw?.collectionFolders) ? raw.collectionFolders : [],
      worldMapDocPins: Array.isArray(raw?.worldMapDocPins) ? raw.worldMapDocPins : [],
      worldMapLabelPins: Array.isArray(raw?.worldMapLabelPins) ? raw.worldMapLabelPins : [],
      worldMaps: Array.isArray(raw?.worldMaps) ? raw.worldMaps : [],
      ...(Array.isArray(raw?.worldMapTexts) ? { worldMapTexts: raw.worldMapTexts } : {}),
      ...(raw?.desktopSync?.at ? { desktopSync: { at: String(raw.desktopSync.at), ...(raw.desktopSync.folder ? { folder: String(raw.desktopSync.folder) } : {}) } } : {}),
      // Items edited in two places, waiting for a pick in the review screen (SyncReview.tsx).
      ...(Array.isArray(raw?.syncReview) && raw.syncReview.some((r: any) => r && r.id && r.keepId && r.otherId)
        ? { syncReview: raw.syncReview.filter((r: any) => r && r.id && r.keepId && r.otherId) }
        : {}),
      ...(cleanEngineFormats(raw?.engineFormats) ? { engineFormats: cleanEngineFormats(raw?.engineFormats) } : {}),
    };

    // Ensure the currently-open map is represented in the worldMaps archive (migrates
    // older single-map saves and refreshes the active entry from the live fields).
    {
      const { worldMaps, activeId } = archiveActiveWorldMap(p);
      p.worldMaps = worldMaps;
      if (activeId) {
        p.view = { ...(p.view ?? {}), activeWorldMapId: activeId };
      }
    }

    p.documents = p.documents.map((d: any) => {
      const rawContent = String(d?.content ?? "");
      const { text: storedContentNorm, mapOldToNew } = normalizeNewlinesWithIndexMap(rawContent);

      const rich = typeof d?.richContent === "string" ? d.richContent : undefined;

      // If richContent exists, rebuild plain text from it so empty paragraphs/newlines match Lexical on reload.
      const derived = rich ? lexicalTextFromRichContent(rich) : null;

      // Source of truth: prefer derived text when available, else stored content.
      const finalContent = derived != null ? derived : storedContentNorm;

      const base: any = {
        ...d, // preserve folderPath, timelinePos, and any other doc fields
        id: String(d?.id ?? `doc_${Date.now()}`),
        title: String(d?.title ?? "Untitled"),
        content: finalContent,
        richContent: rich,
        entityLinks: Array.isArray(d?.entityLinks) ? d.entityLinks : [],
        __newlineIndexMap: mapOldToNew, // temp: CRLF -> LF remap
        __storedContentNorm: storedContentNorm, // temp: for link remap when finalContent differs
      };

      // ✅ timeline position persists
      if (typeof d?.timelinePos === "number") base.timelinePos = d.timelinePos;

      return base as any;
    });

    p.collections = p.collections.map((c: any) => {
      // Folder migration: derive folderPath from the legacy "Folder: Name" name
      // convention when not already set, and clean the name to the leaf.
      let migratedName = String(c?.name ?? "Collection");
      let migratedFolderPath: string[] = Array.isArray(c?.folderPath) ? c.folderPath.map(String) : [];
      if (!Array.isArray(c?.folderPath)) {
        const parsed = parseTitlePath(migratedName);
        migratedFolderPath = parsed.folderPath;
        migratedName = parsed.name || migratedName;
      }
      // Every record has a Description (the rich "edit as a page" body). Ensure the
      // field exists in the schema so old projects gain it.
      let schema: CollectionField[] = Array.isArray(c?.schema) ? c.schema : [];
      if (!schema.some((f: CollectionField) => f.id === "description")) {
        schema = [...schema, { id: "description", label: "Description", type: "text" }];
      }
      return {
        id: String(c?.id ?? `col_${Date.now()}`),
        name: migratedName,
        folderPath: migratedFolderPath,
        color: String(c?.color ?? getDefaultColor(0)),
        kind: (c?.kind === "characters" ? "characters" : "generic") as "characters" | "generic",
        assetsEnabled: c?.assetsEnabled !== false,
        // Hidden columns (view) and wiki visibility; both must survive a reload.
        ...loadColumnSettings(c),
        schema,
        rows: (Array.isArray(c?.rows) ? c.rows : []).map((r: any) => ({
          ...r,
          values: { description: "", ...(r?.values ?? {}) },
        })),
      };
    });

    // Desktop only: self-heal asset paths whose collection-slug prefix has drifted
    // (e.g. a collection was moved into a folder). The canonical desktop path is
    // `<collectionSlug>/<entityId>/<path inside the record's folder>` — whatever comes after the
    // record's own folder (subfolders included: `MAIN/crouch_fire/crouch_fire1.png`) is kept, only
    // the part before it is rebuilt. (Rebuilding it as just the file name used to drop subfolders,
    // pointing every nested asset at a file that isn't there.)
    if (isDesktop && !opts?.keepAssetPaths) {
      p.collections = p.collections.map((c: any) => {
        const colSlug = colVaultSegments(c.folderPath, c.name).join("/");
        return {
          ...c,
          rows: (c.rows ?? []).map((r: any) => {
            if (!(r?.assets?.length)) return r;
            const entityKey = String(r.values?.["id"] ?? "") || String(r.id ?? "");
            return {
              ...r,
              assets: r.assets.map((a: any) => {
                const parts = String(a?.path ?? "").split("/");
                const at = parts.lastIndexOf(entityKey);
                const inside = at >= 0 && at < parts.length - 1 ? parts.slice(at + 1).join("/") : parts.pop() ?? "";
                return { ...a, path: `${colSlug}/${entityKey}/${inside}` };
              }),
            };
          }),
        };
      });
    }

    // ── Datasets migration ──────────────────────────────────────────────────
    // Normalize each dataset's fieldDefs + entries, and (for old saves with no
    // `datasets`) build the default Dialogue dataset from legacy dialogueEntries.
    const coerceFieldDefs = (defs: any): DialogueFieldDef[] =>
      (Array.isArray(defs) ? defs : [])
        .map((d: any) => ({
          id: String(d?.id ?? "").trim(),
          label: String(d?.label ?? "Field").trim() || "Field",
          type: (d?.type === "string" || d?.type === "bool" || d?.type === "record" ? d.type : "number") as DatasetFieldType | "record",
          ...(d?.type === "record" && d?.collectionId ? { collectionId: String(d.collectionId) } : {}),
          defaultValue: d?.defaultValue,
        }))
        .filter((d: DialogueFieldDef) => !!d.id);

    const coerceResult = (raw: any, fallbackText: string): DatasetResult => {
      const r = raw && typeof raw === "object" ? raw : null;
      if (r?.kind === "value") {
        const vt: DatasetFieldType = r.valueType === "number" || r.valueType === "bool" ? r.valueType : "string";
        return { kind: "value", valueType: vt, value: vt === "number" ? Number(r.value) || 0 : String(r.value ?? "") };
      }
      if (r?.kind === "column" && r.collectionId && r.entityId && r.fieldId) {
        return { kind: "column", collectionId: String(r.collectionId), entityId: String(r.entityId), fieldId: String(r.fieldId), value: r.value ?? "" };
      }
      if (r?.kind === "text") {
        return {
          kind: "text",
          value: String(r.value ?? ""),
          ...(typeof r.richValue === "string" && r.richValue ? { richValue: r.richValue } : {}),
          ...(Array.isArray(r.links) && r.links.length ? { links: r.links } : {}),
        };
      }
      return { kind: "text", value: fallbackText };
    };

    const coerceEntry = (e: any, defs: DialogueFieldDef[]): DatasetEntry => ({
      id: String(e?.id ?? newDatasetEntryId()),
      subjectCollectionId: String(e?.subjectCollectionId ?? e?.speakerCollectionId ?? e?.collectionId ?? "") || undefined,
      subjectEntityId: String(e?.subjectEntityId ?? e?.speakerEntityId ?? e?.entityId ?? e?.characterId ?? "") || undefined,
      fields: ensureDialogueFieldValues(defs, e?.fields),
      result: coerceResult(e?.result, String(e?.text ?? "")),
    });

    if (Array.isArray(p.datasets) && p.datasets.length > 0) {
      p.datasets = p.datasets.map((ds: any) => {
        const defs = coerceFieldDefs(ds?.fieldDefs);
        return {
          id: String(ds?.id ?? newDatasetId()),
          name: String(ds?.name ?? "Dataset").trim() || "Dataset",
          fieldDefs: defs,
          entries: (Array.isArray(ds?.entries) ? ds.entries : []).map((e: any) => coerceEntry(e, defs)),
        };
      });
    } else {
      // Legacy save (or empty): construct the Dialogue dataset from dialogueEntries.
      const legacyEntries = (p.dialogueEntries ?? []).map((e: any) => {
        const incomingFields =
          e?.fields && typeof e.fields === "object"
            ? e.fields
            : { stage: Math.max(1, Number(e?.stage ?? 1) || 1), interaction: Math.max(1, Number(e?.interaction ?? 1) || 1) };
        return coerceEntry({ ...e, fields: incomingFields }, dialogueFieldDefs);
      });
      p.datasets = [
        { id: DIALOGUE_DATASET_ID, name: "Dialogue", fieldDefs: dialogueFieldDefs, entries: legacyEntries },
      ];
    }

    // Legacy fields are now fully migrated into `datasets`; drop them.
    delete (p as any).dialogueEntries;
    delete (p as any).dialogueFieldDefs;

    const docIdSet = new Set(p.documents.map((d) => d.id));
    p.documents = p.documents.map((d: any) => {
      const mapOldToNew: number[] | null = Array.isArray(d.__newlineIndexMap) ? d.__newlineIndexMap : null;

      // Step 1: CRLF/CR -> LF remap (old raw indices -> normalized stored indices)
      const remapNewlinesOnly = (n: number) =>
        mapOldToNew ? remapLinkIndex(n, mapOldToNew) : Number(n) || 0;

      // Step 2: if we rebuilt content from richContent, remap indices from storedContentNorm -> final content
      const storedNorm =
        typeof d.__storedContentNorm === "string" ? d.__storedContentNorm : String(d.content ?? "");
      const finalText = String(d.content ?? "");
      const remapToFinal = makeIndexRemapperForTextChange(storedNorm, finalText);

      const remap = (n: number) => remapToFinal(remapNewlinesOnly(n));

      // Folder migration: derive folderPath from the legacy "Folder: Name" title
      // convention when not already set, and clean the title to the leaf name.
      let migratedTitle = String(d.title ?? "");
      let migratedFolderPath: string[] = Array.isArray(d.folderPath) ? d.folderPath.map(String) : [];
      if (!Array.isArray(d.folderPath)) {
        const parsed = parseTitlePath(migratedTitle);
        migratedFolderPath = parsed.folderPath;
        migratedTitle = parsed.name;
      }

      const next = {
        ...d,
        title: migratedTitle,
        folderPath: migratedFolderPath,
        entityLinks: (d.entityLinks ?? [])
          .map((l: any) => {
            const startRaw = Number(l?.start ?? 0);
            const endRaw = Number(l?.end ?? 0);

            const start = remap(startRaw);
            const end = remap(endRaw);

            return {
              id: String(l?.id ?? `link_${Date.now()}_${Math.random().toString(16).slice(2)}`),
              docId: String(l?.docId ?? d.id),
              collectionId: String(l?.collectionId ?? ""),
              entityId: String(l?.entityId ?? ""),
              start,
              end,
            };
          })
          .filter(
            (l: EntityLink) =>
              docIdSet.has(l.docId) &&
              l.collectionId &&
              l.entityId &&
              Number.isFinite(l.start) &&
              Number.isFinite(l.end) &&
              l.end > l.start
          ),
      };

      // remove temp
      const { __newlineIndexMap: _omit1, __storedContentNorm: _omit2, ...clean } = next as any;
      return clean;
    });

    // ✅ Migrate legacy offset-based links into EntityLink chips inside richContent.
    // (Docs that already use chips are left alone.) This converges imports, sync, and
    // old saves onto the chip model so renames can keep linked text current.
    {
      const labelOf: LabelResolver = (cid, eid) => {
        const col = p.collections.find((c) => c.id === cid);
        const row = col?.rows.find((r) => r.id === eid);
        return row ? String(row.values["name"] || row.values["id"] || row.id) : null;
      };
      const colorOf = (cid: string) => p.collections.find((c) => c.id === cid)?.color;
      p.documents = p.documents.map((d) => {
        if (richContentHasChips(d.richContent)) return d;
        if (!d.entityLinks || d.entityLinks.length === 0) return d;
        try {
          const res = migrateDocToChips(d, labelOf, colorOf);
          return { ...d, richContent: res.richContent, content: res.content, entityLinks: res.entityLinks };
        } catch {
          return d;
        }
      });
    }

    // ✅ normalize timeline labels (entity-based)
    p.timelineLabels = (p.timelineLabels ?? [])
      .map((l: any) => {
        const id = String(l?.id ?? `tl_${Date.now()}_${Math.random().toString(16).slice(2)}`);
        const position = Number(l?.position ?? 0);

        const collectionId = typeof l?.collectionId === "string" ? l.collectionId : "";
        const entityId = typeof l?.entityId === "string" ? l.entityId : "";

        if (!collectionId || !entityId) return null;

        return { id, position, collectionId, entityId };
      })
      .filter(Boolean) as any;

    // Scrub orphans: drop any map pins / timeline references whose doc or record no
    // longer exists (e.g. deleted in an older build before delete-cleanup existed),
    // so the UI never shows a stale pin with a raw id or an empty marker.
    {
      const docIds = new Set((p.documents ?? []).map((d: any) => String(d.id)));
      const recKeys = new Set<string>();
      for (const c of p.collections ?? []) for (const r of (c.rows ?? [])) recKeys.add(`${c.id}:${r.id}`);
      const recOk = (x: any) => recKeys.has(`${x?.collectionId}:${x?.entityId}`);

      p.worldMapDocPins = (p.worldMapDocPins ?? []).filter((pin: any) => docIds.has(String(pin.docId)));
      p.worldMapLabelPins = (p.worldMapLabelPins ?? []).filter((pin: any) => recOk(pin));
      p.worldMaps = (p.worldMaps ?? []).map((m: any) => ({
        ...m,
        docPins: (m.docPins ?? []).filter((pin: any) => docIds.has(String(pin.docId))),
        labelPins: (m.labelPins ?? []).filter((pin: any) => recOk(pin)),
      }));
      p.timelineLabels = (p.timelineLabels ?? []).filter((l: any) => recOk(l));
      if (p.timelineLine) {
        p.timelineLine = {
          docs: (p.timelineLine.docs ?? []).filter((ld: any) => docIds.has(String(ld.docId))),
          pins: (p.timelineLine.pins ?? []).filter((pin: any) => recOk(pin)),
        };
      }
    }

    return p;
  };

  // Desktop: match every record's asset list to what's actually in its vault folder — files added
  // straight into the folder are attached, entries whose file moved within it are repointed (see
  // reconcileVaultAssets). Runs on opening the vault, whenever the window comes back into focus (so
  // files dropped in from Finder meanwhile show up), and after a sync. Changes autosave like any edit.
  const reconcileAssetsFromDisk = async () => {
    if (!isDesktop || !getVaultPath()) return;
    const files = await listVaultAssetFiles();
    if (!files.length) return;
    setProject((cur) => (cur ? reconcileVaultAssets(cur, files) ?? cur : cur));
  };

  // Desktop: tables synced into RPG Maker's own database (File → Engine files) take the
  // edits made there (src/rmDatabase.ts decides, value by value, against the last sync).
  // Runs on opening the vault and whenever the window comes back into focus, i.e. after
  // the user saved in RPG Maker. The next save writes RPGST's side back.
  const pullRpgMakerEdits = async (from?: Project) => {
    const p = from ?? projectRef.current;
    if (!isDesktop || !getVaultPath() || !p?.engineFormats?.rmDatabase) return;
    let res;
    try { res = await pullVaultRpgMaker(p); } catch (e) { console.warn("rpg maker pull:", e); return; }
    if (!res.patches.length && !res.changes.length && !res.conflicts.length) return;
    for (const patch of res.patches) updateCollectionCell(patch.collectionId, patch.rowId, patch.fieldId, patch.value);
    // A description edited in RPG Maker is plain text: it replaces the formatted one.
    const descs = res.patches.filter((x) => x.fieldId === "description");
    if (descs.length) {
      setProject((prev) => prev && {
        ...prev,
        collections: prev.collections.map((c) => ({
          ...c,
          rows: c.rows.map((r) => (descs.some((d) => d.collectionId === c.id && d.rowId === r.id) ? { ...r, descriptionRich: undefined, descriptionLinks: undefined } : r)),
        })),
      });
    }
    // Save soon, so the database gets RPGST's side too (kept values, records to add back).
    setIsDirty(true);
    const key = JSON.stringify([res.changes, res.conflicts]);
    if (key !== rmReportKeyRef.current) {
      rmReportKeyRef.current = key;
      setRmReport({ changes: res.changes, conflicts: res.conflicts });
      for (const c of res.changes) logActivity({ source: "rpgmaker", key: c.kind === "removed" ? "act.rmRemoved" : "act.rmEdited", item: c.item });
      for (const c of res.conflicts) logActivity({ source: "rpgmaker", key: "act.rmConflict", item: `${c.item} · ${c.field}` });
    }
  };

  useEffect(() => {
    if (!isDesktop || !projectRowId) return;
    const onFocus = () => { void reconcileAssetsFromDisk(); void pullRpgMakerEdits(); };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [projectRowId]);

  // ── Outside edits ────────────────────────────────────────────────────────────
  // The project can change outside this window: the MCP server (an AI assistant editing
  // the vault or the web project), another browser tab, or a desktop push. Desktop
  // watches .evenstory/external-edit.json (the MCP server rewrites it after each edit);
  // web watches the row's updated_at. Either way the outside copy is folded in: taken as
  // is when nothing is unsaved here, else merged three-way against what we last saved, so
  // neither side's work is lost (items edited on both sides are kept twice).
  const extStampRef = useRef<{ key: string; stamp: string | null } | null>(null);
  const externalBusyRef = useRef(false);

  const foldInOutsideCopy = (outsideRaw: Project, local?: Project, opts?: { replace?: boolean }): Project | null => {
    const current = local ?? projectRef.current;
    if (!current) return null;
    const outside = normalizeLoadedProject(outsideRaw);
    outside.name = outsideRaw.name ?? outside.name;
    let base: Project | null = null;
    try { base = lastSavedJsonRef.current ? (JSON.parse(lastSavedJsonRef.current) as Project) : null; } catch { base = null; }
    let next = outside;
    let conflicts: MergeConflict[] = [];
    // A read-only copy (the project is being edited in another place) takes the
    // editing copy's version as is: nothing typed here is meant to be kept.
    const replace = !!opts?.replace || viewOnlyRef.current;
    if (!replace && (dirtyRef.current || JSON.stringify(current) !== lastSavedJsonRef.current)) {
      const res = mergeProjects({
        baseLocal: base, baseWeb: base, local: current, webRaw: outside, webLocal: outside,
        copy: { label: "outside edit", idSuffix: "OUTSIDE" },
        source: "outside",
      });
      next = res.merged;
      conflicts = res.conflicts;
    }
    // What's stored now is the outside copy; anything merged on top of it saves as usual.
    lastSavedJsonRef.current = JSON.stringify(outside);
    setProject(next);
    setIsDirty(JSON.stringify(next) !== lastSavedJsonRef.current);
    // Recent changes: on web a newer desktop push stamp means the desktop app sent it;
    // anything else came from an AI assistant (or another tab).
    const fromDesktop = !isDesktop && !!outsideRaw.desktopSync?.at && outsideRaw.desktopSync.at !== current.desktopSync?.at;
    logActivity(fromDesktop ? { source: "desktop", key: "act.fromDesktop" } : { source: "ai", key: "act.aiEdit" });
    if (conflicts.length) reportMerge(conflicts, "ai");
    return next;
  };

  // Desktop: has the MCP server touched the vault since we last looked?
  // Returns the project as it is after folding the edit in, or null when nothing changed.
  const checkVaultOutsideEdit = async (): Promise<Project | null> => {
    const vault = getVaultPath();
    if (!isDesktop || !vault || !projectRef.current) return null;
    const stamp = await readExternalEditStamp(vault);
    if (stamp === null) return null;
    const seen = extStampRef.current;
    if (!seen || seen.key !== vault) {
      extStampRef.current = { key: vault, stamp };
      return null;
    }
    if (seen.stamp === stamp) return null;
    const disk = await readVaultProject(vault);
    if (!disk) return null;
    extStampRef.current = { key: vault, stamp };
    const next = foldInOutsideCopy(disk);
    if (autoSyncOnSave) scheduleAutoSync();
    return next;
  };

  // Web: has the row moved on (MCP server, another tab, a desktop push)?
  const checkWebOutsideEdit = async (opts?: { replace?: boolean }): Promise<boolean> => {
    const rowId = projectRowId;
    if (isDesktop || !rowId || !projectRef.current) return false;
    const known = getWebRowVersion(rowId);
    const now = await fetchWebRowUpdatedAt(rowId).catch(() => null);
    if (!known || !now || now === known) return false;
    const row = await fetchWebProjectRow(rowId).catch(() => null);
    if (!row || rowId !== projectRowId) return false;
    setWebRowVersion(rowId, row.updatedAt);
    foldInOutsideCopy(row.project, undefined, opts);
    return true;
  };

  const checkOutsideEdit = async (opts?: { replace?: boolean }): Promise<boolean> => {
    if (externalBusyRef.current || savingRef.current) return false;
    externalBusyRef.current = true;
    try {
      return isDesktop ? !!(await checkVaultOutsideEdit()) : await checkWebOutsideEdit(opts);
    } catch (e) {
      console.warn("outside-edit check failed", e);
      return false;
    } finally {
      externalBusyRef.current = false;
    }
  };

  useEffect(() => {
    if (!projectRowId) return;
    extStampRef.current = null;
    void checkOutsideEdit(); // baseline
    // Desktop reads one tiny local file; web asks for one timestamp, less often.
    const timer = window.setInterval(() => { if (!document.hidden) void checkOutsideEdit(); }, isDesktop ? 1500 : 20000);
    const onFocus = () => { void checkOutsideEdit(); };
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [projectRowId]);

  // Desktop: keep ~/.rpgstorytoolkit/projects.json (the MCP server's list of projects) fresh.
  useEffect(() => {
    if (isDesktop) syncAgentRegistry();
  }, []);

  const loadOrCreateProject = async (uid: string): Promise<Project | null> => {
    // On web, reopen whichever project the user last had open.
    const preferred = !isDesktop && uid ? (localStorage.getItem(`web_active_project_${uid}`) ?? undefined) : undefined;
    const result = await platform.loadProject(uid, preferred);
    if (!result) {
      if (isDesktop) {
        setNeedsVaultPicker(true);
        return null;
      }
      throw new Error("Failed to load project.");
    }

    const { project: loaded, rowId } = result;
    const normalized = normalizeLoadedProject(loaded);
    normalized.name = loaded.name ?? normalized.name;

    setProject(normalized);
    setProjectRowId(rowId);
    if (isDesktop) void reconcileAssetsFromDisk();
    if (isDesktop) void pullRpgMakerEdits(normalized);
    if (!isDesktop && uid) {
      localStorage.setItem(`web_active_project_${uid}`, rowId);
      platform.listProjects(uid).then(setWebProjects).catch(() => {});
    }

    const savedDocId = localStorage.getItem(`lastDocId:${normalized.id}`);
    const savedColId = localStorage.getItem(`lastCollectionId:${normalized.id}`);
    const restoredDocId =
      savedDocId && normalized.documents.some((d) => d.id === savedDocId)
        ? savedDocId
        : normalized.documents[0]?.id ?? "";
    const restoredColId =
      savedColId && normalized.collections.some((c) => c.id === savedColId)
        ? savedColId
        : normalized.collections[0]?.id ?? "";
    setActiveDocId(restoredDocId);
    setActiveCollectionId(restoredColId);

    // Keep the recent-vaults entry's display name in sync with the project name.
    if (isDesktop) {
      const vp = getVaultPath();
      if (vp) updateRecentVaultName(vp, normalized.name);
      // Loads the saved sync link (incl. syncedHash) so unpushed local edits are
      // detected even across restarts. If the project is linked but we're signed
      // out and online, prompt to sign in so it can sync.
      getVaultSyncMeta()
        .then(async (m) => {
          setSyncMeta(m);
          if (m && typeof navigator !== "undefined" && navigator.onLine) {
            const { data } = await supabase.auth.getSession();
            if (!data.session) {
              setSignInContext("linkedOpen");
              setSignInModalOpen(true);
            }
          }
        })
        .catch(() => setSyncMeta(null));
    }

    return normalized;
  };

  // ── Web multi-project switcher ──────────────────────────────────────────
  const applyLoadedProject = (loaded: Project, rowId: string, uid: string) => {
    const normalized = normalizeLoadedProject(loaded);
    normalized.name = loaded.name ?? normalized.name;
    setProject(normalized);
    setProjectRowId(rowId);
    localStorage.setItem(`web_active_project_${uid}`, rowId);
    lastSavedJsonRef.current = JSON.stringify(normalized);
    setIsDirty(false);
    setActiveDocId(normalized.documents[0]?.id ?? "");
    setActiveCollectionId(normalized.collections[0]?.id ?? "");
  };

  const switchToProject = async (rowId: string) => {
    setProjectSwitcherOpen(false);
    if (!userId || rowId === projectRowId) return;
    if (isDirty && !(await saveBeforeLeaving())) return;
    setLoadingInit(true);
    try {
      const result = await platform.loadProject(userId, rowId);
      if (!result) throw new Error(t("alert.openProjectFailed"));
      applyLoadedProject(result.project, result.rowId, userId);
      setWebProjects(await platform.listProjects(userId));
    } catch (e: any) {
      appModal.alert(e?.message ?? t("alert.openProjectFailed"), { title: t("alert.openProject") });
    } finally {
      setLoadingInit(false);
    }
  };

  const createNewWebProject = async () => {
    setProjectSwitcherOpen(false);
    if (isGuest) {
      promptCreateAccount(t("gate.multiProject"), "multi_project");
      return;
    }
    if (!profile?.is_pro) {
      track("upgrade_prompt_shown", { reason: "multi_project" });
      const ok = await appModal.confirm({
        title: t("dlg.proFeature"),
        message: t("dlg.multiProjectPro"),
        confirmText: t("profile.upgradePro"),
        cancelText: t("plan.notNow"),
      });
      track("upgrade_prompt_result", { reason: "multi_project", accepted: ok });
      if (ok) goPro();
      return;
    }
    if (isDirty && !(await saveBeforeLeaving())) return;
    setLoadingInit(true);
    try {
      const result = await platform.createProject(userId!, createSeedProject(undefined, undefined, lang));
      applyLoadedProject(result.project, result.rowId, userId!);
      setWebProjects(await platform.listProjects(userId!));
    } catch (e: any) {
      appModal.alert(e?.message ?? t("alert.createProjectFailed"), { title: t("file.newProject") });
    } finally {
      setLoadingInit(false);
    }
  };

  // Close the project switcher on outside click.
  useEffect(() => {
    if (!projectSwitcherOpen) return;
    const onDown = (e: MouseEvent) => {
      if (!projectSwitcherRef.current?.contains(e.target as Node)) setProjectSwitcherOpen(false);
    };
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, [projectSwitcherOpen]);

  // Track online/offline so we can warn before anything that needs the network.
  // Coming back online says so (and what catches up); web also saves what was kept here.
  const wentOfflineRef = useRef(typeof navigator !== "undefined" && !navigator.onLine);
  useEffect(() => {
    const update = () => {
      const off = !navigator.onLine;
      setIsOffline(off);
      if (off) { wentOfflineRef.current = true; return; }
      if (!wentOfflineRef.current) return;
      wentOfflineRef.current = false;
      if (!isDesktop && dirtyRef.current) scheduleAutoSave();
      const linked = isDesktop && !!syncMetaRef.current;
      showSyncToast({
        tone: "ok",
        title: t("sp.backOnline"),
        body: isDesktop ? (linked ? t("sp.backOnlineSync") : undefined) : (dirtyRef.current ? t("sp.backOnlineSave") : undefined),
      });
    };
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t, projectRowId]);

  // Web: a "?upgrade=1" deep link (e.g. from the desktop upgrade prompt) opens
  // the profile modal so the user can go Pro.
  useEffect(() => {
    if (isDesktop) return;
    if (/[?&]upgrade=1\b/.test(window.location.search || "")) {
      const t = setTimeout(() => openProfileModal(), 300);
      return () => clearTimeout(t);
    }
  }, []);

  // Web: Stripe sends the customer back to "/?pro=1&cs=<checkout session id>" on a
  // completed checkout, and "/?checkout=cancelled" when they back out. Record the
  // conversion in GA once per session id, then clean the query string so a refresh
  // or a shared URL can't double-count it.
  useEffect(() => {
    if (isDesktop) return;
    const params = new URLSearchParams(window.location.search || "");
    const sessionId = params.get("cs");
    const cancelled = params.get("checkout") === "cancelled";
    if (!sessionId && !cancelled) return;

    if (sessionId) {
      const key = `rpgst_purchase_${sessionId}`;
      let already = false;
      try {
        already = window.localStorage.getItem(key) === "1";
      } catch {
        /* private mode: fall through and report once per page load */
      }
      if (!already) {
        // List price of the chosen plan ($5/month or $50/year); promo codes can
        // reduce what was actually charged, so treat this as list price, not revenue.
        const yearlyPlan = params.get("plan") === "yearly";
        track("purchase", {
          transaction_id: sessionId,
          currency: "USD",
          value: yearlyPlan ? 50 : 5,
          items: [{ item_id: yearlyPlan ? "pro_yearly" : "pro_monthly", item_name: "RPG Story Toolkit Pro" }],
        });
        try {
          window.localStorage.setItem(key, "1");
        } catch {
          /* ignore */
        }
      }
    } else if (cancelled) {
      track("checkout_cancelled");
    }

    params.delete("cs");
    params.delete("plan");
    params.delete("pro");
    params.delete("checkout");
    const qs = params.toString();
    window.history.replaceState({}, "", window.location.pathname + (qs ? `?${qs}` : "") + window.location.hash);
  }, []);

  const requireOnline = (): boolean => {
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      appModal.alert(t("alert.offlineBody"), { title: t("sync.offline") });
      return false;
    }
    return true;
  };

  // ── Desktop: optional web-account session for syncing ───────────────────
  useEffect(() => {
    if (!isDesktop) return;
    supabase.auth.getSession().then(({ data }) => setSyncSession(data.session ?? null)).catch(() => {});
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSyncSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  // Track whether the signed-in web account is Pro (sync requires Pro). Re-checks
  // on window focus too, so it picks up an upgrade made in the browser.
  useEffect(() => {
    if (!isDesktop) return;
    const uid = syncSession?.user?.id;
    if (!uid) { setSyncIsPro(false); setAvatarUrl(null); return; }
    let cancelled = false;
    const refresh = () => {
      supabase
        .from("profiles")
        .select("is_pro, avatar_path")
        .eq("id", uid)
        .maybeSingle()
        .then(({ data }) => {
          if (cancelled) return;
          setSyncIsPro(!!data?.is_pro);
          // Show the account's profile picture (from the web "avatars" bucket).
          refreshAvatarSignedUrl((data as { avatar_path?: string | null } | null)?.avatar_path ?? null);
        });
    };
    refresh();
    window.addEventListener("focus", refresh);
    return () => { cancelled = true; window.removeEventListener("focus", refresh); };
  }, [syncSession?.user?.id]);

  const desktopSignIn = async () => {
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setSignInError(t("alert.offlineSignIn"));
      return;
    }
    setSignInBusy(true);
    setSignInError(null);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: signInEmail.trim(),
        password: signInPassword,
      });
      if (error) throw error;
      setSignInModalOpen(false);
      setSignInContext("default");
      setSignInPassword("");
    } catch (e: any) {
      setSignInError(e?.message ?? t("alert.signInFailed"));
    } finally {
      setSignInBusy(false);
    }
  };

  // Sign-in from the sync panel's own form; returns an error message, or null when signed in.
  const panelSignIn = async (email: string, password: string): Promise<string | null> => {
    if (typeof navigator !== "undefined" && !navigator.onLine) return t("alert.offlineSignIn");
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) return error.message || t("alert.signInFailed");
      return null;
    } catch (e: any) {
      return e?.message ?? t("alert.signInFailed");
    }
  };

  const desktopSignOut = async () => {
    try { await supabase.auth.signOut(); } catch { /* ignore */ }
    setSyncSession(null);
  };

  // Gate a sync action behind a signed-in Pro web account.
  const requireSyncPro = (): boolean => {
    if (!requireOnline()) return false;
    if (!syncSession) {
      setSignInModalOpen(true);
      return false;
    }
    if (!syncIsPro) {
      void appModal
        .confirm({
          title: t("dlg.proRequired"),
          message: t("dlg.syncPro"),
          confirmText: t("profile.upgradePro"),
          cancelText: t("plan.notNow"),
        })
        .then((ok) => {
          if (ok) platform.openExternal("https://app.rpgstorytoolkit.com/?upgrade=1");
        });
      return false;
    }
    return true;
  };

  // Record a successful sync using the web row's authoritative updated_at, so the
  // staleness check below compares like-for-like (no client/server clock skew).
  const stampSynced = async (
    webProjectId: string,
    accountId: string,
    syncedProject: Project | null | undefined,
    vault?: string,
    assetPaths?: string[],
    serverUpdatedAt?: string | null,
    webProject?: Project | null
  ) => {
    // Prefer the authoritative updated_at returned by the write; only fetch if absent.
    let ts = serverUpdatedAt ?? "";
    if (!ts) {
      ts = new Date().toISOString();
      try {
        const { data } = await supabase.from("projects").select("updated_at").eq("id", webProjectId).maybeSingle();
        if (data?.updated_at) ts = data.updated_at as string;
      } catch { /* ignore */ }
    }
    const syncedHash = syncedProject ? hashString(syncContentString(syncedProject)) : undefined;
    const meta = { webProjectId, accountId, lastSyncedAt: ts, syncedHash, syncedAssetPaths: assetPaths };
    await setVaultSyncMeta(meta, vault);
    // Baseline for the next item-by-item merge: this project in both forms.
    if (syncedProject && webProject) {
      await setVaultSyncBase({ local: syncedProject, web: webProject }, vault).catch(console.warn);
    }
    setSyncMeta(meta);
    setWebHasNewer(false);
    return meta;
  };

  // Quietly check whether the linked web project is newer than our last sync.
  const checkWebNewer = useCallback(async () => {
    if (!isDesktop) return;
    if (!syncMeta || !syncSession || syncSession.user?.id !== syncMeta.accountId) { setWebHasNewer(false); return; }
    if (typeof navigator !== "undefined" && !navigator.onLine) return;
    try {
      const { data } = await supabase.from("projects").select("updated_at").eq("id", syncMeta.webProjectId).maybeSingle();
      const webTs = data?.updated_at ? new Date(data.updated_at as string).getTime() : 0;
      const localTs = syncMeta.lastSyncedAt ? new Date(syncMeta.lastSyncedAt).getTime() : 0;
      setWebHasNewer(webTs > localTs + 1000); // 1s tolerance
    } catch { /* ignore */ }
  }, [syncMeta, syncSession]);

  // Re-check when the link changes, when the window regains focus, and periodically.
  useEffect(() => {
    if (!isDesktop || !syncMeta) { setWebHasNewer(false); return; }
    checkWebNewer();
    const onFocus = () => checkWebNewer();
    window.addEventListener("focus", onFocus);
    const id = window.setInterval(checkWebNewer, 60000);
    return () => { window.removeEventListener("focus", onFocus); window.clearInterval(id); };
  }, [checkWebNewer, syncMeta]);

  // Pull: open a picker of the web account's projects.
  const pullProjectFromWeb = async () => {
    if (!requireSyncPro()) return;
    const uid = syncSession!.user.id;
    setTransferBusy(true);
    try {
      setWebPickerProjects(await webPlatform.listProjects(uid));
      setWebPickerOpen(true);
    } catch (e: any) {
      appModal.alert(e?.message ?? t("alert.listWebFailed"), { title: t("dlg.sync") });
    } finally {
      setTransferBusy(false);
    }
  };

  // Pull a specific web project into a brand-new local vault and link them.
  const doPullProject = async (projectId: string) => {
    setWebPickerOpen(false);
    if (!requireSyncPro()) return;
    const uid = syncSession!.user.id;
    const picked = await createVaultFolder();
    if (!picked) return;
    setLoadingInit(true);
    setImportProgress({ title: t("import.title"), step: t("import.fetching"), done: 0, total: 0 });
    try {
      const result = await webPlatform.loadProject(uid, projectId);
      if (!result) throw new Error(t("alert.webProjectNotFound"));
      const proj = normalizeLoadedProject(result.project, { keepAssetPaths: true });
      proj.name = result.project.name ?? proj.name;
      const webForm = structuredClone(proj);
      const title = t("import.importingName").replace("{name}", proj.name);

      const vault = (await renameVaultFolder(proj.name)) ?? picked;

      // Download the project's assets from the web (several at once), then re-key them into the
      // vault's engine-readable scheme and write everything locally.
      const paths = collectAssetPaths(proj);
      const bytes = new Map<string, Uint8Array>();
      let fetched = 0;
      setImportProgress({ title, step: t("import.downloading"), done: 0, total: paths.length });
      await runPool(paths, 8, async (p) => {
        const b = await webPlatform.readAssetBytes(p).catch(() => null);
        if (b) bytes.set(p, b);
        fetched += 1;
        setImportProgress({ title, step: t("import.downloading"), done: fetched, total: paths.length });
      });
      await rekeyAndUploadAssets(proj, bytes, (done, total) =>
        setImportProgress({ title, step: t("import.saving"), done, total }));
      setImportProgress({ title, step: t("import.writing"), done: 0, total: 0 });
      await platform.saveProject(vault, proj);
      await stampSynced(projectId, uid, proj, vault, webAssetPathsFor(proj, uid), null, webForm);

      setProjectRowId(vault);
      updateRecentVaultName(vault, proj.name);
      setRecentVaults(getRecentVaults());
      setNeedsVaultPicker(false);
      setProject(proj);
      setActiveDocId(proj.documents[0]?.id ?? "");
      setActiveCollectionId(proj.collections[0]?.id ?? "");
      lastSavedJsonRef.current = JSON.stringify(proj);
      setIsDirty(false);
      setImportProgress(null);
      setLoadingInit(false);
      await appModal.alert(t("alert.importedLinked"), { title: t("alert.imported") });
    } catch (e: any) {
      setImportProgress(null);
      appModal.alert(e?.message ?? t("alert.importFailedBody"), { title: t("dlg.sync") });
    } finally {
      setImportProgress(null);
      setLoadingInit(false);
    }
  };

  // Create a new local vault that also creates a linked project on the web account.
  const createSyncedVault = async () => {
    if (!requireSyncPro()) return;
    const uid = syncSession!.user.id;
    const picked = await createVaultFolder();
    if (!picked) return;
    setLoadingInit(true);
    setVaultPickerBusy(true);
    try {
      const seed = createSeedProject(undefined, undefined, lang);
      const norm = normalizeLoadedProject(seed);
      const vault = (await renameVaultFolder(norm.name)) ?? picked;
      await platform.saveProject(vault, norm);
      const created = await webPlatform.createProject(uid, norm);
      await stampSynced(created.rowId, uid, norm, vault, webAssetPathsFor(norm, uid), null, structuredClone(norm));

      setProjectRowId(vault);
      updateRecentVaultName(vault, seed.name);
      setRecentVaults(getRecentVaults());
      setNeedsVaultPicker(false);
      setProject(norm);
      setActiveDocId(norm.documents[0]?.id ?? "");
      setActiveCollectionId(norm.collections[0]?.id ?? "");
      lastSavedJsonRef.current = JSON.stringify(norm);
      setIsDirty(false);
      setLoadingInit(false);
      await appModal.alert(t("alert.syncedVaultBody"), { title: t("alert.syncedVault") });
    } catch (e: any) {
      appModal.alert(e?.message ?? t("alert.createSyncedFailed"), { title: t("dlg.sync") });
    } finally {
      setVaultPickerBusy(false);
      setLoadingInit(false);
    }
  };

  // Launcher "Create new project": a signed-in Pro account creates a synced
  // project (local + web); otherwise it's a plain local project.
  const handleCreateNewProject = () => {
    if (syncSession && syncIsPro) createSyncedVault();
    else openVaultAndLoad(null, { create: true });
  };

  // Launcher "Import project": signed-in users choose web vs file; otherwise file.
  const handleLauncherImport = () => {
    if (syncSession) setImportChooserOpen(true);
    else importFileInputRef.current?.click();
  };

  // Re-key a project's assets into the WEB storage scheme (mutates `proj`, which
  // must be a clone). Returns the uploads to perform plus `allWebPaths` (every
  // asset's web path). When `alreadySynced` is given, assets already on the web are
  // re-keyed (so the saved JSON points at them) but skipped from the upload list.
  const rekeyForWeb = (proj: Project, accountId: string, alreadySynced?: Set<string>) => {
    const pathMap = new Map<string, string>();
    const uploads: { oldPath: string; newPath: string; name: string; mime: string }[] = [];
    const allWebPaths = new Set<string>();
    const rekey = (oldPath: string, newPath: string, name: string, mime: string): string => {
      if (!oldPath) return oldPath;
      const ex = pathMap.get(oldPath);
      if (ex) return ex;
      pathMap.set(oldPath, newPath);
      allWebPaths.add(newPath);
      if (!alreadySynced || !alreadySynced.has(newPath)) {
        uploads.push({ oldPath, newPath, name, mime });
      }
      return newPath;
    };
    for (const col of proj.collections ?? []) {
      for (const row of col.rows ?? []) {
        for (const a of row.assets ?? []) {
          if (!a?.path) continue;
          const safeName = sanitizeSegment(a.name) || "file";
          // Keep where it lives in the vault (subfolders and all), so a download puts it back there.
          if (!a.path.includes("/" + col.id + "/")) a.vaultPath = a.path;
          a.path = rekey(a.path, `${accountId}/${proj.id}/${col.id}/${row.id}/${a.id}_${safeName}`, a.name, a.mime || "application/octet-stream");
        }
      }
    }
    // The wiki cover is one of the record images above: point it at the web copy.
    const look = proj.view?.wiki?.appearance;
    if (look?.coverPath && pathMap.has(look.coverPath)) look.coverPath = pathMap.get(look.coverPath);
    const covers = proj.view?.timelineCovers;
    if (covers) {
      for (const k of Object.keys(covers)) {
        const beat = Number(k);
        const oldP = covers[beat];
        if (!oldP) continue;
        const base = sanitizeSegment(oldP.split("/").pop() || `cover_${beat}`) || `cover_${beat}`;
        covers[beat] = rekey(oldP, `${accountId}/${proj.id}/timeline/${beat}_${base}`, base, guessImageMime(base));
      }
    }
    const remap = (oldPath?: string): string | undefined => {
      if (!oldPath) return oldPath;
      const known = pathMap.get(oldPath);
      if (known) return known;
      const base = sanitizeSegment(oldPath.split("/").pop() || "map") || "map";
      return rekey(oldPath, `${accountId}/${proj.id}/worldmaps/${Date.now()}_${base}`, base, guessImageMime(base));
    };
    for (const m of proj.worldMaps ?? []) m.imagePath = remap(m.imagePath);
    if (proj.view) proj.view.worldMapImagePath = remap(proj.view.worldMapImagePath);
    return { uploads, allWebPaths: [...allWebPaths], pathMap };
  };

  // Every web asset path for a project (no upload) — used to record the synced asset
  // set after a pull, so a subsequent push knows those bytes are already on the web.
  const webAssetPathsFor = (proj: Project, accountId: string): string[] =>
    rekeyForWeb(structuredClone(proj), accountId).allWebPaths;

  // Push the current local project (+ assets) up to its linked web project. Only
  // assets not already on the web are uploaded. Returns the synced baseline project
  // and the full set of web asset paths (to stamp into sync.json).
  // Raised when a safe (non-forced) push finds the web copy changed since our baseline.
  const WEB_CONFLICT = "WEB_CONFLICT";

  const syncPushToWeb = async (
    webProjectId: string,
    accountId: string,
    opts?: { incremental?: boolean; force?: boolean; project?: Project; expectedUpdatedAt?: string | null }
  ): Promise<{ project: Project; webProject: Project; assetPaths: string[]; updatedAt: string | null }> => {
    const live = (opts?.project ?? projectRef.current ?? project) as Project;
    const clone = structuredClone(live) as Project;
    // Lets the web app show "also on desktop, last synced …". Web copy only.
    clone.desktopSync = desktopSyncStamp(getVaultPath());
    const meta = await getVaultSyncMeta(getVaultPath() ?? undefined);

    // Safe pushes use optimistic concurrency against our last-synced timestamp (or the
    // web timestamp a merge was based on); forced pushes ("Sync now → Push") overwrite.
    const expected = opts?.force ? null : opts?.expectedUpdatedAt ?? meta?.lastSyncedAt ?? null;

    // Manual/forced pushes re-upload everything (authoritative); auto-sync only new assets.
    const already = opts?.incremental ? new Set(meta?.syncedAssetPaths ?? []) : new Set<string>();
    const { uploads, allWebPaths } = rekeyForWeb(clone, accountId, already);

    // Upload new assets first. Track which actually landed so a failed upload is never
    // recorded as synced (it'll retry next time). A thrown upload aborts the whole push
    // so the web row never points at missing bytes.
    const uploadedNew = new Set<string>();
    for (const u of uploads) {
      const data = await platform.readAssetBytes(u.oldPath).catch(() => null);
      if (!data) continue; // can't read locally — skip, do NOT mark as synced
      const file = new File([data as unknown as BlobPart], u.name, { type: u.mime });
      await webPlatform.uploadAsset(file, u.newPath);
      uploadedNew.add(u.newPath);
    }

    const result = await webPlatform.saveProjectIfUnchanged!(webProjectId, clone, expected);
    if (!result.ok) {
      setWebHasNewer(true);
      throw new Error(WEB_CONFLICT);
    }

    // Synced asset set = previously-synced (still present) + newly uploaded; never the
    // ones we couldn't read.
    const syncedAssets = allWebPaths.filter((p) => already.has(p) || uploadedNew.has(p));
    return { project: live, webProject: clone, assetPaths: syncedAssets, updatedAt: result.updatedAt };
  };

  // Web asset path → vault path for every asset whose bytes are already on this device
  // (current project + last-synced baseline), so pulls/merges download only new files.
  const knownLocalAssetPaths = (local: Project | null, base: { local: Project; web: Project } | null, accountId: string) => {
    const known = new Map<string, string>();
    const add = (webPath?: string, localPath?: string) => { if (webPath && localPath) known.set(webPath, localPath); };
    if (base) {
      const lCols = new Map(base.local.collections.map((c) => [c.id, c] as const));
      for (const wc of base.web.collections ?? []) {
        const lRows = new Map((lCols.get(wc.id)?.rows ?? []).map((r) => [r.id, r] as const));
        for (const wr of wc.rows ?? []) {
          const lAssets = lRows.get(wr.id)?.assets ?? [];
          for (const wa of wr.assets ?? []) add(wa.path, lAssets.find((a) => a.id === wa.id)?.path);
        }
      }
      const wCov = base.web.view?.timelineCovers ?? {};
      const lCov = base.local.view?.timelineCovers ?? {};
      for (const k of Object.keys(wCov)) add(wCov[Number(k)], lCov[Number(k)]);
      const lMaps = new Map((base.local.worldMaps ?? []).map((m) => [m.id, m] as const));
      for (const m of base.web.worldMaps ?? []) add(m.imagePath, lMaps.get(m.id)?.imagePath);
      add(base.web.view?.worldMapImagePath, base.local.view?.worldMapImagePath);
    }
    if (local) {
      for (const [localPath, webPath] of rekeyForWeb(structuredClone(local), accountId).pathMap) {
        if (!known.has(webPath)) known.set(webPath, localPath);
      }
    }
    return known;
  };

  // Convert a WEB-form project into vault form: re-key every asset path, downloading
  // only files not already on this device. Never overwrites a different local file
  // that happens to share a name. Returns a new project; `webProj` is untouched.
  // `download: false` only plans: every file's vault path is worked out and recorded in `plan`
  // (vault path -> web path, with its name / mime), nothing is written — so a merge can decide first
  // and fetch only what the merged project actually uses (downloadPlanned()). Otherwise a file the merge
  // then drops was already on disk, and the vault's auto-attach brought it straight back.
  const localizeWebProject = async (
    webProj: Project,
    known: Map<string, string>,
    opts: { download?: boolean; plan?: Map<string, { webPath: string; name: string; mime: string }> } = {}
  ): Promise<Project> => {
    const download = opts.download ?? true;
    const proj = structuredClone(webProj);
    const done = new Map<string, string>();
    const place = async (webPath: string | undefined, target: string, name: string, mime: string): Promise<string | undefined> => {
      if (!webPath) return webPath;
      const cached = done.get(webPath);
      if (cached) return cached;
      const knownPath = known.get(webPath);
      if (knownPath && (await vaultAssetExists(knownPath))) {
        done.set(webPath, knownPath);
        return knownPath;
      }
      let dest = knownPath ?? target;
      if (!knownPath && (await vaultAssetExists(dest))) {
        const cut = dest.lastIndexOf("/") + 1;
        dest = `${dest.slice(0, cut)}${Date.now().toString(36)}_${dest.slice(cut)}`;
      }
      if (download) {
        const bytes = await webPlatform.readAssetBytes(webPath).catch(() => null);
        if (bytes) await platform.uploadAsset(new File([bytes as unknown as BlobPart], name, { type: mime }), dest);
      } else {
        opts.plan?.set(dest, { webPath, name, mime });
      }
      done.set(webPath, dest);
      return dest;
    };

    for (const col of proj.collections ?? []) {
      const colSlug = colVaultSegments(col.folderPath, col.name).join("/");
      for (const row of col.rows ?? []) {
        const entityKey = String(row.values?.["id"] ?? "") || row.id;
        for (const a of row.assets ?? []) {
          if (!a?.path) continue;
          const safeName = sanitizeSegment(a.name) || "file";
          // Back where it lived in the vault (its subfolder) if the web knows; else the row's folder.
          const home = `${colSlug}/${entityKey}/`;
          const target = a.vaultPath && a.vaultPath.startsWith(home) && !a.vaultPath.includes("..") ? a.vaultPath : `${home}${safeName}`;
          a.path = (await place(a.path, target, a.name, a.mime || "application/octet-stream")) ?? a.path;
          delete a.vaultPath;
        }
      }
    }
    // And the wiki cover back to this device's copy of that record image.
    const look = proj.view?.wiki?.appearance;
    if (look?.coverPath && done.has(look.coverPath)) look.coverPath = done.get(look.coverPath);
    const covers = proj.view?.timelineCovers;
    if (covers) {
      for (const k of Object.keys(covers)) {
        const beat = Number(k);
        const webPath = covers[beat];
        if (!webPath) continue;
        const base = sanitizeSegment(webPath.split("/").pop() || `cover_${beat}`) || `cover_${beat}`;
        covers[beat] = (await place(webPath, `timeline/${beat}/${base}`, base, guessImageMime(base))) ?? webPath;
      }
    }
    const mapImage = async (webPath?: string) => {
      if (!webPath) return webPath;
      const base = sanitizeSegment(webPath.split("/").pop() || "map") || "map";
      return place(webPath, `worldmaps/${base}`, base, guessImageMime(base));
    };
    for (const m of proj.worldMaps ?? []) m.imagePath = await mapImage(m.imagePath);
    if (proj.view) proj.view.worldMapImagePath = await mapImage(proj.view.worldMapImagePath);
    return proj;
  };

  // True when this device has content that isn't on the web yet (or no record of it).
  const hasUnsyncedLocal = (local: Project | null, meta: { syncedHash?: string } | null) =>
    !!local && (!meta?.syncedHash || hashString(syncContentString(local)) !== meta.syncedHash);

  // Show a freshly synced/merged project, keeping the open document/table if they survived.
  // `startedFrom` = the project as it was when the sync began. Syncs run in the background
  // now (no splash), so anything typed meanwhile is folded in on top instead of being lost.
  const adoptSyncedProject = (proj: Project, startedFrom?: Project | null) => {
    const current = projectRef.current;
    let next = proj;
    if (startedFrom && current && current !== startedFrom && JSON.stringify(current) !== JSON.stringify(startedFrom)) {
      next = normalizeLoadedProject(mergeProjects({ baseLocal: startedFrom, baseWeb: startedFrom, local: current, webRaw: proj, webLocal: proj }).merged);
    }
    setProject(next);
    setActiveDocId((cur) => (next.documents.some((d) => d.id === cur) ? cur : next.documents[0]?.id ?? ""));
    setActiveCollectionId((cur) => (next.collections.some((c) => c.id === cur) ? cur : next.collections[0]?.id ?? ""));
    lastSavedJsonRef.current = JSON.stringify(proj);
    setIsDirty(next !== proj);
  };

  // Load the linked web project in both forms: as stored on the web, and localized
  // into the vault (only new assets downloaded).
  const fetchWebProject = async (
    webProjectId: string,
    accountId: string,
    opts: { download?: boolean; plan?: Map<string, { webPath: string; name: string; mime: string }> } = {}
  ) => {
    const result = await webPlatform.loadProject(accountId, webProjectId);
    if (!result) throw new Error(t("alert.linkedWebGone"));
    const webProject = normalizeLoadedProject(result.project, { keepAssetPaths: true });
    webProject.name = result.project.name ?? webProject.name;
    const base = await getVaultSyncBase();
    const localized = await localizeWebProject(webProject, knownLocalAssetPaths(projectRef.current, base, accountId), opts);
    return { webProject, localized: normalizeLoadedProject(localized), base };
  };

  // After a merge: fetch the planned web files the merged project actually uses and doesn't have yet.
  const downloadPlanned = async (merged: Project, plan: Map<string, { webPath: string; name: string; mime: string }>) => {
    const used = new Set<string>();
    for (const col of merged.collections ?? []) for (const row of col.rows ?? []) for (const a of row.assets ?? []) if (a?.path) used.add(a.path);
    for (const p of Object.values(merged.view?.timelineCovers ?? {})) if (p) used.add(p);
    for (const m of merged.worldMaps ?? []) if (m.imagePath) used.add(m.imagePath);
    if (merged.view?.worldMapImagePath) used.add(merged.view.worldMapImagePath);
    for (const [dest, f] of plan) {
      if (!used.has(dest) || (await vaultAssetExists(dest))) continue;
      const bytes = await webPlatform.readAssetBytes(f.webPath).catch(() => null);
      if (bytes) await platform.uploadAsset(new File([bytes as unknown as BlobPart], f.name, { type: f.mime }), dest);
    }
  };

  // Pull the linked web project down, overwriting the local vault. Any local work that
  // isn't on the web yet is backed up first. Returns the new baseline (both forms).
  const syncPullFromWeb = async (webProjectId: string, accountId: string): Promise<{ project: Project; webProject: Project }> => {
    const local = projectRef.current;
    if (local && hasUnsyncedLocal(local, await getVaultSyncMeta())) await writeVaultBackup(local, "before-pull");
    const { webProject, localized } = await fetchWebProject(webProjectId, accountId);
    const vault = getVaultPath();
    if (vault) await platform.saveProject(vault, localized);
    adoptSyncedProject(localized, local);
    void reconcileAssetsFromDisk();
    return { project: localized, webProject };
  };

  // Merge: combine this device's changes with the web's item by item (syncMerge.ts),
  // then push the result. Nothing is dropped: items edited on both sides are kept
  // twice. Local work is backed up first. Throws WEB_CONFLICT if the web changed
  // mid-merge (the merged result stays local, so the next attempt just merges again).
  const syncMergeWithWeb = async (webProjectId: string, accountId: string): Promise<MergeConflict[]> => {
    if (dirtyRef.current) await saveProjectToSupabase();
    const local = projectRef.current;
    if (!local) throw new Error(t("alert.noProject"));

    // Read the web timestamp BEFORE the data: if the web changes after this, our push
    // is refused (optimistic concurrency) instead of overwriting that change.
    const { data: tsRow } = await supabase.from("projects").select("updated_at").eq("id", webProjectId).maybeSingle();
    const webUpdatedAt = (tsRow?.updated_at as string | undefined) ?? null;

    await writeVaultBackup(local, "before-merge");
    // Plan the web's files without fetching any: only what the merge keeps is downloaded (below).
    const plan = new Map<string, { webPath: string; name: string; mime: string }>();
    const { webProject, localized, base } = await fetchWebProject(webProjectId, accountId, { download: false, plan });
    const { merged: raw, conflicts } = mergeProjects({
      baseLocal: base?.local ?? null,
      baseWeb: base?.web ?? null,
      local,
      webRaw: webProject,
      webLocal: localized,
    });
    const merged = normalizeLoadedProject(raw);
    await downloadPlanned(merged, plan);

    const vault = getVaultPath();
    if (vault) await platform.saveProject(vault, merged);
    adoptSyncedProject(merged, local);
    void reconcileAssetsFromDisk();

    const res = await syncPushToWeb(webProjectId, accountId, { incremental: true, project: merged, expectedUpdatedAt: webUpdatedAt });
    await stampSynced(webProjectId, accountId, merged, undefined, res.assetPaths, res.updatedAt, res.webProject);
    void syncPublishedWikiSnapshot(res.webProject);
    return conflicts;
  };

  // ── Sync panel helpers ──
  const toastSeqRef = useRef(0);
  const showSyncToast = (d: Omit<SyncToastData, "id">) => setSyncToast({ ...d, id: ++toastSeqRef.current });
  const logActivity = (e: Omit<SyncActivity, "at"> & { at?: string }) => {
    const pid = projectRef.current?.id;
    if (!pid) return;
    setSyncActivity((list) => {
      const next = addActivity(list, { at: e.at ?? new Date().toISOString(), ...e } as SyncActivity);
      try { localStorage.setItem(activityStorageKey(pid), JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  };
  // After a merge: a toast, plus "Review" when something was kept twice.
  const reportMerge = (conflicts: MergeConflict[], from: "web" | "ai") => {
    if (conflicts.length) {
      showSyncToast({
        tone: "warn",
        title: from === "web" ? t("sp.toastMerged") : t("sp.toastOutside"),
        body: (conflicts.length === 1 ? t("sp.toastKeptOne") : t("sp.toastKeptMany").replace("{n}", String(conflicts.length))),
        review: true,
      });
    } else if (from === "web") {
      showSyncToast({ tone: "ok", title: t("sp.toastMerged"), body: t("sp.toastMergedBody") });
    }
  };

  // File → Restore a backup… (desktop): replace the project with a backup snapshot.
  const restoreBackup = async () => {
    setFileMenuOpen(false);
    const backups = await listVaultBackups();
    if (backups.length === 0) {
      appModal.alert(t("backup.none"), { title: t("backup.title") });
      return;
    }
    const reasonLabel: Record<string, string> = {
      "before-pull": t("backup.beforePull"),
      "before-merge": t("backup.beforeMerge"),
      "web-before-push": t("backup.webBeforePush"),
      "before-restore": t("backup.beforeRestore"),
    };
    const file = await appModal.select({
      title: t("backup.title"),
      message: t("backup.choose"),
      options: backups.map((b) => ({ value: b.file, label: `${b.date.toLocaleString()} (${reasonLabel[b.reason] ?? b.reason})` })),
      defaultValue: backups[0].file,
      confirmText: t("backup.restore"),
    });
    if (!file) return;
    try {
      const restored = normalizeLoadedProject(await readVaultBackup(file));
      const current = projectRef.current;
      if (current) await writeVaultBackup(current, "before-restore");
      // Keep this vault's identity; mark dirty so it saves (and syncs) as a normal edit.
      restored.id = current?.id ?? restored.id;
      setProject(restored);
      setActiveDocId(restored.documents[0]?.id ?? "");
      setActiveCollectionId(restored.collections[0]?.id ?? "");
      setIsDirty(true);
      await appModal.alert(t("backup.restored"), { title: t("backup.title") });
    } catch (e: any) {
      appModal.alert(e?.message ?? t("backup.readFailed"), { title: t("backup.title") });
    }
  };

  // Runs a sync in the background: the pill spins, the app stays usable (no splash).
  const syncBusyCountRef = useRef(0);
  const withSyncBusy = async <T,>(fn: () => Promise<T>): Promise<T> => {
    syncBusyCountRef.current++;
    setSyncBusy(true);
    try {
      return await fn();
    } finally {
      syncBusyCountRef.current = Math.max(0, syncBusyCountRef.current - 1);
      if (!syncBusyCountRef.current) setSyncBusy(false);
    }
  };

  // The line at the top of the "Other ways to sync" dialog.
  const syncWaysInfo = async (): Promise<string> => {
    let webUpdated = t("syncdlg.unknown");
    try {
      const { data } = await supabase.from("projects").select("updated_at").eq("id", syncMeta!.webProjectId).maybeSingle();
      if (data?.updated_at) webUpdated = new Date(data.updated_at as string).toLocaleString();
    } catch { /* ignore */ }
    const localInfo = isDirty
      ? t("syncdlg.unsaved")
      : syncMeta?.lastSyncedAt
        ? t("syncdlg.lastSynced").replace("{when}", new Date(syncMeta.lastSyncedAt).toLocaleString())
        : t("syncdlg.notYet");
    return t("sp.waysInfo").replace("{web}", webUpdated).replace("{local}", localInfo);
  };

  // "Sync now" (sync panel, File menu, Mac menu bar). With a baseline it simply merges
  // (that covers every case: only here changed, only the web changed, or both), and says
  // "up to date" when neither side moved. Without a baseline (older links) it asks which
  // way, in the "Other ways to sync" dialog. `way` = a choice made in that dialog.
  const syncNow = async (way?: SyncWay) => {
    setFileMenuOpen(false);
    if (!syncMeta) { setSyncPanelOpen(true); return; }
    if (!requireOnline()) return;
    if (!syncSession || !syncIsPro) { setSyncPanelOpen(true); return; }
    if (syncSession.user.id !== syncMeta.accountId) {
      const relink = await appModal.confirm({
        title: t("dlg.differentAccount"),
        message: t("dlg.differentAccountMsg"),
        confirmText: t("dlg.syncToThisAccount"),
        cancelText: t("common.cancel"),
      });
      if (relink) await syncExistingToWeb({ skipConfirm: true });
      return;
    }
    if (syncBusyCountRef.current) return;
    const { webProjectId, accountId } = syncMeta;
    let choice: SyncWay | undefined = way;
    if (!choice) {
      if (!(await getVaultSyncBase())) { setSyncPanelOpen(false); setSyncWays(await syncWaysInfo()); return; }
      if (!isDirty && !localUnpushed) {
        // Nothing here to send: only sync when the web moved on.
        let webTs = 0;
        try {
          const { data } = await supabase.from("projects").select("updated_at").eq("id", webProjectId).maybeSingle();
          webTs = data?.updated_at ? new Date(data.updated_at as string).getTime() : 0;
        } catch { /* ignore */ }
        const localTs = syncMeta.lastSyncedAt ? new Date(syncMeta.lastSyncedAt).getTime() : 0;
        if (webTs && webTs <= localTs + 1000) {
          setWebHasNewer(false);
          showSyncToast({ tone: "ok", title: t("sp.upToDate") });
          return;
        }
      }
      choice = "merge";
    }

    await withSyncBusy(async () => {
      try {
        if (choice === "merge") {
          const conflicts = await syncMergeWithWeb(webProjectId, accountId);
          logActivity({ source: "web", key: "act.merged" });
          if (conflicts.length) logActivity({ source: "web", key: "act.keptTwice", n: conflicts.length });
          reportMerge(conflicts, "web");
        } else if (choice === "push") {
          if (dirtyRef.current) await saveProjectToSupabase();
          // Keep the web copy we're about to replace (project data only; small download).
          const current = await webPlatform.loadProject(accountId, webProjectId).catch(() => null);
          if (current) await writeVaultBackup(normalizeLoadedProject(current.project, { keepAssetPaths: true }), "web-before-push");
          const res = await syncPushToWeb(webProjectId, accountId, { force: true });
          await stampSynced(webProjectId, accountId, res.project, undefined, res.assetPaths, res.updatedAt, res.webProject);
          void syncPublishedWikiSnapshot(res.webProject);
          logActivity({ source: "you", key: "act.replacedWeb" });
          showSyncToast({ tone: "ok", title: t("syncdlg.pushed") });
        } else {
          const { project: pulled, webProject } = await syncPullFromWeb(webProjectId, accountId);
          await stampSynced(webProjectId, accountId, pulled, undefined, webAssetPathsFor(pulled, accountId), null, webProject);
          logActivity({ source: "web", key: "act.replacedLocal" });
          showSyncToast({ tone: "ok", title: t("syncdlg.pulled") });
        }
      } catch (e: any) {
        const msg = e?.message === WEB_CONFLICT ? t("syncdlg.webConflict") : e?.message ?? t("syncdlg.failed");
        if (e?.message === WEB_CONFLICT) setWebHasNewer(true);
        showSyncToast({ tone: "warn", title: t("syncdlg.failed"), body: msg === t("syncdlg.failed") ? undefined : msg });
      }
    });
  };

  // Link an existing local-only project to a NEW web project (first-time sync). From a
  // menu this just opens the sync panel, which explains it and has the Turn on button;
  // the panel's button, the wiki and relinking call it with skipConfirm.
  const syncExistingToWeb = async (opts?: { skipConfirm?: boolean; quiet?: boolean }): Promise<boolean> => {
    setFileMenuOpen(false);
    if (!opts?.skipConfirm) { setSyncPanelOpen(true); return false; }
    if (!requireSyncPro()) return false;
    const uid = syncSession!.user.id;
    return withSyncBusy(async () => {
      try {
        if (dirtyRef.current) await saveProjectToSupabase();
        const live = projectRef.current ?? project;
        if (!live) throw new Error(t("alert.noProject"));
        // Create the web row first to get its id, then push assets + data.
        const created = await webPlatform.createProject(uid, structuredClone(live) as Project);
        const clone = structuredClone(live) as Project;
        clone.id = created.project.id ?? clone.id;
        clone.desktopSync = desktopSyncStamp(getVaultPath());
        const { uploads, allWebPaths } = rekeyForWeb(clone, uid);
        for (const u of uploads) {
          const data = await platform.readAssetBytes(u.oldPath).catch(() => null);
          if (!data) continue;
          const file = new File([data as unknown as BlobPart], u.name, { type: u.mime });
          await webPlatform.uploadAsset(file, u.newPath);
        }
        await webPlatform.saveProject(created.rowId, clone);
        await stampSynced(created.rowId, uid, live, undefined, allWebPaths, null, clone);
        logActivity({ source: "you", key: "act.linked" });
        if (!opts?.quiet) showSyncToast({ tone: "ok", title: t("syncdlg.nowSynced"), body: t("sp.nowSyncedBody") });
        return true;
      } catch (e: any) {
        showSyncToast({ tone: "warn", title: t("syncdlg.syncProjectFailed"), body: e?.message });
        return false;
      }
    });
  };

  // ── Auto-sync on save (desktop, Pro) ────────────────────────────────────────
  // Snapshot the values runAutoSync needs so the debounced callback reads them fresh.
  const autoSyncStateRef = useRef<{
    enabled: boolean;
    meta: typeof syncMeta;
    pro: boolean;
    webNewer: boolean;
    offline: boolean;
    accountId: string;
  }>({ enabled: false, meta: null, pro: false, webNewer: false, offline: false, accountId: "" });
  useEffect(() => {
    autoSyncStateRef.current = {
      enabled: autoSyncOnSave,
      meta: syncMeta,
      pro: syncIsPro,
      webNewer: webHasNewer,
      offline: isOffline,
      accountId: syncSession?.user.id ?? "",
    };
  });

  const runAutoSync = async () => {
    const s = autoSyncStateRef.current;
    if (!isDesktop || !s.enabled || !s.pro || !s.meta || s.offline) return;
    if (s.meta.accountId !== s.accountId) return; // signed into a different account
    if (viewOnlyRef.current) return; // read-only here: the other copy edits
    if (s.webNewer) { void doAutoPull(); return; } // web is ahead: pull or merge instead of pushing
    const live = projectRef.current;
    if (!live) return;
    const unpushed = !!s.meta.syncedHash && hashString(syncContentString(live)) !== s.meta.syncedHash;
    if (!unpushed) return;
    if (savingRef.current || autoSyncingRef.current) {
      scheduleAutoSync(); // a save/sync is in flight; try again shortly
      return;
    }
    autoSyncingRef.current = true;
    try {
      await withSyncBusy(async () => {
        const res = await syncPushToWeb(s.meta!.webProjectId, s.meta!.accountId, { incremental: true });
        await stampSynced(s.meta!.webProjectId, s.meta!.accountId, res.project, undefined, res.assetPaths, res.updatedAt, res.webProject);
        void syncPublishedWikiSnapshot(res.webProject);
        logActivity({ source: "you", key: "act.pushed" });
      });
      openHereRef.current?.notifySaved();
    } catch (e: any) {
      // WEB_CONFLICT: the web changed since our baseline — leave it for the user to
      // resolve (the chip already flips to "newer on web" / "both changed"). Any other
      // failure is silent and retried after the next save.
      if (e?.message !== WEB_CONFLICT) checkWebNewer();
    } finally {
      autoSyncingRef.current = false;
    }
  };

  const scheduleAutoSync = () => {
    if (!autoSyncStateRef.current.enabled) return;
    if (autoSyncTimerRef.current != null) window.clearTimeout(autoSyncTimerRef.current);
    autoSyncTimerRef.current = window.setTimeout(() => {
      autoSyncTimerRef.current = null;
      void runAutoSync();
    }, AUTO_SYNC_DELAY_MS);
  };

  // Web copy is newer. Nothing local to lose → pull it down. Local changes too → merge
  // item by item (backed up first; anything edited on both sides is kept twice), but
  // only when there's a recorded baseline. Without one (older links) a merge can't tell
  // edits from deletions, so that case waits for "Sync now".
  // `force` (open in two places): pull even with auto-sync off, and while read-only,
  // replace anything stray typed here instead of merging it.
  const doAutoPull = async (opts?: { force?: boolean }) => {
    const s = autoSyncStateRef.current;
    const force = !!opts?.force;
    if (!isDesktop || (!s.enabled && !force) || !s.pro || !s.meta || s.offline) return;
    if (s.meta.accountId !== s.accountId) return;
    // Mid-edit/save: the post-save auto-sync calls back in here once things settle.
    if ((dirtyRef.current && !viewOnlyRef.current) || savingRef.current || autoSyncingRef.current) return;
    const { webProjectId, accountId } = s.meta;
    const unpushed = !viewOnlyRef.current && hasUnsyncedLocal(projectRef.current, s.meta);
    if (unpushed && !(await getVaultSyncBase())) return; // "Both changed" → Sync now
    autoSyncingRef.current = true;
    try {
      await withSyncBusy(async () => {
        if (unpushed) {
          const conflicts = await syncMergeWithWeb(webProjectId, accountId);
          logActivity({ source: "web", key: "act.merged" });
          if (conflicts.length) {
            logActivity({ source: "web", key: "act.keptTwice", n: conflicts.length });
            reportMerge(conflicts, "web");
          }
        } else {
          const { project: pulled, webProject } = await syncPullFromWeb(webProjectId, accountId);
          await stampSynced(webProjectId, accountId, pulled, undefined, webAssetPathsFor(pulled, accountId), null, webProject);
          logActivity({ source: "web", key: "act.pulled" });
        }
      });
    } catch {
      // Silent: the chip keeps showing the state; the next save/focus/Sync now retries.
      checkWebNewer();
    } finally {
      autoSyncingRef.current = false;
    }
  };

  useEffect(() => {
    if (webHasNewer) void doAutoPull();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [webHasNewer]);

  // Reconnecting: re-check the web (may auto-pull) and flush any unpushed local edits.
  useEffect(() => {
    const onOnline = () => { checkWebNewer(); scheduleAutoSync(); };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkWebNewer]);

  // Desktop: switch to another local project (recent vault), guarding unsaved work.
  const switchToVault = async (path: string) => {
    setProjectSwitcherOpen(false);
    if (path === projectRowId) return;
    if (isDirty && !(await saveBeforeLeaving())) return;
    setLoadingInit(true);
    try {
      const ok = await openRecentVault(path);
      if (!ok) {
        setVaultStatus((s) => ({ ...s, [path]: false }));
        appModal.alert(t("launcher.missingProject"), { title: t("alert.openProject") });
        return;
      }
      await loadOrCreateProject(userId ?? "local");
      setRecentVaults(getRecentVaults());
    } catch (e: any) {
      appModal.alert(e?.message ?? t("alert.openProjectFailed"), { title: t("alert.openProject") });
    } finally {
      setLoadingInit(false);
    }
  };

  // Load sync badges for recent vaults when the desktop switcher opens.
  const refreshVaultSyncStatus = async () => {
    const recents = getRecentVaults();
    const metas = await Promise.all(
      recents.map(async (v) => [v.path, await getVaultSyncMeta(v.path)] as const)
    );
    const status: Record<string, boolean> = {};
    const linked = new Set<string>();
    for (const [path, meta] of metas) {
      status[path] = !!meta;
      if (meta?.webProjectId) linked.add(meta.webProjectId);
    }
    setVaultSyncStatus(status);
    setLinkedWebIds(linked);
    // Refresh the web-account project list so the switcher can offer them too.
    if (syncSession) {
      webPlatform.listProjects(syncSession.user.id).then(setLauncherWebProjects).catch(() => {});
    } else {
      setLauncherWebProjects([]);
    }
  };

  // When the launcher is open, load recent vaults and verify each still exists.
  useEffect(() => {
    if (!needsVaultPicker || !isDesktop) return;
    const recents = getRecentVaults();
    setRecentVaults(recents);
    setVaultStatus({});
    let cancelled = false;
    (async () => {
      const entries = await Promise.all(
        recents.map(async (v) => [v.path, await vaultExists(v.path)] as const)
      );
      if (!cancelled) setVaultStatus(Object.fromEntries(entries));
    })();
    return () => { cancelled = true; };
  }, [needsVaultPicker]);

  // Launcher: load each recent project's sync link (for labels + dedupe) and,
  // when signed in, the account's web projects (to surface web-only ones).
  useEffect(() => {
    if (!needsVaultPicker || !isDesktop) return;
    let cancelled = false;
    (async () => {
      const recents = getRecentVaults();
      const metas = await Promise.all(recents.map(async (v) => [v.path, await getVaultSyncMeta(v.path)] as const));
      if (cancelled) return;
      const status: Record<string, boolean> = {};
      const linked = new Set<string>();
      for (const [path, meta] of metas) {
        status[path] = !!meta;
        if (meta?.webProjectId) linked.add(meta.webProjectId);
      }
      setVaultSyncStatus(status);
      setLinkedWebIds(linked);
    })();
    if (syncSession) {
      webPlatform.listProjects(syncSession.user.id).then((ps) => { if (!cancelled) setLauncherWebProjects(ps); }).catch(() => {});
    } else {
      setLauncherWebProjects([]);
    }
    return () => { cancelled = true; };
  }, [needsVaultPicker, syncSession]);

  // Open a vault (recent path, or null = pick a folder) then load its project.
  // With { create: true }, picking a folder creates a fresh vault subfolder
  // inside it instead of adopting the picked folder as the vault root.
  // The launcher stays up until the project is loaded, then the window changes over once.
  const openVaultAndLoad = async (path: string | null, opts?: { create?: boolean }) => {
    setVaultPickerBusy(true);
    setOpeningVault(path);
    setInitError(null);
    try {
      let resolved: string | null = null;
      if (path) {
        const ok = await openRecentVault(path);
        if (!ok) {
          setVaultStatus((s) => ({ ...s, [path]: false }));
          return;
        }
        resolved = path;
      } else {
        resolved = opts?.create ? await createVaultFolder() : await pickVaultFolder();
        if (!resolved) return;
        if (opts?.create) justCreatedVaultRef.current = true;
      }
      setLoadingInit(true);
      const opened = await loadOrCreateProject(userId ?? "local");
      if (opened) setNeedsVaultPicker(false);
    } catch (e: any) {
      if (e?.message === NOT_A_VAULT_ERROR) {
        // Stay on the launcher and explain instead of bailing to an error screen.
        appModal.alert(
          t("alert.notAProjectBody"),
          { title: t("dlg.notAProject") }
        );
        return;
      }
      // The launcher is still up and shows the error above the project list.
      setInitError(e?.message ?? t("alert.openProjectFailed"));
    } finally {
      setOpeningVault(null);
      setVaultPickerBusy(false);
      setLoadingInit(false);
    }
  };

  const handleRemoveRecent = (path: string) => {
    removeRecentVault(path);
    setRecentVaults(getRecentVaults());
  };

  // Create a brand-new vault: pick a parent folder and make a dedicated vault
  // subfolder inside it, then load it.
  const pickAndSwitchVault = async () => {
    setFileMenuOpen(false);
    if (isDirty) {
      const ok = await appModal.confirm({
        title: t("dlg.unsavedChanges"),
        message: t("dlg.unsavedCreateMsg"),
        confirmText: t("dlg.saveCreate"),
        cancelText: t("dlg.createWithoutSaving"),
      });
      if (ok && !(await saveBeforeLeaving())) return;
    }
    setVaultPickerBusy(true);
    try {
      const chosen = await createVaultFolder();
      if (!chosen) return;
      justCreatedVaultRef.current = true;
      setLoadingInit(true);
      await loadOrCreateProject(userId ?? "local");
      setRecentVaults(getRecentVaults());
    } catch (e: any) {
      appModal.alert(e?.message ?? t("alert.loadProjectFailed"), { title: t("alert.projectError") });
    } finally {
      setVaultPickerBusy(false);
      setLoadingInit(false);
    }
  };

  // Move the current vault folder to a new location on disk. The project stays
  // open; only the on-disk path (and projectRowId, which IS that path on desktop)
  // changes, mirroring the rename flow in commitProjectName.
  const moveVaultFolderHandler = async () => {
    setFileMenuOpen(false);
    if (isDirty) {
      const ok = await appModal.confirm({
        title: t("dlg.unsavedChanges"),
        message: t("dlg.unsavedSwitchMsg"),
        confirmText: t("dlg.saveContinue"),
        cancelText: t("dlg.continueWithoutSaving"),
      });
      if (ok && !(await saveBeforeLeaving())) return;
    }
    setVaultPickerBusy(true);
    try {
      const newPath = await moveVaultFolder();
      if (!newPath) return;
      setProjectRowId(newPath);
      setRecentVaults(getRecentVaults());
      // sync.json travels with the folder, but the cached sync badges are keyed
      // by the old path — re-derive them under the new path so the launcher/
      // switcher don't show a stale "Local" badge before their own next refresh.
      await refreshVaultSyncStatus();
    } catch (e: any) {
      const msg =
        e?.message === "ALREADY_HERE" ? t("file.moveAlreadyHere") :
        e?.message === "MOVE_INTO_SELF" ? t("file.moveIntoSelf") :
        (e?.message ?? t("alert.moveFailed"));
      appModal.alert(msg, { title: t("alert.moveProject") });
    } finally {
      setVaultPickerBusy(false);
    }
  };

  // Return to the launcher (recent vaults + open/create) from within the app.
  const returnToLauncher = async () => {
    setFileMenuOpen(false);
    if (isDirty) {
      const ok = await appModal.confirm({
        title: t("dlg.unsavedChanges"),
        message: t("dlg.unsavedSwitchMsg"),
        confirmText: t("dlg.saveContinue"),
        cancelText: t("dlg.continueWithoutSaving"),
      });
      if (ok && !(await saveBeforeLeaving())) return;
    }
    setNeedsVaultPicker(true);
  };

  /** =========================
   *  Portable project export / import (.rpgproject)
   *  ========================= */
  const importFileInputRef = useRef<HTMLInputElement | null>(null);
  const [transferBusy, setTransferBusy] = useState(false);

  // Bundle the whole project (+ its assets) into a single portable file that can
  // be imported on the other platform.
  // ── Engine files (File → Engine files…) ──
  const openEngineFiles = () => {
    markFirstStep("files");
    setEngineDetected(null);
    setEngineFilesOpen(true);
    if (isDesktop) void detectVaultEngine().then((d) => setEngineDetected(d)).catch(() => {});
    if (isDesktop) void getRpgMakerProject().then(setRmProject).catch(() => setRmProject(null));
  };
  // RPG Maker project kept somewhere else than around this folder (Engine files dialog).
  const pickRmProject = async () => {
    try {
      const dir = await pickRpgMakerProject();
      if (dir) setRmProject(await getRpgMakerProject());
    } catch {
      await appModal.alert(t("rm.notRm"), { title: t("rm.dbTitle") });
    }
  };
  const unlinkRmProject = async () => {
    await unlinkRpgMakerProject().catch(() => {});
    setRmProject(await getRpgMakerProject().catch(() => null));
  };
  // Bring the entries the game already has into the mapped tables (saves the formats first).
  const importRmEntries = async (f: EngineFormats) => {
    const p = projectRef.current;
    if (!p || !f.rmDatabase) return;
    saveEngineFormats(f);
    let res: Awaited<ReturnType<typeof importFromRpgMaker>> = [];
    try { res = await importFromRpgMaker(p, f.rmDatabase); } catch (e) { console.warn("rpg maker import:", e); }
    if (!res.length) return;
    setProject((prev) => prev && {
      ...prev,
      collections: prev.collections.map((c) => {
        const add = res.find((r) => r.collectionId === c.id);
        return add ? { ...c, rows: [...c.rows, ...add.rows] } : c;
      }),
    });
    setIsDirty(true);
    setRmReport({
      changes: res.map((r) => ({
        source: "rpgmaker" as const, kind: "imported" as const, collectionId: r.collectionId, rowId: "",
        item: `${f.rmDatabase![r.collectionId]}.json → ${p.collections.find((c) => c.id === r.collectionId)?.name ?? ""}`,
        fields: [String(r.rows.length)], summary: `Brought in ${r.rows.length} entries`,
      })),
      conflicts: [],
    });
  };
  const saveEngineFormats = (f: EngineFormats) => {
    setProject((prev) => (prev ? { ...prev, engineFormats: f } : prev));
    setIsDirty(true);
    setEngineFilesOpen(false);
    trackFeature("engine_formats", { formats: [...(f.data ?? []), ...(f.dialogue ?? []), ...(f.documents ?? [])].join(","), engine: f.engine ?? "" });
  };
  // Web: the same files the desktop app writes into a vault, as a ZIP (built by the shared
  // writeGameFiles over an in-memory folder, so the layout is identical).
  const downloadEngineZip = async (f: EngineFormats) => {
    const p = projectRef.current;
    if (!p) return;
    const files = new Map<string, string>();
    const root = "zip";
    const rel = (path: string) => path.slice(root.length + 1);
    const memFs: VaultFs = {
      exists: async (path) => files.has(rel(path)),
      read: async (path) => { const v = files.get(rel(path)); if (v === undefined) throw new Error("missing"); return v; },
      write: async (path, content) => { files.set(rel(path), content); },
      mkdir: async () => {},
      rename: async () => {},
      listDir: async () => [],
      deleteFile: async (path) => { files.delete(rel(path)); },
      trash: async () => {},
      pruneEmptyDirs: async () => {},
    };
    await writeGameFiles(memFs, root, { ...p, engineFormats: f });
    const { default: JSZip } = await import("jszip");
    const zip = new JSZip();
    for (const [path, content] of files) if (!path.startsWith(".evenstory/")) zip.file(path, content);
    const blob = await zip.generateAsync({ type: "blob" });
    downloadBlob(`${toSlug(p.name)}-engine-files.zip`, blob);
    trackFeature("export", { what: "engine_files", format: [...(f.data ?? []), ...(f.dialogue ?? [])].join(",") });
  };

  const exportProjectArchive = async () => {
    setFileMenuOpen(false);
    if (!requireAccount("export projects")) return;
    trackFeature("export", { format: "rpgproject" });
    if (!project || !projectRowId) {
      appModal.alert(t("alert.noProject"), { title: t("alert.exportFailed") });
      return;
    }
    setTransferBusy(true);
    try {
      // Flush pending edits so the archive matches what's stored.
      if (isDirty) await saveProjectToSupabase();
      const src = projectRef.current ?? project;
      const { blob, missing } = await buildProjectArchive(
        src,
        isDesktop ? "desktop" : "web",
        (p) => platform.readAssetBytes(p)
      );
      const filename = `${sanitizeSegment(src.name) || "project"}.${PROJECT_FILE_EXT}`;

      if (isDesktop) {
        const { save } = await import("@tauri-apps/plugin-dialog");
        const dest = await save({
          defaultPath: filename,
          filters: [{ name: "RPG Story Project", extensions: [PROJECT_FILE_EXT] }],
        });
        if (!dest) return;
        const { invoke } = await import("@tauri-apps/api/core");
        await invoke("write_file_base64", { path: dest, data: await blobToBase64(blob) });
      } else {
        downloadBlob(filename, blob);
      }

      if (missing.length) {
        await appModal.alert(
          t("alert.exportedMissing").replace("{n}", String(missing.length)),
          { title: t("dlg.exportComplete") }
        );
      }
    } catch (e: any) {
      appModal.alert(e?.message ?? t("alert.exportFailed"), { title: t("alert.exportFailed") });
    } finally {
      setTransferBusy(false);
    }
  };

  // Re-key every asset in an imported project into the current platform's storage
  // scheme, then upload the bytes. Mutates `proj` in place.
  // Runs `fn` over `items`, at most `limit` at a time.
  const runPool = async <T,>(items: T[], limit: number, fn: (item: T) => Promise<void>) => {
    let next = 0;
    await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) await fn(items[next++]);
    }));
  };

  const rekeyAndUploadAssets = async (proj: Project, bytes: Map<string, Uint8Array>, onProgress?: (done: number, total: number) => void) => {
    const pathMap = new Map<string, string>();
    const uploads: { oldPath: string; newPath: string; name: string; mime: string }[] = [];

    const rekey = (oldPath: string, newPath: string, name: string, mime: string): string => {
      if (!oldPath) return oldPath;
      const existing = pathMap.get(oldPath);
      if (existing) return existing;
      pathMap.set(oldPath, newPath);
      uploads.push({ oldPath, newPath, name, mime });
      return newPath;
    };

    // Row assets (world-map images are row assets, so they're covered here too).
    for (const col of proj.collections ?? []) {
      const firstField = col.schema?.[0];
      for (const row of col.rows ?? []) {
        const entityKey = firstField
          ? String(row.values?.[firstField.id] ?? "") || row.id
          : row.id;
        for (const a of row.assets ?? []) {
          if (!a?.path) continue;
          const safeName = sanitizeSegment(a.name) || "file";
          const newPath = isDesktop
            ? `${colVaultSegments(col.folderPath, col.name).join("/")}/${entityKey}/${safeName}`
            : `${userId}/${proj.id}/${col.id}/${row.id}/${a.id}_${safeName}`;
          a.path = rekey(a.path, newPath, a.name, a.mime || "application/octet-stream");
        }
      }
    }

    // Timeline covers (their own path scheme).
    const covers = proj.view?.timelineCovers;
    if (covers) {
      for (const k of Object.keys(covers)) {
        const beat = Number(k);
        const oldPath = covers[beat];
        if (!oldPath) continue;
        const base = sanitizeSegment(oldPath.split("/").pop() || `cover_${beat}`) || `cover_${beat}`;
        const newPath = isDesktop
          ? `timeline/${beat}/${base}`
          : `${userId}/${proj.id}/timeline/${beat}_${base}`;
        covers[beat] = rekey(oldPath, newPath, base, guessImageMime(base));
      }
    }

    // World-map image references: usually already re-keyed as row assets; bring
    // anything else over generically.
    const remap = (oldPath?: string): string | undefined => {
      if (!oldPath) return oldPath;
      const known = pathMap.get(oldPath);
      if (known) return known;
      const base = sanitizeSegment(oldPath.split("/").pop() || "map") || "map";
      const newPath = isDesktop
        ? `worldmaps/${base}`
        : `${userId}/${proj.id}/worldmaps/${Date.now()}_${base}`;
      return rekey(oldPath, newPath, base, guessImageMime(base));
    };
    for (const m of proj.worldMaps ?? []) m.imagePath = remap(m.imagePath);
    if (proj.view) proj.view.worldMapImagePath = remap(proj.view.worldMapImagePath);

    // Upload the bytes for each unique asset.
    let written = 0;
    onProgress?.(0, uploads.length);
    await runPool(uploads, 8, async (u) => {
      const data = bytes.get(u.oldPath);
      if (data) { // missing in archive — skip rather than fail the import
        const file = new File([data as unknown as BlobPart], u.name, { type: u.mime });
        await platform.uploadAsset(file, u.newPath);
      }
      onProgress?.(++written, uploads.length);
    });
  };

  const triggerImportProject = async () => {
    setFileMenuOpen(false);
    if (!requireAccount("import projects")) return;
    importFileInputRef.current?.click();
  };

  const importProjectArchive = async (file: File) => {
    trackFeature("import");
    setTransferBusy(true);
    try {
      const archive = await readProjectArchive(file);
      const imported = normalizeLoadedProject(archive.project);
      imported.name = archive.project.name ?? imported.name;
      imported.id = crypto.randomUUID(); // fresh id to avoid clashing with the current project

      if (isDesktop) {
        // Desktop: import lands in a brand-new vault the user chooses.
        if (isDirty) {
          const ok = await appModal.confirm({
            title: t("dlg.unsavedChanges"),
            message: t("dlg.unsavedImportMsg"),
            confirmText: t("dlg.saveFirst"),
            cancelText: t("dlg.discard"),
          });
          if (ok && !(await saveBeforeLeaving())) return;
        }
        const picked = await createVaultFolder();
        if (!picked) return; // cancelled folder pick
        setLoadingInit(true);
        // Name the vault folder after the imported project, not the default "My Game".
        const vault = (await renameVaultFolder(imported.name)) ?? picked;
        await rekeyAndUploadAssets(imported, archive.assetBytes);
        await platform.saveProject(vault, imported);
        setProjectRowId(vault);
        updateRecentVaultName(vault, imported.name); // createVaultFolder already added the entry
        setRecentVaults(getRecentVaults());
        setNeedsVaultPicker(false);
      } else {
        // Web is single-project: importing replaces the current project.
        const ok = await appModal.confirm({
          title: t("dlg.replaceProject"),
          message:
            t("alert.importReplaceMsg"),
          confirmText: t("replace.replace"),
          cancelText: t("common.cancel"),
        });
        if (!ok) return;
        setLoadingInit(true);
        await rekeyAndUploadAssets(imported, archive.assetBytes);
        if (!projectRowId) throw new Error(t("alert.noProjectToReplace"));
        await platform.saveProject(projectRowId, imported);
      }

      // Swap the in-memory state over to the imported project.
      setProject(imported);
      setActiveDocId(imported.documents[0]?.id ?? "");
      setActiveCollectionId(imported.collections[0]?.id ?? "");
      lastSavedJsonRef.current = JSON.stringify(imported);
      setIsDirty(false);
      setLoadingInit(false);
      await appModal.alert(t("alert.projectImported"), { title: t("alert.importComplete") });
    } catch (e: any) {
      appModal.alert(e?.message ?? t("alert.importFailedBody"), { title: t("alert.importFailed") });
    } finally {
      setTransferBusy(false);
      setLoadingInit(false);
    }
  };

  // Desktop: the launcher and an open project use different window sizes. The old screen
  // stays up until the new one is ready; then the window is hidden, resized, drawn and shown.
  const wantedWindow = isDesktop
    ? wantedMainWindow({ picking: needsVaultPicker, loading: loadingInit, hasProject: !!project, failed: !!initError })
    : null;
  const requestedWindowRef = useRef<MainWindowKind | null>(null);
  useEffect(() => {
    if (!wantedWindow || wantedWindow === requestedWindowRef.current) return;
    requestedWindowRef.current = wantedWindow;
    void switchMainWindow(wantedWindow, () => flushSync(() => {
      setWindowKind(wantedWindow);
      if (wantedWindow === "project") setRecentVaults(getRecentVaults());
    }));
  }, [wantedWindow]);

  useEffect(() => {
    let cancelled = false;

    const init = async () => {
      try {
        setLoadingInit(true);
        setInitError(null);

        const user = await platform.getUser();
        if (cancelled) return;

        if (!user) {
          setInitError(t("alert.notAuthenticated"));
          setLoadingInit(false);
          return;
        }

        const uid = user.id;
        const email = user.email ?? null;
        setUserId(uid);
        setUserEmail(email);

        if (!isDesktop) {
          await loadOrCreateProfile(uid, email);
        } else {
          setProfile({
            id: uid,
            username: 'Local',
            avatar_path: null,
            is_pro: true,
            stripe_subscription_id: null,
            subscription_status: null,
            subscription_current_period_end: null,
            subscription_cancel_at_period_end: false,
            subscription_cancel_at: null,
          });
        }

        // On desktop, always open the launcher so the user can choose which vault to work on.
        if (isDesktop) {
          setNeedsVaultPicker(true);
          setLoadingInit(false);
          return;
        }

        await loadOrCreateProject(uid);
      } catch (e: any) {
        const msg = typeof e === "string" ? e : (e?.message ?? JSON.stringify(e) ?? t("alert.initFailed"));
        setInitError(msg);
      } finally {
        if (!cancelled) setLoadingInit(false);
      }
    };

    init();
    return () => {
      cancelled = true;
    };
  }, []);

  // Persist last-viewed doc + collection so they survive reloads
  useEffect(() => {
    if (!project?.id || !activeDocId) return;
    localStorage.setItem(`lastDocId:${project.id}`, activeDocId);
  }, [project?.id, activeDocId]);

  useEffect(() => {
    if (!project?.id || !activeCollectionId) return;
    localStorage.setItem(`lastCollectionId:${project.id}`, activeCollectionId);
  }, [project?.id, activeCollectionId]);

  /** =========================
   *  Wiki status (public publishing)
   *  ========================= */
  // Desktop: the wiki belongs to the linked web copy, so look it up by the web
  // project id with the sync account (needs a connection; offline keeps what the
  // project already knows).
  const wikiOwnerId = isDesktop ? (syncMeta && syncSession?.user.id === syncMeta.accountId ? syncMeta.accountId : null) : userId;
  const wikiProjectRowId = isDesktop ? syncMeta?.webProjectId ?? null : projectRowId;
  useEffect(() => {
    if (!wikiOwnerId || !wikiProjectRowId) {
      if (isDesktop) setWikiRowId(null);
      return;
    }
    if (isDesktop && isOffline) return;
    let cancelled = false;

    const load = async () => {
      try {
        const { data, error } = await supabase
          .from("public_wikis")
          .select("id, slug, published, settings, updated_at")
          .eq("owner_id", wikiOwnerId)
          .eq("project_row_id", wikiProjectRowId)
          .limit(1)
          .maybeSingle();

        if (cancelled) return;
        if (error) throw error;

        if (!data) {
          setWikiRowId(null);
          setWikiUpdatedAt(null);
          return;
        }

        setWikiRowId((data as any).id);
        setWikiUpdatedAt(typeof (data as any).updated_at === "string" ? (data as any).updated_at : null);

        if (isDesktop) {
          // The rest of the wiki settings travel with the project itself (sync), in
          // this device's file paths; only take the live state from the server.
          const published = !!(data as any).published;
          const slug = String((data as any).slug ?? "");
          setProject((prev) => {
            const w = prev?.view?.wiki;
            if (!prev || (!!w?.published === published && (w?.slug ?? "") === slug)) return prev;
            return { ...prev, view: { ...(prev.view ?? {}), wiki: { ...(w ?? {}), published, slug } } };
          });
          return;
        }

        setProject((prev) => {
          if (!prev) return prev;
          const next: Project = structuredClone(prev);
          next.view = next.view ?? {};
          const s = ((data as any).settings ?? {}) as any;

          next.view.wiki = {
            published: !!(data as any).published,
            slug: String((data as any).slug ?? ""),
            slugOverride: !!s.slugOverride,
            includedDocumentIds: Array.isArray(s.includedDocumentIds) ? s.includedDocumentIds : undefined,
            includedCollectionIds: Array.isArray(s.includedCollectionIds) ? s.includedCollectionIds : undefined,
            homeDocumentId: typeof s.homeDocumentId === "string" ? s.homeDocumentId : undefined,

            // ✅ SEO / indexing
            seoTitle: typeof s.seoTitle === "string" ? s.seoTitle : undefined,
            seoDescription: typeof s.seoDescription === "string" ? s.seoDescription : undefined,
            seoImageUrl: typeof s.seoImageUrl === "string" ? s.seoImageUrl : undefined,
            allowIndexing: typeof s.allowIndexing === "boolean" ? s.allowIndexing : undefined,
            appearance: cleanAppearance(s.appearance),
          };

          return next;
        });
      } catch {
        // ignore load failures; publishing UI can still be used
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, [wikiOwnerId, wikiProjectRowId, isDesktop && isOffline]); // eslint-disable-line react-hooks/exhaustive-deps

  /** =========================
   *  Save project
   *  ========================= */
  // When the project is published as a wiki, keep the public snapshot updated whenever the user saves.
  // Queued/debounced to avoid writing on every tiny state change.
  const wikiSnapshotSyncTimerRef = useRef<number | null>(null);
  const pendingWikiSnapshotRef = useRef<Project | null>(null);
  // Hash of the last snapshot we wrote, so we can skip redundant DB writes.
  const lastWikiSnapshotHashRef = useRef<string | null>(null);

  const queueWikiSnapshotSync = (p: Project) => {
    const w = p.view?.wiki;
    // Desktop refreshes the public wiki after each push to the web copy instead
    // (the snapshot needs the web file paths, and the files must be uploaded).
    // The ref, not the state: Ctrl+S and autosave can hold an older copy of this function,
    // which after a first publish still saw "no wiki" and left the live wiki out of date.
    if (isDesktop || !wikiRowIdRef.current || !w?.published) return;

    pendingWikiSnapshotRef.current = p;
    if (wikiSnapshotSyncTimerRef.current != null) return;

    wikiSnapshotSyncTimerRef.current = window.setTimeout(async () => {
      wikiSnapshotSyncTimerRef.current = null;
      const latest = pendingWikiSnapshotRef.current;
      pendingWikiSnapshotRef.current = null;
      if (!latest) return;
      await syncPublishedWikiSnapshot(latest);
    }, 750);
  };

  // Returns true when the project was written (or there was nothing to write), false
  // when the save failed. Callers about to replace the open project must stop on false.
  const saveProjectToSupabase = async (projectOverride?: Project, rowIdOverride?: string): Promise<boolean> => {
    const p0 = projectOverride ?? projectRef.current;
    const rowId = rowIdOverride ?? projectRowId;
    if (!p0 || !rowId) return true;

    setSaving(true);
    setSaveMessage(null);

    try {
      let p = p0;
      // Desktop: pick up an MCP edit that landed since the last poll before writing over it.
      if (isDesktop && !projectOverride && rowId === projectRowId) {
        p = (await checkVaultOutsideEdit().catch(() => null)) ?? p;
      }
      try {
        await platform.saveProject(rowId, p);
      } catch (e) {
        // Web: the row changed elsewhere since we loaded it. Merge that in, then save once more.
        if (!(e instanceof WebProjectChangedError) || rowId !== projectRowId) throw e;
        const row = await fetchWebProjectRow(rowId);
        if (!row) throw e;
        setWebRowVersion(rowId, row.updatedAt);
        p = foldInOutsideCopy(row.project, p) ?? p;
        await platform.saveProject(rowId, p);
      }

      // Keep published wiki snapshot in sync with saved changes (entities, collections, pages, etc.)
      queueWikiSnapshotSync(p);

      // Update autosave baseline to exactly what we saved
      const savedJson = JSON.stringify(p);
      lastSavedJsonRef.current = savedJson;

      // If user changed more while save was in-flight, remain dirty
      const current = projectRef.current;
      const stillDirty = !!current && JSON.stringify(current) !== savedJson;
      setIsDirty(stillDirty);

      setSaveMessage(t("status.saved"));
      setLastSavedAt(new Date().toISOString());
      setTimeout(() => setSaveMessage(null), 2000);
      if (!isDesktop && isGuest && Date.now() - appMountedAtRef.current > 60_000) {
        setGuestNudge((g) => (g === "hidden" ? "shown" : g));
      }

      // Desktop Pro: quietly push to the linked web project shortly after saving.
      if (isDesktop) scheduleAutoSync();
      // Web: copies open elsewhere (read-only) pick this save up right away.
      else openHereRef.current?.notifySaved();
      return true;
    } catch (e: any) {
      setSaveMessage(`${t("status.saveFailed")}: ${e?.message ?? t("status.unknownError")}`);
      return false;
    } finally {
      setSaving(false);
    }
  };

  // Save before leaving the open project. If the save fails, tell the user and
  // return false so the caller stays put instead of loading over unsaved work.
  const saveBeforeLeaving = async (): Promise<boolean> => {
    if (await saveProjectToSupabase()) return true;
    await appModal.alert(t("dlg.saveFailedStayMsg"), { title: t("status.saveFailed") });
    return false;
  };

  // Desktop updater (UpdateBanner): save before installing an update and relaunching.
  useEffect(() => {
    if (!isDesktop) return;
    const onFlush = async () => {
      try {
        if (autoSaveTimerRef.current != null) {
          window.clearTimeout(autoSaveTimerRef.current);
          autoSaveTimerRef.current = null;
        }
        pendingAutoSaveRef.current = false;
        await saveProjectToSupabase();
      } catch (err) {
        console.warn("[updater] save before update failed", err);
      } finally {
        window.dispatchEvent(new Event("rpgst:flush-save-done"));
      }
    };
    window.addEventListener("rpgst:flush-save", onFlush);
    return () => window.removeEventListener("rpgst:flush-save", onFlush);
  });

  const scheduleAutoSave = () => {
    if (!projectRowId) return;

    if (autoSaveTimerRef.current != null) {
      window.clearTimeout(autoSaveTimerRef.current);
    }

    autoSaveTimerRef.current = window.setTimeout(async () => {
      autoSaveTimerRef.current = null;

      if (!dirtyRef.current) return;
      // Read-only here: the project is being edited in another place.
      if (viewOnlyRef.current) return;
      // Web offline: a save can't reach the server. Keep the changes here and save on
      // reconnect (see the "online" effect) instead of showing "Save failed" each time.
      if (!isDesktop && typeof navigator !== "undefined" && !navigator.onLine) return;

      // If a save is already happening, defer once.
      if (savingRef.current) {
        pendingAutoSaveRef.current = true;
        return;
      }

      await saveProjectToSupabase(projectRef.current ?? undefined);
    }, AUTO_SAVE_DELAY_MS);
  };

  // Detect changes and autosave after debounce
  useEffect(() => {
    if (!project || !projectRowId) return;

    let json: string;
    try {
      json = JSON.stringify(project);
    } catch {
      return;
    }

    // First time we have a project loaded: treat it as baseline (don’t autosave immediately)
    if (lastSavedJsonRef.current == null) {
      lastSavedJsonRef.current = json;
      setIsDirty(false);
      return;
    }

    const dirty = json !== lastSavedJsonRef.current;
    setIsDirty(dirty);

    if (dirty) scheduleAutoSave();
  }, [project, projectRowId]);

  // If an autosave was requested while saving, run it right after save completes
  useEffect(() => {
    if (saving) return;

    if (pendingAutoSaveRef.current) {
      pendingAutoSaveRef.current = false;
      if (dirtyRef.current) scheduleAutoSave();
    }
  }, [saving]);

  // Web: ask before closing or reloading the tab while there are unsaved changes or a
  // save is still in flight. Desktop is left alone (its window close works as before).
  useEffect(() => {
    if (isDesktop) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!dirtyRef.current && !savingRef.current) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, []);

  // Esc closes the sidebar / table right-click menus (they sit above a click-catcher).
  const anyCtxMenuOpen = !!(treeCtxMenu || assetCtxMenu || rowCtxMenu);
  useEffect(() => {
    if (!anyCtxMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      setTreeCtxMenu(null);
      setAssetCtxMenu(null);
      setRowCtxMenu(null);
    };
    window.addEventListener("keydown", onKey, { capture: true });
    return () => window.removeEventListener("keydown", onKey, { capture: true });
  }, [anyCtxMenuOpen]);

  // Cmd/Ctrl+K: quick open (documents, tables, records, conditions). F1: help center.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F1" && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        track("help_opened", { from: "f1" });
        setHelpCenter((h) => (h ? null : { id: null }));
        return;
      }
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && (e.key || "").toLowerCase() === "k") {
        e.preventDefault();
        setQuickOpen((v) => !v);
      } else if ((e.metaKey || e.ctrlKey) && !e.altKey && (e.key || "").toLowerCase() === "f" && (e.shiftKey || (isDesktop && IS_MAC && e.metaKey))) {
        // Ctrl/⌘+Shift+F: search the whole project for the selected text. In the Mac app plain
        // ⌘F does it too: the window has no find bar of its own.
        e.preventDefault();
        openSearch();
      } else if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key === "\\") {
        // Ctrl/⌘+\: close the pane beside, or pick something to open beside.
        e.preventDefault();
        const s = splitRef.current;
        if (s) closePaneRef.current((1 - s.focus) as 0 | 1);
        else setQuickOpen("beside");
      }
    };
    window.addEventListener("keydown", onKey, { capture: true });
    return () => window.removeEventListener("keydown", onKey, { capture: true });
  }, []);

  // Cmd/Ctrl+S manual save
  useEffect(() => {
    const opts: AddEventListenerOptions = { capture: true };

    const onKeyDown = (e: KeyboardEvent) => {
      const key = (e.key || "").toLowerCase();
      if ((e.metaKey || e.ctrlKey) && key === "s") {
        e.preventDefault();

        // Cancel any pending autosave and save immediately
        if (autoSaveTimerRef.current != null) {
          window.clearTimeout(autoSaveTimerRef.current);
          autoSaveTimerRef.current = null;
        }
        pendingAutoSaveRef.current = false;

        // Commit any in-progress cell edit before saving
        const active = document.activeElement as HTMLElement | null;
        if (active && active.tagName === "INPUT" || active?.tagName === "TEXTAREA") {
          flushSync(() => active.blur());
        }

        void saveProjectToSupabase();
      }
    };

    window.addEventListener("keydown", onKeyDown, opts);
    return () => window.removeEventListener("keydown", onKeyDown, opts);
  }, [projectRowId]);


  /** =========================
   *  Wiki publish helpers
   *  ========================= */

  // Ask IndexNow engines (Bing, Yandex, Naver, Seznam...) to recrawl a public wiki.
  // Always after an explicit publish; after ordinary saves at most every 6 hours.
  const pingWikiIndexNow = (slug: string, force: boolean) => {
    if (!slug) return;
    const k = `rpgst_indexnow_${slug}`;
    try {
      const last = Number(localStorage.getItem(k) || 0);
      if (!force && Date.now() - last < 6 * 3600 * 1000) return;
      localStorage.setItem(k, String(Date.now()));
    } catch { /* storage blocked: still ping */ }
    if (isDesktop) {
      // A plain-text body keeps it a simple request (no CORS preflight); the endpoint
      // reads the JSON regardless, and the response isn't needed.
      fetch("https://app.rpgstorytoolkit.com/api/indexnow", { method: "POST", mode: "no-cors", headers: { "content-type": "text/plain" }, body: JSON.stringify({ slug }) }).catch(() => {});
      return;
    }
    fetch("/api/indexnow", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ slug }) }).catch(() => {});
  };

  const syncPublishedWikiSnapshot = async (p: Project) => {
    const w = p.view?.wiki;
    const wikiRowId = wikiRowIdRef.current;
    if (!wikiRowId || !w?.published) return;

    try {
      const docIds: Id[] =
        Array.isArray(w.includedDocumentIds)
          ? w.includedDocumentIds
          : (p.documents ?? []).map((d) => d.id);

      const colIds: Id[] =
        Array.isArray(w.includedCollectionIds)
          ? w.includedCollectionIds
          : (p.collections ?? []).map((c) => c.id);

      if (docIds.length === 0) return;

      const homeDocId =
        typeof w.homeDocumentId === "string" && docIds.includes(w.homeDocumentId) ? w.homeDocumentId : (docIds[0] ?? "");

      const settings = {
        slugOverride: !!w.slugOverride,
        includedDocumentIds: docIds,
        includedCollectionIds: colIds,
        homeDocumentId: homeDocId,

        seoTitle: (w.seoTitle ?? "").trim(),
        seoDescription: (w.seoDescription ?? "").trim(),
        seoImageUrl: (w.seoImageUrl ?? "").trim(),
        allowIndexing: w.allowIndexing !== false,
        appearance: cleanAppearance(w.appearance),
      };

      const snapshot = buildWikiSnapshot(p, docIds, colIds);

      // Skip the write if nothing in the published snapshot/settings actually changed.
      const hash = hashString(JSON.stringify({ settings, snapshot }));
      if (hash === lastWikiSnapshotHashRef.current) return;

      const { error } = await supabase
        .from("public_wikis")
        .update({ settings, snapshot, updated_at: new Date().toISOString() })
        .eq("id", wikiRowId);

      if (error) throw error;
      lastWikiSnapshotHashRef.current = hash;
      setWikiUpdatedAt(new Date().toISOString());
      if (w.allowIndexing !== false && w.slug) pingWikiIndexNow(w.slug, false);
    } catch {
      // Best-effort: project saving should still succeed even if snapshot sync fails.
    }
  };

  const ensureUniqueWikiSlug = async (desiredRaw: string, selfWikiId?: string | null) => {
    const base = normalizeWikiSlug(desiredRaw || (project?.name ?? "project"));

    for (let i = 0; i < 100; i++) {
      const candidate = i === 0 ? base : `${base}-${i}`;

      const { data, error } = await supabase
        .from("public_wikis")
        .select("id")
        .eq("slug", candidate)
        .limit(1)
        .maybeSingle();

      if (error) throw error;
      if (!data || (selfWikiId && (data as any).id === selfWikiId)) return candidate;
    }

    return `${base}-${Date.now()}`;
  };

  // Desktop: the project as its web copy has it (web file paths), pushing first when
  // this device has changes the web doesn't have yet, so the wiki never points at
  // files that aren't uploaded. Throws WEB_CONFLICT when the web copy is ahead.
  const desktopWebForm = async (local: Project): Promise<{ web: Project; webProjectId: string; accountId: string }> => {
    const meta = await getVaultSyncMeta(getVaultPath() ?? undefined);
    if (!meta) throw new Error(t("wikiDesk.needSync"));
    const { webProjectId, accountId } = meta;
    if (meta.syncedHash && hashString(syncContentString(local)) === meta.syncedHash) {
      const base = await getVaultSyncBase().catch(() => null);
      if (base?.web) return { web: base.web, webProjectId, accountId };
    }
    autoSyncingRef.current = true;
    try {
      const res = await syncPushToWeb(webProjectId, accountId, { incremental: true, project: local });
      await stampSynced(webProjectId, accountId, res.project, undefined, res.assetPaths, res.updatedAt, res.webProject);
      return { web: res.webProject, webProjectId, accountId };
    } finally {
      autoSyncingRef.current = false;
    }
  };

  // The wiki cover is a record image: find the same file (by asset id) in the web copy.
  const webCoverPath = (local: Project, web: Project, path?: string): string | undefined => {
    if (!path) return path;
    for (const c of local.collections) for (const r of c.rows) {
      const a = (r.assets ?? []).find((x) => x.path === path);
      if (!a) continue;
      const wr = web.collections.find((x) => x.id === c.id)?.rows.find((x) => x.id === r.id);
      return wr?.assets?.find((x) => x.id === a.id)?.path ?? path;
    }
    return path;
  };

  // Desktop wiki actions need the web copy: online, signed in with Pro, and linked.
  // Offline, Redact / Spoiler / property visibility still work in the project and
  // reach the wiki with the next sync.
  const desktopWikiReady = async (): Promise<boolean> => {
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      await appModal.alert(t("wikiDesk.offline"), { title: t("sync.offline") });
      return false;
    }
    if (!requireSyncPro()) return false;
    const meta = await getVaultSyncMeta(getVaultPath() ?? undefined);
    if (!meta) {
      const ok = await appModal.confirm({
        title: t("file.publishWiki"),
        message: t("wikiDesk.needSync"),
        confirmText: t("dlg.syncToWeb"),
        cancelText: t("common.cancel"),
      });
      if (!ok) return false;
      return syncExistingToWeb({ skipConfirm: true, quiet: true });
    }
    if (syncSession?.user.id !== meta.accountId) {
      await appModal.alert(t("wikiDesk.otherAccount"), { title: t("file.publishWiki") });
      return false;
    }
    return true;
  };

  const openWikiSite = () => {
    const slug = project?.view?.wiki?.slug;
    if (!slug) return;
    if (isDesktop) { platform.openExternal(`https://app.rpgstorytoolkit.com/${slug}`); return; }
    window.open(`${window.location.origin}/${slug}`, "_blank", "noopener,noreferrer");
  };

  const confirmUnpublishWiki = async () => {
    setFileMenuOpen(false);
    if (isDesktop && typeof navigator !== "undefined" && !navigator.onLine) {
      await appModal.alert(t("wikiDesk.offline"), { title: t("sync.offline") });
      return;
    }
    const ok = await appModal.confirm({
      title: t("wiki.unpublishTitle"),
      message: t("wiki.unpublishMsg"),
      confirmText: t("wiki.unpublish"),
      cancelText: t("common.cancel"),
      danger: true,
    });
    if (!ok) return;
    await unpublishWiki();
  };

  const openWikiModal = async () => {
    setFileMenuOpen(false);
    if (!project) return;
    if (!requireAccount("publish a wiki")) return;
    if (isDesktop && !(await desktopWikiReady())) return;

    setWikiErr(null);
    setWikiInfo(null);

    const w = project.view?.wiki;
    const allDocIds = project.documents.map((d) => d.id);
    const allColIds = project.collections.map((c) => c.id);

    const docIds =
      Array.isArray(w?.includedDocumentIds) ? w!.includedDocumentIds! : allDocIds;

    const colIds =
      Array.isArray(w?.includedCollectionIds) ? w!.includedCollectionIds! : allColIds;

    const home =
      w?.homeDocumentId && docIds.includes(w.homeDocumentId) ? w.homeDocumentId : (docIds[0] ?? allDocIds[0] ?? "");

    const slug = w?.slug && w.slug.trim().length ? w.slug : slugFromProjectName(project.name);

    // Defaults if user hasn’t set SEO yet
    const defaultTitle = project.name || t("wiki.defaultTitle");
    const defaultDescription = t("wiki.defaultDesc");

    setWikiDraftDocIds(docIds);
    setWikiDraftColIds(colIds);
    setWikiDraftHomeDocId(home);
    setWikiDraftSlug(slug);
    setWikiDraftSlugOverride(!!w?.slugOverride);

    // ✅ SEO / indexing drafts
    setWikiDraftSeoTitle((w?.seoTitle ?? "").trim() || defaultTitle);
    setWikiDraftSeoDescription((w?.seoDescription ?? "").trim() || defaultDescription);
    setWikiDraftSeoImageUrl((w?.seoImageUrl ?? "").trim());
    setWikiDraftAllowIndexing(w?.allowIndexing !== false); // default true
    setWikiDraftAppearance(w?.appearance ?? {});

    setWikiModalOpen(true);
  };

  // Closing the publish dialog without publishing keeps the ticked pages and tables,
  // so the wiki controls (Redact, Spoiler, property eyes) show on them before the
  // first publish. A published wiki only changes its lists by publishing.
  const closeWikiModal = () => {
    setWikiModalOpen(false);
    const w = project?.view?.wiki;
    if (!project || w?.published) return;
    const same = (a: Id[] | undefined, b: Id[]) => Array.isArray(a) && a.length === b.length && a.every((x, i) => x === b[i]);
    if (same(w?.includedDocumentIds, wikiDraftDocIds) && same(w?.includedCollectionIds, wikiDraftColIds)) return;
    setProject((prev) => prev ? {
      ...prev,
      view: { ...(prev.view ?? {}), wiki: { ...(prev.view?.wiki ?? {}), includedDocumentIds: [...wikiDraftDocIds], includedCollectionIds: [...wikiDraftColIds] } },
    } : prev);
    setIsDirty(true);
  };

  const publishOrUpdateWiki = async () => {
    if (!project || (!isDesktop && (!projectRowId || !userId))) return;
    trackFeature("wiki_publish", { layout: wikiDraftAppearance.layout ?? "classic", palette: wikiDraftAppearance.palette ?? "default" });

    setWikiBusy(true);
    setWikiErr(null);
    setWikiInfo(null);

    try {
      const docIds = Array.isArray(wikiDraftDocIds) ? wikiDraftDocIds : project.documents.map((d) => d.id);
      const colIds = Array.isArray(wikiDraftColIds) ? wikiDraftColIds : project.collections.map((c) => c.id);

      if (docIds.length === 0) throw new Error(t("wikiPub.selectPage"));

      let homeDocId = wikiDraftHomeDocId;
      if (!homeDocId || !docIds.includes(homeDocId)) homeDocId = docIds[0];

      // Desktop publishes the web copy (pushed first if needed), under the sync account.
      let source: Project = project;
      let ownerId = userId;
      let rowKey = projectRowId;
      if (isDesktop) {
        if (!navigator.onLine) throw new Error(t("wikiDesk.offline"));
        const f = await desktopWebForm(projectRef.current ?? project).catch((e) => {
          throw new Error(e?.message === WEB_CONFLICT ? t("wikiDesk.webNewer") : e?.message ?? t("wikiPub.publishFailed"));
        });
        source = f.web;
        ownerId = f.accountId;
        rowKey = f.webProjectId;
      }

      const desired = normalizeWikiSlug(wikiDraftSlug || slugFromProjectName(project.name));
      const finalSlug = await ensureUniqueWikiSlug(desired, wikiRowId);

      if (finalSlug !== desired) setWikiInfo(t("wikiPub.slugTaken").replace("{slug}", finalSlug));

      const settings = {
        slugOverride: wikiDraftSlugOverride,
        includedDocumentIds: docIds,
        includedCollectionIds: colIds,
        homeDocumentId: homeDocId,

        // ✅ SEO / indexing
        seoTitle: (wikiDraftSeoTitle || "").trim(),
        seoDescription: (wikiDraftSeoDescription || "").trim(),
        seoImageUrl: (wikiDraftSeoImageUrl || "").trim(),
        allowIndexing: !!wikiDraftAllowIndexing,
        appearance: cleanAppearance(isDesktop
          ? { ...wikiDraftAppearance, coverPath: webCoverPath(project, source, wikiDraftAppearance.coverPath) }
          : wikiDraftAppearance),
      };

      const snapshot = buildWikiSnapshot(source, docIds, colIds);

      if (!wikiRowId) {
        const { data, error } = await supabase
          .from("public_wikis")
          .insert({
            owner_id: ownerId,
            project_row_id: rowKey,
            slug: finalSlug,
            published: true,
            settings,
            snapshot,
            updated_at: new Date().toISOString(),
          })
          .select("id")
          .single();

        if (error) throw error;
        setWikiRowId((data as any).id);
      } else {
        const { error } = await supabase
          .from("public_wikis")
          .update({
            slug: finalSlug,
            published: true,
            settings,
            snapshot,
            updated_at: new Date().toISOString(),
          })
          .eq("id", wikiRowId);

        if (error) throw error;
      }
      setWikiUpdatedAt(new Date().toISOString());

      const nextProject: Project = structuredClone(project);
      nextProject.view = nextProject.view ?? {};
      nextProject.view.wiki = {
        published: true,
        slug: finalSlug,
        slugOverride: wikiDraftSlugOverride,
        includedDocumentIds: docIds,
        includedCollectionIds: colIds,
        homeDocumentId: homeDocId,

        // ✅ SEO / indexing
        seoTitle: (wikiDraftSeoTitle || "").trim(),
        seoDescription: (wikiDraftSeoDescription || "").trim(),
        seoImageUrl: (wikiDraftSeoImageUrl || "").trim(),
        allowIndexing: !!wikiDraftAllowIndexing,
        appearance: cleanAppearance(wikiDraftAppearance),
      };

      setProject(nextProject);
      await saveProjectToSupabase(nextProject);
      if (wikiDraftAllowIndexing) pingWikiIndexNow(finalSlug, true);

      setWikiModalOpen(false);
    } catch (e: any) {
      setWikiErr(e?.message ?? t("wikiPub.publishFailed"));
    } finally {
      setWikiBusy(false);
    }
  };

  const unpublishWiki = async () => {
    if (!wikiRowId || !project) return;
    if (isDesktop && !navigator.onLine) {
      await appModal.alert(t("wikiDesk.offline"), { title: t("sync.offline") });
      return;
    }

    setWikiBusy(true);
    setWikiErr(null);
    setWikiInfo(null);

    try {
      const { error } = await supabase
        .from("public_wikis")
        .update({ published: false, updated_at: new Date().toISOString() })
        .eq("id", wikiRowId);

      if (error) throw error;
      setWikiUpdatedAt(new Date().toISOString());

      const nextProject: Project = structuredClone(project);
      nextProject.view = nextProject.view ?? {};
      nextProject.view.wiki = { ...(nextProject.view.wiki ?? {}), published: false };

      setProject(nextProject);
      await saveProjectToSupabase(nextProject);
    } catch (e: any) {
      setWikiErr(e?.message ?? t("wikiPub.unpublishFailed"));
    } finally {
      setWikiBusy(false);
    }
  };

  const syncWikiSlugToProjectNameIfAuto = async (p: Project) => {
    const w = p.view?.wiki;
    if (isDesktop || !wikiRowId || !w?.published) return;
    if (w.slugOverride) return;

    const desired = slugFromProjectName(p.name);
    const current = String(w.slug ?? "");
    if (!desired || desired === current) return;

    try {
      const finalSlug = await ensureUniqueWikiSlug(desired, wikiRowId);
      if (finalSlug === current) return;

      const docIds = Array.isArray(w.includedDocumentIds) ? w.includedDocumentIds : p.documents.map((d) => d.id);
      const colIds = Array.isArray(w.includedCollectionIds) ? w.includedCollectionIds : p.collections.map((c) => c.id);
      const homeDocId = w.homeDocumentId && docIds.includes(w.homeDocumentId) ? w.homeDocumentId : (docIds[0] ?? "");

      const settings = {
        slugOverride: false,
        includedDocumentIds: docIds,
        includedCollectionIds: colIds,
        homeDocumentId: homeDocId,
        // Keep the rest of the settings (this used to drop the SEO fields on a rename).
        seoTitle: (w.seoTitle ?? "").trim(),
        seoDescription: (w.seoDescription ?? "").trim(),
        seoImageUrl: (w.seoImageUrl ?? "").trim(),
        allowIndexing: w.allowIndexing !== false,
        appearance: cleanAppearance(w.appearance),
      };

      const snapshot = buildWikiSnapshot(p, docIds, colIds);

      const { error } = await supabase
        .from("public_wikis")
        .update({ slug: finalSlug, settings, snapshot, updated_at: new Date().toISOString() })
        .eq("id", wikiRowId);

      if (error) throw error;
      setWikiUpdatedAt(new Date().toISOString());

      const nextProject: Project = structuredClone(p);
      nextProject.view = nextProject.view ?? {};
      nextProject.view.wiki = {
        ...(nextProject.view.wiki ?? {}),
        published: true,
        slug: finalSlug,
        slugOverride: false,
        includedDocumentIds: docIds,
        includedCollectionIds: colIds,
        homeDocumentId: homeDocId,
      };

      setProject(nextProject);
      await saveProjectToSupabase(nextProject);
    } catch {
      // ignore; keep prior slug if update fails
    }
  };

  /** =========================
   *  Project name editing (✅ #5)
   *  ========================= */
  const commitProjectName = async (nextNameRaw: string) => {
    if (!project || !projectRowId) return;

    const nextName = nextNameRaw.trim();
    if (!nextName) return;

    const nextProject: Project = { ...project, name: nextName };
    setProject(nextProject);

    // On desktop, rename the vault folder on disk to match the new project name
    // (the vault path is also the save/delete target, so update projectRowId too).
    let rowId = projectRowId ?? undefined;
    if (isDesktop) {
      const newPath = await renameVaultFolder(nextName);
      if (newPath && newPath !== rowId) {
        rowId = newPath;
        setProjectRowId(newPath);
      }
      setRecentVaults(getRecentVaults());
    }

    // Persist immediately (use the new vault path if the folder was renamed)
    await saveProjectToSupabase(nextProject, rowId);

    // If wiki is published and slug is not overridden, keep URL in sync with project name
    await syncWikiSlugToProjectNameIfAuto(nextProject);
  };

  useEffect(() => {
    if (!editingProjectName) return;
    requestAnimationFrame(() => {
      projectNameInputRef.current?.focus();
      projectNameInputRef.current?.select();
    });
  }, [editingProjectName]);

  /** =========================
   *  Profile actions
   *  ========================= */
  const avatarLabel = useMemo(() => {
    const name = (profile?.username ?? userEmail ?? "U").trim();
    return name.length ? name[0].toUpperCase() : "U";
  }, [profile?.username, userEmail]);

  const openProfileModal = () => {
    setProfileErr(null);
    setProfileMsg(null);
    const username = profile?.username ?? emailToDefaultUsername(userEmail);
    const email = userEmail ?? "";
    setEditUsername(username);
    setSavedUsername(username);
    setEditEmail(email);
    setSavedEmail(email);
    setProfileModalOpen(true);
    setProfileMenuOpen(false);
  };

  const updateUsername = async () => {
    if (!userId) return;
    setProfileBusy(true);
    setProfileErr(null);
    setProfileMsg(null);
    try {
      const username = editUsername.trim();
      const { data, error } = await supabase
        .from("profiles")
        .update({ username })
        .eq("id", userId)
        .select("id, username, avatar_path, is_pro, stripe_subscription_id, subscription_status, subscription_current_period_end, subscription_cancel_at_period_end, subscription_cancel_at")
        .single();

      if (error) throw error;
      setProfile(data as ProfileRow);
      setSavedUsername(editUsername.trim());
      setProfileMsg(t("acct.usernameUpdated"));
    } catch (e: any) {
      setProfileErr(e?.message ?? t("acct.usernameFailed"));
    } finally {
      setProfileBusy(false);
    }
  };

  const updateEmail = async () => {
    const next = editEmail.trim();
    if (!next) {
      setProfileErr(t("acct.emailEmpty"));
      return;
    }
    setProfileBusy(true);
    setProfileErr(null);
    setProfileMsg(null);
    try {
      const { data, error } = await supabase.auth.updateUser({ email: next });
      if (error) throw error;
      setProfileMsg(t("acct.emailRequested"));
      setSavedEmail(next);
      setUserEmail(data.user?.email ?? userEmail);
    } catch (e: any) {
      setProfileErr(e?.message ?? t("acct.emailFailed"));
    } finally {
      setProfileBusy(false);
    }
  };


  const sendPasswordResetEmail = async () => {
    setProfileErr(null);
    setProfileMsg(null);

    const email = userEmail ?? editEmail.trim();
    if (!email) {
      setProfileErr(t("acct.noEmail"));
      return;
    }

    setProfileBusy(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: window.location.origin,
      });
      if (error) throw error;
      setProfileMsg(t("acct.resetSent"));
    } catch (e: any) {
      setProfileErr(e?.message ?? t("acct.resetFailed"));
    } finally {
      setProfileBusy(false);
    }
  };

  const uploadAvatar = async (file: File) => {
    if (!userId) return;
    setProfileBusy(true);
    setProfileErr(null);
    setProfileMsg(null);

    try {
      const ext = (file.name.split(".").pop() || "png").toLowerCase();
      const path = `${userId}/avatar.${ext}`;

      const { error: uploadError } = await supabase.storage.from("avatars").upload(path, file, {
        upsert: true,
        contentType: file.type || "image/png",
        cacheControl: "3600",
      });
      if (uploadError) throw uploadError;

      const { data, error } = await supabase
        .from("profiles")
        .update({ avatar_path: path })
        .eq("id", userId)
        .select("id, username, avatar_path, is_pro, stripe_subscription_id, subscription_status, subscription_current_period_end, subscription_cancel_at_period_end, subscription_cancel_at")
        .single();

      if (error) throw error;
      setProfile(data as ProfileRow);
      await refreshAvatarSignedUrl((data as ProfileRow).avatar_path ?? null);
      setProfileMsg(t("acct.avatarUpdated"));
    } catch (e: any) {
      setProfileErr(e?.message ?? t("acct.avatarFailed"));
    } finally {
      setProfileBusy(false);
    }
  };

  const removeAvatar = async () => {
    if (!userId) return;
    setProfileBusy(true);
    setProfileErr(null);
    setProfileMsg(null);

    try {
      const path = profile?.avatar_path ?? null;
      if (path) {
        const { error } = await supabase.storage.from("avatars").remove([path]);
        if (error) console.warn("Avatar remove warning:", error.message);
      }

      const { data, error } = await supabase
        .from("profiles")
        .update({ avatar_path: null })
        .eq("id", userId)
        .select("id, username, avatar_path, is_pro, stripe_subscription_id, subscription_status, subscription_current_period_end, subscription_cancel_at_period_end, subscription_cancel_at")
        .single();

      if (error) throw error;

      setProfile(data as ProfileRow);
      setAvatarUrl(null);
      setProfileMsg(t("acct.avatarRemoved"));
    } catch (e: any) {
      setProfileErr(e?.message ?? t("acct.avatarRemoveFailed"));
    } finally {
      setProfileBusy(false);
    }
  };

  const logout = async () => {
    await platform.signOut();
  };

  // Every upgrade entry point calls goPro(); it opens the plan picker, and the
  // picker's Continue button starts the Stripe checkout for the chosen plan.
  const goPro = () => {
    if (!profile || isUpgrading) return;
    setPickedPlan("yearly");
    setPlanPickerOpen(true);
    track("plan_picker_shown");
    if (!isGuest) {
      fetchReferralStats().then((st) => setInviteDiscount(!!st.invitedBy)).catch(() => {});
    }
  };

  const startCheckout = async (plan: "monthly" | "yearly") => {
    if (!profile || isUpgrading) return;

    setIsUpgrading(true);
    const yearly = plan === "yearly";
    track("begin_checkout", {
      currency: "USD",
      value: yearly ? 50 : 5,
      items: [{ item_id: yearly ? "pro_yearly" : "pro_monthly", item_name: "RPG Story Toolkit Pro" }],
      invite: inviteDiscount && useInvite ? "yes" : "no",
    });
    try {
      const { data, error } = await supabase.functions.invoke("create-checkout", {
        body: { plan, useInvite: inviteDiscount ? useInvite : undefined },
      });
      if (error || !data?.url) throw error ?? new Error(t("acct.noCheckoutUrl"));
      window.location.href = data.url;
    } catch {
      setPlanPickerOpen(false);
      appModal.alert(t("acct.checkoutFailed"), { title: t("acct.upgradeFailed") });
      setIsUpgrading(false);
    }
  };

  const openCancelSubscriptionModal = () => {
    if (!profile?.is_pro) return;
    setProfileErr(null);
    setProfileMsg(null);
    setCancelSubModalOpen(true);
  };

  const cancelSubscriptionConfirmed = async () => {
    if (!profile?.is_pro || isCancelling) return;

    setIsCancelling(true);
    setProfileBusy(true);
    setProfileErr(null);
    setProfileMsg(null);

    try {
      const { data, error } = await supabase.functions.invoke("cancel-subscription");
      if (error) throw error;

      // Update UI immediately (don’t wait for webhook / re-fetch)
      const nextCancelAtIso: string | null =
        data?.subscription_cancel_at ??
        data?.subscription_current_period_end ??
        profile.subscription_cancel_at ??
        profile.subscription_current_period_end ??
        null;

      setCancelScheduledAt(nextCancelAtIso);

      setProfile((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          subscription_status: data?.subscription_status ?? prev.subscription_status,
          subscription_current_period_end:
            data?.subscription_current_period_end ?? prev.subscription_current_period_end,
          subscription_cancel_at_period_end:
            typeof data?.subscription_cancel_at_period_end === "boolean"
              ? data.subscription_cancel_at_period_end
              : true,
          subscription_cancel_at: nextCancelAtIso,
        };
      });

      // Optional: still refresh in background for correctness
      if (userId) {
        await loadOrCreateProfile(userId, userEmail ?? null);
      }

      const endNice = nextCancelAtIso ? new Date(nextCancelAtIso).toLocaleDateString() : null;
      setProfileMsg(endNice ? t("acct.willCancelOn").replace("{date}", endNice) : t("acct.willCancel"));

      // Close modal only after success
      setCancelSubModalOpen(false);
    } catch (e: any) {
      setProfileErr(e?.message ?? t("acct.cancelFailed"));
    } finally {
      setIsCancelling(false);
      setProfileBusy(false);
    }
  };


  const openDeleteAccountModal = () => {
    setProfileErr(null);
    setProfileMsg(null);
    setIsDeletingAccount(false);
    setDeleteConfirmText("");
    setDeleteAccountModalOpen(true);
  };

  const deleteAccountConfirmed = async () => {
    if (isDeletingAccount) return;

    setIsDeletingAccount(true);
    setProfileBusy(true);
    setProfileErr(null);
    setProfileMsg(t("acct.deletingShort"));

    try {
      const { error } = await supabase.functions.invoke("delete-account");
      if (error) throw error;

      await platform.signOut();
    } catch (e: any) {
      setProfileErr(
        e?.message ??
        "Delete failed. Make sure you deployed the Supabase Edge Function 'delete-account' and set its service role secret."
      );
      setProfileMsg(null);
    } finally {
      setIsDeletingAccount(false);
      setProfileBusy(false);
    }
  };

  const deleteProjectConfirmed = async () => {
    if (!projectRowId || isDeletingProject) return;
    setIsDeletingProject(true);
    try {
      await platform.deleteProject(projectRowId);
      setDeleteProjectModalOpen(false);
      setDeleteProjectConfirmText("");
      if (isDesktop) {
        // Back to the launcher to pick/create another vault.
        setProject(null);
        setProjectRowId(null);
        setNeedsVaultPicker(true);
      } else {
        // Web: load (or create) a fresh project in its place.
        setLoadingInit(true);
        await loadOrCreateProject(userId ?? "local");
        setLoadingInit(false);
      }
    } catch (e: any) {
      await appModal.alert(e?.message ?? t("alert.deleteProjectFailed"), { title: t("alert.deleteFailed") } as any);
    } finally {
      setIsDeletingProject(false);
    }
  };


  /** =========================
   *  Column resizing
   *  ========================= */
  const handleColumnResizeMouseDown = (e: React.MouseEvent<HTMLDivElement>, collectionId: Id, fieldId: Id) => {
    e.preventDefault();
    e.stopPropagation();

    const fieldKey = `${collectionId}:${fieldId}`;

    // Grab the <th> we're resizing directly from the DOM.
    const th = (e.currentTarget as HTMLElement).closest("th") as HTMLTableCellElement | null;
    if (!th) return;

    const startWidth = th.getBoundingClientRect().width;
    const startX = e.clientX;
    const dirSign = document.documentElement.dir === "rtl" ? -1 : 1; // columns grow to the left in Arabic

    activeResizeRef.current = { fieldKey, startX, startWidth };

    // During drag: mutate the DOM directly — zero React re-renders, no cascade.
    const onMouseMove = (ev: MouseEvent) => {
      if (!activeResizeRef.current) return;
      const nextWidth = Math.max(60, activeResizeRef.current.startWidth + dirSign * (ev.clientX - activeResizeRef.current.startX));
      th.style.width = `${nextWidth}px`;
    };

    // On release: read the final width from the DOM and commit once to React state.
    const onMouseUp = () => {
      if (activeResizeRef.current) {
        const finalWidth = th.getBoundingClientRect().width;
        setColumnWidths((prev) => ({ ...prev, [fieldKey]: finalWidth }));
        activeResizeRef.current = null;
      }
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
      document.body.style.userSelect = "";
      document.body.style.cursor = "";
    };

    document.body.style.userSelect = "none";
    document.body.style.cursor = "col-resize";

    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
  };

  /** =========================
   *  Document CRUD
   *  ========================= */
  // Something just made from the sidebar: open its section and folders, highlight its row
  // (instead of the one clicked before) and scroll to it.
  const revealInTree = (kind: "doc" | "col", id: Id, folderPath: string[]) => {
    const section = kind === "doc" ? "docs" : "db";
    if (!isRail && sideCollapsed[section]) toggleSideSection(section);
    if (folderPath.length) {
      const setCollapsed = kind === "doc" ? setCollapsedDocumentGroups : setCollapsedCollectionGroups;
      setCollapsed((prev) => {
        const next = { ...prev };
        for (let i = 1; i <= folderPath.length; i++) next[folderPath.slice(0, i).join("/")] = false;
        return next;
      });
    }
    const key = (kind === "doc" ? "docitem:" : "colitem:") + id;
    setTreeSelection(new Set([key]));
    treeAnchorRef.current = key;
    setTimeout(() => document.querySelector(`[data-tree-id="${window.CSS.escape(key)}"]`)?.scrollIntoView({ block: "nearest" }), 50);
  };
  // Show a document that was just made, whatever the pane showed before.
  const openNewDocument = (id: Id, folderPath: string[]) => {
    pageIntoFocusedPane({ docId: id });
    setActiveDocId(id);
    setFocusView("doc");
    setRecordPage(null);
    revealInTree("doc", id, folderPath);
  };

  const promptDocLimit = () => {
      if (!project) return;
      if (isGuest) {
        promptCreateAccount(t("gate.moreDocsNamed").replace("{name}", project.name || t("wf.yourWorld")), "doc_limit");
      } else {
        // Don't dead-end on an alert: offer the upgrade right here.
        track("upgrade_prompt_shown", { reason: "doc_limit" });
        void appModal
          .confirm({
            title: t("dlg.proFeature"),
            message: t("dlg.docLimitPro").replace("{n}", String(FREE_DOC_LIMIT)),
            confirmText: t("profile.upgradePro"),
            cancelText: t("plan.notNow"),
          })
          .then((ok) => {
            track("upgrade_prompt_result", { reason: "doc_limit", accepted: ok });
            if (ok) goPro();
          });
      }
  };

  const addDocument = (folderPath: string[] = []) => {
    if (!project || !profile) return;
    if (!isDesktop && !profile.is_pro && ownDocCount(project) >= FREE_DOC_LIMIT) { promptDocLimit(); return; }

    const index = project.documents.length + 1;
    if (!isDesktop) track("create_document", { doc_number: index });
    const newDoc: Doc = {
      id: `doc_${Date.now()}`,
      title: `Untitled ${index}`,
      content: "",
      entityLinks: [],
      folderPath,
    };

    setProject((prev) => {
      if (!prev) return prev;
      return { ...prev, documents: [...prev.documents, newDoc] };
    });

    openNewDocument(newDoc.id, folderPath);
  };

  // Sidebar "Duplicate": a copy right after the original, in the same folder.
  const duplicateDocument = (id: Id) => {
    if (!project || !profile) return;
    const src = project.documents.find((d) => d.id === id);
    if (!src) return;
    if (!isDesktop && !profile.is_pro && ownDocCount(project) >= FREE_DOC_LIMIT) { addDocument(); return; }
    const copy: Doc = { ...structuredClone(src), starter: undefined, id: `doc_${Date.now()}`, title: t("side.copyOf").replace("{name}", src.title) };
    setProject((prev) => {
      if (!prev) return prev;
      const i = prev.documents.findIndex((d) => d.id === id);
      const docs = [...prev.documents];
      docs.splice(i + 1, 0, copy);
      return { ...prev, documents: docs };
    });
    openNewDocument(copy.id, copy.folderPath ?? []);
  };

  // Sidebar "Move to folder…": pick any existing folder (or the top level).
  const moveItemToFolderPrompt = async (kind: "doc" | "col", id: Id) => {
    if (!project) return;
    const paths = new Map<string, string[]>();
    const addPrefixes = (fp: string[]) => { for (let i = 1; i <= fp.length; i++) paths.set(fp.slice(0, i).join("/"), fp.slice(0, i)); };
    for (const f of (kind === "doc" ? project.documentFolders : project.collectionFolders) ?? []) addPrefixes(f);
    for (const it of kind === "doc" ? project.documents : project.collections) addPrefixes(it.folderPath ?? []);
    const current = ((kind === "doc" ? project.documents.find((d) => d.id === id) : project.collections.find((c) => c.id === id))?.folderPath ?? []).join("/");
    const options = [{ value: "", label: t("side.topLevel") }, ...[...paths.keys()].sort((a, b) => a.localeCompare(b)).map((k) => ({ value: k, label: k.split("/").join(" › ") }))];
    const picked = await appModal.select({ title: t("side.moveTo"), options, defaultValue: current, confirmText: t("side.move"), cancelText: t("common.cancel") });
    if (picked === null || picked === current) return;
    moveTreeEntries(kind, [(kind === "doc" ? "docitem:" : "colitem:") + id], picked ? paths.get(picked)! : []);
  };


  const renameDocument = async (id: Id, typed?: string) => {
    if (!project) return;
    const doc = project.documents.find((d) => d.id === id);
    const current = doc?.title ?? "";

    const title = typed ?? await appModal.prompt({
      title: t("dlg.renameDocument"),
      message: t("dlg.renameDocMsg"),
      defaultValue: current,
      placeholder: t("dlg.phDocumentName"),
      confirmText: t("common.rename"),
      cancelText: t("common.cancel"),
    });

    if (!title) return;

    // Allow typing "Folder: Sub: Name" to move/nest the doc; otherwise keep its folder.
    const existingFolder = doc?.folderPath ?? [];
    const parsed = parseTitlePath(title.trim());
    const newFolderPath = parsed.folderPath.length > 0 ? parsed.folderPath : existingFolder;
    const newName = parsed.name;

    const oldSegments = docVaultSegments(existingFolder, current);
    const newSegments = docVaultSegments(newFolderPath, newName);
    if (oldSegments.join("/") === newSegments.join("/")) return;

    setProject((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        documents: prev.documents.map((d) =>
          d.id === id ? { ...d, title: newName, folderPath: newFolderPath } : d
        ),
      };
    });

    if (isDesktop) {
      platform.renameDocumentFile(oldSegments, newSegments).catch(console.warn);
    }
  };

  const deleteDocument = async (id: Id) => {
    if (!project) return;

    const ok = await appModal.confirm({
      title: t("dlg.deleteDocument"),
      message: t("dlg.deleteDocMsg"),
      confirmText: t("common.delete"),
      cancelText: t("common.cancel"),
      danger: true,
    });
    if (!ok) return;

    // Rule: must keep at least one document OR one collection
    if (project.documents.length <= 1 && project.collections.length <= 0) {
      appModal.alert(t("alert.keepOne"), { title: t("alert.cannotDelete") });
      return;
    }

    // If this is the last document, only allow deletion if there is at least one collection
    if (project.documents.length <= 1 && project.collections.length >= 1) {
      // ok
    } else if (project.documents.length <= 1) {
      appModal.alert(t("alert.keepOne"), { title: t("alert.cannotDelete") });
      return;
    }

    const delDoc = project.documents.find((d) => d.id === id);
    const delDocSegments = delDoc ? docVaultSegments(delDoc.folderPath, delDoc.title) : null;

    setProject((prev) => {
      if (!prev) return prev;
      const docs = prev.documents.filter((d) => d.id !== id);
      // Drop any references to the deleted doc from the map + line timeline so no
      // orphan pin/bar (showing a raw id or empty) is left behind.
      const worldMapDocPins = (prev.worldMapDocPins ?? []).filter((p) => p.docId !== id);
      const worldMaps = (prev.worldMaps ?? []).map((m) => ({ ...m, docPins: (m.docPins ?? []).filter((p) => p.docId !== id) }));
      const timelineLine = prev.timelineLine
        ? { ...prev.timelineLine, docs: (prev.timelineLine.docs ?? []).filter((ld) => ld.docId !== id) }
        : prev.timelineLine;
      return { ...prev, documents: docs, worldMapDocPins, worldMaps, timelineLine };
    });

    if (activeDocId === id) {
      const remaining = project.documents.filter((d) => d.id !== id);
      setActiveDocId(remaining[0]?.id ?? "");
    }

    if (isDesktop && delDocSegments) {
      platform.trashVaultPath(`documents/${delDocSegments.join("/")}.md`).catch(console.warn);
    }
  };

  /** =========================
   *  Collection CRUD
   *  ========================= */
  const addCollection = async (folderPath: string[] = []) => {
    if (!project) return;

    const name = await appModal.prompt({
      title: t("dlg.newTable"),
      message: t("dlg.newTableMsg"),
      defaultValue: `Table ${project.collections.length + 1}`,
      placeholder: t("dlg.phTableName"),
      confirmText: t("common.create"),
      cancelText: t("common.cancel"),
    });
    if (!name) return;

    const trimmed = name.trim();
    if (!trimmed) return;
    trackFeature("table");

    // Parse "Folder: Sub: Name" typed at creation; nest under the button's folder if given.
    const parsed = parseTitlePath(trimmed);
    const finalFolderPath = [...folderPath, ...parsed.folderPath];
    const finalName = parsed.name;

    const newId = finalName.toLowerCase().replace(/\s+/g, "_") + "_" + Date.now();

    const newCollection: Collection = {
      id: newId,
      name: finalName,
      folderPath: finalFolderPath,
      kind: "generic",
      assetsEnabled: true,
      color: getDefaultColor(project.collections.length),
      schema: [
        { id: "id", label: "ID", type: "string" },
        { id: "name", label: "Name", type: "string" },
        { id: "description", label: "Description", type: "text" },
      ],
      rows: [],
    };

    setProject((prev) => {
      if (!prev) return prev;
      return { ...prev, collections: [...prev.collections, newCollection] };
    });
    setAssetBrowserCol(null);
    setActiveCollectionId(newCollection.id);
    setFocusView("collection");
    revealInTree("col", newCollection.id, finalFolderPath);
  };

  const renameCollection = async (id: Id, typed?: string) => {
    if (!project) return;
    const col = project.collections.find((c) => c.id === id);
    const current = col?.name ?? "";

    const name = typed ?? await appModal.prompt({
      title: t("dlg.renameTable"),
      message: t("dlg.renameTableMsg"),
      defaultValue: current,
      placeholder: t("dlg.phTableName"),
      confirmText: t("common.rename"),
      cancelText: t("common.cancel"),
    });

    if (!name) return;

    // Allow typing "Folder: Sub: Name" to move/nest the collection; else keep folder.
    const existingFolder = col?.folderPath ?? [];
    const parsed = parseTitlePath(name.trim());
    const newFolderPath = parsed.folderPath.length > 0 ? parsed.folderPath : existingFolder;
    const newName = parsed.name;

    const oldSlug = colVaultSegments(existingFolder, current).join("/");
    const newSlug = colVaultSegments(newFolderPath, newName).join("/");
    if (oldSlug === newSlug) return;

    setProject((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        collections: prev.collections.map((c) => {
          if (c.id !== id) return c;
          const updatedRows = c.rows.map(row => ({
            ...row,
            assets: row.assets?.map(asset => ({
              ...asset,
              path: asset.path.startsWith(`${oldSlug}/`)
                ? `${newSlug}/${asset.path.slice(oldSlug.length + 1)}`
                : asset.path,
            })),
          }));
          return { ...c, name: newName, folderPath: newFolderPath, rows: updatedRows };
        }),
      };
    });

    if (isDesktop) {
      platform.renameCollectionFiles(
        oldSlug.split("/"),
        newSlug.split("/"),
      ).catch(console.warn);
    }
  };

  const deleteCollection = async (id: Id) => {
    if (!project) return;

    const ok = await appModal.confirm({
      title: t("dlg.deleteTable"),
      message: t("dlg.deleteTableMsg"),
      confirmText: t("common.delete"),
      cancelText: t("common.cancel"),
      danger: true,
    });
    if (!ok) return;

    // Rule: must keep at least one document OR one collection
    if (project.collections.length <= 1 && project.documents.length <= 0) {
      appModal.alert(t("alert.keepOne"), { title: t("alert.cannotDelete") });
      return;
    }

    // If this is the last collection, only allow deletion if there is at least one document
    if (project.collections.length <= 1 && project.documents.length >= 1) {
      // ok
    } else if (project.collections.length <= 1) {
      appModal.alert(t("alert.keepOne"), { title: t("alert.cannotDelete") });
      return;
    }

    const delCol = project.collections.find((c) => c.id === id);
    const delColSlug = delCol ? colVaultSegments(delCol.folderPath, delCol.name).join("/") : null;
    const delColAssetPaths = (delCol?.rows ?? []).flatMap((r) => (r.assets ?? []).map((a) => a.path)).filter(Boolean);

    setProject((prev) => {
      if (!prev) return prev;

      const collections = prev.collections.filter((c) => c.id !== id);

      // Remove links to deleted collection
      const documents = prev.documents.map((d) => ({
        ...d,
        entityLinks: d.entityLinks.filter((l) => l.collectionId !== id),
      }));

      // Scrub dataset references to the deleted collection.
      const datasets = scrubDatasetRefs(prev.datasets, { collectionId: id });

      // Remove all of this table's records from the map + timeline.
      const worldMapLabelPins = (prev.worldMapLabelPins ?? []).filter((p) => p.collectionId !== id);
      const worldMaps = (prev.worldMaps ?? []).map((m) => ({ ...m, labelPins: (m.labelPins ?? []).filter((p) => p.collectionId !== id) }));
      const timelineLabels = (prev.timelineLabels ?? []).filter((l) => l.collectionId !== id);
      const timelineLine = prev.timelineLine
        ? { ...prev.timelineLine, pins: (prev.timelineLine.pins ?? []).filter((p) => p.collectionId !== id) }
        : prev.timelineLine;

      return { ...prev, collections, documents, datasets, worldMapLabelPins, worldMaps, timelineLabels, timelineLine };
    });

    if (activeCollectionId === id) {
      const remaining = project.collections.filter((c) => c.id !== id);
      setActiveCollectionId(remaining[0]?.id ?? "");
    }

    if (isDesktop && delColSlug) {
      platform.trashVaultPath(`tables/${delColSlug}.json`).catch(console.warn);
      platform.trashVaultPath(`assets/${delColSlug}`).catch(console.warn);
    } else if (!isDesktop) {
      // Web: delete the table's row assets from storage so they don't orphan.
      for (const p of delColAssetPaths) platform.deleteAsset(p).catch(console.warn);
    }
  };


  /** =========================
   *  Folder CRUD (documents & collections)
   *  ========================= */
  const pathStartsWith = (full: string[], prefix: string[]) =>
    prefix.length <= full.length && prefix.every((seg, i) => full[i] === seg);

  const cleanFolderName = (raw: string) => raw.trim().replace(/[/:]/g, "-");

  // When a collection's folder changes, its stored asset paths (which embed the
  // collection's vault slug) must be remapped too, or they drift from the moved files.
  // No-op on web, where asset paths are keyed by ids rather than the vault slug.
  const remapCollectionAssetPaths = (c: Collection, newFolderPath: string[]): Collection => {
    const oldSlug = colVaultSegments(c.folderPath, c.name).join("/");
    const newSlug = colVaultSegments(newFolderPath, c.name).join("/");
    if (oldSlug === newSlug) return { ...c, folderPath: newFolderPath };
    return {
      ...c,
      folderPath: newFolderPath,
      rows: c.rows.map((r) => ({
        ...r,
        assets: r.assets?.map((a) =>
          a.path.startsWith(oldSlug + "/")
            ? { ...a, path: newSlug + "/" + a.path.slice(oldSlug.length + 1) }
            : a
        ),
      })),
    };
  };

  const addFolder = async (kind: "doc" | "col", parentPath: string[]) => {
    const name = await appModal.prompt({
      title: t("dlg.newFolder"),
      message: t("dlg.folderName"),
      placeholder: t("dlg.phFolderName"),
      confirmText: t("common.create"),
      cancelText: t("common.cancel"),
    });
    if (!name) return;
    const clean = cleanFolderName(name);
    if (!clean) return;
    const newPath = [...parentPath, clean];
    const key = newPath.join("/");

    setProject((prev) => {
      if (!prev) return prev;
      if (kind === "doc") {
        const existing = prev.documentFolders ?? [];
        if (existing.some((f) => f.join("/") === key)) return prev;
        return { ...prev, documentFolders: [...existing, newPath] };
      } else {
        const existing = prev.collectionFolders ?? [];
        if (existing.some((f) => f.join("/") === key)) return prev;
        return { ...prev, collectionFolders: [...existing, newPath] };
      }
    });

    // If more than one item of this kind is selected, nest them in the new folder.
    const prefix = kind === "doc" ? "doc" : "col";
    const selectedOfKind = [...treeSelection].filter(
      (id) => id.startsWith(`${prefix}item:`) || id.startsWith(`${prefix}folder:`)
    );
    if (selectedOfKind.length > 1) {
      moveTreeEntries(kind, selectedOfKind, newPath);
      setTreeSelection(new Set());
    }

    // Expand the parent so the new folder is visible
    if (parentPath.length) {
      const setCollapsed = kind === "doc" ? setCollapsedDocumentGroups : setCollapsedCollectionGroups;
      setCollapsed((prev) => ({ ...prev, [parentPath.join("/")]: false }));
    }
  };

  const renameFolder = async (kind: "doc" | "col", path: string[], typed?: string) => {
    const current = path[path.length - 1];
    const name = typed ?? await appModal.prompt({
      title: t("dlg.renameFolder"),
      message: t("dlg.renameFolderMsg"),
      defaultValue: current,
      placeholder: t("dlg.phFolderName"),
      confirmText: t("common.rename"),
      cancelText: t("common.cancel"),
    });
    if (!name) return;
    const clean = cleanFolderName(name);
    if (!clean || clean === current) return;
    const newPath = [...path.slice(0, -1), clean];

    setProject((prev) => {
      if (!prev) return prev;
      const remap = (fp: string[]) => (pathStartsWith(fp, path) ? [...newPath, ...fp.slice(path.length)] : fp);
      if (kind === "doc") {
        return {
          ...prev,
          documents: prev.documents.map((d) => ({ ...d, folderPath: remap(d.folderPath ?? []) })),
          documentFolders: (prev.documentFolders ?? []).map(remap),
        };
      } else {
        return {
          ...prev,
          collections: prev.collections.map((c) => remapCollectionAssetPaths(c, remap(c.folderPath ?? []))),
          collectionFolders: (prev.collectionFolders ?? []).map(remap),
        };
      }
    });
    // Vault dir moves are reconciled at save (item files move via syncRenames,
    // old empty dirs pruned, explicit folders recreated).
  };

  const deleteFolder = async (kind: "doc" | "col", path: string[]) => {
    const ok = await appModal.confirm({
      title: t("dlg.deleteFolder"),
      message: t("dlg.deleteFolderMsg").replace("{name}", path[path.length - 1]),
      confirmText: t("common.delete"),
      cancelText: t("common.cancel"),
      danger: true,
    });
    if (!ok || !project) return;

    if (kind === "doc") {
      const removedIds = new Set(
        project.documents.filter((d) => pathStartsWith(d.folderPath ?? [], path)).map((d) => d.id)
      );
      const remainingDocs = project.documents.length - removedIds.size;
      if (remainingDocs <= 0 && project.collections.length <= 0) {
        appModal.alert(t("alert.keepOne"), { title: t("alert.cannotDelete") });
        return;
      }
      setProject((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          documents: prev.documents.filter((d) => !removedIds.has(d.id)),
          documentFolders: (prev.documentFolders ?? []).filter((f) => !pathStartsWith(f, path)),
        };
      });
      if (activeDocId && removedIds.has(activeDocId)) {
        const remaining = project.documents.filter((d) => !removedIds.has(d.id));
        setActiveDocId(remaining[0]?.id ?? "");
      }
      if (isDesktop) platform.trashVaultPath(`documents/${path.map(toSlug).join("/")}`).catch(console.warn);
    } else {
      const removedIds = new Set(
        project.collections.filter((c) => pathStartsWith(c.folderPath ?? [], path)).map((c) => c.id)
      );
      const remainingCols = project.collections.length - removedIds.size;
      if (remainingCols <= 0 && project.documents.length <= 0) {
        appModal.alert(t("alert.keepOne"), { title: t("alert.cannotDelete") });
        return;
      }
      setProject((prev) => {
        if (!prev) return prev;
        const documents = prev.documents.map((d) => ({
          ...d,
          entityLinks: d.entityLinks.filter((l) => !removedIds.has(l.collectionId)),
        }));
        let datasets = prev.datasets;
        for (const cid of removedIds) datasets = scrubDatasetRefs(datasets, { collectionId: cid });
        return {
          ...prev,
          collections: prev.collections.filter((c) => !removedIds.has(c.id)),
          documents,
          datasets,
          collectionFolders: (prev.collectionFolders ?? []).filter((f) => !pathStartsWith(f, path)),
        };
      });
      if (activeCollectionId && removedIds.has(activeCollectionId)) {
        const remaining = project.collections.filter((c) => !removedIds.has(c.id));
        setActiveCollectionId(remaining[0]?.id ?? "");
      }
      if (isDesktop) {
        const slug = path.map(toSlug).join("/");
        platform.trashVaultPath(`tables/${slug}`).catch(console.warn);
        platform.trashVaultPath(`assets/${slug}`).catch(console.warn);
      } else {
        // Web: delete the removed tables' row assets from storage so they don't orphan.
        const orphanPaths = project.collections
          .filter((c) => removedIds.has(c.id))
          .flatMap((c) => (c.rows ?? []).flatMap((r) => (r.assets ?? []).map((a) => a.path)))
          .filter(Boolean);
        for (const p of orphanPaths) platform.deleteAsset(p).catch(console.warn);
      }
    }
  };

  // Ordered drag-ids of the visible tree rows (for shift-range selection).
  const orderedDragIds = (kind: "doc" | "col"): string[] => {
    if (kind === "doc") {
      return documentTreeRows.map((r) =>
        r.kind === "folder" ? `docfolder:${r.path.join("/")}` : `docitem:${r.doc.id}`
      );
    }
    return collectionTreeRows.map((r) =>
      r.kind === "folder" ? `colfolder:${r.path.join("/")}` : `colitem:${r.collection.id}`
    );
  };

  // Handles click selection (plain / shift-range / cmd-toggle). Returns true if a
  // modifier handled it (caller should skip its plain open/collapse action).
  const handleTreeRowClick = (e: React.MouseEvent, kind: "doc" | "col", dragId: string): boolean => {
    if (e.metaKey || e.ctrlKey) {
      setTreeSelection((prev) => {
        const n = new Set(prev);
        n.has(dragId) ? n.delete(dragId) : n.add(dragId);
        return n;
      });
      treeAnchorRef.current = dragId;
      return true;
    }
    if (e.shiftKey) {
      const ordered = orderedDragIds(kind);
      const anchor = treeAnchorRef.current ?? dragId;
      const ai = ordered.indexOf(anchor);
      const bi = ordered.indexOf(dragId);
      if (ai !== -1 && bi !== -1) {
        const [lo, hi] = ai < bi ? [ai, bi] : [bi, ai];
        setTreeSelection(new Set(ordered.slice(lo, hi + 1)));
      } else {
        setTreeSelection(new Set([dragId]));
      }
      return true;
    }
    setTreeSelection(new Set([dragId]));
    treeAnchorRef.current = dragId;
    return false;
  };

  // Moves a set of selected items/folders into a target folder path.
  const moveTreeEntries = (kind: "doc" | "col", dragIds: string[], target: string[]) => {
    const folderPrefix = kind === "doc" ? "docfolder:" : "colfolder:";
    const itemPrefix = kind === "doc" ? "docitem:" : "colitem:";
    const selFolders = dragIds
      .filter((id) => id.startsWith(folderPrefix))
      .map((id) => id.slice(folderPrefix.length).split("/").filter(Boolean));
    const selItemIds = new Set(dragIds.filter((id) => id.startsWith(itemPrefix)).map((id) => id.slice(itemPrefix.length)));

    // Keep only top-most selected folders, and none that would move into themselves.
    const topFolders = selFolders.filter((f) => !selFolders.some((o) => o !== f && pathStartsWith(f, o)));
    const validFolders = topFolders.filter((f) => !pathStartsWith(target, f));

    const remapPath = (fp: string[]) => {
      for (const f of validFolders) {
        if (pathStartsWith(fp, f)) return [...target, f[f.length - 1], ...fp.slice(f.length)];
      }
      return fp;
    };
    const insideMovedFolder = (fp: string[]) => validFolders.some((f) => pathStartsWith(fp, f));

    setProject((prev) => {
      if (!prev) return prev;
      if (kind === "doc") {
        return {
          ...prev,
          documents: prev.documents.map((d) => {
            const fp = d.folderPath ?? [];
            if (selItemIds.has(d.id) && !insideMovedFolder(fp)) return { ...d, folderPath: target };
            return { ...d, folderPath: remapPath(fp) };
          }),
          documentFolders: (prev.documentFolders ?? []).map(remapPath),
        };
      }
      return {
        ...prev,
        collections: prev.collections.map((c) => {
          const fp = c.folderPath ?? [];
          const newFp = (selItemIds.has(c.id) && !insideMovedFolder(fp)) ? target : remapPath(fp);
          return remapCollectionAssetPaths(c, newFp);
        }),
        collectionFolders: (prev.collectionFolders ?? []).map(remapPath),
      };
    });
  };

  // Resolve which drag-ids to move: the multi-selection if the dragged row is part
  // of it, otherwise just the dragged row.
  const dragGroupIds = (activeId: string): string[] =>
    treeSelection.has(activeId) && treeSelection.size > 1 ? [...treeSelection] : [activeId];

  const makeDragStart = () => (event: DragStartEvent) => {
    const id = String(event.active.id);
    const group = dragGroupIds(id);
    if (group.length > 1) {
      setDragLabel({ icon: <span style={{ display: "flex", opacity: 0.7 }}><IconFile /></span>, text: `${group.length} items` });
      return;
    }
    if (id.startsWith("docitem:")) {
      const d = project?.documents.find((x) => x.id === id.slice(8));
      setDragLabel({ icon: <span style={{ display: "flex", opacity: 0.7 }}><IconFile /></span>, text: d?.title ?? "" });
    } else if (id.startsWith("colitem:")) {
      const c = project?.collections.find((x) => x.id === id.slice(8));
      setDragLabel({ icon: <span style={{ width: 9, height: 9, borderRadius: 999, background: c?.color ?? "var(--accent)" }} />, text: c?.name ?? "" });
    } else {
      const segs = id.split(":")[1].split("/");
      setDragLabel({ icon: <span style={{ display: "flex", opacity: 0.7 }}><IconFolder /></span>, text: segs[segs.length - 1] });
    }
  };
  const handleDocTreeDragStart = makeDragStart();
  const handleColTreeDragStart = makeDragStart();

  const handleDocTreeDragEnd = (event: DragEndEvent) => {
    setDragLabel(null);
    const { active, over } = event;
    if (!over) return;
    const overId = String(over.id);
    let target: string[] | null = null;
    if (overId === "doc-root") target = [];
    else if (overId.startsWith("docfolder:")) target = overId.slice(10).split("/").filter(Boolean);
    if (target === null) return;
    moveTreeEntries("doc", dragGroupIds(String(active.id)), target);
  };

  const handleColTreeDragEnd = (event: DragEndEvent) => {
    setDragLabel(null);
    const { active, over } = event;
    if (!over) return;
    const overId = String(over.id);
    let target: string[] | null = null;
    if (overId === "col-root") target = [];
    else if (overId.startsWith("colfolder:")) target = overId.slice(10).split("/").filter(Boolean);
    if (target === null) return;
    moveTreeEntries("col", dragGroupIds(String(active.id)), target);
  };

  const updateCollectionColor = (collectionId: Id, color: string) => {
    setProject((prev) => {
      if (!prev) return prev;
      return { ...prev, collections: prev.collections.map((c) => (c.id === collectionId ? { ...c, color } : c)) };
    });
  };

  const updateCollectionCell = (collectionId: Id, rowId: Id, fieldId: Id, value: string) => {
    // Pre-compute old/new entity key for desktop rename (before setProject runs)
    let oldEntityKey: string | null = null;
    let newEntityKey: string | null = null;
    let entityColSegments: string[] | null = null;

    if (fieldId === "id" && isDesktop && project) {
      const col = project.collections.find((c) => c.id === collectionId);
      const row = col?.rows.find((r) => r.id === rowId);
      oldEntityKey = String(row?.values["id"] ?? "");
      newEntityKey = finalizeEntityDisplayId(String(value ?? ""));
      entityColSegments = col ? colVaultSegments(col.folderPath, col.name) : null;
    }

    setProject((prev) => {
      if (!prev) return prev;

      const collections = prev.collections.map((c) => {
          if (c.id !== collectionId) return c;

          const fieldType = c.schema.find((f) => f.id === fieldId)?.type ?? "string";
          let nextValue: string | number = fieldType === "number" ? Number(value) || 0 : value;

          if (fieldId === "id") {
            const normalized = finalizeEntityDisplayId(String(value ?? ""));
            const used = new Set(
              c.rows
                .filter((r) => r.id !== rowId)
                .map((r) => String(r.values["id"] ?? ""))
                .map((v) => finalizeEntityDisplayId(v))
                .filter(Boolean)
            );

            if (!normalized) {
              nextValue = "";
            } else if (!used.has(normalized)) {
              nextValue = normalized;
            } else {
              let n = 1;
              let candidate = `${normalized}_${n}`;
              while (used.has(candidate)) {
                n++;
                candidate = `${normalized}_${n}`;
              }
              nextValue = candidate;
            }
          }

          return {
            ...c,
            rows: c.rows.map((r) => {
              if (r.id !== rowId) return r;
              const updated = { ...r, values: { ...r.values, [fieldId]: nextValue } };
              // A plain write replaces any linked (rich) version of this cell.
              if (updated.cellLinks?.[fieldId]) {
                const { [fieldId]: _drop, ...rest } = updated.cellLinks;
                updated.cellLinks = Object.keys(rest).length ? rest : undefined;
              }
              // Update stored asset paths if entity key changed
              if (
                fieldId === "id" && isDesktop &&
                oldEntityKey && newEntityKey && oldEntityKey !== newEntityKey
              ) {
                const colSlug = colVaultSegments(c.folderPath, c.name).join("/");
                const oldPrefix = `${colSlug}/${oldEntityKey}/`;
                const newPrefix = `${colSlug}/${newEntityKey}/`;
                updated.assets = updated.assets?.map((asset) => ({
                  ...asset,
                  path: asset.path.startsWith(oldPrefix)
                    ? newPrefix + asset.path.slice(oldPrefix.length)
                    : asset.path,
                }));
              }
              return updated;
            }),
          };
      });

      // When a record's label (name, or id fallback) changes, re-sync every `label`
      // chip that points at it across ALL documents (open or not). Unlinked text and
      // `text`-mode chips are untouched.
      let documents = prev.documents;
      let collectionsOut = collections;
      let datasets = prev.datasets;
      if (fieldId === "name" || fieldId === "id") {
        const labelOf: LabelResolver = (cid, eid) => {
          const col = collectionsOut.find((c) => c.id === cid);
          const row = col?.rows.find((r) => r.id === eid);
          return row ? String(row.values["name"] || row.values["id"] || row.id) : null;
        };
        const colorOf = (cid: string) => collectionsOut.find((c) => c.id === cid)?.color;
        documents = prev.documents.map((d) => {
          try {
            const res = reconcileDocChips(d, labelOf, colorOf);
            return res ? { ...d, richContent: res.richContent, content: res.content, entityLinks: res.entityLinks } : d;
          } catch {
            return d;
          }
        });
        // Record descriptions can hold chips too — reconcile them like mini-documents.
        collectionsOut = collectionsOut.map((c) => ({
          ...c,
          rows: c.rows.map((r) => {
            if (!richContentHasChips(r.descriptionRich)) return r;
            try {
              const res = reconcileDocChips(
                { id: r.id, content: String(r.values["description"] ?? ""), richContent: r.descriptionRich, entityLinks: r.descriptionLinks ?? [] } as any,
                labelOf,
                colorOf
              );
              return res
                ? { ...r, descriptionRich: res.richContent, descriptionLinks: res.entityLinks, values: { ...r.values, description: res.content } }
                : r;
            } catch {
              return r;
            }
          }),
        }));
        // Linked String cells too.
        collectionsOut = collectionsOut.map((c) => ({
          ...c,
          rows: c.rows.map((r) => {
            if (!r.cellLinks) return r;
            let cellLinks = r.cellLinks;
            let values = r.values;
            for (const [fid, cell] of Object.entries(r.cellLinks)) {
              if (!richContentHasChips(cell.richValue)) continue;
              try {
                const res = reconcileDocChips(
                  { id: `${r.id}:${fid}`, content: String(values[fid] ?? ""), richContent: cell.richValue, entityLinks: cell.links } as any,
                  labelOf,
                  colorOf
                );
                if (!res) continue;
                cellLinks = { ...cellLinks, [fid]: { richValue: res.richContent, links: res.entityLinks } };
                values = { ...values, [fid]: res.content };
              } catch { /* leave the cell as is */ }
            }
            return cellLinks === r.cellLinks ? r : { ...r, cellLinks, values };
          }),
        }));
        // Condition text results can hold chips too.
        datasets = prev.datasets.map((ds) => {
          let changed = false;
          const entries = ds.entries.map((e) => {
            const r = e.result;
            if (r.kind !== "text" || !richContentHasChips(r.richValue)) return e;
            try {
              const res = reconcileDocChips(
                { id: e.id, content: r.value, richContent: r.richValue, entityLinks: r.links ?? [] } as any,
                labelOf,
                colorOf
              );
              if (!res) return e;
              changed = true;
              return { ...e, result: { ...r, value: res.content, richValue: res.richContent, links: res.entityLinks } };
            } catch {
              return e;
            }
          });
          return changed ? { ...ds, entries } : ds;
        });
      }

      return { ...prev, collections: collectionsOut, documents, datasets };
    });

    // Trigger immediate folder rename on desktop
    if (
      fieldId === "id" && isDesktop &&
      oldEntityKey && newEntityKey && oldEntityKey !== newEntityKey && entityColSegments
    ) {
      platform.renameEntityFolder(entityColSegments, oldEntityKey, newEntityKey).catch(console.warn);
    }
  };

  // String cell edited through LinkedTextField: keeps the plain text in `values` and the
  // rich state + chips in `cellLinks` (dropped once the cell no longer links anything).
  const updateLinkedCell = (collectionId: Id, rowId: Id, fieldId: Id, next: LinkedTextChange) => {
    setProject((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        collections: prev.collections.map((c) =>
          c.id !== collectionId
            ? c
            : {
              ...c,
              rows: c.rows.map((r) => {
                if (r.id !== rowId) return r;
                const { [fieldId]: _old, ...rest } = r.cellLinks ?? {};
                const cellLinks = next.links.length ? { ...rest, [fieldId]: { richValue: next.richValue, links: next.links } } : rest;
                return { ...r, values: { ...r.values, [fieldId]: next.value }, cellLinks: Object.keys(cellLinks).length ? cellLinks : undefined };
              }),
            }
        ),
      };
    });
  };

  // Linked String cells render as a light preview; only the clicked/focused one mounts
  // the Lexical editor (one editor per cell would be heavy in big tables).
  // Keyboard moves inside a table or a record page's properties (tableCells.ts).
  const runCellMove = (move: CellMove, el: Element | null): boolean => {
    if (!move) return false;
    pendingCellFocusRestoreRef.current = null; // don't pull focus back to the cell being left
    if (move === "leave") { (el as HTMLElement | null)?.blur(); return true; }
    if (move === "open") {
      const [collectionId, rowId] = (el?.closest<HTMLElement>("[data-rowkey]")?.dataset.rowkey ?? "").split(":");
      if (!collectionId || !rowId) return false;
      openRecordPage(collectionId, rowId);
      return true;
    }
    // Enter on the name of a record you just added at the end: on to the next new one.
    if (!moveCellFocus(el, move) && move === "down" && el instanceof HTMLInputElement && el.value.trim()
      && el.closest<HTMLElement>("[data-cell]")?.dataset.cell === "name" && el.closest('[data-cells="grid"]')) {
      const [cid, rid] = (el.closest<HTMLElement>("[data-rowkey]")?.dataset.rowkey ?? "").split(":");
      if (cid === activeCollectionId && addedRowsRef.current.has(rid)) { patchTableView(cid, { query: "" }); addRowToActiveCollection(); }
    }
    return true;
  };
  const onCellKeyDown = (e: React.KeyboardEvent) => {
    const el = e.target as HTMLElement;
    // Portalled menus bubble here too, and a cell may have used the key already.
    if (e.defaultPrevented || !el.closest("[data-cell]")) return;
    const move = cellMove({ key: e.key, shiftKey: e.shiftKey, ctrlKey: e.ctrlKey, metaKey: e.metaKey, altKey: e.altKey, isComposing: e.nativeEvent.isComposing }, cellKindOf(el));
    if (runCellMove(move, el)) e.preventDefault();
  };

  const renderLinkedCell = (collectionId: Id, row: CollectionRow, fieldId: Id) => {
    const key = `${collectionId}:${row.id}:${fieldId}`;
    if (editingLinkedCell !== key) {
      return (
        <LinkedTextPreview
          value={String(row.values[fieldId] ?? "")}
          links={row.cellLinks?.[fieldId]?.links}
          records={linkableRecords}
          className="tc-in is-linked"
          onActivate={() => setEditingLinkedCell(key)}
        />
      );
    }
    return (
      <LinkedTextField
        fieldKey={`${row.id}:${fieldId}`}
        value={String(row.values[fieldId] ?? "")}
        richValue={row.cellLinks?.[fieldId]?.richValue}
        records={linkableRecords}
        onChange={(next) => updateLinkedCell(collectionId, row.id, fieldId, next)}
        compact
        autoFocus
        onBlur={() => setEditingLinkedCell((k) => (k === key ? null : k))}
        className="tc-in is-linked"
        onEnter={(e) => {
          const move = cellMove({ key: "Enter", shiftKey: e?.shiftKey, ctrlKey: e?.ctrlKey, metaKey: e?.metaKey, isComposing: e?.isComposing }, "text");
          runCellMove(move, document.activeElement);
        }}
      />
    );
  };

  const addFieldToActiveCollection = async () => {
    if (!project || !activeCollectionId) return;

    const col = project.collections.find((c) => c.id === activeCollectionId);
    if (!col) return;

    const label = await appModal.prompt({
      title: t("dlg.newColumn"),
      message: t("dlg.newColumnMsg"),
      defaultValue: t("dlg.newColumn"),
      placeholder: t("dlg.phColumnName"),
      confirmText: t("dlg.next"),
      cancelText: t("common.cancel"),
    });
    if (!label) return;

    const trimmedLabel = label.trim();
    if (!trimmedLabel) return;

    const normalizedId = trimmedLabel.toLowerCase().replace(/\s+/g, "_");
    if (!normalizedId) return;

    if (normalizedId === "id" || normalizedId === "name") {
      appModal.alert(t("alert.reservedColumn"), { title: t("alert.invalidColumn") });
      return;
    }

    if (col.schema.some((f) => f.id === normalizedId)) {
      appModal.alert(t("alert.duplicateColumnMsg"), { title: t("alert.duplicateColumn") });
      return;
    }

    const typeInput = await appModal.select({
      title: t("dlg.fieldType"),
      message: t("dlg.fieldTypeMsg"),
      defaultValue: "string",
      confirmText: t("dlg.addColumn"),
      cancelText: t("common.cancel"),
      options: [
        { value: "string", label: t("ft.string") },
        { value: "number", label: t("ft.number") },
        { value: "bool", label: t("ft.bool") },
        { value: "text", label: t("ft.text") },
      ],
    });
    if (!typeInput) return;

    const fieldType: CollectionField["type"] =
      typeInput === "number" ? "number" : typeInput === "bool" ? "bool" : typeInput === "text" ? "text" : "string";

    const newField: CollectionField = { id: normalizedId, label: trimmedLabel, type: fieldType };
    const defaultValue: string | number = fieldType === "number" ? 0 : fieldType === "bool" ? "false" : "";

    setProject((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        collections: prev.collections.map((c) => {
          if (c.id !== col.id) return c;
          return {
            ...c,
            schema: [...c.schema, newField],
            rows: c.rows.map((r) => ({
              ...r,
              values: { ...r.values, [normalizedId]: defaultValue },
            })),
          };
        }),
      };
    });
  };

  const deleteFieldFromCollection = async (collectionId: Id, fieldId: Id) => {
    if (fieldId === "id" || fieldId === "name") {
      appModal.alert(t("alert.requiredColumns"), { title: t("alert.cannotDelete") });
      return;
    }
    if (fieldId === "description") {
      appModal.alert(t("alert.descriptionBuiltIn"), { title: t("alert.cannotDelete") });
      return;
    }

    const ok = await appModal.confirm({
      title: t("dlg.deleteColumn"),
      message: t("dlg.deleteColumnMsg"),
      confirmText: t("common.delete"),
      cancelText: t("common.cancel"),
      danger: true,
    });
    if (!ok) return;

    setProject((prev) => {
      if (!prev) return prev;

      return {
        ...prev,
        collections: prev.collections.map((c) => {
          if (c.id !== collectionId) return c;
          return {
            ...c,
            schema: c.schema.filter((f) => f.id !== fieldId),
            rows: c.rows.map((r) => {
              const { [fieldId]: _omit, ...rest } = r.values;
              return { ...r, values: rest };
            }),
          };
        }),
      };
    });
  };

  // Records added since the app opened. `freshRowsRef` holds the ones still on their automatic
  // ID ("ENEMIES_4"): naming one gives it an ID from the name ("BOG_WITCH"). Older records never
  // change ID by themselves, because the game looks them up by it.
  const freshRowsRef = useRef<Map<Id, string>>(new Map());
  const addedRowsRef = useRef<Set<Id>>(new Set());

  const addRowToActiveCollection = () => {
    const col = projectRef.current?.collections.find((c) => c.id === activeCollectionId);
    if (!col) return;
    trackFeature("record");

    const rowId = `${col.id.toUpperCase()}_${Date.now()}_${col.rows.length + 1}`;
    const used = new Set(col.rows.map((r) => finalizeEntityDisplayId(String(r.values["id"] ?? ""))).filter(Boolean));
    const displayId = newRecordId("", col.name, col.rows.length, used);
    const values: Record<string, string | number> = {};
    col.schema.forEach((field) => {
      values[field.id] = field.id === "id" ? displayId : field.type === "number" ? 0 : "";
    });
    freshRowsRef.current.set(rowId, displayId);
    addedRowsRef.current.add(rowId);
    setProject((prev) => prev && {
      ...prev,
      collections: prev.collections.map((c) => (c.id === col.id && !c.rows.some((r) => r.id === rowId) ? { ...c, rows: [...c.rows, { id: rowId, values }] } : c)),
    });
    setActiveRowId(rowId);
    // Ready to type its name (this also scrolls to it in a long table).
    pendingCellFocusRestoreRef.current = { key: `${col.id}:${rowId}:name`, selectionStart: null, selectionEnd: null, t: Date.now() };
  };

  // Leaving the Name box of a just-added record: its ID follows the name, unless the ID was
  // already typed or files were added under it.
  const nameFreshRecord = (collectionId: Id, rowId: Id, name: string) => {
    const auto = freshRowsRef.current.get(rowId);
    if (auto === undefined || !name.trim()) return;
    freshRowsRef.current.delete(rowId);
    const col = projectRef.current?.collections.find((c) => c.id === collectionId);
    const row = col?.rows.find((r) => r.id === rowId);
    if (!col || !row || String(row.values["id"] ?? "") !== auto || row.assets?.length) return;
    const used = new Set(col.rows.filter((r) => r.id !== rowId).map((r) => finalizeEntityDisplayId(String(r.values["id"] ?? ""))).filter(Boolean));
    if (!finalizeEntityDisplayId(name)) return; // a name with no letters an ID can use (e.g. 花子)
    updateCollectionCell(collectionId, rowId, "id", newRecordId(name, col.name, col.rows.length, used));
  };

  // Rows copied from a spreadsheet (tablePaste.ts has the rules). Shows what it did, with Undo.
  const pasteIntoTable = (collectionId: Id, visibleFieldIds: Id[], visibleRowIds: Id[], anchor: { rowId: Id; fieldId: Id } | null, grid: string[][]) => {
    const col = projectRef.current?.collections.find((c) => c.id === collectionId);
    if (!col) return;
    const stamp = Date.now();
    const plan = planPaste({
      grid, tableName: col.name, schema: col.schema, rows: col.rows, visibleFieldIds, visibleRowIds, anchor,
      freshRowIds: new Set(col.rows.filter((r) => freshRowsRef.current.get(r.id) === String(r.values["id"] ?? "")).map((r) => r.id)),
      makeRowId: (n) => `${col.id.toUpperCase()}_${stamp}_${n}`,
    });
    if (planIsEmpty(plan)) {
      showSyncToast({ tone: plan.unread || plan.droppedColumns ? "warn" : "info", icon: "table", title: t("tp.nothing"), body: pasteNotes(plan) });
      return;
    }
    trackFeature("paste_rows", { mode: plan.mode });
    const undo = applyPastePlan(collectionId, plan);
    showPasted(collectionId, plan, undo);
  };

  // Puts a plan (pasted rows, an imported file) into its table; returns what undoes it.
  const applyPastePlan = (collectionId: Id, plan: PastePlan): (() => void) => {
    const col = projectRef.current?.collections.find((c) => c.id === collectionId);
    if (!col) return () => {};
    pendingCellFocusRestoreRef.current = null;
    const before = new Map(col.rows.filter((r) => plan.changes.some((c) => c.rowId === r.id)).map((r) => [r.id, r]));
    const freshBefore = new Map(freshRowsRef.current);
    // Names go through the normal edit so linked text follows; the rest in one step.
    const names = plan.changes.filter((c) => c.fieldId === "name");
    const others = plan.changes.filter((c) => c.fieldId !== "name");
    const byRow = new Map<Id, CellChange[]>();
    for (const c of others) byRow.set(c.rowId, [...(byRow.get(c.rowId) ?? []), c]);
    setProject((prev) => prev && {
      ...prev,
      collections: prev.collections.map((c) => {
        if (c.id !== collectionId) return c;
        const fields = plan.newFields.filter((f) => !c.schema.some((x) => x.id === f.id));
        const rows = c.rows.map((r) => {
          const mine = byRow.get(r.id);
          if (!mine && !fields.length) return r;
          const values = { ...r.values };
          for (const f of fields) values[f.id] = f.type === "number" ? 0 : f.type === "bool" ? "false" : "";
          const cellLinks = { ...r.cellLinks };
          const out: CollectionRow = { ...r, values };
          for (const ch of mine ?? []) {
            values[ch.fieldId] = ch.value;
            delete cellLinks[ch.fieldId];
            if (ch.fieldId === "description") { out.descriptionRich = undefined; out.descriptionLinks = undefined; }
          }
          out.cellLinks = Object.keys(cellLinks).length ? cellLinks : undefined;
          return out;
        });
        const added = plan.newRows.filter((n) => !rows.some((r) => r.id === n.id));
        return { ...c, schema: [...c.schema, ...fields], rows: [...rows, ...added] };
      }),
    });
    for (const c of names) updateCollectionCell(collectionId, c.rowId, "name", String(c.value));
    for (const c of plan.changes) if (c.fieldId === "name" || c.fieldId === "id") freshRowsRef.current.delete(c.rowId);
    plan.newRows.forEach((r) => addedRowsRef.current.add(r.id));

    const undo = () => {
      const now = projectRef.current?.collections.find((c) => c.id === collectionId);
      if (!now) return;
      const valueOf = (rowId: Id, fieldId: Id) => now.rows.find((r) => r.id === rowId)?.values[fieldId];
      // Anything edited since the paste is left as it is.
      for (const c of names) if (valueOf(c.rowId, "name") === c.value) updateCollectionCell(collectionId, c.rowId, "name", String(before.get(c.rowId)?.values["name"] ?? ""));
      setProject((prev) => prev && {
        ...prev,
        collections: prev.collections.map((c) => {
          if (c.id !== collectionId) return c;
          let rows = c.rows.filter((r) => {
            const pasted = plan.newRows.find((n) => n.id === r.id);
            return !pasted || !!r.assets?.length || Object.keys(pasted.values).some((k) => r.values[k] !== pasted.values[k]);
          }).map((r) => {
            const old = before.get(r.id);
            const mine = byRow.get(r.id);
            if (!old || !mine) return r;
            const values = { ...r.values };
            const cellLinks = { ...r.cellLinks };
            const out: CollectionRow = { ...r, values };
            for (const ch of mine) {
              if (values[ch.fieldId] !== ch.value) continue;
              values[ch.fieldId] = old.values[ch.fieldId] ?? "";
              if (old.cellLinks?.[ch.fieldId]) cellLinks[ch.fieldId] = old.cellLinks[ch.fieldId];
              if (ch.fieldId === "description") { out.descriptionRich = old.descriptionRich; out.descriptionLinks = old.descriptionLinks; }
            }
            out.cellLinks = Object.keys(cellLinks).length ? cellLinks : undefined;
            return out;
          });
          const gone = plan.newFields.filter((f) => rows.every((r) => !r.values[f.id] || r.values[f.id] === "false")).map((f) => f.id);
          if (gone.length) rows = rows.map((r) => ({ ...r, values: Object.fromEntries(Object.entries(r.values).filter(([k]) => !gone.includes(k))) }));
          return { ...c, schema: c.schema.filter((f) => !gone.includes(f.id)), rows };
        }),
      });
      freshBefore.forEach((v, k) => freshRowsRef.current.set(k, v));
    };
    return undo;
  };

  const showPasted = (collectionId: Id, plan: PastePlan, undo: () => void) => {
    const parts: string[] = [];
    if (plan.addedRows) parts.push(t("tp.added").replace("{n}", String(plan.addedRows)));
    if (plan.changedRows) parts.push(t("tp.updated").replace("{n}", String(plan.changedRows)));
    if (!parts.length) parts.push(t("tp.columnsOnly"));
    showSyncToast({ tone: "ok", icon: "table", title: parts.join(" · "), body: pasteNotes(plan), action: { label: t("tp.undo"), run: () => { undo(); setSyncToast(null); } } });
    // Show where it went: scroll to the first row and tint the pasted ones for a moment.
    const ids = [...new Set([...plan.changes.map((c) => c.rowId), ...plan.newRows.map((r) => r.id)])];
    window.setTimeout(() => {
      const els = ids.map((id) => document.querySelector<HTMLElement>(`tr[data-rowkey="${window.CSS.escape(`${collectionId}:${id}`)}"]`)).filter((x): x is HTMLElement => !!x);
      els[0]?.scrollIntoView({ block: "nearest" });
      els.forEach((el) => { el.classList.add("is-pasted"); window.setTimeout(() => el.classList.remove("is-pasted"), 1800); });
    }, 60);
  };

  const pasteNotes = (plan: PastePlan): string | undefined => {
    const notes: string[] = [];
    if (plan.newFields.length) notes.push(t("tp.newColumns").replace("{list}", plan.newFields.map((f) => f.label).join(", ")));
    if (plan.unread) notes.push(t("tp.unread").replace("{n}", String(plan.unread)));
    if (plan.droppedColumns) notes.push(t("tp.dropped").replace("{n}", String(plan.droppedColumns)));
    return notes.join(" ") || undefined;
  };

  // Paste over a table, or anywhere while a table is the focused pane and no text box is.
  const onTablePaste = (e: ClipboardEvent | React.ClipboardEvent, col: Collection, fieldIds: Id[], rowIds: Id[]) => {
    const data = e.clipboardData;
    const el = e.target as HTMLElement;
    if (!data || viewOnlyRef.current) return; // read-only: the other copy edits
    const cell = el.closest?.<HTMLElement>("[data-cell]");
    const fieldId = cell?.dataset.cell;
    const rowId = cell?.closest<HTMLElement>("[data-rowkey]")?.dataset.rowkey?.split(":")[1];
    const kind = fieldId === "id" || fieldId === "name" ? fieldId
      : !fieldId ? "none"
      : col.schema.find((f) => f.id === fieldId)?.type === "text" && fieldId !== "description" ? "multiline" : "single";
    const grid = parseClipboardTable(data.getData("text/plain"));
    if (!isTablePaste(grid, data.getData("text/html"), kind)) return;
    e.preventDefault();
    e.stopPropagation();
    (document.activeElement as HTMLElement | null)?.blur();
    pasteIntoTable(col.id, fieldIds, rowIds, fieldId && rowId ? { rowId, fieldId } : null, grid);
  };
  const pasteTargetRef = useRef<((e: ClipboardEvent) => void) | null>(null);
  useEffect(() => {
    const col = focusedPaneKind === "data" && !rightShowsDataset && !showAssetBrowser ? activeCollection : null;
    pasteTargetRef.current = !col ? null : (e) => {
      const fields = visibleFields(col);
      onTablePaste(e, col, fields.map((f) => f.id), visibleRows(col.rows, fields, tableViews[col.id] || EMPTY_TABLE_VIEW).map((r) => r.id));
    };
  });
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.defaultPrevented || !el?.closest || el.closest('input, textarea, select, [contenteditable="true"]')) return;
      if (document.querySelector('[aria-modal="true"]')) return; // a dialog is open on top
      pasteTargetRef.current?.(e);
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, []);

  const moveRowToIndex = (collectionId: Id, rowId: Id, targetIndex: number) => {
    setProject((prev) => {
      if (!prev) return prev;

      return {
        ...prev,
        collections: prev.collections.map((c) => {
          if (c.id !== collectionId) return c;

          const fromIndex = c.rows.findIndex((r) => r.id === rowId);
          if (fromIndex === -1) return c;

          const clampedTarget = Math.max(0, Math.min(targetIndex, c.rows.length - 1));
          if (fromIndex === clampedTarget) return c;

          const nextRows = [...c.rows];
          const [moved] = nextRows.splice(fromIndex, 1);
          nextRows.splice(clampedTarget, 0, moved);

          return { ...c, rows: nextRows };
        }),
      };
    });
  };

  const deleteRow = async (collectionId: Id, rowId: Id) => {
    if (!project) return;

    const ok = await appModal.confirm({
      title: t("dlg.deleteRow"),
      message: t("dlg.deleteRowMsg"),
      confirmText: t("common.delete"),
      cancelText: t("common.cancel"),
      danger: true,
    });
    if (!ok) return;

    if (recordPage && recordPage.collectionId === collectionId && recordPage.rowId === rowId) {
      setRecordPage(null);
    }

    const rowCol = project.collections.find((c) => c.id === collectionId);
    const delRow = rowCol?.rows.find((r) => r.id === rowId);
    const rowKey = String(delRow?.values["id"] ?? "");
    const rowAssetPaths = (delRow?.assets ?? []).map((a) => a.path).filter(Boolean);

    setProject((prev) => {
      if (!prev) return prev;

      const collections = prev.collections.map((c) =>
        c.id === collectionId ? { ...c, rows: c.rows.filter((r) => r.id !== rowId) } : c
      );

      const documents = prev.documents.map((d) => ({
        ...d,
        entityLinks: d.entityLinks.filter((l) => !(l.collectionId === collectionId && l.entityId === rowId)),
      }));

      const datasets = scrubDatasetRefs(prev.datasets, { collectionId, rowId });

      // Drop the deleted record from the map (label pins) + timeline (section labels +
      // line pins) so no orphan pin/label (showing a raw id or empty) is left behind.
      const matches = (p: { collectionId: Id; entityId: Id }) => p.collectionId === collectionId && p.entityId === rowId;
      const worldMapLabelPins = (prev.worldMapLabelPins ?? []).filter((p) => !matches(p));
      const worldMaps = (prev.worldMaps ?? []).map((m) => ({ ...m, labelPins: (m.labelPins ?? []).filter((p) => !matches(p)) }));
      const timelineLabels = (prev.timelineLabels ?? []).filter((l) => !matches(l));
      const timelineLine = prev.timelineLine
        ? { ...prev.timelineLine, pins: (prev.timelineLine.pins ?? []).filter((p) => !matches(p)) }
        : prev.timelineLine;

      return { ...prev, collections, documents, datasets, worldMapLabelPins, worldMaps, timelineLabels, timelineLine };
    });

    if (isDesktop && rowCol && rowKey) {
      platform.trashVaultPath(`assets/${colVaultSegments(rowCol.folderPath, rowCol.name).join("/")}/${rowKey}`).catch(console.warn);
    } else if (!isDesktop) {
      // Web: delete the row's assets from storage so they don't orphan.
      for (const p of rowAssetPaths) platform.deleteAsset(p).catch(console.warn);
    }
  };

  /** =========================
 *  Timeline actions
 *  ========================= */

  const uploadTimelineCover = async (beat: number, file: File) => {
    if (!project || !projectRowId || !userId) return;
    if (!requireAccount("upload assets")) return;
    const replacingCover = !!(project.view as any)?.timelineCovers?.[beat];
    if (!(await requireAssetCapacity(replacingCover ? 0 : 1))) return;
    trackFeature("timeline_cover");

    const safeName = file.name.replace(/[^\w.-]/g, "_");
    const uploadFile = isDesktop ? file : await compressImageForWeb(file);
    const path = isDesktop
      ? `timeline/${beat}/${safeName}`
      : `${userId}/${project.id}/timeline/${beat}_${Date.now()}_${safeName}`;

    try {
      await platform.uploadAsset(uploadFile, path);
    } catch (error: any) {
      appModal.alert(error.message, { title: t("alert.uploadFailed") });
      return;
    }

    const nextProject: Project = structuredClone(project);
    nextProject.view = nextProject.view ?? {};
    nextProject.view.timelineCovers = {
      ...(nextProject.view.timelineCovers ?? {}),
      [beat]: path,
    };

    setProject(nextProject);
    await saveProjectToSupabase(nextProject);
  };

  const removeTimelineCover = async (beat: number) => {
    if (!project) return;

    // Remove from storage (best-effort)
    const path = (project.view as any)?.timelineCovers?.[beat];
    if (path) {
      await platform.deleteAsset(path);
    }

    const nextProject: Project = structuredClone(project);
    nextProject.view = nextProject.view ?? {};
    const covers = { ...(nextProject.view.timelineCovers ?? {}) };
    delete (covers as any)[beat];
    nextProject.view.timelineCovers = covers;

    setProject(nextProject);
    await saveProjectToSupabase(nextProject);
  };

  const setTimelineVisible = (visible: boolean) => {
    setProject((prev) => {
      if (!prev) return prev;
      if ((prev.view?.timelineEnabled ?? false) === visible) return prev;
      return { ...prev, view: { ...(prev.view ?? {}), timelineEnabled: visible } };
    });
  };

  // ── Timeline style (section vs line) + line-style (Gantt) data ──────────────
  const setTimelineStyle = (style: "section" | "line") => {
    trackFeature("timeline_style", { mode: style });
    setProject((prev) => {
      if (!prev) return prev;
      if ((prev.view?.timelineStyle ?? "section") === style) return prev;
      return { ...prev, view: { ...(prev.view ?? {}), timelineStyle: style } };
    });
  };

  const clamp01 = (n: number) => Math.max(0, Math.min(100, n));
  const mutateTimelineLine = (fn: (line: TimelineLine) => TimelineLine) => {
    setProject((prev) => {
      if (!prev) return prev;
      const line = prev.timelineLine ?? { docs: [], pins: [] };
      return { ...prev, timelineLine: fn({ docs: line.docs ?? [], pins: line.pins ?? [] }) };
    });
  };

  const addTimelineLineDoc = (docId: Id, start = 50, order?: number) => {
    mutateTimelineLine((line) => {
      if (line.docs.some((d) => d.docId === docId)) return line;
      // Placed as a pin at the clicked position + lane; right-click can turn it into a range.
      return { ...line, docs: [...line.docs, { docId, start: clamp01(start), order }] };
    });
  };
  const updateTimelineLineDoc = (docId: Id, start: number, end?: number) => {
    mutateTimelineLine((line) => ({
      ...line,
      docs: line.docs.map((d) => {
        if (d.docId !== docId) return d;
        if (end == null) return { ...d, start: clamp01(start), end: undefined };
        const s = clamp01(Math.min(start, end));
        const e = clamp01(Math.max(start, end));
        return { ...d, start: s, end: e };
      }),
    }));
  };
  const removeTimelineLineDoc = (docId: Id) => {
    mutateTimelineLine((line) => ({ ...line, docs: line.docs.filter((d) => d.docId !== docId) }));
  };
  const addTimelineLinePin = (collectionId: Id, entityId: Id, start = 50, order?: number) => {
    mutateTimelineLine((line) => ({
      ...line,
      // Placed as a pin at the clicked position + lane; right-click can turn it into a range.
      pins: [...line.pins, { id: crypto.randomUUID(), collectionId, entityId, start: clamp01(start), order }],
    }));
  };
  const setTimelineLineOrder = (kind: "doc" | "pin", id: Id, order: number) => {
    mutateTimelineLine((line) => kind === "doc"
      ? { ...line, docs: line.docs.map((d) => (d.docId === id ? { ...d, order } : d)) }
      : { ...line, pins: line.pins.map((p) => (p.id === id ? { ...p, order } : p)) });
  };
  const updateTimelineLinePin = (id: Id, start: number, end?: number) => {
    mutateTimelineLine((line) => ({
      ...line,
      pins: line.pins.map((p) => {
        if (p.id !== id) return p;
        if (end == null) return { ...p, start: clamp01(start), end: undefined };
        const s = clamp01(Math.min(start, end));
        const e = clamp01(Math.max(start, end));
        return { ...p, start: s, end: e };
      }),
    }));
  };
  const removeTimelineLinePin = (id: Id) => {
    mutateTimelineLine((line) => ({ ...line, pins: line.pins.filter((p) => p.id !== id) }));
  };

  const moveDocOnTimeline = (docId: Id, position: number) => {
    setProject((prev) => {
      if (!prev) return prev;

      return {
        ...prev,
        documents: prev.documents.map((d) => {
          if (d.id !== docId) return d;

          // ✅ position === -1 means "unassigned"
          if (position === -1) {
            const { timelinePos: _omit, ...rest } = d as any;
            return rest as Doc;
          }

          return { ...d, timelinePos: position };
        }),
      };
    });
  };


  const addTimelineEntityLabel = (position: number, collectionId: Id, entityId: Id) => {
    setProject((prev) => {
      if (!prev) return prev;

      const current = prev.timelineLabels ?? [];
      const exists = current.some(
        (l: any) => l.position === position && l.collectionId === collectionId && l.entityId === entityId
      );
      if (exists) return prev;

      const newLabel = {
        id: ("tl_" + Date.now()) as Id,
        position,
        collectionId,
        entityId,
      };

      return { ...prev, timelineLabels: [...current, newLabel] as any };
    });
  };

  const deleteTimelineLabel = (labelId: Id) => {
    setProject((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        timelineLabels: (prev.timelineLabels ?? []).filter((l: any) => l.id !== labelId),
      };
    });
  };


  // ---------- World Map actions ----------
  // Uploading a world-map image also files it as a record asset, so it shows up in the
  // Assets tree. The destination record is either the one the world name was picked from
  // (entity mode) or a table+record auto-created from the typed name (text mode).
  const uploadWorldMapImage = async (file: File, nameCtx?: WorldNameCtx) => {
    if (!project || !projectRowId || !userId) return;
    if (!requireAccount("create a map")) return;
    if (!(await requireAssetCapacity(1))) return;
    trackFeature("map_image");

    const safeName = sanitizeSegment(file.name) || "map_image";
    const assetId = crypto.randomUUID();

    // A typed name on the "New map" screen is a new map. Without this, a record picked there
    // first and then swapped for a typed name would still get the picture (and lose its pins).
    const freshMap = nameCtx?.mode === "text" && !project.view?.worldMapImagePath && !!project.view?.worldMapNameCollectionId;
    const nextProject: Project = freshMap ? withMapPutAway(project) : structuredClone(project);
    nextProject.view = nextProject.view ?? {};
    const view = nextProject.view;

    // ---- Resolve (or create) the destination record ----
    const ctxMode = nameCtx?.mode ?? (view.worldMapNameCollectionId ? "entity" : "text");
    let destColId: Id | undefined =
      ctxMode === "entity" ? (nameCtx?.collectionId ?? view.worldMapNameCollectionId) : view.worldMapNameCollectionId;
    let destRowId: Id | undefined =
      ctxMode === "entity" ? (nameCtx?.entityId ?? view.worldMapNameEntityId) : view.worldMapNameEntityId;

    let destCol = destColId ? nextProject.collections.find((c) => c.id === destColId) : undefined;
    let destRow = destCol?.rows.find((r) => r.id === destRowId);

    if (!destRow) {
      // No existing destination → create (or reuse) a "World" table holding a single
      // world record (ID field = "World", Name field = the typed world name).
      const worldName =
        (nameCtx?.mode === "text" ? nameCtx.name?.trim() : "") ||
        view.worldMapName?.trim() ||
        "World";

      const TABLE_NAME = "Map";
      destCol = nextProject.collections.find((c) => c.name.toLowerCase() === TABLE_NAME.toLowerCase());
      if (!destCol) {
        destCol = {
          id: "map_" + Date.now(),
          name: TABLE_NAME,
          folderPath: [],
          kind: "generic",
          assetsEnabled: true,
          color: getDefaultColor(nextProject.collections.length),
          schema: [
            { id: "id", label: "ID", type: "string" },
            { id: "name", label: "Name", type: "string" },
            { id: "description", label: "Description", type: "text" },
          ],
          rows: [],
        } as Collection;
        nextProject.collections.push(destCol);
      }

      // Each new map is its own record. First = "Map", then "Map_1", "Map_2", …
      const usedIds = new Set(destCol.rows.map((r) => String(r.values["id"] ?? "")));
      let recordKey = "Map";
      let n = 1;
      while (usedIds.has(recordKey)) recordKey = "Map_" + n++;
      destRow = { id: "row_" + Date.now(), values: { id: recordKey, name: worldName }, assets: [] } as CollectionRow;
      destCol.rows.push(destRow);

      destColId = destCol.id;
      destRowId = destRow.id;
      view.worldMapName = worldName;
      view.worldMapNameCollectionId = destColId;
      view.worldMapNameEntityId = destRowId;
    } else if (ctxMode === "entity") {
      // Keep the world name in sync with the chosen record.
      destColId = destCol!.id;
      destRowId = destRow.id;
      view.worldMapNameCollectionId = destColId;
      view.worldMapNameEntityId = destRowId;
      view.worldMapName = getRowLabel(destRow);
    }

    destCol = destCol!;
    destRow.assets = destRow.assets ?? [];

    // ---- Compute the asset path (mirrors the entity-asset upload scheme) ----
    let path: string;
    if (isDesktop) {
      const colSlug = colVaultSegments(destCol.folderPath, destCol.name).join("/");
      const firstField = destCol.schema[0];
      const entityKey = firstField ? (String(destRow.values[firstField.id] ?? "") || destRow.id) : destRow.id;
      path = `${colSlug}/${entityKey}/${safeName}`;
    } else {
      path = `${userId}/${nextProject.id}/${destColId}/${destRowId}/${assetId}_${safeName}`;
    }

    const uploadFile = isDesktop ? file : await compressImageForWeb(file);
    try {
      await platform.uploadAsset(uploadFile, path);
    } catch (error: any) {
      appModal.alert(error.message, { title: t("alert.uploadFailed") } as any);
      return;
    }

    destRow.assets.push({
      id: assetId,
      name: file.name,
      mime: uploadFile.type || file.type || "image/*",
      size: uploadFile.size,
      path,
      createdAt: new Date().toISOString(),
    });
    if (!destRow.profileAssetId) destRow.profileAssetId = assetId;

    view.worldMapImagePath = path;
    if (!view.activeWorldMapId) view.activeWorldMapId = "wm_" + Date.now();

    setProject(nextProject);
    await saveProjectToSupabase(nextProject);
  };

  // Set the map image to an already-existing record asset (referenced, not copied).
  const setWorldMapImageFromAsset = (path: string) => {
    setProject((prev) => {
      if (!prev) return prev;
      const view = { ...(prev.view ?? {}), worldMapImagePath: path };
      if (!view.activeWorldMapId) view.activeWorldMapId = "wm_" + Date.now();
      return { ...prev, view };
    });
    // Save on the next tick so the new path is committed first.
    setTimeout(() => saveProjectToSupabase(), 0);
  };

  const removeWorldMapImage = async () => {
    if (!project) return;
    // Note: we no longer delete the underlying file — it's a managed record asset now.
    // "Remove map" just detaches it from the map and resets pins.
    const nextProject: Project = structuredClone(project);
    nextProject.view = nextProject.view ?? {};
    delete nextProject.view.worldMapImagePath;
    delete nextProject.view.worldMapName;
    delete nextProject.view.worldMapNameCollectionId;
    delete nextProject.view.worldMapNameEntityId;
    nextProject.worldMapDocPins = [];
    nextProject.worldMapLabelPins = [];
    setProject(nextProject);
    await saveProjectToSupabase(nextProject);
  };

  // A copy of the project with the open map put away in `worldMaps` and nothing open.
  const withMapPutAway = (p: Project): Project => {
    const { worldMaps } = archiveActiveWorldMap(p);
    const next: Project = structuredClone(p);
    next.worldMaps = worldMaps;
    next.view = next.view ?? {};
    delete next.view.worldMapImagePath;
    delete next.view.worldMapName;
    delete next.view.worldMapNameCollectionId;
    delete next.view.worldMapNameEntityId;
    next.view.worldMapIncludeInWiki = false;
    next.view.activeWorldMapId = undefined;
    delete next.view.worldMapScale;
    delete next.view.worldMapFog;
    next.worldMapDocPins = [];
    next.worldMapLabelPins = [];
    delete next.worldMapTexts;
    return next;
  };

  // Archive the current map, then clear the live fields: back to the "New map" screen.
  const makeNewWorldMap = async () => {
    if (!project) return;
    const next = withMapPutAway(project);
    setProject(next);
    await saveProjectToSupabase(next);
  };

  // Archive the current map, then load a previously-saved one (with its pins).
  const loadWorldMap = async (id: Id) => {
    if (!project) return;
    const { worldMaps } = archiveActiveWorldMap(project);
    const entry = worldMaps.find((m) => m.id === id);
    const next: Project = structuredClone(project);
    next.worldMaps = worldMaps;
    if (entry) {
      next.view = next.view ?? {};
      next.view.worldMapImagePath = entry.imagePath;
      next.view.worldMapName = entry.name;
      next.view.worldMapNameCollectionId = entry.collectionId || undefined;
      next.view.worldMapNameEntityId = entry.entityId || undefined;
      next.view.worldMapIncludeInWiki = entry.includeInWiki ?? false;
      next.view.activeWorldMapId = id;
      if (entry.scale) next.view.worldMapScale = entry.scale;
      else delete next.view.worldMapScale;
      if (entry.fog) next.view.worldMapFog = structuredClone(entry.fog);
      else delete next.view.worldMapFog;
      next.worldMapDocPins = (entry.docPins ?? []).map((p) => ({ ...p }));
      next.worldMapLabelPins = (entry.labelPins ?? []).map((p) => ({ ...p }));
      if (entry.texts?.length) next.worldMapTexts = entry.texts.map((l) => ({ ...l }));
      else delete next.worldMapTexts;
    }
    setProject(next);
    await saveProjectToSupabase(next);
  };

  // Setup "Use existing record" → load that record's saved map (with pins) if one exists,
  // otherwise start a fresh map bound to that record.
  const selectOrCreateWorldMapForRecord = async (collectionId: Id, entityId: Id, name: string) => {
    if (!project) return;
    const { worldMaps } = archiveActiveWorldMap(project);
    const existing = worldMaps.find((m) => m.collectionId === collectionId && m.entityId === entityId);
    const next: Project = structuredClone(project);
    next.worldMaps = worldMaps;
    next.view = next.view ?? {};
    if (existing) {
      next.view.worldMapImagePath = existing.imagePath;
      next.view.worldMapName = existing.name || name;
      next.view.worldMapNameCollectionId = collectionId;
      next.view.worldMapNameEntityId = entityId;
      next.view.worldMapIncludeInWiki = existing.includeInWiki ?? false;
      next.view.activeWorldMapId = existing.id;
      if (existing.scale) next.view.worldMapScale = existing.scale;
      else delete next.view.worldMapScale;
      if (existing.fog) next.view.worldMapFog = structuredClone(existing.fog);
      else delete next.view.worldMapFog;
      next.worldMapDocPins = (existing.docPins ?? []).map((p) => ({ ...p }));
      next.worldMapLabelPins = (existing.labelPins ?? []).map((p) => ({ ...p }));
      if (existing.texts?.length) next.worldMapTexts = existing.texts.map((l) => ({ ...l }));
      else delete next.worldMapTexts;
    } else {
      delete next.view.worldMapImagePath;
      next.view.worldMapName = name;
      next.view.worldMapNameCollectionId = collectionId;
      next.view.worldMapNameEntityId = entityId;
      next.view.worldMapIncludeInWiki = false;
      next.view.activeWorldMapId = "wm_" + Date.now();
      delete next.view.worldMapScale;
      delete next.view.worldMapFog;
      next.worldMapDocPins = [];
      next.worldMapLabelPins = [];
      delete next.worldMapTexts;
    }
    setProject(next);
    await saveProjectToSupabase(next);
  };

  const clearWorldMapDocPins = async () => {
    if (!project) return;
    const next: Project = structuredClone(project);
    next.worldMapDocPins = [];
    setProject(next);
    await saveProjectToSupabase(next);
  };

  const clearWorldMapLabelPins = async () => {
    if (!project) return;
    const next: Project = structuredClone(project);
    next.worldMapLabelPins = [];
    setProject(next);
    await saveProjectToSupabase(next);
  };

  const setWorldMapName = (name: string, collectionId?: Id, entityId?: Id) => {
    setProject((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        view: {
          ...(prev.view ?? {}),
          worldMapName: name,
          worldMapNameCollectionId: collectionId,
          worldMapNameEntityId: entityId,
        },
      };
    });
  };

  const setWorldMapIncludeInWiki = (include: boolean) => {
    setProject((prev) => {
      if (!prev) return prev;
      return { ...prev, view: { ...(prev.view ?? {}), worldMapIncludeInWiki: include } };
    });
  };

  const addWorldMapDocPin = (docId: Id, x: number, y: number) => {
    trackFeature("map_doc_pin");
    setProject((prev) => {
      if (!prev) return prev;
      const pin = { id: `wmdoc_${Date.now()}` as Id, docId, x, y };
      return { ...prev, worldMapDocPins: [...(prev.worldMapDocPins ?? []), pin] };
    });
  };

  const updateWorldMapDocPinPos = (pinId: Id, x: number, y: number) => {
    setProject((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        worldMapDocPins: (prev.worldMapDocPins ?? []).map((p) =>
          p.id === pinId ? { ...p, x, y } : p
        ),
      };
    });
  };

  const removeWorldMapDocPin = (pinId: Id) => {
    setProject((prev) => {
      if (!prev) return prev;
      return { ...prev, worldMapDocPins: (prev.worldMapDocPins ?? []).filter((p) => p.id !== pinId) };
    });
  };

  const setWorldMapDocPinBorder = (pinId: Id, border: { x: number; y: number }[] | null) => {
    setProject((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        worldMapDocPins: (prev.worldMapDocPins ?? []).map((p) =>
          p.id === pinId ? { ...p, border: border && border.length >= 3 ? border : undefined } : p
        ),
      };
    });
  };

  // Marker icon / colour / private note for one pin (null clears back to the default).
  const setWorldMapPinStyle = (
    pinKind: "doc" | "label",
    pinId: Id,
    style: MapPinPatch
  ) => {
    const apply = <T extends { id: Id; icon?: string; color?: string; note?: string; secret?: boolean }>(p: T): T => {
      if (p.id !== pinId) return p;
      const next = { ...p };
      if (style.icon !== undefined) { if (style.icon) next.icon = style.icon; else delete next.icon; }
      if (style.color !== undefined) { if (style.color) next.color = style.color; else delete next.color; }
      if (style.note !== undefined) { const n = (style.note ?? "").trim(); if (n) next.note = n; else delete next.note; }
      if (style.secret !== undefined) { if (style.secret) next.secret = true; else delete next.secret; }
      return next;
    };
    setProject((prev) => {
      if (!prev) return prev;
      return pinKind === "doc"
        ? { ...prev, worldMapDocPins: (prev.worldMapDocPins ?? []).map(apply) }
        : { ...prev, worldMapLabelPins: (prev.worldMapLabelPins ?? []).map(apply) };
    });
  };

  // Scale of the open map for the measure tool (null removes it).
  const setWorldMapScale = (scale: MapScale | null) => {
    setProject((prev) => {
      if (!prev) return prev;
      const view = { ...(prev.view ?? {}) };
      if (scale && scale.distance > 0) {
        const travel = Array.isArray(scale.travel)
          ? scale.travel
              .filter((s) => s && typeof s.name === "string" && s.perDay > 0)
              .map((s) => ({ name: s.name, perDay: s.perDay }))
          : undefined;
        view.worldMapScale = { distance: scale.distance, unit: scale.unit, ...(travel ? { travel } : {}) };
      }
      else delete view.worldMapScale;
      return { ...prev, view };
    });
  };

  // Fog of war on the open map (null removes it, including every revealed area).
  const setWorldMapFog = (fog: MapFog | null) => {
    setProject((prev) => {
      if (!prev) return prev;
      const view = { ...(prev.view ?? {}) };
      if (fog) view.worldMapFog = { on: !!fog.on, reveals: (fog.reveals ?? []).filter((r) => r.points?.length >= 3) };
      else delete view.worldMapFog;
      return { ...prev, view };
    });
  };

  // Free text labels on the open map (sea names, regions, notes).
  const addWorldMapText = (label: MapTextLabel) => {
    trackFeature("map_text");
    setProject((prev) => {
      if (!prev) return prev;
      return { ...prev, worldMapTexts: [...(prev.worldMapTexts ?? []), label] };
    });
  };
  const updateWorldMapText = (label: MapTextLabel) => {
    setProject((prev) => {
      if (!prev) return prev;
      return { ...prev, worldMapTexts: (prev.worldMapTexts ?? []).map((l) => (l.id === label.id ? label : l)) };
    });
  };
  const removeWorldMapText = (id: Id) => {
    setProject((prev) => {
      if (!prev) return prev;
      return { ...prev, worldMapTexts: (prev.worldMapTexts ?? []).filter((l) => l.id !== id) };
    });
  };

  const addWorldMapLabelPin = (collectionId: Id, entityId: Id, x: number, y: number) => {
    trackFeature("map_record_pin");
    setProject((prev) => {
      if (!prev) return prev;
      const pin = { id: `wmlbl_${Date.now()}` as Id, collectionId, entityId, x, y };
      return { ...prev, worldMapLabelPins: [...(prev.worldMapLabelPins ?? []), pin] };
    });
  };

  const updateWorldMapLabelPinPos = (pinId: Id, x: number, y: number) => {
    setProject((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        worldMapLabelPins: (prev.worldMapLabelPins ?? []).map((p) =>
          p.id === pinId ? { ...p, x, y } : p
        ),
      };
    });
  };

  const setWorldMapLabelPinBorder = (pinId: Id, border: { x: number; y: number }[] | null) => {
    setProject((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        worldMapLabelPins: (prev.worldMapLabelPins ?? []).map((p) =>
          p.id === pinId ? { ...p, border: border && border.length >= 3 ? border : undefined } : p
        ),
      };
    });
  };

  const removeWorldMapLabelPin = (pinId: Id) => {
    setProject((prev) => {
      if (!prev) return prev;
      return { ...prev, worldMapLabelPins: (prev.worldMapLabelPins ?? []).filter((p) => p.id !== pinId) };
    });
  };

  const timelineBeatCount = project?.view?.timelineBeatCount;


  const insertBeatAfter = (afterBeat: number) => {
    setProject((prev) => {
      if (!prev) return prev;

      const assignedDocs = prev.documents.filter((d: any) => d.timelinePos != null);
      const maxDocPos = assignedDocs.reduce((m: number, d: any) => Math.max(m, d.timelinePos ?? 0), 0);
      const maxLabelPos = (prev.timelineLabels ?? []).reduce((m: number, l: any) => Math.max(m, l.position ?? 0), 0);
      const currentCount = prev.view?.timelineBeatCount ?? Math.max(5, Math.max(maxDocPos, maxLabelPos) + 1);
      const insertIndex = Math.max(0, Math.min(afterBeat + 1, currentCount));

      // Shift docs at/after insertIndex to the right by 1
      const documents = prev.documents.map((d: any) => {
        if (typeof d.timelinePos !== "number") return d;
        if (d.timelinePos >= insertIndex) return { ...d, timelinePos: d.timelinePos + 1 };
        return d;
      });

      // Shift labels at/after insertIndex
      const timelineLabels = (prev.timelineLabels ?? []).map((l: any) => {
        if (l.position >= insertIndex) return { ...l, position: l.position + 1 };
        return l;
      });

      // Shift section titles at/after insertIndex
      const sectionTitles: Record<number, string> = {};
      for (const [k, v] of Object.entries(prev.view?.timelineSectionTitles ?? {})) {
        const idx = Number(k);
        sectionTitles[idx >= insertIndex ? idx + 1 : idx] = v as string;
      }

      return {
        ...prev,
        documents,
        timelineLabels,
        view: { ...(prev.view ?? {}), timelineBeatCount: currentCount + 1, timelineSectionTitles: sectionTitles },
      };
    });
  };

  const removeBeatAt = (beat: number) => {
    setProject((prev) => {
      if (!prev) return prev;

      const assignedDocs = prev.documents.filter((d: any) => d.timelinePos != null);
      const maxDocPos = assignedDocs.reduce((m: number, d: any) => Math.max(m, d.timelinePos ?? 0), 0);
      const maxLabelPos = (prev.timelineLabels ?? []).reduce((m: number, l: any) => Math.max(m, l.position ?? 0), 0);
      const currentCount = prev.view?.timelineBeatCount ?? Math.max(5, Math.max(maxDocPos, maxLabelPos) + 1);
      if (currentCount <= 1) return prev;

      const removeIndex = Math.max(0, Math.min(beat, currentCount - 1));

      // Docs on removed beat become unassigned; docs after shift left
      const documents = prev.documents.map((d: any) => {
        if (typeof d.timelinePos !== "number") return d;

        if (d.timelinePos === removeIndex) {
          const { timelinePos: _omit, ...rest } = d;
          return rest;
        }
        if (d.timelinePos > removeIndex) return { ...d, timelinePos: d.timelinePos - 1 };
        return d;
      });

      // Labels on removed beat removed; labels after shift left
      const timelineLabels = (prev.timelineLabels ?? [])
        .filter((l: any) => l.position !== removeIndex)
        .map((l: any) => (l.position > removeIndex ? { ...l, position: l.position - 1 } : l));

      // Drop the removed section's title; shift later titles left
      const sectionTitles: Record<number, string> = {};
      for (const [k, v] of Object.entries(prev.view?.timelineSectionTitles ?? {})) {
        const idx = Number(k);
        if (idx === removeIndex) continue;
        sectionTitles[idx > removeIndex ? idx - 1 : idx] = v as string;
      }

      return {
        ...prev,
        documents,
        timelineLabels,
        view: { ...(prev.view ?? {}), timelineBeatCount: Math.max(1, currentCount - 1), timelineSectionTitles: sectionTitles },
      };
    });
  };

  const renameTimelineSection = (beat: number, title: string) => {
    setProject((prev) => {
      if (!prev) return prev;
      const titles = { ...(prev.view?.timelineSectionTitles ?? {}) };
      const t = title.trim();
      if (t) titles[beat] = t;
      else delete titles[beat];
      return { ...prev, view: { ...(prev.view ?? {}), timelineSectionTitles: titles } };
    });
  };

  /** =========================
   *  Timeline window bridge (desktop only)
   *  ========================= */
  const timelineBridgeRef = useRef<{
    state: () => Parameters<typeof emitTimelineState>[0];
    handlers: Record<string, (...args: any[]) => void>;
  }>(null as any);

  timelineBridgeRef.current = {
    state: () => ({
      documents: project?.documents ?? [],
      collections: project?.collections ?? [],
      labels: timelineLabels,
      beatCount: timelineBeatCount,
      covers: timelineCoverUrls,
      sectionTitles: project?.view?.timelineSectionTitles ?? {},
      style: timelineStyle,
      lineDocs: timelineLine.docs,
      linePins: timelineLine.pins,
    }),
    handlers: {
      insertBeat: (beat: number) => insertBeatAfter(beat),
      removeBeat: (beat: number) => removeBeatAt(beat),
      moveDoc: (docId: Id, position: number) => moveDocOnTimeline(docId, position),
      openDoc: (docId: Id) => setActiveDocId(docId),
      addEntityLabel: (position: number, collectionId: Id, entityId: Id) =>
        addTimelineEntityLabel(position, collectionId, entityId),
      deleteLabel: (labelId: Id) => deleteTimelineLabel(labelId),
      uploadCover: (beat: number, fileName: string, base64: string) => {
        const bytes = atob(base64);
        const arr = new Uint8Array(bytes.length);
        for (let i = 0; i < bytes.length; i++) arr[i] = bytes.charCodeAt(i);
        uploadTimelineCover(beat, new File([arr], fileName));
      },
      removeCover: (beat: number) => removeTimelineCover(beat),
      renameSection: (beat: number, title: string) => renameTimelineSection(beat, title),
      selectEntity: (collectionId: Id, entityId: Id) => openEntityInCollection(collectionId, entityId),
      setStyle: (s: "section" | "line") => setTimelineStyle(s),
      addLineDoc: (docId: Id, start: number, order?: number) => addTimelineLineDoc(docId, start, order),
      updateLineDoc: (docId: Id, start: number, end?: number) => updateTimelineLineDoc(docId, start, end),
      removeLineDoc: (docId: Id) => removeTimelineLineDoc(docId),
      addLinePin: (collectionId: Id, entityId: Id, start: number, order?: number) => addTimelineLinePin(collectionId, entityId, start, order),
      updateLinePin: (id: Id, start: number, end?: number) => updateTimelineLinePin(id, start, end),
      removeLinePin: (id: Id) => removeTimelineLinePin(id),
      setLineOrder: (kind: "doc" | "pin", id: Id, order: number) => setTimelineLineOrder(kind, id, order),
    },
  };

  // Subscribe to mutations + state requests from the timeline window (once).
  // `cancelled` guards StrictMode's double-mount so the listener isn't registered twice.
  useEffect(() => {
    if (!isDesktop) return;
    let cancelled = false;
    let unlistenMut: (() => void) | undefined;
    let unlistenReq: (() => void) | undefined;
    (async () => {
      const fnMut = await onTimelineMutation((m: any) => {
        const h = timelineBridgeRef.current.handlers;
        switch (m.kind) {
          case "insertBeat": h.insertBeat(m.beat); break;
          case "removeBeat": h.removeBeat(m.beat); break;
          case "moveDoc": h.moveDoc(m.docId, m.position); break;
          case "openDoc": h.openDoc(m.docId); break;
          case "addEntityLabel": h.addEntityLabel(m.position, m.collectionId, m.entityId); break;
          case "deleteLabel": h.deleteLabel(m.labelId); break;
          case "uploadCover": h.uploadCover(m.beat, m.fileName, m.base64); break;
          case "removeCover": h.removeCover(m.beat); break;
          case "renameSection": h.renameSection(m.beat, m.title); break;
          case "selectEntity": h.selectEntity(m.collectionId, m.entityId); break;
          case "setStyle": h.setStyle(m.style); break;
          case "addLineDoc": h.addLineDoc(m.docId, m.start, m.order); break;
          case "updateLineDoc": h.updateLineDoc(m.docId, m.start, m.end); break;
          case "removeLineDoc": h.removeLineDoc(m.docId); break;
          case "addLinePin": h.addLinePin(m.collectionId, m.entityId, m.start, m.order); break;
          case "updateLinePin": h.updateLinePin(m.id, m.start, m.end); break;
          case "removeLinePin": h.removeLinePin(m.id); break;
          case "setLineOrder": h.setLineOrder(m.itemKind, m.id, m.order); break;
        }
      });
      if (cancelled) { fnMut(); } else { unlistenMut = fnMut; }

      const fnReq = await onTimelineStateRequest(() => {
        emitTimelineState(timelineBridgeRef.current.state());
      });
      if (cancelled) { fnReq(); } else { unlistenReq = fnReq; }
    })();
    return () => { cancelled = true; unlistenMut?.(); unlistenReq?.(); };
  }, []);

  // Push state to the timeline window whenever the relevant slice changes
  useEffect(() => {
    if (!isDesktop) return;
    emitTimelineState(timelineBridgeRef.current.state());
  }, [project?.documents, project?.collections, timelineLabels, timelineBeatCount, timelineCoverUrls, project?.view?.timelineSectionTitles, timelineStyle, project?.timelineLine]);

  /** =========================
   *  World map window bridge (desktop only)
   *  ========================= */
  const worldMapBridgeRef = useRef<{
    state: () => Parameters<typeof emitWorldMapState>[0];
    handlers: Record<string, (...args: any[]) => void>;
  }>(null as any);

  worldMapBridgeRef.current = {
    state: () => {
      const { worldMaps: wmList, activeId: wmActiveId } = project
        ? archiveActiveWorldMap(project)
        : { worldMaps: [] as WorldMapEntry[], activeId: "" };
      return {
        imageUrl: worldMapImageUrl,
        worldName: project?.view?.worldMapName ?? "",
        worldNameCollectionId: project?.view?.worldMapNameCollectionId,
        worldNameEntityId: project?.view?.worldMapNameEntityId,
        includeInWiki: project?.view?.worldMapIncludeInWiki ?? false,
        wikiOption: !!wikiReach || !!project?.view?.worldMapIncludeInWiki,
        docPins: (project?.worldMapDocPins ?? []) as WorldMapDocPin[],
        labelPins: (project?.worldMapLabelPins ?? []) as WorldMapLabelPin[],
        documents: project?.documents ?? [],
        collections: project?.collections ?? [],
        savedMaps: wmList.map((m) => ({ id: m.id, name: m.name, hasImage: !!m.imagePath, collectionId: m.collectionId, entityId: m.entityId })),
        activeMapId: wmActiveId,
        scale: project?.view?.worldMapScale ?? null,
        fog: project?.view?.worldMapFog ?? null,
        texts: (project?.worldMapTexts ?? []) as MapTextLabel[],
        saveMessage,
      };
    },
    handlers: {
      uploadImage: (fileName: string, base64: string, nameCtx?: WorldNameCtx) => {
        const bytes = atob(base64);
        const arr = new Uint8Array(bytes.length);
        for (let i = 0; i < bytes.length; i++) arr[i] = bytes.charCodeAt(i);
        uploadWorldMapImage(new File([arr], fileName), nameCtx);
      },
      setImagePath: (path: string) => setWorldMapImageFromAsset(path),
      removeImage: () => removeWorldMapImage(),
      makeNewMap: () => makeNewWorldMap(),
      loadMap: (id: Id) => loadWorldMap(id),
      selectRecord: (collectionId: Id, entityId: Id, name: string) => selectOrCreateWorldMapForRecord(collectionId, entityId, name),
      clearDocPins: () => clearWorldMapDocPins(),
      clearLabelPins: () => clearWorldMapLabelPins(),
      setWorldName: (name: string, collectionId?: Id, entityId?: Id) => setWorldMapName(name, collectionId, entityId),
      setIncludeInWiki: (include: boolean) => setWorldMapIncludeInWiki(include),
      addDocPin: (docId: Id, x: number, y: number) => addWorldMapDocPin(docId, x, y),
      moveDocPin: (pinId: Id, x: number, y: number) => updateWorldMapDocPinPos(pinId, x, y),
      removeDocPin: (pinId: Id) => removeWorldMapDocPin(pinId),
      addLabelPin: (collectionId: Id, entityId: Id, x: number, y: number) => addWorldMapLabelPin(collectionId, entityId, x, y),
      moveLabelPin: (pinId: Id, x: number, y: number) => updateWorldMapLabelPinPos(pinId, x, y),
      removeLabelPin: (pinId: Id) => removeWorldMapLabelPin(pinId),
      setDocPinBorder: (pinId: Id, border: { x: number; y: number }[] | null) => setWorldMapDocPinBorder(pinId, border),
      setLabelPinBorder: (pinId: Id, border: { x: number; y: number }[] | null) => setWorldMapLabelPinBorder(pinId, border),
      setPinStyle: (pinKind: "doc" | "label", pinId: Id, style: MapPinPatch) => setWorldMapPinStyle(pinKind, pinId, style),
      setScale: (scale: MapScale | null) => setWorldMapScale(scale),
      setFog: (fog: MapFog | null) => setWorldMapFog(fog),
      addText: (label: MapTextLabel) => addWorldMapText(label),
      updateText: (label: MapTextLabel) => updateWorldMapText(label),
      removeText: (id: Id) => removeWorldMapText(id),
      openDoc: (docId: Id) => setActiveDocId(docId),
      openRecord: (collectionId: Id, entityId: Id) => openRecordPage(collectionId, entityId),
      save: () => saveProjectToSupabase(),
    },
  };

  // Subscribe to world map mutations + state requests (once)
  useEffect(() => {
    if (!isDesktop) return;
    // `cancelled` guards against StrictMode's mount→unmount→mount: if the cleanup runs
    // before these async subscriptions resolve, we must unlisten the moment they do,
    // otherwise the listener stays registered twice and every mutation fires twice
    // (which placed duplicate pins).
    let cancelled = false;
    let unlistenMut: (() => void) | undefined;
    let unlistenReq: (() => void) | undefined;
    (async () => {
      const fnMut = await onWorldMapMutation((m: any) => {
        const h = worldMapBridgeRef.current.handlers;
        switch (m.kind) {
          case "uploadImage": h.uploadImage(m.fileName, m.base64, m.nameCtx); break;
          case "setImagePath": h.setImagePath(m.path); break;
          case "removeImage": h.removeImage(); break;
          case "makeNewMap": h.makeNewMap(); break;
          case "loadMap": h.loadMap(m.id); break;
          case "selectRecord": h.selectRecord(m.collectionId, m.entityId, m.name); break;
          case "clearDocPins": h.clearDocPins(); break;
          case "clearLabelPins": h.clearLabelPins(); break;
          case "setWorldName": h.setWorldName(m.name, m.collectionId, m.entityId); break;
          case "setIncludeInWiki": h.setIncludeInWiki(m.include); break;
          case "addDocPin": h.addDocPin(m.docId, m.x, m.y); break;
          case "moveDocPin": h.moveDocPin(m.pinId, m.x, m.y); break;
          case "removeDocPin": h.removeDocPin(m.pinId); break;
          case "addLabelPin": h.addLabelPin(m.collectionId, m.entityId, m.x, m.y); break;
          case "moveLabelPin": h.moveLabelPin(m.pinId, m.x, m.y); break;
          case "removeLabelPin": h.removeLabelPin(m.pinId); break;
          case "setDocPinBorder": h.setDocPinBorder(m.pinId, m.border); break;
          case "setLabelPinBorder": h.setLabelPinBorder(m.pinId, m.border); break;
          case "setPinStyle": h.setPinStyle(m.pinKind, m.pinId, m.style); break;
          case "setScale": h.setScale(m.scale); break;
          case "setFog": h.setFog(m.fog); break;
          case "addText": h.addText(m.label); break;
          case "updateText": h.updateText(m.label); break;
          case "removeText": h.removeText(m.id); break;
          case "openDoc": h.openDoc(m.docId); break;
          case "openRecord": h.openRecord(m.collectionId, m.entityId); break;
          case "save": h.save(); break;
        }
      });
      if (cancelled) { fnMut(); } else { unlistenMut = fnMut; }

      const fnReq = await onWorldMapStateRequest(() => {
        emitWorldMapState(worldMapBridgeRef.current.state());
      });
      if (cancelled) { fnReq(); } else { unlistenReq = fnReq; }
    })();
    return () => { cancelled = true; unlistenMut?.(); unlistenReq?.(); };
  }, []);

  // Push state to the world map window whenever the relevant slice changes
  useEffect(() => {
    if (!isDesktop) return;
    emitWorldMapState(worldMapBridgeRef.current.state());
  }, [
    project?.worldMapDocPins,
    project?.worldMapLabelPins,
    project?.worldMapTexts,
    project?.view?.worldMapName,
    project?.view?.worldMapImagePath,
    project?.view?.worldMapIncludeInWiki,
    project?.view?.activeWorldMapId,
    project?.view?.worldMapScale,
    project?.view?.worldMapFog,
    project?.worldMaps,
    project?.documents,
    project?.collections,
    worldMapImageUrl,
    saveMessage,
  ]);

  /** =========================
   *  Document content update with link-range tracking
   *  ========================= */
  const updateDocumentContent = (docId: Id, newContent: string) => {
    setProject((prev) => {
      if (!prev) return prev;

      const documents = prev.documents.map((doc) => {
        if (doc.id !== docId) return doc;

        const oldContent = doc.content;

        // Canonicalize newlines so indices are stable across save/load (Windows CRLF, etc.)
        const normalizedNewContent = normalizeNewlines(newContent);

        if (oldContent === normalizedNewContent) return doc;

        const oldLen = oldContent.length;
        const newLen = normalizedNewContent.length;

        let diffStart = 0;
        while (
          diffStart < oldLen &&
          diffStart < newLen &&
          oldContent[diffStart] === normalizedNewContent[diffStart]
        ) {
          diffStart++;
        }

        let oldEnd = oldLen;
        let newEnd = newLen;
        while (
          oldEnd > diffStart &&
          newEnd > diffStart &&
          oldContent[oldEnd - 1] === normalizedNewContent[newEnd - 1]
        ) {
          oldEnd--;
          newEnd--;
        }

        const removedCount = oldEnd - diffStart;
        const insertedCount = newEnd - diffStart;

        const delStart = diffStart;
        const delEnd = oldEnd;

        const mapIndexAfterDeletion = (idx: number): number => {
          if (removedCount <= 0) return idx;
          if (idx <= delStart) return idx;
          if (idx >= delEnd) return idx - removedCount;
          return delStart;
        };

        const adjustForInsertion = (start: number, end: number): { start: number; end: number } => {
          if (insertedCount <= 0) return { start, end };
          const p = diffStart;

          if (p <= start) return { start: start + insertedCount, end: end + insertedCount };
          if (p < end) return { start, end: end + insertedCount };
          return { start, end };
        };

        const adjustedLinks: EntityLink[] = [];
        for (const link of doc.entityLinks) {
          let s = mapIndexAfterDeletion(link.start);
          let e = mapIndexAfterDeletion(link.end);

          if (e <= s) continue;

          const afterIns = adjustForInsertion(s, e);
          s = afterIns.start;
          e = afterIns.end;

          if (e <= s) continue;
          adjustedLinks.push({ ...link, start: s, end: e });
        }

        return { ...doc, content: normalizedNewContent, entityLinks: adjustedLinks };
      });

      return { ...prev, documents };
    });
  };

  /** =========================
   *  Document rich content update (Lexical JSON)
   *  Keeps doc.content + link indices aligned with the text implied by richContent.
   *  ========================= */
  const updateDocumentRichContent = (docId: Id, richContent: string) => {
    setProject((prev) => {
      if (!prev) return prev;

      const documents = prev.documents.map((doc) => {
        if (doc.id !== docId) return doc;

        const oldText = normalizeNewlines(doc.content);

        // Derive the plain text exactly the way Lexical root.getTextContent() would.
        // This is critical for correct link offsets, especially around empty paragraphs.
        const derived = lexicalTextFromRichContent(richContent);
        const newText = derived != null ? normalizeNewlines(derived) : oldText;

        // Always store richContent
        let nextDoc: any = { ...doc, richContent };

        // If text didn’t change, keep content/links as-is.
        if (newText === oldText) {
          return nextDoc;
        }

        // Remap existing link ranges oldText -> newText (multi-change safe)
        const mapOldToNew = buildGreedyOldToNewIndexMap(oldText, newText);

        const adjustedLinks: EntityLink[] = [];
        for (const link of doc.entityLinks) {
          const s = mapOldIndex(link.start, mapOldToNew);
          const e = mapOldIndex(link.end, mapOldToNew);

          if (e > s) {
            adjustedLinks.push({ ...link, start: s, end: e });
          }
        }

        // Store updated plain text + remapped links
        nextDoc = { ...nextDoc, content: newText, entityLinks: adjustedLinks };
        return nextDoc;
      });

      return { ...prev, documents };
    });
  };

  /** =========================
   *  Linking logic
   *  ========================= */
  const handleHighlightClick = useCallback(
    (linkId: Id, anchorRect: DOMRect, ev?: MouseEvent) => {
      if (!project || !hasActiveEditor) return;

      const link = activeEditorLinks.find((l) => l.id === linkId);
      if (!link) return;
      // Alt+click a link chip: open its record beside the text.
      if (ev?.altKey) {
        besideAltAtRef.current = Date.now();
        closeLinkEditorRef.current();
        openBesideRef.current({ kind: "record", collectionId: link.collectionId, rowId: link.entityId });
        return;
      }

      // Reflect the link target in the table panel, but DON'T switch focus away from the
      // doc editor — otherwise (in focus mode) clicking a link hides the text you're editing
      // and the popover loses its anchor. We only update the active collection/row + scroll
      // it into view if the table is actually visible.
      setActiveCollectionId(link.collectionId);
      setActiveRowId(link.entityId);
      setAssetBrowserCol(null);
      if (showRightPanel) {
        setTimeout(() => {
          const el = document.querySelector(
            `[data-rowkey="${link.collectionId}:${link.entityId}"]`
          ) as HTMLElement | null;
          el?.scrollIntoView({ block: "nearest" });
        }, 50);
      }

      dismissedLinkIdRef.current = null;
      const text = activeEditorContent.slice(link.start, link.end);

      setLinkingSelection({ start: link.start, end: link.end, text });
      setLinkingCollectionId(link.collectionId);
      setLinkingEntityId(link.entityId);
      setEditingLinkId(link.id);
      setLinkingNotice(null);
      // Use the clicked element's own rect — accurate and synchronous
      setLinkPopoverAnchorRect({
        left: anchorRect.left,
        top: anchorRect.top,
        right: anchorRect.right,
        bottom: anchorRect.bottom,
        width: anchorRect.width,
        height: anchorRect.height,
      });

    },
    [project, activeDoc, showRecordPage, recordPageRow, showRightPanel]
  );

  // Keeps the link popover from disappearing when you click its controls (which can collapse editor selection).
  const linkUiInteractionBatonRef = useRef<number>(0);
  const dismissedLinkIdRef = useRef<Id | null>(null);

  const closeLinkEditor = useCallback(() => {
    setLinkingSelection(null);
    setEditingLinkId(null);
    setLinkingCollectionId("");
    setLinkingEntityId("");
    setLinkingNotice(null);

    setCaretLinkId(null);
    setLinkPopoverAnchorRect(null);
  }, []);
  closeLinkEditorRef.current = closeLinkEditor;

  // Close link popover on Escape or clicking off the highlighted selection (and outside the popover)
  useEffect(() => {
    const popoverOpen = !!((linkingSelection || editingLink) && linkPopoverAnchorRect);
    if (!popoverOpen) return;

    const onKeyDown = (e: KeyboardEvent) => {
      // Don’t trigger while IME is composing (JP/CN input)
      if ((e as any).isComposing) return;

      if (e.key === "Escape") {
        e.preventDefault();
        // Keep a dismissed link card shut while the caret stays in that link.
        dismissedLinkIdRef.current = editingLinkId;
        closeLinkEditor();
        return;
      }

      // Backspace/Delete should also dismiss the popover (let the editor handle the actual delete)
      if (e.key === "Backspace" || e.key === "Delete") {
        closeLinkEditor();
      }
    };

    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;

      // Click inside the popover (or the record picker) should NOT close it
      if (target.closest(".linkPopover") || target.closest("[data-slash-menu='1']")) return;

      // If the user clicks INSIDE the currently highlighted selection, keep it open
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0) {
        const r = sel.getRangeAt(0);
        if (!r.collapsed) {
          const x = e.clientX;
          const y = e.clientY;

          // Some selections span multiple rects (wrapped lines), so test all rects.
          const rects = Array.from(r.getClientRects());
          for (const rect of rects) {
            if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) {
              return; // clicked "on" the highlighted text
            }
          }
        }
      }

      // Otherwise, click was "off" the highlighted text -> close the menu
      closeLinkEditor();
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("mousedown", onMouseDown);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("mousedown", onMouseDown);
    };
  }, [linkingSelection, editingLink, editingLinkId, linkPopoverAnchorRect, closeLinkEditor]);

  const handleEditorSelectionChange = (range: { start: number; end: number; text: string; anchorRect: AnchorRect | null } | null) => {
    if (!project || !hasActiveEditor) {
      closeLinkEditor();
      return;
    }

    if (!range) {
      // Don’t force-close here on caret collapse; caret-link listener will decide visibility.
      // But if we’re not on a linked span and not interacting with the popover, close.
      if (Date.now() - linkUiInteractionBatonRef.current < 300) return;

      if (!caretLinkId) {
        closeLinkEditor();
      }
      return;
    }

    // ✅ If the highlighted selection intersects ANY existing link (even partially),
    // do NOT open the link menu.
    const overlapsExistingLink = activeEditorLinks.some(
      (l) => !(range.end <= l.start || range.start >= l.end)
    );
    if (overlapsExistingLink) {
      closeLinkEditor();
      return;
    }

    // Selection-based linking (text is highlighted)
    setCaretLinkId(null);
    setLinkPopoverAnchorRect(range.anchorRect);

    setLinkingSelection({ start: range.start, end: range.end, text: range.text });
    setEditingLinkId(null);
    setLinkingCollectionId("");
    setLinkingEntityId("");
    setLinkingNotice(null);
  };

  const handleCaretLinkChange = useCallback(
    (payload: { linkId: Id | null; anchorRect: AnchorRect | null }) => {
      if (!project || !hasActiveEditor) return;

      // An Alt+click on a chip opens its record beside; don't open the link editor too.
      if (payload.linkId && Date.now() - besideAltAtRef.current < 600) return;
      if (payload.linkId !== dismissedLinkIdRef.current) dismissedLinkIdRef.current = null;
      else if (payload.linkId) return;
      setCaretLinkId(payload.linkId);
      setLinkPopoverAnchorRect(payload.anchorRect);

      // If caret is not on a link, close unless user currently has a real selection open.
      if (!payload.linkId) {
        if (Date.now() - linkUiInteractionBatonRef.current < 300) return;

        // If the user is actively selecting text to create a link, keep it open.
        if (linkingSelection && !editingLinkId) return;

        closeLinkEditor();
        return;
      }

      const link = activeEditorLinks.find((l) => l.id === payload.linkId);
      if (!link) return;

      const text = activeEditorContent.slice(link.start, link.end);

      setLinkingSelection({ start: link.start, end: link.end, text });
      setLinkingCollectionId(link.collectionId);
      setLinkingEntityId(link.entityId);
      setEditingLinkId(link.id);
      setLinkingNotice(null);
    },
    [project, activeDoc, showRecordPage, recordPageRow, linkingSelection, editingLinkId]
  );

  // Replace a document's derived link index (chips report their offsets up here).
  const updateDocumentLinks = (docId: Id, links: EntityLink[]) => {
    setProject((prev) => {
      if (!prev) return prev;
      let changed = false;
      const documents = prev.documents.map((d) => {
        if (d.id !== docId) return d;
        const norm = links.map((l) => ({ ...l, docId }));
        if (JSON.stringify(norm) === JSON.stringify(d.entityLinks)) return d;
        changed = true;
        return { ...d, entityLinks: norm };
      });
      return changed ? { ...prev, documents } : prev;
    });
  };

  // ── Record "as a page" ──────────────────────────────────────────────────────
  const openRecordPage = (collectionId: Id, rowId: Id) => {
    trackFeature("record_page");
    if (focusOtherPageIfShowing({ collectionId, rowId })) return;
    pageIntoFocusedPane({ collectionId, rowId });
    setRecordPage({ collectionId, rowId });
    setActiveCollectionId(collectionId);
    setFocusView("doc"); // ensure the primary editor slot is visible (no-op in dual)
    // Move the sidebar highlight to the record's table so a previously-open document
    // no longer appears selected while the record page is what's actually showing.
    setTreeSelection(new Set(["colitem:" + collectionId]));
    treeAnchorRef.current = "colitem:" + collectionId;
    closeLinkEditor();
  };
  const openAssetBrowser = (collectionId: Id) => {
    trackFeature("asset_browser");
    if (focusOtherDataIfShowing({ collectionId, assets: true })) return;
    setRecordPage(null);
    setActiveCollectionId(collectionId);
    setAssetBrowserCol(collectionId);
    setFocusView("collection");
    setTreeSelection(new Set(["colitem:" + collectionId]));
    treeAnchorRef.current = "colitem:" + collectionId;
  };
  const closeRecordPage = () => {
    // With one pane, return to the table the record came from (not an empty doc slot).
    if (!splitRef.current) {
      if (recordPage) setActiveCollectionId(recordPage.collectionId);
      setFocusView("collection");
    }
    setRecordPage(null);
    closeLinkEditor();
  };

  // ── Open beside ─────────────────────────────────────────────────────────────
  // Already open in the second page pane? Then just focus that pane.
  // Open beside: a page (document / record) picked while a table, condition or tool
  // pane has focus replaces that pane, like any other pick. The page that was showing
  // in the other pane stays there as the second page.
  const pageIntoFocusedPane = (ref: PageRef) => {
    const s = splitRef.current;
    if (!s) return;
    const kinds: PaneKind[] = [s.a, s.b];
    const f = s.focus;
    const o = (1 - f) as 0 | 1;
    if (kinds[f] === "page" || kinds[f] === "page2" || kinds[o] !== "page") return;
    const prev = activePageRef.current;
    if (!prev || samePageRef(prev, ref)) return;
    if (kinds[f] === "tool") setDualTool(null);
    commitOtherPage(prev);
    kinds[o] = "page2";
    kinds[f] = "page";
    closeLinkEditor();
    commitSplit({ a: kinds[0], b: kinds[1], focus: f });
  };
  const focusOtherPageIfShowing = (ref: PageRef): boolean => {
    const s = splitRef.current;
    if (!s || !samePageRef(otherPageRef.current, ref)) return false;
    focusPane(s.a === "page2" ? 0 : 1);
    return true;
  };
  const focusOtherDataIfShowing = (ref: DataRef): boolean => {
    const s = splitRef.current;
    if (!s || (s.a !== "data2" && s.b !== "data2") || !sameDataRef(otherDataRef.current, ref)) return false;
    focusPane(s.a === "data2" ? 0 : 1);
    return true;
  };
  focusOtherDataRef.current = focusOtherDataIfShowing;
  // Clicking into a pane focuses it (sidebar clicks then go there); clicking into the
  // second page makes it the active page, so the link tools follow the cursor.
  const focusPane = (i: 0 | 1) => {
    const s = splitRef.current;
    if (!s) return;
    const kinds: PaneKind[] = [s.a, s.b];
    if (kinds[i] === "page2") {
      const cur = activePageRef.current;
      const o = otherPageRef.current;
      if (o) setActivePage(o);
      commitOtherPage(cur);
      kinds[i] = "page";
      kinds[1 - i] = "page2";
      closeLinkEditor();
      commitSplit({ a: kinds[0], b: kinds[1], focus: i });
      return;
    }
    if (kinds[i] === "data2") {
      const cur = activeDataRef.current;
      const o = otherDataRef.current;
      if (o) setActiveData(o);
      commitOtherData(cur);
      focusViewRef.current = dataViewRef.current;
      setFocusViewRaw(dataViewRef.current);
      kinds[i] = "data";
      kinds[1 - i] = "data2";
      commitSplit({ a: kinds[0], b: kinds[1], focus: i });
      return;
    }
    if (s.focus !== i) commitSplit({ ...s, focus: i });
  };
  // Close pane i; the other pane fills the space again.
  const closePane = (i: 0 | 1, reopenTool = true) => {
    const s = splitRef.current;
    if (!s) return;
    const kinds: PaneKind[] = [s.a, s.b];
    const gone = kinds[i];
    const keep = kinds[1 - i];
    if (keep === "page2") promoteOtherPage();
    else commitOtherPage(null);
    if (keep === "data2") promoteOtherData();
    else commitOtherData(null);
    if (keep === "tool" && reopenTool && !isDesktop) {
      // A tool can't be the only pane: it goes back to its usual place.
      if (dualTool === "worldmap") setWorldMapOpen(true);
      else if (dualTool === "timeline") setTimelineVisible(true);
    }
    if (gone === "tool" || keep === "tool") setDualTool(null);
    commitSplit(null);
    const main = keep === "data" || keep === "data2" ? dataViewRef.current : keep === "tool" ? (gone === "data" ? dataViewRef.current : "doc") : "doc";
    focusViewRef.current = main;
    setFocusViewRaw(main);
  };
  const closeToolPane = () => {
    const s = splitRef.current;
    if (!s) { setDualTool(null); return; }
    closePane(s.a === "tool" ? 0 : 1, false);
  };
  const swapPanes = () => {
    const s = splitRef.current;
    if (!s) return;
    commitSplit({ a: s.b, b: s.a, focus: (1 - s.focus) as 0 | 1 });
  };
  // Open something in the second pane, next to what has focus.
  const openBeside = (tg: BesideTarget) => {
    if (!project) return;
    trackFeature("open_beside", { what: tg.kind });
    if (tg.kind === "tool" && isDesktop) {
      // The desktop app keeps the Timeline and World map in their own windows.
      if (tg.tool === "timeline") openTimelineWindow(); else openWorldMapWindow();
      return;
    }
    const ref: PageRef | null =
      tg.kind === "doc" ? { docId: tg.id } : tg.kind === "record" ? { collectionId: tg.collectionId, rowId: tg.rowId } : null;
    const data: DataRef | null =
      tg.kind === "table" ? { collectionId: tg.id, assets: !!tg.assets } : tg.kind === "condition" ? { datasetId: tg.id } : null;
    const s = splitRef.current;
    if (!s) {
      const main: PaneKind = focusViewRef.current === "doc" ? "page" : "data";
      if (ref) {
        if (main === "page") {
          if (samePageRef(activePageRef.current, ref)) return;
          commitOtherPage(ref);
          commitSplit({ a: "page", b: "page2", focus: 0 });
        } else {
          setActivePage(ref);
          commitSplit({ a: "data", b: "page", focus: 0 });
        }
      } else if (tg.kind === "tool") {
        if (tg.tool === "worldmap") setWorldMapOpen(false); else setTimelineVisible(false);
        setDualTool(tg.tool);
        commitSplit({ a: main, b: "tool", focus: 0 });
      } else if (data) {
        if (main === "page") {
          setActiveData(data);
          commitSplit({ a: "page", b: "data", focus: 0 });
        } else {
          if (sameDataRef(activeDataRef.current, data)) return;
          commitOtherData(data);
          commitSplit({ a: "data", b: "data2", focus: 0 });
        }
      }
      return;
    }
    const kinds: PaneKind[] = [s.a, s.b];
    const f = s.focus;
    const o = (1 - f) as 0 | 1;
    if (ref) {
      if (kinds[o] === "page2") {
        if (samePageRef(activePageRef.current, ref)) return;
        commitOtherPage(ref);
      } else if (kinds[o] === "page") {
        setActivePage(ref);
      } else if (kinds[f] === "page") {
        if (samePageRef(activePageRef.current, ref)) return;
        if (kinds[o] === "tool") setDualTool(null);
        commitOtherPage(ref);
        kinds[o] = "page2";
      } else {
        if (kinds[o] === "tool") setDualTool(null);
        if (kinds[o] === "data2") commitOtherData(null);
        setActivePage(ref);
        kinds[o] = "page";
      }
    } else if (tg.kind === "tool") {
      if (tg.tool === "worldmap") setWorldMapOpen(false); else setTimelineVisible(false);
      setDualTool(tg.tool);
      if (!kinds.includes("tool")) {
        if (kinds[o] === "page2") commitOtherPage(null);
        if (kinds[o] === "data2") commitOtherData(null);
        kinds[o] = "tool";
      }
    } else if (data) {
      // The focused pane keeps what it shows; the other one gets the new table / condition.
      const beside: PaneKind = kinds[f] === "data" ? "data2" : "data";
      if (beside === "data2") {
        if (sameDataRef(activeDataRef.current, data)) return;
        commitOtherData(data);
      } else {
        setActiveData(data);
      }
      if (kinds[o] === "page2") commitOtherPage(null);
      if (kinds[o] === "tool") setDualTool(null);
      kinds[o] = beside;
    }
    commitSplit({ a: kinds[0], b: kinds[1], focus: f });
  };
  openBesideRef.current = openBeside;
  closePaneRef.current = closePane;

  // Patch a single row (used by the page editor for properties + the rich description).
  const patchRow = (
    collectionId: Id,
    rowId: Id,
    patch: Partial<CollectionRow> & { values?: Record<string, string | number> }
  ) => {
    setProject((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        collections: prev.collections.map((c) =>
          c.id !== collectionId ? c : {
            ...c,
            rows: c.rows.map((r) =>
              r.id !== rowId ? r : { ...r, ...patch, values: patch.values ? { ...r.values, ...patch.values } : r.values }
            ),
          }
        ),
      };
    });
  };

  // Public wiki visibility of a property: for a whole column, or one record's cell
  // (undefined = follow the column). Defaults are dropped so the data stays small.
  const setColumnWikiVisibility = (collectionId: Id, fieldId: Id, vis: WikiFieldVisibility | undefined) => {
    setProject((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        collections: prev.collections.map((c) => {
          if (c.id !== collectionId) return c;
          return withColumnWikiVisibility(c, fieldId, vis);
        }),
      };
    });
  };
  const setCellWikiVisibility = (collectionId: Id, rowId: Id, fieldId: Id, vis: WikiFieldVisibility | undefined) => {
    setProject((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        collections: prev.collections.map((c) => c.id !== collectionId ? c : {
          ...c,
          rows: c.rows.map((r) => {
            if (r.id !== rowId) return r;
            const next = { ...(r.wikiCells ?? {}) };
            if (!vis) delete next[fieldId]; else next[fieldId] = vis;
            const { wikiCells: _drop, ...rest } = r;
            void _drop;
            return Object.keys(next).length ? { ...rest, wikiCells: next } : rest;
          }),
        }),
      };
    });
  };

  const updateRecordDescriptionLinks = (collectionId: Id, rowId: Id, links: EntityLink[]) => {
    setProject((prev) => {
      if (!prev) return prev;
      let changed = false;
      const collections = prev.collections.map((c) => {
        if (c.id !== collectionId) return c;
        return {
          ...c,
          rows: c.rows.map((r) => {
            if (r.id !== rowId) return r;
            const norm = links.map((l) => ({ ...l, docId: rowId }));
            if (JSON.stringify(norm) === JSON.stringify(r.descriptionLinks ?? [])) return r;
            changed = true;
            return { ...r, descriptionLinks: norm };
          }),
        };
      });
      return changed ? { ...prev, collections } : prev;
    });
  };

  const openReplaceModal = () => {
    setFileMenuOpen(false);
    setReplaceFind("");
    setReplaceWith("");
    setReplaceMatchCase(false);
    setReplaceScopeAll(true);
    setReplaceDocIds(project?.documents.map((d) => d.id) ?? []);
    setReplaceModalOpen(true);
  };

  // Replace plain text across documents. Linked text (chips) is never touched, even
  // when it matches, so only normal prose changes.
  const runReplaceAcrossDocuments = async () => {
    if (!project || !replaceFind) return;
    const targetIds = replaceScopeAll
      ? new Set(project.documents.map((d) => d.id))
      : new Set(replaceDocIds);
    if (targetIds.size === 0) return;

    setReplaceBusy(true);
    try {
      let totalReplacements = 0;
      let docsChanged = 0;
      let recordsChanged = 0;
      const documents = project.documents.map((d) => {
        if (!targetIds.has(d.id)) return d;
        let res: ReturnType<typeof replaceTextInDoc> = null;
        try {
          res = replaceTextInDoc(d, replaceFind, replaceWith, replaceMatchCase);
        } catch {
          res = null;
        }
        if (!res) return d;
        totalReplacements += res.count;
        docsChanged += 1;
        return { ...d, richContent: res.richContent, content: res.content, entityLinks: res.entityLinks };
      });

      // Record descriptions are rich bodies just like documents. Run the same replace
      // over them (chips/linked text are skipped), but only in the "All" scope since
      // records aren't part of the document selection. Linked text is never changed.
      const collections = replaceScopeAll
        ? project.collections.map((c) => {
            let touched = false;
            const rows = c.rows.map((r) => {
              const plain = String((r.values as any)?.description ?? "");
              if (!r.descriptionRich && !plain) return r;
              const shaped: any = { id: r.id, content: plain, richContent: r.descriptionRich, entityLinks: r.descriptionLinks ?? [] };
              let res: ReturnType<typeof replaceTextInDoc> = null;
              try {
                res = replaceTextInDoc(shaped, replaceFind, replaceWith, replaceMatchCase);
              } catch {
                res = null;
              }
              if (!res) return r;
              totalReplacements += res.count;
              recordsChanged += 1;
              touched = true;
              return { ...r, descriptionRich: res.richContent, descriptionLinks: res.entityLinks, values: { ...r.values, description: res.content } };
            });
            return touched ? { ...c, rows } : c;
          })
        : project.collections;

      if (totalReplacements === 0) {
        await appModal.alert(t("replace.noMatch"), { title: t("replace.nothing") });
        return;
      }

      setProject((prev) => (prev ? { ...prev, documents, collections } : prev));
      setReplaceModalOpen(false);
      const where = [
        docsChanged > 0 ? (docsChanged === 1 ? t("replace.doc1") : t("replace.docN").replace("{n}", String(docsChanged))) : null,
        recordsChanged > 0 ? (recordsChanged === 1 ? t("replace.rec1") : t("replace.recN").replace("{n}", String(recordsChanged))) : null,
      ].filter(Boolean).join(t("replace.and"));
      await appModal.alert(
        (totalReplacements === 1 ? t("replace.done1") : t("replace.doneN").replace("{n}", String(totalReplacements))).replace("{where}", where),
        { title: t("replace.doneTitle") }
      );
    } finally {
      setReplaceBusy(false);
    }
  };

  const newLinkId = () => `link_${Date.now()}_${Math.random().toString(16).slice(2)}`;

  // Slash-link: the typeahead already inserted the record's label as plain text at
  // [start,end]; wrap that span into a label chip. Links sync up via onLinksChange.
  const handleSlashLinkCreate = (payload: {
    newText: string;
    start: number;
    end: number;
    collectionId: Id;
    entityId: Id;
  }) => {
    if (!project || !hasActiveEditor) return;
    const label = labelResolver(payload.collectionId, payload.entityId) ?? payload.newText.slice(payload.start, payload.end);
    trackFirstLink();
    linkApiRef.current?.wrapRange(payload.start, payload.end, label, {
      linkId: newLinkId(),
      collectionId: payload.collectionId,
      entityId: payload.entityId,
      linkMode: "label",
      color: colorResolver(payload.collectionId),
    });
  };



  // Link / Ctrl+L on a selection, or "Change…" on a chip: open the record picker there.
  const openLinkPicker = (mode: "selection" | "change") => {
    if (!hasActiveEditor || !linkPopoverAnchorRect) return;
    const a = linkPopoverAnchorRect;
    if (mode === "change") {
      if (!editingLink) return;
      setLinkPicker({ anchor: { left: a.left, top: a.top, bottom: a.bottom }, start: editingLink.start, end: editingLink.end, text: activeEditorContent.slice(editingLink.start, editingLink.end), linkId: editingLink.id });
    } else {
      if (!linkingSelection || selectionOverlapsExistingLink) return;
      setLinkPicker({ anchor: { left: a.left, top: a.top, bottom: a.bottom }, ...linkingSelection });
    }
    trackFeature("link_picker", { action: mode });
  };
  const openLinkPickerRef = useRef(openLinkPicker);
  openLinkPickerRef.current = openLinkPicker;
  const requestLinkFromEditor = useCallback(() => openLinkPickerRef.current("selection"), []);
  const openRecordFromEditor = useCallback((collectionId: Id, rowId: Id) => {
    openBesideRef.current({ kind: "record", collectionId, rowId });
  }, []);

  // A record picked for the picker's selection / chip.
  const linkPickedRecord = (rec: PickerRecord, open: boolean) => {
    const lp = linkPicker;
    setLinkPicker(null);
    if (!lp) return;
    pushRecentLink(recKey(rec));
    const label = labelResolver(rec.collectionId, rec.entityId) ?? rec.label;
    const color = colorResolver(rec.collectionId) ?? rec.color;
    if (lp.linkId) {
      // Re-point a chip; it keeps the author's words unless it showed the old name.
      const existing = activeEditorLinks.find((l) => l.id === lp.linkId);
      const oldLabel = existing ? labelResolver(existing.collectionId, existing.entityId) : null;
      linkApiRef.current?.updateLink(lp.linkId, {
        collectionId: rec.collectionId,
        entityId: rec.entityId,
        label,
        color,
        relabel: !!label && oldLabel != null && lp.text === oldLabel,
      });
    } else {
      if (activeEditorLinks.some((l) => !(lp.end <= l.start || lp.start >= l.end))) return;
      const mode = label ? chipModeFor(lp.text, label, rec.displayId) : "text";
      trackFirstLink();
      linkApiRef.current?.wrapRange(lp.start, lp.end, mode === "label" ? label : lp.text, {
        linkId: newLinkId(),
        collectionId: rec.collectionId,
        entityId: rec.entityId,
        linkMode: mode,
        color,
      });
    }
    closeLinkEditor();
    if (open) openBesideRef.current({ kind: "record", collectionId: rec.collectionId, rowId: rec.entityId });
  };

  const unlinkCurrentLink = () => {
    if (!editingLinkId) return;
    linkApiRef.current?.unlink(editingLinkId);
    setLinkingSelection(null);
    setLinkingCollectionId("");
    setLinkingEntityId("");
    setEditingLinkId(null);
    setLinkingNotice(null);
  };

  /** =========================
   *  Export
   *  ========================= */
  const escapeDelimited = (v: string, delim: string) => {
    const s = String(v ?? "");
    const needs = s.includes('"') || s.includes("\n") || s.includes("\r") || s.includes(delim);
    const out = s.replace(/"/g, '""');
    return needs ? `"${out}"` : out;
  };

  const toDelimited = (rows: string[][], delim: string) =>
    rows.map((r) => r.map((c) => escapeDelimited(c, delim)).join(delim)).join("\n");

  const mdCell = (v: string) =>
    String(v ?? "")
      .replace(/\|/g, "\\|")
      .replace(/\r\n|\r|\n/g, "<br/>");

  const mdTable = (headers: string[], rows: string[][]) => {
    const head = `| ${headers.map(mdCell).join(" | ")} |`;
    const sep = `| ${headers.map(() => "---").join(" | ")} |`;
    const body = rows.map((r) => `| ${r.map(mdCell).join(" | ")} |`).join("\n");
    return [head, sep, body].filter(Boolean).join("\n");
  };

  const exportCollectionsZip = async (format: "csv" | "tsv" | "md", collectionIds?: Id[]) => {
    if (!project) return;
    trackFeature("export", { what: "tables", format });

    const { default: JSZip } = await import("jszip");
    const zip = new JSZip();
    const cols = collectionIds ? project.collections.filter((c) => collectionIds.includes(c.id)) : project.collections;

    for (const col of cols) {
      const header = col.schema.map((f) => String(f.label ?? f.id));
      const ids = col.schema.map((f) => f.id);

      const dataRows: string[][] = [];
      for (const row of col.rows) {
        dataRows.push(ids.map((id) => String((row.values as any)[id] ?? "")));
      }

      const baseName = sanitizeSegment(col.name) || sanitizeSegment(col.id) || "collection";

      if (format === "md") {
        const content = `# ${String(col.name ?? col.id)}\n\n${mdTable(header, dataRows)}\n`;
        zip.file(`${baseName}.md`, content);
      } else {
        const delim = format === "csv" ? "," : "\t";
        const rows: string[][] = [header, ...dataRows];
        const content = toDelimited(rows, delim);
        zip.file(`${baseName}.${format}`, content);
      }
    }

    const outBlob = await zip.generateAsync({ type: "blob" });
    downloadBlob(`${sanitizeSegment(project.name) || "project"}_collections_${format}.zip`, outBlob);
  };

  const rtfEscape = (s: string) =>
    String(s ?? "")
      .replace(/\\/g, "\\\\")
      .replace(/{/g, "\\{")
      .replace(/}/g, "\\}")
      .replace(/\r\n|\r|\n/g, "\\par\n");

  const exportDocumentsZip = async (format: "txt" | "doc" | "md", documentIds?: Id[]) => {
    if (!project) return;
    trackFeature("export", { what: "documents", format });

    const { default: JSZip } = await import("jszip");
    const zip = new JSZip();
    const docs = documentIds ? project.documents.filter((d) => documentIds.includes(d.id)) : project.documents;

    for (const doc of docs) {
      const base = sanitizeSegment(doc.title) || sanitizeSegment(doc.id) || "document";

      if (format === "txt") {
        zip.file(`${base}.txt`, doc.content ?? "");
      } else if (format === "md") {
        const body =
          richContentToMarkdown((doc as any).richContent, [], () => null) ??
          (doc.content ?? "");

        const md = `# ${String(doc.title ?? doc.id)}\n\n${body}\n`;
        zip.file(`${base}.md`, md);
      } else {
        const richRtf = lexicalRichContentToRTF((doc as any).richContent);
        const plainBody = rtfEscape(doc.content ?? "");

        const rtf =
          `{\\rtf1\\ansi\\deff0\n` +
          `{\\fonttbl{\\f0 Arial;}}\n` +
          `\\fs28\\b ${rtfEscape(String(doc.title ?? doc.id))}\\b0\\fs22\\par\n` +
          `${richRtf ?? plainBody}\\par\n` +
          `}`;
        zip.file(`${base}.doc`, rtf);
      }
    }

    const outBlob = await zip.generateAsync({ type: "blob" });
    downloadBlob(`${sanitizeSegment(project.name) || "project"}_documents_${format}.zip`, outBlob);
  };

  const exportCollections = async (format: "csv" | "tsv" | "json" | "md", collectionIds?: Id[]) => {
    if (!project) return;
    trackFeature("export", { what: "tables", format });

    const cols = collectionIds ? project.collections.filter((c) => collectionIds.includes(c.id)) : project.collections;

    if (format === "json") {
      downloadJson(`${sanitizeSegment(project.name) || "project"}_collections.json`, cols);
      return;
    }

    await exportCollectionsZip(format, collectionIds);
  };

  const exportDocuments = async (format: "txt" | "doc" | "json" | "md", documentIds?: Id[]) => {
    if (!project) return;
    trackFeature("export", { what: "documents", format });

    const docs = documentIds ? project.documents.filter((d) => documentIds.includes(d.id)) : project.documents;

    if (format === "json") {
      downloadJson(`${sanitizeSegment(project.name) || "project"}_documents.json`, docs);
      return;
    }

    await exportDocumentsZip(format, documentIds);
  };

  const exportDatasetsJson = (datasetIds: Id[]) => {
    if (!project) {
      appModal.alert(t("alert.noProject"), { title: t("alert.exportFailed") });
      return;
    }
    const chosen = getDatasets(project).filter((d) => datasetIds.includes(d.id));
    trackFeature("export", { what: "conditions", format: "json" });
    for (const ds of chosen) {
      const slug = sanitizeSegment(ds.name) || ds.id;
      downloadJson(`${slug}.json`, buildDatasetFile(project, ds));
    }
  };


  // Local edits that haven't been pushed to the linked web project yet. We compare
  // a hash of the current project to the hash stored at the last sync (persisted in
  // sync.json), so this survives app restarts.
  const projectHash = useMemo(() => {
    try { return project ? hashString(syncContentString(project)) : ""; } catch { return ""; }
  }, [project]);
  const localUnpushed = isDesktop && !!syncMeta?.syncedHash && projectHash !== syncMeta.syncedHash;
  // Is the wiki live? (top-bar pill, File menu, publish dialog; src/wiki/wikiStatus.ts)
  const wikiState = wikiStatus({
    desktop: isDesktop,
    published: !!wikiSettings?.published,
    hasRow: !!wikiRowId,
    linked: !!syncMeta,
    canCheck: !!wikiOwnerId && !isOffline,
    localUnpushed,
  });

  // ── Sync panel (pill + "Where this project lives") ──
  // Recent changes are per device and per project (localStorage).
  useEffect(() => {
    setSyncActivity(project?.id ? readActivity(localStorage, project.id) : []);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project?.id]);
  // Signed in from the panel's own form to turn sync on: once Pro is confirmed, turn it on.
  useEffect(() => {
    if (!turnOnAfterSignInRef.current || !syncSession || syncMeta) return;
    if (!syncIsPro) return; // the panel shows the upgrade line instead
    turnOnAfterSignInRef.current = false;
    void syncExistingToWeb({ skipConfirm: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [syncSession?.user?.id, syncIsPro, syncMeta]);
  useEffect(() => { if (!syncPanelOpen) turnOnAfterSignInRef.current = false; }, [syncPanelOpen]);

  const reviewItems = useMemo(() => openReviews(project), [project]);
  const syncState = syncPillState({
    linked: isDesktop ? !!syncMeta : true,
    syncing: syncBusy,
    reviewCount: reviewItems.length,
    offline: isOffline,
    signedIn: isDesktop ? !!syncSession && syncSession.user?.id === syncMeta?.accountId : true,
    pro: isDesktop ? syncIsPro : true,
    localUnpushed: isDesktop && localUnpushed,
    webNewer: isDesktop && webHasNewer,
  });
  const ENGINE_FORMAT_NAMES: Record<string, string> = { json: "JSON", csv: "CSV", godot: "Godot", unity: "Unity", rpgmaker: "RPG Maker", ink: "Ink", yarn: "Yarn", md: "Markdown" };
  const engineFormatNames = (() => {
    if (!project) return [];
    const f = resolveFormats(project.engineFormats);
    const names = [...f.data, ...f.dialogue, ...f.documents].map((x) => ENGINE_FORMAT_NAMES[x] ?? x);
    if (project.engineFormats?.rmDatabase && Object.keys(project.engineFormats.rmDatabase).length) names.push(t("sp.rmDatabase"));
    return names;
  })();
  // ── Open in two places ────────────────────────────────────────────────────────
  // The same project open in the desktop app and a browser, or in two tabs: the copy
  // opened (or picked with "Edit here instead") last edits; the others show its latest
  // saves read-only. Handing over saves first (desktop also pushes), so nothing is merged.
  const waitForIdleSync = async () => {
    for (let i = 0; i < 80 && (savingRef.current || autoSyncingRef.current); i++) {
      await new Promise((r) => window.setTimeout(r, 250));
    }
  };
  // Desktop: is the web copy newer than our last sync, right now?
  const webIsNewerNow = async (): Promise<boolean> => {
    const meta = autoSyncStateRef.current.meta;
    if (!isDesktop || !meta) return false;
    try {
      const { data } = await supabase.from("projects").select("updated_at").eq("id", meta.webProjectId).maybeSingle();
      const webTs = data?.updated_at ? new Date(data.updated_at as string).getTime() : 0;
      const localTs = meta.lastSyncedAt ? new Date(meta.lastSyncedAt).getTime() : 0;
      // lastSyncedAt is the server's own updated_at from our last sync, so no tolerance.
      return webTs > localTs;
    } catch { return false; }
  };
  // Desktop: push now (even with auto-sync off) so the copy taking over gets everything.
  const handoverPush = async () => {
    const s = autoSyncStateRef.current;
    if (!isDesktop || !s.pro || !s.meta || s.offline || s.meta.accountId !== s.accountId) return;
    if (autoSyncTimerRef.current != null) { window.clearTimeout(autoSyncTimerRef.current); autoSyncTimerRef.current = null; }
    await waitForIdleSync();
    if (!hasUnsyncedLocal(projectRef.current, s.meta)) return;
    autoSyncingRef.current = true;
    try {
      await withSyncBusy(async () => {
        const res = await syncPushToWeb(s.meta!.webProjectId, s.meta!.accountId, { incremental: true });
        await stampSynced(s.meta!.webProjectId, s.meta!.accountId, res.project, undefined, res.assetPaths, res.updatedAt, res.webProject);
        void syncPublishedWikiSnapshot(res.webProject);
        logActivity({ source: "you", key: "act.pushed" });
      });
    } catch (e) {
      console.warn("push before handing over failed", e);
      checkWebNewer();
    } finally {
      autoSyncingRef.current = false;
    }
  };
  const realtimeClient = String(import.meta.env.VITE_SUPABASE_URL ?? "").includes(".test") ? null : supabase;
  const openHereKey = isDesktop
    ? (syncMeta && syncSession?.user?.id === syncMeta.accountId ? `${syncMeta.accountId}:${syncMeta.webProjectId}` : null)
    : (userId && projectRowId ? `${userId}:${projectRowId}` : null);
  const openHere = useOpenHere(openHereKey, isDesktop ? "desktop" : "web", {
    onRelease: async () => {
      if (autoSaveTimerRef.current != null) { window.clearTimeout(autoSaveTimerRef.current); autoSaveTimerRef.current = null; }
      pendingAutoSaveRef.current = false;
      await waitForIdleSync();
      if (dirtyRef.current) await saveProjectToSupabase();
      if (isDesktop) await handoverPush();
    },
    onTakeOver: async () => {
      await waitForIdleSync();
      if (isDesktop) {
        if (await webIsNewerNow()) await doAutoPull({ force: true });
      } else {
        await checkOutsideEdit({ replace: true });
      }
    },
    onSaved: () => {
      if (!viewOnlyRef.current) return;
      if (isDesktop) void webIsNewerNow().then((newer) => { if (newer) void doAutoPull({ force: true }); });
      else void checkOutsideEdit({ replace: true });
    },
  }, realtimeClient);
  openHereRef.current = openHere;
  const viewOnly = !!openHereKey && (!openHere.editing || openHere.takingOver);
  viewOnlyRef.current = viewOnly;
  const [roNudge, setRoNudge] = useState(0);
  // Read-only: typing, pasting and dropping into the project are stopped (the bar flashes
  // instead). Search, menus, dialogs and the sync panel keep working.
  useEffect(() => {
    document.body.classList.toggle("rpgst-view-only", viewOnly);
    if (!viewOnly) return;
    const allowed = (el: EventTarget | null) => el instanceof Element && !!el.closest("[data-ro-allow], [role=dialog]");
    const editable = (el: EventTarget | null) =>
      el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
    const block = (e: Event) => {
      if (allowed(e.target)) return;
      e.preventDefault();
      e.stopPropagation();
      setRoNudge((n) => n + 1);
    };
    const onInput = (e: Event) => { if (editable(e.target) || (e.target instanceof Node && (e.target as HTMLElement).parentElement?.isContentEditable)) block(e); };
    const onKey = (e: KeyboardEvent) => {
      if (!editable(e.target) || allowed(e.target)) return;
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      if (["enter", "backspace", "delete"].includes(k) || (mod && ["z", "y", "b", "i", "u", "x", "v", "l"].includes(k))) block(e);
    };
    const onDrop = (e: DragEvent) => { if (!allowed(e.target)) block(e); };
    document.addEventListener("beforeinput", onInput, true);
    document.addEventListener("paste", onInput, true);
    document.addEventListener("cut", onInput, true);
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("drop", onDrop, true);
    return () => {
      document.body.classList.remove("rpgst-view-only");
      document.removeEventListener("beforeinput", onInput, true);
      document.removeEventListener("paste", onInput, true);
      document.removeEventListener("cut", onInput, true);
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("drop", onDrop, true);
    };
  }, [viewOnly]);
  const elsewhereNode = openHereKey && (viewOnly || openHere.takingOver) ? (
    <OpenHereBar editor={openHere.editor} takingOver={openHere.takingOver} nudge={roNudge} onClaim={openHere.claim} />
  ) : null;
  const elsewherePill = openHere.peers.length
    ? { viewing: !openHere.editing, place: placeName(openHere.editor ?? openHere.peers[openHere.peers.length - 1], t) }
    : null;
  const elsewhereOpenNow = openHere.peers.length ? (
    <OpenNowLines
      where={isDesktop ? "desktop" : "web"}
      editing={openHere.editing}
      peers={openHere.peers}
      editorSid={openHere.editing ? null : editingSid(openHere.peers)}
    />
  ) : null;

  // Web: the pill shows only for projects that are also on the desktop app, or with
  // something to review (an AI assistant's edit kept twice).
  // Offline it always shows (web too), so there's one place that says so and what still works.
  const showSyncPill = isDesktop ? !!project : !!project && (isOffline || openHere.peers.length > 0 || (!isGuest && (!!project.desktopSync?.at || reviewItems.length > 0)));
  const syncPanelNode = showSyncPill && project ? (
    <SyncPanel
      platform={isDesktop ? "desktop" : "web"}
      state={syncState}
      linked={isDesktop ? !!syncMeta : true}
      progress={null}
      lastSyncedAt={syncMeta?.lastSyncedAt ?? null}
      reviewCount={reviewItems.length}
      activity={syncActivity}
      open={syncPanelOpen}
      onOpenChange={setSyncPanelOpen}
      onReview={() => { setSyncPanelOpen(false); setReviewOpen(true); }}
      folderPath={getVaultPath() ?? undefined}
      savedAt={lastSavedAt}
      autoSync={autoSyncOnSave}
      onToggleAutoSync={() => nativeMenuActions.autoSync()}
      engineFormats={engineFormatNames}
      onEngineSettings={() => { setSyncPanelOpen(false); setEngineFilesOpen(true); }}
      aiLast={syncActivity.find((a) => a.source === "ai") ?? null}
      onSyncNow={() => void syncNow()}
      onOtherWays={async () => { setSyncPanelOpen(false); setSyncWays(await syncWaysInfo()); }}
      onRestore={() => { setSyncPanelOpen(false); void restoreBackup(); }}
      onOpenWeb={() => void platform.openExternal("https://app.rpgstorytoolkit.com")}
      signedInEmail={syncSession?.user?.email ?? null}
      isPro={syncIsPro}
      onSignIn={async (email, password) => {
        if (!syncMeta) turnOnAfterSignInRef.current = true;
        const err = await panelSignIn(email, password);
        if (err) turnOnAfterSignInRef.current = false;
        return err;
      }}
      onTurnOn={() => void syncExistingToWeb({ skipConfirm: true })}
      onUpgrade={() => void platform.openExternal("https://app.rpgstorytoolkit.com/?upgrade=1")}
      onCreateAccount={() => void platform.openExternal("https://app.rpgstorytoolkit.com/?auth=signup")}
      desktopAt={project.desktopSync?.at ?? null}
      desktopFolder={project.desktopSync?.folder ?? null}
      unsaved={isDirty}
      webSavedLabel={isOffline && isDirty ? t("sp.offlineUnsaved") : lastSavedAt ? t("sp.savedAt").replace("{time}", new Date(lastSavedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })) : t("sp.webSavedAuto")}
      onGetDesktop={() => void platform.openExternal("https://rpgstorytoolkit.com/#download")}
      elsewhere={elsewherePill}
      openNow={elsewhereOpenNow}
    />
  ) : null;
  const syncOverlaysNode = (
    <>
      <SyncToast toast={syncToast} onClose={() => setSyncToast(null)} onReview={() => setReviewOpen(true)} />
      {syncWays !== null && (
        <SyncWaysDialog
          info={syncWays}
          onClose={() => setSyncWays(null)}
          onChoose={(w) => { setSyncWays(null); void syncNow(w); }}
        />
      )}
      {reviewOpen && project && reviewItems.length > 0 && (
        <SyncReview
          project={project}
          items={reviewItems}
          platform={isDesktop ? "desktop" : "web"}
          onClose={() => setReviewOpen(false)}
          onResolve={(itemId, choice: ReviewChoice) => {
            const it = reviewItems.find((r) => r.id === itemId);
            setProject((p) => (p ? resolveReview(p, itemId, choice) : p));
            setIsDirty(true);
            if (it) logActivity({ source: "you", key: choice === "both" ? "act.reviewBoth" : "act.reviewed", item: it.name });
          }}
        />
      )}
    </>
  );

  /** =========================
   *  Render
   *  ========================= */
  // Shared desktop sign-in modal (used by both the launcher and the in-app UI).
  const closeSignInModal = () => { setSignInModalOpen(false); setSignInContext("default"); };
  const signInModalNode = signInModalOpen ? (
    <Modal
      onClose={closeSignInModal}
      width={400}
      title={t("profile.signInToSync")}
      footer={
        <>
          <span style={{ flex: 1 }} />
          <button type="button" className="mdl-btn" onClick={closeSignInModal} title={signInContext === "linkedOpen" ? t("signin.workLocallyTip") : undefined}>
            {signInContext === "linkedOpen" ? t("signin.workLocally") : t("common.cancel")}
          </button>
          <button type="submit" form="desktop-sign-in" className="mdl-btn is-primary" disabled={signInBusy}>{signInBusy ? t("signin.signingIn") : t("signin.signIn")}</button>
        </>
      }
    >
      <form id="desktop-sign-in" className="si-form" onSubmit={(e) => { e.preventDefault(); if (!signInBusy) desktopSignIn(); }}>
        <p className="ms-sub">{t("signin.sameAccount")}</p>
        <label className="ms-label" htmlFor="si-email">{t("auth.email")}</label>
        <input id="si-email" className="ms-input" type="email" autoComplete="username" ref={signInEmailRef} value={signInEmail} onChange={(e) => setSignInEmail(e.target.value)} />
        <label className="ms-label" htmlFor="si-password">{t("auth.password")}</label>
        <input id="si-password" className="ms-input" type="password" autoComplete="current-password" value={signInPassword} onChange={(e) => setSignInPassword(e.target.value)} />
        {signInError && <p className="ms-err" role="alert">{signInError}</p>}
        <a className="ms-link" href="https://app.rpgstorytoolkit.com/?auth=signup" target="_blank" rel="noreferrer">{t("signin.noAccount")}</a>
      </form>
    </Modal>
  ) : null;

  /** =========================
   *  macOS menu bar (desktop): mirrors the File / View / Tools menus
   *  ========================= */
  // Help center: open it (at an article, or the start page) and run an article's button.
  const openHelp = (id: string | null, from: string) => {
    setHelpMenuOpen(false);
    track("help_opened", { from });
    setHelpCenter({ id });
  };
  const helpActions: HelpAction[] = [
    "quickOpen", "conditions", "timeline", "worldmap", "ai", "engineFiles", "guide", "importFiles",
    ...(isDesktop ? (["sync"] as HelpAction[]) : []),
    ...(!isGuest ? (["wiki"] as HelpAction[]) : []),
  ];
  // ── Import files (File → Import files…, or files dropped on the window) ──
  const openImportFiles = () => { setFileMenuOpen(false); if (viewOnlyRef.current) return; setImportItems(null); setImportOpen(true); };

  const readImports = async (files: RawFile[]) => {
    setImportItems(null);
    setImportOpen(true);
    setImportBusy(true);
    try {
      const { readImportFiles, MAX_IMPORT_FILES } = await import("./importFiles");
      const items = await readImportFiles(files.slice(0, MAX_IMPORT_FILES));
      setImportItems(files.length > MAX_IMPORT_FILES
        ? [...items, { key: "more", file: t("imp.moreFiles").replace("{n}", String(files.length - MAX_IMPORT_FILES)), kind: "skip", reason: "tooMany" }]
        : items);
    } finally {
      setImportBusy(false);
    }
  };

  // The window hands over its builders, so adding happens at once (a save right after has it all).
  const importFiles = (choice: ImportChoice, { buildImportedDoc, newTableSchema, recordFinder, planTable }: ImportTools) => {
    if (viewOnlyRef.current || !projectRef.current) return;
    const stamp = Date.now();
    const undos: (() => void)[] = [];
    const tableBefore = activeCollectionId;
    // Desktop: a file the app wrote for something that's being undone goes to the Trash, like
    // when it is deleted. Nothing is touched if it was never saved.
    const trashIfSaved = (id: Id, path: string) => {
      if (isDesktop && lastSavedJsonRef.current?.includes(id)) platform.trashVaultPath(path).catch(console.warn);
    };
    let firstTable: Id | null = null;
    // Each step lands before the next is worked out: two files may go into one table, and
    // documents link to records that came with them.
    choice.tables.forEach(({ item, name, into }, i) => {
      let target = into ? projectRef.current!.collections.find((c) => c.id === into) : undefined;
      if (!target) {
        const made: Collection = {
          id: `${toSlug(name)}_${stamp}${i ? `_${i}` : ""}`, name, folderPath: item.folder, kind: "generic", assetsEnabled: true,
          color: getDefaultColor(projectRef.current!.collections.length), schema: newTableSchema(), rows: [],
        };
        flushSync(() => setProject((prev) => prev && { ...prev, collections: [...prev.collections, made] }));
        target = made;
        // Runs last: a table that got anything new since stays.
        undos.push(() => {
          if (projectRef.current?.collections.find((c) => c.id === made.id)?.rows.length !== 0) return;
          setProject((prev) => prev && { ...prev, collections: prev.collections.filter((c) => c.id !== made.id) });
          setActiveCollectionId((cur) => (cur === made.id ? tableBefore : cur));
          trashIfSaved(made.id, `tables/${colVaultSegments(made.folderPath, made.name).join("/")}.json`);
        });
      }
      const id = target.id;
      firstTable ??= id;
      const plan = planTable(item, name, target, (n) => `${id.toUpperCase()}_${stamp}_${i}_${n}`);
      if (!planIsEmpty(plan)) flushSync(() => { undos.push(applyPastePlan(id, plan)); });
    });
    const { collections } = projectRef.current;
    const find = recordFinder(collections);
    const docs: Doc[] = choice.docs.map(({ item, title }, i) => {
      const id = `doc_${stamp}_${i}`;
      const built = buildImportedDoc(item.source, id, collections, find);
      return { id, title, folderPath: item.folder, content: built.content, richContent: built.richContent, entityLinks: built.links };
    });
    if (docs.length) {
      const before = activeDocId;
      setProject((prev) => prev && { ...prev, documents: [...prev.documents, ...docs] });
      undos.push(() => {
        // Anything written in since the import stays.
        const mine = docs.filter((d) => projectRef.current?.documents.some((x) => x.id === d.id && x.content === d.content && x.title === d.title));
        const gone = new Set(mine.map((d) => d.id));
        mine.forEach((d) => trashIfSaved(d.id, `documents/${docVaultSegments(d.folderPath, d.title).join("/")}.md`));
        setProject((prev) => prev && { ...prev, documents: prev.documents.filter((d) => !gone.has(d.id)) });
        setActiveDocId((cur) => (gone.has(cur) ? before : cur));
      });
    }
    trackFeature("import_files", { what: docs.length && choice.tables.length ? "both" : docs.length ? "docs" : "tables" });
    setImportOpen(false);
    setImportItems(null);
    if (docs.length) openNewDocument(docs[0].id, docs[0].folderPath ?? []);
    else if (firstTable) {
      setAssetBrowserCol(null);
      setActiveCollectionId(firstTable);
      setFocusView("collection");
      revealInTree("col", firstTable, collections.find((c) => c.id === firstTable)?.folderPath ?? []);
    }
    const parts = [
      docs.length ? t("imp.doneDocs").replace("{n}", String(docs.length)) : "",
      choice.tables.length ? t("imp.doneTables").replace("{n}", String(choice.tables.length)) : "",
    ].filter(Boolean);
    showSyncToast({ tone: "ok", icon: "download", title: t("imp.done"), body: parts.join(" · "), action: { label: t("tp.undo"), run: () => { undos.reverse().forEach((u) => flushSync(u)); setSyncToast(null); } } });
  };

  // Files dragged over the window. A place that takes files itself (a record's assets, the map
  // screen) has already claimed the event by the time it gets here. Everything else is ours, so a
  // file that misses its target never makes the browser leave the app to show it.
  const fileDropRef = useRef<(e: DragEvent) => void>(() => {});
  fileDropRef.current = (e) => {
    if (!e.dataTransfer || !Array.from(e.dataTransfer.types).includes("Files")) return;
    // (The text editor claims files too, but does nothing with them.)
    const claimed = e.defaultPrevented && !(e.target as Element | null)?.closest?.('[contenteditable="true"]');
    const blocked = !project || needsVaultPicker || viewOnlyRef.current || (!importOpen && !!document.querySelector('[aria-modal="true"]'));
    e.preventDefault();
    if (e.type === "drop") {
      setFilesOver(false);
      if (claimed || blocked || importBusy) return;
      const own = Array.from(e.dataTransfer.files).find((f) => f.name.toLowerCase().endsWith(`.${PROJECT_FILE_EXT}`));
      if (own) { setImportOpen(false); if (requireAccount("import projects")) void importProjectArchive(own); return; }
      void droppedFiles(e.dataTransfer).then((files) => { if (files.length) void readImports(files); });
      return;
    }
    // Pictures and sounds belong to a record, so they get no "drop to import" sign.
    const kinds = Array.from(e.dataTransfer.items ?? []).filter((i) => i.kind === "file");
    const media = kinds.length > 0 && kinds.every((i) => /^(image|audio|video)\//.test(i.type));
    const ok = !claimed && !blocked && !media;
    if (!claimed) e.dataTransfer.dropEffect = ok ? "copy" : "none";
    setFilesOver(ok);
  };
  useEffect(() => {
    const on = (e: DragEvent) => fileDropRef.current(e);
    const leave = (e: DragEvent) => { if (!e.relatedTarget) setFilesOver(false); };
    window.addEventListener("dragover", on);
    window.addEventListener("drop", on);
    window.addEventListener("dragleave", leave);
    return () => { window.removeEventListener("dragover", on); window.removeEventListener("drop", on); window.removeEventListener("dragleave", leave); };
  }, []);

  const runHelpAction = (a: HelpAction) => {
    setHelpCenter(null);
    trackFeature("help_action", { action: a });
    switch (a) {
      case "quickOpen": setQuickOpen(true); break;
      case "conditions": nativeMenuActionsRef.current.conditions?.(); break;
      case "timeline": trackFeature("timeline"); if (isDesktop) openTimelineWindow(); else setTimelineVisible(true); break;
      case "worldmap": trackFeature("world_map"); if (isDesktop) openWorldMapWindow(); else setWorldMapOpen(true); break;
      case "wiki": void openWikiModal(); break;
      case "sync": setSyncPanelOpen(true); break;
      case "ai": setAiMenuNonce((n) => n + 1); break;
      case "engineFiles": openEngineFiles(); break;
      case "guide": setGuideOpen(true); break;
      case "importFiles": openImportFiles(); break;
      default: break;
    }
  };

  const nativeMenuActions: Record<string, () => void> = {
    checkUpdates: () => window.dispatchEvent(new Event("rpgst:check-updates")),
    save: () => {
      if (autoSaveTimerRef.current != null) {
        window.clearTimeout(autoSaveTimerRef.current);
        autoSaveTimerRef.current = null;
      }
      pendingAutoSaveRef.current = false;
      const active = document.activeElement as HTMLElement | null;
      if (active && (active.tagName === "INPUT" || active.tagName === "TEXTAREA")) flushSync(() => active.blur());
      void saveProjectToSupabase();
    },
    createProject: () => void pickAndSwitchVault(),
    switchProject: () => void returnToLauncher(),
    moveProject: () => void moveVaultFolderHandler(),
    syncNow: () => void syncNow(),
    autoSync: () => {
      if (!syncIsPro) { requireSyncPro(); return; }
      setAutoSyncOnSave((v) => {
        const nv = !v;
        try { localStorage.setItem("evenstory_autosync", nv ? "1" : "0"); } catch { /* ignore */ }
        return nv;
      });
    },
    restoreBackup: () => void restoreBackup(),
    syncToWeb: () => void syncExistingToWeb(),
    exportProject: () => void exportProjectArchive(),
    importProject: () => void triggerImportProject(),
    importFiles: openImportFiles,
    exportConditions: () => {
      if (!project) return;
      setExportDatasetIds(getDatasets(project).map((d) => d.id));
      setExportDialogueModalOpen(true);
    },
    exportTables: () => {
      setExportCollectionsFormat("csv");
      setExportCollectionsSelection(project?.collections.map((c) => c.id) ?? []);
      setExportCollectionsModalOpen(true);
    },
    exportDocuments: () => {
      setExportDocumentsFormat("txt");
      setExportDocumentsSelection(project?.documents.map((d) => d.id) ?? []);
      setExportDocumentsModalOpen(true);
    },
    exportAssets: () => {
      setExportAssetsSelection(project?.collections.map((c) => c.id) ?? []);
      setExportAssetsModalOpen(true);
    },
    conditions: () => {
      if (!project) return;
      const ds = getDatasets(project);
      const target = ds.find((d) => d.id === activeDatasetId) ?? ds[0];
      setShowDialogueTree(true);
      if (target) openDataset(target.id);
    },
    replaceText: () => openReplaceModal(),
    aiConnect: () => setAiConnectOpen(true),
    engineFiles: () => openEngineFiles(),
    publishWiki: () => openWikiModal(),
    wikiSettings: () => openWikiModal(),
    unpublishWiki: () => void confirmUnpublishWiki(),
    openWiki: () => openWikiSite(),
    deleteProject: () => {
      setDeleteProjectConfirmText("");
      setDeleteProjectModalOpen(true);
    },
    openBeside: () => setQuickOpen("beside"),
    closeBeside: () => { if (split) closePane((1 - split.focus) as 0 | 1); },
    swapPanes: () => swapPanes(),
    sidebarRail: () => setSidebarStyle(isRail ? "tree" : "rail"),
    toggleAssets: () => setShowAssetsTree((v) => !v),
    toggleConditions: () => setShowDialogueTree((v) => !v),
    cycleTheme: () => cycleTheme(),
    openTimeline: () => { trackFeature("timeline"); openTimelineWindow(); },
    openWorldMap: () => { trackFeature("world_map"); openWorldMapWindow(); },
    helpCenter: () => openHelp(null, "native_menu"),
    helpEngines: () => openHelp(helpArticleForEngine(project?.engineFormats?.engine), "native_menu"),
    helpGuide: () => setGuideOpen(true),
    helpShortcuts: () => openHelp("shortcuts", "native_menu"),
    helpContact: () => window.open("mailto:" + SUPPORT_EMAIL, "_blank", "noopener,noreferrer"),
    helpWebsite: () => window.open("https://rpgstorytoolkit.com", "_blank", "noopener,noreferrer"),
  };
  const nativeMenuActionsRef = useRef(nativeMenuActions);
  nativeMenuActionsRef.current = nativeMenuActions;

  const nativeMenuSpec = useMemo(
    () => (isDesktop && IS_MAC
      ? buildNativeMenuSpec({
          appName: "RPG Story Toolkit",
          inProject: !needsVaultPicker && !!project && !importProgress,
          lang,
          langs: LANGS.map((l) => ({ code: l.code, native: l.native })),
          syncLinked: !!syncMeta,
          autoSync: autoSyncOnSave,
          split: !!split,
          isRail,
          showAssets: showAssetsTree,
          showConditions: showDialogueTree,
          themeLabel,
          busy: transferBusy || vaultPickerBusy,
          canDelete: !isGuest,
          wikiPublished: wikiIsPublished && !!project?.view?.wiki?.slug,
        }, t)
      : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [needsVaultPicker, !!project, !!importProgress, lang, !!syncMeta, autoSyncOnSave, !!split, isRail, showAssetsTree, showDialogueTree, themeLabel, transferBusy, vaultPickerBusy, isGuest, wikiIsPublished],
  );
  const nativeMenuKeyStr = nativeMenuSpec ? nativeMenuKey(nativeMenuSpec) : "";
  useEffect(() => {
    if (!nativeMenuSpec) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      applyNativeMenu(nativeMenuSpec, (id) => {
        if (id.startsWith("lang:")) { setLang(id.slice(5)); return; }
        nativeMenuActionsRef.current[id]?.();
      }).catch((err) => console.warn("[native menu]", err));
    }, 120);
    return () => { cancelled = true; window.clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nativeMenuKeyStr]);

  if (importProgress) {
    const { title, step, done, total } = importProgress;
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    return (
      <div className="app-splash">
        <img className="app-splash-logo" src="/rpgst_logo.png" alt="" />
        <div className="app-splash-name">{title}</div>
        {total > 0 ? (
          <div style={{ width: 260, height: 6, borderRadius: 6, background: "var(--splash-track)", overflow: "hidden" }}>
            <div style={{ width: `${pct}%`, height: "100%", borderRadius: 6, background: "var(--splash-accent)", transition: "width 0.2s" }} />
          </div>
        ) : (
          <div className="app-splash-bar" />
        )}
        <div style={{ fontSize: 13, color: "var(--splash-fg)", opacity: 0.75 }}>
          {total > 0 ? `${step} — ${done} of ${total}` : step}
        </div>
        <div style={{ fontSize: 12, color: "var(--splash-fg)", opacity: 0.5, maxWidth: 320, textAlign: "center" }}>
          {t("import.keepOpen")}
        </div>
      </div>
    );
  }

  // Each screen stays until the window has been hidden for the change to the other one.
  const showLauncher = needsVaultPicker
    ? windowKind !== "project"
    : windowKind === "launcher" && wantedWindow === "project";

  if (showLauncher) {
    return (
      <Launcher
        recent={recentVaults}
        status={vaultStatus}
        linked={vaultSyncStatus}
        webOnly={syncSession ? launcherWebProjects.filter((p) => !linkedWebIds.has(p.id)).map((p) => ({ id: p.id, name: p.name })) : []}
        signedIn={!!syncSession}
        email={syncSession?.user?.email ?? ""}
        isPro={syncIsPro}
        busy={vaultPickerBusy}
        opening={openingVault}
        transferBusy={transferBusy}
        error={initError}
        onCreate={handleCreateNewProject}
        onOpenFolder={() => openVaultAndLoad(null)}
        onImport={handleLauncherImport}
        onOpenRecent={(path) => openVaultAndLoad(path)}
        onRemoveRecent={handleRemoveRecent}
        onPullWeb={(id) => doPullProject(id)}
        onSignIn={() => setSignInModalOpen(true)}
        onSignOut={desktopSignOut}
      >
        {/* Hidden input for Import project on the launcher (the main-app input isn't mounted here) */}
        <input
          ref={importFileInputRef}
          type="file"
          accept={`.${PROJECT_FILE_EXT},.zip`}
          style={{ display: "none" }}
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) importProjectArchive(f);
          }}
        />

        {/* Desktop sign-in modal */}
        {signInModalNode}

        {/* Import source chooser (signed-in users) */}
        {importChooserOpen && (
          <div style={{ position: "fixed", inset: 0, background: "var(--overlay)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 200 }}>
            <div style={{ width: 360, maxWidth: "90vw", background: "var(--bg-elevated)", border: "1px solid var(--border-2)", borderRadius: 12, padding: 18 }}>
              <div style={{ fontWeight: 800, fontSize: 16, marginBottom: 4 }}>{t("launcher.importTitle")}</div>
              <div style={{ fontSize: 12, opacity: 0.7, marginBottom: 14 }}>{t("launcher.importDesc")}</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <button type="button" className="ln-choice" onClick={() => { setImportChooserOpen(false); pullProjectFromWeb(); }}>
                  <UiIcon name="cloud" size={16} />{t("launcher.fromWebAccount")}
                </button>
                <button type="button" className="ln-choice" onClick={() => { setImportChooserOpen(false); importFileInputRef.current?.click(); }}>
                  <UiIcon name="file" size={16} />{t("launcher.fromFile")} <bdi className="ln-choice-dim">.{PROJECT_FILE_EXT}</bdi>
                </button>
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 14 }}>
                <button onClick={() => setImportChooserOpen(false)} style={{ borderRadius: 8, border: "1px solid var(--border-3)", background: "transparent", color: "var(--text-2)", padding: "8px 12px", fontSize: 13, cursor: "pointer" }}>{t("common.cancel")}</button>
              </div>
            </div>
          </div>
        )}

        {/* Web project picker (pull) */}
        {webPickerOpen && (
          <div style={{ position: "fixed", inset: 0, background: "var(--overlay)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 200 }}>
            <div style={{ width: 400, maxWidth: "90vw", maxHeight: "70vh", overflowY: "auto", background: "var(--bg-elevated)", border: "1px solid var(--border-2)", borderRadius: 12, padding: 18 }}>
              <div style={{ fontWeight: 800, fontSize: 16, marginBottom: 4 }}>{t("dlg.importFromWeb")}</div>
              <div style={{ fontSize: 12, opacity: 0.7, marginBottom: 12 }}>{t("launcher.pickWeb")}</div>
              {webPickerProjects.length === 0 && <div style={{ fontSize: 13, opacity: 0.6, padding: "8px 0" }}>{t("launcher.noWebProjects")}</div>}
              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                {webPickerProjects.map((p) => (
                  <button key={p.id} type="button" className="ln-choice" onClick={() => doPullProject(p.id)}>
                    <UiIcon name="cloud" size={16} />{p.name || t("common.untitled")}
                  </button>
                ))}
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 14 }}>
                <button onClick={() => setWebPickerOpen(false)} style={{ borderRadius: 8, border: "1px solid var(--border-3)", background: "transparent", color: "var(--text-2)", padding: "8px 12px", fontSize: 13, cursor: "pointer" }}>{t("common.cancel")}</button>
              </div>
            </div>
          </div>
        )}

      </Launcher>
    );
  }

  if ((loadingInit && !needsVaultPicker) || !project) {
    // On error, show the message; otherwise the themed splash (matches index.html + AuthGate).
    if (initError) {
      return (
        <div
          style={{
            height: "100vh",
            display: "grid",
            placeItems: "center",
            backgroundColor: "var(--bg)",
            color: "var(--text)",
            fontFamily: "system-ui",
            padding: 16,
            textAlign: "center",
          }}
        >
          {initError}
        </div>
      );
    }
    return (
      <div className="app-splash is-continued">
        <img className="app-splash-logo" src="/rpgst_logo.png" alt="" />
        <div className="app-splash-name">RPG Story Toolkit</div>
        <div className="app-splash-bar" />
      </div>
    );
  }

  // Timeline or World map (web) shown in an Open beside pane.
  const renderToolSlot = () => {
    if (!project) return null;
    return (
      <div style={{ height: "100%", position: "relative", boxSizing: "border-box", overflow: "hidden" }}>
        {dualTool === "worldmap" ? (
          <WorldMap
            embedded
            imageUrl={worldMapImageUrl}
            worldName={project.view?.worldMapName ?? ""}
            worldNameCollectionId={project.view?.worldMapNameCollectionId}
            worldNameEntityId={project.view?.worldMapNameEntityId}
            worldMapIncludeInWiki={project.view?.worldMapIncludeInWiki ?? false}
            docPins={(project.worldMapDocPins ?? []) as WorldMapDocPin[]}
            labelPins={(project.worldMapLabelPins ?? []) as WorldMapLabelPin[]}
            documents={project.documents}
            collections={project.collections}
            onClose={closeToolPane}
            onUploadImage={uploadWorldMapImage}
            onPickImagePath={setWorldMapImageFromAsset}
            onRemoveImage={removeWorldMapImage}
            onSetWorldName={setWorldMapName}
            onSetIncludeInWiki={setWorldMapIncludeInWiki}
            onAddDocPin={addWorldMapDocPin}
            onMoveDocPin={updateWorldMapDocPinPos}
            onRemoveDocPin={removeWorldMapDocPin}
            onAddLabelPin={addWorldMapLabelPin}
            onMoveLabelPin={updateWorldMapLabelPinPos}
            onRemoveLabelPin={removeWorldMapLabelPin}
            onSetDocPinBorder={setWorldMapDocPinBorder}
            onSetLabelPinBorder={setWorldMapLabelPinBorder}
            onOpenDoc={(id) => { setActiveDocId(id); }}
            onOpenRecord={(cid, eid) => openRecordPage(cid, eid)}
            onSave={() => saveProjectToSupabase()}
            showWikiOption={!isDesktop || !!wikiReach || !!project.view?.worldMapIncludeInWiki}
            savedMaps={(archiveActiveWorldMap(project).worldMaps).map((m) => ({ id: m.id, name: m.name, hasImage: !!m.imagePath, collectionId: m.collectionId, entityId: m.entityId }))}
            onSetPinStyle={setWorldMapPinStyle}
            scale={project.view?.worldMapScale ?? null}
            onSetScale={setWorldMapScale}
            fog={project.view?.worldMapFog ?? null}
            onSetFog={setWorldMapFog}
            texts={(project.worldMapTexts ?? []) as MapTextLabel[]}
            onAddText={addWorldMapText}
            onUpdateText={updateWorldMapText}
            onRemoveText={removeWorldMapText}
            activeMapId={project.view?.activeWorldMapId ?? ""}
            onMakeNewMap={makeNewWorldMap}
            onLoadMap={loadWorldMap}
            onSelectRecord={selectOrCreateWorldMapForRecord}
            onClearDocPins={clearWorldMapDocPins}
            onClearLabelPins={clearWorldMapLabelPins}
            saveMessage={saveMessage}
          />
        ) : (
          <Timeline
            bare
            enabled
            documents={project.documents}
            collections={project.collections}
            labels={timelineLabels}
            beatCount={timelineBeatCount}
            timelineCovers={timelineCoverUrls}
            sectionTitles={project.view?.timelineSectionTitles ?? {}}
            onRenameSection={renameTimelineSection}
            onInsertBeat={insertBeatAfter}
            onRemoveBeat={removeBeatAt}
            onMoveDoc={moveDocOnTimeline}
            onOpenDoc={(id) => setActiveDocId(id)}
            onAddEntityLabel={addTimelineEntityLabel}
            onDeleteLabel={deleteTimelineLabel}
            onUploadCover={uploadTimelineCover}
            onRemoveCover={removeTimelineCover}
            onSelectEntity={openEntityInCollection}
            style={timelineStyle}
            onSetStyle={setTimelineStyle}
            lineDocs={timelineLine.docs}
            linePins={timelineLine.pins}
            onAddLineDoc={addTimelineLineDoc}
            onUpdateLineDoc={updateTimelineLineDoc}
            onRemoveLineDoc={removeTimelineLineDoc}
            onAddLinePin={addTimelineLinePin}
            onUpdateLinePin={updateTimelineLinePin}
            onRemoveLinePin={removeTimelineLinePin}
            onSetLineOrder={setTimelineLineOrder}
            onClose={closeToolPane}
          />
        )}
      </div>
    );
  };

  // The page slot: a document or a record "as a page". The active one (the pane you
  // last clicked in) owns the link tools; a second page beside it is a plain editor.
  const renderPageSlot = (ref: PageRef | null, active: boolean) => {
    if (!project) return null;
    const rpRef = ref && "rowId" in ref ? ref : null;
    const rpCol = rpRef ? project.collections.find((c) => c.id === rpRef.collectionId) ?? null : null;
    const rpRow = rpRef ? rpCol?.rows.find((r) => r.id === rpRef.rowId) ?? null : null;
    const isRec = !!rpRow;
    const pdoc = !isRec && ref && "docId" in ref ? project.documents.find((d) => d.id === ref.docId) ?? null : null;
    return (
                <div
                  style={{
                    height: "100%",
                    display: "flex",
                    flexDirection: "column",
                    padding: "10px 16px 12px",
                    boxSizing: "border-box",
                    minHeight: 0,
                    gap: 10,
                  }}
                >
                  {/* Linking UI for the active editor: the record picker, a link's preview
                      card, or the small "Link" bar over a selection. */}
                  {active && linkPicker && (
                    <RecordPicker
                      anchor={linkPicker.anchor}
                      records={pickerData.records}
                      tables={pickerData.tables}
                      recent={readRecentLinks()}
                      context={activeEditorLinks.map((l) => recKey(l))}
                      suggest={linkPicker.linkId ? undefined : suggestForText(pickerData.records, linkPicker.text)}
                      initialQuery=""
                      title={
                        linkPicker.linkId
                          ? <span>{t("pick.change")}</span>
                          : <span>{t("pick.linkTo").split("{text}")[0]}<b>{linkPicker.text.length > 40 ? linkPicker.text.slice(0, 40) + "…" : linkPicker.text}</b>{t("pick.linkTo").split("{text}")[1] ?? ""}</span>
                      }
                      onPick={(rec, { open }) => linkPickedRecord(rec, open)}
                      onClose={() => setLinkPicker(null)}
                    />
                  )}
                  {active && !linkPicker && editingLink && linkPopoverAnchorRect && (() => {
                    const col = project.collections.find((c) => c.id === editingLink.collectionId);
                    const row = col?.rows.find((r) => r.id === editingLink.entityId);
                    const rec = slashItems.find((i) => i.collectionId === editingLink.collectionId && i.entityId === editingLink.entityId);
                    const a = linkPopoverAnchorRect;
                    const W = 380;
                    const left = Math.max(8, Math.min(a.left, window.innerWidth - W - 8));
                    const below = a.bottom + 8;
                    const up = below + 200 > window.innerHeight && a.top > 220;
                    const desc = String(row?.values["description"] ?? "").replace(/\s+/g, " ").trim();
                    const pickerRec = rec ? pickerData.records.find((r) => r.entityId === rec.entityId && r.collectionId === rec.collectionId) : undefined;
                    return createPortal(
                      <div
                        className="linkPopover lk-card"
                        role="dialog"
                        aria-label={rec?.label ?? t("link.link")}
                        data-testid="link-card"
                        style={{ left, top: up ? a.top - 8 : below, transform: up ? "translateY(-100%)" : undefined }}
                        onMouseDown={(e) => { e.stopPropagation(); linkUiInteractionBatonRef.current = Date.now(); }}
                      >
                        <div className="lk-card-top">
                          <RecordAvatar rec={{ label: rec?.label ?? "?", color: col?.color }} url={pickerRec ? pickerIconUrl(pickerRec) : null} size={40} />
                          <div style={{ minWidth: 0 }}>
                            <div className="lk-card-name" dir="auto">{rec?.label ?? t("link.missing")}</div>
                            <div className="lk-card-meta">{col?.name ?? ""}{rec?.displayId ? <> · <code dir="ltr">{rec.displayId}</code></> : null}</div>
                          </div>
                        </div>
                        <p dir="auto" style={desc ? undefined : { fontStyle: "italic", opacity: 0.7 }}>{desc || rec?.summary || t("lk.noDesc")}</p>
                        <div className="lk-card-acts">
                          {row && <button type="button" className="lk-btn is-pri" data-testid="link-card-open" onClick={() => { const c = editingLink.collectionId, r = editingLink.entityId; closeLinkEditor(); openRecordPage(c, r); }}>{t("lk.open")}</button>}
                          {row && <button type="button" className="lk-btn" onClick={() => { const c = editingLink.collectionId, r = editingLink.entityId; closeLinkEditor(); openBesideRef.current({ kind: "record", collectionId: c, rowId: r }); }}>{t("lk.beside")}</button>}
                          <button type="button" className="lk-btn" data-testid="link-card-change" onClick={() => openLinkPicker("change")}>{t("lk.change")}</button>
                          <span style={{ flex: 1 }} />
                          <button type="button" className="lk-btn is-danger" data-testid="link-card-unlink" onClick={() => { unlinkCurrentLink(); closeLinkEditor(); }}>{t("link.unlink")}</button>
                        </div>
                      </div>,
                      document.body
                    );
                  })()}
                  {active && !linkPicker && !editingLink && linkingSelection && linkPopoverAnchorRect && !selectionOverlapsExistingLink && slashItems.length + project.collections.length > 0 && (() => {
                    const a = linkPopoverAnchorRect;
                    const top = a.top - 42 > 8 ? a.top - 42 : a.bottom + 8;
                    return createPortal(
                      <div
                        className="linkPopover lk-bar"
                        style={{ left: Math.max(8, Math.min(a.left, window.innerWidth - 160)), top }}
                        onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); linkUiInteractionBatonRef.current = Date.now(); }}
                      >
                        <button type="button" data-testid="link-bar" onClick={() => openLinkPicker("selection")}>
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" /><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" /></svg>
                          {t("lk.link")}
                          <kbd>{/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘L" : "Ctrl+L"}</kbd>
                        </button>
                      </div>,
                      document.body
                    );
                  })()}

                  {/* Editor (now sits UNDER the link panel) — fills the panel height */}
                  {isRec ? (
                    <div style={{ flex: "1 1 auto", minHeight: 0, overflow: "auto", display: "flex", flexDirection: "column", gap: 14 }}>
                      {(() => {
                        const cid = rpRef!.collectionId;
                        const rid = rpRef!.rowId;
                        const assets = rpRow!.assets ?? [];
                        const assetsOn = rpCol?.assetsEnabled !== false;
                        const profile = assets.find((a) => a.id === rpRow!.profileAssetId);
                        const profileUrl = profile && (profile.mime || "").startsWith("image/") ? assetUrlCache[profile.path] : null;
                        const propFields = (rpCol?.schema ?? []).filter((f) => f.id !== "description" && f.id !== "name");
                        return (
                          <>
                            {/* Title: big editable Name (falls back to ID) + icon */}
                            <div style={{ display: "flex", alignItems: "flex-start", gap: 16 }}>
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <input
                                  value={String(rpRow!.values["name"] ?? "")}
                                  onChange={(e) => updateCollectionCell(cid, rid, "name", e.target.value)}
                                  onBlur={(e) => nameFreshRecord(cid, rid, e.currentTarget.value)}
                                  placeholder={String(rpRow!.values["id"] ?? t("common.untitled"))}
                                  style={{ width: "100%", border: "none", background: "transparent", color: "var(--text)", fontSize: 28, fontWeight: 800, padding: 0, outline: "none", fontFamily: "inherit" }}
                                />
                                <div style={{ fontSize: 12, opacity: 0.6, marginTop: 2 }}>{rpCol?.name}</div>
                              </div>
                              {assetsOn && (
                                <button type="button"
                                  onClick={() => { if (profile) openAssetPreview(cid, rid, profile.id); else pickAssetsFor(cid, rid); }}
                                  title={profile ? t("record.openIcon") : t("record.addIcon")}
                                  style={{ flexShrink: 0, width: 88, height: 88, borderRadius: 12, border: "1px solid var(--border-2)", background: "var(--bg-panel)", overflow: "hidden", cursor: "pointer", display: "grid", placeItems: "center", padding: 0 }}>
                                  {profileUrl
                                    ? <img src={profileUrl} alt="" onError={() => profile && getSignedAssetUrl(profile.path)} style={{ width: "100%", height: "100%", objectFit: "cover", imageRendering: profile?.sprite?.smooth ? "auto" : "pixelated" }} />
                                    : <UiIcon name="image" size={26} style={{ color: "var(--text-dim)", opacity: 0.6 }} />}
                                </button>
                              )}
                            </div>

                            {/* Properties */}
                            {propFields.length > 0 && (
                              <div>
                                <div style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--text-dim)", marginBottom: 6 }}>{t("rec.properties")}</div>
                                <div className="tc-props" data-cells="list" data-rec={rid} onKeyDown={onCellKeyDown}>
                                  {propFields.map((f) => {
                                    const raw = rpRow!.values[f.id];
                                    return (
                                      <React.Fragment key={f.id}>
                                        <div style={{ display: "flex", alignItems: "center", gap: 4, minWidth: 0 }}>
                                          <label style={{ fontSize: 12, color: "var(--text-2)", fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis" }}>{f.label}</label>
                                          {f.id !== "id" && f.id !== "name" && (recordOnWiki(cid, rid) || !!rpRow!.wikiCells?.[f.id]) && (
                                            <WikiVisibilityButton
                                              scope="record"
                                              value={rpRow!.wikiCells?.[f.id]}
                                              inherited={rpCol?.wikiFields?.[f.id] ?? "shown"}
                                              onChange={(v) => setCellWikiVisibility(cid, rid, f.id, v)}
                                            />
                                          )}
                                        </div>
                                        <div data-cell={f.id} className="tc-prop">
                                        {f.type === "bool" ? (
                                          <input type="checkbox" className="tc-check" aria-label={f.label} checked={raw === "true" || raw === 1}
                                            onChange={(e) => updateCollectionCell(cid, rid, f.id, e.target.checked ? "true" : "false")} />
                                        ) : f.type === "text" ? (
                                          <textarea className="tc-in" aria-label={f.label} value={String(raw ?? "")} rows={textCellRows(raw)}
                                            onChange={(e) => updateCollectionCell(cid, rid, f.id, e.target.value)} />
                                        ) : f.type === "string" && f.id !== "id" ? (
                                          renderLinkedCell(cid, rpRow!, f.id)
                                        ) : (
                                          <input className={"tc-in" + (f.id === "id" ? " is-id" : "")} aria-label={f.label} type={f.type === "number" ? "number" : "text"} value={String(raw ?? "")}
                                            onChange={(e) => updateCollectionCell(cid, rid, f.id, e.target.value)} />
                                        )}
                                        </div>
                                      </React.Fragment>
                                    );
                                  })}
                                </div>
                              </div>
                            )}

                            {/* Assets gallery: drop files, hover for quick actions, click to open the viewer */}
                            {assetsOn && (
                              <AssetGallery
                                assets={assets}
                                profileId={rpRow!.profileAssetId}
                                uploading={uploadingCount}
                                getUrl={assetUrlFor}
                                onUpload={(files) => void addAssetsToEntity(cid, rid, files)}
                                onOpen={(key) => openAssetPreview(cid, rid, key)}
                                onSetIcon={(id) => void setEntityProfileAsset(cid, rid, id)}
                                onRename={(id, base) => void renameEntityAsset(cid, rid, id, base)}
                                onDelete={(id) => void confirmDeleteAsset(cid, rid, id)}
                              />
                            )}
                          </>
                        );
                      })()}

                      {/* Description (rich) */}
                      {rpCol && (<>
                      <div style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--text-dim)" }}>{t("common.description")}</div>
                      <div style={{ flex: "1 1 auto", minHeight: 220, overflow: "hidden", display: "flex", flexDirection: "column" }}>
                        <StoryEditor
                          docKey={`rec:${rpRef!.collectionId}:${rpRef!.rowId}`}
                          value={String(rpRow!.values["description"] ?? "")}
                          richValue={rpRow!.descriptionRich ?? ""}
                          onChange={(text) => patchRow(rpRef!.collectionId, rpRef!.rowId, { values: { description: text } })}
                          onRichChange={(json) => patchRow(rpRef!.collectionId, rpRef!.rowId, { descriptionRich: json })}
                          onSelectionChange={active ? handleEditorSelectionChange : noopSelection}
                          onCaretLinkChange={active ? handleCaretLinkChange : undefined}
                          entityLinks={rpRow!.descriptionLinks ?? []}
                          getCollectionColor={getCollectionColor}
                          onHighlightClick={active ? handleHighlightClick : undefined}
                          onLinksChange={(links) => updateRecordDescriptionLinks(rpRef!.collectionId, rpRef!.rowId, links)}
                          linkApiRef={active ? linkApiRef : undefined}
                          slashItems={slashItems}
                          onSlashLinkCreate={active ? handleSlashLinkCreate : undefined}
                          enableSlashLinking={active}
                          enableDialogueQuoteLinking={false}
                          onRequestLink={active ? requestLinkFromEditor : undefined}
                          onOpenRecord={openRecordFromEditor}
                          findTarget={editorFind}
                          showWikiMarks={recordOnWiki(rpRef!.collectionId, rpRef!.rowId)}
                        />
                      </div>
                      </>)}
                    </div>
                  ) : (
                  <div
                    style={{
                      flex: "1 1 auto",
                      minHeight: 0,
                      overflow: "hidden",
                    }}
                  >
                    <StoryEditor
                      docKey={pdoc?.id ?? ""}
                      value={pdoc?.content ?? ""}
                      richValue={pdoc?.richContent ?? ""}
                      onChange={(text) => pdoc && updateDocumentContent(pdoc.id, text)}
                      onRichChange={(json) => pdoc && updateDocumentRichContent(pdoc.id, json)}
                      onSelectionChange={active ? handleEditorSelectionChange : noopSelection}
                      onCaretLinkChange={active ? handleCaretLinkChange : undefined}
                      entityLinks={pdoc?.entityLinks ?? []}
                      getCollectionColor={getCollectionColor}
                      onHighlightClick={active ? handleHighlightClick : undefined}
                      onLinksChange={(links) => pdoc && updateDocumentLinks(pdoc.id, links)}
                      linkApiRef={active ? linkApiRef : undefined}
                      slashItems={slashItems}
                      onSlashLinkCreate={active ? handleSlashLinkCreate : undefined}
                      enableSlashLinking={active}
                      enableDialogueQuoteLinking={false}
                      onRequestLink={active ? requestLinkFromEditor : undefined}
                          onOpenRecord={openRecordFromEditor}
                          findTarget={editorFind}
                          showWikiMarks={!!pdoc && !!wikiReach?.docs.has(pdoc.id)}
                    />
                  </div>
                  )}
                </div>
    );
  };

  // The data slot: the table editor, the asset browser or a condition. A second one can
  // sit beside the active one; clicking into it makes it the active one (focusPane), so
  // the toolbar's actions always work on the pane they're in.
  const renderDataSlot = (ref: DataRef | null) => {
    if (!project) return null;
    const rightShowsDataset = !!ref && "datasetId" in ref;
    const activeDataset = ref && "datasetId" in ref ? datasets.find((d) => d.id === ref.datasetId) ?? null : null;
    const activeCollection = ref && "collectionId" in ref ? project.collections.find((c) => c.id === ref.collectionId) ?? null : null;
    const showAssetBrowser = !!activeCollection && !!ref && "assets" in ref && ref.assets;
    const activeTableView: TableViewState = (activeCollection && tableViews[activeCollection.id]) || EMPTY_TABLE_VIEW;
    const activeTableFields = activeCollection ? visibleFields(activeCollection) : [];
    const activeTableRows = activeCollection && !showAssetBrowser ? visibleRows(activeCollection.rows, activeTableFields, activeTableView) : [];
    const tableCanReorder = canReorder(activeTableView);
    return (
      <>
                {rightShowsDataset ? (
                  activeDataset ? (
                    <DatasetView
                      dataset={activeDataset}
                      collections={project.collections}
                      onChange={updateDataset}
                      onRename={() => renameDataset(activeDataset.id)}
                      onDelete={() => deleteDataset(activeDataset.id)}
                      getRowLabel={getRowLabel}
                      reveal={searchJump?.target.kind === "line" ? searchJump.target : null}
                    />
                  ) : (
                    <div style={{ height: "100%", display: "flex", alignItems: "center", justifyContent: "center", opacity: 0.6, fontSize: 13 }}>
                      {t("tbl.noDataset")}
                    </div>
                  )
                ) : (
                <div style={{ height: "100%", padding: "12px 16px", boxSizing: "border-box", overflow: "auto" }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
                      <div className="tt-title">
                        {activeCollection ? activeCollection.name : t("tbl.noTable")}
                        {activeCollection && <span className="tt-total" title={t("tv.total").replace("{n}", String(activeCollection.rows.length))}>{activeCollection.rows.length}</span>}
                      </div>
                      {activeCollection && activeCollection.assetsEnabled !== false && (
                        <div className="ab-viewseg" role="tablist" aria-label={t("ab.viewLabel")}>
                          <button type="button" role="tab" aria-selected={!showAssetBrowser} className={!showAssetBrowser ? "is-on" : ""}
                            data-testid="table-view-records" onClick={() => setAssetBrowserCol(null)}>
                            <UiIcon name="grid" size={14} />{t("ab.records")}
                          </button>
                          <button type="button" role="tab" aria-selected={showAssetBrowser} className={showAssetBrowser ? "is-on" : ""}
                            data-testid="table-view-assets" onClick={() => openAssetBrowser(activeCollection.id)}>
                            <UiIcon name="image" size={14} />{t("nav.assets")}
                          </button>
                        </div>
                      )}
                    </div>

                    {activeCollection && (
                      <TableColorButton color={activeCollection.color} onChange={(c) => updateCollectionColor(activeCollection.id, c)} />
                    )}
                  </div>

                  {activeCollection && showAssetBrowser ? (
                    <AssetBrowser
                      collection={activeCollection}
                      getUrl={assetUrlFor}
                      getRowLabel={getRowLabel}
                      uploading={uploadingCount}
                      onUpload={(rid, files) => (files ? void addAssetsToEntity(activeCollection.id, rid, files) : pickAssetsFor(activeCollection.id, rid))}
                      onPickUpload={() => void pickRecordForUpload(activeCollection.id)}
                      onOpen={(rid, key) => openAssetPreview(activeCollection.id, rid, key)}
                      onOpenRecord={(rid) => openRecordPage(activeCollection.id, rid)}
                      onSetIcon={(rid, id) => void setEntityProfileAsset(activeCollection.id, rid, id)}
                      onRename={(rid, id, base) => void renameEntityAsset(activeCollection.id, rid, id, base)}
                      onDelete={(rid, id) => void confirmDeleteAsset(activeCollection.id, rid, id)}
                    />
                  ) : activeCollection ? (
                    <div className="tt-bar" role="toolbar" aria-label={t("tv.toolbar")}>
                      <TableFind
                        value={activeTableView.query}
                        onChange={(q) => patchTableView(activeCollection.id, { query: q })}
                        shown={activeTableRows.length}
                        total={activeCollection.rows.length}
                      />
                      <div className="tt-spacer" />
                      <TableColumnsMenu
                        fields={activeCollection.schema}
                        hidden={activeCollection.hiddenColumns ?? []}
                        assets={activeCollection.assetsEnabled !== false}
                        wiki={tableOnWiki(activeCollection) ? (id) => (id === "id" ? "hidden" : activeCollection.wikiFields?.[id] ?? "shown") : null}
                        onToggleAssets={() => toggleCollectionAssetsEnabled(activeCollection.id)}
                        onSetHidden={(id, hide) => setColumnHidden(activeCollection.id, id, hide)}
                      />
                      <button type="button" className="tt-btn" onClick={addFieldToActiveCollection} title={t("table.addColumnTip")} data-testid="table-add-column">
                        <IconAddColumn />
                        <span>{t("tv.addColumn")}</span>
                      </button>
                      <button type="button" className="tt-btn is-primary" data-testid="table-add-row" title={t("table.addRowTip")}
                        onClick={() => { if (activeTableView.query) patchTableView(activeCollection.id, { query: "" }); addRowToActiveCollection(); }}>
                        <IconAddRow />
                        <span>{t("tv.record")}</span>
                      </button>
                    </div>
                  ) : (
                    <div style={{ marginTop: 12, opacity: 0.7, fontSize: 12 }}>
                      {t("tbl.selectTable")}
                    </div>
                  )}

                  {activeCollection && !showAssetBrowser ? (
                    <div style={{ marginTop: 12, border: "1px solid var(--border)", borderRadius: 10, overflow: "hidden", width: "fit-content", maxWidth: "100%" }}>
                      <div style={{ overflowX: "auto" }}>
                        <table
                          className="tc-table"
                          data-cells="grid"
                          onKeyDown={onCellKeyDown}
                          onPasteCapture={(e) => onTablePaste(e, activeCollection, activeTableFields.map((f) => f.id), activeTableRows.map((r) => r.id))}
                          style={{
                            width: "max-content",
                            borderCollapse: "collapse",
                            tableLayout: "fixed",
                          }}
                        >
                          <thead>
                            <tr>
                              <th
                                style={{
                                  textAlign: "start",
                                  padding: "10px 4px 10px 10px",
                                  borderBottom: "1px solid var(--border-2)",
                                  width: 34,
                                  minWidth: 34,
                                  background: "var(--bg-table-hd)",
                                  zIndex: 2,
                                }}
                              />

                              {activeCollection.assetsEnabled !== false && (
                                <th
                                  style={{
                                    textAlign: "start",
                                    padding: "10px 10px",
                                    borderBottom: "1px solid var(--border-2)",
                                    width: 118,
                                    minWidth: 118,
                                    background: "var(--bg-table-hd)",
                                    zIndex: 2,
                                  }}
                                >
                                  <div
                                    style={{
                                      fontWeight: 800,
                                      fontSize: 12,
                                    }}
                                  >
                                    {t("nav.assets")}
                                  </div>
                                </th>
                              )}

                              {activeTableFields.map((f) => (
                                <th
                                  key={f.id}
                                  style={{
                                    textAlign: "start",
                                    padding: "10px 10px",
                                    borderBottom: "1px solid var(--border-2)",
                                    position: "relative",
                                    width: `${columnWidths[`${activeCollection.id}:${f.id}`] ?? 200}px`,
                                    minWidth: 60,
                                    background: "var(--bg-table-hd)",
                                    zIndex: 2,
                                  }}
                                >
                                  <div className="tt-head">
                                    <div style={{ fontWeight: 800, fontSize: 12, flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" }}>{f.label}</div>
                                    {activeTableView.sort?.fieldId === f.id && (
                                      <SortMark dir={activeTableView.sort.dir} onClear={() => patchTableView(activeCollection.id, { sort: null })} />
                                    )}
                                    {f.id !== "id" && f.id !== "name" && (tableOnWiki(activeCollection) || !!activeCollection.wikiFields?.[f.id]) && (
                                      <WikiVisibilityButton
                                        scope="column"
                                        choices={f.id === "description" ? ["shown", "hidden"] : undefined}
                                        value={activeCollection.wikiFields?.[f.id]}
                                        onChange={(v) => setColumnWikiVisibility(activeCollection.id, f.id, v)}
                                      />
                                    )}
                                    <ColumnMenuButton
                                      label={f.label}
                                      sort={activeTableView.sort?.fieldId === f.id ? activeTableView.sort.dir : null}
                                      canDelete={f.id !== "id" && f.id !== "name" && f.id !== "description"}
                                      onSort={(dir) => patchTableView(activeCollection.id, { sort: dir ? { fieldId: f.id, dir } : null })}
                                      onHide={f.id === "name" ? undefined : () => setColumnHidden(activeCollection.id, f.id, true)}
                                      onDelete={() => deleteFieldFromCollection(activeCollection.id, f.id)}
                                    />
                                  </div>

                                  <div
                                    onMouseDown={(e) => handleColumnResizeMouseDown(e, activeCollection.id, f.id)}
                                    className="tc-resize"
                                  />
                                </th>
                              ))}

                            </tr>
                          </thead>

                          <DndContext
                            sensors={dndSensors}
                            collisionDetection={closestCenter}
                            accessibility={{ container: document.body }}
                            onDragEnd={({ active, over }: DragEndEvent) => {
                              if (!over || active.id === over.id) return;
                              const target = activeCollection.rows.findIndex((row) => row.id === over.id);
                              if (target >= 0) moveRowToIndex(activeCollection.id, String(active.id), target);
                            }}
                          >
                          <SortableContext items={activeTableRows.map((row) => row.id)} strategy={verticalListSortingStrategy}>
                          <tbody>
                            {activeTableRows.length === 0 && activeTableView.query.trim() && (
                              <tr>
                                <td colSpan={activeTableFields.length + 1 + (activeCollection.assetsEnabled !== false ? 1 : 0)} className="tt-empty" data-testid="table-no-match">
                                  <span>{t("tv.noMatch").replace("{q}", activeTableView.query.trim())}</span>
                                  <button type="button" className="tt-btn" onClick={() => patchTableView(activeCollection.id, { query: "" })}>{t("tv.clear")}</button>
                                </td>
                              </tr>
                            )}
                            {activeCollection.rows.length === 0 && (
                              <tr>
                                <td colSpan={activeTableFields.length + 1 + (activeCollection.assetsEnabled !== false ? 1 : 0)} className="tt-empty" data-testid="table-empty">
                                  <b>{t("tp.emptyTitle")}</b>
                                  <div>{t("tp.emptyBody")}</div>
                                  <button type="button" className="tt-btn" onClick={openImportFiles}><UiIcon name="download" size={14} />{t("imp.menu")}</button>
                                </td>
                              </tr>
                            )}
                            {activeTableRows.map((r) => (
                              <SortableTableRow
                                key={r.id}
                                id={r.id}
                                dragDisabled={!tableCanReorder}
                                rowKey={`${activeCollection.id}:${r.id}`}
                                selected={activeRowId === r.id}
                                onClick={() => setActiveRowId(r.id)}
                                onContextMenu={(e) => { e.preventDefault(); setActiveRowId(r.id); setRowCtxMenu({ collectionId: activeCollection.id, rowId: r.id, x: e.clientX, y: e.clientY }); }}
                              >
                                {(dragHandle) => (<>
                                <td
                                  style={{
                                    padding: "6px 4px 6px 10px",
                                    borderBottom: "1px solid var(--border-row)",
                                    width: 34,
                                    minWidth: 34,
                                    verticalAlign: "middle",
                                  }}
                                >
                                  <button
                                    type="button"
                                    ref={dragHandle.ref}
                                    {...dragHandle.props}
                                    onClick={(e) => e.stopPropagation()}
                                    title={tableCanReorder ? t("table.dragRow") : t("tv.dragOff")}
                                    aria-disabled={!tableCanReorder}
                                    className="tt-grip"
                                    style={{
                                      cursor: !tableCanReorder ? "default" : dragHandle.isDragging ? "grabbing" : "grab",
                                      opacity: dragHandle.isDragging ? 0.9 : tableCanReorder ? undefined : 0.15,
                                    }}
                                  >
                                    <UiIcon name="grip" size={14} />
                                  </button>
                                </td>

                                {/* Assets cell: thumbnails; click for the popover (add, drop, open) */}
                                {activeCollection.assetsEnabled !== false && (
                                  <td style={{ padding: "4px 8px", borderBottom: "1px solid var(--border-row)" }}>
                                    <button type="button" className={"ag-cell" + (assetPop?.rowId === r.id ? " is-open" : "")} data-testid="asset-cell"
                                      title={t("ag.cellTip")}
                                      onClick={(e) => { e.stopPropagation(); const rc = e.currentTarget.getBoundingClientRect(); setAssetPop((cur) => cur?.rowId === r.id ? null : { collectionId: activeCollection.id, rowId: r.id, x: rc.left, y: rc.bottom }); }}
                                      onDragOver={(e) => { if (Array.from(e.dataTransfer.types).includes("Files")) e.preventDefault(); }}
                                      onDrop={(e) => { e.preventDefault(); if (e.dataTransfer.files?.length) void addAssetsToEntity(activeCollection.id, r.id, e.dataTransfer.files); }}>
                                      {(r.assets ?? []).length > 0
                                        ? <AssetStack assets={r.assets ?? []} profileId={r.profileAssetId} getUrl={assetUrlFor} />
                                        : <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}><UiIcon name="plus" size={14} />{t("ag.add")}</span>}
                                    </button>
                                  </td>
                                )}

                                {activeTableFields.map((f) => (
                                  <td
                                    key={f.id}
                                    data-cell={f.id}
                                    className={"tc-cell" + (f.id === "name" ? " is-name" : "")}
                                  >
                                    {f.id === "description" ? (
                                      <div
                                        role="button"
                                        tabIndex={0}
                                        data-cell-focus=""
                                        className={"tc-in is-desc" + (String(r.values["description"] ?? "").trim() ? "" : " is-empty")}
                                        onClick={() => openRecordPage(activeCollection.id, r.id)}
                                        onKeyDown={(e) => { if ((e.key === "Enter" && !e.nativeEvent.isComposing) || e.key === " ") { e.preventDefault(); openRecordPage(activeCollection.id, r.id); } }}
                                        title={t("rec.editAsPage")}
                                      >
                                        {(() => {
                                          const desc = String(r.values["description"] ?? "").replace(/\s+/g, " ").trim();
                                          if (!desc) return t("rec.editAsPageDots");
                                          return desc.length > DESCRIPTION_PREVIEW_CHARS ? `${desc.slice(0, DESCRIPTION_PREVIEW_CHARS).trimEnd()}...` : desc;
                                        })()}
                                      </div>
                                    ) : f.id === "id" ? (
                                      (() => {
                                        const cellKey = `${activeCollection.id}:${r.id}:${f.id}`;
                                        const currentValue = String(r.values[f.id] ?? "");
                                        const suggestion = idSuggestionByCell[cellKey] ?? "";
                                        const finalizedCurrent = finalizeEntityDisplayId(currentValue);
                                        const suffix =
                                          suggestion &&
                                            suggestion.startsWith(finalizedCurrent) &&
                                            finalizedCurrent.length > 0 &&
                                            suggestion !== finalizedCurrent
                                            ? suggestion.slice(finalizedCurrent.length)
                                            : "";

                                        return (
                                          <div style={{ position: "relative" }}>
                                            <input
                                              data-cellkey={cellKey}
                                              value={currentValue}
                                              onChange={(e) => {
                                                const raw = e.target.value;
                                                const normalized = normalizeEntityDisplayId(raw);

                                                pendingCellFocusRestoreRef.current = {
                                                  key: cellKey,
                                                  selectionStart: e.currentTarget.selectionStart,
                                                  selectionEnd: e.currentTarget.selectionEnd,
                                                  t: Date.now(),
                                                };

                                                const nextSuggestion =
                                                  normalized &&
                                                    getUniqueDisplayIdSuggestion(activeCollection.id, r.id, raw) !== finalizeEntityDisplayId(raw)
                                                    ? getUniqueDisplayIdSuggestion(activeCollection.id, r.id, raw)
                                                    : "";

                                                setIdSuggestionByCell((prev) => {
                                                  if (!nextSuggestion) {
                                                    const { [cellKey]: _omit, ...rest } = prev;
                                                    return rest;
                                                  }
                                                  return { ...prev, [cellKey]: nextSuggestion };
                                                });

                                                setProject((prev) => {
                                                  if (!prev) return prev;
                                                  return {
                                                    ...prev,
                                                    collections: prev.collections.map((c) =>
                                                      c.id !== activeCollection.id
                                                        ? c
                                                        : {
                                                          ...c,
                                                          rows: c.rows.map((row) =>
                                                            row.id === r.id
                                                              ? {
                                                                ...row,
                                                                values: {
                                                                  ...row.values,
                                                                  id: normalized,
                                                                },
                                                              }
                                                              : row
                                                          ),
                                                        }
                                                    ),
                                                  };
                                                });
                                              }}
                                              onKeyDown={(e) => {
                                                if (e.key === " ") {
                                                  e.preventDefault();

                                                  const input = e.currentTarget;
                                                  const start = input.selectionStart ?? currentValue.length;
                                                  const end = input.selectionEnd ?? start;

                                                  const rawNext = `${currentValue.slice(0, start)}_${currentValue.slice(end)}`;
                                                  const normalized = normalizeEntityDisplayId(rawNext);

                                                  pendingCellFocusRestoreRef.current = {
                                                    key: cellKey,
                                                    selectionStart: start + 1,
                                                    selectionEnd: start + 1,
                                                    t: Date.now(),
                                                  };

                                                  const nextSuggestion =
                                                    normalized &&
                                                      getUniqueDisplayIdSuggestion(activeCollection.id, r.id, rawNext) !== finalizeEntityDisplayId(rawNext)
                                                      ? getUniqueDisplayIdSuggestion(activeCollection.id, r.id, rawNext)
                                                      : "";

                                                  setIdSuggestionByCell((prev) => {
                                                    if (!nextSuggestion) {
                                                      const { [cellKey]: _omit, ...rest } = prev;
                                                      return rest;
                                                    }
                                                    return { ...prev, [cellKey]: nextSuggestion };
                                                  });

                                                  setProject((prev) => {
                                                    if (!prev) return prev;
                                                    return {
                                                      ...prev,
                                                      collections: prev.collections.map((c) =>
                                                        c.id !== activeCollection.id
                                                          ? c
                                                          : {
                                                            ...c,
                                                            rows: c.rows.map((row) =>
                                                              row.id === r.id
                                                                ? {
                                                                  ...row,
                                                                  values: {
                                                                    ...row.values,
                                                                    id: normalized,
                                                                  },
                                                                }
                                                                : row
                                                            ),
                                                          }
                                                      ),
                                                    };
                                                  });

                                                  return;
                                                }

                                                const suggestionNow = idSuggestionByCell[cellKey];
                                                if (e.key === "Tab" && suggestionNow) {
                                                  e.preventDefault();

                                                  pendingCellFocusRestoreRef.current = {
                                                    key: cellKey,
                                                    selectionStart: suggestionNow.length,
                                                    selectionEnd: suggestionNow.length,
                                                    t: Date.now(),
                                                  };

                                                  updateCollectionCell(activeCollection.id, r.id, "id", suggestionNow);
                                                  setIdSuggestionByCell((prev) => {
                                                    const { [cellKey]: _omit, ...rest } = prev;
                                                    return rest;
                                                  });
                                                }
                                              }}
                                              onBlur={(e) => {
                                                const finalValue = e.currentTarget.value;
                                                updateCollectionCell(activeCollection.id, r.id, "id", finalValue);

                                                setIdSuggestionByCell((prev) => {
                                                  const { [cellKey]: _omit, ...rest } = prev;
                                                  return rest;
                                                });
                                              }}
                                              title={suggestion ? t("table.suggestedId").replace("{id}", suggestion) : t("table.uniqueId")}
                                              className={"tc-in is-id" + (suggestion ? " is-dup" : "")}
                                              aria-label={f.label}
                                            />

                                            {suffix && (
                                              <div
                                                className="tc-in is-id tc-suffix"
                                              >
                                                <span style={{ visibility: "hidden" }}>{currentValue}</span>
                                                <span style={{ color: "var(--text-dim)" }}>{suffix}</span>
                                              </div>
                                            )}
                                          </div>
                                        );
                                      })()
                                    ) : (
                                      f.type === "bool" ? (
                                        <input
                                          type="checkbox"
                                          data-cellkey={`${activeCollection.id}:${r.id}:${f.id}`}
                                          checked={r.values[f.id] === "true" || r.values[f.id] === 1}
                                          onChange={(e) =>
                                            updateCollectionCell(activeCollection.id, r.id, f.id, e.target.checked ? "true" : "false")
                                          }
                                          className="tc-check"
                                          aria-label={f.label}
                                        />
                                      ) : f.type === "text" ? (
                                        <textarea
                                          data-cellkey={`${activeCollection.id}:${r.id}:${f.id}`}
                                          value={String(r.values[f.id] ?? "")}
                                          onChange={(e) => {
                                            pendingCellFocusRestoreRef.current = {
                                              key: `${activeCollection.id}:${r.id}:${f.id}`,
                                              selectionStart: e.currentTarget.selectionStart,
                                              selectionEnd: e.currentTarget.selectionEnd,
                                              t: Date.now(),
                                            };
                                            updateCollectionCell(activeCollection.id, r.id, f.id, e.target.value);
                                          }}
                                          rows={textCellRows(r.values[f.id])}
                                          className="tc-in"
                                          aria-label={f.label}
                                        />
                                      ) : f.type === "string" && f.id !== "name" ? (
                                        renderLinkedCell(activeCollection.id, r, f.id)
                                      ) : (
                                        <input
                                          data-cellkey={`${activeCollection.id}:${r.id}:${f.id}`}
                                          type={f.type === "number" ? "number" : "text"}
                                          value={String(r.values[f.id] ?? "")}
                                          onChange={(e) => {
                                            pendingCellFocusRestoreRef.current = {
                                              key: `${activeCollection.id}:${r.id}:${f.id}`,
                                              selectionStart: e.currentTarget.selectionStart,
                                              selectionEnd: e.currentTarget.selectionEnd,
                                              t: Date.now(),
                                            };
                                            updateCollectionCell(activeCollection.id, r.id, f.id, e.target.value);
                                          }}
                                          onBlur={f.id === "name" ? (e) => nameFreshRecord(activeCollection.id, r.id, e.currentTarget.value) : undefined}
                                          className="tc-in"
                                          aria-label={f.label}
                                        />
                                      )
                                    )}
                                    {f.id === "name" && (
                                      <button type="button" className="tc-open" tabIndex={-1} data-testid="row-open" title={t("tc.openTip")}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          if (e.altKey) openBeside({ kind: "record", collectionId: activeCollection.id, rowId: r.id });
                                          else openRecordPage(activeCollection.id, r.id);
                                        }}>
                                        <UiIcon name="externalLink" size={12} className="flip-rtl" />{t("lk.open")}
                                      </button>
                                    )}
                                  </td>
                                ))}


                                

                                </>)}
                              </SortableTableRow>
                            ))}
                          </tbody>
                          </SortableContext>
                          </DndContext>
                        </table>
                      </div>
                    </div>
                  ) : null}
                </div>
                )}
      </>
    );
  };

  // Each pane has a slim bar: what it shows, plus Open beside (one pane) or swap /
  // close (two panes).
  const renderPaneBar = (k: PaneKind, i: 0 | 1) => {
    if (!project) return null;
    let icon: UiIconName = "file";
    let crumb = "";
    let title = "";
    let back: (() => void) | null = null;
    let info = false;
    if (k === "page" || k === "page2") {
      const ref = k === "page" ? activePage : otherPage;
      const col = ref && "rowId" in ref ? project.collections.find((c) => c.id === ref.collectionId) : null;
      const row = col && ref && "rowId" in ref ? col.rows.find((r) => r.id === ref.rowId) : null;
      if (col && row) {
        icon = "grid";
        crumb = col.name;
        title = getRowLabel(row) || String(row.values["id"] ?? row.id);
        if (k === "page" && !splitKinds.includes("page2")) back = closeRecordPage;
      } else {
        const d = ref && "docId" in ref ? project.documents.find((x) => x.id === ref.docId) : null;
        crumb = (d?.folderPath ?? []).join(" / ");
        title = d ? d.title || t("common.untitled") : t("tbl.noDoc");
        info = k === "page";
      }
    } else if (k === "data" || k === "data2") {
      const ref = k === "data" ? activeData : otherData;
      if (ref ? "datasetId" in ref : rightShowsDataset) {
        icon = "conditions";
        crumb = t("nav.conditions");
        title = ref && "datasetId" in ref ? datasets.find((d) => d.id === ref.datasetId)?.name ?? "" : "";
      } else {
        const col = ref && "collectionId" in ref ? project.collections.find((c) => c.id === ref.collectionId) : null;
        const assets = !!ref && "assets" in ref && ref.assets;
        icon = assets ? "image" : "table";
        crumb = assets ? t("nav.assets") : (col?.folderPath ?? []).join(" / ");
        title = col?.name ?? "";
      }
    } else {
      icon = dualTool === "timeline" ? "timeline" : "map";
      title = dualTool === "timeline" ? t("term.timeline") : t("term.worldMap");
    }
    return (
      <div className="pane-bar" data-testid={"pane-bar-" + i}>
        {back && (
          <button type="button" className="pane-bar-btn" onClick={back} title={t("record.closePage")} aria-label={t("record.closePage")}>
            <UiIcon name="chevronLeft" size={15} className="flip-rtl" />
          </button>
        )}
        <UiIcon name={icon} size={14} className="pane-bar-icon" />
        {crumb && (
          <>
            <span className="pane-bar-crumb" dir="auto">{crumb}</span>
            <span className="pane-bar-sep">/</span>
          </>
        )}
        <span className="pane-bar-title" dir="auto">{title}</span>
        {info && (
          <span className="infoIcon" tabIndex={0} role="button" aria-label={t("link.howTitle")}>
            i
            <span className="infoTooltip" role="tooltip">
              {t("link.howBody")}
            </span>
          </span>
        )}
        <span className="pane-bar-actions">
          {!split ? (
            <button type="button" className="pane-bar-btn" onClick={() => setQuickOpen("beside")} title={t("beside.openTip")} aria-label={t("beside.openTip")} data-testid="open-beside-button">
              <UiIcon name="splitView" size={15} />
            </button>
          ) : (
            <>
              <button type="button" className="pane-bar-btn" onClick={swapPanes} title={t("beside.swap")} aria-label={t("beside.swap")} data-testid={"pane-swap-" + i}>
                <UiIcon name="swap" size={15} />
              </button>
              <button type="button" className="pane-bar-btn" onClick={() => closePane(i)} title={t("beside.closePane")} aria-label={t("beside.closePane")} data-testid={"pane-close-" + i}>
                <UiIcon name="x" size={15} />
              </button>
            </>
          )}
        </span>
      </div>
    );
  };

  const renderPanes = () => {
    const side = panelSizes[0] ?? 20;
    return splitKinds.map((k, idx) => {
      const i = idx as 0 | 1;
      return (
        <React.Fragment key={"pane" + i}>
          {i > 0 && <PanelResizeHandle className="resize-handle" />}
          <Panel id={"pane-" + i} order={2 + i} defaultSize={splitKinds.length > 1 ? (100 - side) / 2 : 100 - side} minSize={24}>
            <div
              className={"pane" + (split && split.focus === i ? " is-focus" : "")}
              data-testid={"pane-" + i}
              data-pane-kind={k}
              onMouseDownCapture={(e) => {
                if (e.altKey) besideAltAtRef.current = Date.now(); // Alt+click = open beside, not edit
                focusPane(i);
              }}
              // Tabbing into the second table / condition makes it the active one too.
              onFocusCapture={() => { if (k === "data2") focusPane(i); }}
            >
              {renderPaneBar(k, i)}
              <div className="pane-body">
                {k === "page"
                  ? renderPageSlot(activePage, true)
                  : k === "page2"
                    ? renderPageSlot(otherPage, false)
                    : k === "data"
                      ? renderDataSlot(activeData)
                      : k === "data2"
                        ? renderDataSlot(otherData)
                        : renderToolSlot()}
              </div>
            </div>
          </Panel>
        </React.Fragment>
      );
    });
  };


  // The sidebar (trees, search, rail). Rendered in the left panel, or in a drawer on phones.
  const renderSidebar = () => (
                  <div className={"sb-wrap" + (isRail ? " is-rail" : "")}>
                  {isRail && (
                    <nav className="sb-rail" aria-label={t("side.sections")} data-testid="sidebar-rail">
                      {([
                        ["docs", "file", t("nav.documents"), project?.documents.length ?? 0],
                        ["db", "table", t("nav.database"), project?.collections.length ?? 0],
                        ["assets", "image", t("nav.assets"), assetFileCount],
                        ["conds", "conditions", t("nav.conditions"), datasetCount],
                      ] as [string, React.ComponentProps<typeof UiIcon>["name"], string, number][]).map(([key, icon, label, n]) => (
                        <button key={key} type="button" className={"sb-rail-btn" + (railSection === key ? " is-on" : "")}
                          aria-pressed={railSection === key} aria-label={label} data-testid={"rail-" + key}
                          onClick={() => setRailSection(key)}>
                          <UiIcon name={icon} size={19} />
                          <span className="sb-rail-tip">{label} <b>{n}</b></span>
                        </button>
                      ))}
                      <span style={{ flex: 1 }} />
                      <button type="button" className="sb-rail-btn" aria-label={t("qo.placeholder")} onClick={() => setQuickOpen(true)} data-testid="rail-search">
                        <UiIcon name="search" size={18} />
                        <span className="sb-rail-tip">{t("qo.placeholder")} <b>{/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘K" : "Ctrl K"}</b></span>
                      </button>
                    </nav>
                  )}
                  <div
                    className="sb-body"
                    style={{
                      height: "100%",
                      padding: "12px",
                      boxSizing: "border-box",
                      overflowY: "auto",
                      overflowX: "hidden",
                    }}
                  >
                    {!isRail && (
                    <button type="button" className="sb-search" onClick={() => setQuickOpen(true)} data-testid="quick-open-button">
                      <UiIcon name="search" size={15} />
                      <span>{t("qo.placeholder")}</span>
                      <kbd>{/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘K" : "Ctrl K"}</kbd>
                    </button>
                    )}

                    {renderSideHead("docs", t("nav.documents"), t("side.aboutDocsBody"), project?.documents.length ?? 0, (
                      <>
                        <button type="button" className="sb-ib" onClick={() => addDocument()}
                          title={atFreeDocLimit ? (isGuest ? t("side.docLimitGuest") : t("side.docLimitFree")).replace("{n}", String(FREE_DOC_LIMIT)) : t("side.newDocument")}
                          aria-label={t("side.newDocument")}>
                          <IconNewNote />
                        </button>
                        <button type="button" className="sb-ib" onClick={() => addFolder("doc", [])} title={t("side.newFolder")} aria-label={t("side.newFolder")}>
                          <IconNewFolder />
                        </button>
                      </>
                    ))}

                    {sectionOpen("docs") && (<>
                    <DndContext sensors={dndSensors} collisionDetection={closestCenter} onDragStart={handleDocTreeDragStart} onDragEnd={handleDocTreeDragEnd} onDragCancel={() => setDragLabel(null)}>
                    <TreeRootDroppable id="doc-root">
                      {documentTreeRows.map((row) => {
                        if (row.kind === "folder") {
                          const pathKey = row.path.join("/");
                          return (
                            <TreeRow
                              key={"f:" + pathKey}
                              dragId={"docfolder:" + pathKey}
                              dropId={"docfolder:" + pathKey}
                              selected={treeSelection.has("docfolder:" + pathKey)}
                              onClick={(e) => {
                                if (handleTreeRowClick(e, "doc", "docfolder:" + pathKey)) return;
                                setCollapsedDocumentGroups((prev) => ({ ...prev, [pathKey]: !prev[pathKey] }));
                              }}
                              onContextMenu={(e) => {
                                e.preventDefault();
                                setTreeCtxMenu({ x: e.clientX, y: e.clientY, kind: "doc", targetType: "folder", path: row.path });
                              }}
                              onDoubleClick={() => setInlineRename({ kind: "docfolder", id: pathKey })}
                              onRenameKey={() => setInlineRename({ kind: "docfolder", id: pathKey })}
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: 6,
                                paddingInlineStart: 6 + row.depth * 14,
                                paddingInlineEnd: 4,
                                height: 28,
                                cursor: "pointer",
                                borderRadius: 6,
                                color: "var(--text-2)",
                                background: treeSelection.has("docfolder:" + pathKey) ? "var(--bg-row-sel)" : undefined,
                              }}
                            >
                              <span className="sb-chev-sm">{row.collapsed ? <UiIcon name="chevronRight" size={12} className="flip-rtl" /> : <UiIcon name="chevronDown" size={12} />}</span>
                              <span style={{ display: "flex", opacity: 0.6, flexShrink: 0 }}><IconFolder /></span>
                              {inlineRename?.kind === "docfolder" && inlineRename.id === pathKey
                                ? <InlineRename value={row.name} onDone={(v) => { setInlineRename(null); if (v) void renameFolder("doc", row.path, v); }} />
                                : <span className="sb-name sb-folder-name">{row.name}</span>}
                              <span className="sb-count">{row.count}</span>
                              <button type="button" className="sb-more" title={t("side.newDocInFolder")} aria-label={t("side.newDocInFolder")}
                                onPointerDown={(e) => e.stopPropagation()}
                                onClick={(e) => { e.stopPropagation(); addDocument(row.path); }}>
                                <UiIcon name="plus" size={14} />
                              </button>
                            </TreeRow>
                          );
                        }
                        const d = row.doc;
                        const selected = d.id === activeDocId && focusedPaneKind === "page" && !showRecordPage;
                        return (
                          <TreeRow
                            key={d.id}
                            dragId={"docitem:" + d.id}
                            selected={treeSelection.has("docitem:" + d.id)}
                            onClick={(e) => {
                              if (e.altKey) { openBeside({ kind: "doc", id: d.id }); return; }
                              if (handleTreeRowClick(e, "doc", "docitem:" + d.id)) return;
                              if (focusOtherPageIfShowing({ docId: d.id })) return;
                              pageIntoFocusedPane({ docId: d.id });
                              setActiveDocId(d.id);
                              setFocusView("doc");
                              setRecordPage(null); // selecting a document returns from a record page
                            }}
                            onContextMenu={(e) => { e.preventDefault(); setTreeCtxMenu({ x: e.clientX, y: e.clientY, kind: "doc", targetType: "item", id: d.id }); }}
                            current={selected}
                            onDoubleClick={() => setInlineRename({ kind: "doc", id: d.id })}
                            onRenameKey={() => setInlineRename({ kind: "doc", id: d.id })}
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: 6,
                              paddingInlineStart: 6 + row.depth * 14 + 16,
                              paddingInlineEnd: 4,
                              height: 28,
                              cursor: "pointer",
                              borderRadius: 6,
                              background: treeSelection.has("docitem:" + d.id) ? "var(--bg-row-sel)" : undefined,
                            }}
                          >
                            <span style={{ display: "flex", opacity: 0.55, flexShrink: 0 }}><IconFile /></span>
                            {inlineRename?.kind === "doc" && inlineRename.id === d.id
                              ? <InlineRename value={d.title} onDone={(v) => { setInlineRename(null); if (v) void renameDocument(d.id, v); }} />
                              : <span className="sb-name">{d.title}</span>}
                            {wikiIsPublished && publicDocIdSet.has(d.id) && (
                              <span style={{ flexShrink: 0, borderRadius: 999, border: "1px solid var(--accent)", background: "var(--accent-bg-2)", color: "var(--accent-text)", padding: "1px 6px", fontSize: 9, fontWeight: 800 }} title={t("side.publicTip")}>{t("side.public")}</span>
                            )}
                            <button type="button" className="sb-more" title={t("common.actions")} aria-label={t("common.actions")}
                              onPointerDown={(e) => e.stopPropagation()}
                              onClick={(e) => { e.stopPropagation(); const r = e.currentTarget.getBoundingClientRect(); setTreeCtxMenu({ x: r.left, y: r.bottom, kind: "doc", targetType: "item", id: d.id }); }}>
                              <UiIcon name="more" size={15} />
                            </button>
                          </TreeRow>
                        );
                      })}
                    </TreeRootDroppable>
                    <DragOverlay dropAnimation={null}>
                      {dragLabel && (
                        <div style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "4px 10px", borderRadius: 6, background: "var(--bg-elevated)", border: "1px solid var(--accent)", boxShadow: "0 6px 16px var(--overlay-3)", fontSize: 13, fontWeight: 600, color: "var(--text)", cursor: "grabbing" }}>
                          <span>{dragLabel.icon}</span>
                          <span style={{ maxWidth: 200, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{dragLabel.text}</span>
                        </div>
                      )}
                    </DragOverlay>
                    </DndContext>
                    </>)}

                    {renderSideHead("db", t("nav.database"), t("side.aboutDbBody"), project?.collections.length ?? 0, (
                      <>
                        <button type="button" className="sb-ib" onClick={() => addCollection()} title={t("side.newTable")} aria-label={t("side.newTable")}>
                          <IconNewCollection />
                        </button>
                        <button type="button" className="sb-ib" onClick={() => addFolder("col", [])} title={t("side.newFolder")} aria-label={t("side.newFolder")}>
                          <IconNewFolder />
                        </button>
                      </>
                    ))}

                    {sectionOpen("db") && (<>
                    <DndContext sensors={dndSensors} collisionDetection={closestCenter} onDragStart={handleColTreeDragStart} onDragEnd={handleColTreeDragEnd} onDragCancel={() => setDragLabel(null)}>
                    <TreeRootDroppable id="col-root">
                      {collectionTreeRows.map((row) => {
                        if (row.kind === "folder") {
                          const pathKey = row.path.join("/");
                          return (
                            <TreeRow
                              key={"f:" + pathKey}
                              dragId={"colfolder:" + pathKey}
                              dropId={"colfolder:" + pathKey}
                              selected={treeSelection.has("colfolder:" + pathKey)}
                              onClick={(e) => {
                                if (handleTreeRowClick(e, "col", "colfolder:" + pathKey)) return;
                                setCollapsedCollectionGroups((prev) => ({ ...prev, [pathKey]: !prev[pathKey] }));
                              }}
                              onContextMenu={(e) => {
                                e.preventDefault();
                                setTreeCtxMenu({ x: e.clientX, y: e.clientY, kind: "col", targetType: "folder", path: row.path });
                              }}
                              onDoubleClick={() => setInlineRename({ kind: "colfolder", id: pathKey })}
                              onRenameKey={() => setInlineRename({ kind: "colfolder", id: pathKey })}
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: 6,
                                paddingInlineStart: 6 + row.depth * 14,
                                paddingInlineEnd: 4,
                                height: 28,
                                cursor: "pointer",
                                borderRadius: 6,
                                color: "var(--text-2)",
                                background: treeSelection.has("colfolder:" + pathKey) ? "var(--bg-row-sel)" : undefined,
                              }}
                            >
                              <span className="sb-chev-sm">{row.collapsed ? <UiIcon name="chevronRight" size={12} className="flip-rtl" /> : <UiIcon name="chevronDown" size={12} />}</span>
                              <span style={{ display: "flex", opacity: 0.6, flexShrink: 0 }}><IconFolder /></span>
                              {inlineRename?.kind === "colfolder" && inlineRename.id === pathKey
                                ? <InlineRename value={row.name} onDone={(v) => { setInlineRename(null); if (v) void renameFolder("col", row.path, v); }} />
                                : <span className="sb-name sb-folder-name">{row.name}</span>}
                              <span className="sb-count">{row.count}</span>
                              <button type="button" className="sb-more" title={t("side.newTableInFolder")} aria-label={t("side.newTableInFolder")}
                                onPointerDown={(e) => e.stopPropagation()}
                                onClick={(e) => { e.stopPropagation(); addCollection(row.path); }}>
                                <UiIcon name="plus" size={14} />
                              </button>
                            </TreeRow>
                          );
                        }
                        const c = row.collection;
                        // While the table shows its asset browser, the Assets tree marks it, not the Database tree.
                        const selected = c.id === activeCollectionId && focusedPaneKind === "data" && !rightShowsDataset && !showAssetBrowser;
                        return (
                          <TreeRow
                            key={c.id}
                            dragId={"colitem:" + c.id}
                            selected={treeSelection.has("colitem:" + c.id)}
                            onClick={(e) => {
                              if (e.altKey) { openBeside({ kind: "table", id: c.id }); return; }
                              if (handleTreeRowClick(e, "col", "colitem:" + c.id)) return;
                              if (focusOtherDataIfShowing({ collectionId: c.id, assets: false })) return;
                              setAssetBrowserCol(null);
                              setActiveCollectionId(c.id);
                              setFocusView("collection");
                            }}
                            onContextMenu={(e) => { e.preventDefault(); setTreeCtxMenu({ x: e.clientX, y: e.clientY, kind: "col", targetType: "item", id: c.id }); }}
                            current={selected}
                            onDoubleClick={() => setInlineRename({ kind: "col", id: c.id })}
                            onRenameKey={() => setInlineRename({ kind: "col", id: c.id })}
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: 7,
                              paddingInlineStart: 6 + row.depth * 14 + 16,
                              paddingInlineEnd: 4,
                              height: 28,
                              cursor: "pointer",
                              borderRadius: 6,
                              background: treeSelection.has("colitem:" + c.id) ? "var(--bg-row-sel)" : undefined,
                            }}
                          >
                            <span style={{ width: 9, height: 9, borderRadius: 999, background: c.color, flexShrink: 0 }} />
                            {inlineRename?.kind === "col" && inlineRename.id === c.id
                              ? <InlineRename value={c.name} onDone={(v) => { setInlineRename(null); if (v) void renameCollection(c.id, v); }} />
                              : <span className="sb-name">{c.name}</span>}
                            <span className="sb-count" title={t("side.recordCount").replace("{n}", String(c.rows.length))}>{c.rows.length}</span>
                            {wikiIsPublished && publicCollectionIdSet.has(c.id) && (
                              <span style={{ flexShrink: 0, borderRadius: 999, border: "1px solid rgba(79,140,255,0.35)", background: "rgba(79,140,255,0.12)", color: "var(--accent-text)", padding: "1px 6px", fontSize: 9, fontWeight: 800 }} title={t("side.publicTip")}>{t("side.public")}</span>
                            )}
                            <button type="button" className="sb-more" title={t("common.actions")} aria-label={t("common.actions")}
                              onPointerDown={(e) => e.stopPropagation()}
                              onClick={(e) => { e.stopPropagation(); const r = e.currentTarget.getBoundingClientRect(); setTreeCtxMenu({ x: r.left, y: r.bottom, kind: "col", targetType: "item", id: c.id }); }}>
                              <UiIcon name="more" size={15} />
                            </button>
                          </TreeRow>
                        );
                      })}
                    </TreeRootDroppable>
                    <DragOverlay dropAnimation={null}>
                      {dragLabel && (
                        <div style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "4px 10px", borderRadius: 6, background: "var(--bg-elevated)", border: "1px solid var(--accent)", boxShadow: "0 6px 16px var(--overlay-3)", fontSize: 13, fontWeight: 600, color: "var(--text)", cursor: "grabbing" }}>
                          <span>{dragLabel.icon}</span>
                          <span style={{ maxWidth: 200, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{dragLabel.text}</span>
                        </div>
                      )}
                    </DragOverlay>
                    </DndContext>
                    </>)}

                    {(showAssetsTree || isRail) && (
                      <>
                        {renderSideHead("assets", t("nav.assets"), t("side.aboutAssetsBody"), assetFileCount, null)}

                        {sectionOpen("assets") && <div style={{ display: "flex", flexDirection: "column", gap: 1 }}>
                          {assetsTreeRows.length === 0 && (
                            <div style={{ fontSize: 12, opacity: 0.55, padding: "4px 6px" }}>{t("side.noAssets")}</div>
                          )}
                          {assetsTreeRows.map((row) => {
                            if (row.kind === "collection") {
                              const key = `col:${row.colId}`;
                              const color = project?.collections.find((c) => c.id === row.colId)?.color;
                              return (
                                <div key={key} className={"treeRow" + (focusedPaneKind === "data" && !rightShowsDataset && showAssetBrowser && assetBrowserCol === row.colId ? " is-current" : "")} role="button" tabIndex={0}
                                  data-testid="side-asset-table" title={t("ab.openTip")}
                                  onClick={(e) => { if (e.altKey) openBeside({ kind: "table", id: row.colId, assets: true }); else openAssetBrowser(row.colId); }}
                                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openAssetBrowser(row.colId); } }}
                                  style={{ display: "flex", alignItems: "center", gap: 7, paddingInlineStart: 6, paddingInlineEnd: 6, height: 28, cursor: "pointer", borderRadius: 6, color: "var(--text-2)" }}>
                                  <button type="button" className="sb-chev-btn sb-chev-sm" aria-label={row.collapsed ? t("side.showFiles") : t("side.hideFiles")}
                                    onClick={(e) => { e.stopPropagation(); setCollapsedAssetGroups((p) => ({ ...p, [key]: !(p[key] ?? true) })); }}>
                                    {row.collapsed ? <UiIcon name="chevronRight" size={12} className="flip-rtl" /> : <UiIcon name="chevronDown" size={12} />}
                                  </button>
                                  <span style={{ width: 9, height: 9, borderRadius: 999, background: color, flexShrink: 0 }} />
                                  <span className="sb-name">{row.name}</span>
                                  <span className="sb-count">{row.count}</span>
                                </div>
                              );
                            }
                            if (row.kind === "entity") {
                              const key = `ent:${row.colId}:${row.rowId}`;
                              const ent = project?.collections.find((c) => c.id === row.colId)?.rows.find((r) => r.id === row.rowId);
                              const icon = ent?.assets?.find((x) => x.id === ent.profileAssetId) ?? ent?.assets?.find((x) => (x.mime || "").startsWith("image/"));
                              const isCurrent = recordPage?.collectionId === row.colId && recordPage?.rowId === row.rowId && showRecordPage && focusedPaneKind === "page";
                              return (
                                <div key={key} className={"treeRow" + (isCurrent ? " is-current" : "")} role="button" tabIndex={0} data-testid="side-asset-record"
                                  onClick={() => openRecordPage(row.colId, row.rowId)}
                                  onKeyDown={(e) => { if (e.key === "Enter") openRecordPage(row.colId, row.rowId); }}
                                  onContextMenu={(e) => { e.preventDefault(); setAssetCtxMenu({ kind: "entity", colId: row.colId, rowId: row.rowId, x: e.clientX, y: e.clientY }); }}
                                  onDragOver={(e) => { if (Array.from(e.dataTransfer.types).includes("Files")) { e.preventDefault(); e.currentTarget.classList.add("is-drop"); } }}
                                  onDragLeave={(e) => e.currentTarget.classList.remove("is-drop")}
                                  onDrop={(e) => { e.preventDefault(); e.currentTarget.classList.remove("is-drop"); if (e.dataTransfer.files?.length) void addAssetsToEntity(row.colId, row.rowId, e.dataTransfer.files); }}
                                  title={t("side.assetRecordTip")}
                                  style={{ display: "flex", alignItems: "center", gap: 7, paddingInlineStart: 20, paddingInlineEnd: 4, height: 30, cursor: "pointer", borderRadius: 6 }}>
                                  <button type="button" className="sb-chev-btn" aria-label={row.collapsed ? t("side.showFiles") : t("side.hideFiles")}
                                    onClick={(e) => { e.stopPropagation(); setCollapsedAssetGroups((p) => ({ ...p, [key]: !(p[key] ?? true) })); }}>
                                    {row.collapsed ? <UiIcon name="chevronRight" size={12} className="flip-rtl" /> : <UiIcon name="chevronDown" size={12} />}
                                  </button>
                                  {icon
                                    ? <AssetThumb item={{ kind: "file", key: icon.id, asset: icon }} getUrl={assetUrlFor} size={20} radius={5} checker={false} />
                                    : <span style={{ opacity: 0.5, display: "flex", width: 20, justifyContent: "center" }}><IconFile /></span>}
                                  <span className="sb-name" style={{ fontWeight: 600 }}>{row.label}</span>
                                  <span className="sb-count">{row.count}</span>
                                  <button type="button" className="sb-more" title={t("common.actions")} aria-label={t("common.actions")} data-assetkebab
                                    onClick={(e) => { e.stopPropagation(); const r = e.currentTarget.getBoundingClientRect(); setAssetCtxMenu({ kind: "entity", colId: row.colId, rowId: row.rowId, x: r.left, y: r.bottom }); }}>
                                    <UiIcon name="more" size={15} />
                                  </button>
                                </div>
                              );
                            }
                            // file row
                            const a = row.asset;
                            return (
                              <div key={a.id} className="treeRow" role="button" tabIndex={0} data-testid="side-asset-file"
                                onClick={() => openAssetPreview(row.colId, row.rowId, a.id)}
                                onKeyDown={(e) => { if (e.key === "Enter") openAssetPreview(row.colId, row.rowId, a.id); }}
                                onContextMenu={(e) => { e.preventDefault(); setAssetCtxMenu({ kind: "asset", colId: row.colId, rowId: row.rowId, assetId: a.id, x: e.clientX, y: e.clientY }); }}
                                title={a.name}
                                style={{ display: "flex", alignItems: "center", gap: 7, paddingInlineStart: 44, paddingInlineEnd: 4, height: 28, borderRadius: 6, cursor: "pointer" }}>
                                <AssetThumb item={{ kind: "file", key: a.id, asset: a }} getUrl={assetUrlFor} size={18} radius={4} checker={false} />
                                <span className="sb-name" dir="auto" style={{ fontSize: 12.5, color: "var(--text-2)" }}>{a.name}</span>
                                <button type="button" className="sb-more" title={t("common.actions")} aria-label={t("common.actions")} data-assetkebab
                                  onClick={(e) => { e.stopPropagation(); const r = e.currentTarget.getBoundingClientRect(); setAssetCtxMenu({ kind: "asset", colId: row.colId, rowId: row.rowId, assetId: a.id, x: r.left, y: r.bottom }); }}>
                                  <UiIcon name="more" size={15} />
                                </button>
                              </div>
                            );
                          })}
                        </div>}
                      </>
                    )}

                    {(showDialogueTree || isRail) && (
                      <>
                        {renderSideHead("conds", t("nav.conditions"), t("side.aboutCondsBody"), datasetCount, (
                          <button type="button" className="sb-ib" onClick={addDataset} title={t("dlg.newCondition")} aria-label={t("dlg.newCondition")}>
                            <IconNewDataset />
                          </button>
                        ))}

                        {sectionOpen("conds") && <div style={{ display: "flex", flexDirection: "column", gap: 1 }}>
                          {datasetTreeRows.length === 0 && (
                            <div style={{ fontSize: 12, opacity: 0.55, padding: "4px 6px" }}>{t("side.noConds")}</div>
                          )}
                          {datasetTreeRows.map((row) => {
                            if (row.kind === "leaf") {
                              return (
                                <div key={row.key} className="treeRow"
                                  onClick={(e) => { if (e.altKey) openBeside({ kind: "condition", id: row.datasetId }); else openDataset(row.datasetId); }}
                                  title={row.text}
                                  style={{ display: "flex", alignItems: "center", gap: 6, paddingLeft: 6 + row.depth * 14 + 4, paddingRight: 6, minHeight: 24, borderRadius: 6, cursor: "pointer" }}>
                                  <span style={{ opacity: 0.4, flexShrink: 0 }}>›</span>
                                  <span style={{ fontSize: 12, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1, minWidth: 0, opacity: 0.7 }}>{row.text}</span>
                                </div>
                              );
                            }
                            if (row.kind === "dataset") {
                              const selected = activeDatasetId === row.datasetId && rightShowsDataset && focusedPaneKind === "data";
                              return (
                                <div key={"ds:" + row.datasetId} className="treeRow"
                                  onClick={(e) => { if (e.altKey) openBeside({ kind: "condition", id: row.datasetId }); else openDataset(row.datasetId); }}
                                  onContextMenu={(e) => { e.preventDefault(); renameDataset(row.datasetId); }}
                                  title={t("side.openCondTip")}
                                  style={{ display: "flex", alignItems: "center", gap: 6, paddingLeft: 6, paddingRight: 6, height: 26, cursor: "pointer", borderRadius: 6, color: "var(--text)", background: selected ? "var(--bg-row-sel)" : undefined }}>
                                  <span
                                    onClick={(e) => { e.stopPropagation(); setCollapsedDialogueGroups((p) => ({ ...p, ["ds:" + row.datasetId]: !(p["ds:" + row.datasetId] ?? true) })); }}
                                    style={{ fontSize: 10, opacity: 0.7, width: 10, flexShrink: 0 }}
                                  >{row.collapsed ? "▸" : "▾"}</span>
                                  <span style={{ display: "flex", opacity: 0.6, flexShrink: 0 }}><IconChat /></span>
                                  <span style={{ fontSize: 13, fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1, minWidth: 0 }}>{row.name}</span>
                                  <span style={{ fontSize: 11, opacity: 0.5, flexShrink: 0 }}>{row.count}</span>
                                </div>
                              );
                            }
                            return (
                              <div key={"g:" + row.key} className="treeRow"
                                onClick={() => setCollapsedDialogueGroups((p) => ({ ...p, [row.key]: !(p[row.key] ?? true) }))}
                                style={{ display: "flex", alignItems: "center", gap: 6, paddingLeft: 6 + row.depth * 14, paddingRight: 6, height: 26, cursor: "pointer", borderRadius: 6, color: "var(--text-2)" }}>
                                <span style={{ fontSize: 10, opacity: 0.7, width: 10, flexShrink: 0 }}>{row.collapsed ? "▸" : "▾"}</span>
                                <span style={{ display: "flex", opacity: 0.6, flexShrink: 0 }}><IconFolder /></span>
                                <span style={{ fontSize: 13, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1, minWidth: 0 }}>
                                  {row.fieldLabel && (
                                    <span style={{ opacity: 0.5, fontWeight: 500 }}>{row.fieldLabel}: </span>
                                  )}
                                  {row.label}
                                </span>
                                <span style={{ fontSize: 11, opacity: 0.5, flexShrink: 0 }}>{row.count}</span>
                              </div>
                            );
                          })}
                        </div>}
                      </>
                    )}
                  </div>
                  </div>
  );

  return (
    <LinkPickerContext.Provider value={linkPickerServices}>
    <div style={{ height: "100vh", width: "100vw", fontFamily: "system-ui", backgroundColor: "var(--bg)", color: "var(--text)" }}>
      {personaPromptOpen && <PersonaPrompt onDone={handlePersonaDone} />}
      {welcomeMode && (
        <WelcomeFlow
          mode={welcomeMode}
          onDone={finishWelcome}
          onExplore={leaveWelcomeForExample}
          onBlank={welcomeBlank}
          onCancel={welcomeMode === "restart" ? () => setWelcomeMode(null) : undefined}
          onSignIn={isGuest && onRequestSignup ? () => { track("welcome_sign_in"); onRequestSignup(); } : undefined}
        />
      )}
      {!welcomeMode && firstSteps && firstStepsDone && (
        <FirstStepsCard
          done={firstStepsDone}
          steps={isDesktop ? DESKTOP_FIRST_STEPS : undefined}
          onAccount={isGuest && onRequestSignup ? () => { track("account_prompt_accepted", { reason: "first_steps" }); onRequestSignup(); } : undefined}
          onDismiss={() => { track("first_steps_dismissed"); setFirstSteps(() => null); }}
          actions={{ files: openEngineFiles, ai: () => setAiMenuNonce((n) => n + 1) }}
        />
      )}
      {!welcomeMode && firstSteps && !firstSteps.tipsDone && !isPhone && (
        <CoachTips
          tips={[
            { selector: "[data-entity-link]", title: t("ct.linkTitle"), body: t("ct.linkBody") },
            { selector: '[data-testid="side-head-db"]', title: t("ct.dbTitle"), body: t("ct.dbBody") },
            { selector: '[data-tour="tools"]', title: t("ct.toolsTitle"), body: t("ct.toolsBody") },
          ]}
          onDone={() => setFirstSteps((st) => (st ? { ...st, tipsDone: true } : st))}
        />
      )}
      {startOverOpen && project && (
        <StartOverDialog projectName={project.name} replaces={startOverReplaces} onChoose={(c) => void chooseStartOver(c)} onClose={() => setStartOverOpen(false)} />
      )}
      {guideOpen && <GuideDialog onClose={() => setGuideOpen(false)} />}
      {helpCenter && (
        <HelpCenter
          initial={helpCenter.id}
          isDesktop={isDesktop}
          available={helpActions}
          onClose={() => setHelpCenter(null)}
          onAction={runHelpAction}
        />
      )}

      {/* What came in from RPG Maker's database (desktop; tables synced into it). */}
      {rmReport && (() => {
        const lines: { key: string; text: string; warn?: boolean }[] = [
          ...rmReport.changes.map((c, i) => ({
            key: "c" + i,
            text: c.kind === "imported"
              ? t("rm.imported").replace("{item}", c.item).replace("{n}", (c.fields ?? [])[0] ?? "")
              : c.kind === "removed"
              ? t("rm.removed").replace("{item}", c.item)
              : t("rm.edited").replace("{item}", c.item).replace("{fields}", (c.fields ?? []).join(", ")),
          })),
          ...rmReport.conflicts.map((c, i) => ({
            key: "x" + i,
            warn: true,
            text: t(c.kind === "stale" ? "rm.stale" : "rm.both").replace("{item}", c.item).replace("{field}", c.field).replace("{ours}", c.ours).replace("{theirs}", c.theirs),
          })),
        ];
        const shown = lines.slice(0, 6);
        return (
          <div className="rm-report" role="status" data-testid="rm-report">
            <div className="rm-report-head">
              <span className="rm-report-badge" aria-hidden>RM</span>
              <b>{t("rm.title")}</b>
              <button type="button" className="rm-report-x" onClick={() => setRmReport(null)} aria-label={t("rm.close")}>✕</button>
            </div>
            <ul>
              {shown.map((l) => <li key={l.key} className={l.warn ? "is-warn" : ""}>{l.text}</li>)}
              {lines.length > shown.length && <li className="is-more">{t("ef.more").replace("{n}", String(lines.length - shown.length))}</li>}
            </ul>
          </div>
        );
      })()}

      {/* Desktop sign-in modal (also reachable in-app via the profile menu / sync chip) */}
      {signInModalNode}
      {syncOverlaysNode}

      {/* Top bar */}
      <div
        className="app-topbar"
        style={{
          height: 44,
          borderBottom: "1px solid var(--border-2)",
          backgroundColor: "var(--bg-panel)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "0 12px",
          boxSizing: "border-box",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 2, minWidth: 0 }}>
          {isPhone && (
            <button type="button" className="m-burger" onClick={() => setDrawerOpen((v) => !v)} aria-label={t("side.openDrawer")} aria-expanded={drawerOpen} data-testid="phone-drawer-btn">
              <UiIcon name="sidebar" />
            </button>
          )}
          {/* Profile button */}
          <div ref={profileMenuRef} data-topmenu="profile" style={{ position: "relative", marginInlineEnd: 6 }}>
            <button
              type="button"
              onClick={() => {
                if (!profileMenuOpen) markSupportSeen();
                setProfileMenuOpen((v) => !v);
              }}
              style={{
                borderRadius: 999,
                border: "1px solid var(--border-2)",
                backgroundColor: "var(--bg-elevated)",
                color: "var(--text)",
                cursor: "pointer",
                width: 34,
                height: 34,
                padding: 0,
                overflow: "hidden",
                display: "grid",
                placeItems: "center",
              }}
              title={t("acct.profile")}
            >
              {isDesktop ? (
                syncSession ? (
                  // Signed in to a web account on desktop — show its profile picture,
                  // falling back to the account initial.
                  avatarUrl ? (
                    <img src={avatarUrl} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                  ) : (
                    <span style={{ fontSize: 14, fontWeight: 700, opacity: 0.9 }}>
                      {(syncSession.user?.email ?? "U").trim().charAt(0).toUpperCase()}
                    </span>
                  )
                ) : (
                  <img src="/rpgst_logo.png" alt="RPG Story Toolkit" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                )
              ) : isGuest ? (
                // Guests have no account yet — show a neutral silhouette.
                <UiIcon name="user" size={17} style={{ opacity: 0.75 }} />
              ) : avatarUrl ? (
                <img src={avatarUrl} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              ) : (
                <span style={{ fontSize: 14, fontWeight: 700, opacity: 0.9 }}>{avatarLabel}</span>
              )}
            </button>

            {/* Notification badge for free web users (clears once they open the menu) */}
            {!isDesktop && !profile?.is_pro && !supportSeen && !firstSession && (
              <span
                aria-hidden
                style={{
                  position: "absolute",
                  top: -4,
                  right: -4,
                  minWidth: 16,
                  height: 16,
                  padding: "0 4px",
                  borderRadius: 999,
                  background: "#e5484d",
                  color: "#fff",
                  fontSize: 10,
                  fontWeight: 800,
                  display: "grid",
                  placeItems: "center",
                  border: "1.5px solid var(--bg)",
                  pointerEvents: "none",
                }}
              >
                1
              </span>
            )}

            {profileMenuOpen && (
              <div
                className="app-menu"
                role="menu"
                aria-label={t("acct.profile")}
                onKeyDown={menuKeyNav}
                style={{ width: !isDesktop && !profile?.is_pro ? 360 : 280, padding: 8, zIndex: 50 }}
              >
                {!isDesktop && !profile?.is_pro && (
                  <BreakEvenBar costs={MONTHLY_COSTS} earningsPct={MONTHLY_EARNINGS_PCT} />
                )}

                {isDesktop && (
                  <div style={{ fontSize: 12, opacity: 0.9, padding: "2px 9px 8px" }}>
                    {syncSession ? (
                      <>
                        <div style={{ fontWeight: 700 }}>{syncSession.user?.email ?? t("profile.signedIn")}</div>
                        <div style={{ opacity: 0.7 }}>{syncIsPro ? t("profile.proAccount") : t("profile.freeAccount")}</div>
                      </>
                    ) : (
                      <>
                        <div style={{ fontWeight: 700 }}>{t("profile.notSignedIn")}</div>
                        <div style={{ opacity: 0.7 }}>{t("profile.localOnly")}</div>
                      </>
                    )}
                  </div>
                )}

                {!isDesktop && !isGuest && (
                  <div style={{ fontSize: 12, opacity: 0.9, padding: "2px 9px 8px" }}>
                    <div style={{ fontWeight: 700 }}>{profile?.username ?? emailToDefaultUsername(userEmail)}</div>
                    <div style={{ opacity: 0.7 }}>{userEmail ?? t("profile.noEmail")}</div>
                  </div>
                )}

                {!isDesktop && isGuest && (
                  <div style={{ fontSize: 12, opacity: 0.9, padding: "2px 9px 8px" }}>
                    <div style={{ fontWeight: 700 }}>{t("profile.guest")}</div>
                    <div style={{ opacity: 0.7 }}>{t("profile.guestNote")}</div>
                  </div>
                )}

                <div style={{ display: "flex", flexDirection: "column", gap: 1 }}>
                  {isDesktop && !syncSession && (
                    <button
                      type="button"
                      onClick={() => { setProfileMenuOpen(false); setSignInModalOpen(true); }}
                      role="menuitem" className="app-menu-item is-accent"
                    >
                      <UiIcon name="cloud" />{t("profile.signInToSync")}
                    </button>
                  )}

                  {isDesktop && syncSession && (
                    <a
                      href="https://app.rpgstorytoolkit.com"
                      target="_blank"
                      rel="noreferrer"
                      onClick={() => setProfileMenuOpen(false)}
                      role="menuitem" className="app-menu-item"
                    >
                      <UiIcon name="settings" /><span className="app-menu-label">{t("profile.accountSettingsWeb")}</span><UiIcon name="externalLink" size={13} style={{ opacity: 0.6 }} />
                    </a>
                  )}

                  {!isDesktop && isGuest && (
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        onRequestSignup?.();
                      }}
                      role="menuitem" className="app-menu-item is-accent"
                    >
                      <UiIcon name="user" />{t("profile.createAccount")}
                    </button>
                  )}

                  {!isDesktop && !isGuest && (
                  <button
                    type="button"
                    onClick={openProfileModal}
                    role="menuitem" className="app-menu-item"
                  >
                    <UiIcon name="settings" />{t("profile.profileSettings")}
                  </button>
                  )}

                  {!isDesktop && !isGuest && !profile?.is_pro && (
                    <button
                      type="button"
                      onClick={goPro}
                      disabled={isUpgrading}
                      role="menuitem" className="app-menu-item"
                    >
                      <UiIcon name="star" />{isUpgrading ? t("profile.openingCheckout") : t("profile.upgradePro")}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      setReferralOpen(true);
                      track("referral_opened", { platform: isDesktop ? "desktop" : "web" });
                    }}
                    role="menuitem" className="app-menu-item"
                    data-testid="menu-invite"
                  >
                    <UiIcon name="gift" /><span className="app-menu-label">{t("ref.menu")}</span>
                    <span className="app-menu-badge">{t("ref.menuBadge")}</span>
                  </button>

                  {!(isDesktop ? syncIsPro : profile?.is_pro) && (
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        setSupportOpen(true);
                        track("support_opened");
                      }}
                      role="menuitem" className="app-menu-item"
                    >
                      <UiIcon name="heart" />{t("support.menu")}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => { platform.openExternal("https://forms.gle/P2NBsNxSXrJ8pMHG8"); }}
                    role="menuitem" className="app-menu-item"
                  >
                    <UiIcon name="help" />{t("profile.contactSupport")}
                  </button>

                  {isDesktop && syncSession && (
                    <button
                      type="button"
                      onClick={async () => {
                        setProfileMenuOpen(false);
                        await desktopSignOut();
                      }}
                      role="menuitem" className="app-menu-item"
                    >
                      <UiIcon name="logOut" />{t("common.logOut")}
                    </button>
                  )}

                  {!isDesktop && !isGuest && (
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await appModal.confirm({
                        title: t("dialog.logoutTitle"),
                        message: t("dialog.logoutMessage"),
                        confirmText: t("common.logOut"),
                        cancelText: t("common.cancel"),
                      });
                      if (ok) logout();
                    }}
                    role="menuitem" className="app-menu-item"
                  >
                    <UiIcon name="logOut" />{t("common.logOut")}
                  </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Hidden input for Import project (always mounted so the File-menu item can trigger it) */}
          <input
            ref={importFileInputRef}
            type="file"
            accept={`.${PROJECT_FILE_EXT},.zip`}
            style={{ display: "none" }}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = ""; // allow re-picking the same file
              if (f) importProjectArchive(f);
            }}
          />

          {/* File menu */}
          <div ref={fileMenuRef} data-topmenu="file" style={{ position: "relative" }}>
            <button {...topMenuTriggerProps("file", fileMenuOpen)}>
              {t("menu.file")}
              <UiIcon name="chevronDown" size={12} className="topbar-chev" />
            </button>

            {fileMenuOpen && (
              <div className="app-menu" role="menu" aria-label={t("menu.file")} onKeyDown={menuKeyNav} style={{ width: 268 }}>
                {/* Save — autosave runs in the background; this is a manual flush (Cmd+S also works) */}
                {(
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        if (autoSaveTimerRef.current != null) {
                          window.clearTimeout(autoSaveTimerRef.current);
                          autoSaveTimerRef.current = null;
                        }
                        pendingAutoSaveRef.current = false;
                        saveProjectToSupabase();
                        setFileMenuOpen(false);
                      }}
                      role="menuitem" className="app-menu-item"
                    >
                      <UiIcon name="save" />
                      <span className="app-menu-label">{saving ? t("file.saving") : t("file.saveNow")}</span>
                      <kbd>{SAVE_KEYS}</kbd>
                    </button>
                    <div className="app-menu-sep" role="separator" />
                  </>
                )}

                {/* Wiki publish / settings (desktop goes through the synced web copy) */}
                <WikiStatusLine status={wikiState} slug={project.view?.wiki?.slug} updatedAt={wikiUpdatedAt} />
                {wikiIsPublished ? (
                  <>
                    <button type="button" onClick={() => void openWikiModal()} role="menuitem" className="app-menu-item">
                      <UiIcon name="settings" />{t("file.wikiSettings")}
                    </button>
                    <button type="button" onClick={() => void confirmUnpublishWiki()} role="menuitem" className="app-menu-item is-danger">
                      <UiIcon name="eyeOff" />{t("file.unpublishWiki")}
                    </button>
                    <div className="app-menu-sep" role="separator" />
                  </>
                ) : (
                  <>
                    <button type="button" onClick={() => void openWikiModal()} role="menuitem" className="app-menu-item">
                      <UiIcon name="globe" />{t("file.publishWiki")}
                      {isDesktop && !syncIsPro && <span className="app-menu-badge">Pro</span>}
                    </button>
                    <div className="app-menu-sep" role="separator" />
                  </>
                )}

                {/* Files in and out */}
                <button
                  type="button"
                  onClick={openImportFiles}
                  role="menuitem" className="app-menu-item"
                  data-testid="menu-import-files"
                >
                  <UiIcon name="download" />{t("imp.menu")}
                </button>
                {/* Export submenu */}
                <Submenu icon="export" label={t("file.export")} open={exportMenuOpen} setOpen={(v) => { setExportMenuOpen(v); if (v) setLangMenuOpen(false); }}>
                  <button
                    type="button"
                    onClick={() => {
                      setExportDatasetIds(getDatasets(project).map((d) => d.id));
                      setExportDialogueModalOpen(true);
                      setExportMenuOpen(false);
                      setFileMenuOpen(false);
                    }}

                    role="menuitem" className="app-menu-item"
                  >
                    <UiIcon name="conditions" />{t("file.exportConditionJson")}
                  </button>

                  <div className="app-menu-sep" role="separator" />

                  <button
                    type="button"
                    onClick={() => {
                      setExportCollectionsFormat("csv");
                      setExportCollectionsSelection(project?.collections.map((c) => c.id) ?? []);
                      setExportCollectionsModalOpen(true);
                      setExportMenuOpen(false);
                      setFileMenuOpen(false);
                    }}
                    role="menuitem" className="app-menu-item"
                  >
                    <UiIcon name="table" />{t("file.exportTables")}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setExportDocumentsFormat("txt");
                      setExportDocumentsSelection(project?.documents.map((d) => d.id) ?? []);
                      setExportDocumentsModalOpen(true);
                      setExportMenuOpen(false);
                      setFileMenuOpen(false);
                    }}
                    role="menuitem" className="app-menu-item"
                  >
                    <UiIcon name="export" />{t("file.exportDocuments")}
                  </button>

                  <button
                    type="button"
                    onClick={() => { setExportMenuOpen(false); setFileMenuOpen(false); openEngineFiles(); }}
                    role="menuitem" className="app-menu-item"
                  >
                    <UiIcon name="code" />{t("file.exportEngine")}
                  </button>

                  <div className="app-menu-sep" role="separator" />

                  <button
                    type="button"
                    onClick={() => {
                      setExportAssetsSelection(project?.collections.map((c) => c.id) ?? []);
                      setExportAssetsModalOpen(true);
                      setExportMenuOpen(false);
                      setFileMenuOpen(false);
                    }}
                    role="menuitem" className="app-menu-item"
                  >
                    <UiIcon name="folder" />{t("file.exportAssets")}
                  </button>
                </Submenu>
                <button
                  type="button"
                  onClick={() => { setFileMenuOpen(false); openEngineFiles(); }}
                  role="menuitem" className="app-menu-item"
                  data-testid="menu-engine-files"
                >
                  <UiIcon name="code" />{t("file.engineFiles")}
                </button>
                <div className="app-menu-sep" role="separator" />
                <button
                  type="button"
                  onClick={() => {
                    const ds = getDatasets(project);
                    const target = ds.find((d) => d.id === activeDatasetId) ?? ds[0];
                    setShowDialogueTree(true);
                    if (target) openDataset(target.id);
                    setFileMenuOpen(false);
                  }}
                  role="menuitem" className="app-menu-item"
                >
                  <UiIcon name="conditions" />{t("file.conditions")}
                </button>
                <button
                  type="button"
                  onClick={openReplaceModal}
                  role="menuitem" className="app-menu-item"
                >
                  <UiIcon name="replace" />{t("file.replaceText")}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFileMenuOpen(false);
                    if (!isDesktop && !requireAccount("connect an AI assistant")) return;
                    setAiConnectOpen(true);
                  }}
                  role="menuitem" className="app-menu-item"
                >
                  <UiIcon name="sparkle" />{t("ai.menu")}
                </button>
                <div className="app-menu-sep" role="separator" />
                {/* Whole projects */}
                {!isDesktop && (
                  <button
                    type="button"
                    onClick={() => {
                      setFileMenuOpen(false);
                      createNewWebProject();
                    }}
                    role="menuitem" className="app-menu-item"
                  >
                    <UiIcon name="plus" />{t("file.newProject")}{!profile?.is_pro && <span className="app-menu-badge">Pro</span>}
                  </button>
                )}
                {!isDesktop && (
                  <button
                    type="button"
                    onClick={() => { setFileMenuOpen(false); setStartOverOpen(true); }}
                    role="menuitem" className="app-menu-item"
                    data-testid="file-start-over"
                  >
                    <UiIcon name="refresh" />{t("file.startOver")}
                  </button>
                )}
                {/* Portable project transfer (web <-> desktop) */}
                <button
                  type="button"
                  disabled={transferBusy}
                  onClick={exportProjectArchive}
                  role="menuitem" className="app-menu-item"
                >
                  <UiIcon name="upload" />
                  {transferBusy ? t("file.working") : <><span className="app-menu-label">{t("file.exportProject")}</span><span className="app-menu-hint"><bdi>.{PROJECT_FILE_EXT}</bdi></span></>}
                </button>
                <button
                  type="button"
                  disabled={transferBusy}
                  onClick={triggerImportProject}
                  role="menuitem" className="app-menu-item"
                >
                  <UiIcon name="download" />{t("file.importProject")}
                </button>

                {/* Language (you usually set this on the starter screen; tucked here, not prominent) */}
                <div className="app-menu-sep" role="separator" />
                <Submenu
                  icon="language"
                  label={t("lang.label")}
                  hint={LANGS.find((l) => l.code === lang)?.native}
                  open={langMenuOpen}
                  setOpen={(v) => { setLangMenuOpen(v); if (v) setExportMenuOpen(false); }}
                  width={200}
                >
                  {LANGS.map((l) => (
                    <button
                      key={l.code}
                      type="button"
                      role="menuitemradio"
                      aria-checked={l.code === lang}
                      lang={l.code}
                      className={"app-menu-item" + (l.code === lang ? " is-active" : "")}
                      onClick={() => { setLang(l.code); setLangMenuOpen(false); setFileMenuOpen(false); }}
                    >
                      <span className="app-menu-label">{l.native}</span>
                      {l.code === lang && <UiIcon name="check" size={14} style={{ color: "var(--accent-text)" }} />}
                    </button>
                  ))}
                </Submenu>

                {isDesktop && (
                  <>
                    <div className="app-menu-sep" role="separator" />
                    {syncMeta ? (
                      <>
                      <button
                        type="button"
                        onClick={() => void syncNow()}
                        role="menuitem" className="app-menu-item"
                      >
                        <UiIcon name="refresh" style={{ color: "inherit" }} />
                        <span className="app-menu-label">{t("file.syncNow")}</span>
                        <span className="app-menu-hint" style={{ color: "inherit", opacity: 0.85, fontWeight: 600, fontSize: 11.5 }}>
                          {webHasNewer && localUnpushed
                            ? t("sync.bothChanged")
                            : webHasNewer
                              ? t("sync.newerOnWeb")
                              : localUnpushed
                                ? t("sync.notSynced")
                                : syncMeta.lastSyncedAt
                                  ? `${t("sync.syncedOn")} ${new Date(syncMeta.lastSyncedAt).toLocaleDateString()}`
                                  : t("sync.linked")}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (!syncIsPro) { requireSyncPro(); return; }
                          setAutoSyncOnSave((v) => {
                            const nv = !v;
                            try { localStorage.setItem("evenstory_autosync", nv ? "1" : "0"); } catch { /* ignore */ }
                            return nv;
                          });
                        }}
                        title={t("file.autoSyncTip")}
                        role="menuitem" className="app-menu-item"
                      >
                        <UiIcon name="cloud" />
                        <span className="app-menu-label">{t("file.autoSync")}</span>
                        <span
                          style={{
                            marginInlineStart: "auto",
                            flexShrink: 0,
                            fontSize: 11,
                            fontWeight: 700,
                            borderRadius: 999,
                            padding: "1px 8px",
                            border: "1px solid " + (autoSyncOnSave ? "var(--accent)" : "var(--border-3)"),
                            background: autoSyncOnSave ? "var(--accent-bg-2)" : "transparent",
                            color: autoSyncOnSave ? "var(--accent-text)" : "var(--text-dim)",
                          }}
                        >
                          {autoSyncOnSave ? t("common.on") : t("common.off")}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={restoreBackup}
                        title={t("backup.tip")}
                        role="menuitem" className="app-menu-item"
                      >
                        <UiIcon name="history" />{t("backup.menu")}
                      </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => syncExistingToWeb()}
                        role="menuitem" className="app-menu-item"
                      >
                        <UiIcon name="cloud" />{t("file.syncToWeb")}
                      </button>
                    )}
                  </>
                )}

                {isDesktop && (
                  <>
                    <div className="app-menu-sep" role="separator" />
                    <div className="app-menu-heading">
                      {t("file.projectFolder")}
                    </div>
                    <div className="app-menu-note">
                      {getVaultPath() ?? t("file.notSet")}
                    </div>
                    <button
                      type="button"
                      disabled={vaultPickerBusy}
                      onClick={moveVaultFolderHandler}
                      role="menuitem" className="app-menu-item"
                    >
                      <UiIcon name="folder" />{vaultPickerBusy ? t("file.opening") : t("file.moveProject")}
                    </button>
                    <button
                      type="button"
                      disabled={vaultPickerBusy}
                      onClick={pickAndSwitchVault}
                      role="menuitem" className="app-menu-item"
                    >
                      <UiIcon name="plus" />{vaultPickerBusy ? t("file.opening") : t("file.createProject")}
                    </button>
                    <button
                      type="button"
                      disabled={vaultPickerBusy}
                      onClick={returnToLauncher}
                      role="menuitem" className="app-menu-item"
                    >
                      <UiIcon name="folderOpen" />{t("file.switchProject")}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFileMenuOpen(false);
                        window.dispatchEvent(new Event("rpgst:check-updates"));
                      }}
                      role="menuitem" className="app-menu-item"
                    >
                      <UiIcon name="download" />{t("update.check")}
                    </button>
                  </>
                )}

                {!isGuest && (
                  <>
                    <div className="app-menu-sep" role="separator" />

                    <button
                      type="button"
                      onClick={() => {
                        setFileMenuOpen(false);
                        setDeleteProjectConfirmText("");
                        setDeleteProjectModalOpen(true);
                      }}
                      role="menuitem" className="app-menu-item is-danger"
                    >
                      <UiIcon name="trash" />{t("file.deleteProject")}
                    </button>
                  </>
                )}

              </div>
            )}
          </div>

          {/* View menu */}
          <div ref={viewMenuRef} data-topmenu="view" style={{ position: "relative" }}>
            <button {...topMenuTriggerProps("view", viewMenuOpen)}>
              {t("menu.view")}
              <UiIcon name="chevronDown" size={12} className="topbar-chev" />
            </button>

            {viewMenuOpen && (
              <div className="app-menu" role="menu" aria-label={t("menu.view")} onKeyDown={menuKeyNav} style={{ width: 268 }}>
                {/* Open beside: open a second pane, or close / swap the one that's open */}
                {!split ? (
                  <button
                    type="button"
                    onClick={() => { setQuickOpen("beside"); setViewMenuOpen(false); }}
                    role="menuitem" className="app-menu-item" data-testid="view-open-beside"
                  >
                    <UiIcon name="splitView" />
                    <span className="app-menu-label">{t("beside.openMenu")}</span>
                    <kbd>{BESIDE_KEYS}</kbd>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => { closePane((1 - split.focus) as 0 | 1); setViewMenuOpen(false); }}
                      role="menuitem" className="app-menu-item" data-testid="view-close-beside"
                    >
                      <UiIcon name="x" />
                      <span className="app-menu-label">{t("beside.closeBeside")}</span>
                      <kbd>{BESIDE_KEYS}</kbd>
                    </button>
                    <button
                      type="button"
                      onClick={() => { swapPanes(); setViewMenuOpen(false); }}
                      role="menuitem" className="app-menu-item" data-testid="view-swap-panes"
                    >
                      <UiIcon name="swap" />
                      <span className="app-menu-label">{t("beside.swap")}</span>
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => { setSidebarStyle(isRail ? "tree" : "rail"); setViewMenuOpen(false); }}
                  role="menuitem" className="app-menu-item" data-testid="view-sidebar-style"
                >
                  <UiIcon name="sidebar" />
                  <span className="app-menu-label">{t("view.sidebarStyle")}</span>
                  <span className="app-menu-hint">{isRail ? t("view.sidebarRail") : t("view.sidebarTree")}</span>
                </button>

                {!isRail && (<>
                <button
                  type="button"
                  onClick={() => { setShowAssetsTree((v) => !v); setViewMenuOpen(false); }}
                  role="menuitem" className="app-menu-item"
                >
                  <UiIcon name="sidebar" />{showAssetsTree ? t("view.hideAssets") : t("view.showAssets")}
                </button>

                <button
                  type="button"
                  onClick={() => { setShowDialogueTree((v) => !v); setViewMenuOpen(false); }}
                  role="menuitem" className="app-menu-item"
                >
                  <UiIcon name="sidebar" />{showDialogueTree ? t("view.hideConditions") : t("view.showConditions")}
                </button>
                </>)}

                {/* Theme */}
                <button
                  type="button"
                  onClick={() => cycleTheme()}
                  role="menuitem" className="app-menu-item"
                >
                  <UiIcon name={themeMode === "dark" ? "moon" : themeMode === "light" ? "sun" : "monitor"} />
                  <span className="app-menu-label">{t("view.theme")}</span>
                  <span className="app-menu-hint">{themeLabel}</span>
                </button>

              </div>
            )}
          </div>

          {/* Tools menu */}
          <div ref={toolsMenuRef} data-topmenu="tools" style={{ position: "relative" }}>
            <button {...topMenuTriggerProps("tools", toolsMenuOpen)} data-tour="tools">
              {t("menu.tools")}
              <UiIcon name="chevronDown" size={12} className="topbar-chev" />
            </button>

            {toolsMenuOpen && (
              <div className="app-menu" role="menu" aria-label={t("menu.tools")} onKeyDown={menuKeyNav} style={{ width: 240 }}>
                {([
                  ["timeline", "timeline", t("tools.openTimeline")],
                  ["worldmap", "map", t("tools.openWorldMap")],
                ] as const).map(([tool, icon, label]) => (
                  <div key={tool} className="app-menu-split">
                    <button
                      type="button"
                      onClick={(e) => {
                        setToolsMenuOpen(false);
                        // Web: Alt+click opens it beside instead of full width.
                        if (!isDesktop && e.altKey) { openBeside({ kind: "tool", tool }); return; }
                        if (tool === "timeline") { trackFeature("timeline"); isDesktop ? openTimelineWindow() : setTimelineVisible(true); }
                        else { trackFeature("world_map"); if (isDesktop) { openWorldMapWindow(); } else setWorldMapOpen(true); }
                      }}
                      role="menuitem" className="app-menu-item" data-testid={"tools-open-" + tool}
                    >
                      <UiIcon name={icon} />{label}
                    </button>
                    {!isDesktop && (
                      <button
                        type="button"
                        className="app-menu-split-btn"
                        onClick={() => { setToolsMenuOpen(false); openBeside({ kind: "tool", tool }); }}
                        title={t("beside.open")}
                        aria-label={`${label}: ${t("beside.open")}`}
                        data-testid={"tools-beside-" + tool}
                      >
                        <UiIcon name="splitView" size={15} />
                      </button>
                    )}
                  </div>
                ))}
                {!isDesktop && (
                  <>
                    <div className="app-menu-sep" role="separator" />
                    <button
                      type="button"
                      onClick={() => { window.open("https://rpgstorytoolkit.com/#download", "_blank", "noopener,noreferrer"); setToolsMenuOpen(false); }}
                      role="menuitem" className="app-menu-item"
                    >
                      <UiIcon name="laptop" />{t("tools.downloadDesktop")}
                    </button>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Help menu */}
          <div ref={helpMenuRef} data-topmenu="help" style={{ position: "relative" }}>
            <button {...topMenuTriggerProps("help", helpMenuOpen)} data-testid="help-menu">
              {t("help.menu")}
              <UiIcon name="chevronDown" size={12} className="topbar-chev" />
            </button>
            {helpMenuOpen && (
              <div className="app-menu" role="menu" aria-label={t("help.menu")} onKeyDown={menuKeyNav} style={{ width: 260 }}>
                <button type="button" role="menuitem" className="app-menu-item" data-testid="help-open-center"
                  onClick={() => openHelp(null, "menu")}>
                  <UiIcon name="help" />{t("help.center")}<kbd className="app-menu-hint">F1</kbd>
                </button>
                <button type="button" role="menuitem" className="app-menu-item" data-testid="help-open-engines"
                  onClick={() => openHelp(helpArticleForEngine(project.engineFormats?.engine), "menu_engine")}>
                  <UiIcon name="engine" />{t("help.engineSetup")}
                </button>
                <button type="button" role="menuitem" className="app-menu-item"
                  onClick={() => { setHelpMenuOpen(false); setGuideOpen(true); }}>
                  <UiIcon name="book" />{t("file.guide")}
                </button>
                <button type="button" role="menuitem" className="app-menu-item"
                  onClick={() => openHelp("shortcuts", "menu")}>
                  <UiIcon name="keyboard" />{t("help.shortcuts")}
                </button>
                <div className="app-menu-sep" role="separator" />
                <button type="button" role="menuitem" className="app-menu-item"
                  onClick={() => { setHelpMenuOpen(false); window.open("mailto:" + SUPPORT_EMAIL, "_blank", "noopener,noreferrer"); }}>
                  <UiIcon name="mail" />{t("help.contact")}
                </button>
                <button type="button" role="menuitem" className="app-menu-item"
                  onClick={() => { setHelpMenuOpen(false); window.open("https://rpgstorytoolkit.com", "_blank", "noopener,noreferrer"); }}>
                  <UiIcon name="globe" />{t("help.website")}
                </button>
                {isDesktop && (
                  <button type="button" role="menuitem" className="app-menu-item"
                    onClick={() => { setHelpMenuOpen(false); window.dispatchEvent(new Event("rpgst:check-updates")); }}>
                    <UiIcon name="refresh" />{t("update.check")}
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Wiki status: live / changes waiting / not published (hidden until a wiki exists) */}
          <WikiStatusPill status={wikiState} slug={project.view?.wiki?.slug} updatedAt={wikiUpdatedAt}
            onOpenSite={openWikiSite} onOpenSettings={() => void openWikiModal()}
            onSyncNow={isDesktop ? () => void syncNow() : undefined} />
          {/* ✅ 5: editable project name */}
          <div className="topbar-namewrap" style={{ display: "flex", alignItems: "center", gap: 2, marginInlineStart: 6 }}>
            {!editingProjectName ? (
              <button
                type="button"
                onClick={() => {
                  setProjectNameDraft(project.name);
                  setEditingProjectName(true);
                }}
                className="topbar-btn topbar-name"
                style={{ color: "var(--text)", fontWeight: 700, fontSize: 14 }}
                title={t("file.renameProject")}
              >
                {project.name}
                <UiIcon name="pencil" size={13} className="topbar-name-pen" />
              </button>
            ) : (
              <input
                ref={projectNameInputRef}
                value={projectNameDraft}
                onChange={(e) => setProjectNameDraft(e.target.value)}
                onBlur={async () => {
                  setEditingProjectName(false);
                  await commitProjectName(projectNameDraft);
                }}
                onKeyDown={async (e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    setEditingProjectName(false);
                    await commitProjectName(projectNameDraft);
                  }
                  if (e.key === "Escape") {
                    e.preventDefault();
                    setEditingProjectName(false);
                    setProjectNameDraft(project.name);
                  }
                }}
                style={{
                  borderRadius: 6,
                  border: "1px solid var(--border-3)",
                  backgroundColor: "var(--bg-surface)",
                  color: "var(--text)",
                  padding: "6px 8px",
                  fontSize: 13,
                  width: 240,
                }}
              />
            )}

            {syncPanelNode}

            {/* Project switcher — web lists web projects, desktop lists local projects */}
            <div ref={projectSwitcherRef} data-topmenu="project" style={{ position: "relative" }}>
              <button
                type="button"
                title={t("file.switchProjectTip")}
                onClick={() => {
                  if (!projectSwitcherOpen) {
                    if (isDesktop) refreshVaultSyncStatus();
                    else if (userId) platform.listProjects(userId).then(setWebProjects).catch(() => {});
                  }
                  setProjectSwitcherOpen((v) => !v);
                }}
                className={"topbar-btn is-icon" + (projectSwitcherOpen ? " is-open" : "")}
                aria-haspopup="menu"
                aria-expanded={projectSwitcherOpen}
                aria-label={t("file.switchProjectTip")}
              >
                <UiIcon name="chevronsUpDown" size={14} />
              </button>
              {projectSwitcherOpen && (
                <div
                  className="app-menu"
                  role="menu"
                  aria-label={t("switcher.yourProjects")}
                  onKeyDown={menuKeyNav}
                  style={{ width: 280, maxHeight: 380, overflowY: "auto" }}
                >
                  <div className="app-menu-heading">
                    {t("switcher.yourProjects")}
                  </div>

                  {isDesktop ? (
                    <>
                      {recentVaults.length === 0 && (
                        <div className="app-menu-note" style={{ fontSize: 12, padding: "6px 9px" }}>{t("switcher.noRecent")}</div>
                      )}
                      {recentVaults.map((v) => {
                        const active = v.path === projectRowId;
                        const synced = vaultSyncStatus[v.path];
                        return (
                          <button
                            key={v.path}
                            type="button"
                            onClick={() => switchToVault(v.path)}
                            title={v.path}
                            role="menuitem" className={"app-menu-item" + (active ? " is-active" : "")}
                            style={{ gap: 6 }}
                          >
                            <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{v.name}</span>
                            {synced && (
                              <span
                                title={syncSession ? t("launcher.syncedTip") : t("launcher.linkedTip")}
                                style={{ flexShrink: 0, fontSize: 9.5, fontWeight: 700, borderRadius: 999, padding: "1px 7px", border: "1px solid var(--accent)", background: "var(--accent-bg-2)", color: "var(--accent-text)" }}
                              >
                                {syncSession ? "☁ " + t("launcher.synced") : "☁ " + t("launcher.linked")}
                              </span>
                            )}
                            <span
                              title={t("launcher.localTip")}
                              style={{ flexShrink: 0, fontSize: 9.5, fontWeight: 700, borderRadius: 999, padding: "1px 7px", border: "1px solid var(--border-3)", background: "transparent", color: "var(--text-dim)" }}
                            >
                              {t("launcher.local")}
                            </span>
                          </button>
                        );
                      })}

                      {syncSession && launcherWebProjects.filter((p) => !linkedWebIds.has(p.id)).length > 0 && (
                        <>
                          <div className="app-menu-sep" role="separator" />
                          <div className="app-menu-heading">
                            {t("launcher.fromWebAccount")}
                          </div>
                          {launcherWebProjects.filter((p) => !linkedWebIds.has(p.id)).map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => { setProjectSwitcherOpen(false); doPullProject(p.id); }}
                              title={t("launcher.importTip")}
                              role="menuitem" className="app-menu-item"
                              style={{ gap: 6 }}
                            >
                              <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.name || t("common.untitled")}</span>
                              <span
                                title={t("launcher.webImportTip")}
                                style={{ flexShrink: 0, fontSize: 9.5, fontWeight: 700, borderRadius: 999, padding: "1px 7px", border: "1px solid var(--accent)", background: "var(--accent-bg-2)", color: "var(--accent-text)" }}
                              >
                                ☁ {t("launcher.web")}
                              </span>
                            </button>
                          ))}
                        </>
                      )}

                      <div className="app-menu-sep" role="separator" />
                      <button
                        type="button"
                        onClick={() => { setProjectSwitcherOpen(false); handleCreateNewProject(); }}
                        role="menuitem" className="app-menu-item"
                      >
                        <UiIcon name="plus" />{t("launcher.createProject")}
                      </button>
                      <button
                        type="button"
                        onClick={async () => { setProjectSwitcherOpen(false); if (isDirty) await saveProjectToSupabase(); openVaultAndLoad(null); }}
                        role="menuitem" className="app-menu-item"
                      >
                        <UiIcon name="folderOpen" />{t("launcher.openProject")}
                      </button>
                    </>
                  ) : (
                    <>
                      {webProjects.length === 0 && (
                        <div className="app-menu-note" style={{ fontSize: 12, padding: "6px 9px" }}>{t("switcher.noProjects")}</div>
                      )}
                      {webProjects.map((p) => {
                        const active = p.id === projectRowId;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => switchToProject(p.id)}
                            role="menuitem" className={"app-menu-item" + (active ? " is-active" : "")}
                          >
                            <span className="app-menu-label">{p.name || t("common.untitled")}</span>
                            {active && <UiIcon name="check" size={14} style={{ color: "var(--accent-text)" }} />}
                          </button>
                        );
                      })}
                      <div className="app-menu-sep" role="separator" />
                      <button
                        type="button"
                        onClick={createNewWebProject}
                        role="menuitem" className="app-menu-item"
                      >
                        <UiIcon name="plus" />{t("file.newProject")}{!profile?.is_pro && <span className="app-menu-badge">Pro</span>}
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>

          </div>

          {!isDesktop && isGuest && guestNudge === "shown" && (
            <div className="guest-chip" title={t("guest.saveChipTitle")} data-testid="guest-chip">
              <button
                type="button"
                onClick={() => {
                  track("account_prompt_accepted", { reason: "save_nudge" });
                  onRequestSignup?.();
                }}
                className="guest-chip-go"
              >
                <UiIcon name="cloud" size={13} />{t("guest.keepSafe")}
              </button>
              <button
                type="button"
                aria-label={t("guest.saveChipDismiss")}
                onClick={() => {
                  track("save_nudge_dismissed");
                  setGuestNudge("dismissed");
                  try { sessionStorage.setItem("rpgst_save_nudge", "dismissed"); } catch { /* storage unavailable */ }
                }}
                className="guest-chip-x"
              >
                ✕
              </button>
            </div>
          )}
          {!isPhone && (
            <LaunchChip
              isPro={!!profile?.is_pro || (isDesktop && syncIsPro)}
              openExternal={(url) => void platform.openExternal(url)}
            />
          )}
          {saveMessage && <div style={{ fontSize: 12, opacity: 0.8 }}>{saveMessage}</div>}
        </div>
        <AiConnectMenu
          openNonce={aiMenuNonce}
          onOpened={() => markFirstStep("ai")}
          isDesktop={isDesktop}
          isPro={!!profile?.is_pro || (isDesktop && syncIsPro)}
          synced={!!syncMeta}
          canConnect={() => isDesktop || requireAccount("connect an AI assistant")}
          openExternal={(url) => void platform.openExternal(url)}
          onUpgrade={() => {
            if (isDesktop) void platform.openExternal("https://app.rpgstorytoolkit.com/?upgrade=1");
            else goPro();
          }}
          onSyncToWeb={() => void syncExistingToWeb()}
          onMore={() => {
            if (!isDesktop && !requireAccount("connect an AI assistant")) return;
            setAiConnectOpen(true);
          }}
          loadPresence={
            isDesktop
              ? readAiPresenceFiles
              : !isGuest && userId
                ? () => loadWebAiPresence()
                : undefined
          }
        />
      </div>

      {/* Profile modal */}
      {profileModalOpen && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "var(--overlay)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 100,
            padding: 16,
          }}
        >
          <div
            style={{
              width: 720,
              maxWidth: "100%",
              backgroundColor: "var(--bg-panel)",
              border: "1px solid var(--border-2)",
              borderRadius: 12,
              padding: 14,
              boxShadow: "0 12px 30px var(--overlay-2)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
              <div>
                <div style={{ fontSize: 16, fontWeight: 700 }}>{t("acct.profile")}</div>
                <div style={{ fontSize: 12, opacity: 0.75 }}>
                  {t("acct.subtitle")}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setProfileModalOpen(false)}
                style={{
                  borderRadius: 8,
                  border: "1px solid var(--border-3)",
                  backgroundColor: "transparent",
                  color: "var(--text-2)",
                  cursor: "pointer",
                  padding: "6px 10px",
                  height: 34,
                }}
              >
                {t("common.close")}
              </button>
            </div>

            <div style={{ height: 1, backgroundColor: "var(--border)", margin: "12px 0" }} />

            <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
              <div
                style={{
                  width: 64,
                  height: 64,
                  borderRadius: 999,
                  border: "1px solid var(--border-2)",
                  backgroundColor: "var(--bg-surface)",
                  overflow: "hidden",
                  display: "grid",
                  placeItems: "center",
                }}
              >
                {avatarUrl ? (
                  <img src={avatarUrl} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                ) : (
                  <span style={{ fontSize: 22, fontWeight: 800 }}>{avatarLabel}</span>
                )}
              </div>

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <label
                  style={{
                    borderRadius: 8,
                    border: "1px solid var(--border-3)",
                    backgroundColor: "var(--bg-surface)",
                    color: "var(--text)",
                    cursor: "pointer",
                    padding: "8px 10px",
                    fontSize: 13,
                  }}
                >
                  {t("acct.uploadPicture")}
                  <input
                    type="file"
                    accept="image/*"
                    style={{ display: "none" }}
                    disabled={profileBusy}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) uploadAvatar(f);
                      e.currentTarget.value = "";
                    }}
                  />
                </label>

                {profile?.avatar_path && (
                  <button
                    type="button"
                    disabled={profileBusy}
                    onClick={removeAvatar}
                    style={{
                      borderRadius: 8,
                      border: "1px solid var(--border-3)",
                      backgroundColor: "transparent",
                      color: "var(--text-2)",
                      cursor: profileBusy ? "default" : "pointer",
                      padding: "8px 10px",
                      fontSize: 13,
                    }}
                  >
                    {t("acct.removePicture")}
                  </button>
                )}
              </div>
            </div>

            <div style={{ height: 1, backgroundColor: "var(--border)", margin: "12px 0" }} />

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <div style={{ fontSize: 12, opacity: 0.8 }}>{t("acct.username")}</div>
                <input
                  value={editUsername}
                  onChange={(e) => setEditUsername(e.target.value)}
                  disabled={profileBusy}
                  style={{
                    borderRadius: 8,
                    border: "1px solid var(--border-2)",
                    backgroundColor: "var(--bg-surface)",
                    color: "var(--text)",
                    padding: "8px 10px",
                    fontSize: 14,
                  }}
                />
                <button
                  type="button"
                  onClick={updateUsername}
                  disabled={profileBusy || editUsername.trim() === savedUsername}
                  style={{
                    borderRadius: 8,
                    border: "1px solid var(--accent)",
                    backgroundColor: "var(--accent-bg)",
                    color: "var(--text)",
                    cursor: profileBusy || editUsername.trim() === savedUsername ? "default" : "pointer",
                    opacity: profileBusy || editUsername.trim() === savedUsername ? 0.4 : 1,
                    padding: "8px 10px",
                    fontSize: 13,
                    width: "fit-content",
                  }}
                >
                  {t("acct.saveUsername")}
                </button>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <div style={{ fontSize: 12, opacity: 0.8 }}>{t("auth.email")}</div>
                <input
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  disabled={profileBusy}
                  style={{
                    borderRadius: 8,
                    border: "1px solid var(--border-2)",
                    backgroundColor: "var(--bg-surface)",
                    color: "var(--text)",
                    padding: "8px 10px",
                    fontSize: 14,
                  }}
                />
                <button
                  type="button"
                  onClick={updateEmail}
                  disabled={profileBusy || editEmail.trim() === savedEmail}
                  style={{
                    borderRadius: 8,
                    border: "1px solid var(--accent)",
                    backgroundColor: "var(--accent-bg)",
                    color: "var(--text)",
                    cursor: profileBusy || editEmail.trim() === savedEmail ? "default" : "pointer",
                    opacity: profileBusy || editEmail.trim() === savedEmail ? 0.4 : 1,
                    padding: "8px 10px",
                    fontSize: 13,
                    width: "fit-content",
                  }}
                >
                  {t("acct.updateEmail")}
                </button>
                <div style={{ fontSize: 11, opacity: 0.7 }}>{t("acct.emailNote")}</div>
              </div>
            </div>

            <div style={{ height: 1, backgroundColor: "var(--border)", margin: "12px 0" }} />

            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <div style={{ fontSize: 13, fontWeight: 700 }}>{t("auth.password")}</div>
              <div style={{ fontSize: 12, opacity: 0.75, lineHeight: 1.35 }}>
                {t("acct.passwordNote")}
              </div>

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button
                  type="button"
                  onClick={sendPasswordResetEmail}
                  disabled={profileBusy}
                  style={{
                    borderRadius: 8,
                    border: "1px solid var(--border-3)",
                    backgroundColor: "transparent",
                    color: "var(--text-2)",
                    cursor: profileBusy ? "default" : "pointer",
                    padding: "8px 10px",
                    fontSize: 13,
                  }}
                >
                  {t("acct.sendReset")}
                </button>
              </div>
            </div>

            {/* Subscription section */}
            <div style={{ height: 1, backgroundColor: "var(--border)", margin: "12px 0" }} />

            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <div style={{ fontSize: 13, fontWeight: 700 }}>{t("acct.subscription")}</div>

              {!profile?.is_pro ? (
                <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                  <div style={{ fontSize: 12, opacity: 0.75 }}>{t("acct.freePlan")}</div>
                  <button
                    type="button"
                    onClick={goPro}
                    disabled={profileBusy || isUpgrading}
                    style={{
                      borderRadius: 8,
                      border: "1px solid var(--accent)",
                      backgroundColor: "var(--accent-bg)",
                      color: "var(--text)",
                      cursor: profileBusy || isUpgrading ? "default" : "pointer",
                      padding: "8px 10px",
                      fontSize: 13,
                    }}
                  >
                    {isUpgrading ? t("profile.openingCheckout") : t("profile.upgradePro")}
                  </button>
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <div style={{ fontSize: 12, opacity: 0.75 }}>
                    {cancelScheduledAt
                      ? t("acct.cancelScheduled").replace("{date}", new Date(cancelScheduledAt).toLocaleDateString())
                      : profile.subscription_current_period_end
                        ? t("acct.proActiveUntil").replace("{date}", new Date(profile.subscription_current_period_end).toLocaleDateString())
                        : t("acct.proActive")}
                  </div>

                  {!cancelScheduledAt && (
                    <button
                      type="button"
                      onClick={openCancelSubscriptionModal}
                      disabled={profileBusy || isCancelling || !profile?.stripe_subscription_id}
                      style={{
                        alignSelf: "flex-start",
                        borderRadius: 8,
                        border: "1px solid var(--warn-border)",
                        backgroundColor: "var(--warn-bg)",
                        color: "var(--warn-text)",
                        cursor: profileBusy || isCancelling || !profile?.stripe_subscription_id ? "default" : "pointer",
                        padding: "8px 10px",
                        fontSize: 13,
                      }}
                    >
                      {isCancelling ? t("acct.cancelling") : t("acct.cancelSub")}
                    </button>
                  )}
                </div>
              )}
            </div>

            <div style={{ height: 1, backgroundColor: "var(--border)", margin: "12px 0" }} />

            <div style={{ display: "flex", gap: 8, marginTop: 6, flexWrap: "wrap" }}>
              <button
                type="button"
                onClick={async () => {
                  const ok = await appModal.confirm({
                    title: t("dialog.logoutTitle"),
                    message: t("dialog.logoutMessage"),
                    confirmText: t("common.logOut"),
                    cancelText: t("common.cancel"),
                  });
                  if (ok) logout();
                }}
                disabled={profileBusy}
                style={{
                  borderRadius: 8,
                  border: "1px solid var(--border-3)",
                  backgroundColor: "transparent",
                  color: "var(--text-2)",
                  cursor: profileBusy ? "default" : "pointer",
                  padding: "8px 10px",
                  fontSize: 13,
                  marginLeft: "auto",
                }}
              >
                {t("common.logOut")}
              </button>

              <button
                type="button"
                onClick={openDeleteAccountModal}
                disabled={profileBusy}
                style={{
                  borderRadius: 8,
                  border: "1px solid var(--danger-border-2)",
                  backgroundColor: "var(--danger-bg-2)",
                  color: "var(--danger-text)",
                  cursor: profileBusy ? "default" : "pointer",
                  padding: "8px 10px",
                  fontSize: 13,
                }}
              >
                {t("acct.deleteAccount")}
              </button>
            </div>

            <div style={{ marginTop: 10 }}>
              {profileMsg && <div style={{ fontSize: 12, color: "var(--accent-text)" }}>{profileMsg}</div>}
              {profileErr && <div style={{ fontSize: 12, color: "var(--error-text)" }}>{profileErr}</div>}
            </div>
          </div>
        </div>
      )}

      {importOpen && project && (
        <ImportDialog
          project={project}
          items={importItems}
          busy={importBusy}
          dragging={filesOver}
          docRoom={isDesktop || profile?.is_pro ? Infinity : Math.max(0, FREE_DOC_LIMIT - ownDocCount(project))}
          canPickFolder={!isDesktop}
          onFiles={(files) => void readImports(files)}
          onLimit={promptDocLimit}
          onImport={importFiles}
          onClose={() => setImportOpen(false)}
        />
      )}
      {filesOver && !importOpen && (
        <div className="imp-over" data-testid="imp-over"><div><UiIcon name="download" size={20} /><b>{t("imp.overTitle")}</b><span>{t("imp.overBody")}</span></div></div>
      )}
      {engineFilesOpen && project && (
        <EngineFilesDialog
          project={project}
          isDesktop={isDesktop}
          rootName={isDesktop ? (getVaultPath() ?? "").split(/[\\/]/).filter(Boolean).pop() ?? project.name : `${toSlug(project.name)}-engine-files.zip`}
          detected={engineDetected}
          onClose={() => setEngineFilesOpen(false)}
          onSave={saveEngineFormats}
          onDownload={(f) => void downloadEngineZip(f)}
          rmProject={rmProject}
          onPickRm={() => void pickRmProject()}
          onUnlinkRm={() => void unlinkRmProject()}
          countUnclaimed={isDesktop ? countRpgMakerUnclaimed : undefined}
          onImportRm={(f) => void importRmEntries(f)}
          onHelp={(id) => { setEngineFilesOpen(false); openHelp(id, "engine_files"); }}
        />
      )}
      {aiConnectOpen && (
        <AiConnectDialog
          isDesktop={isDesktop}
          isPro={!!profile?.is_pro}
          onClose={() => setAiConnectOpen(false)}
          onUpgrade={() => { setAiConnectOpen(false); goPro(); }}
          openExternal={(url) => void platform.openExternal(url)}
        />
      )}

      {referralOpen && (
        <ReferralDialog
          hasAccount={isDesktop ? !!syncSession && !syncSession.user?.is_anonymous : !isGuest && !!userId}
          onCreateAccount={() => {
            setReferralOpen(false);
            if (isDesktop) setSignInModalOpen(true);
            else onRequestSignup?.();
          }}
          openExternal={(url) => void platform.openExternal(url)}
          onClose={() => setReferralOpen(false)}
        />
      )}

      {supportOpen && (
        <div
          style={{ position: "fixed", inset: 0, backgroundColor: "var(--overlay)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 130, padding: 16 }}
          onMouseDown={(e) => { if (e.target === e.currentTarget) setSupportOpen(false); }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t("support.title")}
            style={{ width: 460, maxWidth: "100%", backgroundColor: "var(--bg-panel)", border: "1px solid var(--border-2)", borderRadius: 12, padding: 16, boxShadow: "0 12px 30px var(--overlay-2)" }}
          >
            <div style={{ fontSize: 16, fontWeight: 800, marginBottom: 8 }}>{t("support.title")}</div>
            <div style={{ fontSize: 13, color: "var(--text-2)", lineHeight: 1.5, marginBottom: 14 }}>{t("support.intro")}</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <button
                type="button"
                onClick={() => {
                  track("support_choice", { choice: "pro" });
                  setSupportOpen(false);
                  if (isDesktop) {
                    platform.openExternal("https://app.rpgstorytoolkit.com/?upgrade=1");
                  } else if (requireAccount("get Pro")) {
                    goPro();
                  }
                }}
                style={{ textAlign: "start", borderRadius: 10, border: "2px solid var(--accent)", backgroundColor: "var(--accent-bg)", color: "var(--text)", cursor: "pointer", padding: "11px 13px", display: "flex", flexDirection: "column", gap: 4 }}
              >
                <span style={{ fontSize: 14, fontWeight: 700 }}>{t("support.proTitle")}</span>
                <span style={{ fontSize: 12, color: "var(--text-2)" }}>{t("support.proBody")}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  track("support_choice", { choice: "tip" });
                  setSupportOpen(false);
                  platform.openExternal(TIP_URL);
                }}
                style={{ textAlign: "start", borderRadius: 10, border: "1px solid var(--border-3)", backgroundColor: "transparent", color: "var(--text)", cursor: "pointer", padding: "12px 14px", display: "flex", flexDirection: "column", gap: 4 }}
              >
                <span style={{ fontSize: 14, fontWeight: 700 }}>{t("support.tipTitle")} ↗</span>
                <span style={{ fontSize: 12, color: "var(--text-2)" }}>{t("support.tipBody")}</span>
              </button>
            </div>
            <div style={{ fontSize: 12, opacity: 0.75, margin: "12px 0" }}>{t("support.free")}</div>
            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <button
                type="button"
                onClick={() => setSupportOpen(false)}
                style={{ borderRadius: 8, border: "1px solid var(--border-3)", backgroundColor: "transparent", color: "var(--text-2)", cursor: "pointer", padding: "8px 12px", fontSize: 13 }}
              >
                {t("common.close")}
              </button>
            </div>
          </div>
        </div>
      )}

      {planPickerOpen && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "var(--overlay)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 130,
            padding: 16,
          }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !isUpgrading) setPlanPickerOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t("plan.title")}
            style={{
              width: 460,
              maxWidth: "100%",
              backgroundColor: "var(--bg-panel)",
              border: "1px solid var(--border-2)",
              borderRadius: 12,
              padding: 16,
              boxShadow: "0 12px 30px var(--overlay-2)",
            }}
          >
            <div style={{ fontSize: 16, fontWeight: 800, marginBottom: 12 }}>{t("plan.title")}</div>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              {(["monthly", "yearly"] as const).map((plan) => {
                const on = pickedPlan === plan;
                return (
                  <button
                    key={plan}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setPickedPlan(plan)}
                    onDoubleClick={() => startCheckout(plan)}
                    style={{
                      flex: "1 1 180px",
                      textAlign: "start",
                      borderRadius: 10,
                      border: on ? "2px solid var(--accent)" : "1px solid var(--border-3)",
                      backgroundColor: on ? "var(--accent-bg)" : "transparent",
                      color: "var(--text)",
                      cursor: "pointer",
                      padding: on ? "11px 13px" : "12px 14px",
                      display: "flex",
                      flexDirection: "column",
                      gap: 4,
                    }}
                  >
                    <span style={{ fontSize: 13, fontWeight: 700 }}>{t(plan === "yearly" ? "plan.yearly" : "plan.monthly")}</span>
                    <span style={{ fontSize: 18, fontWeight: 800 }}>{t(plan === "yearly" ? "plan.yearlyPrice" : "plan.monthlyPrice")}</span>
                    {plan === "yearly" && (
                      <span style={{ fontSize: 12, fontWeight: 600, color: "var(--accent)" }}>{t("plan.yearlyNote")}</span>
                    )}
                  </button>
                );
              })}
            </div>
            {inviteDiscount && (
              <label className="pp-invite" data-testid="plan-invite">
                <input type="checkbox" checked={useInvite} onChange={(e) => setUseInvite(e.target.checked)} />
                <span>
                  <b>{t("plan.inviteOn")}</b>
                  <small>{t("plan.inviteSub")}</small>
                </span>
              </label>
            )}
            <div style={{ fontSize: 12, opacity: 0.75, margin: "12px 0" }}>
              {inviteDiscount && useInvite ? t("plan.inviteHint") : t("plan.promoHint")}
            </div>
            <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
              <button
                type="button"
                onClick={() => setPlanPickerOpen(false)}
                disabled={isUpgrading}
                style={{
                  borderRadius: 8,
                  border: "1px solid var(--border-3)",
                  backgroundColor: "transparent",
                  color: "var(--text-2)",
                  cursor: isUpgrading ? "default" : "pointer",
                  padding: "8px 12px",
                  fontSize: 13,
                }}
              >
                {t("plan.notNow")}
              </button>
              <button
                type="button"
                onClick={() => startCheckout(pickedPlan)}
                disabled={isUpgrading}
                style={{
                  borderRadius: 8,
                  border: "1px solid var(--accent)",
                  backgroundColor: "var(--accent-bg)",
                  color: "var(--text)",
                  cursor: isUpgrading ? "default" : "pointer",
                  padding: "8px 12px",
                  fontSize: 13,
                  fontWeight: 700,
                }}
              >
                {isUpgrading ? t("profile.openingCheckout") : t("plan.continue")}
              </button>
            </div>
          </div>
        </div>
      )}

      {cancelSubModalOpen && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "var(--overlay)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 120,
            padding: 16,
          }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setCancelSubModalOpen(false);
          }}
        >
          <div
            style={{
              width: 520,
              maxWidth: "100%",
              backgroundColor: "var(--bg-panel)",
              border: "1px solid var(--border-2)",
              borderRadius: 12,
              padding: 14,
              boxShadow: "0 12px 30px var(--overlay-2)",
            }}
          >
            <div style={{ fontSize: 16, fontWeight: 800, marginBottom: 8 }}>{t("acct.cancelSubQ")}</div>
            <div style={{ fontSize: 12, opacity: 0.8, marginBottom: 12, lineHeight: 1.4 }}>
              {t("acct.cancelSubBody")}
            </div>

            <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
              <button
                type="button"
                onClick={() => setCancelSubModalOpen(false)}
                disabled={profileBusy}
                style={{
                  borderRadius: 8,
                  border: "1px solid var(--border-3)",
                  backgroundColor: "transparent",
                  color: "var(--text-2)",
                  cursor: profileBusy ? "default" : "pointer",
                  padding: "8px 10px",
                  fontSize: 13,
                }}
              >
                {t("acct.neverMind")}
              </button>

              <button
                type="button"
                onClick={cancelSubscriptionConfirmed}
                disabled={profileBusy || isCancelling}
                style={{
                  borderRadius: 8,
                  border: "1px solid var(--warn-border)",
                  backgroundColor: "var(--warn-bg)",
                  color: "var(--warn-text)",
                  cursor: profileBusy ? "default" : "pointer",
                  padding: "8px 10px",
                  fontSize: 13,
                }}
              >
                {isCancelling ? t("acct.cancelling") : t("acct.confirmCancel")}
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteAccountModalOpen && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "var(--overlay)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 121,
            padding: 16,
          }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !isDeletingAccount) setDeleteAccountModalOpen(false);
          }}
        >
          <div
            style={{
              width: 560,
              maxWidth: "100%",
              backgroundColor: "var(--bg-panel)",
              border: "1px solid var(--border-2)",
              borderRadius: 12,
              padding: 14,
              boxShadow: "0 12px 30px var(--overlay-2)",
            }}
          >
            <div style={{ fontSize: 16, fontWeight: 800, marginBottom: 8, color: "var(--danger-text)" }}>{t("acct.deleteAccount")}</div>

            <div style={{ fontSize: 12, opacity: 0.85, marginBottom: 10, lineHeight: 1.4 }}>
              {t("acct.deleteBody1")} <b>delete</b> {t("acct.deleteBody2")}
            </div>

            <input
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              placeholder={t("acct.deletePlaceholder")}
              disabled={profileBusy || isDeletingAccount}
              style={{
                width: "100%",
                borderRadius: 8,
                border: "1px solid var(--border-3)",
                backgroundColor: "var(--bg-deep)",
                color: "var(--text-3)",
                padding: "10px 10px",
                fontSize: 13,
                outline: "none",
                marginBottom: 12,
              }}
            />

            {isDeletingAccount && (
              <div style={{ fontSize: 12, color: "var(--warn-text)", marginBottom: 12, lineHeight: 1.4 }}>
                {t("acct.deletingBody")}
              </div>
            )}

            <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
              <button
                type="button"
                onClick={() => !isDeletingAccount && setDeleteAccountModalOpen(false)}
                disabled={profileBusy || isDeletingAccount}
                style={{
                  borderRadius: 8,
                  border: "1px solid var(--border-3)",
                  backgroundColor: "transparent",
                  color: "var(--text-2)",
                  cursor: profileBusy ? "default" : "pointer",
                  padding: "8px 10px",
                  fontSize: 13,
                }}
              >
                {t("common.cancel")}
              </button>

              <button
                type="button"
                onClick={deleteAccountConfirmed}
                disabled={profileBusy || isDeletingAccount || deleteConfirmText.trim().toLowerCase() !== "delete"}
                style={{
                  borderRadius: 8,
                  border: "1px solid var(--danger-border-2)",
                  backgroundColor: "var(--danger-bg-2)",
                  color: "var(--danger-text)",
                  cursor:
                    profileBusy || deleteConfirmText.trim().toLowerCase() !== "delete" ? "default" : "pointer",
                  padding: "8px 10px",
                  fontSize: 13,
                }}
              >
                {isDeletingAccount ? t("acct.deleting") : t("acct.deletePermanently")}
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteProjectModalOpen && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "var(--overlay)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 121,
            padding: 16,
          }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !isDeletingProject) setDeleteProjectModalOpen(false);
          }}
        >
          <div
            style={{
              width: 520,
              maxWidth: "100%",
              backgroundColor: "var(--bg-panel)",
              border: "1px solid var(--border-2)",
              borderRadius: 12,
              padding: 14,
              boxShadow: "0 12px 30px var(--overlay-2)",
            }}
          >
            <div style={{ fontSize: 16, fontWeight: 800, marginBottom: 8, color: "var(--danger-text)" }}>
              {t("delproj.title")}
            </div>

            <div style={{ fontSize: 12, opacity: 0.85, marginBottom: 10, lineHeight: 1.45 }}>
              {isDesktop ? (
                <>
                  {t("delproj.desktopIntro")}{" "}
                  {syncMeta ? <>{t("delproj.syncNote")} </> : null}
                  {t("delproj.confirmType")}
                </>
              ) : (
                <>{t("delproj.webIntro")} {t("delproj.confirmType")}</>
              )}
            </div>

            <input
              value={deleteProjectConfirmText}
              onChange={(e) => setDeleteProjectConfirmText(e.target.value)}
              placeholder={t("delproj.placeholder")}
              disabled={isDeletingProject}
              autoFocus
              style={{
                width: "100%",
                boxSizing: "border-box",
                borderRadius: 8,
                border: "1px solid var(--border-3)",
                backgroundColor: "var(--bg-deep)",
                color: "var(--text-3)",
                padding: "10px 10px",
                fontSize: 13,
                outline: "none",
                marginBottom: 12,
              }}
            />

            <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
              <button
                type="button"
                onClick={() => !isDeletingProject && setDeleteProjectModalOpen(false)}
                disabled={isDeletingProject}
                style={{
                  borderRadius: 8,
                  border: "1px solid var(--border-3)",
                  backgroundColor: "transparent",
                  color: "var(--text-2)",
                  cursor: isDeletingProject ? "default" : "pointer",
                  padding: "8px 10px",
                  fontSize: 13,
                }}
              >
                {t("common.cancel")}
              </button>

              <button
                type="button"
                onClick={deleteProjectConfirmed}
                disabled={isDeletingProject || deleteProjectConfirmText.trim() !== "DELETE"}
                style={{
                  borderRadius: 8,
                  border: "1px solid var(--danger-border-2)",
                  backgroundColor: "var(--danger-bg-2)",
                  color: "var(--danger-text)",
                  cursor: isDeletingProject || deleteProjectConfirmText.trim() !== "DELETE" ? "default" : "pointer",
                  opacity: deleteProjectConfirmText.trim() !== "DELETE" ? 0.6 : 1,
                  padding: "8px 10px",
                  fontSize: 13,
                }}
              >
                {isDeletingProject ? t("delproj.deleting") : t("delproj.deletePermanently")}
              </button>
            </div>
          </div>
        </div>
      )}

      {replaceModalOpen && project && (
        <div
          style={{ position: "fixed", inset: 0, backgroundColor: "var(--overlay)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 100, padding: 16 }}
          onMouseDown={(e) => { if (e.target === e.currentTarget && !replaceBusy) setReplaceModalOpen(false); }}
        >
          <div style={{ width: 560, maxWidth: "100%", backgroundColor: "var(--bg-panel)", border: "1px solid var(--border-2)", borderRadius: 12, padding: 14, boxShadow: "0 12px 30px var(--overlay-2)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "flex-start" }}>
              <div>
                <div style={{ fontSize: 16, fontWeight: 700 }}>{t("replace.doneTitle")}</div>
                <div style={{ fontSize: 12, opacity: 0.75 }}>{t("replace.desc")}</div>
              </div>
              <button type="button" onClick={() => setReplaceModalOpen(false)} disabled={replaceBusy}
                style={{ borderRadius: 8, border: "1px solid var(--border-3)", backgroundColor: "transparent", color: "var(--text-2)", cursor: "pointer", padding: "6px 10px", height: 34 }}>
                {t("common.close")}
              </button>
            </div>

            <div style={{ height: 1, backgroundColor: "var(--border)", margin: "12px 0" }} />

            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12, opacity: 0.85 }}>
                {t("replace.find")}
                <input
                  value={replaceFind}
                  onChange={(e) => setReplaceFind(e.target.value)}
                  placeholder={t("replace.findPh")}
                  autoFocus
                  style={{ borderRadius: 8, border: "1px solid var(--border-2)", background: "var(--bg-surface)", color: "var(--text)", padding: "8px 10px", fontSize: 14 }}
                />
              </label>
              <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12, opacity: 0.85 }}>
                {t("replace.with")}
                <input
                  value={replaceWith}
                  onChange={(e) => setReplaceWith(e.target.value)}
                  placeholder={t("replace.withPh")}
                  style={{ borderRadius: 8, border: "1px solid var(--border-2)", background: "var(--bg-surface)", color: "var(--text)", padding: "8px 10px", fontSize: 14 }}
                />
              </label>

              <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
                <input type="checkbox" checked={replaceMatchCase} onChange={(e) => setReplaceMatchCase(e.target.checked)} style={{ accentColor: "var(--accent)" }} />
                {t("replace.matchCase")}
              </label>

              <div style={{ display: "flex", gap: 16, fontSize: 13, marginTop: 2 }}>
                <label style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
                  <input type="radio" name="replace-scope" checked={replaceScopeAll} onChange={() => setReplaceScopeAll(true)} style={{ accentColor: "var(--accent)" }} />
                  {t("replace.scopeAll")}
                </label>
                <label style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
                  <input type="radio" name="replace-scope" checked={!replaceScopeAll} onChange={() => setReplaceScopeAll(false)} style={{ accentColor: "var(--accent)" }} />
                  {t("replace.scopeSelected")}
                </label>
              </div>

              {!replaceScopeAll && (
                <div style={{ display: "flex", flexDirection: "column", gap: 4, maxHeight: 220, overflowY: "auto", border: "1px solid var(--border-2)", borderRadius: 8, padding: 8, background: "var(--bg-surface)" }}>
                  {project.documents.map((d) => {
                    const checked = replaceDocIds.includes(d.id);
                    return (
                      <label key={d.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "6px 8px", borderRadius: 6, cursor: "pointer", background: checked ? "var(--accent-sel)" : "transparent" }}>
                        <input type="checkbox" checked={checked}
                          onChange={() => setReplaceDocIds((prev) => prev.includes(d.id) ? prev.filter((id) => id !== d.id) : [...prev, d.id])}
                          style={{ accentColor: "var(--accent)", width: 14, height: 14, flexShrink: 0 }} />
                        <span style={{ fontSize: 13 }}>{d.title || t("common.untitled")}</span>
                      </label>
                    );
                  })}
                </div>
              )}

              <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 4 }}>
                <button type="button" onClick={() => setReplaceModalOpen(false)} disabled={replaceBusy}
                  style={{ borderRadius: 8, border: "1px solid var(--border-3)", backgroundColor: "transparent", color: "var(--text-2)", cursor: "pointer", padding: "8px 10px", fontSize: 13 }}>
                  {t("common.cancel")}
                </button>
                <button type="button" onClick={runReplaceAcrossDocuments}
                  disabled={replaceBusy || !replaceFind || (!replaceScopeAll && replaceDocIds.length === 0)}
                  style={{ borderRadius: 8, border: "1px solid var(--accent)", backgroundColor: (replaceBusy || !replaceFind) ? "var(--bg-elevated)" : "var(--accent-bg)", color: (replaceBusy || !replaceFind) ? "var(--text-dim)" : "var(--text)", cursor: (replaceBusy || !replaceFind) ? "not-allowed" : "pointer", padding: "8px 14px", fontSize: 13 }}>
                  {replaceBusy ? t("replace.replacing") : t("replace.replace")}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {exportDialogueModalOpen && project && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "var(--overlay)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 100,
            padding: 16,
          }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setExportDialogueModalOpen(false);
          }}
        >
          <div
            style={{
              width: 560,
              maxWidth: "100%",
              backgroundColor: "var(--bg-panel)",
              border: "1px solid var(--border-2)",
              borderRadius: 12,
              padding: 14,
              boxShadow: "0 12px 30px var(--overlay-2)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "flex-start" }}>
              <div>
                <div style={{ fontSize: 16, fontWeight: 700 }}>{t("file.exportConditionJson")}</div>
                <div style={{ fontSize: 12, opacity: 0.75 }}>{t("exp.descConditions")}</div>
              </div>
              <button
                type="button"
                onClick={() => setExportDialogueModalOpen(false)}
                style={{ borderRadius: 8, border: "1px solid var(--border-3)", backgroundColor: "transparent", color: "var(--text-2)", cursor: "pointer", padding: "6px 10px", height: 34 }}
              >
                {t("common.close")}
              </button>
            </div>

            <div style={{ height: 1, backgroundColor: "var(--border)", margin: "12px 0" }} />

            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
                  <label style={{ fontSize: 12, opacity: 0.85 }}>{t("nav.conditions")}</label>
                  <button
                    type="button"
                    onClick={() => {
                      const allIds = getDatasets(project).map((d) => d.id);
                      setExportDatasetIds(exportDatasetIds.length === allIds.length ? [] : allIds);
                    }}
                    style={{ fontSize: 12, background: "none", border: "none", color: "var(--accent)", cursor: "pointer", padding: 0 }}
                  >
                    {exportDatasetIds.length === getDatasets(project).length ? t("exp.deselectAll") : t("exp.selectAll")}
                  </button>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 4, maxHeight: 260, overflowY: "auto", border: "1px solid var(--border-2)", borderRadius: 8, padding: 8, background: "var(--bg-surface)" }}>
                  {getDatasets(project).map((ds) => {
                    const checked = exportDatasetIds.includes(ds.id);
                    return (
                      <label
                        key={ds.id}
                        style={{ display: "flex", alignItems: "center", gap: 10, padding: "6px 8px", borderRadius: 6, cursor: "pointer", background: checked ? "var(--accent-sel)" : "transparent" }}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => setExportDatasetIds((prev) =>
                            prev.includes(ds.id) ? prev.filter((id) => id !== ds.id) : [...prev, ds.id]
                          )}
                          style={{ accentColor: "var(--accent)", width: 14, height: 14, flexShrink: 0 }}
                        />
                        <span style={{ fontSize: 13, flex: 1 }}>{ds.name}</span>
                        <span style={{ fontSize: 11, opacity: 0.5 }}>{ds.entries.length} {t("exp.entriesLabel")}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 4 }}>
                <button
                  type="button"
                  onClick={() => setExportDialogueModalOpen(false)}
                  style={{ borderRadius: 8, border: "1px solid var(--border-3)", backgroundColor: "transparent", color: "var(--text-2)", cursor: "pointer", padding: "8px 10px", fontSize: 13 }}
                >
                  {t("common.cancel")}
                </button>
                <button
                  type="button"
                  disabled={exportDatasetIds.length === 0}
                  onClick={() => {
                    exportDatasetsJson(exportDatasetIds);
                    setExportDialogueModalOpen(false);
                  }}
                  style={{ borderRadius: 8, border: "1px solid var(--accent)", backgroundColor: exportDatasetIds.length === 0 ? "var(--bg-elevated)" : "var(--accent-bg)", color: exportDatasetIds.length === 0 ? "var(--text-dim)" : "var(--text)", cursor: exportDatasetIds.length === 0 ? "not-allowed" : "pointer", padding: "8px 14px", fontSize: 13, opacity: exportDatasetIds.length === 0 ? 0.6 : 1 }}
                >
                  {t("file.export")} {exportDatasetIds.length > 0 ? `(${exportDatasetIds.length})` : ""}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {exportAssetsModalOpen && project && (
        <div
          style={{ position: "fixed", inset: 0, backgroundColor: "var(--overlay)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 100, padding: 16 }}
          onMouseDown={(e) => { if (e.target === e.currentTarget) setExportAssetsModalOpen(false); }}
        >
          <div style={{ width: 560, maxWidth: "100%", backgroundColor: "var(--bg-panel)", border: "1px solid var(--border-2)", borderRadius: 12, padding: 14, boxShadow: "0 12px 30px var(--overlay-2)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "flex-start" }}>
              <div>
                <div style={{ fontSize: 16, fontWeight: 700 }}>{t("file.exportAssets")}</div>
                <div style={{ fontSize: 12, opacity: 0.75 }}>{t("exp.descAssets")}</div>
              </div>
              <button type="button" onClick={() => setExportAssetsModalOpen(false)} style={{ borderRadius: 8, border: "1px solid var(--border-3)", backgroundColor: "transparent", color: "var(--text-2)", cursor: "pointer", padding: "6px 10px", height: 34 }}>{t("common.close")}</button>
            </div>

            <div style={{ height: 1, backgroundColor: "var(--border)", margin: "12px 0" }} />

            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
                  <label style={{ fontSize: 12, opacity: 0.85 }}>{t("exp.tables")}</label>
                  <button
                    type="button"
                    onClick={() => {
                      const allIds = project.collections.map((c) => c.id);
                      setExportAssetsSelection(exportAssetsSelection.length === allIds.length ? [] : allIds);
                    }}
                    style={{ fontSize: 12, background: "none", border: "none", color: "var(--accent)", cursor: "pointer", padding: 0 }}
                  >
                    {exportAssetsSelection.length === project.collections.length ? t("exp.deselectAll") : t("exp.selectAll")}
                  </button>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 4, maxHeight: 260, overflowY: "auto", border: "1px solid var(--border-2)", borderRadius: 8, padding: 8, background: "var(--bg-surface)" }}>
                  {project.collections.map((c) => {
                    const checked = exportAssetsSelection.includes(c.id);
                    const assetCount = c.rows.reduce((n, r) => n + (r.assets?.length ?? 0), 0);
                    return (
                      <label key={c.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "6px 8px", borderRadius: 6, cursor: "pointer", background: checked ? "var(--accent-sel)" : "transparent" }}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => setExportAssetsSelection((prev) => prev.includes(c.id) ? prev.filter((id) => id !== c.id) : [...prev, c.id])}
                          style={{ accentColor: "var(--accent)", width: 14, height: 14, flexShrink: 0 }}
                        />
                        <div style={{ width: 8, height: 8, borderRadius: 999, background: c.color, flexShrink: 0 }} />
                        <span style={{ fontSize: 13, flex: 1 }}>{c.name}</span>
                        <span style={{ fontSize: 11, opacity: 0.5 }}>{assetCount} {t("exp.filesLabel")}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 4 }}>
                <button type="button" onClick={() => setExportAssetsModalOpen(false)} style={{ borderRadius: 8, border: "1px solid var(--border-3)", backgroundColor: "transparent", color: "var(--text-2)", cursor: "pointer", padding: "8px 10px", fontSize: 13 }}>{t("common.cancel")}</button>
                <button
                  type="button"
                  disabled={exportAssetsSelection.length === 0}
                  onClick={async () => {
                    await exportAssetsZip(exportAssetsSelection);
                    setExportAssetsModalOpen(false);
                  }}
                  style={{ borderRadius: 8, border: "1px solid var(--accent)", backgroundColor: exportAssetsSelection.length === 0 ? "var(--bg-elevated)" : "var(--accent-bg)", color: exportAssetsSelection.length === 0 ? "var(--text-dim)" : "var(--text)", cursor: exportAssetsSelection.length === 0 ? "not-allowed" : "pointer", padding: "8px 14px", fontSize: 13, opacity: exportAssetsSelection.length === 0 ? 0.6 : 1 }}
                >
                  {t("file.export")} {exportAssetsSelection.length > 0 && exportAssetsSelection.length < project.collections.length ? `(${exportAssetsSelection.length})` : ""}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {exportCollectionsModalOpen && project && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "var(--overlay)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 100,
            padding: 16,
          }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setExportCollectionsModalOpen(false);
          }}
        >
          <div
            style={{
              width: 560,
              maxWidth: "100%",
              backgroundColor: "var(--bg-panel)",
              border: "1px solid var(--border-2)",
              borderRadius: 12,
              padding: 14,
              boxShadow: "0 12px 30px var(--overlay-2)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "flex-start" }}>
              <div>
                <div style={{ fontSize: 16, fontWeight: 700 }}>{t("exp.titleTables")}</div>
                <div style={{ fontSize: 12, opacity: 0.75 }}>{t("exp.descTables")}</div>
              </div>
              <button
                type="button"
                onClick={() => setExportCollectionsModalOpen(false)}
                style={{ borderRadius: 8, border: "1px solid var(--border-3)", backgroundColor: "transparent", color: "var(--text-2)", cursor: "pointer", padding: "6px 10px", height: 34 }}
              >
                {t("common.close")}
              </button>
            </div>

            <div style={{ height: 1, backgroundColor: "var(--border)", margin: "12px 0" }} />

            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {/* Collections checklist */}
              <div>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
                  <label style={{ fontSize: 12, opacity: 0.85 }}>{t("exp.tables")}</label>
                  <button
                    type="button"
                    onClick={() => {
                      const allIds = project.collections.map((c) => c.id);
                      setExportCollectionsSelection(
                        exportCollectionsSelection.length === allIds.length ? [] : allIds
                      );
                    }}
                    style={{ fontSize: 12, background: "none", border: "none", color: "var(--accent)", cursor: "pointer", padding: 0 }}
                  >
                    {exportCollectionsSelection.length === project.collections.length ? t("exp.deselectAll") : t("exp.selectAll")}
                  </button>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 4, maxHeight: 240, overflowY: "auto", border: "1px solid var(--border-2)", borderRadius: 8, padding: 8, background: "var(--bg-surface)" }}>
                  {project.collections.map((c) => {
                    const checked = exportCollectionsSelection.includes(c.id);
                    return (
                      <label
                        key={c.id}
                        style={{ display: "flex", alignItems: "center", gap: 10, padding: "6px 8px", borderRadius: 6, cursor: "pointer", background: checked ? "var(--accent-sel)" : "transparent" }}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => setExportCollectionsSelection((prev) =>
                            prev.includes(c.id) ? prev.filter((id) => id !== c.id) : [...prev, c.id]
                          )}
                          style={{ accentColor: "var(--accent)", width: 14, height: 14, flexShrink: 0 }}
                        />
                        <div style={{ width: 8, height: 8, borderRadius: 999, background: c.color, flexShrink: 0 }} />
                        <span style={{ fontSize: 13, flex: 1 }}>{c.name}</span>
                        <span style={{ fontSize: 11, opacity: 0.5 }}>{c.rows.length} {t("exp.rowsLabel")}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Format picker */}
              <div>
                <label style={{ fontSize: 12, opacity: 0.85, display: "block", marginBottom: 6 }}>{t("exp.format")}</label>
                <select
                  className="themed-select"
                  value={exportCollectionsFormat}
                  onChange={(e) => setExportCollectionsFormat(e.target.value as any)}
                  style={{ width: "100%", borderRadius: 8, border: "1px solid var(--border-2)", background: "var(--bg-surface)", color: "var(--text)", padding: "10px 10px", fontSize: 14 }}
                >
                  <option value="csv">CSV (ZIP)</option>
                  <option value="tsv">TSV (ZIP)</option>
                  <option value="md">Markdown (ZIP)</option>
                  <option value="json">JSON</option>
                </select>
              </div>

              <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 4 }}>
                <button
                  type="button"
                  onClick={() => setExportCollectionsModalOpen(false)}
                  style={{ borderRadius: 8, border: "1px solid var(--border-3)", backgroundColor: "transparent", color: "var(--text-2)", cursor: "pointer", padding: "8px 10px", fontSize: 13 }}
                >
                  {t("common.cancel")}
                </button>
                <button
                  type="button"
                  disabled={exportCollectionsSelection.length === 0}
                  onClick={async () => {
                    await exportCollections(exportCollectionsFormat, exportCollectionsSelection);
                    setExportCollectionsModalOpen(false);
                  }}
                  style={{ borderRadius: 8, border: "1px solid var(--accent)", backgroundColor: exportCollectionsSelection.length === 0 ? "var(--bg-elevated)" : "var(--accent-bg)", color: exportCollectionsSelection.length === 0 ? "var(--text-dim)" : "var(--text)", cursor: exportCollectionsSelection.length === 0 ? "not-allowed" : "pointer", padding: "8px 14px", fontSize: 13, opacity: exportCollectionsSelection.length === 0 ? 0.6 : 1 }}
                >
                  {t("file.export")} {exportCollectionsSelection.length > 0 && exportCollectionsSelection.length < project.collections.length ? `(${exportCollectionsSelection.length})` : ""}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {exportDocumentsModalOpen && project && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "var(--overlay)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 100,
            padding: 16,
          }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setExportDocumentsModalOpen(false);
          }}
        >
          <div
            style={{
              width: 560,
              maxWidth: "100%",
              backgroundColor: "var(--bg-panel)",
              border: "1px solid var(--border-2)",
              borderRadius: 12,
              padding: 14,
              boxShadow: "0 12px 30px var(--overlay-2)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "flex-start" }}>
              <div>
                <div style={{ fontSize: 16, fontWeight: 700 }}>{t("exp.titleDocuments")}</div>
                <div style={{ fontSize: 12, opacity: 0.75 }}>{t("exp.descDocuments")}</div>
              </div>
              <button
                type="button"
                onClick={() => setExportDocumentsModalOpen(false)}
                style={{ borderRadius: 8, border: "1px solid var(--border-3)", backgroundColor: "transparent", color: "var(--text-2)", cursor: "pointer", padding: "6px 10px", height: 34 }}
              >
                {t("common.close")}
              </button>
            </div>

            <div style={{ height: 1, backgroundColor: "var(--border)", margin: "12px 0" }} />

            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {/* Documents checklist */}
              <div>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
                  <label style={{ fontSize: 12, opacity: 0.85 }}>{t("nav.documents")}</label>
                  <button
                    type="button"
                    onClick={() => {
                      const allIds = project.documents.map((d) => d.id);
                      setExportDocumentsSelection(
                        exportDocumentsSelection.length === allIds.length ? [] : allIds
                      );
                    }}
                    style={{ fontSize: 12, background: "none", border: "none", color: "var(--accent)", cursor: "pointer", padding: 0 }}
                  >
                    {exportDocumentsSelection.length === project.documents.length ? t("exp.deselectAll") : t("exp.selectAll")}
                  </button>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 4, maxHeight: 240, overflowY: "auto", border: "1px solid var(--border-2)", borderRadius: 8, padding: 8, background: "var(--bg-surface)" }}>
                  {project.documents.map((d) => {
                    const checked = exportDocumentsSelection.includes(d.id);
                    return (
                      <label
                        key={d.id}
                        style={{ display: "flex", alignItems: "center", gap: 10, padding: "6px 8px", borderRadius: 6, cursor: "pointer", background: checked ? "var(--accent-sel)" : "transparent" }}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => setExportDocumentsSelection((prev) =>
                            prev.includes(d.id) ? prev.filter((id) => id !== d.id) : [...prev, d.id]
                          )}
                          style={{ accentColor: "var(--accent)", width: 14, height: 14, flexShrink: 0 }}
                        />
                        <span style={{ fontSize: 13, flex: 1 }}>{d.title}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Format picker */}
              <div>
                <label style={{ fontSize: 12, opacity: 0.85, display: "block", marginBottom: 6 }}>{t("exp.format")}</label>
                <select
                  className="themed-select"
                  value={exportDocumentsFormat}
                  onChange={(e) => setExportDocumentsFormat(e.target.value as any)}
                  style={{ width: "100%", borderRadius: 8, border: "1px solid var(--border-2)", background: "var(--bg-surface)", color: "var(--text)", padding: "10px 10px", fontSize: 14 }}
                >
                  <option value="txt">TXT (ZIP)</option>
                  <option value="md">Markdown (ZIP)</option>
                  <option value="doc">DOC (ZIP)</option>
                  <option value="json">JSON</option>
                </select>
              </div>

              <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 4 }}>
                <button
                  type="button"
                  onClick={() => setExportDocumentsModalOpen(false)}
                  style={{ borderRadius: 8, border: "1px solid var(--border-3)", backgroundColor: "transparent", color: "var(--text-2)", cursor: "pointer", padding: "8px 10px", fontSize: 13 }}
                >
                  {t("common.cancel")}
                </button>
                <button
                  type="button"
                  disabled={exportDocumentsSelection.length === 0}
                  onClick={async () => {
                    await exportDocuments(exportDocumentsFormat, exportDocumentsSelection);
                    setExportDocumentsModalOpen(false);
                  }}
                  style={{ borderRadius: 8, border: "1px solid var(--accent)", backgroundColor: exportDocumentsSelection.length === 0 ? "var(--bg-elevated)" : "var(--accent-bg)", color: exportDocumentsSelection.length === 0 ? "var(--text-dim)" : "var(--text)", cursor: exportDocumentsSelection.length === 0 ? "not-allowed" : "pointer", padding: "8px 14px", fontSize: 13, opacity: exportDocumentsSelection.length === 0 ? 0.6 : 1 }}
                >
                  {t("file.export")} {exportDocumentsSelection.length > 0 && exportDocumentsSelection.length < project.documents.length ? `(${exportDocumentsSelection.length})` : ""}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {wikiModalOpen && project && (
        <Modal
          title={project.view?.wiki?.published ? t("wiki.titlePublished") : t("wiki.titleUnpublished")}
          width={920}
          onClose={closeWikiModal}
          footer={<>
            {project.view?.wiki?.published && (
              <button
                type="button"
                className="mdl-btn is-danger"
                onClick={async () => {
                  const ok = await appModal.confirm({
                    title: t("wiki.unpublishTitle"),
                    message: t("wiki.unpublishMsg"),
                    confirmText: t("wiki.unpublish"),
                    cancelText: t("common.cancel"),
                    danger: true,
                  });
                  if (!ok) return;
                  await unpublishWiki();
                  setWikiModalOpen(false);
                }}
                disabled={wikiBusy}
              >
                {t("wiki.unpublish")}
              </button>
            )}
            <div className="mdl-msg" role="status">
              {wikiErr ? <span style={{ color: "var(--error-text)" }}>{wikiErr}</span> : wikiInfo ? <span style={{ color: "var(--accent-text)" }}>{wikiInfo}</span> : null}
            </div>
            <button type="button" className="mdl-btn" onClick={closeWikiModal} disabled={wikiBusy}>{t("common.cancel")}</button>
            <button type="button" className="mdl-btn is-primary" onClick={publishOrUpdateWiki} disabled={wikiBusy}>
              {wikiBusy ? t("file.working") : project.view?.wiki?.published ? t("common.save") : t("wiki.publish")}
            </button>
          </>}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <WikiStatusLine status={wikiState} slug={project.view?.wiki?.slug} updatedAt={wikiUpdatedAt} onOpenSite={openWikiSite} variant="banner" />
            <div style={{ display: "grid", gridTemplateColumns: "1.2fr 0.8fr", gap: 12 }}>
              <div>
                <div style={{ fontSize: 13, fontWeight: 800, marginBottom: 6 }}>{t("wiki.publicUrl")}</div>
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <div style={{ fontSize: 12, opacity: 0.75 }}>app.rpgstorytoolkit.com/</div>
                  <input
                    value={wikiDraftSlug}
                    onChange={(e) => {
                      setWikiDraftSlug(e.target.value);
                      setWikiDraftSlugOverride(true);
                    }}
                    placeholder={slugFromProjectName(project.name)}
                    style={{
                      flex: 1,
                      minWidth: 220,
                      borderRadius: 8,
                      border: "1px solid var(--border-2)",
                      backgroundColor: "var(--bg-surface)",
                      color: "var(--text)",
                      padding: "8px 10px",
                      fontSize: 14,
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setWikiDraftSlug(slugFromProjectName(project.name));
                      setWikiDraftSlugOverride(false);
                    }}
                    style={{
                      borderRadius: 8,
                      border: "1px solid var(--border-3)",
                      backgroundColor: "transparent",
                      color: "var(--text-2)",
                      cursor: "pointer",
                      padding: "8px 10px",
                      fontSize: 13,
                    }}
                    title={t("wiki.useProjectNameTitle")}
                  >
                    {t("wiki.useProjectName")}
                  </button>
                </div>
                <div style={{ fontSize: 12, opacity: 0.7, marginTop: 6 }}>
                  {t("wiki.slugTaken")}
                </div>
                <div style={{ fontSize: 12, opacity: 0.7, marginTop: 4 }}>
                  {t("wiki.autoUpdate")} <b>{wikiDraftSlugOverride ? t("common.off") : t("common.on")}</b>
                </div>
              </div>

              <div>
                <div style={{ fontSize: 13, fontWeight: 800, marginBottom: 6 }}>{t("wiki.homePage")}</div>
                <select className="themed-select"
                  value={wikiDraftHomeDocId}
                  onChange={(e) => setWikiDraftHomeDocId(e.target.value)}
                  style={{
                    width: "100%",
                    borderRadius: 8,
                    border: "1px solid var(--border-2)",
                    background: "var(--bg-surface)",
                    color: "var(--text)",
                    padding: "8px 10px",
                    fontSize: 14,
                  }}
                >
                  {(project.documents ?? [])
                    .filter((d) => wikiDraftDocIds.includes(d.id))
                    .map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.title || d.id}
                      </option>
                    ))}
                </select>
                {wikiDraftDocIds.length === 0 && (
                  <div style={{ fontSize: 12, color: "var(--error-text)", marginTop: 6 }}>{t("wiki.selectOnePage")}</div>
                )}
              </div>
            </div>

            {/* Look of the public wiki: layout, theme, fonts, cover. */}
            {(() => {
              const openPreview = async () => {
                // Desktop previews the web copy, so record images load like on the real wiki.
                if (isDesktop && navigator.onLine) {
                  try {
                    const f = await desktopWebForm(projectRef.current ?? project);
                    setWikiPreviewWeb(f.web);
                    setWikiPreviewSnap(buildWikiSnapshot(f.web, wikiDraftDocIds, wikiDraftColIds));
                    return;
                  } catch { /* fall back to the local copy below */ }
                }
                setWikiPreviewWeb(null);
                setWikiPreviewSnap(buildWikiSnapshot(project, wikiDraftDocIds, wikiDraftColIds));
              };
              return (
                <>
                  <div style={{ border: "1px solid var(--border)", borderRadius: 10, padding: 12, background: "var(--bg-surface)" }}>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 12, flexWrap: "wrap" }}>
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 800 }}>{t("wa.title")}</div>
                        <div style={{ fontSize: 12, color: "var(--text-dim)", marginTop: 2 }}>{t("wa.subtitle")}</div>
                      </div>
                      <button type="button" className="wa-preview-btn" onClick={openPreview} disabled={wikiDraftDocIds.length === 0}>
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></svg>
                        {t("wa.preview")}
                      </button>
                    </div>
                    <WikiAppearanceControls value={wikiDraftAppearance} onChange={setWikiDraftAppearance} collections={project.collections} getUrl={assetUrlFor} />
                  </div>
                  {wikiPreviewSnap && (
                    <WikiPreviewOverlay
                      onClose={() => setWikiPreviewSnap(null)}
                      row={{
                        slug: (wikiDraftSlug || slugFromProjectName(project.name)).trim() || "preview",
                        snapshot: wikiPreviewSnap,
                        updated_at: new Date().toISOString(),
                        settings: {
                          homeDocumentId: wikiDraftHomeDocId,
                          seoTitle: wikiDraftSeoTitle,
                          seoDescription: wikiDraftSeoDescription,
                          seoImageUrl: wikiDraftSeoImageUrl,
                          appearance: wikiPreviewWeb
                            ? { ...wikiDraftAppearance, coverPath: webCoverPath(project, wikiPreviewWeb, wikiDraftAppearance.coverPath) }
                            : wikiDraftAppearance,
                        },
                      }}
                    >
                      <WikiAppearanceControls value={wikiDraftAppearance} onChange={setWikiDraftAppearance} collections={project.collections} getUrl={assetUrlFor} compact />
                    </WikiPreviewOverlay>
                  )}
                </>
              );
            })()}

            {/* ✅ SEO / Search settings + preview */}
            <div style={{ border: "1px solid var(--border)", borderRadius: 10, padding: 10, background: "var(--bg-surface)" }}>
              <div style={{ fontSize: 13, fontWeight: 800, marginBottom: 8 }}>{t("wiki.seoSettings")}</div>

              <div style={{ display: "grid", gridTemplateColumns: "1.15fr 0.85fr", gap: 12, alignItems: "start" }}>
                {/* Left: fields */}
                <div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                    <div>
                      <div style={{ fontSize: 12, opacity: 0.8, marginBottom: 6 }}>{t("wiki.seoTitle")}</div>
                      <input
                        value={wikiDraftSeoTitle}
                        onChange={(e) => setWikiDraftSeoTitle(e.target.value)}
                        placeholder={project.name}
                        style={{
                          width: "100%",
                          borderRadius: 8,
                          border: "1px solid var(--border-2)",
                          backgroundColor: "var(--bg-surface)",
                          color: "var(--text)",
                          padding: "8px 10px",
                          fontSize: 14,
                        }}
                      />
                    </div>

                    <div>
                      <div style={{ fontSize: 12, opacity: 0.8, marginBottom: 6 }}>{t("wiki.ogImage")}</div>
                      <input
                        value={wikiDraftSeoImageUrl}
                        onChange={(e) => setWikiDraftSeoImageUrl(e.target.value)}
                        placeholder="https://…"
                        style={{
                          width: "100%",
                          borderRadius: 8,
                          border: "1px solid var(--border-2)",
                          backgroundColor: "var(--bg-surface)",
                          color: "var(--text)",
                          padding: "8px 10px",
                          fontSize: 14,
                        }}
                      />
                    </div>
                  </div>

                  <div style={{ marginTop: 10 }}>
                    <div style={{ fontSize: 12, opacity: 0.8, marginBottom: 6 }}>{t("common.description")}</div>
                    <textarea
                      value={wikiDraftSeoDescription}
                      onChange={(e) => setWikiDraftSeoDescription(e.target.value)}
                      placeholder={t("wiki.descPlaceholder")}
                      rows={3}
                      style={{
                        width: "100%",
                        borderRadius: 8,
                        border: "1px solid var(--border-2)",
                        backgroundColor: "var(--bg-surface)",
                        color: "var(--text)",
                        padding: "8px 10px",
                        fontSize: 14,
                        resize: "vertical",
                        boxSizing: "border-box",
                      }}
                    />
                  </div>

                  <label style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 10, fontSize: 13 }}>
                    <input
                      type="checkbox"
                      checked={wikiDraftAllowIndexing}
                      onChange={(e) => setWikiDraftAllowIndexing(e.target.checked)}
                    />
                    {t("wiki.allowIndex")}
                  </label>

                  {!wikiDraftAllowIndexing && (
                    <div style={{ fontSize: 12, color: "var(--danger-text)", marginTop: 6 }}>
                      {t("wiki.noindexNote")}
                    </div>
                  )}
                </div>

                {/* Right: preview */}
                <div style={{ border: "1px solid var(--border)", borderRadius: 10, padding: 10, background: "var(--bg-deep)" }}>
                  <div style={{ fontSize: 12, opacity: 0.85, fontWeight: 800, marginBottom: 8 }}>
                    {t("wiki.previewTitle")}
                  </div>

                  {(() => {
                    const slug = (wikiDraftSlug || slugFromProjectName(project.name)).trim() || "your-wiki";
                    const url = `app.rpgstorytoolkit.com/${slug}`;
                    const title = (wikiDraftSeoTitle || project.name || t("wiki.defaultTitle")).trim() || t("wiki.defaultTitle");
                    const desc =
                      (wikiDraftSeoDescription || t("wiki.defaultDesc")).trim() ||
                      t("wiki.defaultDesc");

                    return (
                      <div style={{ padding: 10, borderRadius: 10, border: "1px solid var(--bg-dark)", background: "var(--bg-deep)" }}>
                        <div style={{ fontSize: 15, color: "#8ab4f8", marginBottom: 4, lineHeight: 1.2 }}>
                          {title.length > 70 ? `${title.slice(0, 70)}…` : title}
                        </div>
                        <div style={{ fontSize: 12, color: "#9aa0a6", marginBottom: 6 }}>
                          {url}
                        </div>
                        <div style={{ fontSize: 12, color: "#bdc1c6", lineHeight: 1.35 }}>
                          {desc.length > 160 ? `${desc.slice(0, 160)}…` : desc}
                        </div>
                      </div>
                    );
                  })()}

                  <div style={{ fontSize: 11, opacity: 0.65, marginTop: 8, lineHeight: 1.35 }}>
                    {t("wiki.previewNote")}
                  </div>
                </div>
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <div style={{ border: "1px solid var(--border)", borderRadius: 10, padding: 10, background: "var(--bg-surface)" }}>
                <div style={{ fontSize: 13, fontWeight: 800, marginBottom: 8 }}>{t("wiki.pages")}</div>
                <div style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: 260, overflow: "auto" }}>
                  {project.documents.map((d) => (
                    <label key={d.id} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
                      <input
                        type="checkbox"
                        checked={wikiDraftDocIds.includes(d.id)}
                        onChange={() => {
                          setWikiDraftDocIds((prev) => {
                            const has = prev.includes(d.id);
                            const next = has ? prev.filter((x) => x !== d.id) : [...prev, d.id];

                            setWikiDraftHomeDocId((h) => {
                              if (!h) return next[0] ?? "";
                              if (h === d.id && has) return next[0] ?? "";
                              return h;
                            });

                            return next;
                          });
                        }}
                      />
                      <span style={{ opacity: 0.95 }}>{d.title || d.id}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div style={{ border: "1px solid var(--border)", borderRadius: 10, padding: 10, background: "var(--bg-surface)" }}>
                <div style={{ fontSize: 13, fontWeight: 800, marginBottom: 8 }}>{t("exp.tables")}</div>
                <div style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: 260, overflow: "auto" }}>
                  {project.collections.map((c) => (
                    <label key={c.id} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
                      <input
                        type="checkbox"
                        checked={wikiDraftColIds.includes(c.id)}
                        onChange={() => {
                          setWikiDraftColIds((prev) => {
                            const has = prev.includes(c.id);
                            return has ? prev.filter((x) => x !== c.id) : [...prev, c.id];
                          });
                        }}
                      />
                      <span style={{ opacity: 0.95 }}>{c.name || c.id}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>

            {(() => {
              // Redacted passages in what's being published (they're masked in the snapshot).
              let n = 0, sp = 0;
              const count = (rich: unknown) => { const m = redactForWiki(rich ?? "", "", []); n += m.redactedCount; sp += m.spoilerCount; };
              for (const d of project.documents) if (wikiDraftDocIds.includes(d.id)) count((d as any).richContent);
              for (const c of project.collections) {
                if (!wikiDraftColIds.includes(c.id) || descriptionHiddenOnWiki(c)) continue;
                for (const r of c.rows) if (r.descriptionRich) count(r.descriptionRich);
              }
              return (
                <div style={{ display: "flex", alignItems: "flex-start", gap: 10, border: "1px solid var(--border)", borderRadius: 10, padding: "10px 12px", background: "var(--bg-surface)", fontSize: 13, lineHeight: 1.45 }}>
                  <span aria-hidden="true" style={{ display: "inline-block", flexShrink: 0, width: 26, height: 10, marginTop: 4, borderRadius: 2, background: "var(--text)" }} />
                  <span style={{ color: "var(--text-2)" }}>
                    {n > 0 ? t("wiki.redactedNote").replace("{n}", String(n)) : t("wiki.redactHint")}{" "}
                    {sp > 0 ? t("wiki.spoilerNote").replace("{n}", String(sp)) : t("wiki.spoilerHint")}
                  </span>
                </div>
              );
            })()}

            {project.view?.worldMapImagePath && (
              <div style={{ border: "1px solid var(--border)", borderRadius: 10, padding: 10, background: "var(--bg-surface)" }}>
                <div style={{ fontSize: 13, fontWeight: 800, marginBottom: 8 }}>{t("term.worldMap")}</div>
                <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
                  <input
                    type="checkbox"
                    checked={project.view?.worldMapIncludeInWiki ?? false}
                    onChange={(e) => setWorldMapIncludeInWiki(e.target.checked)}
                  />
                  {t("wiki.includeWorldMap")}
                </label>
              </div>
            )}

          </div>
        </Modal>
      )}


      {/* Main app */}
      <div
        style={{
          height: "calc(100vh - 44px)",
          display: "flex",
          flexDirection: "column",
          minHeight: 0,
        }}
      >
        {elsewhereNode}
        {/* TOP: 3 panels row */}
        <div style={{ flex: 1, minHeight: 0 }}>
          <PanelGroup
            ref={panelGroupRef}
            direction="horizontal"
            onLayout={(sizes) => { if (!splitRef.current && sizes.length === 2) setPanelSizes(sizes); }}
          >
            {/* LEFT */}
            {showLeftPanel && !isPhone && (
              <>
                <Panel id="left-panel" order={1} defaultSize={panelSizes[0] ?? 20} minSize={16}>
                  {renderSidebar()}
                </Panel>

                <PanelResizeHandle className="resize-handle" />
              </>
            )}

            {renderPanes()}
          </PanelGroup>
        </div>

        {/* Phones: the sidebar slides in over the page */}
        {isPhone && (
          <div className={"m-drawer-scrim" + (drawerOpen ? " is-open" : "")} onMouseDown={(e) => { if (e.target === e.currentTarget) setDrawerOpen(false); }} aria-hidden={!drawerOpen}>
            <div className="m-drawer" data-testid="phone-drawer">{drawerOpen && renderSidebar()}</div>
          </div>
        )}

        {/* Hidden file input for uploading assets to an entity from the Assets tree */}
        <input
          ref={assetUploadInputRef}
          type="file"
          multiple
          style={{ display: "none" }}
          data-testid="asset-upload-input"
          onChange={(e) => {
            const input = e.currentTarget;
            const target = pendingUploadTargetRef.current;
            const files = Array.from(input.files ?? []);
            input.value = "";
            pendingUploadTargetRef.current = null;
            if (target && files.length > 0) void addAssetsToEntity(target.colId, target.rowId, files);
          }}
        />

        {/* Assets tree menu (record or file) */}
        {assetCtxMenu && project && (() => {
          const m = assetCtxMenu;
          const col = project.collections.find((c) => c.id === m.colId);
          const row = col?.rows.find((r) => r.id === m.rowId);
          if (!col || !row) return null;
          const close = () => setAssetCtxMenu(null);
          const mi = (icon: React.ComponentProps<typeof UiIcon>["name"], label: string, onClick: () => void, opts: { danger?: boolean; disabled?: boolean } = {}) => (
            <button type="button" role="menuitem" className={"app-menu-item" + (opts.danger ? " is-danger" : "")} disabled={opts.disabled} onClick={() => { close(); onClick(); }}>
              <UiIcon name={icon} /><span className="app-menu-label">{label}</span>
            </button>
          );
          let body: React.ReactNode;
          if (m.kind === "entity") {
            body = (
              <>
                {mi("externalLink", t("ag.openRecord"), () => openRecordPage(col.id, row.id))}
                {mi("upload", t("ctx.uploadAsset"), () => pickAssetsFor(col.id, row.id))}
                {mi("pencil", t("common.rename"), () => renameEntity(col.id, row.id))}
              </>
            );
          } else {
            const a = (row.assets ?? []).find((x) => x.id === m.assetId);
            if (!a) return null;
            const isImage = (a.mime || "").startsWith("image/");
            const isProfile = row.profileAssetId === a.id;
            body = (
              <>
                {mi("externalLink", t("common.open"), () => openAssetPreview(col.id, row.id, a.id))}
                {mi("pencil", t("common.rename"), () => void renameEntityAsset(col.id, row.id, a.id))}
                {isImage && mi("star", isProfile ? t("asset.currentIcon") : t("asset.setAsIcon"), () => void setEntityProfileAsset(col.id, row.id, a.id), { disabled: isProfile })}
                <div className="app-menu-sep" />
                {mi("trash", t("common.delete"), () => void confirmDeleteAsset(col.id, row.id, a.id), { danger: true })}
              </>
            );
          }
          return (
            <>
              <div onClick={close} onContextMenu={(e) => { e.preventDefault(); close(); }} style={{ position: "fixed", inset: 0, zIndex: 299 }} />
              <div data-assetmenupopup className="app-menu" role="menu" onKeyDown={menuKeyNav}
                style={{ position: "fixed", top: Math.min(m.y + 4, window.innerHeight - 200), left: Math.max(8, Math.min(m.x, window.innerWidth - 230)), zIndex: 300, minWidth: 210 }}>
                {body}
              </div>
            </>
          );
        })()}

        {/* Record row right-click menu */}
        {rowCtxMenu && project && (() => {
          const m = rowCtxMenu;
          const close = () => setRowCtxMenu(null);
          const assetsOn = project.collections.find((c) => c.id === m.collectionId)?.assetsEnabled !== false;
          return (
            <>
              <div onClick={close} onContextMenu={(e) => { e.preventDefault(); close(); }} style={{ position: "fixed", inset: 0, zIndex: 290 }} />
              <div className="app-menu" role="menu" onKeyDown={menuKeyNav} style={{ position: "fixed", top: Math.min(m.y + 4, window.innerHeight - 190), left: Math.max(8, Math.min(m.x, window.innerWidth - 220)), zIndex: 300, minWidth: 200 }}>
                <button type="button" role="menuitem" className="app-menu-item" onClick={() => { close(); openRecordPage(m.collectionId, m.rowId); }}>
                  <UiIcon name="file" /><span className="app-menu-label">{t("rec.editAsPage")}</span>
                </button>
                <button type="button" role="menuitem" className="app-menu-item" data-testid="row-open-beside" onClick={() => { close(); openBeside({ kind: "record", collectionId: m.collectionId, rowId: m.rowId }); }}>
                  <UiIcon name="splitView" /><span className="app-menu-label">{t("beside.open")}</span>
                </button>
                {assetsOn && (
                  <button type="button" role="menuitem" className="app-menu-item" onClick={() => { close(); pickAssetsFor(m.collectionId, m.rowId); }}>
                    <UiIcon name="upload" /><span className="app-menu-label">{t("ctx.uploadAsset")}</span>
                  </button>
                )}
                <div className="app-menu-sep" />
                <button type="button" role="menuitem" className="app-menu-item is-danger" onClick={() => { close(); deleteRow(m.collectionId, m.rowId); }}>
                  <UiIcon name="trash" /><span className="app-menu-label">{t("rec.deleteRow")}</span>
                </button>
              </div>
            </>
          );
        })()}

        {quickOpen && project && (() => {
            const openDoc = (id: Id) => { if (focusOtherPageIfShowing({ docId: id })) return; pageIntoFocusedPane({ docId: id }); setActiveDocId(id); setFocusView("doc"); setRecordPage(null); };
            const openHit = (hit: TextHit, query: string, beside: boolean) => {
              const tg = hit.source.target;
              lastSearchRef.current = query;
              trackFeature("text_search", { in: tg.kind });
              if (tg.kind === "doc") { if (beside) openBeside({ kind: "doc", id: tg.docId }); else openDoc(tg.docId); }
              else if (tg.kind === "record") { if (beside) openBeside({ kind: "record", collectionId: tg.collectionId, rowId: tg.rowId }); else openRecordPage(tg.collectionId, tg.rowId); }
              else if (beside) openBeside({ kind: "condition", id: tg.datasetId });
              else openDataset(tg.datasetId);
              setSearchJump({ target: tg, at: hit.at, text: hit.source.text.slice(hit.at, hit.at + hit.len), nonce: Date.now() });
            };
            const out: QuickItem[] = [];
            for (const d of project.documents) out.push({ key: "d:" + d.id, group: "doc", label: d.title || t("common.untitled"), sub: (d.folderPath ?? []).join(" › "), onOpen: () => openDoc(d.id), onOpenBeside: () => openBeside({ kind: "doc", id: d.id }) });
            for (const c of project.collections) out.push({ key: "t:" + c.id, group: "table", label: c.name, sub: (c.folderPath ?? []).join(" › "), color: c.color, onOpen: () => { if (focusOtherDataIfShowing({ collectionId: c.id, assets: false })) return; setRecordPage(null); setAssetBrowserCol(null); setActiveCollectionId(c.id); setFocusView("collection"); }, onOpenBeside: () => openBeside({ kind: "table", id: c.id }) });
            for (const ds of getDatasets(project)) out.push({ key: "c:" + ds.id, group: "cond", label: ds.name, onOpen: () => openDataset(ds.id), onOpenBeside: () => openBeside({ kind: "condition", id: ds.id }) });
            for (const c of project.collections) for (const r of c.rows) {
              const id = String(r.values["id"] ?? "");
              const name = String(r.values["name"] ?? "");
              out.push({ key: "r:" + r.id, group: "record", label: name || id || r.id, sub: name && id ? `${c.name} · ${id}` : c.name, also: id, color: c.color, onOpen: () => openRecordPage(c.id, r.id), onOpenBeside: () => openBeside({ kind: "record", collectionId: c.id, rowId: r.id }) });
            }
            // Beside picks: leave out what the focused pane already shows.
            const shown = focusedPaneKind === "page" && activePage
              ? ("docId" in activePage ? "d:" + activePage.docId : "r:" + activePage.rowId)
              : focusedPaneKind === "data" && activeData
                ? ("datasetId" in activeData ? "c:" + activeData.datasetId : activeData.assets ? "" : "t:" + activeData.collectionId)
                : "";
            const beside = quickOpen === "beside";
            return (
              <QuickOpen project={project} items={beside ? out.filter((x) => x.key !== shown) : out} beside={beside} hiddenGroup={beside ? shown : undefined}
                initialQuery={lastSearchRef.current} onPickName={() => { lastSearchRef.current = ""; }} onOpenHit={openHit} onClose={() => setQuickOpen(false)} />
            );
        })()}

        {/* Asset viewer (plays sprites) */}
        {assetViewer && project && (() => {
          const col = project.collections.find((c) => c.id === assetViewer.collectionId);
          const row = col?.rows.find((r) => r.id === assetViewer.rowId);
          if (!col || !row || !(row.assets ?? []).length) return null;
          const cid = col.id, rid = row.id;
          return (
            <AssetViewer
              assets={row.assets ?? []}
              profileId={row.profileAssetId}
              recordLabel={getRowLabel(row) || String(row.values["id"] ?? "")}
              openKey={assetViewer.key}
              onNavigate={(key) => setAssetViewer({ collectionId: cid, rowId: rid, key })}
              onClose={() => setAssetViewer(null)}
              getUrl={assetUrlFor}
              onUpload={(files) => void addAssetsToEntity(cid, rid, files)}
              onOpen={(key) => setAssetViewer({ collectionId: cid, rowId: rid, key })}
              onSetIcon={(id) => void setEntityProfileAsset(cid, rid, id)}
              onRename={(id, base) => void renameEntityAsset(cid, rid, id, base)}
              onDelete={(id) => void confirmDeleteAsset(cid, rid, id)}
              onUpdateSprite={(id, patch) => updateAssetSprite(cid, rid, id, patch)}
            />
          );
        })()}

        {/* Table "Assets" cell popover */}
        {assetPop && project && (() => {
          const col = project.collections.find((c) => c.id === assetPop.collectionId);
          const row = col?.rows.find((r) => r.id === assetPop.rowId);
          if (!col || !row) return null;
          const cid = col.id, rid = row.id;
          const close = () => setAssetPop(null);
          const w = 440;
          const left = Math.max(8, Math.min(assetPop.x, window.innerWidth - w - 8));
          const top = Math.min(assetPop.y + 6, window.innerHeight - 320);
          return (
            <>
              <div style={{ position: "fixed", inset: 0, zIndex: 379 }} onMouseDown={close} />
              <div className="ag-pop" style={{ left, top }} data-testid="asset-popover"
                onKeyDown={(e) => { if (e.key === "Escape") close(); }}>
                <AssetGallery
                  compact
                  assets={row.assets ?? []}
                  profileId={row.profileAssetId}
                  uploading={uploadingCount}
                  header={
                    <div className="ag-pop-head">
                      <b dir="auto">{getRowLabel(row) || String(row.values["id"] ?? "")}</b>
                      <span className="ag-count">{t("ag.nFiles").replace("{n}", String((row.assets ?? []).length))}</span>
                      {uploadingCount > 0 && <span className="ag-count">{t("asset.uploading")} {uploadingCount}…</span>}
                      <button type="button" className="ag-btn" style={{ marginInlineStart: "auto", height: 28 }} onClick={() => { close(); openRecordPage(cid, rid); }}>{t("ag.openRecord")}</button>
                      <button type="button" className="av-ib" onClick={close} aria-label={t("common.close")}><UiIcon name="x" /></button>
                    </div>
                  }
                  getUrl={assetUrlFor}
                  onUpload={(files) => void addAssetsToEntity(cid, rid, files)}
                  onOpen={(key) => openAssetPreview(cid, rid, key)}
                  onSetIcon={(id) => void setEntityProfileAsset(cid, rid, id)}
                  onRename={(id, base) => void renameEntityAsset(cid, rid, id, base)}
                  onDelete={(id) => void confirmDeleteAsset(cid, rid, id)}
                />
              </div>
            </>
          );
        })()}

        {/* Sidebar tree menu (right-click or ⋯): documents, tables and their folders */}
        {treeCtxMenu && project && (() => {
          const m = treeCtxMenu;
          const close = () => setTreeCtxMenu(null);
          const item = (icon: React.ComponentProps<typeof UiIcon>["name"], label: string, onClick: () => void, opts: { danger?: boolean; hint?: string; testId?: string } = {}) => (
            <button type="button" role="menuitem" className={"app-menu-item" + (opts.danger ? " is-danger" : "")} data-testid={opts.testId}
              onClick={() => { close(); onClick(); }}>
              <UiIcon name={icon} /><span className="app-menu-label">{label}</span>{opts.hint && <span className="app-menu-hint"><kbd>{opts.hint}</kbd></span>}
            </button>
          );
          let body: React.ReactNode = null;
          if (m.targetType === "folder" && m.path) {
            const path = m.path;
            const key = path.join("/");
            body = (
              <>
                {item("plus", m.kind === "doc" ? t("side.newDocHere") : t("side.newTableHere"), () => (m.kind === "doc" ? addDocument(path) : addCollection(path)))}
                {item("folder", t("ctx.newSubfolder"), () => addFolder(m.kind, path))}
                <div className="app-menu-sep" />
                {item("pencil", t("common.rename"), () => setInlineRename({ kind: m.kind === "doc" ? "docfolder" : "colfolder", id: key }), { hint: "F2" })}
                {item("trash", t("ctx.deleteFolder"), () => deleteFolder(m.kind, path), { danger: true })}
              </>
            );
          } else if (m.targetType === "item" && m.id) {
            const id = m.id;
            body = m.kind === "doc" ? (
              <>
                {item("file", t("common.open"), () => { if (focusOtherPageIfShowing({ docId: id })) return; pageIntoFocusedPane({ docId: id }); setActiveDocId(id); setFocusView("doc"); setRecordPage(null); })}
                {item("splitView", t("beside.open"), () => openBeside({ kind: "doc", id }), { hint: ALT_CLICK, testId: "ctx-open-beside" })}
                <div className="app-menu-sep" />
                {item("pencil", t("common.rename"), () => setInlineRename({ kind: "doc", id }), { hint: "F2", testId: "menu-rename" })}
                {item("copy", t("side.duplicate"), () => duplicateDocument(id), { testId: "menu-duplicate" })}
                {item("folderOpen", t("side.moveTo"), () => void moveItemToFolderPrompt("doc", id))}
                <div className="app-menu-sep" />
                {item("trash", t("common.delete"), () => deleteDocument(id), { danger: true })}
              </>
            ) : (
              <>
                {item("table", t("common.open"), () => { if (focusOtherDataIfShowing({ collectionId: id, assets: false })) return; setAssetBrowserCol(null); setActiveCollectionId(id); setFocusView("collection"); })}
                {item("splitView", t("beside.open"), () => openBeside({ kind: "table", id }), { hint: ALT_CLICK, testId: "ctx-open-beside" })}
                <div className="app-menu-sep" />
                {item("pencil", t("common.rename"), () => setInlineRename({ kind: "col", id }), { hint: "F2" })}
                {item("folderOpen", t("side.moveTo"), () => void moveItemToFolderPrompt("col", id))}
                <div className="app-menu-sep" />
                {item("trash", t("common.delete"), () => deleteCollection(id), { danger: true })}
              </>
            );
          }
          if (!body) return null;
          return (
            <>
              <div onClick={close} onContextMenu={(e) => { e.preventDefault(); close(); }} style={{ position: "fixed", inset: 0, zIndex: 200 }} />
              <div className="app-menu" role="menu" data-testid="tree-menu" onKeyDown={menuKeyNav}
                style={{ position: "fixed", top: Math.min(m.y + 4, window.innerHeight - 260), left: Math.max(8, Math.min(m.x, window.innerWidth - 240)), zIndex: 201, minWidth: 220 }}>
                {body}
              </div>
            </>
          );
        })()}

        {/* WORLD MAP overlay (full-screen, above everything) — web only; desktop uses a separate window */}
        {worldMapOpen && project && !isDesktop && (
          <WorldMap
            imageUrl={worldMapImageUrl}
            worldName={project.view?.worldMapName ?? ""}
            worldNameCollectionId={project.view?.worldMapNameCollectionId}
            worldNameEntityId={project.view?.worldMapNameEntityId}
            worldMapIncludeInWiki={project.view?.worldMapIncludeInWiki ?? false}
            docPins={(project.worldMapDocPins ?? []) as WorldMapDocPin[]}
            labelPins={(project.worldMapLabelPins ?? []) as WorldMapLabelPin[]}
            documents={project.documents}
            collections={project.collections}
            onClose={() => setWorldMapOpen(false)}
            onUploadImage={uploadWorldMapImage}
            onPickImagePath={setWorldMapImageFromAsset}
            onRemoveImage={removeWorldMapImage}
            onSetWorldName={setWorldMapName}
            onSetIncludeInWiki={setWorldMapIncludeInWiki}
            onAddDocPin={addWorldMapDocPin}
            onMoveDocPin={updateWorldMapDocPinPos}
            onRemoveDocPin={removeWorldMapDocPin}
            onAddLabelPin={addWorldMapLabelPin}
            onMoveLabelPin={updateWorldMapLabelPinPos}
            onRemoveLabelPin={removeWorldMapLabelPin}
            onSetDocPinBorder={setWorldMapDocPinBorder}
            onSetLabelPinBorder={setWorldMapLabelPinBorder}
            onOpenDoc={(id) => { setActiveDocId(id); setWorldMapOpen(false); }}
            onOpenRecord={(cid, eid) => { openRecordPage(cid, eid); setWorldMapOpen(false); }}
            onSave={() => saveProjectToSupabase()}
            showWikiOption={!isDesktop || !!wikiReach || !!project.view?.worldMapIncludeInWiki}
            savedMaps={(archiveActiveWorldMap(project).worldMaps).map((m) => ({ id: m.id, name: m.name, hasImage: !!m.imagePath, collectionId: m.collectionId, entityId: m.entityId }))}
              onSetPinStyle={setWorldMapPinStyle}
              scale={project.view?.worldMapScale ?? null}
              onSetScale={setWorldMapScale}
              fog={project.view?.worldMapFog ?? null}
              onSetFog={setWorldMapFog}
              texts={(project.worldMapTexts ?? []) as MapTextLabel[]}
              onAddText={addWorldMapText}
              onUpdateText={updateWorldMapText}
              onRemoveText={removeWorldMapText}
            activeMapId={project.view?.activeWorldMapId ?? ""}
            onMakeNewMap={makeNewWorldMap}
            onLoadMap={loadWorldMap}
            onSelectRecord={selectOrCreateWorldMapForRecord}
            onClearDocPins={clearWorldMapDocPins}
            onClearLabelPins={clearWorldMapLabelPins}
            saveMessage={saveMessage}
          />
        )}

        {/* TIMELINE overlay (web only; desktop opens the timeline in a window) */}
        {timelineEnabled && !isDesktop && !(dualToolActive && dualTool === "timeline") && (
          <div
            style={{
              position: "fixed",
              left: 0,
              right: 0,
              bottom: 0,
              height: timelineHeight,
              zIndex: 80,
              borderTop: "1px solid var(--border-2)",
              background: "var(--bg-surface)",
              boxShadow: "0 -10px 25px var(--overlay-3)",
              display: "flex",
              flexDirection: "column",
            }}
          >
            {/* Slim drag-to-resize strip (the Close button lives in the Timeline header now) */}
            <div
              onMouseDown={beginTimelineResize}
              title={t("common.dragResize")}
              style={{ height: 6, flexShrink: 0, cursor: "ns-resize", background: "var(--bg-hover)" }}
            />

            <div style={{ flex: 1, minHeight: 0 }}>
              <Timeline
                enabled={timelineEnabled}
                documents={project.documents}
                collections={project.collections}
                labels={timelineLabels}
                beatCount={timelineBeatCount}
                timelineCovers={timelineCoverUrls}
                sectionTitles={project.view?.timelineSectionTitles ?? {}}
                onRenameSection={renameTimelineSection}
                onInsertBeat={insertBeatAfter}
                onRemoveBeat={removeBeatAt}
                onMoveDoc={moveDocOnTimeline}
                onOpenDoc={(id) => setActiveDocId(id)}
                onAddEntityLabel={addTimelineEntityLabel}
                onDeleteLabel={deleteTimelineLabel}
                onUploadCover={uploadTimelineCover}
                onRemoveCover={removeTimelineCover}
                onSelectEntity={openEntityInCollection}
                style={timelineStyle}
                onSetStyle={setTimelineStyle}
                lineDocs={timelineLine.docs}
                linePins={timelineLine.pins}
                onAddLineDoc={addTimelineLineDoc}
                onUpdateLineDoc={updateTimelineLineDoc}
                onRemoveLineDoc={removeTimelineLineDoc}
                onAddLinePin={addTimelineLinePin}
                onUpdateLinePin={updateTimelineLinePin}
                onRemoveLinePin={removeTimelineLinePin}
                onSetLineOrder={setTimelineLineOrder}
                onClose={() => setTimelineVisible(false)}
              />
            </div>
          </div>
        )}
      </div>
    </div>
    </LinkPickerContext.Provider>
  );
};

export default App;
