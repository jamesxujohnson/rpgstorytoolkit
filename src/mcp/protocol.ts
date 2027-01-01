// Minimal MCP (Model Context Protocol) JSON-RPC handling shared by the desktop stdio
// server and the web HTTP endpoint: initialize, ping, tools/list, tools/call. Pure; the
// caller supplies a ProjectStore that loads and saves projects for its platform.
import type { Project } from "../types";
import { TOOLS, ToolError, findTool, type ToolPlatform } from "./tools";

export const SERVER_NAME = "rpg-story-toolkit";
export const SERVER_VERSION = "1.0.3";
const PROTOCOLS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];

export interface ProjectInfo {
  id: string;
  name: string;
  updatedAt?: string;
}

export interface LoadedProject {
  info: ProjectInfo;
  project: Project;
  version?: string; // optimistic-concurrency token (web: updated_at; desktop: file mtime)
}

export class ConflictError extends Error {}

export interface ProjectStore {
  platform: ToolPlatform;
  readOnly?: boolean; // only offer the tools that read
  listProjects(): Promise<ProjectInfo[]>;
  load(ref?: string): Promise<LoadedProject>;
  // Write the edited project. Throw ConflictError if it changed since `loaded` was read.
  save(loaded: LoadedProject, project: Project, summary: string): Promise<void>;
  // Optional gate run before every tool call (web: plan check). Throw ToolError to refuse.
  beforeCall?(toolName: string): Promise<void>;
  // Optional line added to a successful result (web: few free requests left).
  note?(): string | null;
  // Optional: told who connected (MCP initialize) and which tools were called, for the
  // app's "Your assistant is connected" status (see src/aiPresence.ts).
  onClient?(info: { name: string; version?: string }): void;
  onTool?(toolName: string): void;
}

export const INSTRUCTIONS =
  "RPG Story Toolkit holds a game's story and data: documents (story, lore, dialogue scripts), tables of records (characters, items, locations…, each with an UPPER_SNAKE ID), and conditions (Dialogue is one) that map field values to lines or values. " +
  "Call get_overview first. Edit through these tools rather than the vault files: the .md and table .json files in a desktop project are regenerated from the project on every save, so direct edits to them are lost. " +
  "Link text to records with [visible text](record:Table#RECORD_ID). Prefer small edits (update_document replacements/links, upsert_records) over rewriting whole documents. Never delete unless the user asked.";

type Rpc = { jsonrpc?: string; id?: string | number | null; method?: string; params?: any };

const ok = (id: Rpc["id"], result: unknown) => ({ jsonrpc: "2.0", id: id ?? null, result });
const fail = (id: Rpc["id"], code: number, message: string) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });
const textResult = (text: string, isError = false) => ({ content: [{ type: "text", text }], ...(isError ? { isError: true } : {}) });

const LIST_PROJECTS = {
  name: "list_projects",
  title: "List projects",
  description: "The projects you can work on. Every other tool takes an optional `project` (name or id); without it the most recently changed project is used.",
  inputSchema: { type: "object", properties: {}, additionalProperties: false },
  annotations: { title: "List projects", readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
};

export function toolList(readOnly = false) {
  return [
    LIST_PROJECTS,
    ...TOOLS.filter((t) => !readOnly || t.readOnly).map((t) => ({
      name: t.name,
      title: t.title,
      description: t.description,
      inputSchema: t.inputSchema,
      annotations: { title: t.title, readOnlyHint: t.readOnly, destructiveHint: !!t.destructive, idempotentHint: t.readOnly, openWorldHint: false },
    })),
  ];
}

async function callTool(store: ProjectStore, name: string, args: any) {
  if (name === "list_projects") {
    const list = await store.listProjects();
    if (!list.length) return textResult("No projects found.");
    return textResult(list.map((p) => `- ${p.name} (id ${p.id}${p.updatedAt ? `, changed ${p.updatedAt}` : ""})`).join("\n"));
  }
  const tool = findTool(name);
  if (!tool) return textResult(`Unknown tool "${name}".`, true);
  if (store.readOnly && !tool.readOnly) return textResult("This connection is read-only.", true);
  await store.beforeCall?.(name);
  const { project: projectRef, ...rest } = args ?? {};
  for (let attempt = 0; attempt < 3; attempt++) {
    const loaded = await store.load(projectRef);
    const res = tool.run(loaded.project, rest, { platform: store.platform });
    if (!res.project) return textResult(res.text);
    try {
      await store.save(loaded, res.project, res.summary ?? name);
      return textResult(`${res.text}\n(Saved to "${loaded.info.name}".)`);
    } catch (e) {
      if (e instanceof ConflictError && attempt < 2) continue; // changed underneath us: redo on the fresh copy
      throw e;
    }
  }
  return textResult("The project kept changing while saving; try again.", true);
}

// Handle one JSON-RPC message. Returns the response, or null for notifications.
export async function handleRpc(msg: Rpc, store: ProjectStore): Promise<object | null> {
  if (!msg || typeof msg !== "object" || !msg.method) return msg?.id != null ? fail(msg.id, -32600, "Invalid request") : null;
  const isNotification = msg.id === undefined || msg.id === null;
  try {
    switch (msg.method) {
      case "initialize": {
        const asked = String(msg.params?.protocolVersion ?? "");
        const ci = msg.params?.clientInfo;
        if (ci && typeof ci.name === "string") store.onClient?.({ name: ci.name.slice(0, 80), version: typeof ci.version === "string" ? ci.version.slice(0, 40) : undefined });
        return ok(msg.id, {
          protocolVersion: PROTOCOLS.includes(asked) ? asked : PROTOCOLS[0],
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: SERVER_NAME, title: "RPG Story Toolkit", version: SERVER_VERSION },
          instructions: INSTRUCTIONS,
        });
      }
      case "ping":
        return ok(msg.id, {});
      case "tools/list":
        return ok(msg.id, { tools: toolList(store.readOnly) });
      case "tools/call": {
        const name = String(msg.params?.name ?? "");
        store.onTool?.(name.slice(0, 60));
        try {
          const res = await callTool(store, name, msg.params?.arguments ?? {});
          const note = store.note?.();
          if (note) res.content.push({ type: "text", text: note });
          return ok(msg.id, res);
        } catch (e) {
          const message = e instanceof Error ? e.message : String(e);
          return ok(msg.id, textResult(e instanceof ToolError ? message : `Error: ${message}`, true));
        }
      }
      case "resources/list":
        return ok(msg.id, { resources: [] });
      case "prompts/list":
        return ok(msg.id, { prompts: [] });
      default:
        if (isNotification) return null;
        return fail(msg.id, -32601, `Method not found: ${msg.method}`);
    }
  } catch (e) {
    if (isNotification) return null;
    return fail(msg.id, -32603, e instanceof Error ? e.message : String(e));
  }
}
