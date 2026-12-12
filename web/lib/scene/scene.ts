/* The 3D landscape: one column per story, height = outlets, lid glow = rank.
   A port of the prototype's scene3 (design/landscape-prototype/app.js) to
   three r187, without the cross-sector arcs (spec -> Later). Layout, morph
   timing and camera fit come from layout.ts; this file only draws. */
import * as THREE from "three";
import type { DayModel, SectorId } from "../types";
import type { Theme } from "../state";
import { LID_COLOR, SECTOR_COLOR, SECTOR_IDS, SECTOR_SHORT, SECTOR_TINY, glowOf } from "../encoding";
import { CAMERA, PLATE, bandX, fitPoints, layoutDay, planMorph, sceneBounds, type Column } from "./layout";
import { LIGHT, PAL } from "./palette";

export type SceneApi = {
  selected(): string | null;
  show(m: DayModel): void;
  setTheme(t: Theme): void;
  select(slotId: string | null): void;
  focus(slotId: string): void;
  home(): void;
  labels(): { slotId: string; x: number; y: number }[];
  dispose(): void;
};

export type SceneOpts = {
  reducedMotion: boolean;
  onPick(slotId: string | null): void;
  onHover(slotId: string | null): void;
};

type V3 = [number, number, number];
type Cam = { tx: number; ty: number; tz: number; R: number; az: number; el: number };
type Col = {
  key: string; slotId: string; sector: SectorId; main: boolean; w: number; outlets: number;
  mesh: THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial>;
  cap?: THREE.Mesh<THREE.BoxGeometry, THREE.MeshBasicMaterial>;
  halo?: THREE.Sprite;
  h: number; g: number; x: number; z: number; // live
  fh: number; fg: number; fx: number; fz: number; // tween start
  th: number; tg: number; tx: number; tz: number; // tween end
  d0: number; dd: number; ending: boolean;
};

const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => 1 - Math.pow(1 - t, 3);
const easeIO = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/** True when this browser can give us a WebGL2 context (three r187 needs it). */
function hasWebGL() {
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    gl?.getExtension("WEBGL_lose_context")?.loseContext(); // don't hold a context just for the check
    return !!gl;
  } catch {
    return false;
  }
}

export function createScene(host: HTMLElement, opts: SceneOpts): SceneApi | null {
  if (!hasWebGL()) return null;
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  } catch {
    return null;
  }
  const RM = opts.reducedMotion;
  // render as the approved r128 prototype did: hex colours mixed as they are, linear output
  THREE.ColorManagement.enabled = false;
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const cv = renderer.domElement;
  cv.setAttribute("aria-hidden", "true");
  host.prepend(cv);
  const tagBox = document.createElement("div");
  tagBox.className = "tags";
  tagBox.setAttribute("aria-hidden", "true");
  host.append(tagBox);

  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(CAMERA.fov, 1, 0.1, 200);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x222222, 1);
  const sun = new THREE.DirectionalLight(0xffb48a, 1);
  const moon = new THREE.DirectionalLight(0x9fb4ff, 0);
  const rim = new THREE.DirectionalLight(0x6fd0ff, 1);
  rim.position.set(-6, 6, -14);
  // the sun always casts (toggling castShadow at runtime recompiles every material);
  // at night its intensity and the ground's shadow fade to nothing instead
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 60 });
  sun.shadow.bias = -0.0008;
  sun.shadow.radius = 3;
  scene.add(hemi, sun, moon, rim);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.ShadowMaterial({ opacity: 0.3 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const box = new THREE.BoxGeometry(1, 1, 1);
  box.translate(0, 0.5, 0);
  const capG = new THREE.BoxGeometry(1, 0.06, 1);
  const halo = (() => {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const g = c.getContext("2d")!;
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, "rgba(255,244,214,1)");
    r.addColorStop(0.3, "rgba(255,200,120,.5)");
    r.addColorStop(1, "rgba(255,180,90,0)");
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();

  const SECC = Object.fromEntries(SECTOR_IDS.map((id) => [id, new THREE.Color(SECTOR_COLOR[id])])) as Record<SectorId, THREE.Color>;
  const SOD = new THREE.Color(LID_COLOR), WHITE = new THREE.Color(0xffffff);
  const moodColours = (m: (typeof PAL)["sunrise"]) => ({
    bg: new THREE.Color(m.bg), hs: new THREE.Color(m.hs), hg: new THREE.Color(m.hg), rim: new THREE.Color(m.rim), mote: new THREE.Color(m.mote),
  });
  const PC = moodColours(PAL.sunrise), QC = moodColours(PAL.night);
  let tt = document.documentElement.dataset.theme === "night" ? 1 : 0;
  let ttTarget = tt;
  const bgNow = new THREE.Color();

  /* motes of light drifting over the model */
  const NM = 260, mp = new Float32Array(NM * 3), mv = new Float32Array(NM);
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < NM; k++) {
    mp[k * 3] = (rnd() - 0.5) * 24; mp[k * 3 + 1] = rnd() * 8; mp[k * 3 + 2] = (rnd() - 0.5) * 10;
    mv[k] = 0.004 + rnd() * 0.01;
  }
  const mg = new THREE.BufferGeometry();
  mg.setAttribute("position", new THREE.BufferAttribute(mp, 3));
  const motes = new THREE.Points(mg, new THREE.PointsMaterial({ size: 0.16, map: halo, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
  scene.add(motes);
  function drift() {
    for (let k = 0; k < NM; k++) {
      mp[k * 3 + 1] += mv[k];
      mp[k * 3] += Math.sin(mp[k * 3 + 1] * 0.8 + k) * 0.004;
      if (mp[k * 3 + 1] > 8) mp[k * 3 + 1] = 0;
    }
    mg.attributes.position.needsUpdate = true;
  }

  /* bands: one plate per sector */
  const bands = SECTOR_IDS.map((id, si) => {
    const plate = new THREE.Mesh(new THREE.BoxGeometry(3.0, PLATE, 6.1), new THREE.MeshStandardMaterial({ roughness: 0.9 }));
    plate.position.set(bandX(si), PLATE / 2, 0);
    plate.receiveShadow = true;
    scene.add(plate);
    return { id, plate };
  });

  /* columns, keyed by layout key; ended ones go back to a pool */
  const byKey = new Map<string, Col>();
  const pool: { main: Col[]; mini: Col[] } = { main: [], mini: [] };
  function acquire(main: boolean): Col {
    const free = (main ? pool.main : pool.mini).pop();
    if (free) return free;
    const mesh = new THREE.Mesh(box, new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.05 }));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.visible = false;
    scene.add(mesh);
    const c: Col = {
      key: "", slotId: "", sector: "ai_tech", main, w: 0, outlets: 1, mesh,
      h: 0, g: 0, x: 0, z: 0, fh: 0, fg: 0, fx: 0, fz: 0, th: 0, tg: 0, tx: 0, tz: 0, d0: 0, dd: 1, ending: false,
    };
    if (main) {
      c.cap = new THREE.Mesh(capG, new THREE.MeshBasicMaterial());
      c.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      c.halo.scale.set(1.8, 1.8, 1);
      c.cap.visible = c.halo.visible = false;
      scene.add(c.cap, c.halo);
    }
    mesh.userData.col = c;
    return c;
  }
  function release(c: Col) {
    byKey.delete(c.key);
    c.h = c.th = 0;
    c.ending = false;
    c.mesh.visible = false;
    if (c.cap) c.cap.visible = false;
    if (c.halo) c.halo.visible = false;
    (c.main ? pool.main : pool.mini).push(c);
  }

  let sel: string | null = null;
  let canvasHover: string | null = null;

  function paint(c: Col) {
    const P = PAL.sunrise, Q = PAL.night, sc = SECC[c.sector];
    const hot = !!sel && c.slotId === sel && !c.ending;
    const lit = glowOf(c.g);
    c.mesh.material.color.copy(sc).lerp(bgNow, hot ? 0 : (1 - c.g) * lerp(P.mute, Q.mute, tt));
    c.mesh.material.emissive.copy(sc).multiplyScalar(hot ? 0.55 : lerp(P.em0, Q.em0, tt) + lit * lerp(P.em, Q.em, tt));
    const s = Math.max(0.001, c.h), k = hot ? 1.12 : 1;
    c.mesh.visible = c.h > 0.01;
    c.mesh.scale.set(c.w * k, s, c.w * k);
    c.mesh.position.set(c.x, PLATE, c.z);
    if (c.cap && c.halo) {
      c.cap.visible = c.mesh.visible;
      c.cap.position.set(c.x, PLATE + s + 0.03, c.z);
      c.cap.scale.set(c.w * k * 1.001, 1, c.w * k * 1.001);
      c.cap.material.color.copy(sc).lerp(WHITE, 0.3).lerp(bgNow, (1 - c.g) * 0.4).lerp(SOD, hot ? 1 : lit);
      c.halo.visible = c.mesh.visible && lit > 0.05;
      c.halo.position.set(c.x, PLATE + s + 0.25, c.z);
      c.halo.material.opacity = lit * lerp(0.6, 0.95, tt);
    }
  }
  function paintWorld() {
    const P = PAL.sunrise, Q = PAL.night;
    bgNow.copy(PC.bg).lerp(QC.bg, tt);
    bands.forEach(({ id, plate }) => {
      const m = plate.material as THREE.MeshStandardMaterial;
      m.color.copy(SECC[id]).lerp(bgNow, lerp(P.band, Q.band, tt));
      m.emissive.copy(SECC[id]).multiplyScalar(0.12);
    });
    hemi.color.copy(PC.hs).lerp(QC.hs, tt);
    hemi.groundColor.copy(PC.hg).lerp(QC.hg, tt);
    hemi.intensity = lerp(P.hi, Q.hi, tt) * LIGHT.hemi;
    rim.color.copy(PC.rim).lerp(QC.rim, tt);
    rim.intensity = lerp(P.ri, Q.ri, tt) * LIGHT.rim;
    (motes.material as THREE.PointsMaterial).color.copy(PC.mote).lerp(QC.mote, tt);
    (motes.material as THREE.PointsMaterial).opacity = lerp(P.moteOpacity, Q.moteOpacity, tt);
    const a = lerp(0.12, -0.25, tt) * Math.PI; // a low sunrise sun that sinks away at night
    sun.position.set(15 * Math.cos(a), Math.max(0.4, 7 + 10 * Math.sin(a)), 10);
    const sunK = Math.max(0, 1 - tt * 1.15);
    sun.intensity = LIGHT.sun * sunK;
    sun.shadow.autoUpdate = sunK > 0; // no shadow pass at night, when the sun is out
    moon.position.set(-10, 14, -4);
    moon.intensity = LIGHT.moon * tt;
    ground.material.opacity = lerp(P.sh, Q.sh, tt) * sunK;
    byKey.forEach(paint);
  }

  /* camera: an overview fitted to the day, a gentle aim at a selected
     story, and a close focus for the briefing */
  let layout: Column[] = [];
  let userAz = CAMERA.az, userEl = CAMERA.el, W = 1, H = 1;
  let mode: "overview" | "aim" | "focus" = "overview";
  let aimed: string | null = null, focusK = 0;
  const cur: Cam = { tx: CAMERA.target[0], ty: CAMERA.target[1], tz: CAMERA.target[2], R: 40, az: userAz, el: userEl };
  const v = new THREE.Vector3();
  function apply(s: Cam) {
    cam.position.set(s.tx + s.R * Math.cos(s.el) * Math.sin(s.az), s.ty + s.R * Math.sin(s.el), s.tz + s.R * Math.cos(s.el) * Math.cos(s.az));
    cam.lookAt(s.tx, s.ty, s.tz);
    cam.updateMatrixWorld();
  }
  const aspect = () => W / Math.max(1, H);
  function where(slotId: string) {
    const cs = layout.filter((c) => c.slotId === slotId);
    if (!cs.length) return null;
    const si = SECTOR_IDS.indexOf(cs[0].sector);
    return { x: cs.reduce((n, c) => n + c.x, 0) / cs.length, z: cs.reduce((n, c) => n + c.z, 0) / cs.length, h: Math.max(...cs.map((c) => c.h)), si };
  }
  function overview(): Cam {
    const [tx, ty, tz] = CAMERA.target;
    return { tx, ty, tz, az: userAz, el: userEl, R: fitPoints(sceneBounds(layout), aspect(), CAMERA.fov, userEl, userAz, CAMERA.target) };
  }
  function aimState(p: { x: number }): Cam {
    const t: V3 = [p.x * 0.28, CAMERA.target[1], CAMERA.target[2]];
    const az = clamp(userAz + p.x * 0.03, -0.9, 0.9);
    return { tx: t[0], ty: t[1], tz: t[2], az, el: userEl, R: fitPoints(sceneBounds(layout), aspect(), CAMERA.fov, userEl, az, t) * 0.94 };
  }
  function focusState(p: { x: number; z: number; h: number; si: number }, k: number): Cam {
    const t: V3 = [p.x, PLATE + p.h * 0.5, p.z];
    const az = k % 2 ? 0.42 : -0.42, el = 0.36;
    const pts: V3[] = [];
    for (const dx of [-1.5, 1.5]) for (const z of [-3.05, 3.9]) pts.push([bandX(p.si) + dx, 0, z]);
    pts.push([p.x, PLATE + p.h + 0.6, p.z]);
    return { tx: t[0], ty: t[1], tz: t[2], az, el, R: fitPoints(pts, aspect(), CAMERA.fov, el, az, t) * 1.05 };
  }
  function framing(): Cam {
    const p = aimed ? where(aimed) : null;
    if (p && mode === "focus") return focusState(p, focusK);
    if (p && mode === "aim") return aimState(p);
    return overview();
  }
  function flyTo(s: Cam, dur: number) {
    if (RM || dur <= 1) { Object.assign(cur, s); apply(cur); kick(); return; }
    const from = { ...cur };
    tween(dur, (ms) => {
      const t = easeIO(ms / dur);
      (Object.keys(s) as (keyof Cam)[]).forEach((k) => { cur[k] = lerp(from[k], s[k], t); });
      apply(cur);
    }, null, "cam");
  }

  /* labels projected from 3D */
  function renderTags() {
    const out: string[] = [];
    const put = (cls: string, x: number, y: number, z: number, html: string) => {
      v.set(x, y, z).project(cam);
      out.push(`<span class="${cls}" style="left:${(((v.x + 1) / 2) * W).toFixed(1)}px;top:${(((1 - v.y) / 2) * H).toFixed(1)}px">${html}</span>`);
    };
    SECTOR_IDS.forEach((id, si) => {
      put(`tag s-${id}`, bandX(si), 0, 3.55, `<i></i>${W < 640 ? SECTOR_TINY[id] : SECTOR_SHORT[id]}`);
      let peak: Col | null = null;
      byKey.forEach((c) => { if (c.main && c.sector === id && !c.ending && c.h > 0.01 && (!peak || c.outlets > peak.outlets)) peak = c; });
      const pk = peak as Col | null;
      if (pk && pk.outlets > 1) put("tag peak", pk.x, PLATE + pk.h + 0.55, pk.z, String(pk.outlets));
    });
    tagBox.innerHTML = out.join("");
  }

  /* animation loop: runs while visible and something moves */
  type Tw = { t0: number; dur: number; fn(ms: number): void; done: (() => void) | null };
  const tweens = new Map<string, Tw>();
  let running = false, visible = true, dragging = false, tk = 0, raf = 0, disposed = false;
  function tween(dur: number, fn: (ms: number) => void, done: (() => void) | null, key?: string) {
    if (RM) { fn(dur); done?.(); kick(); return; }
    tweens.set(key ?? `t${tk++}`, { t0: performance.now(), dur, fn, done });
    kick();
  }
  function frame(now: number) {
    raf = 0;
    if (disposed) return;
    for (const [k, tw] of [...tweens]) {
      const ms = now - tw.t0;
      tw.fn(clamp(ms, 0, tw.dur));
      if (ms >= tw.dur && tweens.get(k) === tw) { tweens.delete(k); tw.done?.(); }
    }
    if (!RM) {
      drift();
      if (mode === "focus" && !tweens.has("cam")) { cur.az += 0.0006; apply(cur); }
    }
    renderer.render(scene, cam);
    renderTags();
    if (visible && (tweens.size || dragging || !RM)) raf = requestAnimationFrame(frame);
    else running = false;
  }
  function kick() {
    if (disposed) return;
    if (!running && visible) { running = true; raf = requestAnimationFrame(frame); }
  }

  function resize() {
    W = host.clientWidth; H = host.clientHeight;
    if (!W || !H) return;
    renderer.setSize(W, H, false);
    cam.aspect = W / H;
    cam.updateProjectionMatrix();
    Object.assign(cur, framing());
    apply(cur);
    kick();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  const io = new IntersectionObserver((e) => { visible = e[e.length - 1].isIntersecting; if (visible) kick(); });
  io.observe(host);

  /* a new day: continuing slots glide, ended ones sink, new ones rise */
  let shown = false;
  function show(m: DayModel) {
    const first = !shown;
    shown = true;
    const outlets = new Map<string, number>();
    m.sectors.forEach((s) => s.slots.forEach((sl) => (sl.kind === "story" ? [sl.story] : sl.stories).forEach((x) => outlets.set(x.id, x.outlets))));
    const next = layoutDay(m);
    const nextBy = new Map(next.map((c) => [c.key, c]));
    const moves = planMorph(first ? null : layout, next);
    layout = next;
    mode = "overview";
    aimed = null;
    const active: Col[] = [];
    let total = 0;
    const touched = new Set<string>();
    for (const mv of moves) {
      touched.add(mv.key);
      let c = byKey.get(mv.key);
      if (mv.kind === "sink") {
        if (!c) continue;
        Object.assign(c, { fh: c.h, fg: c.g, fx: c.x, fz: c.z, th: 0, tg: c.g, tx: c.x, tz: c.z, d0: mv.delay, dd: mv.dur, ending: true });
      } else {
        const col = nextBy.get(mv.key)!;
        if (!c) {
          c = acquire(!col.key.includes(":"));
          Object.assign(c, { key: col.key, h: 0, g: col.g, x: mv.fx, z: mv.fz });
          byKey.set(col.key, c);
        }
        // start from where the column stands now, so a day change mid-morph does not jump
        Object.assign(c, {
          slotId: col.slotId, sector: col.sector, w: col.w, outlets: outlets.get(col.storyId) ?? 1, ending: false,
          fh: c.h, fg: c.g, fx: c.x, fz: c.z, th: col.h, tg: col.g, tx: mv.x, tz: mv.z, d0: mv.delay, dd: mv.dur,
        });
      }
      active.push(c);
      total = Math.max(total, mv.delay + mv.dur);
    }
    // columns still sinking from an interrupted morph keep sinking
    byKey.forEach((c) => {
      if (touched.has(c.key)) return;
      Object.assign(c, { fh: c.h, fg: c.g, fx: c.x, fz: c.z, th: 0, tg: c.g, tx: c.x, tz: c.z, d0: 0, dd: 450, ending: true });
      active.push(c);
      total = Math.max(total, 450);
    });
    if (first) paintWorld();
    flyTo(overview(), first ? 1 : 900);
    tween(total, (ms) => {
      active.forEach((c) => {
        const t = ease(clamp((ms - c.d0) / c.dd, 0, 1));
        c.h = lerp(c.fh, c.th, t); c.g = lerp(c.fg, c.tg, t); c.x = lerp(c.fx, c.tx, t); c.z = lerp(c.fz, c.tz, t);
        paint(c);
      });
    }, () => { active.forEach((c) => { if (c.ending && byKey.get(c.key) === c) release(c); }); }, "morph");
  }

  function setTheme(t: Theme) {
    const to = t === "night" ? 1 : 0;
    if (to === ttTarget) return;
    ttTarget = to;
    const from = tt, dur = 1200;
    tween(dur, (ms) => { tt = lerp(from, to, ease(ms / dur)); paintWorld(); }, null, "theme");
  }

  function select(slotId: string | null) {
    sel = slotId;
    byKey.forEach(paint);
    kick();
    if (mode === "focus") return; // the briefing steers the camera
    if (slotId && slotId === canvasHover) return; // pointing at a column does not swing the view
    const p = slotId ? where(slotId) : null;
    if (p && slotId) { mode = "aim"; aimed = slotId; flyTo(aimState(p), 900); }
    else { mode = "overview"; aimed = null; flyTo(overview(), 900); }
  }

  /* pointer: drag to turn, click a column to select it */
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
  function pick(ev: PointerEvent): Col | null {
    const r = cv.getBoundingClientRect();
    ptr.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ptr, cam);
    const meshes: THREE.Object3D[] = [];
    byKey.forEach((c) => { if (c.mesh.visible && !c.ending) meshes.push(c.mesh); });
    const hit = ray.intersectObjects(meshes, false)[0];
    return hit ? (hit.object.userData.col as Col) : null;
  }
  function hover(id: string | null) {
    if (id === canvasHover) return;
    canvasHover = id;
    opts.onHover(id);
  }
  let sx = 0, sy = 0, moved = 0, pid: number | null = null;
  const onDown = (e: PointerEvent) => {
    if (e.pointerType === "mouse" && e.button !== 0) return; // right and middle buttons are the browser's
    dragging = true; moved = 0; sx = e.clientX; sy = e.clientY; pid = e.pointerId; kick(); };
  const onMove = (e: PointerEvent) => {
    if (dragging && e.pointerId === pid) {
      const dx = e.clientX - sx, dy = e.clientY - sy;
      moved += Math.abs(dx) + Math.abs(dy);
      sx = e.clientX; sy = e.clientY;
      if (moved < 6) return;
      tweens.delete("cam"); // the reader's hand wins over a camera flight
      userAz = clamp(userAz - dx * 0.005, -0.9, 0.9);
      if (e.pointerType === "mouse") userEl = clamp(userEl + dy * 0.004, 0.2, 0.95);
      if (mode === "overview") Object.assign(cur, overview());
      else {
        cur.az = clamp(cur.az - dx * 0.005, -1.2, 1.2);
        if (e.pointerType === "mouse") cur.el = clamp(cur.el + dy * 0.004, 0.15, 0.95);
      }
      apply(cur);
      kick();
      return;
    }
    if (e.pointerType !== "mouse" || e.target !== cv) return;
    const c = pick(e);
    hover(c ? c.slotId : null);
  };
  const onLeave = () => hover(null);
  const onUp = (e: PointerEvent) => {
    if (!dragging || e.pointerId !== pid) return;
    dragging = false;
    if (moved >= 6) return;
    const c = pick(e);
    if (c) {
      // a click turns the view to the column even though the pointer is on it
      mode = "aim"; aimed = c.slotId;
      const p = where(c.slotId);
      if (p) flyTo(aimState(p), 900);
    }
    opts.onPick(c ? c.slotId : null);
  };
  const onCancel = () => { dragging = false; };
  cv.addEventListener("pointerdown", onDown);
  cv.addEventListener("pointerleave", onLeave);
  cv.addEventListener("pointercancel", onCancel);
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);

  resize();

  return {
    selected: () => sel,
    show,
    setTheme,
    select,
    focus(slotId) {
      const p = where(slotId);
      if (!p) return;
      mode = "focus"; aimed = slotId; focusK++;
      flyTo(focusState(p, focusK), 1600);
    },
    home() { mode = "overview"; aimed = null; flyTo(overview(), 900); },
    labels() {
      const seen = new Map<string, Col>();
      byKey.forEach((c) => {
        if (c.ending || c.h < 0.01) return;
        const p = seen.get(c.slotId);
        if (!p || c.h > p.h) seen.set(c.slotId, c);
      });
      return [...seen.values()].map((c) => {
        v.set(c.x, PLATE + c.h * 0.5, c.z).project(cam);
        return { slotId: c.slotId, x: ((v.x + 1) / 2) * W, y: ((1 - v.y) / 2) * H };
      });
    },
    dispose() {
      disposed = true;
      if (raf) cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      cv.removeEventListener("pointerdown", onDown);
      cv.removeEventListener("pointerleave", onLeave);
      cv.removeEventListener("pointercancel", onCancel);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach((x) => x.dispose());
      });
      halo.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      cv.remove();
      tagBox.remove();
    },
  };
}
