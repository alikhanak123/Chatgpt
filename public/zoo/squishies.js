// The squishies: pick one, press and hold to squish it. It slowly rises back.
import * as THREE from "three";
import { rbox } from "./world.js";
import { makeSquishy, squelch, hush, COLOURS, NAMES } from "./squish.js";
import { engine, roomLight, sunLight, addView, dropView, freeUp, phone } from "./stage.js";
import { makeBits } from "./bits.js";
import { sfx, soundOn } from "/sounds.js";
export { NAMES, COLOURS };
const V = (x, y, z) => new THREE.Vector3(x, y, z), ALL = Object.keys(NAMES);
// opts: {toy, colour, kinds:[earned kinds, shown on the shelves], onCount(n), onPick(kind)}
export function createSquishies(opts){
  const kinds = ALL.filter(k => !opts.kinds || opts.kinds.includes(k));
  const canvas = document.createElement("canvas"); canvas.setAttribute("role", "img"); canvas.setAttribute("aria-label", "Squishy. Press and hold to squish"); engine();
  const S = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, 1, .05, 60), mat = (c, o) => new THREE.MeshPhysicalMaterial({color:c, roughness:.6, clearcoat:.5, clearcoatRoughness:.3, ...o}), put = (g, m, x, y, z) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; S.add(o); return o; };
  S.environment = roomLight(); { const c = document.createElement("canvas"); c.width = 16; c.height = 512; const x = c.getContext("2d"), g = x.createLinearGradient(0, 0, 0, 512); g.addColorStop(0, "#b9e4ff"); g.addColorStop(.55, "#e9e2ff"); g.addColorStop(1, "#ffe3ee"); x.fillStyle = g; x.fillRect(0, 0, 16, 512); S.background = new THREE.CanvasTexture(c); S.background.colorSpace = THREE.SRGBColorSpace; }
  const sun = sunLight(); sun.position.set(1.8, 4.2, 3.4); sun.intensity = 1.9; S.add(sun, new THREE.HemisphereLight("#ffffff", "#ffd6e4", .4));
  put(new THREE.CylinderGeometry(1.5, 1.42, .16, 90), mat("#ffe3ee"), 0, -.106, 0); { const r = new THREE.TorusGeometry(1.5, .05, 16, 90); r.rotateX(Math.PI / 2); put(r, mat("#ff9ec4", {roughness:.4}), 0, -.07, 0); } for (const y of [.62, 1.5]) put(rbox(3.5, .07, .6, .03), mat("#ffffff"), 0, y, -2.1);
  const bits = makeBits(S, 60), shelf = new THREE.Group(); S.add(shelf); let toy = null, T = 0, drop = 0, stock = 0, count = 0; const api = {canvas, kind:opts.toy, colour:opts.colour || 0};
  api.use = (k, c = 0) => { if (!NAMES[k]) k = "dumpling"; c = COLOURS[k][c] ? c : 0; api.kind = k; api.colour = c; touch.clear(); if (toy){ S.remove(toy.group); freeUp(toy.group); } toy = makeSquishy(k, COLOURS[k][c]); S.add(toy.group); drop = 1; shelf.children.forEach(g => g.visible = g.userData.k !== k); };
  const touch = new Map(), ray = new THREE.Raycaster(), n = new THREE.Vector2(), aim = e => { const b = canvas.getBoundingClientRect(); n.set((e.clientX - b.left) / b.width * 2 - 1, -(e.clientY - b.top) / b.height * 2 + 1); ray.setFromCamera(n, cam); return b; };
  canvas.addEventListener("touchstart", e => { if (!toy) return; aim(e.changedTouches[0]); if (ray.intersectObjects(toy.parts)[0]) e.preventDefault(); }, {passive:false});   // on the squishy: squish; beside it: the page scrolls
  canvas.addEventListener("pointerdown", e => { if (!toy) return; aim(e); const h = ray.intersectObjects(toy.parts)[0], slot = [0, 1, 2].find(i => ![...touch.values()].some(q => q.slot === i));
    if (h && slot != null){ try { canvas.setPointerCapture(e.pointerId); } catch {} touch.set(e.pointerId, {x:e.clientX, y:e.clientY, slot}); const d = h.face.normal.clone().negate(); d.y = Math.min(d.y, .05); toy.press(slot, h.point.clone(), d.lerp(ray.ray.direction, .45)); hush.on = !soundOn(); squelch(false, api.kind); count++; opts.onCount?.(count); if (count % 10 === 0){ bits.burst("bit", V(0, 1.2, .3), 40, {size:.09, s:2.6, up:2, g:-2.6, life:1.7}); sfx("sparkle"); } navigator.vibrate?.(12); }
    else if (!h){ const s = shelf.children.find(g => g.visible && ray.intersectObjects(g.userData.q.parts)[0]); if (s){ api.use(s.userData.k); sfx("pop"); opts.onPick?.(api.kind); } } });
  canvas.addEventListener("pointermove", e => { const p = touch.get(e.pointerId); if (!p) return; const b = canvas.getBoundingClientRect(); toy.drag(p.slot, (e.clientX - p.x) / b.width, (e.clientY - p.y) / b.height); p.x = e.clientX; p.y = e.clientY; });
  const up = e => { const p = touch.get(e.pointerId); if (!p) return; touch.delete(e.pointerId); toy.release(p.slot); hush.on = !soundOn(); squelch(true, api.kind); }; canvas.addEventListener("pointerup", up); canvas.addEventListener("pointercancel", up);
  canvas.tabIndex = 0; const key = e => { if (e.key !== " " && e.key !== "Enter") return; e.preventDefault(); if (e.type === "keydown" && !e.repeat){ toy?.press(0, V(0, .5, .4), V(0, -.7, -.7)); squelch(false, api.kind); count++; opts.onCount?.(count); } if (e.type === "keyup"){ toy?.release(0); } }; canvas.addEventListener("keydown", key); canvas.addEventListener("keyup", key);
  const v = {canvas, scene:S, camera:cam, step(dt){ T += dt; hush.on = !soundOn(); if (!toy) return api.use(api.kind, api.colour); if (stock < kinds.length && T > .15 + stock * .05){ const k = kinds[stock], q = makeSquishy(k, COLOURS[k][0]); q.group.scale.setScalar(.44); q.group.position.set((stock % 4 - 1.5) * .78, stock < 4 ? 1.545 : .665, -2.05); q.group.userData = {k, q}; q.group.visible = k !== api.kind; shelf.add(q.group); q.tick(.001); stock++; }
    drop = Math.max(0, drop - dt * 2.4); toy.group.position.y = drop * drop * .9; toy.tick(dt); bits.tick(dt); shelf.children.forEach((g, i) => { g.rotation.y = Math.sin(T * .8 + i) * .18; }); const d = 5.3 * Math.max(1, .86 / cam.aspect); cam.position.set(.25, d * .33 + .1, d); cam.lookAt(0, .74, -.2); }, gone(){ api.disposed = true; freeUp(S); sun.shadow.map?.dispose(); }};
  addView(v); api.view = v; api.count = () => count; api.dispose = () => dropView(v); return api;
}
