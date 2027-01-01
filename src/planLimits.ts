// Free plan limits shared by the app and the web MCP endpoint (api/mcp.ts). Pure.
import type { Project } from "./types";
import { isSeedDocTitle } from "./platform/seedText";

// Documents a free (non-Pro) web account can have before Pro is required.
export const FREE_DOC_LIMIT = 3;
// AI requests (MCP tool calls) a free web account gets each month. The cap itself is
// enforced in the database (supabase/sql/ai_usage.sql): change both.
export const FREE_AI_REQUESTS = 50;

// Documents the user wrote themselves. The welcome flow's and the example's own
// documents don't count toward the free limit (they used to fill 2 of the 3 slots).
// At most the example's two documents are let off (one per title), so renaming
// new documents to "Getting started" can't get round the limit.
export const ownDocCount = (p: Project | null | undefined) => {
  const docs = p?.documents ?? [];
  // Older projects' example docs have no `starter` flag, so they're known by title.
  const seenSeed = new Set<string>(docs.filter((d) => d.starter && isSeedDocTitle(d.title)).map((d) => d.title));
  return docs.filter((d) => {
    if (d.starter) return false;
    if (seenSeed.size < 2 && isSeedDocTitle(d.title) && !seenSeed.has(d.title)) { seenSeed.add(d.title); return false; }
    return true;
  }).length;
};
