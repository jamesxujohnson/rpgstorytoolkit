import { supabase } from '../supabaseClient';
import type { Project } from '../types';
import type { Platform, PlatformUser, PlatformProfile, LoadedProject } from './types';
import { createSeedProject } from './seedProject';
import { getExperience } from '../persona';

const blankProject = () => createSeedProject(undefined, getExperience());

// The `updated_at` of each project row as this tab last loaded or wrote it. Saves only
// go through while the row still has that value, so a change made elsewhere meanwhile
// (the MCP server, another tab, a desktop push) is merged in rather than overwritten.
const rowVersions = new Map<string, string>();
export const getWebRowVersion = (rowId: string) => rowVersions.get(rowId) ?? null;
export const setWebRowVersion = (rowId: string, updatedAt: string | null | undefined) => {
  if (updatedAt) rowVersions.set(rowId, updatedAt);
};

// Thrown by saveProject when the row changed since this tab last saw it.
export class WebProjectChangedError extends Error {
  constructor() {
    super('This project was changed somewhere else since it was opened.');
    this.name = 'WebProjectChangedError';
  }
}

// The row as stored now (for merging an outside change in), or null.
export async function fetchWebProjectRow(rowId: string): Promise<{ project: Project; updatedAt: string } | null> {
  const { data } = await supabase.from('projects').select('data, updated_at').eq('id', rowId).maybeSingle();
  return data ? { project: data.data as Project, updatedAt: data.updated_at as string } : null;
}

export async function fetchWebRowUpdatedAt(rowId: string): Promise<string | null> {
  const { data } = await supabase.from('projects').select('updated_at').eq('id', rowId).maybeSingle();
  return (data?.updated_at as string | undefined) ?? null;
}

// Runs `fn` while no other tab of this browser runs it under the same name (Web Locks;
// without them it just runs).
async function oneTabAtATime<T>(name: string, fn: () => Promise<T>): Promise<T> {
  if (!navigator.locks) return fn();
  return (await navigator.locks.request(name, fn)) as T;
}

// Which AI apps are connected through the web MCP endpoint (api/mcp.ts writes it).
export async function loadWebAiPresence(): Promise<unknown> {
  const { data } = await supabase.from('ai_presence').select('apps').maybeSingle();
  const apps = data?.apps as Record<string, { client?: string; clientId?: string }> | undefined;
  // An app that was already connected doesn't say its name again, so take it from the
  // user's connected apps.
  const unnamed = Object.values(apps ?? {}).filter((a) => a && !a.client && a.clientId);
  if (unnamed.length) {
    const grants = await supabase.auth.oauth.listGrants().then((r) => r.data ?? [], () => []);
    for (const a of unnamed) a.client = grants.find((g) => g.client.id === a.clientId)?.client.name ?? '';
  }
  return apps;
}

export const webPlatform: Platform = {
  async openExternal(url: string): Promise<void> {
    window.open(url, "_blank", "noopener,noreferrer");
  },

  async getUser(): Promise<PlatformUser | null> {
    const { data } = await supabase.auth.getUser();
    if (!data.user) return null;
    return { id: data.user.id, email: data.user.email };
  },

  async signOut(): Promise<void> {
    await supabase.auth.signOut();
  },

  async loadProfile(userId: string): Promise<PlatformProfile | null> {
    const { data } = await supabase
      .from('profiles')
      .select('username, avatar_path, is_pro')
      .eq('id', userId)
      .maybeSingle();
    if (!data) return null;
    return {
      username: data.username ?? '',
      avatarPath: data.avatar_path ?? null,
      isPro: data.is_pro ?? false,
    };
  },

  async loadProject(userId: string, preferredId?: string): Promise<LoadedProject | null> {
    let data: any = null;

    // Prefer the explicitly requested project (e.g. the last one the user opened).
    if (preferredId) {
      const res = await supabase
        .from('projects')
        .select('id, name, data, updated_at')
        .eq('id', preferredId)
        .eq('user_id', userId)
        .maybeSingle();
      data = res.data ?? null;
    }

    // Otherwise fall back to the earliest project.
    if (!data) {
      const res = await supabase
        .from('projects')
        .select('id, name, data, updated_at')
        .eq('user_id', userId)
        .order('created_at')
        .limit(1)
        .maybeSingle();
      data = res.data ?? null;
    }

    // First-ever load for this user: seed a starter project. One tab at a time: opening
    // the confirmation email signs in two tabs at once (the link's and the sign-up one),
    // and both used to seed, leaving a new account with two projects.
    if (!data) data = await oneTabAtATime(`rpgst-seed-${userId}`, async () => {
      const again = await supabase
        .from('projects')
        .select('id, name, data, updated_at')
        .eq('user_id', userId)
        .order('created_at')
        .limit(1)
        .maybeSingle();
      if (again.data) return again.data;
      const fresh = blankProject();
      const { data: inserted } = await supabase
        .from('projects')
        .insert({ user_id: userId, name: fresh.name, data: fresh })
        .select('id, name, data, updated_at')
        .single();
      return inserted;
    });

    if (!data) return null;
    setWebRowVersion(data.id, data.updated_at);
    return { project: data.data as Project, rowId: data.id as string };
  },

  async listProjects(userId: string): Promise<{ id: string; name: string; updatedAt?: string }[]> {
    const { data } = await supabase
      .from('projects')
      .select('id, name, updated_at')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false });
    return (data ?? []).map((r: any) => ({
      id: r.id as string,
      name: (r.name as string) ?? 'Untitled',
      updatedAt: r.updated_at as string | undefined,
    }));
  },

  async createProject(userId: string, project: Project): Promise<LoadedProject> {
    const { data, error } = await supabase
      .from('projects')
      .insert({ user_id: userId, name: project.name, data: project })
      .select('id, name, data, updated_at')
      .single();
    if (error || !data) throw error ?? new Error('Failed to create project.');
    setWebRowVersion(data.id, data.updated_at);
    return { project: data.data as Project, rowId: data.id as string };
  },

  async renameCollectionFiles(_oldSegments: string[], _newSegments: string[]): Promise<void> {},
  async renameEntityFolder(_colSegments: string[], _oldKey: string, _newKey: string): Promise<void> {},
  async renameDocumentFile(_oldSegments: string[], _newSegments: string[]): Promise<void> {},
  async trashVaultPath(_path: string): Promise<void> {},

  async saveProject(rowId: string, project: Project): Promise<void> {
    // Supabase reports failures in `error` rather than throwing, and an update that
    // matches no row (expired session, RLS, deleted project) succeeds with zero rows.
    // Both must throw, or the app would show "Saved." and drop the unsaved changes.
    const expected = rowVersions.get(rowId);
    let q = supabase
      .from('projects')
      .update({ name: project.name, data: project, updated_at: new Date().toISOString() })
      .eq('id', rowId);
    if (expected) q = q.eq('updated_at', expected);
    const { data, error } = await q.select('id, updated_at');
    if (error) throw error;
    if (!Array.isArray(data) || data.length === 0) {
      // Zero rows: either the row moved on (changed elsewhere) or we can't write it.
      if (expected) {
        const now = await fetchWebRowUpdatedAt(rowId).catch(() => null);
        if (now && now !== expected) throw new WebProjectChangedError();
      }
      throw new Error("The project wasn't saved. Check that you're still signed in.");
    }
    setWebRowVersion(rowId, data[0].updated_at as string);
  },

  async saveProjectIfUnchanged(
    rowId: string,
    project: Project,
    expectedUpdatedAt: string | null
  ): Promise<{ ok: boolean; updatedAt: string | null }> {
    const newTs = new Date().toISOString();
    let q = supabase
      .from('projects')
      .update({ name: project.name, data: project, updated_at: newTs })
      .eq('id', rowId);
    // Guard: only write if nobody else has updated the row since our baseline.
    if (expectedUpdatedAt) q = q.eq('updated_at', expectedUpdatedAt);
    const { data, error } = await q.select('updated_at');
    if (error) throw error;
    const ok = Array.isArray(data) && data.length > 0;
    if (ok) setWebRowVersion(rowId, data![0].updated_at as string);
    return { ok, updatedAt: ok ? (data![0].updated_at as string) : null };
  },

  async deleteProject(rowId: string): Promise<void> {
    const { error } = await supabase.from('projects').delete().eq('id', rowId);
    if (error) throw error;
  },

  async uploadAsset(file: File, storagePath: string): Promise<string> {
    const { error } = await supabase.storage
      .from('assets')
      .upload(storagePath, file, { upsert: true });
    if (error) throw error;
    return storagePath;
  },

  async getAssetUrl(storagePath: string): Promise<string> {
    const { data } = await supabase.storage
      .from('assets')
      .createSignedUrl(storagePath, 60 * 60);
    return data?.signedUrl ?? '';
  },

  async deleteAsset(storagePath: string): Promise<void> {
    await supabase.storage.from('assets').remove([storagePath]);
  },

  async renameAssetFile(oldStoragePath: string, newStoragePath: string): Promise<void> {
    // Supabase Storage supports move (rename) within a bucket.
    if (oldStoragePath === newStoragePath) return;
    await supabase.storage.from('assets').move(oldStoragePath, newStoragePath);
  },

  async readAssetBytes(storagePath: string): Promise<Uint8Array | null> {
    const { data, error } = await supabase.storage.from('assets').download(storagePath);
    if (error || !data) return null;
    return new Uint8Array(await data.arrayBuffer());
  },
};
