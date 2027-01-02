// Getting files out of a file picker or a drop, folders included (File → Import files…).
// Kept here, not in importFiles.ts: this file is in the first download, that one isn't.
import type { RawFile } from "./importFiles";

export const MAX_IMPORT_FILES = 300;

/** Hidden files and tool folders inside a dropped folder (.obsidian, .git…). */
export const isIgnoredPath = (path: string) =>
  path.split("/").some((p) => p.startsWith(".") || p === "node_modules" || p === "__MACOSX" || p === "Thumbs.db" || p.startsWith("~$"));

const toRaw = (file: File, path: string): RawFile => ({ path, size: file.size, bytes: async () => new Uint8Array(await file.arrayBuffer()) });

export function pickedFiles(list: FileList | File[]): RawFile[] {
  return Array.from(list)
    .map((f) => toRaw(f, (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name))
    .filter((f) => !isIgnoredPath(f.path));
}

/** Files of a drop. Call it inside the drop event: the browser empties `data` right after. */
export async function droppedFiles(data: DataTransfer): Promise<RawFile[]> {
  const entries = Array.from(data.items ?? []).filter((i) => i.kind === "file").map((i) => i.webkitGetAsEntry?.() ?? null);
  const plain = pickedFiles(data.files);
  if (!entries.some((e) => e?.isDirectory)) return plain;
  const out: RawFile[] = [];
  const walk = async (entry: FileSystemEntry, folder: string): Promise<void> => {
    const path = folder ? `${folder}/${entry.name}` : entry.name;
    if (out.length > MAX_IMPORT_FILES || isIgnoredPath(path)) return;
    if (entry.isFile) {
      const file = await new Promise<File>((ok, no) => (entry as FileSystemFileEntry).file(ok, no));
      out.push(toRaw(file, path));
      return;
    }
    const reader = (entry as FileSystemDirectoryEntry).createReader();
    for (;;) { // it hands out at most 100 at a time
      const batch = await new Promise<FileSystemEntry[]>((ok, no) => reader.readEntries(ok, no));
      if (!batch.length) break;
      for (const e of batch.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))) await walk(e, path);
    }
  };
  for (const e of entries) if (e) await walk(e, "");
  return out;
}
