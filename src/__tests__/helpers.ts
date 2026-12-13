import type { Project } from "../types";
import { createSeedProject } from "../platform/seedProject";
import { findTool } from "../mcp/tools";

// The same starter project new users get, in English.
export const seed = (): Project => createSeedProject(undefined, "developer", "en");

// Run one MCP tool on a project and return the edited copy (or the read text).
export function tool(p: Project, name: string, args: Record<string, unknown>, platform: "desktop" | "web" = "desktop") {
  const t = findTool(name);
  if (!t) throw new Error(`no tool ${name}`);
  return t.run(p, args, { platform });
}
