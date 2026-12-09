// Bundles the local MCP server into one dependency-free file, then packs it as a Claude
// Desktop extension (.mcpb = zip of manifest.json + server). Run: npm run mcp:build
// --public also copies both into the web build (dist/), so the app serves them at
// https://app.rpgstorytoolkit.com/rpg-story-toolkit.mcpb and /rpgst-mcp.mjs (npm run build does).
import { build } from "esbuild";
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import JSZip from "jszip";

const here = dirname(fileURLToPath(import.meta.url));
const dist = join(here, "dist");
mkdirSync(dist, { recursive: true });
const manifest = JSON.parse(readFileSync(join(here, "manifest.json"), "utf8"));

await build({
  entryPoints: [join(here, "src/main.ts")],
  outfile: join(dist, "rpgst-mcp.mjs"),
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node18",
  legalComments: "none",
  banner: {
    js: `#!/usr/bin/env node\n// RPG Story Toolkit MCP server ${manifest.version}. https://rpgstorytoolkit.com\nimport { webcrypto as __wc } from "node:crypto"; if (!globalThis.crypto) globalThis.crypto = __wc;`,
  },
});

// .mcpb for Claude Desktop: manifest + server/ entry point.
const zip = new JSZip();
zip.file("manifest.json", readFileSync(join(here, "manifest.json")));
zip.file("server/rpgst-mcp.mjs", readFileSync(join(dist, "rpgst-mcp.mjs")));
zip.file("icon.png", readFileSync(join(here, "icon.png")));
writeFileSync(join(dist, "rpg-story-toolkit.mcpb"), await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" }));
console.log(`built mcp-server/dist/rpgst-mcp.mjs + rpg-story-toolkit.mcpb (v${manifest.version})`);

if (process.argv.includes("--public")) {
  const web = join(here, "..", "dist");
  mkdirSync(web, { recursive: true });
  copyFileSync(join(dist, "rpg-story-toolkit.mcpb"), join(web, "rpg-story-toolkit.mcpb"));
  copyFileSync(join(dist, "rpgst-mcp.mjs"), join(web, "rpgst-mcp.mjs"));
  console.log("copied into dist/ for the web app");
}
