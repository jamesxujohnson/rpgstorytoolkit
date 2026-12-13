// Renders a published document body (Lexical JSON + offset-based record links) as
// React for the public wiki. Offsets follow Lexical's getTextContent() exactly (the
// same rule as lexicalPlainText in redact.ts), so links land on the right words
// after horizontal rules, lists and line breaks too.
import React from "react";
import type { EntityLink } from "../types";
import { REDACT_FORMAT, SPOILER_FORMAT, type LexNode } from "./redact";
import { Spoiler } from "./Spoiler";

export interface WikiBody {
  richContent?: string;
  content?: string;
  entityLinks?: EntityLink[];
}

export interface Heading {
  id: string;
  text: string;
  level: 2 | 3 | 4;
}

export interface RenderOpts {
  renderLink: (link: EntityLink, text: string, key: string) => React.ReactNode;
  redactedLabel: string;
  // Spoiler text is blurred until clicked; this labels it ("Spoiler, click to reveal").
  spoilerLabel?: string;
  // Prefix for heading anchors (unique per page).
  idPrefix?: string;
  // Drop a leading H1 (the page shows its own title).
  dropLeadingH1?: boolean;
}

export interface Rendered {
  nodes: React.ReactNode;
  headings: Heading[];
  leadingH1: string;
}

const BOLD = 1, ITALIC = 2, STRIKE = 4, UNDERLINE = 8, CODE = 16;

const ZW = /[\u200B\uFEFF]/g;

export const slugifyHeading = (s: string) =>
  s.toLowerCase().replace(ZW, "").trim().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "section";

// Visible text of a node (spoiler text left out, e.g. for heading labels and anchors).
let spoilerSeq = 0;

const textOf = (n: LexNode): string =>
  typeof n?.text === "string"
    ? (typeof n.format === "number" && n.format & SPOILER_FORMAT ? "\u2026" : n.text)
    : Array.isArray(n?.children) ? n.children.map(textOf).join("") : "";


const alignStyle = (n: LexNode): React.CSSProperties | undefined => {
  const f = n?.format;
  const indent = Number(n?.indent ?? 0);
  const st: React.CSSProperties = {};
  if (f === "center" || f === "right" || f === "justify") st.textAlign = f;
  if (f === "start" || f === "end") st.textAlign = f;
  if (indent > 0) st.paddingInlineStart = indent * 28;
  return Object.keys(st).length ? st : undefined;
};

export function renderRich(body: WikiBody | null | undefined, opts: RenderOpts): Rendered {
  const headings: Heading[] = [];
  const usedIds = new Set<string>();
  let leadingH1 = "";
  const links = [...(body?.entityLinks ?? [])]
    .filter((l) => Number.isFinite(l?.start) && Number.isFinite(l?.end) && l.end > l.start)
    .sort((a, b) => a.start - b.start);

  let state: { root: LexNode } | null = null;
  const raw = String(body?.richContent ?? "").trim();
  if (raw) {
    try {
      state = JSON.parse(raw);
    } catch {
      state = null;
    }
  }
  if (!state?.root) {
    // Plain text only: paragraphs split on blank lines.
    const plain = String(body?.content ?? "");
    const para: LexNode[] = plain.split("\n\n").map((t) => ({
      type: "paragraph",
      children: t ? [{ type: "text", text: t, format: 0 }] : [],
    }));
    state = { root: { type: "root", children: para } };
  }

  let pos = 0;
  // Spoiler grouping: consecutive spoiler text nodes in one block share a group.
  const renderId = ++spoilerSeq;
  let spoilerGroup = 0;
  let inSpoiler = false;

  const renderText = (n: LexNode, key: string): React.ReactNode => {
    const text = String(n.text ?? "");
    const start = pos;
    pos += text.length;
    const f = typeof n.format === "number" ? n.format : 0;
    if (f & REDACT_FORMAT) {
      return (
        <span key={key} className="pw-redacted" role="img" aria-label={opts.redactedLabel} title={opts.redactedLabel}>
          {text}
        </span>
      );
    }
    const end = start + text.length;
    const parts: React.ReactNode[] = [];
    let cursor = start;
    for (const l of links) {
      if (l.end <= cursor || l.start >= end) continue;
      if (l.start < cursor) continue; // overlapping links: first one wins
      if (l.end > end) continue; // a link must sit inside one text node
      if (l.start > cursor) parts.push(text.slice(cursor - start, l.start - start));
      parts.push(opts.renderLink(l, text.slice(l.start - start, l.end - start), `${key}-l${l.start}`));
      cursor = l.end;
    }
    if (cursor < end) parts.push(text.slice(cursor - start));
    let out: React.ReactNode = <>{parts}</>;
    if (f & CODE) out = <code>{out}</code>;
    if (f & UNDERLINE) out = <u>{out}</u>;
    if (f & STRIKE) out = <s>{out}</s>;
    if (f & ITALIC) out = <em>{out}</em>;
    if (f & BOLD) out = <strong>{out}</strong>;
    if (f & SPOILER_FORMAT && text.length) {
      if (!inSpoiler) spoilerGroup++;
      inSpoiler = true;
      return <Spoiler key={key} label={opts.spoilerLabel ?? "Spoiler"} group={`r${renderId}-${spoilerGroup}`}>{out}</Spoiler>;
    }
    inSpoiler = false;
    return <React.Fragment key={key}>{out}</React.Fragment>;
  };

  // Walk children, advancing `pos` the way Lexical's ElementNode.getTextContent does.
  const renderChildren = (el: LexNode, key: string, inline: boolean): React.ReactNode[] => {
    const kids: LexNode[] = Array.isArray(el?.children) ? el.children : [];
    inSpoiler = false;
    return kids.map((c, i) => {
      const node = inline ? renderInline(c, `${key}-${i}`) : renderBlock(c, `${key}-${i}`, i);
      if (Array.isArray(c?.children) && i !== kids.length - 1) pos += 2;
      return node;
    });
  };

  const renderInline = (n: LexNode, key: string): React.ReactNode => {
    const t = String(n?.type ?? "");
    if (t === "text" || t === "entity-link") return renderText(n, key);
    if (t === "linebreak") {
      pos += 1;
      return <br key={key} />;
    }
    if (t === "horizontalrule") {
      pos += 1;
      return null;
    }
    if (Array.isArray(n?.children)) {
      // Nested blocks inside a list item (e.g. a sub-list).
      if (t === "list") return renderBlock(n, key, 1);
      return <React.Fragment key={key}>{renderChildren(n, key, true)}</React.Fragment>;
    }
    return null;
  };

  const renderBlock = (n: LexNode, key: string, index: number): React.ReactNode => {
    const t = String(n?.type ?? "");
    if (t === "horizontalrule") {
      pos += 1;
      return <hr key={key} />;
    }
    if (t === "heading") {
      const tag = String(n.tag ?? "h1").toLowerCase();
      const label = textOf(n).replace(ZW, "").trim();
      if (index === 0 && tag === "h1" && opts.dropLeadingH1 && !leadingH1) {
        leadingH1 = label;
        renderChildren(n, key, true); // advance offsets
        return null;
      }
      // Page title is the only h1; body headings step down one level.
      const level = (tag === "h1" ? 2 : tag === "h2" ? 3 : 4) as 2 | 3 | 4;
      let id = `${opts.idPrefix ?? ""}${slugifyHeading(label)}`;
      for (let k = 2; usedIds.has(id); k++) id = `${opts.idPrefix ?? ""}${slugifyHeading(label)}-${k}`;
      usedIds.add(id);
      if (label) headings.push({ id, text: label, level });
      const Tag = `h${level}` as "h2" | "h3" | "h4";
      return (
        <Tag key={key} id={id} dir="auto" style={alignStyle(n)}>
          {renderChildren(n, key, true)}
        </Tag>
      );
    }
    if (t === "list") {
      const Tag = n.listType === "number" ? "ol" : "ul";
      return (
        <Tag key={key} dir="auto">
          {(n.children ?? []).map((li: LexNode, i: number, arr: LexNode[]) => {
            const el = <li key={`${key}-${i}`}>{renderChildren(li, `${key}-${i}`, true)}</li>;
            if (i !== arr.length - 1) pos += 2;
            return el;
          })}
        </Tag>
      );
    }
    if (t === "quote") {
      return (
        <blockquote key={key} dir="auto">
          {renderChildren(n, key, true)}
        </blockquote>
      );
    }
    if (t === "text" || t === "entity-link" || t === "linebreak") return renderInline(n, key);
    const kids = renderChildren(n, key, true);
    const empty = !textOf(n).replace(ZW, "").trim();
    return (
      <p key={key} dir="auto" style={alignStyle(n)} className={empty ? "pw-empty" : undefined}>
        {kids}
      </p>
    );
  };

  const nodes = renderChildren(state.root, "b", false);
  return { nodes, headings, leadingH1 };
}

// Plain text of a body, for snippets and search (redaction bars dropped).
export function bodyText(body: WikiBody | null | undefined): string {
  return String(body?.content ?? "").replace(ZW, "").replace(/█+/g, "").replace(/\u2591+/g, "\u2026").replace(/[ \t]+/g, " ");
}
