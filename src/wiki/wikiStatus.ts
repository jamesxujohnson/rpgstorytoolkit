// Is this project's wiki live? One answer for the top-bar pill, the File menu and the
// publish dialog (web and desktop). Pure, so Vitest can test it.
//  live       published, and the wiki has everything (web refreshes it on every save;
//             desktop after every sync)
//  pending    desktop only: published, but this computer has changes the web copy (and
//             so the wiki) doesn't have yet
//  unchecked  desktop only: the project says it's published, but we can't ask the
//             server (offline, signed out of the sync account)
//  off        not published (a wiki existed once, or the publish dialog was opened)
//  none       never published: the pill stays hidden, the File menu still says so
export type WikiStatus = "live" | "pending" | "unchecked" | "off" | "none";

export function wikiStatus(s: {
  desktop: boolean;
  published: boolean;
  /** A public_wikis row exists for this project (it was published at some point). */
  hasRow: boolean;
  /** Desktop: the vault is linked to a web copy. */
  linked?: boolean;
  /** Desktop: signed in to the linked account and online, so the row could be read. */
  canCheck?: boolean;
  /** Desktop: this computer has changes the web copy doesn't. */
  localUnpushed?: boolean;
}): WikiStatus {
  if (s.desktop && !s.linked) return "none";
  if (!s.published) return s.hasRow ? "off" : "none";
  if (!s.desktop) return "live";
  if (!s.canCheck) return "unchecked";
  if (s.localUnpushed) return "pending";
  return "live";
}

/** The public address of a wiki, without the protocol (for labels). */
export const wikiAddress = (slug: string) => `app.rpgstorytoolkit.com/${slug}`;
