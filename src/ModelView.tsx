// 3D model previews for the asset viewer: turntable thumbnails and the orbit stage.
// three.js comes in through model3dEngine.ts, which is only imported when a model is shown.
import React, { useCallback, useEffect, useRef, useState } from "react";
import type { AssetFile } from "./types";
import { useLang } from "./i18n";
import { UiIcon } from "./appMenu";
import { trackFeature } from "./analytics";
import { formatClipTime, isModelResource, resolveModelResource, type ModelStats } from "./model3d";
import type { LoadedModel, ModelStage, ModelThumb, StageState, ViewPreset } from "./model3dEngine";

type Engine = typeof import("./model3dEngine");
let enginePromise: Promise<Engine> | null = null;
export const loadEngine = () => (enginePromise ??= import("./model3dEngine"));

export type AssetUrlFn = (path: string) => string | undefined;

/**
 * The app's getUrl is synchronous (it returns undefined and fetches in the background, then
 * re-renders with a new function). This turns the latest one into "wait for the URL".
 */
export function useUrlWaiter(getUrl: AssetUrlFn) {
  const ref = useRef(getUrl);
  useEffect(() => { ref.current = getUrl; });
  return useCallback((path: string, timeoutMs = 15000) => new Promise<string | undefined>((resolve) => {
    const start = performance.now();
    const tick = () => {
      const u = ref.current(path);
      if (u) return resolve(u);
      if (performance.now() - start > timeoutMs) return resolve(undefined);
      setTimeout(tick, 80);
    };
    tick();
  }), []);
}

/** Fetch the model's URL and every file it might reference, then load it. */
async function loadWithResources(model: AssetFile, assets: AssetFile[], wait: (p: string) => Promise<string | undefined>): Promise<LoadedModel> {
  const [engine, url] = await Promise.all([loadEngine(), wait(model.path)]);
  if (!url) throw new Error("Couldn't read the file");
  const candidates = assets.filter((a) => a.id !== model.id && isModelResource(a));
  const urls = new Map<string, string>();
  await Promise.all(candidates.map(async (a) => { const u = await wait(a.path); if (u) urls.set(a.path, u); }));
  return engine.loadModel({
    url,
    name: model.name,
    resolve: (ref) => {
      const p = resolveModelResource(model.path, ref, candidates);
      return p ? urls.get(p) : undefined;
    },
  });
}

/* ───────────────────────── thumbnails ───────────────────────── */

const thumbCache = new Map<string, Promise<ModelThumb>>();

/** A turntable (or the first animation clip) rendered to a strip of frames, cached per file. */
export function useModelThumb(model: AssetFile | null, assets: AssetFile[], getUrl: AssetUrlFn) {
  const wait = useUrlWaiter(getUrl);
  const key = model ? model.path + ":" + model.size : "";
  const [state, setState] = useState<{ key: string; thumb?: ModelThumb; failed?: boolean }>({ key: "" });
  const assetsRef = useRef(assets);
  useEffect(() => { assetsRef.current = assets; });
  useEffect(() => {
    if (!model) return;
    let live = true;
    let p = thumbCache.get(key);
    if (!p) {
      p = (async () => {
        const loaded = await loadWithResources(model, assetsRef.current, wait);
        return (await loadEngine()).renderThumb(loaded);
      })();
      thumbCache.set(key, p);
      p.catch(() => thumbCache.delete(key));
    }
    p.then((thumb) => { if (live) setState({ key, thumb }); }, () => { if (live) setState({ key, failed: true }); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return state.key === key ? state : { key };
}

/* ───────────────────────── the stage ───────────────────────── */

const VIEWS: { k: ViewPreset; label: string }[] = [
  { k: "three", label: "m3.view34" },
  { k: "front", label: "m3.front" },
  { k: "side", label: "m3.side" },
  { k: "top", label: "m3.top" },
];
const SPEEDS = [0.25, 0.5, 1, 2];
const LS_GRID = "rpgst_3d_grid";
const LS_HINT = "rpgst_3d_hint";

export const ModelStage3D: React.FC<{
  asset: AssetFile;
  assets: AssetFile[];
  getUrl: AssetUrlFn;
  onStats: (s: ModelStats | null) => void;
  /** Clip picked in the inspector: { index, nonce }. */
  clipPick: { index: number; n: number } | null;
  onClipChange?: (index: number) => void;
}> = ({ asset, assets, getUrl, onStats, clipPick, onClipChange }) => {
  const { t } = useLang();
  const wait = useUrlWaiter(getUrl);
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<ModelStage | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");
  const [stats, setStats] = useState<ModelStats | null>(null);
  const [view, setView] = useState<ViewPreset | null>("three");
  const [spin, setSpin] = useState(false);
  const [wire, setWire] = useState(false);
  const [grid, setGrid] = useState(() => { try { return localStorage.getItem(LS_GRID) !== "0"; } catch { return true; } });
  const [bones, setBones] = useState(false);
  const [anim, setAnim] = useState<StageState>({ playing: false, time: 0, duration: 0, clip: 0 });
  const [speed, setSpeed] = useState(1);
  const [hint, setHint] = useState(() => { try { return Number(localStorage.getItem(LS_HINT) || 0) < 3; } catch { return true; } });

  // One WebGL stage for the viewer's lifetime (a canvas whose context was released can't get a
  // new one, and browsers cap live contexts); files swap models in and out of it.
  const [stageReady, setStageReady] = useState(false);
  useEffect(() => {
    let live = true;
    let stage: ModelStage | null = null;
    void loadEngine().then((engine) => {
      if (!live || !canvasRef.current) return;
      try {
        stage = new engine.ModelStage(canvasRef.current);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
        setStatus("error");
        return;
      }
      stageRef.current = stage;
      const el = wrapRef.current!;
      stage.resize(el.clientWidth, el.clientHeight);
      stage.onState = (st) => setAnim(st);
      stage.onInteract = () => {
        setView(null);
        setHint((h) => {
          if (h) { try { localStorage.setItem(LS_HINT, String(Number(localStorage.getItem(LS_HINT) || 0) + 1)); } catch { /* private mode */ } }
          return false;
        });
      };
      setStageReady(true);
    }, (e) => { if (live) { setError(e instanceof Error ? e.message : String(e)); setStatus("error"); } });
    return () => { live = false; stage?.dispose(); stageRef.current = null; };
  }, []);

  // Load (again) whenever the file changes.
  useEffect(() => {
    if (!stageReady) return;
    let live = true;
    let loaded: LoadedModel | null = null;
    setStatus("loading"); setStats(null); onStats(null); setView("three");
    setAnim({ playing: false, time: 0, duration: 0, clip: 0 });
    (async () => {
      try {
        loaded = await loadWithResources(asset, assets, wait);
        const stage = stageRef.current;
        if (!live || !stage) return;
        stage.setModel(loaded);
        stage.setGrid(grid);
        stage.setWire(wire);
        stage.setBones(bones);
        stage.setSpeed(speed);
        setStats(loaded.stats); onStats(loaded.stats);
        setStatus("ready");
        trackFeature("model_viewer", { format: loaded.stats.format, animated: loaded.stats.clips.length > 0 ? "yes" : "no" });
      } catch (e) {
        if (!live) return;
        setError(e instanceof Error ? e.message : String(e));
        setStatus("error");
      }
    })();
    return () => {
      live = false;
      if (loaded) {
        stageRef.current?.clearModel();
        const l = loaded;
        void loadEngine().then((en) => en.disposeModel(l));
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asset.path, asset.size, stageReady]);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => stageRef.current?.resize(el.clientWidth, el.clientHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => { onClipChange?.(anim.clip); }, [anim.clip, onClipChange]);
  useEffect(() => { if (clipPick) stageRef.current?.setClip(clipPick.index, true); }, [clipPick]);

  const toggle = (which: "spin" | "wire" | "grid" | "bones") => {
    const s = stageRef.current;
    if (which === "spin") setSpin((v) => { s?.setSpin(!v); return !v; });
    if (which === "wire") setWire((v) => { s?.setWire(!v); return !v; });
    if (which === "grid") setGrid((v) => { s?.setGrid(!v); try { localStorage.setItem(LS_GRID, v ? "0" : "1"); } catch { /* ignore */ } return !v; });
    if (which === "bones") setBones((v) => { s?.setBones(!v); return !v; });
  };
  const pickView = (v: ViewPreset) => { stageRef.current?.view(v); setView(v); };
  const hasClips = (stats?.clips.length ?? 0) > 0;
  const playPause = () => stageRef.current?.play(!anim.playing);

  // Shortcuts (the viewer keeps Esc and the arrows for files).
  const keyRef = useRef<(e: KeyboardEvent) => void>(() => {});
  keyRef.current = (e) => {
    const el = e.target as HTMLElement;
    if (el?.tagName === "INPUT" || el?.tagName === "TEXTAREA" || el?.tagName === "SELECT" || el?.isContentEditable) return;
    if (e.metaKey || e.ctrlKey || e.altKey || status !== "ready") return;
    const k = e.key.toLowerCase();
    if (k === "f") { e.preventDefault(); pickView("three"); }
    else if (k === "r") { e.preventDefault(); toggle("spin"); }
    else if (k === "w") { e.preventDefault(); toggle("wire"); }
    else if (k === "g") { e.preventDefault(); toggle("grid"); }
    else if (k === "b" && (stats?.bones ?? 0) > 0) { e.preventDefault(); toggle("bones"); }
    else if (e.key === " " && hasClips) { e.preventDefault(); playPause(); }
  };
  useEffect(() => {
    const h = (e: KeyboardEvent) => keyRef.current(e);
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  const tool = (which: "spin" | "wire" | "grid" | "bones", on: boolean, icon: Parameters<typeof UiIcon>[0]["name"], label: string, key: string) => (
    <button type="button" className={"m3-tool" + (on ? " is-on" : "")} aria-pressed={on} onClick={() => toggle(which)}
      data-tip={`${label} (${key})`} aria-label={label} data-testid={"m3-" + which}>
      <UiIcon name={icon} size={16} />
    </button>
  );

  return (
    <div className="m3" data-testid="model-stage" data-status={status}>
      <div className="m3-view" ref={wrapRef}>
        <canvas ref={canvasRef} className="m3-canvas" style={status === "ready" ? undefined : { visibility: "hidden" }} aria-label={t("m3.canvasLabel").replace("{name}", asset.name)} role="img" />
      {status === "loading" && (
        <div className="m3-over" aria-live="polite"><span className="m3-spin" /><span>{t("m3.loading")}</span></div>
      )}
      {status === "error" && (
        <div className="m3-over is-error" role="alert">
          <UiIcon name="cube" size={40} />
          <b>{t("m3.failed")}</b>
          <span className="muted">{t("m3.failedTip")}</span>
          {error && <code dir="ltr">{error}</code>}
        </div>
      )}
      {status === "ready" && (
        <>
          <div className="av-float av-float-start m3-float">
            <span className="av-seg" role="group" aria-label={t("m3.camera")}>
              {VIEWS.map((v) => (
                <button key={v.k} type="button" className={view === v.k ? "is-on" : ""} aria-pressed={view === v.k} onClick={() => pickView(v.k)}
                  title={v.k === "three" ? t(v.label) + " (F)" : t(v.label)} data-testid={"m3-view-" + v.k}>{t(v.label)}</button>
              ))}
            </span>
          </div>
          <div className="av-float av-float-end m3-float">
            <span className="m3-tools" role="toolbar" aria-label={t("m3.display")}>
              {tool("spin", spin, "rotate", t("m3.spin"), "R")}
              {tool("wire", wire, "wireframe", t("m3.wireframe"), "W")}
              {tool("grid", grid, "floor", t("m3.grid"), "G")}
              {(stats?.bones ?? 0) > 0 && tool("bones", bones, "bones", t("m3.bones"), "B")}
            </span>
          </div>
          {hint && <div className="m3-hint" aria-hidden="true">{t("m3.hint")}</div>}
        </>
      )}
      </div>
      {status === "ready" && hasClips && (
        <div className="m3-trans" dir="ltr" data-testid="m3-transport">
          <button type="button" className="av-play" onClick={playPause} aria-label={anim.playing ? t("ag.pause") : t("ag.play")} title={(anim.playing ? t("ag.pause") : t("ag.play")) + " (Space)"} data-testid="m3-play">
            <UiIcon name={anim.playing ? "pause" : "play"} size={15} />
          </button>
          {stats!.clips.length > 1 ? (
            <select className="m3-clip" value={anim.clip} aria-label={t("m3.animation")} data-testid="m3-clip"
              onChange={(e) => stageRef.current?.setClip(Number(e.target.value), true)}>
              {stats!.clips.map((c, i) => <option key={i} value={i}>{c.name}</option>)}
            </select>
          ) : (
            <span className="m3-clip-name" dir="auto">{stats!.clips[0].name}</span>
          )}
          <input type="range" className="m3-scrub" min={0} max={Math.max(0.001, anim.duration)} step={0.001} value={anim.time}
            aria-label={t("m3.position")} onChange={(e) => { stageRef.current?.play(false); stageRef.current?.seek(Number(e.target.value)); }} />
          <span className="m3-time">{formatClipTime(anim.time)} / {formatClipTime(anim.duration)}</span>
          <span className="av-seg m3-speed" role="group" aria-label={t("m3.speed")}>
            {SPEEDS.map((s) => (
              <button key={s} type="button" className={speed === s ? "is-on" : ""} aria-pressed={speed === s}
                onClick={() => { setSpeed(s); stageRef.current?.setSpeed(s); }}>{s}×</button>
            ))}
          </span>
        </div>
      )}
    </div>
  );
};
