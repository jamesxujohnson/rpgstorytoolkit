// StoryEditor.tsx
import React, { useMemo } from "react";
import { LexicalComposer } from "@lexical/react/LexicalComposer";
import { RichTextPlugin } from "@lexical/react/LexicalRichTextPlugin";
import { ContentEditable } from "@lexical/react/LexicalContentEditable";
import { HistoryPlugin } from "@lexical/react/LexicalHistoryPlugin";
import { OnChangePlugin } from "@lexical/react/LexicalOnChangePlugin";
import { LexicalErrorBoundary } from "@lexical/react/LexicalErrorBoundary";
import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import { createPortal } from "react-dom";
import { useLang } from "./i18n";
import { trackFeature } from "./analytics";

// Baton to prevent the selection listener from clearing state immediately after a link click
const recentLinkClickBaton = { t: 0 };

import type { EditorState, NodeKey, TextNode } from "lexical";
import {
  $createParagraphNode,
  $createRangeSelection,
  $createTextNode,
  $getNearestNodeFromDOMNode,
  $getRoot,
  $getSelection,
  $isRangeSelection,
  $isTextNode,
  $setSelection,
  SELECTION_CHANGE_COMMAND,
  KEY_DOWN_COMMAND,
  KEY_ESCAPE_COMMAND,
  COMMAND_PRIORITY_LOW,
  COMMAND_PRIORITY_HIGH,
  FORMAT_TEXT_COMMAND,
  $isElementNode,
} from "lexical";
import { HeadingNode, $createHeadingNode, $isHeadingNode } from "@lexical/rich-text";
import { $setBlocksType } from "@lexical/selection";
import { HorizontalRuleNode, INSERT_HORIZONTAL_RULE_COMMAND } from "@lexical/react/LexicalHorizontalRuleNode";
import { HorizontalRulePlugin } from "@lexical/react/LexicalHorizontalRulePlugin";
import { ListNode, ListItemNode, $isListNode, INSERT_UNORDERED_LIST_COMMAND, INSERT_ORDERED_LIST_COMMAND, REMOVE_LIST_COMMAND } from "@lexical/list";
import { ListPlugin } from "@lexical/react/LexicalListPlugin";
import { MarkdownShortcutPlugin } from "@lexical/react/LexicalMarkdownShortcutPlugin";
import { UNORDERED_LIST, ORDERED_LIST } from "@lexical/markdown";
import { growOverLabelOverlap } from "./editor/chipText";
import RecordPicker, { type PickerAnchor, type PickerHandle } from "./editor/RecordPicker";
import { fromLinkItems, pushRecentLink, readRecentLinks, recKey } from "./editor/recordPickerLogic";
import { EntityLinkNode, $isEntityLinkNode } from "./editor/EntityLinkNode";
import { nearestMatch } from "./projectSearch";
import { wrapRangeAsChip, collectLinksAndText, $buildTextIndex } from "./editor/linkEngine";

import type { Id, EntityLink } from "./types";

// Imperative handle the host (App) uses to mutate links inside the live editor.
export interface LinkEditorApi {
  // Replace the text in [start,end) with a chip for the given record.
  wrapRange: (start: number, end: number, chipText: string, data: { linkId: string; collectionId: string; entityId: string; linkMode: "label" | "text"; color?: string }) => void;
  // Re-point an existing chip at a different record (relabel = set text to label).
  updateLink: (linkId: string, data: { collectionId: string; entityId: string; label: string; color?: string; relabel: boolean }) => void;
  // Turn the chip with this linkId back into plain text.
  unlink: (linkId: string) => void;
}

const HIDDEN_LINE_MARKER = "\u200B";

const isTrulyEmptyParagraphText = (s: string): boolean => {
  return String(s ?? "").trim().length === 0;
};

const isMarkerOnlyParagraphText = (s: string): boolean => {
  return String(s ?? "") === HIDDEN_LINE_MARKER;
};

const collapseExcessBlankParagraphs = (s: string): string => {
  const t = String(s ?? "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n");
  // Disallow 2+ consecutive empty paragraphs, which show up as 3+ newlines in plain text.
  return t.replace(/\n{3,}/g, "\n\n");
};

const SyncExternalValuePlugin: React.FC<{
  docKey: string;
  value: string;
  richValue?: string;
  lastEmittedRichRef?: React.MutableRefObject<string>;
}> = ({ docKey, value, richValue, lastEmittedRichRef }) => {
  const [editor] = useLexicalComposerContext();
  const lastDocKeyRef = React.useRef<string>("");

  React.useEffect(() => {
    const switchingDoc = lastDocKeyRef.current !== docKey;
    const incomingRich = richValue ?? "";

    // When NOT switching documents, only reload for an EXTERNAL richContent change
    // (e.g. a record rename rewriting chips). Changes the editor itself emitted match
    // lastEmittedRich, so they don't trigger a disruptive reload mid-typing.
    if (!switchingDoc) {
      if (
        lastEmittedRichRef &&
        incomingRich &&
        incomingRich.trim().startsWith("{") &&
        incomingRich !== lastEmittedRichRef.current
      ) {
        try {
          editor.setEditorState(editor.parseEditorState(incomingRich));
          lastEmittedRichRef.current = incomingRich;
        } catch {
          /* ignore */
        }
      }
      return;
    }

    lastDocKeyRef.current = docKey;
    if (lastEmittedRichRef) lastEmittedRichRef.current = incomingRich;

    // Prefer rich state if present + parseable. Fall back to plain text.
    if (incomingRich && incomingRich.trim().startsWith("{")) {
      try {
        const parsed = editor.parseEditorState(incomingRich);
        editor.setEditorState(parsed);
        return;
      } catch {
        // fall through to plain text
      }
    }

    editor.update(() => {
      const root = $getRoot();
      root.clear();

      const text = collapseExcessBlankParagraphs(value ?? "");

      // IMPORTANT:
      // Lexical root.getTextContent() uses "\n\n" between top-level blocks.
      // So when we load plain text (no rich JSON), we must reconstruct blocks
      // from "\n\n" to preserve empty paragraphs and keep indices stable.
      const blocks = text.split("\n\n"); // keeps empty segments (""), which represent empty paragraphs

      // Always keep at least one paragraph
      if (blocks.length === 0) {
        root.append($createParagraphNode());
        return;
      }

      for (const b of blocks) {
        const p = $createParagraphNode();
        if (b.length > 0) {
          p.append($createTextNode(b));
        }
        // If b === "", this becomes a real empty paragraph (the "blank line" you need)
        root.append(p);
      }
    });
  }, [editor, docKey, richValue, lastEmittedRichRef]);

  return null;
};

type AnchorRect = {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
};

type SelectionRange = {
  start: number;
  end: number;
  text: string;
  anchorRect: AnchorRect | null;
};

export type SlashEntityItem = {
  collectionId: Id;
  collectionName: string;
  collectionColor?: string;
  entityId: Id; // internal stable row.id
  displayId?: string; // user-facing ID, usually row.values["id"]
  label: string; // display label (usually row.values.name)
  summary?: string; // short line shown under the name in the picker
};

type SlashLinkCreatePayload = {
  newText: string;
  start: number;
  end: number;
  collectionId: Id;
  entityId: Id;
};

type DialogueQuoteLinkCreatePayload = {
  start: number;
  end: number;
  collectionId: Id;
  entityId: Id;
};

// Lexical's root.getTextContent() inserts "\n\n" between top-level blocks (paragraphs).
// Any global-index math we do (links, selections, slash menus) must match that behavior.
function buildTextNodeIndex(root: any): { nodes: TextNode[]; starts: number[]; totalLength: number } {
  // Must mirror Lexical's getTextContent() (lists, rules and line breaks included).
  return $buildTextIndex(root);
}

function computeCollapsedCursorIndexFromDOM(editor: any): number | null {
  const rootElem = editor.getRootElement?.();
  const sel = window.getSelection();
  if (!rootElem || !sel || sel.rangeCount === 0) return null;

  const r = sel.getRangeAt(0);
  if (!rootElem.contains(r.endContainer)) return null;

  const pre = r.cloneRange();
  pre.selectNodeContents(rootElem);
  pre.setEnd(r.endContainer, r.endOffset);

  const domLen = pre.toString().length;

  // Lexical root.getTextContent() inserts "\n\n" between top-level blocks.
  // The DOM range string typically only accounts for a single "\n" between blocks.
  // So add +1 for each top-level block boundary before the caret.
  let extraBetweenTopBlocks = 0;

  try {
    editor.getEditorState().read(() => {
      const selection = $getSelection();
      if (!$isRangeSelection(selection) || !selection.isCollapsed()) return;

      const root = $getRoot();
      const topBlocks = root.getChildren();

      const top = selection.anchor.getNode().getTopLevelElementOrThrow();
      const topKey = top.getKey();

      const topIndex = topBlocks.findIndex((n: any) => n.getKey?.() === topKey);
      if (topIndex > 0) extraBetweenTopBlocks = topIndex;
    });
  } catch {
    // ignore; fall back to domLen
  }

  return domLen + extraBetweenTopBlocks;
}

function computeCollapsedCursorIndex(editor: any): number | null {
  const selection = $getSelection();
  if (!$isRangeSelection(selection) || !selection.isCollapsed()) return null;

  const root = $getRoot();
  const { nodes, starts, totalLength } = buildTextNodeIndex(root);
  if (nodes.length === 0) return 0;

  const nodeStartMap = new Map<NodeKey, number>();
  for (let i = 0; i < nodes.length; i++) {
    nodeStartMap.set(nodes[i].getKey(), starts[i]);
  }

  const anchor = selection.anchor;

  // Prefer Lexical selection mapping; fall back to DOM measurement for edge cases.
  if ($isTextNode(anchor.getNode())) {
    const tn = anchor.getNode() as TextNode;
    const start = nodeStartMap.get(tn.getKey());
    if (start == null) return computeCollapsedCursorIndexFromDOM(editor);
    const local = Math.max(0, Math.min(anchor.offset, tn.getTextContentSize()));
    return Math.max(0, Math.min(start + local, totalLength));
  }

  const domSel = window.getSelection();
  const domNode = domSel?.anchorNode;
  const nearest = domNode ? $getNearestNodeFromDOMNode(domNode) : null;
  if (nearest && $isTextNode(nearest)) {
    const tn = nearest as TextNode;
    const start = nodeStartMap.get(tn.getKey());
    if (start == null) return computeCollapsedCursorIndexFromDOM(editor);
    const local = Math.max(0, Math.min(anchor.offset, tn.getTextContentSize()));
    return Math.max(0, Math.min(start + local, totalLength));
  }

  return computeCollapsedCursorIndexFromDOM(editor);
}

function getDomSelectionRect(): AnchorRect | null {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return null;
  const r = sel.getRangeAt(0);
  const rect = r.getBoundingClientRect();
  if (!rect || (rect.width === 0 && rect.height === 0)) return null;

  return {
    left: rect.left,
    top: rect.top,
    right: rect.right,
    bottom: rect.bottom,
    width: rect.width,
    height: rect.height,
  };
}

export type EditorFindTarget = { docKey: string; at: number; text: string; nonce: number };

interface StoryEditorProps {
  docKey: string;

  value: string;
  onChange: (newText: string) => void;

  // Optional rich editor state (Lexical JSON). Persisted separately from `value`.
  richValue?: string;
  onRichChange?: (newStateJson: string) => void;

  onSelectionChange: (range: SelectionRange | null) => void;
  // Passive link popover when caret is inside a linked span
  onCaretLinkChange?: (payload: { linkId: Id | null; anchorRect: AnchorRect | null }) => void;


  // For highlighting / clicking existing links
  entityLinks?: EntityLink[];
  getCollectionColor?: (collectionId: Id) => string | undefined;
  onHighlightClick?: (linkId: Id, anchorRect: DOMRect, ev?: MouseEvent) => void;

  // Links are now chips inside the document; the editor derives the offset index and
  // reports it up so downstream consumers (wiki/export/timeline) stay in sync.
  onLinksChange?: (links: EntityLink[]) => void;
  // Imperative handle for creating/removing links from the host's link popover.
  linkApiRef?: React.MutableRefObject<LinkEditorApi | null>;

  // A search result to show: scroll to it, flash it and put the caret after it. Ignored
  // unless its docKey is this editor's; each nonce is shown once.
  findTarget?: EditorFindTarget | null;

  // Slash-linking
  slashItems?: SlashEntityItem[];
  onSlashLinkCreate?: (payload: SlashLinkCreatePayload) => void;
  enableSlashLinking?: boolean;

  // Dialogue quote-linking (triggered by typing a closing quote)
  dialogueQuoteItems?: SlashEntityItem[];
  onDialogueQuoteLinkCreate?: (payload: DialogueQuoteLinkCreatePayload) => void;
  enableDialogueQuoteLinking?: boolean;
  // Show the Redact / Spoiler buttons (only where the text can reach the public wiki).
  showWikiMarks?: boolean;
  // Link button / Ctrl+L with text selected: the host opens the record picker for it.
  onRequestLink?: () => void;
  // Shift+Enter in the "/" picker: link and open the record.
  onOpenRecord?: (collectionId: string, entityId: string) => void;
}

// Minimal theme
const theme = {
  paragraph: "se-paragraph",
  hr: "se-hr",
  list: {
    ul: "se-ul",
    ol: "se-ol",
    listitem: "se-li",
    nested: { listitem: "se-nested-li" },
  },
  heading: {
    h1: "se-h1",
    h2: "se-h2",
    h3: "se-h3",
  },
  text: {
    bold: "se-text-bold",
    italic: "se-text-italic",
    // Lexical's highlight bit is the app's "redacted" mark (see src/wiki/redact.ts).
    highlight: "se-text-redacted",
    // Lexical's capitalize bit is the app's "spoiler" mark (click to reveal on the wiki).
    capitalize: "se-text-spoiler",
  },
};

function onError(error: Error) {
  // eslint-disable-next-line no-console
  console.error(error);
}

const MOD_KEY = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform) ? "\u2318" : "Ctrl+";
const REDACT_KEYS = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform) ? "\u2318\u21e7X" : "Ctrl+Shift+X";
const LINK_KEYS = `${MOD_KEY}L`;

const ToolbarPlugin: React.FC<{ showWikiMarks: boolean; canLink: boolean; onRequestLink?: () => void }> = ({ showWikiMarks, canLink, onRequestLink }) => {
  const { t } = useLang();
  const [editor] = useLexicalComposerContext();

  const onBold = () => editor.dispatchCommand(FORMAT_TEXT_COMMAND, "bold");
  const onItalic = () => editor.dispatchCommand(FORMAT_TEXT_COMMAND, "italic");
  // Redacted = hidden on the public wiki (only the author sees it).
  const onRedact = () => { trackFeature("redact"); editor.dispatchCommand(FORMAT_TEXT_COMMAND, "highlight"); };
  // Spoiler = blurred on the public wiki until a reader clicks it.
  const onSpoiler = () => { trackFeature("spoiler"); editor.dispatchCommand(FORMAT_TEXT_COMMAND, "capitalize"); };
  const [active, setActive] = React.useState({ bold: false, italic: false, redact: false, spoiler: false, block: "" });

  React.useEffect(() => {
    const read = () => {
      editor.getEditorState().read(() => {
        const sel = $getSelection();
        // Which block the cursor is in (paragraph / h1-h3), so P and H1-H3 show it.
        let block = "";
        if ($isRangeSelection(sel)) {
          const top = sel.anchor.getNode().getTopLevelElement?.();
          block = $isHeadingNode(top) ? top.getTag() : $isListNode(top) ? top.getListType() : top?.getType() === "paragraph" ? "p" : "";
        }
        const next = $isRangeSelection(sel)
          ? { bold: sel.hasFormat("bold"), italic: sel.hasFormat("italic"), redact: sel.hasFormat("highlight"), spoiler: sel.hasFormat("capitalize"), block }
          : { bold: false, italic: false, redact: false, spoiler: false, block: "" };
        setActive((p) => (p.bold === next.bold && p.italic === next.italic && p.redact === next.redact && p.spoiler === next.spoiler && p.block === next.block ? p : next));
      });
    };
    const offUpdate = editor.registerUpdateListener(read);
    // Ctrl/Cmd+Shift+X toggles redaction.
    const offKey = editor.registerCommand(
      KEY_DOWN_COMMAND,
      (e: KeyboardEvent) => {
        if (!(e.ctrlKey || e.metaKey) || !e.shiftKey || e.altKey || e.key.toLowerCase() !== "x") return false;
        e.preventDefault();
        editor.dispatchCommand(FORMAT_TEXT_COMMAND, "highlight");
        return true;
      },
      COMMAND_PRIORITY_LOW
    );
    return () => { offUpdate(); offKey(); };
  }, [editor]);

  // Link: with text selected, the host's picker links it; otherwise type "/" at the
  // caret (with a space first when it follows a word), which opens the same picker.
  const onLinkRef = React.useRef<() => void>(() => {});
  onLinkRef.current = () => {
    if (!canLink) return;
    let selected = false;
    editor.getEditorState().read(() => {
      const sel = $getSelection();
      selected = $isRangeSelection(sel) && !sel.isCollapsed() && sel.getTextContent().trim().length > 0;
    });
    if (selected) { onRequestLink?.(); return; }
    editor.focus();
    editor.update(() => {
      const sel = $getSelection();
      if (!$isRangeSelection(sel)) return;
      const node = sel.anchor.getNode();
      const before = $isTextNode(node) ? node.getTextContent().slice(0, sel.anchor.offset) : "";
      sel.insertText(before && !/[\s([{]$/.test(before) ? " /" : "/");
    });
  };
  // Esc closes menus and cards but keeps the caret in the text. Lexical's default blurs
  // the editor, and a click right after could then type at the old caret (e.g. inside a chip).
  React.useEffect(() => editor.registerCommand(KEY_ESCAPE_COMMAND, () => true, COMMAND_PRIORITY_LOW), [editor]);
  React.useEffect(() => editor.registerCommand(
    KEY_DOWN_COMMAND,
    (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== "l") return false;
      e.preventDefault();
      onLinkRef.current();
      return true;
    },
    COMMAND_PRIORITY_LOW
  ), [editor]);

  const toggleList = (kind: "bullet" | "number") => {
    if (active.block === kind) editor.dispatchCommand(REMOVE_LIST_COMMAND, undefined);
    else editor.dispatchCommand(kind === "bullet" ? INSERT_UNORDERED_LIST_COMMAND : INSERT_ORDERED_LIST_COMMAND, undefined);
  };

  const setParagraph = () => {
    editor.update(() => {
      const selection = $getSelection();
      if (!$isRangeSelection(selection)) return;
      $setBlocksType(selection, () => $createParagraphNode());
    });
  };

  const setHeading = (tag: "h1" | "h2" | "h3") => {
    editor.update(() => {
      const selection = $getSelection();
      if (!$isRangeSelection(selection)) return;

      const anchorNode = selection.anchor.getNode();
      const top =
        anchorNode.getTopLevelElementOrThrow?.() ??
        ($isElementNode(anchorNode) ? anchorNode : null);

      const isSameHeading =
        top?.getType?.() === "heading" &&
        (top as any).getTag?.() === tag;

      if (isSameHeading) {
        $setBlocksType(selection, () => $createParagraphNode());
        return;
      }

      $setBlocksType(selection, () => $createHeadingNode(tag));
    });
  };

  const btn = (on: boolean, extra = "") => "toolBtn se-tool" + extra + (on ? " is-on" : "");
  const sep = <div className="se-tool-sep" aria-hidden="true" />;

  return (
    <div className="se-toolbar" role="toolbar" aria-label={t("editor.toolbar", "Formatting")}>
      <button type="button" onClick={onBold} className={btn(active.bold)} aria-pressed={active.bold} aria-label={t("editor.bold")} title={`${t("editor.bold")} (${MOD_KEY}B)`}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M7 5h6a3.5 3.5 0 0 1 0 7H7zM7 12h7a3.5 3.5 0 0 1 0 7H7z" />
        </svg>
      </button>
      <button type="button" onClick={onItalic} className={btn(active.italic)} aria-pressed={active.italic} aria-label={t("wmap.textItalic")} title={`${t("wmap.textItalic")} (${MOD_KEY}I)`}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M19 4h-9M14 20H5M15 4 9 20" />
        </svg>
      </button>
      {/* Wiki-only marks: shown where this text is on the public wiki, or when the
          selection already carries one (so it can still be removed). */}
      {(showWikiMarks || active.redact || active.spoiler) && (<>
      <button
        type="button"
        onClick={onRedact}
        className={btn(active.redact, " toolBtn-redact")}
        aria-pressed={active.redact}
        title={t("editor.redactTip").replace("{keys}", REDACT_KEYS)}
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="9" width="18" height="6" rx="1" fill="currentColor" stroke="none" />
          <path d="M3 5h8M3 19h12M15 5h6" />
        </svg>
        <span>{t("editor.redact")}</span>
      </button>
      <button
        type="button"
        onClick={onSpoiler}
        className={btn(active.spoiler, " toolBtn-redact")}
        aria-pressed={active.spoiler}
        title={t("editor.spoilerTip")}
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M2.1 12.3a1 1 0 0 1 0-.6 10.7 10.7 0 0 1 19.8 0 1 1 0 0 1 0 .6 10.7 10.7 0 0 1-19.8 0" strokeDasharray="2.5 2.5" />
          <circle cx="12" cy="12" r="3" />
        </svg>
        <span>{t("editor.spoiler")}</span>
      </button>
      </>)}

      {sep}

      <button type="button" onClick={setParagraph} className={btn(active.block === "p", " se-tool-text")} aria-pressed={active.block === "p"} aria-label={t("editor.paragraph")} title={t("editor.paragraph")}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M13 4v16M17 4v16M19 4H9.5a4.5 4.5 0 0 0 0 9H13" />
        </svg>
      </button>
      {(["h1", "h2", "h3"] as const).map((h) => (
        <button key={h} type="button" onClick={() => setHeading(h)} className={btn(active.block === h, " se-tool-text")} aria-pressed={active.block === h} aria-label={t(`editor.${h}`)} title={t(`editor.${h}`)}>
          <span dir="ltr">H<span className="se-tool-sub">{h[1]}</span></span>
        </button>
      ))}

      <button type="button" onClick={() => toggleList("bullet")} className={btn(active.block === "bullet")} aria-pressed={active.block === "bullet"} aria-label={t("editor.bullets")} title={`${t("editor.bullets")} (- )`} data-testid="editor-bullets">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M9 6h11M9 12h11M9 18h11" />
          <circle cx="4.5" cy="6" r="1.2" fill="currentColor" stroke="none" /><circle cx="4.5" cy="12" r="1.2" fill="currentColor" stroke="none" /><circle cx="4.5" cy="18" r="1.2" fill="currentColor" stroke="none" />
        </svg>
      </button>
      <button type="button" onClick={() => toggleList("number")} className={btn(active.block === "number")} aria-pressed={active.block === "number"} aria-label={t("editor.numbers")} title={`${t("editor.numbers")} (1. )`} data-testid="editor-numbers">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M10 6h10M10 12h10M10 18h10" />
          <path d="M4 4.5 5 4v4M4 8h2M3.8 10.8a1.1 1.1 0 0 1 2 .6c0 .9-2 1.6-2 2.6h2.2M3.8 16.3h1.4a.9.9 0 0 1 0 1.7H4.6h.6a.9.9 0 0 1 0 1.8H3.8" strokeWidth="1.4" />
        </svg>
      </button>

      {sep}

      <button type="button" onClick={() => editor.dispatchCommand(INSERT_HORIZONTAL_RULE_COMMAND, undefined)} className={btn(false)} aria-label={t("editor.divider")} title={t("editor.divider")}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <path d="M4 12h16" />
          <path d="M8 6h8M8 18h8" opacity="0.45" />
        </svg>
      </button>
      {canLink && (<>
        {sep}
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onLinkRef.current()}
          className={btn(false, " se-tool-link")}
          aria-label={t("editor.link")}
          title={t("editor.linkTip").replace("{keys}", LINK_KEYS)}
          data-testid="editor-link"
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" />
            <path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" />
          </svg>
          <span>{t("editor.link")}</span>
        </button>
      </>)}
    </div>
  );
};

const PreventConsecutiveEmptyParagraphsPlugin: React.FC = () => {
  const [editor] = useLexicalComposerContext();
  const fixingRef = React.useRef(false);

  // 1) Block Enter when current paragraph is empty AND previous top-level block is empty.
  React.useEffect(() => {
    return editor.registerCommand(
      KEY_DOWN_COMMAND,
      (e: KeyboardEvent) => {
        if ((e as any).isComposing) return false;

        // Only plain Enter creates a new paragraph. Allow Shift+Enter (linebreak), Cmd/Ctrl+Enter, etc.
        if (e.key !== "Enter" || e.shiftKey || e.altKey || e.ctrlKey || e.metaKey) return false;

        let shouldInsertHiddenMarker = false;
        let shouldBlock = false;

        editor.getEditorState().read(() => {
          const selection = $getSelection();
          if (!$isRangeSelection(selection) || !selection.isCollapsed()) return;

          const root = $getRoot();
          const blocks = root.getChildren();

          const top = selection.anchor.getNode().getTopLevelElementOrThrow?.();
          if (!top) return;

          const topType = (top as any).getType?.() ?? "";
          if (topType !== "paragraph" && topType !== "heading") return;

          const topText = String((top as any).getTextContent?.() ?? "");
          const currEmpty = isTrulyEmptyParagraphText(topText);

          // First priority: if the current line is truly empty, convert it into a hidden-marker line.
          if (currEmpty) {
            shouldInsertHiddenMarker = true;
            return;
          }

          // Backup logic: block only if the previous block is a truly empty paragraph.
          // A marker-only paragraph should NOT count as empty here.
          if (blocks.length < 2) return;

          const idx = blocks.findIndex((n: any) => n?.getKey?.() === (top as any).getKey?.());
          if (idx <= 0) return;

          const prev = blocks[idx - 1];
          const prevType = (prev as any).getType?.() ?? "";
          if (prevType !== "paragraph" && prevType !== "heading") return;

          const prevText = String((prev as any).getTextContent?.() ?? "");
          const prevEmpty =
            isTrulyEmptyParagraphText(prevText) && !isMarkerOnlyParagraphText(prevText);

          if (prevEmpty) shouldBlock = true;
        });

        if (shouldInsertHiddenMarker) {
          e.preventDefault();

          editor.update(() => {
            const selection = $getSelection();
            if (!$isRangeSelection(selection) || !selection.isCollapsed()) return;

            const top = selection.anchor.getNode().getTopLevelElementOrThrow?.();
            if (!top) return;

            top.clear?.();
            top.append($createTextNode(HIDDEN_LINE_MARKER));

            const newParagraph = $createParagraphNode();
            top.insertAfter?.(newParagraph);

            const newSel = $createRangeSelection();
            newSel.anchor.set(newParagraph.getKey(), 0, "element");
            newSel.focus.set(newParagraph.getKey(), 0, "element");
            $setSelection(newSel);
          });

          return true;
        }

        if (shouldBlock) {
          e.preventDefault();
          return true;
        }

        return false;
      },
      COMMAND_PRIORITY_LOW
    );
  }, [editor]);

  // 2) Safety net: if paste/undo creates consecutive empty paragraphs, remove extras without nuking formatting.
  React.useEffect(() => {
    return editor.registerUpdateListener(({ editorState }) => {
      if (fixingRef.current) return;

      let hasConsecutiveEmpty = false;

      editorState.read(() => {
        const root = $getRoot();
        const blocks = root.getChildren();

        let prevWasEmpty = false;

        for (const b of blocks) {
          const type = (b as any).getType?.() ?? "";
          if (type !== "paragraph" && type !== "heading") {
            prevWasEmpty = false;
            continue;
          }

          const blockText = String((b as any).getTextContent?.() ?? "");
          const empty =
            isTrulyEmptyParagraphText(blockText) && !isMarkerOnlyParagraphText(blockText);
          if (empty && prevWasEmpty) {
            hasConsecutiveEmpty = true;
            return;
          }
          prevWasEmpty = empty;
        }
      });

      if (!hasConsecutiveEmpty) return;

      fixingRef.current = true;
      editor.update(() => {
        const root = $getRoot();
        const blocks = root.getChildren();

        let prevWasEmpty = false;

        for (const b of blocks) {
          const type = (b as any).getType?.() ?? "";
          if (type !== "paragraph" && type !== "heading") {
            prevWasEmpty = false;
            continue;
          }

          const blockText = String((b as any).getTextContent?.() ?? "");
          const empty =
            isTrulyEmptyParagraphText(blockText) && !isMarkerOnlyParagraphText(blockText);

          if (empty && prevWasEmpty) {
            (b as any).remove?.();
            continue;
          }

          prevWasEmpty = empty;
        }
      });
      fixingRef.current = false;
    });
  }, [editor]);

  return null;
};

const SelectionListenerPlugin: React.FC<{
  onSelectionChange: (range: SelectionRange | null) => void;
}> = ({ onSelectionChange }) => {
  const [editor] = useLexicalComposerContext();

  React.useEffect(() => {
    return editor.registerCommand(
      SELECTION_CHANGE_COMMAND,
      () => {
        // Defer so Lexical has final selection
        setTimeout(() => {
          editor.getEditorState().read(() => {
            const selection = $getSelection();

            if (!$isRangeSelection(selection)) {
              onSelectionChange(null);
              return;
            }

            // Collapsed selection is handled by the caret-link listener (so we don't flicker/close on caret moves).
            if (selection.isCollapsed()) {
              return;
            }

            const root = $getRoot();
            const fullText = root.getTextContent();
            const selectedText = selection.getTextContent();

            if (!selectedText || selectedText.length === 0) {
              onSelectionChange(null);
              return;
            }

            // Build a map of TextNode -> global start offset (matches root.getTextContent()).
            const nodeStartMap = new Map<NodeKey, number>();
            const { nodes, starts } = buildTextNodeIndex(root);
            for (let i = 0; i < nodes.length; i++) {
              nodeStartMap.set(nodes[i].getKey(), starts[i]);
            }

            const anchor = selection.anchor;
            const focus = selection.focus;

            const resolvePointToText = (point: any, preferEnd: boolean) => {
              const node = point.getNode();
              const offset = point.offset;
              const pointType = (point as any).type; // "text" | "element"

              // Text point: offset is character offset in TextNode.
              if (pointType === "text" && $isTextNode(node)) {
                return { textNode: node as TextNode, offset };
              }

              // Element point: offset is child index in ElementNode.
              const children = node?.getChildren?.() ?? [];
              if (!Array.isArray(children) || children.length === 0) return null;

              // For the "end" point, Lexical element offsets are often positioned *after* the child,
              // so we pick offset-1 and go to its last descendant.
              // For the "start" point, pick offset and go to its first descendant.
              let childIndex = preferEnd ? offset - 1 : offset;
              if (childIndex < 0) childIndex = 0;
              if (childIndex >= children.length) childIndex = children.length - 1;

              let child: any = children[childIndex];

              // Walk to a text descendant
              const desc = preferEnd ? child.getLastDescendant?.() : child.getFirstDescendant?.();
              const candidate = desc ?? child;

              if (candidate && $isTextNode(candidate)) {
                const tn = candidate as TextNode;
                return { textNode: tn, offset: preferEnd ? tn.getTextContentSize() : 0 };
              }

              // Final fallback: nearest node from DOM selection
              const domSel = window.getSelection();
              const domNode = preferEnd ? domSel?.focusNode : domSel?.anchorNode;
              const nearest = domNode ? $getNearestNodeFromDOMNode(domNode) : null;

              if (nearest && $isTextNode(nearest)) {
                const tn = nearest as TextNode;
                return { textNode: tn, offset: preferEnd ? tn.getTextContentSize() : 0 };
              }

              return null;
            };

            const a = resolvePointToText(anchor, false);
            const b = resolvePointToText(focus, true);

            if (!a || !b) {
              onSelectionChange(null);
              return;
            }

            const aStart = nodeStartMap.get(a.textNode.getKey());
            const bStart = nodeStartMap.get(b.textNode.getKey());

            if (aStart == null || bStart == null) {
              onSelectionChange(null);
              return;
            }

            const aGlobal = aStart + a.offset;
            const bGlobal = bStart + b.offset;

            const approxStart = Math.min(aGlobal, bGlobal);

            // Snap approxStart to actual substring in a small window (prevents off-by-one)
            let start = approxStart;
            const windowRadius = 12;
            const winStart = Math.max(0, approxStart - windowRadius);
            const winEnd = Math.min(fullText.length, approxStart + windowRadius + selectedText.length);
            const windowText = fullText.slice(winStart, winEnd);
            const localIndex = windowText.indexOf(selectedText);

            if (localIndex !== -1) {
              start = winStart + localIndex;
            }

            const end = start + selectedText.length;

            onSelectionChange({ start, end, text: selectedText, anchorRect: getDomSelectionRect() });
          });
        }, 0);

        return false;
      },
      COMMAND_PRIORITY_LOW
    );
  }, [editor, onSelectionChange]);

  return null;
};

const CaretLinkListenerPlugin: React.FC<{
  entityLinks?: EntityLink[];
  onCaretLinkChange?: (payload: { linkId: Id | null; anchorRect: AnchorRect | null }) => void;
}> = ({ entityLinks, onCaretLinkChange }) => {
  const [editor] = useLexicalComposerContext();
  const lastLinkIdRef = React.useRef<Id | null>(null);
  const lastPosKeyRef = React.useRef<string>("");

  React.useEffect(() => {
    if (!onCaretLinkChange) return;

    return editor.registerCommand(
      SELECTION_CHANGE_COMMAND,
      () => {
        setTimeout(() => {
          editor.getEditorState().read(() => {
            const selection = $getSelection();

            // Only track when caret is collapsed (no selection).
            if (!$isRangeSelection(selection) || !selection.isCollapsed()) {
              if (lastLinkIdRef.current !== null) {
                lastLinkIdRef.current = null;
                lastPosKeyRef.current = "";
                onCaretLinkChange({ linkId: null, anchorRect: null });
              }
              return;
            }

            const idx = computeCollapsedCursorIndex(editor);
            const links = entityLinks ?? [];
            const hit = idx == null ? null : links.find((l) => idx >= l.start && idx < l.end) ?? null;
            const nextId = hit ? hit.id : null;

            const rect = nextId ? getDomSelectionRect() : null;
            const key = rect ? `${Math.round(rect.left)}:${Math.round(rect.top)}:${Math.round(rect.bottom)}` : "";

            if (nextId === lastLinkIdRef.current && key === lastPosKeyRef.current) {
              return;
            }

            lastLinkIdRef.current = nextId;
            lastPosKeyRef.current = key;

            onCaretLinkChange({ linkId: nextId, anchorRect: rect });
          });
        }, 0);

        return false;
      },
      COMMAND_PRIORITY_LOW
    );
  }, [editor, entityLinks, onCaretLinkChange]);

  return null;
};


// Shows a search result in the text. The marks are drawn in a layer over the editor (never
// in the document), follow its scrolling and fade out by themselves.
let shownFindNonce = 0;
const FindTargetPlugin: React.FC<{ target: EditorFindTarget | null }> = ({ target }) => {
  const [editor] = useLexicalComposerContext();
  React.useEffect(() => {
    if (!target || target.nonce === shownFindNonce) return;
    let raf = 0;
    let tries = 0;
    const attempt = () => {
      // The document may still be loading into the editor.
      if (show()) { shownFindNonce = target.nonce; return; }
      if (++tries < 90) raf = requestAnimationFrame(attempt);
    };
    const show = (): boolean => {
      const rootEl = editor.getRootElement();
      const host = rootEl?.parentElement;
      if (!rootEl || !host || rootEl.clientHeight === 0) return false;
      let range: Range | null = null;
      let caret: { key: NodeKey; offset: number } | null = null;
      editor.getEditorState().read(() => {
        const root = $getRoot();
        const at = nearestMatch(root.getTextContent(), target.text, target.at);
        if (at < 0) return;
        const { nodes, starts } = $buildTextIndex(root);
        const point = (pos: number, end: boolean) => {
          for (let i = nodes.length - 1; i >= 0; i--) {
            if (end ? starts[i] < pos : starts[i] <= pos) return { node: nodes[i], offset: Math.min(pos - starts[i], nodes[i].getTextContentSize()) };
          }
          return null;
        };
        const dom = (p: { node: TextNode; offset: number } | null) => {
          let el: Node | null = p ? editor.getElementByKey(p.node.getKey()) : null;
          while (el && el.nodeType !== Node.TEXT_NODE) el = el.firstChild;
          return el;
        };
        const a = point(at, false);
        const b = point(at + target.text.length, true);
        const da = dom(a);
        const db = dom(b);
        if (!a || !b || !da || !db) return;
        range = document.createRange();
        range.setStart(da, Math.min(a.offset, da.textContent?.length ?? 0));
        range.setEnd(db, Math.min(b.offset, db.textContent?.length ?? 0));
        if (!$isEntityLinkNode(b.node)) caret = { key: b.node.getKey(), offset: b.offset };
      });
      if (!range) return false;
      const r = range as Range;
      // Caret after the match, ready to edit (not on touch screens: it would open the keyboard).
      if (caret && !window.matchMedia("(pointer: coarse)").matches) {
        const c = caret as { key: NodeKey; offset: number };
        // Focus first: focusing puts the browser's own caret at the start, and the update moves it.
        rootEl.focus({ preventScroll: true });
        editor.update(() => {
          const sel = $createRangeSelection();
          sel.anchor.set(c.key, c.offset, "text");
          sel.focus.set(c.key, c.offset, "text");
          $setSelection(sel);
        }, { discrete: true });
      }
      const box = rootEl.getBoundingClientRect();
      const first = r.getBoundingClientRect();
      rootEl.scrollTop += first.top - box.top - rootEl.clientHeight / 3;

      host.querySelectorAll(".se-find-layer").forEach((el) => el.remove());
      const layer = document.createElement("div");
      layer.className = "se-find-layer";
      layer.setAttribute("aria-hidden", "true");
      layer.dataset.testid = "find-flash";
      layer.style.top = `${rootEl.offsetTop}px`;
      layer.style.height = `${rootEl.clientHeight}px`;
      const inner = layer.appendChild(document.createElement("div"));
      const startTop = rootEl.scrollTop;
      const base = rootEl.getBoundingClientRect();
      for (const q of Array.from(r.getClientRects())) {
        if (!q.width) continue;
        const m = inner.appendChild(document.createElement("i"));
        m.style.cssText = `left:${q.left - base.left - 2}px;top:${q.top - base.top - 1}px;width:${q.width + 4}px;height:${q.height + 2}px`;
      }
      const follow = () => { inner.style.transform = `translateY(${startTop - rootEl.scrollTop}px)`; };
      rootEl.addEventListener("scroll", follow);
      host.appendChild(layer);
      window.setTimeout(() => { layer.remove(); rootEl.removeEventListener("scroll", follow); }, 2600);
      return true;
    };
    raf = requestAnimationFrame(attempt);
    return () => cancelAnimationFrame(raf);
  }, [editor, target]);
  return null;
};

const LinkApiPlugin: React.FC<{
  linkApiRef?: React.MutableRefObject<LinkEditorApi | null>;
  onHighlightClick?: (linkId: Id, anchorRect: DOMRect, ev?: MouseEvent) => void;
}> = ({ linkApiRef, onHighlightClick }) => {
  const [editor] = useLexicalComposerContext();

  React.useEffect(() => {
    if (!linkApiRef) return;
    linkApiRef.current = {
      wrapRange: (start, end, chipText, data) => {
        editor.update(() => {
          wrapRangeAsChip(start, end, chipText, data);
        });
      },
      updateLink: (linkId, data) => {
        editor.update(() => {
          const stack: any[] = [...$getRoot().getChildren()];
          while (stack.length) {
            const n = stack.shift();
            if ($isEntityLinkNode(n)) {
              if (n.getLinkId() === linkId) {
                n.setEntityRef(data.collectionId, data.entityId);
                if (data.color) n.setColor(data.color);
                if (data.relabel) {
                  n.setLinkMode("label");
                  n.setTextContent(data.label);
                }
              }
            } else if ($isElementNode(n)) {
              stack.unshift(...n.getChildren());
            }
          }
        });
      },
      unlink: (linkId) => {
        editor.update(() => {
          const stack: any[] = [...$getRoot().getChildren()];
          while (stack.length) {
            const n = stack.shift();
            if ($isEntityLinkNode(n)) {
              if (n.getLinkId() === linkId) {
                const plain = $createTextNode(n.getTextContent());
                plain.setFormat(n.getFormat());
                n.replace(plain);
              }
            } else if ($isElementNode(n)) {
              stack.unshift(...n.getChildren());
            }
          }
        });
      },
    };
    return () => {
      if (linkApiRef) linkApiRef.current = null;
    };
  }, [editor, linkApiRef]);

  React.useEffect(() => {
    if (!onHighlightClick) return;
    const handler = (e: Event) => {
      const target = e.target as HTMLElement | null;
      const el = target?.closest("[data-entity-link]") as HTMLElement | null;
      if (!el) return;
      const linkId = el.getAttribute("data-entity-link");
      if (!linkId) return;
      recentLinkClickBaton.t = Date.now();
      onHighlightClick(linkId, el.getBoundingClientRect(), e as MouseEvent);
    };
    return editor.registerRootListener((rootEl, prevRootEl) => {
      if (prevRootEl) prevRootEl.removeEventListener("click", handler);
      if (rootEl) rootEl.addEventListener("click", handler);
    });
  }, [editor, onHighlightClick]);

  return null;
};

/**
 * Slash-link typeahead:
 * - typing "/" opens menu
 * - query filters across slashItems
 * - selecting inserts "/<entityId>" and calls onSlashLinkCreate with {newText,start,end,collectionId,entityId}
 */
const SlashLinkTypeaheadPlugin: React.FC<{
  enabled: boolean;
  items: SlashEntityItem[];
  existingLinks: EntityLink[];
  onCreate: (payload: SlashLinkCreatePayload) => void;
  onOpenRecord?: (collectionId: string, entityId: string) => void;
}> = ({ enabled, items, existingLinks, onCreate, onOpenRecord }) => {
  const [editor] = useLexicalComposerContext();

  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [anchorRect, setAnchorRect] = React.useState<PickerAnchor | null>(null);
  const pickerRef = React.useRef<PickerHandle | null>(null);
  const picker = React.useMemo(() => fromLinkItems(items), [items]);
  const context = React.useMemo(() => existingLinks.map((l) => recKey({ collectionId: l.collectionId, entityId: l.entityId })), [existingLinks]);
  const [recent, setRecent] = React.useState<string[]>(() => readRecentLinks());

  const triggerStartRef = React.useRef<number | null>(null); // global index of "/"
  // End of the text the chosen record replaces: the caret, extended over a word that
  // directly follows it (typing "/" before "Essence" searches for and replaces "Essence").
  const triggerEndRef = React.useRef<number | null>(null);
  const lastCursorRef = React.useRef<number | null>(null);
  const dismissedSlashPosRef = React.useRef<number | null>(null); // user-dismissed slash trigger position

  const closeMenu = React.useCallback(() => {
    setOpen(false);
    setQuery("");
    setAnchorRect(null);
    triggerStartRef.current = null;
    triggerEndRef.current = null;
  }, []);

  const isInsideExistingLink = React.useCallback(
    (idx: number) => existingLinks.some((l) => idx >= l.start && idx < l.end),
    [existingLinks]
  );

  const computeCursorIndex = React.useCallback((): number | null => {
    const selection = $getSelection();
    if (!$isRangeSelection(selection) || !selection.isCollapsed()) return null;

    const root = $getRoot();

    // Build a map of TextNode -> global start offset (must match root.getTextContent()).
    const nodeStartMap = new Map<NodeKey, number>();
    const { nodes, starts, totalLength } = buildTextNodeIndex(root);
    for (let i = 0; i < nodes.length; i++) {
      nodeStartMap.set(nodes[i].getKey(), starts[i]);
    }

    const anchor = selection.anchor;

    const getCollapsedEndpoint = (node: any, offsetInNode: number) => {
      // If it's already a TextNode, we can compute the global offset directly.
      if ($isTextNode(node)) {
        return { textNode: node as TextNode, offset: offsetInNode };
      }

      // Otherwise try the nearest text node Lexical can resolve from the DOM selection.
      const domSel = window.getSelection();
      const domNode = domSel?.anchorNode;
      const nearest = domNode ? $getNearestNodeFromDOMNode(domNode) : null;

      if (nearest && $isTextNode(nearest)) {
        const tn = nearest as TextNode;
        const clamped = Math.max(0, Math.min(offsetInNode, tn.getTextContentSize()));
        return { textNode: tn, offset: clamped };
      }

      return null;
    };

    const a = getCollapsedEndpoint(anchor.getNode(), anchor.offset);
    if (!a) {
      // Last-resort fallback to old DOM measurement.
      return computeCollapsedCursorIndexFromDOM(editor);
    }

    const start = nodeStartMap.get(a.textNode.getKey());
    if (start == null) {
      return computeCollapsedCursorIndexFromDOM(editor);
    }

    const global = start + a.offset;
    return Math.max(0, Math.min(global, totalLength));
  }, [editor]);

  const computeCaretRect = React.useCallback((): PickerAnchor | null => {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return null;
    const range = sel.getRangeAt(0);

    const rects = range.getClientRects();
    let r: DOMRect | null = rects.length > 0 ? rects[0] : range.getBoundingClientRect();
    // A caret on an empty line has no rect: use the line's element.
    if (!r || (r.width === 0 && r.height === 0 && r.left === 0 && r.top === 0)) {
      const el = (sel.anchorNode instanceof Element ? sel.anchorNode : sel.anchorNode?.parentElement) as Element | null;
      r = el?.getBoundingClientRect() ?? null;
    }
    if (!r) return null;
    // The picker opens under the caret, or above it when there's no room.
    return { left: r.left, top: r.top, bottom: r.bottom };
  }, []);

  const replaceGlobalRange = React.useCallback(
    (start: number, end: number, replacement: string): string | null => {
      const root = $getRoot();

      const topBlocks = root.getChildren?.() ?? [];
      if (!Array.isArray(topBlocks) || topBlocks.length === 0) return null;

      // Helper: ensure a block has a TextNode we can place a selection into.
      // If it's an empty paragraph (or any empty block), we create an empty TextNode.
      const ensureTextNodeInBlock = (block: any): TextNode | null => {
        const firstDesc = block?.getFirstDescendant?.();
        if (firstDesc && $isTextNode(firstDesc)) return firstDesc as TextNode;

        const lastDesc = block?.getLastDescendant?.();
        if (lastDesc && $isTextNode(lastDesc)) return lastDesc as TextNode;

        // No text descendants: create one.
        try {
          const tn = $createTextNode("");
          if (typeof block?.append === "function") {
            block.append(tn);
            return tn;
          }
        } catch {
          // ignore
        }
        return null;
      };

      // Map a "global" index (matching root.getTextContent()) to a {key, offset} in a TextNode.
      // IMPORTANT: if the index falls into a boundary where the NEXT top-level block is empty,
      // we bias the point into that empty block (so insertion happens on the blank line).
      const pointAtGlobal = (idxRaw: number) => {
        const full = root.getTextContent();
        const totalLen = full.length;

        const idx = Math.max(0, Math.min(Number(idxRaw) || 0, totalLen));

        let pos = 0;

        for (let bi = 0; bi < topBlocks.length; bi++) {
          const block = topBlocks[bi];
          const blockText = String(block?.getTextContent?.() ?? "");
          const blockLen = blockText.length;

          const blockEnd = pos + blockLen;

          // If idx is inside this block's text, map into the actual TextNode that contains it.
          // IMPORTANT: HighlightLinksPlugin splits TextNodes, so we must not assume one TextNode per block.
          if (idx <= blockEnd) {
            // Empty block: create/ensure a place to put the caret.
            if (blockLen === 0) {
              const tn = ensureTextNodeInBlock(block);
              return tn ? { key: tn.getKey(), offset: 0 } : { key: null as any, offset: 0 };
            }

            const { nodes, starts, totalLength } = buildTextNodeIndex(root);
            if (nodes.length === 0) {
              const tn = ensureTextNodeInBlock(block);
              return tn ? { key: tn.getKey(), offset: 0 } : { key: null as any, offset: 0 };
            }

            const clamped = Math.max(0, Math.min(idx, totalLength));
            for (let i = 0; i < nodes.length; i++) {
              const s = starts[i];
              const e = s + nodes[i].getTextContentSize();
              if (clamped <= e) {
                const local = Math.max(0, Math.min(clamped - s, nodes[i].getTextContentSize()));
                return { key: nodes[i].getKey(), offset: local };
              }
            }

            const last = nodes[nodes.length - 1];
            return { key: last.getKey(), offset: last.getTextContentSize() };
          }

          // Between top-level blocks Lexical uses "\n\n" (2 chars), except after the last.
          const hasNext = bi < topBlocks.length - 1;
          if (!hasNext) break;

          const sepStart = blockEnd;
          const sepEnd = blockEnd + 2;

          // If idx falls inside the separator region, decide whether it belongs to next block.
          if (idx > sepStart && idx <= sepEnd) {
            const nextBlock = topBlocks[bi + 1];
            const nextLen = String(nextBlock?.getTextContent?.() ?? "").length;

            // Key heuristic:
            // If next block is empty, place the point inside it (so edits on blank lines work).
            if (nextLen === 0) {
              const tn = ensureTextNodeInBlock(nextBlock);
              if (tn) return { key: tn.getKey(), offset: 0 };
            }

            // Otherwise map to the start of the next block.
            const tn = ensureTextNodeInBlock(nextBlock);
            if (tn) return { key: tn.getKey(), offset: 0 };
          }

          // Advance past this block and its separator
          pos = blockEnd + 2;
        }

        // Fallback: last block end
        const lastBlock = topBlocks[topBlocks.length - 1];
        const tn = ensureTextNodeInBlock(lastBlock);
        if (tn) return { key: tn.getKey(), offset: tn.getTextContentSize() };

        // Final fallback to text-node index
        const { nodes, starts, totalLength } = buildTextNodeIndex(root);
        if (nodes.length === 0) return { key: null as any, offset: 0 };
        const clamped = Math.max(0, Math.min(idx, totalLength));
        for (let i = 0; i < nodes.length; i++) {
          const s = starts[i];
          const e = s + nodes[i].getTextContentSize();
          if (clamped <= e) {
            const local = Math.max(0, Math.min(clamped - s, nodes[i].getTextContentSize()));
            return { key: nodes[i].getKey(), offset: local };
          }
        }
        const last = nodes[nodes.length - 1];
        return { key: last.getKey(), offset: last.getTextContentSize() };
      };

      const a = pointAtGlobal(start);
      const b = pointAtGlobal(end);

      if (!a.key || !b.key) return null;

      const sel = $createRangeSelection();
      sel.anchor.set(a.key, a.offset, "text");
      sel.focus.set(b.key, b.offset, "text");
      $setSelection(sel);
      sel.insertText(replacement);

      return root.getTextContent();
    },
    []
  );

  const choose = React.useCallback(
    (it: { collectionId: string; entityId: string; label: string }) => {
      const triggerStart = triggerStartRef.current;
      const cursor = lastCursorRef.current;

      if (triggerStart == null || cursor == null) return;
      const replaceEnd = Math.max(cursor, triggerEndRef.current ?? cursor);

      editor.update(() => {
        const replacement = `${it.label || it.entityId}`;
        // Swallow neighbouring words the name already contains ("the /Blade" ->
        // "The Severance Blade", not "the The Severance Blade"), never into a link.
        const grown = growOverLabelOverlap($getRoot().getTextContent(), triggerStart, replaceEnd, replacement);
        const overlapsLink = (a: number, b: number) => a < b && existingLinks.some((l) => a < l.end && b > l.start);
        const from = overlapsLink(grown.start, triggerStart) ? triggerStart : grown.start;
        const to = overlapsLink(replaceEnd, grown.end) ? replaceEnd : grown.end;
        const newText = replaceGlobalRange(from, to, replacement);
        if (newText == null) return;

        const start = from;
        const end = from + replacement.length;

        onCreate({
          newText,
          start,
          end,
          collectionId: it.collectionId,
          entityId: it.entityId,
        });
      });

      dismissedSlashPosRef.current = null;
      setRecent(pushRecentLink(recKey(it)));
      closeMenu();
    },
    [editor, closeMenu, onCreate, replaceGlobalRange, existingLinks]
  );

  // Key handling when menu is open
  React.useEffect(() => {
    if (!enabled) return;

    return editor.registerCommand(
      KEY_DOWN_COMMAND,
      (e: KeyboardEvent) => {
        if ((e as any).isComposing) return false;
        // Open immediately on "/" keypress
        if (!open && e.key === "/") {
          const cursor = computeCursorIndex();
          if (cursor != null && !isInsideExistingLink(cursor)) {
            dismissedSlashPosRef.current = null; // new trigger, allow menu again
            triggerStartRef.current = cursor;
            lastCursorRef.current = cursor;
            setOpen(true);
            setQuery("");
            setAnchorRect(computeCaretRect());
            return true;
          }
        }
        if (open && (e.key === "Backspace" || e.key === "Delete")) {
          // Dismiss the menu, but let the editor perform the deletion normally.
          dismissedSlashPosRef.current = triggerStartRef.current;
          closeMenu();
          return false;
        }

        if (open && e.key === "Escape") {
          e.preventDefault();
          // Keep the typed "/text" as plain text and don't reopen for this "/".
          dismissedSlashPosRef.current = triggerStartRef.current;
          closeMenu();
          return true;
        }

        if (open && ["ArrowDown", "ArrowUp", "Enter", "Tab"].includes(e.key)) {
          return pickerRef.current?.key(e) ?? false;
        }

        return false;
      },
      COMMAND_PRIORITY_HIGH
    );
  }, [editor, enabled, open, closeMenu, computeCursorIndex, computeCaretRect, isInsideExistingLink]);

  // Detect "/" trigger + keep query updated
  React.useEffect(() => {
    if (!enabled) return;

    return editor.registerUpdateListener(() => {
      // editor.read (not editorState.read): the DOM-mapping helpers used here
      // ($getNearestNodeFromDOMNode) need an active editor. Without one, a caret on an
      // empty line threw, aborting the remaining update listeners (stale text + blank app).
      editor.read(() => {
        const root = $getRoot();
        const fullText = root.getTextContent();
        const cursor = computeCursorIndex();
        if (cursor == null) {
          if (open) closeMenu();
          return;
        }

        lastCursorRef.current = cursor;

        // If user is inside an existing link, never open (prevents overlap creation)
        if (isInsideExistingLink(cursor)) {
          if (open) closeMenu();
          return;
        }

        // Only consider the current line (after the last newline)
        const lineStart = fullText.lastIndexOf("\n", cursor - 1) + 1;
        const before = fullText.slice(lineStart, cursor);
        const lastSlashLocal = before.lastIndexOf("/");

        if (lastSlashLocal === -1) {
          dismissedSlashPosRef.current = null;
          if (open) closeMenu();
          return;
        }

        const slashPos = lineStart + lastSlashLocal;

        // If the user dismissed this exact slash trigger, keep it closed until "/" is removed.
        if (dismissedSlashPosRef.current != null) {
          const dismissedPos = dismissedSlashPosRef.current;

          // If the dismissed "/" no longer exists, clear dismissal.
          if (dismissedPos < 0 || dismissedPos >= fullText.length || fullText[dismissedPos] !== "/") {
            dismissedSlashPosRef.current = null;
          } else if (dismissedPos === slashPos) {
            if (open) closeMenu();
            return;
          } else {
            // Different slash trigger -> allow menu again.
            dismissedSlashPosRef.current = null;
          }
        }

        // Require boundary before "/"
        const prevCh = slashPos > 0 ? fullText[slashPos - 1] : "";
        const boundaryOk = slashPos === 0 || /\s|[([{]/.test(prevCh);
        if (!boundaryOk) {
          if (open) closeMenu();
          return;
        }

        // Don’t allow slash inside a link span
        if (isInsideExistingLink(slashPos)) {
          if (open) closeMenu();
          return;
        }

        // Query is everything after "/" up to cursor, but must be "tokenish"
        const rawQuery = fullText.slice(slashPos + 1, cursor);

        // Close on whitespace/newline or obvious punctuation
        if (rawQuery.length > 0 && /[\s]/.test(rawQuery)) {
          if (open) closeMenu();
          return;
        }
        if (rawQuery.length > 0 && /[.,;:!?()[\]{}"'`]/.test(rawQuery)) {
          if (open) closeMenu();
          return;
        }

        // Must still be a slash at position
        if (fullText[slashPos] !== "/") {
          if (open) closeMenu();
          return;
        }

        // A word right after the caret (e.g. "/" typed before "Essence") joins the query
        // and is replaced along with it. Never reaches into an existing link.
        const tail = isInsideExistingLink(cursor)
          ? ""
          : (fullText.slice(cursor).match(/^[^\s.,;:!?()[\]{}"'`/]+/)?.[0] ?? "");
        const tailSafe = tail && !existingLinks.some((l) => l.start < cursor + tail.length && l.end > cursor) ? tail : "";

        triggerStartRef.current = slashPos;
        triggerEndRef.current = cursor + tailSafe.length;
        setQuery(rawQuery + tailSafe);

        const rect = computeCaretRect();
        if (rect) setAnchorRect(rect);

        if (!open) setOpen(true);
      });
    });
  }, [editor, enabled, open, closeMenu, computeCursorIndex, computeCaretRect, isInsideExistingLink, existingLinks]);

  // Close on outside click
  React.useEffect(() => {
    if (!open) return;

    const onDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;

      // If click is inside our menu, ignore (menu handles selection)
      if (target.closest?.("[data-slash-menu='1']")) return;

      closeMenu();
    };

    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open, closeMenu]);

  if (!enabled || !open || !anchorRect) return null;

  return (
    <RecordPicker
      anchor={anchorRect}
      records={picker.records}
      tables={picker.tables}
      query={query}
      slash
      recent={recent}
      context={context}
      handleRef={pickerRef}
      onPick={(rec, { open: openIt }) => {
        choose(rec);
        if (openIt) onOpenRecord?.(rec.collectionId, rec.entityId);
      }}
      onClose={() => {
        dismissedSlashPosRef.current = triggerStartRef.current;
        closeMenu();
      }}
    />
  );
};

const QuoteDialogueLinkTypeaheadPlugin: React.FC<{
  enabled: boolean;
  items: SlashEntityItem[];
  existingLinks: EntityLink[];
  onCreate: (payload: DialogueQuoteLinkCreatePayload) => void;
}> = ({ enabled, items, existingLinks, onCreate }) => {
  const { t } = useLang();
  const [editor] = useLexicalComposerContext();

  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [activeIndex, setActiveIndex] = React.useState(0);
  const [anchorRect, setAnchorRect] = React.useState<DOMRect | null>(null);

  const rangeRef = React.useRef<{ start: number; end: number } | null>(null);
  const lastCursorRef = React.useRef<number | null>(null);
  const lastHandledClosePosRef = React.useRef<number | null>(null);
  const prevTextRef = React.useRef<string | null>(null);

  const closeMenu = React.useCallback(() => {
    setOpen(false);
    setQuery("");
    setActiveIndex(0);
    setAnchorRect(null);
    rangeRef.current = null;
  }, []);

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items.slice(0, 12);
    return items
      .filter((it) => {
        const label = it.label.toLowerCase();
        const entityId = it.entityId.toLowerCase();
        const displayId = String(it.displayId ?? it.entityId).toLowerCase();
        const collectionName = it.collectionName.toLowerCase();

        return (
          label.includes(q) ||
          entityId.includes(q) ||
          displayId.includes(q) ||
          collectionName.includes(q)
        );
      })
      .slice(0, 12);
  }, [items, query]);

  const choose = React.useCallback(
    (it: SlashEntityItem) => {
      const r = rangeRef.current;
      if (!r) return;

      onCreate({
        start: r.start,
        end: r.end,
        collectionId: it.collectionId,
        entityId: it.entityId,
      });

      closeMenu();
    },
    [onCreate, closeMenu]
  );

  const computeCaretRectAtCursor = React.useCallback((): DOMRect | null => {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return null;

    const range = sel.getRangeAt(0).cloneRange();
    range.collapse(true);

    const rects = range.getClientRects();
    if (rects && rects.length > 0) return rects[0] as DOMRect;

    // Fallback: create a 1-char range if possible
    const node = range.startContainer;
    const off = range.startOffset;
    if (node && node.nodeType === Node.TEXT_NODE) {
      const textNode = node as Text;
      if (textNode.length > 0) {
        const start = Math.max(0, Math.min(off - 1, textNode.length - 1));
        const end = Math.max(start + 1, Math.min(start + 1, textNode.length));
        const r2 = document.createRange();
        r2.setStart(textNode, start);
        r2.setEnd(textNode, end);
        const rects2 = r2.getClientRects();
        if (rects2 && rects2.length > 0) return rects2[0] as DOMRect;
      }
    }
    return null;
  }, []);

  React.useEffect(() => {
    if (!enabled) {
      closeMenu();
      return;
    }

    return editor.registerUpdateListener(() => {
      // editor.read (not editorState.read): the DOM-mapping helpers used here
      // ($getNearestNodeFromDOMNode) need an active editor. Without one, a caret on an
      // empty line threw, aborting the remaining update listeners (stale text + blank app).
      editor.read(() => {
        const selection = $getSelection();
        if (!$isRangeSelection(selection) || !selection.isCollapsed()) {
          if (open) closeMenu();
          return;
        }

        const root = $getRoot();
        const fullText = root.getTextContent();

        // Compute collapsed cursor index into fullText.
        // Use the DOM selection so it stays correct on new/empty lines and includes "\n".
        const cursor = computeCollapsedCursorIndexFromDOM(editor) ?? fullText.length;

        // If menu is open and the caret moves, close it
        if (open && lastCursorRef.current != null && cursor !== lastCursorRef.current) {
          closeMenu();
        }

        // Track caret for "close-on-move" behavior
        const prevCursor = lastCursorRef.current;
        if (open && prevCursor != null && cursor !== prevCursor) {
          closeMenu();
        }
        lastCursorRef.current = cursor;

        // Detect: a single character was inserted, and that character was a closing quote.
        const prevText = prevTextRef.current;
        prevTextRef.current = fullText;

        if (prevText == null) return;

        // Only react to single-character insertions (typing), not pastes / programmatic changes
        if (fullText.length !== prevText.length + 1) return;

        // Find the inserted character index
        let ins = 0;
        while (ins < prevText.length && prevText[ins] === fullText[ins]) ins++;

        // Validate it is truly a single-char insertion
        if (prevText.slice(ins) !== fullText.slice(ins + 1)) return;

        const closePos = ins;
        const closeCh = fullText[closePos];
        const isCloseQuote = closeCh === `"` || closeCh === "”";
        if (!isCloseQuote) return;

        // Don’t re-open for the same closing quote if the user dismissed the menu
        if (lastHandledClosePosRef.current === closePos) return;

        // Find matching opening quote (nearest previous " or “)
        let openPos = -1;
        for (let i = closePos - 1; i >= 0; i--) {
          const ch = fullText[i];
          if (ch === `"` || ch === "“") {
            openPos = i;
            break;
          }
        }
        if (openPos < 0) return;

        // Must contain actual dialogue content; prevents opening on the *next* opening quote:
        // e.g. ... "Wow!" "   (the second quote would otherwise create an empty "quote span")
        const inner = fullText.slice(openPos + 1, closePos);
        if (inner.trim().length === 0) return;

        const start = openPos;
        const end = closePos + 1;

        // Avoid overlapping existing links
        const overlaps = existingLinks.some((l) => !(end <= l.start || start >= l.end));
        if (overlaps) return;

        rangeRef.current = { start, end };
        lastHandledClosePosRef.current = closePos;

        setQuery("");
        setActiveIndex(0);
        setOpen(true);
        setAnchorRect(computeCaretRectAtCursor());
      });
    });
  }, [editor, enabled, existingLinks, computeCaretRectAtCursor, open, closeMenu]);

  React.useEffect(() => {
    if (!open) return;

    const off = editor.registerCommand(
      KEY_DOWN_COMMAND,
      (e: KeyboardEvent) => {
        if (!open) return false;

        if (e.key === "Escape") {
          e.preventDefault();
          closeMenu();
          return true;
        }

        if (e.key === "ArrowDown") {
          e.preventDefault();
          setActiveIndex((i) => Math.min(filtered.length - 1, i + 1));
          return true;
        }
        if (e.key === "ArrowUp") {
          e.preventDefault();
          setActiveIndex((i) => Math.max(0, i - 1));
          return true;
        }
        if (e.key === "Enter") {
          e.preventDefault();
          const it = filtered[activeIndex];
          if (it) choose(it);
          return true;
        }

        // Backspace/Delete should dismiss the menu (and let the editor delete normally)
        if (e.key === "Backspace" || e.key === "Delete") {
          closeMenu();
          return false;
        }
        if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
          e.preventDefault();
          setQuery((q) => q + e.key);
          return true;
        }

        return false;
      },
      COMMAND_PRIORITY_HIGH
    );

    return () => off();
  }, [editor, open, filtered, activeIndex, choose, closeMenu]);

  React.useEffect(() => {
    if (!open) return;

    const onDocMouseDown = (e: MouseEvent) => {
      const t = e.target as HTMLElement | null;
      if (!t) return;

      const menu = document.getElementById("se-quote-dialogue-menu");
      if (menu && menu.contains(t)) return;

      closeMenu();
    };

    document.addEventListener("mousedown", onDocMouseDown);
    return () => document.removeEventListener("mousedown", onDocMouseDown);
  }, [open, closeMenu]);

  if (!open || !anchorRect) return null;

  return createPortal(
    <div
      id="se-quote-dialogue-menu"
      style={{
        position: "fixed",
        left: anchorRect.left,
        top: anchorRect.bottom + 6,
        width: 360,
        maxHeight: 320,
        overflow: "auto",
        background: "var(--bg-deep)",
        border: "1px solid var(--border-2)",
        borderRadius: 10,
        boxShadow: "0 12px 30px rgba(0,0,0,0.5)",
        zIndex: 9999,
        padding: 8,
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
        <div style={{ fontSize: 12, fontWeight: 700, opacity: 0.9 }}>{t("editor.linkDialogue")}</div>
        <div style={{ fontSize: 11, opacity: 0.65, fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace" }}>
          {query ? query : t("editor.typeToFilter")}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div style={{ padding: "10px 8px", fontSize: 12, opacity: 0.7 }}>{t("editor.noMatches")}</div>
      ) : (
        filtered.map((it, idx) => {
          const active = idx === activeIndex;
          return (
            <div
              key={`${it.collectionId}:${it.entityId}`}
              onMouseDown={(e) => {
                e.preventDefault();
                choose(it);
              }}
              style={{
                display: "flex",
                gap: 10,
                padding: "8px 10px",
                borderRadius: 8,
                cursor: "pointer",
                background: active ? "var(--accent-deep)" : "transparent",
                border: active ? "1px solid var(--accent-bg)" : "1px solid transparent",
                alignItems: "center",
              }}
            >
              <div
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: 999,
                  background: it.collectionColor ?? "var(--text-dim)",
                  flex: "0 0 auto",
                }}
              />
              <div style={{ minWidth: 0 }}>
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 700,
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {it.label}
                </div>
                <div style={{ fontSize: 11, opacity: 0.75, display: "flex", gap: 8 }}>
                  <span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {it.collectionName}
                  </span>
                  <span style={{ opacity: 0.9 }}>/</span>
                  <span style={{ fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace" }}>
                    {it.displayId ?? it.entityId}
                  </span>
                </div>
              </div>
            </div>
          );
        })
      )}
    </div>,
    document.body
  );
};

const StoryEditor: React.FC<StoryEditorProps> = ({
  docKey,
  value,
  onChange,
  richValue,
  onRichChange,
  onSelectionChange,
  onCaretLinkChange,
  entityLinks,
  onHighlightClick,
  onLinksChange,
  linkApiRef,
  slashItems,
  onSlashLinkCreate,
  enableSlashLinking = true,
  dialogueQuoteItems,
  onDialogueQuoteLinkCreate,
  enableDialogueQuoteLinking = true,
  showWikiMarks = false,
  onRequestLink,
  onOpenRecord,
  findTarget,
}) => {
  const { t } = useLang();
  const initialConfig = useMemo(
    () => ({
      namespace: "StoryEditor",
      theme,
      onError,
      nodes: [HeadingNode, EntityLinkNode, HorizontalRuleNode, ListNode, ListItemNode],
    }),
    []
  );

  const lastTextRef = React.useRef<string>(value);
  const lastRichRef = React.useRef<string>(richValue ?? "");
  const lastLinksRef = React.useRef<string>("");

  const handleChange = (editorState: EditorState) => {
    editorState.read(() => {
      // `text` must come from the same walk that produces link offsets so they align.
      const { text, links } = collectLinksAndText(docKey);

      if (text !== lastTextRef.current) {
        lastTextRef.current = text;
        onChange(text);
      }
      if (onLinksChange) {
        const sig = JSON.stringify(links);
        if (sig !== lastLinksRef.current) {
          lastLinksRef.current = sig;
          onLinksChange(links);
        }
      }
    });

    if (onRichChange) {
      try {
        const json = JSON.stringify(editorState.toJSON());
        if (json !== lastRichRef.current) {
          lastRichRef.current = json;
          onRichChange(json);
        }
      } catch {
        // ignore serialization errors
      }
    }
  };

  const effectiveLinks = entityLinks ?? [];

  const slashEnabled = !!enableSlashLinking && !!slashItems && !!onSlashLinkCreate;

  const dialogueQuoteEnabled =
    !!enableDialogueQuoteLinking &&
    !!dialogueQuoteItems &&
    dialogueQuoteItems.length > 0 &&
    !!onDialogueQuoteLinkCreate;

  return (
    <LexicalComposer initialConfig={initialConfig}>
      <div
        style={{
          width: "100%",
          boxSizing: "border-box",
          position: "relative",
          display: "flex",
          flexDirection: "column",
          height: "100%",
          minHeight: 120,
        }}
      >
        <ToolbarPlugin showWikiMarks={showWikiMarks} canLink={slashEnabled} onRequestLink={onRequestLink} />
        <RichTextPlugin
          contentEditable={
            <ContentEditable
              style={{
                outline: "none",
                width: "100%",
                flex: "1 1 auto",
                minHeight: 96,
                fontFamily: "inherit",
                fontSize: 16,
                lineHeight: 1.6,
                whiteSpace: "pre-wrap",
                padding: "10px 12px 64px",
                boxSizing: "border-box",
                overflowY: "auto",
                overflowX: "hidden",
              }}
            />
          }
          placeholder={
            <div
              style={{
                position: "absolute",
                top: 54,
                left: 12,
                right: 12,
                opacity: 0.4,
                fontSize: 16,
                pointerEvents: "none",
                lineHeight: 1.6,
              }}
            >
              {t("editor.placeholder")}
            </div>
          }
          ErrorBoundary={LexicalErrorBoundary}
        />
      </div>

      <HistoryPlugin />
      <HorizontalRulePlugin />
      <ListPlugin />
      <MarkdownShortcutPlugin transformers={[UNORDERED_LIST, ORDERED_LIST]} />
      <SyncExternalValuePlugin docKey={docKey} value={value} richValue={richValue} lastEmittedRichRef={lastRichRef} />
      <PreventConsecutiveEmptyParagraphsPlugin />
      <FindTargetPlugin target={findTarget?.docKey === docKey ? findTarget : null} />
      <OnChangePlugin onChange={handleChange} />
      <SelectionListenerPlugin onSelectionChange={onSelectionChange} />
      <CaretLinkListenerPlugin entityLinks={entityLinks} onCaretLinkChange={onCaretLinkChange} />

      {slashEnabled && (
        <SlashLinkTypeaheadPlugin
          enabled={slashEnabled}
          items={slashItems!}
          existingLinks={effectiveLinks}
          onCreate={onSlashLinkCreate!}
          onOpenRecord={onOpenRecord}
        />
      )}

      {dialogueQuoteEnabled && (
        <QuoteDialogueLinkTypeaheadPlugin
          enabled={dialogueQuoteEnabled}
          items={dialogueQuoteItems!}
          existingLinks={effectiveLinks}
          onCreate={onDialogueQuoteLinkCreate!}
        />
      )}

      {/* Links are chips (EntityLinkNode) that style themselves; this plugin wires
          click-to-open-popover and the host's create/unlink handle. */}
      <LinkApiPlugin linkApiRef={linkApiRef} onHighlightClick={onHighlightClick} />
    </LexicalComposer>
  );
};

export default StoryEditor;
