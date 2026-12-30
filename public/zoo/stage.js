// One 3D engine for the whole app. Every 3D window (pet, buddy pet, level-up, squishies) is an ordinary canvas; the engine
// draws each one in turn and copies the picture over. So pop-ups open fast and a phone never holds several 3D engines at once.
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { quality } from "./critter.js";
export const phone = Math.min(screen.width, screen.height) < 600 || (navigator.hardwareConcurrency || 8) <= 4;
if (phone) quality.shells = .7;
let R = null, env = null, W = 0, H = 0, raf = 0, last = 0, slow = 0, seen = 0;
export let detail = 1;                       // 1 = full; goes down by itself on a slow phone
const views = new Set(), onDetail = new Set();
export function engine(){
  if (R) return R;
  R = new THREE.WebGLRenderer({antialias:true, powerPreference:"high-performance"});
  R.setPixelRatio(1); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; R.toneMapping = THREE.ACESFilmicToneMapping; R.autoClear = true; R.setScissorTest(true);
  const p = new THREE.PMREMGenerator(R); env = p.fromScene(new RoomEnvironment(), .04).texture; p.dispose();
  R.domElement.addEventListener("webglcontextlost", e => e.preventDefault());
  return R;
}
export const roomLight = () => env;
export function sunLight(size = phone ? 1024 : 2048){ const s = new THREE.DirectionalLight("#fff0dc", 2.3); s.castShadow = true; s.shadow.mapSize.set(size, size); Object.assign(s.shadow.camera, {left:-2.4, right:2.4, top:2.2, bottom:-1.6, near:.1, far:14}); s.shadow.normalBias = .03; s.shadow.radius = 5; return s; }
// ---- skies: top, middle, low; upper light, sun strength, ground bounce, sun position, sun colour, room light, fill ----
export const SKY = {garden:["#3d9df0", "#86cdfb", "#e2f6ff", "#e4f3ff", 2.5, "#cfe0a4", [2.6, 4, 3], "#fff1d6", 1, .62], beach:["#2f9fe8", "#7ad3f7", "#fff0d6", "#eaf7ff", 2.7, "#ffe2b0", [2.2, 4, 3], "#fff0d0", 1, .62], snow:["#6fb4ee", "#b5dcf8", "#f4faff", "#ffffff", 2.5, "#d6e6fb", [2.4, 3.6, 3], "#fff3e2", .85, 1.6],
  night:["#0f1a56", "#2a3f94", "#6a7cd0", "#a9b8ff", 1.15, "#3a4690", [-2, 4, 3], "#c3ceff", .34, .6],
  dawn:["#2f3484", "#9a78c4", "#ffc2b0", "#cdc6ff", 1.0, "#8b7fae", [-3, 1.6, 2.5], "#ffd2c2", .5, .7], sunset:["#4a3a97", "#e06f96", "#ffb469", "#ffc7b0", 1.9, "#a9748f", [3.6, 1.1, 2.2], "#ffb070", .6, .62]};
const skies = {};
export const skyPicture = k => skies[k] ||= (() => { const c = document.createElement("canvas"); c.width = k === "night" ? 1024 : 16; c.height = 1024; const x = c.getContext("2d"), g = x.createLinearGradient(0, 0, 0, 1024); SKY[k].slice(0, 3).forEach((s, i) => g.addColorStop([0, .34, .62][i], s)); x.fillStyle = g; x.fillRect(0, 0, c.width, 1024);
  if (k === "night") for (let i = 0; i < 190; i++){ x.globalAlpha = .3 + Math.random() * .7; x.fillStyle = "#fff"; x.beginPath(); x.arc(Math.random() * 1024, Math.random() * 540, .7 + Math.random() * 1.7, 0, 7); x.fill(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
// makes everything in a group answer to the room light of that sky
export function dim(group, e){ group.traverse(o => { if (o.material && !o.userData.keep) [].concat(o.material).forEach(m => { if (m.envMapIntensity == null) return; m.userData.e ??= m.envMapIntensity; m.envMapIntensity = m.userData.e * e; }); }); }
export function freeUp(o){ o.traverse(q => { if (!q.geometry) return; q.geometry.dispose(); [].concat(q.material).forEach(m => m.dispose()); if (q.skeleton) q.skeleton.dispose(); }); }

// view: {canvas, step(dt), scene, camera, gone()}; it runs while it is on the page, on screen and not behind a pop-up or a game
export function addView(v){
  const c = v.canvas; v.x2 = c.getContext("2d", {alpha:false}); v.on = true; v.off = 0;
  v.io = new IntersectionObserver(e => { v.on = e[e.length - 1].isIntersecting; if (v.on) wake(); }, {rootMargin:"60px"}); v.io.observe(c);
  v.resize = () => { const w = c.clientWidth, h = c.clientHeight; if (!w || !h) return; const d = Math.min(devicePixelRatio || 1, (phone ? 1.75 : 2) * (detail < .6 ? .7 : 1)), a = Math.round(w * d), b = Math.round(h * d); if (c.width !== a || c.height !== b){ c.width = a; c.height = b; v.camera.aspect = a / b; v.camera.updateProjectionMatrix(); } v.sized = true; };
  v.ro = new ResizeObserver(() => v.resize()); v.ro.observe(c); views.add(v); wake(); return v;
}
export function dropView(v){ if (!views.delete(v)) return; v.io.disconnect(); v.ro.disconnect(); v.gone?.(); }
export function draw(v){
  if (!v.sized) v.resize(); const w = v.canvas.width, h = v.canvas.height; if (!w || !h) return;
  if (w > W || h > H){ W = Math.max(W, w); H = Math.max(H, h); R.setSize(W, H, false); }
  const b = v.scene.background; if (b?.isTexture) b.repeat.set(Math.min(1, w / h), 1);
  R.setViewport(0, 0, w, h); R.setScissor(0, 0, w, h); R.render(v.scene, v.camera); v.x2.drawImage(R.domElement, 0, H - h, w, h, 0, 0, w, h);
}
const behind = c => document.body.classList.contains("gaming") || (document.getElementById("modal-root")?.childElementCount && !c.closest("#modal-root")) || !!document.getElementById("guide-root")?.childElementCount;
export const hold = {on:false};               // tests drive the clock themselves
export const wake = () => { if (!raf) { last = 0; raf = requestAnimationFrame(loop); } };
function loop(now){
  raf = 0; const dt = last ? Math.min(.05, (now - last) / 1000) : .016; let busy = 0; const gap = last ? now - last : 0; last = now;
  for (const v of [...views]){ if (!v.canvas.isConnected){ v.off += dt; if (v.off > 4) dropView(v); else busy ||= 1; continue; } v.off = 0; if (!v.on || document.hidden || hold.on || behind(v.canvas)) { busy ||= 1; continue; } busy = 2; v.step(dt); draw(v); }
  if (busy === 2 && gap > 0 && gap < 400){ seen++; slow += gap; if (seen >= 45){ const avg = slow / seen; seen = slow = 0; if (avg > 25 && detail > .35){ detail = Math.max(.35, detail * (avg > 40 ? .55 : .75)); onDetail.forEach(f => f(detail)); views.forEach(v => v.resize()); } } } else seen = slow = 0;
  if (!views.size) return;
  if (busy === 2) raf = requestAnimationFrame(loop); else { last = 0; setTimeout(wake, 220); raf = -1; setTimeout(() => { if (raf === -1) raf = 0; }, 200); }
}
document.addEventListener("visibilitychange", () => { if (!document.hidden) wake(); });
export const whenSlow = f => { onDetail.add(f); return () => onDetail.delete(f); };
