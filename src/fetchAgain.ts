// Some browsers (Chrome 153 for one) remember a failed import() and give
// the same error for that address until the page is reloaded, so simply calling it
// again never helps. After a failure this asks for the same file under a slightly
// different address (?again=1, ?again=2 …), which every browser fetches afresh.

/** The address inside `() => import("./Help-abc.js")`, as the browser will run it. */
export function importedPath(load: () => unknown): string | null {
  return String(load).match(/\bimport\(\s*["'`]([./][^"'`?]+)["'`]/)?.[1] ?? null;
}

export function fetchAgain<M extends object>(load: () => Promise<M>): () => Promise<M> {
  let failures = 0;
  return async () => {
    const path = failures > 0 ? importedPath(load) : null;
    try {
      // Every built file sits in one folder (assets/), so "./" means the same from here.
      return path ? await import(/* @vite-ignore */ `${new URL(path, import.meta.url).href}?again=${failures}`) as M : await load();
    } catch (e) {
      failures++;
      throw e;
    }
  };
}
