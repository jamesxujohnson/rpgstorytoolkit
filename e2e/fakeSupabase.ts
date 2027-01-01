// A tiny in-memory stand-in for Supabase (auth + database + storage), so the
// click-through tests run the real web app without a real backend or account.
// Each test gets its own fresh "server" (one per Playwright page/context).
import type { BrowserContext, Route } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Playwright can't always read an uploaded file's body (multipart blobs come
// through empty), so a stored file with no bytes is served as this image.
const PLACEHOLDER_IMAGE = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public", "og-image.png"));

export const FAKE_SB = "http://fake-sb.test";

type Row = Record<string, any>;

// Uploads from the browser arrive as multipart form data: keep just the file's bytes.
function fileBytes(body: Buffer, contentType: string): Buffer {
  const b = contentType.match(/boundary=(?:"([^"]+)"|([^;]+))/);
  if (!b) return body;
  const boundary = Buffer.from("--" + (b[1] ?? b[2]));
  let at = body.indexOf(boundary);
  while (at !== -1) {
    const next = body.indexOf(boundary, at + boundary.length);
    if (next === -1) break;
    const part = body.subarray(at + boundary.length, next);
    const headEnd = part.indexOf("\r\n\r\n");
    const head = part.subarray(0, headEnd).toString();
    if (/filename=/i.test(head) || /content-type:\s*(image|application\/octet)/i.test(head)) {
      return part.subarray(headEnd + 4, part.length - 2); // drop the trailing CRLF
    }
    at = next;
  }
  return body;
}

export class FakeSupabase {
  tables: Record<string, Row[]> = { projects: [], profiles: [], public_wikis: [] };
  storage = new Map<string, Buffer>();
  user = {
    id: "00000000-0000-4000-8000-000000000001",
    aud: "authenticated",
    role: "authenticated",
    email: "",
    is_anonymous: true,
    app_metadata: { provider: "anonymous", providers: ["anonymous"] },
    user_metadata: {},
    identities: [],
    created_at: "2026-12-01T00:00:00Z",
  };
  // AI apps the user has connected (Supabase OAuth grants).
  oauthGrants: Array<{ client: { id: string; name: string }; scopes: string[]; granted_at: string }> = [];
  private seq = 0;
  // The `referrals` edge function ("Invite a game dev").
  referral = { code: "ABCD2345", invited: 0, waiting: 0, earned: 0, max: 10, freeUntil: null as string | null, creditCents: 0, invitedBy: false };
  referralClaims: string[] = [];
  // The `affiliates` edge function (creator affiliate programme).
  affiliate: any = null;
  affiliateIsAdmin = false;
  affiliateClaims: string[] = [];
  affiliateClicks: string[] = [];
  affiliateCalls: Array<{ action: string; [k: string]: unknown }> = [];

  // A signed-in Pro account instead of a fresh guest (guests can't upload,
  // make maps or publish a wiki).
  signInAsPro() {
    Object.assign(this.user, { email: "tester@example.com", is_anonymous: false, app_metadata: { provider: "email", providers: ["email"] } });
    this.tables.profiles.push({ id: this.user.id, username: "tester", avatar_path: null, is_pro: true });
  }
  // A signed-in free (non-Pro) account.
  signInAsFree() {
    Object.assign(this.user, { email: "free@example.com", is_anonymous: false, app_metadata: { provider: "email", providers: ["email"] } });
    this.tables.profiles.push({ id: this.user.id, username: "free", avatar_path: null, is_pro: false });
  }
  private clock = Date.parse("2026-12-13T00:00:00Z");

  // Strictly increasing timestamps so conditional saves (eq updated_at) behave.
  now() {
    this.clock += 1000;
    return new Date(this.clock).toISOString();
  }

  session() {
    return {
      access_token: "fake-access-token",
      token_type: "bearer",
      expires_in: 3600,
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      refresh_token: "fake-refresh-token",
      user: this.user,
    };
  }

  async install(context: BrowserContext) {
    await context.route(`${FAKE_SB}/**`, (route) => this.handle(route));
  }

  private json(route: Route, status: number, body: unknown, headers: Record<string, string> = {}) {
    return route.fulfill({
      status,
      contentType: "application/json",
      headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*", "access-control-expose-headers": "*", ...headers },
      body: body === undefined ? "" : JSON.stringify(body),
    });
  }

  private async handle(route: Route) {
    const req = route.request();
    const url = new URL(req.url());
    const method = req.method();
    if (method === "OPTIONS") return this.json(route, 200, {});
    const path = url.pathname;

    // ── Auth ──
    if (path.startsWith("/auth/v1/")) {
      if (path.endsWith("/user/oauth/grants")) return this.json(route, 200, this.oauthGrants);
      if (path.endsWith("/user")) return this.json(route, 200, this.user);
      if (path.endsWith("/logout")) return this.json(route, 204, undefined);
      return this.json(route, 200, this.session()); // signup (anonymous), token refresh, …
    }

    // ── Storage ──
    if (path.startsWith("/storage/v1/")) {
      const m = path.match(/^\/storage\/v1\/object\/(sign\/|public\/)?([^/]+)\/(.+)$/);
      if (m && method === "POST" && m[1] === "sign/") {
        return this.json(route, 200, { signedURL: `/object/sign/${m[2]}/${m[3]}?token=x` });
      }
      if (m && (method === "POST" || method === "PUT")) {
        this.storage.set(`${m[2]}/${m[3]}`, fileBytes(req.postDataBuffer() ?? Buffer.alloc(0), req.headers()["content-type"] ?? ""));
        return this.json(route, 200, { Key: `${m[2]}/${m[3]}` });
      }
      if (m && method === "GET") {
        const b = this.storage.get(`${m[2]}/${m[3]}`);
        if (!b) return this.json(route, 404, { error: "not found" });
        return route.fulfill({ status: 200, body: b.length ? b : PLACEHOLDER_IMAGE, headers: { "access-control-allow-origin": "*" } });
      }
      return this.json(route, 200, []);
    }

    if (path === "/functions/v1/referrals" && method === "POST") {
      if (this.user.is_anonymous) return this.json(route, 403, { error: "account_required" });
      const body = req.postDataJSON?.() ?? {};
      if (body.action === "claim") {
        this.referralClaims.push(String(body.code));
        this.referral.invitedBy = true;
        return this.json(route, 200, { ok: true });
      }
      const r = this.referral;
      return this.json(route, 200, { ...r, link: `https://rpgstorytoolkit.com/?ref=${r.code}` });
    }

    if (path === "/functions/v1/affiliates" && method === "POST") {
      const body = req.postDataJSON?.() ?? {};
      this.affiliateCalls.push(body);
      if (body.action === "click") { this.affiliateClicks.push(String(body.code)); return this.json(route, 200, { ok: true }); }
      if (this.user.is_anonymous) return this.json(route, 403, { error: "account_required" });
      const rules = { rateBps: 3000, months: 12, holdDays: 30, cookieDays: 60, minPayout: 2000, currency: "gbp" };
      switch (body.action) {
        case "status":
          return this.json(route, 200, { isAdmin: this.affiliateIsAdmin, email: this.user.email, rules, affiliate: this.affiliate });
        case "check_code":
          return this.json(route, 200, body.code === "taken-code" ? { ok: false, reason: "taken" } : { ok: true });
        case "apply":
          this.affiliate = {
            status: "pending", code: body.code, name: body.name, channelUrl: body.channelUrl, otherLinks: body.otherLinks || null,
            platforms: body.platforms ?? [], audience: body.audience || null, country: body.country, pitch: body.pitch || null,
            payoutMethod: ["US", "GB", "DE", "FR", "CA"].includes(body.country) ? "stripe" : "manual", payoutEmail: null,
            createdAt: "2026-12-16T10:00:00Z", decidedAt: null, link: `https://rpgstorytoolkit.com/?via=${body.code}`,
          };
          return this.json(route, 200, { ok: true });
        case "claim":
          this.affiliateClaims.push(String(body.code));
          this.referral.invitedBy = true; // the real `referrals` function counts creator links too
          return this.json(route, 200, { ok: true });
        case "admin_list":
          return this.json(route, 200, { affiliates: [] });
        default:
          return this.json(route, 200, { ok: true });
      }
    }

    // ── Edge functions (checkout, newsletter, …): not exercised here ──
    if (path.startsWith("/functions/v1/")) return this.json(route, 200, { ok: true });

    // ── Database (PostgREST) ──
    const t = path.match(/^\/rest\/v1\/([a-z_]+)$/);
    if (!t) return this.json(route, 404, { message: "unknown path " + path });
    const table = (this.tables[t[1]] ??= []);
    const wantsObject = (req.headers()["accept"] ?? "").includes("vnd.pgrst.object");
    const filters = [...url.searchParams.entries()].filter(([k]) => !["select", "order", "limit", "offset", "on_conflict", "columns"].includes(k));
    const match = (r: Row) =>
      filters.every(([k, v]) => {
        const [op, ...rest] = v.split(".");
        const val = rest.join(".");
        if (op === "eq") return String(r[k]) === val;
        if (op === "neq") return String(r[k]) !== val;
        if (op === "is") return val === "null" ? r[k] == null : String(r[k]) === val;
        if (op === "in") return val.replace(/^\(|\)$/g, "").split(",").includes(String(r[k]));
        return true;
      });
    const pick = (r: Row) => {
      const sel = url.searchParams.get("select");
      if (!sel || sel === "*") return r;
      const out: Row = {};
      for (const c of sel.split(",").map((s) => s.trim())) out[c] = r[c] ?? null;
      return out;
    };
    const reply = (rows: Row[], status = 200) => {
      const out = rows.map(pick);
      if (wantsObject) {
        if (out.length !== 1) return this.json(route, 406, { code: "PGRST116", details: `The result contains ${out.length} rows`, message: "JSON object requested, multiple (or no) rows returned" });
        return this.json(route, status, out[0]);
      }
      return this.json(route, status, out);
    };

    if (method === "GET" || method === "HEAD") {
      let rows = table.filter(match);
      const order = url.searchParams.get("order");
      if (order) {
        const [col, dir] = order.split(".");
        rows = [...rows].sort((a, b) => String(a[col]).localeCompare(String(b[col])) * (dir === "desc" ? -1 : 1));
      }
      const limit = url.searchParams.get("limit");
      if (limit) rows = rows.slice(0, Number(limit));
      return reply(rows);
    }
    const body = req.postDataJSON();
    if (method === "POST") {
      const items: Row[] = Array.isArray(body) ? body : [body];
      const conflict = url.searchParams.get("on_conflict");
      const added = items.map((it) => {
        const existing = conflict ? table.find((r) => r[conflict] === it[conflict]) : undefined;
        const ts = this.now();
        if (existing) return Object.assign(existing, it, { updated_at: it.updated_at ?? ts });
        const row = { id: it.id ?? `row-${++this.seq}`, created_at: ts, updated_at: ts, ...it };
        table.push(row);
        return row;
      });
      return reply(added, 201);
    }
    if (method === "PATCH") {
      const rows = table.filter(match);
      for (const r of rows) Object.assign(r, body);
      return reply(rows);
    }
    if (method === "DELETE") {
      const rows = table.filter(match);
      this.tables[t[1]] = table.filter((r) => !rows.includes(r));
      return reply(rows);
    }
    return this.json(route, 405, {});
  }

  // The newest saved copy of the (only) project, as the app wrote it.
  savedProject(): any {
    return this.tables.projects[0]?.data;
  }
}
