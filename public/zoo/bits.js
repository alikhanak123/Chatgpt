// Little things that fly: hearts, stars, confetti, drops. One small pool per scene.
import * as THREE from "three";
const tex = (w, h, f) => { const c = document.createElement("canvas"); c.width = w; c.height = h; f(c.getContext("2d")); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
let icon = null; const PARTY = ["#ff5d8f", "#ffd43b", "#4dabf7", "#51cf66", "#b197fc", "#ff922b"];
const icons = () => icon ||= {
  heart:() => tex(64, 64, x => { x.fillStyle = "#ff4f86"; x.beginPath(); x.moveTo(32, 56); x.bezierCurveTo(-8, 28, 10, 2, 32, 20); x.bezierCurveTo(54, 2, 72, 28, 32, 56); x.fill(); x.fillStyle = "#ffffff99"; x.beginPath(); x.ellipse(21, 22, 5, 7, -.6, 0, 7); x.fill(); }),
  star:() => tex(64, 64, x => { x.fillStyle = "#ffd43b"; x.strokeStyle = "#ffad1f"; x.lineWidth = 3; x.lineJoin = "round"; x.beginPath(); for (let i = 0; i < 10; i++){ const a = i / 10 * 6.283 - 1.571, r = i % 2 ? 13 : 28; x.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); } x.closePath(); x.fill(); x.stroke(); }),
  dot:() => tex(32, 32, x => { x.fillStyle = "#fff"; x.beginPath(); x.arc(16, 16, 13, 0, 7); x.fill(); }), bit:() => tex(32, 32, x => { x.fillStyle = "#fff"; x.fillRect(6, 10, 20, 12); })};
export function makeBits(scene, size = 90){
  const map = {}, get = k => map[k] ||= icons()[k](), pool = Array.from({length:size}, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({transparent:true, depthWrite:false, toneMapped:false})); s.visible = false; s.userData = {keep:true, life:0, v:new THREE.Vector3()}; scene.add(s); return s; }); let n = 0;
  return {
    burst(kind, at, count, o = {}){ for (let i = 0; i < count; i++){ const s = pool[n++ % size], d = s.userData; if (s.material.map !== get(kind)){ const had = !!s.material.map; s.material.map = get(kind); if (!had) s.material.needsUpdate = true; } s.material.color.set(o.colour || (kind === "bit" ? PARTY[i % 6] : "#ffffff")); s.position.copy(at); s.position.x += (Math.random() - .5) * (o.w ?? .3); s.position.y += (Math.random() - .5) * (o.w ?? .3) * .5;
      d.v.set((Math.random() - .5) * (o.s ?? .8), (o.up ?? .7) * (.6 + Math.random() * .8), (Math.random() - .5) * .4); d.g = o.g ?? -.1; d.life = d.max = (o.life || 1.3) * (.7 + Math.random() * .5); d.size = (o.size || .11) * (.7 + Math.random() * .6); d.r = (Math.random() - .5) * (kind === "bit" ? 14 : .8); s.material.rotation = kind === "bit" ? Math.random() * 6 : 0; s.visible = true; } },
    tick(dt){ for (const s of pool){ if (!s.visible) continue; const d = s.userData; d.life -= dt; if (d.life <= 0){ s.visible = false; continue; } d.v.y += d.g * dt; s.position.addScaledVector(d.v, dt); s.material.rotation += d.r * dt; const u = d.life / d.max; s.scale.setScalar(d.size * Math.min(1, (1 - u) * 8 + .2)); s.material.opacity = Math.min(1, u * 2.5); } }};
}
export function starSprite(){ const s = new THREE.Sprite(new THREE.SpriteMaterial({map:icons().star(), transparent:true, depthWrite:false, toneMapped:false})); s.userData.keep = true; return s; }
