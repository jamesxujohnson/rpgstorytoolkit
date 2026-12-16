// The 3D renderer behind the asset viewer: loads glTF / GLB / FBX / OBJ (+MTL) / COLLADA / STL /
// PLY / MagicaVoxel with three.js, shows it in an orbit stage and renders turntable thumbnails.
// Only ever loaded with `import("./model3dEngine")`, so three.js stays out of the main bundle.
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { FBXLoader } from "three/examples/jsm/loaders/FBXLoader.js";
import { OBJLoader } from "three/examples/jsm/loaders/OBJLoader.js";
import { MTLLoader } from "three/examples/jsm/loaders/MTLLoader.js";
import { ColladaLoader } from "three/examples/jsm/loaders/ColladaLoader.js";
import { STLLoader } from "three/examples/jsm/loaders/STLLoader.js";
import { PLYLoader } from "three/examples/jsm/loaders/PLYLoader.js";
import { VOXLoader, buildMesh as buildVoxMesh } from "three/examples/jsm/loaders/VOXLoader.js";
import { TGALoader } from "three/examples/jsm/loaders/TGALoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { modelFormat, type ModelFormat, type ModelStats } from "./model3d";

export interface LoadedModel {
  root: THREE.Object3D;
  clips: THREE.AnimationClip[];
  stats: ModelStats;
}

export interface LoadInput {
  /** URL of the model file (signed web URL, or a data: URL on desktop). */
  url: string;
  name: string;
  /** Turns a reference inside the model (texture, .bin, .mtl) into a URL, or undefined if missing. */
  resolve: (ref: string) => string | undefined;
}

const BLANK_PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

async function fetchBuffer(url: string): Promise<ArrayBuffer> {
  const res = await fetch(url);
  if (!res.ok) throw new Error("HTTP " + res.status);
  return res.arrayBuffer();
}
const decodeText = (buf: ArrayBuffer) => new TextDecoder().decode(buf);

/** Load and parse a model. Throws a readable Error when the file can't be read. */
export async function loadModel(input: LoadInput): Promise<LoadedModel> {
  const format = modelFormat(input.name);
  if (!format) throw new Error("Not a 3D model");
  const missing = new Set<string>();
  const manager = new THREE.LoadingManager();
  manager.addHandler(/\.tga$/i, new TGALoader(manager));
  manager.setURLModifier((ref) => {
    if (/^(data|blob):/i.test(ref)) return ref;
    const hit = input.resolve(ref);
    if (hit) return hit;
    const short = (ref.replace(/\\/g, "/").split("/").pop() || ref).split(/[?#]/)[0];
    missing.add(decodeURIComponentSafe(short));
    // A missing texture shouldn't stop the model from showing; a missing buffer will fail below.
    return /\.(png|jpe?g|webp|gif|bmp|tga|dds|ktx2)$/i.test(short) ? BLANK_PNG : ref;
  });

  const buffer = await fetchBuffer(input.url);
  let root: THREE.Object3D;
  let clips: THREE.AnimationClip[] = [];

  switch (format) {
    case "glb":
    case "gltf": {
      const loader = new GLTFLoader(manager);
      loader.setMeshoptDecoder(MeshoptDecoder);
      const gltf = await new Promise<{ scene: THREE.Object3D; animations: THREE.AnimationClip[] }>((res, rej) =>
        loader.parse(buffer, "", (g) => res(g as never), (e) => rej(e instanceof Error ? e : new Error(String((e as { message?: string })?.message ?? e)))),
      );
      root = gltf.scene;
      clips = gltf.animations ?? [];
      break;
    }
    case "fbx": {
      const obj = new FBXLoader(manager).parse(buffer, "");
      root = obj;
      clips = obj.animations ?? [];
      break;
    }
    case "obj": {
      const text = decodeText(buffer);
      const objLoader = new OBJLoader(manager);
      const mtlName = /^\s*mtllib\s+(.+?)\s*$/m.exec(text)?.[1];
      if (mtlName) {
        const mtlUrl = input.resolve(mtlName);
        if (mtlUrl) {
          try {
            const mats = new MTLLoader(manager).parse(decodeText(await fetchBuffer(mtlUrl)), "");
            mats.preload();
            objLoader.setMaterials(mats);
          } catch { missing.add(mtlName); }
        } else missing.add(mtlName);
      }
      root = objLoader.parse(text);
      break;
    }
    case "dae": {
      const res = new ColladaLoader(manager).parse(decodeText(buffer), "");
      if (!res?.scene) throw new Error("Couldn't read this COLLADA file");
      root = res.scene;
      clips = (res.scene as THREE.Object3D).animations ?? [];
      break;
    }
    case "stl":
    case "ply": {
      const geo = format === "stl" ? new STLLoader(manager).parse(buffer) : new PLYLoader(manager).parse(buffer);
      if (!geo.getAttribute("normal")) geo.computeVertexNormals();
      const mat = new THREE.MeshStandardMaterial({ color: 0xb8bcc6, roughness: 0.55, metalness: 0.05, vertexColors: !!geo.getAttribute("color") });
      const mesh = new THREE.Mesh(geo, mat);
      // Most STL/PLY files come from CAD / scanners with Z up.
      mesh.rotation.x = -Math.PI / 2;
      root = new THREE.Group().add(mesh);
      break;
    }
    case "vox": {
      const res = new VOXLoader(manager).parse(buffer) as unknown as { scene?: THREE.Object3D | null; chunks?: unknown[] } | undefined;
      if (res?.scene) root = res.scene;
      else if (res?.chunks?.length) {
        // Older MagicaVoxel files and some exporters (Goxel) have models but no scene graph:
        // show each model, side by side along X like MagicaVoxel lays them out.
        const group = new THREE.Group();
        let x = 0;
        for (const chunk of res.chunks) {
          const mesh = buildVoxMesh(chunk as Parameters<typeof buildVoxMesh>[0]);
          const box = new THREE.Box3().setFromObject(mesh);
          const w = box.isEmpty() ? 0 : box.max.x - box.min.x;
          mesh.position.x = x + w / 2 - (box.isEmpty() ? 0 : (box.min.x + box.max.x) / 2);
          x += w + 2;
          group.add(mesh);
        }
        root = group;
      } else throw new Error("Couldn't read this MagicaVoxel file");
      break;
    }
  }

  // Let textures that are still loading finish before the first frame (they're already fetched URLs).
  await waitForManager(manager);
  return { root, clips, stats: computeStats(root, clips, format, [...missing]) };
}

function decodeURIComponentSafe(s: string) { try { return decodeURIComponent(s); } catch { return s; } }

function waitForManager(manager: THREE.LoadingManager): Promise<void> {
  return new Promise((resolve) => {
    let done = false;
    const finish = () => { if (!done) { done = true; resolve(); } };
    manager.onLoad = finish;
    // Nothing queued (or a loader that never reports): don't wait forever.
    setTimeout(finish, 1500);
    queueMicrotask(() => {
      // LoadingManager has no "is idle" getter; onLoad only fires if something started.
      const m = manager as unknown as { itemsLoaded?: number; itemsTotal?: number };
      if (!m.itemsTotal || m.itemsLoaded === m.itemsTotal) setTimeout(finish, 0);
    });
  });
}

function computeStats(root: THREE.Object3D, clips: THREE.AnimationClip[], format: ModelFormat, missing: string[]): ModelStats {
  let triangles = 0, vertices = 0, meshes = 0;
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  const bones = new Set<THREE.Bone>();
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if ((o as THREE.Bone).isBone) bones.add(o as THREE.Bone);
    if (!m.isMesh && !(m as unknown as THREE.Points).isPoints) return;
    meshes++;
    const g = m.geometry as THREE.BufferGeometry;
    const pos = g.getAttribute("position");
    if (pos) vertices += pos.count;
    if (m.isMesh) triangles += g.index ? g.index.count / 3 : (pos ? pos.count / 3 : 0);
    for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
      if (!mat) continue;
      materials.add(mat);
      for (const v of Object.values(mat)) if ((v as THREE.Texture)?.isTexture) textures.add(v as THREE.Texture);
    }
  });
  const box = new THREE.Box3().setFromObject(root, true);
  const size = box.isEmpty() ? new THREE.Vector3() : box.getSize(new THREE.Vector3());
  return {
    format,
    triangles: Math.round(triangles),
    vertices,
    meshes,
    materials: materials.size,
    textures: textures.size,
    bones: bones.size,
    size: { x: size.x, y: size.y, z: size.z },
    clips: clips.map((c, i) => ({ name: c.name || `Clip ${i + 1}`, duration: c.duration })),
    missing,
  };
}

/* ───────────────────────── shared scene setup ───────────────────────── */

function makeRenderer(canvas?: HTMLCanvasElement, preserve = false) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: preserve });
  r.outputColorSpace = THREE.SRGBColorSpace;
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = 1.0;
  r.shadowMap.enabled = true;
  r.shadowMap.type = THREE.PCFSoftShadowMap;
  r.setClearColor(0x000000, 0);
  return r;
}

function makeStudio(renderer: THREE.WebGLRenderer) {
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  scene.environment = env;
  const hemi = new THREE.HemisphereLight(0xffffff, 0x444455, 0.6);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.bias = -0.0005;
  key.shadow.radius = 4;
  scene.add(key, key.target);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ opacity: 0.28 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  return { scene, env, key, ground };
}

/** Centre the model on the ground at the origin and scale nothing (units stay true). */
function placeModel(root: THREE.Object3D) {
  const box = new THREE.Box3().setFromObject(root, true);
  if (box.isEmpty()) return { radius: 1, height: 1, box };
  const c = box.getCenter(new THREE.Vector3());
  root.position.x -= c.x;
  root.position.z -= c.z;
  root.position.y -= box.min.y;
  root.updateMatrixWorld(true);
  const placed = new THREE.Box3().setFromObject(root, true);
  const sphere = placed.getBoundingSphere(new THREE.Sphere());
  return { radius: Math.max(sphere.radius, 1e-3), height: placed.max.y - placed.min.y, box: placed };
}

function fitLights(key: THREE.DirectionalLight, ground: THREE.Mesh, radius: number) {
  key.position.set(radius * 1.6, radius * 3, radius * 2);
  key.target.position.set(0, 0, 0);
  const cam = key.shadow.camera as THREE.OrthographicCamera;
  cam.left = cam.bottom = -radius * 1.6;
  cam.right = cam.top = radius * 1.6;
  cam.near = radius * 0.1;
  cam.far = radius * 8;
  cam.updateProjectionMatrix();
  ground.scale.setScalar(radius * 8);
}

function enableShadows(root: THREE.Object3D) {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) { m.castShadow = true; m.receiveShadow = false; }
  });
}

export type ViewPreset = "three" | "front" | "side" | "top";
const VIEW_DIRS: Record<ViewPreset, [number, number, number]> = {
  three: [0.75, 0.45, 1],
  front: [0, 0.08, 1],
  side: [1, 0.08, 0],
  top: [0, 1, 0.0001],
};

function aim(camera: THREE.PerspectiveCamera, target: THREE.Vector3, radius: number, preset: ViewPreset) {
  const dir = new THREE.Vector3(...VIEW_DIRS[preset]).normalize();
  const dist = (radius / Math.sin((camera.fov * Math.PI) / 360)) * 1.3;
  camera.position.copy(target).addScaledVector(dir, dist);
  camera.near = Math.max(dist / 1000, radius / 1000);
  camera.far = dist * 100;
  camera.updateProjectionMatrix();
  camera.lookAt(target);
}

/* ───────────────────────── interactive stage ───────────────────────── */

export interface StageState { playing: boolean; time: number; duration: number; clip: number }

export class ModelStage {
  private renderer: THREE.WebGLRenderer;
  private camera = new THREE.PerspectiveCamera(35, 1, 0.01, 1000);
  private controls: OrbitControls;
  private studio: ReturnType<typeof makeStudio>;
  private grid: THREE.GridHelper | null = null;
  private skeleton: THREE.SkeletonHelper | null = null;
  private model: LoadedModel | null = null;
  private mixer: THREE.AnimationMixer | null = null;
  private action: THREE.AnimationAction | null = null;
  private clock = new THREE.Clock();
  private raf = 0;
  private radius = 1;
  private target = new THREE.Vector3();
  private wire = false;
  private speed = 1;
  private lastEmit = 0;
  onState: ((s: StageState) => void) | null = null;
  onInteract: (() => void) | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = makeRenderer(canvas);
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.studio = makeStudio(this.renderer);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.autoRotateSpeed = 1.6;
    this.controls.addEventListener("start", () => this.onInteract?.());
    this.loop();
  }

  setModel(m: LoadedModel) {
    this.clearModel();
    this.model = m;
    const { radius, height } = placeModel(m.root);
    this.radius = radius;
    this.target.set(0, height / 2, 0);
    enableShadows(m.root);
    this.studio.scene.add(m.root);
    fitLights(this.studio.key, this.studio.ground, radius);
    this.controls.target.copy(this.target);
    this.controls.minDistance = radius * 0.05;
    this.controls.maxDistance = radius * 40;
    aim(this.camera, this.target, radius, "three");
    this.controls.update();
    this.applyWire();
    if (this.grid) this.setGrid(true);
    if (this.bonesOn) this.setBonesHelper(true);
    if (m.clips.length) {
      this.mixer = new THREE.AnimationMixer(m.root);
      this.setClip(0, true);
    }
  }

  clearModel() {
    this.setBonesHelper(false);
    if (this.model) this.studio.scene.remove(this.model.root);
    this.model = null;
    this.mixer?.stopAllAction();
    this.mixer = null;
    this.action = null;
  }

  resize(w: number, h: number) {
    if (w < 2 || h < 2) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  view(preset: ViewPreset) {
    this.controls.target.copy(this.target);
    aim(this.camera, this.target, this.radius, preset);
    this.controls.update();
  }

  setSpin(on: boolean) { this.controls.autoRotate = on; }
  setWire(on: boolean) { this.wire = on; this.applyWire(); }
  private applyWire() {
    this.model?.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      for (const mat of Array.isArray(m.material) ? m.material : [m.material]) if (mat && "wireframe" in mat) (mat as THREE.MeshStandardMaterial).wireframe = this.wire;
    });
  }

  setGrid(on: boolean) {
    if (this.grid) { this.studio.scene.remove(this.grid); this.grid.dispose(); this.grid = null; }
    if (!on) return;
    const size = niceGridSize(this.radius * 4);
    this.grid = new THREE.GridHelper(size, 20, 0x7a86a8, 0x7a86a8);
    const mats = Array.isArray(this.grid.material) ? this.grid.material : [this.grid.material];
    for (const m of mats) { m.transparent = true; m.opacity = 0.28; m.depthWrite = false; }
    this.studio.scene.add(this.grid);
  }

  hasBones() { return (this.model?.stats.bones ?? 0) > 0; }
  private bonesOn = false;
  setBones(on: boolean) { this.bonesOn = on; this.setBonesHelper(on); }
  private setBonesHelper(on: boolean) {
    if (this.skeleton) { this.studio.scene.remove(this.skeleton); this.skeleton.dispose(); this.skeleton = null; }
    if (!on || !this.model || !this.hasBones()) return;
    this.skeleton = new THREE.SkeletonHelper(this.model.root);
    (this.skeleton.material as THREE.LineBasicMaterial).depthTest = false;
    this.studio.scene.add(this.skeleton);
  }

  setClip(i: number, play = true) {
    if (!this.mixer || !this.model) return;
    const clip = this.model.clips[i];
    if (!clip) return;
    const prev = this.action;
    const next = this.mixer.clipAction(clip);
    next.reset();
    next.setLoop(THREE.LoopRepeat, Infinity);
    next.paused = !play;
    next.play();
    if (prev && prev !== next) prev.crossFadeTo(next, 0.2, false);
    this.action = next;
    this.emit(true);
  }
  play(on: boolean) { if (this.action) { this.action.paused = !on; this.emit(true); } }
  isPlaying() { return !!this.action && !this.action.paused; }
  seek(t: number) {
    if (!this.action || !this.mixer) return;
    this.action.time = Math.max(0, Math.min(t, this.action.getClip().duration));
    this.mixer.update(0);
    this.emit(true);
  }
  setSpeed(s: number) { this.speed = s; }

  private emit(force = false) {
    if (!this.onState) return;
    const now = performance.now();
    if (!force && now - this.lastEmit < 50) return;
    this.lastEmit = now;
    const clip = this.action?.getClip();
    this.onState({
      playing: this.isPlaying(),
      time: this.action ? this.action.time % Math.max(1e-6, clip!.duration) : 0,
      duration: clip?.duration ?? 0,
      clip: clip && this.model ? this.model.clips.indexOf(clip) : 0,
    });
  }

  private loop = () => {
    this.raf = requestAnimationFrame(this.loop);
    const dt = this.clock.getDelta();
    if (this.mixer) { this.mixer.update(dt * this.speed); if (this.isPlaying()) this.emit(); }
    this.controls.update();
    this.renderer.render(this.studio.scene, this.camera);
  };

  dispose() {
    cancelAnimationFrame(this.raf);
    this.clearModel();
    this.controls.dispose();
    this.studio.env.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss?.();
  }
}

function niceGridSize(n: number) {
  const p = Math.pow(10, Math.floor(Math.log10(n)));
  for (const m of [1, 2, 5, 10]) if (m * p >= n) return m * p;
  return 10 * p;
}

/* ───────────────────────── thumbnails ───────────────────────── */

export interface ModelThumb {
  /** Object URL of a horizontal strip of square frames. */
  url: string;
  frames: number;
  size: number;
  /** Per-frame time in ms (animation clip) or undefined for a turntable. */
  frameMs?: number;
  stats: ModelStats;
}

let thumbRenderer: { r: THREE.WebGLRenderer; studio: ReturnType<typeof makeStudio> } | null = null;
let queue: Promise<unknown> = Promise.resolve();

/**
 * Renders a strip of frames: the first clip played through when the model is animated, else a
 * turntable. Frame 0 is the resting 3/4 view. Thumbnails render one at a time on one context.
 */
export function renderThumb(model: LoadedModel, size = 160, frames = 16): Promise<ModelThumb> {
  const job = queue.then(() => renderThumbNow(model, size, frames));
  queue = job.catch(() => {});
  return job;
}

async function renderThumbNow(model: LoadedModel, size: number, frames: number): Promise<ModelThumb> {
  if (!thumbRenderer) {
    const r = makeRenderer(undefined, true);
    r.setPixelRatio(1);
    thumbRenderer = { r, studio: makeStudio(r) };
  }
  const { r, studio } = thumbRenderer;
  r.setSize(size, size, false);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.01, 1000);
  const { radius, height } = placeModel(model.root);
  enableShadows(model.root);
  fitLights(studio.key, studio.ground, radius);
  studio.scene.add(model.root);
  const target = new THREE.Vector3(0, height / 2, 0);
  const strip = document.createElement("canvas");
  strip.width = size * frames;
  strip.height = size;
  const ctx = strip.getContext("2d")!;
  const clip = model.clips[0];
  const mixer = clip ? new THREE.AnimationMixer(model.root) : null;
  const action = mixer && clip ? mixer.clipAction(clip) : null;
  action?.play();
  const base = Math.atan2(VIEW_DIRS.three[0], VIEW_DIRS.three[2]);
  try {
    for (let i = 0; i < frames; i++) {
      if (mixer && clip) {
        action!.time = (clip.duration * i) / frames;
        mixer.update(0);
        aim(camera, target, radius, "three");
      } else {
        const ang = base + (i / frames) * Math.PI * 2;
        const dist = (radius / Math.sin((camera.fov * Math.PI) / 360)) * 1.05;
        camera.position.set(target.x + Math.sin(ang) * dist * 0.83, target.y + dist * 0.38, target.z + Math.cos(ang) * dist * 0.83);
        camera.near = dist / 1000; camera.far = dist * 100;
        camera.updateProjectionMatrix();
        camera.lookAt(target);
      }
      if (mixer && clip && i === 0) camera.lookAt(target);
      r.render(studio.scene, camera);
      ctx.drawImage(r.domElement, i * size, 0);
    }
  } finally {
    action?.stop();
    studio.scene.remove(model.root);
  }
  const blob = await new Promise<Blob | null>((res) => strip.toBlob(res, "image/png"));
  if (!blob) throw new Error("thumbnail failed");
  disposeModel(model);
  return {
    url: URL.createObjectURL(blob),
    frames,
    size,
    frameMs: clip && clip.duration > 0 ? Math.max(40, (clip.duration * 1000) / frames) : undefined,
    stats: model.stats,
  };
}

/** Free GPU memory held by a model we no longer show. */
export function disposeModel(model: LoadedModel) {
  model.root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.geometry?.dispose();
    for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
      if (!mat) continue;
      for (const v of Object.values(mat)) if ((v as THREE.Texture)?.isTexture) (v as THREE.Texture).dispose();
      mat.dispose();
    }
  });
}
