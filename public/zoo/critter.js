// Sculpts an animal from soft shapes, gives it a skeleton, and covers it in real strands of fur.
import * as THREE from "three";
export const V = (x, y, z) => new THREE.Vector3(x, y, z);
const mix = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export { mix, clamp };
export const quality = {shells:1};
// ---- ready-made shapes: /zoo/mesh/<pet>.bin.gz, so a phone loads a pet instead of sculpting it. Without the file (or on an old browser) it is sculpted on the spot. ----
export const bake = {on:null, cell:1};      // tools/bake-pets.html sets bake.on to collect the shapes
const ready = new Map(); let now = "";
const KEYS = ["coat", "skin"];
export function pack(parts){                // {coat:{g, box}, skin} -> bytes
  const out = []; let size = 8; const u8 = a => new Uint8Array(a.buffer, a.byteOffset, a.byteLength), put = a => { const b = u8(a); out.push(b); size += b.length; const pad = (4 - b.length % 4) % 4; if (pad){ out.push(new Uint8Array(pad)); size += pad; } };
  for (const k of KEYS){ const p = parts[k]; if (!p){ put(new Uint32Array([0, 0])); continue; } const a = p.g.attributes, n = a.position.count, ix = p.g.index.array, [x0, y0, z0, x1, y1, z1] = p.box, lo = [x0, y0, z0], sp = [x1 - x0, y1 - y0, z1 - z0], q = (arr, T, f) => T.from(arr, f);
    put(new Uint32Array([n, ix.length])); put(q(a.position.array, Uint16Array, (v, i) => Math.round((v - lo[i % 3]) / sp[i % 3] * 65535))); put(q(a.normal.array, Int8Array, v => Math.round(v * 127))); put(q(a.color.array, Uint8Array, v => Math.round(Math.sqrt(Math.max(0, Math.min(1, v))) * 255)));
    put(q(a.skinIndex.array, Uint8Array, v => v)); put(q(a.skinWeight.array, Uint8Array, v => Math.round(v * 255))); put(new Uint8Array([a.aFur ? 1 : 0])); if (a.aFur) put(q(a.aFur.array, Int8Array, (v, i) => Math.max(-127, Math.min(127, Math.round(i % 4 === 3 ? v * 1270 : v * 60))))); put(n < 65536 ? Uint16Array.from(ix) : Uint32Array.from(ix)); }
  const all = new Uint8Array(size); new Uint32Array(all.buffer, 0, 2).set([0x54455031, 1]); let o = 8; for (const b of out){ all.set(b, o); o += b.length; } return all;
}
function unpack(buf, boxes){
  let o = 8; const take = (T, n) => { const a = new T(buf, o, n); o += a.byteLength; o += (4 - o % 4) % 4; return a; }, parts = {};
  KEYS.forEach((k, s) => { const [n, m] = take(Uint32Array, 2); if (!n) return; const P = take(Uint16Array, n * 3), N = take(Int8Array, n * 3), C = take(Uint8Array, n * 3), SI = take(Uint8Array, n * 4), W = take(Uint8Array, n * 4), has = take(Uint8Array, 1)[0], F = has ? take(Int8Array, n * 4) : null, ix = take(n < 65536 ? Uint16Array : Uint32Array, m), g = new THREE.BufferGeometry(), attr = (name, a, z) => g.setAttribute(name, new THREE.BufferAttribute(a, z));
    parts[k] = box => { const lo = box.slice(0, 3), sp = [box[3] - box[0], box[4] - box[1], box[5] - box[2]]; attr("position", Float32Array.from(P, (v, i) => v / 65535 * sp[i % 3] + lo[i % 3]), 3); attr("normal", Float32Array.from(N, v => v / 127), 3); attr("color", Float32Array.from(C, v => v * v / 65025), 3); attr("skinIndex", Uint16Array.from(SI), 4);
      const w = new Float32Array(n * 4); for (let i = 0; i < n * 4; i += 4){ const t = W[i] + W[i + 1] + W[i + 2] + W[i + 3] || 1; for (let j = 0; j < 4; j++) w[i + j] = W[i + j] / t; } attr("skinWeight", w, 4); if (F) attr("aFur", Float32Array.from(F, (v, i) => i % 4 === 3 ? v / 1270 : v / 60), 4); g.setIndex(new THREE.BufferAttribute(ix.slice(), 1)); return g; }; });
  return parts;
}
export async function fetchShape(name){
  if (ready.has(name)) return; try { const r = await fetch(`/zoo/mesh/${name}.bin.gz`); if (!r.ok) throw 0; const b = new Uint8Array(await r.arrayBuffer()), raw = b[0] === 31 && b[1] === 139 ? await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer() : b.buffer; if (new Uint32Array(raw, 0, 1)[0] !== 0x54455031) throw 0; ready.set(name, unpack(raw)); } catch { /* sculpt it instead */ }
}
export const making = name => { now = name; };
// fewer or more layers of fur, changed while running: slow phones get fewer
export function setLayers(mesh, n){ const a = mesh.geometry.attributes.aShell; if (!a) return; n = Math.max(7, Math.min(a.count, Math.round(n))); for (let i = 0; i < n; i++) a.array[i] = i / (n - 1); a.needsUpdate = true; mesh.geometry.instanceCount = n; }      // phones use fewer layers of fur
// ---- shapes ----
export const cap = (bone, a, b, ra, rb = ra, k = .04, tag = "") => ({t:0, bone, a, b, ra, rb, k, tag});
export const ell = (bone, c, r, k = .04, rot = null, tag = "") => {
  const q = rot ? new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot))).transpose().elements : null;
  return {t:1, bone, c, r, k, q, tag}; };
export const point = (s, wide = 1.3, tip = .22) => ({...s, taper:[wide, tip]});      // narrows an ear to a point
export const cut = s => ({...s, sub:true});
export const both = f => [...f(1, "L"), ...f(-1, "R")];      // left (x>0) and right
function dist(s, x, y, z){
  if (s.t === 0){
    const [ax, ay, az] = s.a, [bx, by, bz] = s.b, ux = bx - ax, uy = by - ay, uz = bz - az, px = x - ax, py = y - ay, pz = z - az;
    const h = clamp((px * ux + py * uy + pz * uz) / (ux * ux + uy * uy + uz * uz + 1e-9));
    return Math.hypot(px - h * ux, py - h * uy, pz - h * uz) - mix(s.ra, s.rb, h);
  }
  let px = x - s.c[0], py = y - s.c[1], pz = z - s.c[2]; const q = s.q;
  if (q){ const a = q[0] * px + q[3] * py + q[6] * pz, b = q[1] * px + q[4] * py + q[7] * pz, c = q[2] * px + q[5] * py + q[8] * pz; px = a; py = b; pz = c; }
  let m = 1; if (s.taper){ const w = mix(s.taper[0], s.taper[1], clamp((py / s.r[1] + 1) / 2)); px /= w; m = Math.min(1, w) * .8 + .15; }
  const [rx, ry, rz] = s.r, k0 = Math.hypot(px / rx, py / ry, pz / rz), k1 = Math.hypot(px / rx / rx, py / ry / ry, pz / rz / rz);
  return k1 < 1e-6 ? -Math.min(rx, ry, rz) : k0 * (k0 - 1) / k1 * m;
}
export function field(shapes){
  return (x, y, z) => { let d = 9;
    for (const s of shapes){ const e = dist(s, x, y, z), k = s.k;
      if (s.sub){ const h = Math.max(k - Math.abs(d + e), 0) / k; d = Math.max(d, -e) + h * h * k * .25; }
      else { const h = Math.max(k - Math.abs(d - e), 0) / k; d = Math.min(d, e) - h * h * k * .25; } }
    return d; };
}
const grad = (f, x, y, z, e = .004) => V(f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)).normalize();
export function hitSurface(f, from, dir, max = 1){          // walk along a line until it touches the body
  const p = from.clone(), d = dir.clone().normalize(); let go = 0;
  for (let i = 0; i < 90; i++){ const s = f(p.x, p.y, p.z); if (Math.abs(s) < .0006) break; p.addScaledVector(d, s * .8); go += Math.abs(s); if (go > max * 3) break; }
  return {p, n:grad(f, p.x, p.y, p.z)};
}
// surface nets: turns the soft shape into a smooth mesh
function meshField(f, box, cell){
  const [x0, y0, z0, x1, y1, z1] = box, nx = Math.ceil((x1 - x0) / cell) + 1, ny = Math.ceil((y1 - y0) / cell) + 1, nz = Math.ceil((z1 - z0) / cell) + 1;
  const g = new Float32Array(nx * ny * nz), id = (i, j, k) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k += 1) for (let j = 0; j < ny; j++) for (let i = 0; i < nx;){
    const d = f(x0 + i * cell, y0 + j * cell, z0 + k * cell), skip = Math.max(1, Math.floor((Math.abs(d) * .7) / cell - 1));   // far from the surface: jump ahead
    for (let s = 0; s < skip && i < nx; s++, i++) g[id(i, j, k)] = d; }
  const pos = [], idx = [], vid = new Int32Array(nx * ny * nz).fill(-1);
  const E = [[0,1],[0,2],[0,4],[1,3],[1,5],[2,3],[2,6],[3,7],[4,5],[4,6],[5,7],[6,7]], c = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++){
    let m = 0; for (let q = 0; q < 8; q++){ c[q] = g[id(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))]; if (c[q] < 0) m |= 1 << q; }
    if (m === 0 || m === 255) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of E){ if ((c[a] < 0) === (c[b] < 0)) continue; const t = c[a] / (c[a] - c[b]); n++;
      sx += mix(a & 1, b & 1, t); sy += mix(a >> 1 & 1, b >> 1 & 1, t); sz += mix(a >> 2, b >> 2, t); }
    vid[id(i, j, k)] = pos.length / 3; pos.push(x0 + (i + sx / n) * cell, y0 + (j + sy / n) * cell, z0 + (k + sz / n) * cell);
  }
  const quad = (a, b, c2, d, flip) => { if (a < 0 || b < 0 || c2 < 0 || d < 0) return; flip ? idx.push(a, c2, b, b, c2, d) : idx.push(a, b, c2, b, d, c2); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++){
    const s = g[id(i, j, k)] < 0;
    if (s !== g[id(i + 1, j, k)] < 0) quad(vid[id(i, j - 1, k - 1)], vid[id(i, j, k - 1)], vid[id(i, j - 1, k)], vid[id(i, j, k)], !s);
    if (s !== g[id(i, j + 1, k)] < 0) quad(vid[id(i - 1, j, k - 1)], vid[id(i, j, k - 1)], vid[id(i - 1, j, k)], vid[id(i, j, k)], s);
    if (s !== g[id(i, j, k + 1)] < 0) quad(vid[id(i - 1, j - 1, k)], vid[id(i, j - 1, k)], vid[id(i - 1, j, k)], vid[id(i, j, k)], !s);
  }
  const nor = new Float32Array(pos.length);
  for (let v = 0; v < pos.length; v += 3){
    for (let r = 0; r < 2; r++){ const n = grad(f, pos[v], pos[v + 1], pos[v + 2]), d = clamp(f(pos[v], pos[v + 1], pos[v + 2]), -cell, cell) * .85; pos[v] -= n.x * d; pos[v + 1] -= n.y * d; pos[v + 2] -= n.z * d; }
    const n = grad(f, pos[v], pos[v + 1], pos[v + 2]); nor[v] = n.x; nor[v + 1] = n.y; nor[v + 2] = n.z;
  }
  return {pos:new Float32Array(pos), nor, idx};
}
// ---- noise for markings ----
const h3 = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
export function noise(x, y, z){
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = t => t * t * (3 - 2 * t), u = f(x - i), v = f(y - j), w = f(z - k);
  const L = (a, b, t) => a + (b - a) * t;
  return L(L(L(h3(i, j, k), h3(i + 1, j, k), u), L(h3(i, j + 1, k), h3(i + 1, j + 1, k), u), v), L(L(h3(i, j, k + 1), h3(i + 1, j, k + 1), u), L(h3(i, j + 1, k + 1), h3(i + 1, j + 1, k + 1), u), v), w);
}
// ---- fur ----
const HASH = `
float fh(vec3 p){ p = fract(p * .3183099 + vec3(.71,.113,.419)); p *= 17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }`;
export function furMaterial(o){
  const m = new THREE.MeshStandardMaterial({vertexColors:true, roughness:o.rough ?? .82, metalness:0, envMapIntensity:o.env ?? .8});
  m.onBeforeCompile = s => {
    s.uniforms.uDen = {value:o.density || 105}; s.uniforms.uTime = o.time; s.uniforms.uThin = {value:o.thin ?? .62};
    s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>
      attribute float aShell; attribute vec4 aFur; uniform float uTime; varying vec3 vRest; varying vec3 vRestN; varying float vH; varying float vLen;`)
      .replace("#include <begin_vertex>", `vec3 transformed = vec3(position); vRest = position; vRestN = normal; vH = aShell; vLen = aFur.w;
        float hh = aShell; vec3 fl = aFur.xyz + vec3(sin(uTime*1.3 + position.y*6.), 0., cos(uTime*1.1 + position.x*7.)) * .05;
        transformed += (normal * hh * (1. - .35*hh*length(fl)) + fl * hh * hh * .9) * aFur.w;`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
      uniform float uDen; uniform float uThin; varying vec3 vRest; varying vec3 vRestN; varying float vH; varying float vLen; ${HASH}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        vec3 q = vRest * uDen; q += 1.1 * sin(q.zxy * .31 + 1.7) + .7 * sin(q.yzx * .73); vec3 c = floor(q); float r1 = fh(c), r2 = fh(c + 31.7), r3 = fh(c + 57.3);
        vec3 lo = fract(q) - .5 - (vec3(r1, r2, r3) - .5) * .5; vec3 rn = normalize(vRestN); lo -= rn * dot(lo, rn);
        float clump = fh(floor(vRest * uDen * .16) + 9.1);
        float tall = mix(.35, 1., r2) * mix(.72, 1., clump);
        if (vH > .001){ if (vLen < .0016) discard; float t = vH / tall; if (t > 1. || length(lo) > uThin * pow(1. - t, .7)) discard; }
        float tone = mix(.86, 1.12, r3) * mix(.93, 1.05, clump);
        float ao = mix(.40, 1.10, pow(vH, .62)); ao = mix(1., ao, smoothstep(.003, .022, vLen));
        diffuseColor.rgb *= tone * ao;`)
      .replace("#include <opaque_fragment>", `
        float edge = pow(1. - clamp(abs(dot(normalize(vViewPosition), normal)), 0., 1.), 2.6);   // light catching the tips along the outline
        outgoingLight += diffuseColor.rgb * edge * vH * .55;
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => "fur" + (o.thin ?? .62);
  return m;
}
// ---- a patch of real grass, made with the same strands ----
export function grass(R, o = {}){
  const time = {value:0}, N = o.shells || 16, g = new THREE.CircleGeometry(R, 90, 0, Math.PI * 2), pos = [], col = [], fur = [], nor = [], idx = [], S = 70, c = new THREE.Color(), a1 = new THREE.Color(o.a || "#5d9a35"), a2 = new THREE.Color(o.b || "#a9cf5e");
  for (let j = 0; j <= S; j++) for (let i = 0; i <= S; i++){ const x = (i / S * 2 - 1) * R, z = (j / S * 2 - 1) * R, d = Math.hypot(x, z), e = sstep(R, R * .8, d), y = (o.height ? o.height(x, z) : 0); pos.push(x, y, z); nor.push(0, 1, 0); const n = noise(x * 1.7 + 9, 1, z * 1.7); c.copy(a1).lerp(a2, n * .9 + noise(x * 9, 3, z * 9) * .3); col.push(c.r, c.g, c.b);
    fur.push(.5 * (noise(x * 3, 5, z * 3) - .5) + .25, 0, .5 * (noise(x * 3, 8, z * 3) - .5) + .3, (o.len || .07) * e * (.55 + .7 * noise(x * 5, 2, z * 5)) * (d < (o.clear || 0) ? .35 : 1)); if (i < S && j < S && d < R * 1.05){ const k = j * (S + 1) + i; idx.push(k, k + S + 1, k + 1, k + 1, k + S + 1, k + S + 2); } }
  const ig = new THREE.InstancedBufferGeometry(); ig.setIndex(idx); [["position", pos, 3], ["normal", nor, 3], ["color", col, 3], ["aFur", fur, 4]].forEach(([k, a, n]) => ig.setAttribute(k, new THREE.Float32BufferAttribute(a, n))); ig.setAttribute("aShell", new THREE.InstancedBufferAttribute(new Float32Array(N).map((_, i) => i / (N - 1)), 1)); ig.instanceCount = N;
  const m = new THREE.Mesh(ig, furMaterial({time, density:o.density || 62, thin:.5, rough:.95, env:.6})); m.receiveShadow = true; m.frustumCulled = false; m.userData.time = time; return m;
}
// ---- build ----
// def: {bones:{name:[x,y,z,parent]}, coat:[shapes], skin:[shapes], box, cell, colour(p,n,near), fur(p,n,near)->[len, flowVec], shells}
export function sculpt(def){
  const time = {value:0}, group = new THREE.Group(), bones = {}, names = Object.keys(def.bones), rest = {};
  for (const n of names){ const [x, y, z, par] = def.bones[n], b = new THREE.Bone(); b.name = n; rest[n] = V(x, y, z); bones[n] = b;
    if (par){ b.position.copy(rest[n]).sub(rest[par]); bones[par].add(b); } else { b.position.copy(rest[n]); group.add(b); } }
  group.updateMatrixWorld(true);
  const skel = new THREE.Skeleton(names.map(n => bones[n])), list = names, col = new THREE.Color();
  const saved = {}, make = (shapes, colour, fur, cell, slot) => {
    const f = field(shapes), own = !bake.on && ready.get(now)?.[slot]; if (own) return {g:own(def.box), f};
    const M = meshField(f, def.box, cell), n = M.pos.length / 3, solid = shapes.filter(s => !s.sub);
    const C = new Float32Array(n * 3), F = new Float32Array(n * 4), SI = new Uint16Array(n * 4), SW = new Float32Array(n * 4), p = V(0, 0, 0), no = V(0, 0, 0), acc = new Float32Array(list.length);
    for (let v = 0; v < n; v++){
      p.fromArray(M.pos, v * 3); no.fromArray(M.nor, v * 3); acc.fill(0); let best = 9, near = null; const ds = [];
      for (const s of solid){ const d = dist(s, p.x, p.y, p.z); ds.push(d); if (d < best){ best = d; near = s; } }
      solid.forEach((s, i) => { acc[list.indexOf(s.bone)] += Math.exp(-(ds[i] - best) / (def.soft || .02)); });
      const top = [...acc.keys()].sort((a, b) => acc[b] - acc[a]).slice(0, 4), sum = top.reduce((a, b) => a + acc[b], 0);
      top.forEach((b, i) => { SI[v * 4 + i] = b; SW[v * 4 + i] = acc[b] / sum; });
      const c = colour(p, no, near); col.set(c); c.isColor ? c.toArray(C, v * 3) : col.toArray(C, v * 3);
      if (fur){ const [len, flow] = fur(p, no, near), fl = flow.clone().addScaledVector(no, -flow.dot(no)); F.set([fl.x, fl.y, fl.z, len], v * 4); }
    }
    const g = new THREE.BufferGeometry(); g.setIndex(M.idx);
    g.setAttribute("position", new THREE.BufferAttribute(M.pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(M.nor, 3)); g.setAttribute("color", new THREE.BufferAttribute(C, 3));
    g.setAttribute("skinIndex", new THREE.BufferAttribute(SI, 4)); g.setAttribute("skinWeight", new THREE.BufferAttribute(SW, 4));
    if (fur) g.setAttribute("aFur", new THREE.BufferAttribute(F, 4));
    return {g, f};
  };
  const add = (g, m, cast) => { const s = new THREE.SkinnedMesh(g, m); s.bind(skel, new THREE.Matrix4()); s.frustumCulled = false; s.castShadow = cast; s.receiveShadow = true; group.add(s); return s; };
  let skin = null, coat = null, N = 0;
  if (def.coat){
  coat = make(def.coat, def.colour, def.fur, (def.cell || .013) * bake.cell, "coat"); if (bake.on) saved.coat = {g:coat.g, box:def.box}; N = Math.max(10, Math.round((def.shells || 26) * quality.shells));
  const ig = new THREE.InstancedBufferGeometry(); ig.setIndex(coat.g.index); for (const k in coat.g.attributes) ig.setAttribute(k, coat.g.attributes[k]);
  ig.setAttribute("aShell", new THREE.InstancedBufferAttribute(new Float32Array(N).map((_, i) => i / (N - 1)), 1)); ig.instanceCount = N;
  add(ig, furMaterial({time, ...def.look}), false);
  const shade = new THREE.MeshStandardMaterial({colorWrite:false, depthWrite:false}); add(coat.g, shade, true).receiveShadow = false; }   // casts the shadow
  if (def.skin?.length){ skin = make(def.skin, def.skinColour, null, def.skinCell || .009, "skin"); if (bake.on) saved.skin = {g:skin.g, box:def.box};
    add(skin.g, new THREE.MeshPhysicalMaterial({vertexColors:true, roughness:.5, clearcoat:.25, clearcoatRoughness:.5, envMapIntensity:.8, ...def.skinLook}), true); }
  bake.on?.(saved);
  const base = {}; for (const n of names) base[n] = bones[n].position.clone();
  const pet = {group, bones, rest, surf:(coat || skin).f, time, tris:coat ? coat.g.index.count / 3 * N | 0 : skin.g.index.count / 3,
    // baby proportions: a bigger head on shorter legs
    baby(head, legs = 1, tops = ["fuL", "fuR", "huL", "huR"], legLen = .3){ if (bones.head) bones.head.scale.setScalar(head); if (legs !== 1){ tops.forEach(b => bones[b].scale.y = legs); base.root.y = -legLen * (1 - legs); bones.root.position.y = base.root.y; } return pet; },
    attach(o, bone){ o.position.sub(rest[bone]); bones[bone].add(o); return o; },       // o is placed in standing-pose coordinates
    turn(n, x = 0, y = 0, z = 0){ bones[n].rotation.set(x, y, z); }, move(n, x = 0, y = 0, z = 0){ bones[n].position.set(base[n].x + x, base[n].y + y, base[n].z + z); }};
  return pet;
}
// ---- eyes: wet, round, with a real iris and a lid that blinks ----
const irisCache = new Map();
function irisTex(o){
  const key = JSON.stringify(o); if (irisCache.has(key)) return irisCache.get(key);
  const c = document.createElement("canvas"); c.width = c.height = 512; const x = c.getContext("2d"), R = 256 * o.iris;
  x.fillStyle = o.white || "#1a100a"; x.fillRect(0, 0, 512, 512);
  const g = x.createRadialGradient(256, 256, 10, 256, 256, R); o.cols.forEach((cc, i) => g.addColorStop(i / (o.cols.length - 1), cc));
  x.fillStyle = g; x.beginPath(); x.arc(256, 256, R, 0, 7); x.fill();
  for (let i = 0; i < 260; i++){ const a = i / 260 * Math.PI * 2 + h3(i, 1, 2) * .03, r0 = R * (.3 + h3(i, 3, 1) * .2), r1 = R * (.65 + h3(i, 7, 1) * .33);
    x.globalAlpha = .10 + h3(i, 5, 5) * .22; x.strokeStyle = i % 3 ? o.dark : o.light; x.lineWidth = 1 + h3(i, 2, 9) * 2.4; x.beginPath(); x.moveTo(256 + Math.cos(a) * r0, 256 + Math.sin(a) * r0); x.lineTo(256 + Math.cos(a + .02) * r1, 256 + Math.sin(a + .02) * r1); x.stroke(); }
  x.globalAlpha = 1; const e = x.createRadialGradient(256, 256, R * .72, 256, 256, R * 1.03); e.addColorStop(0, "#0000"); e.addColorStop(.85, "#000b"); e.addColorStop(1, "#000"); x.fillStyle = e; x.beginPath(); x.arc(256, 256, R * 1.03, 0, 7); x.fill();
  x.fillStyle = "#030203"; x.beginPath(); x.ellipse(256, 256, R * o.pupil[0], R * o.pupil[1], 0, 0, 7); x.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; irisCache.set(key, t); return t;
}
export function makeEye(r, look, lidColour, open = .78){
  const geo = new THREE.SphereGeometry(r, 40, 30), p = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / r * .5 + .5, p.getZ(i) < 0 ? 0 : p.getY(i) / r * .5 + .5);
  const g = new THREE.Group(), ball = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({map:irisTex(look), roughness:.22, clearcoat:1, clearcoatRoughness:.02, envMapIntensity:1.1}));
  const glint = new THREE.Mesh(new THREE.SphereGeometry(r * .105, 14, 10), new THREE.MeshBasicMaterial({color:"#fff", toneMapped:false})); glint.position.set(r * .3, r * .42, r * .86); glint.scale.z = .3;
  const g2 = glint.clone(); g2.scale.set(.45, .45, .2); g2.position.set(-r * .34, -r * .3, r * .9); g2.material = new THREE.MeshBasicMaterial({color:"#cfe0ff", transparent:true, opacity:.55});
  const lidM = new THREE.MeshStandardMaterial({color:lidColour, roughness:.75, side:THREE.DoubleSide});
  const lid = new THREE.Mesh(new THREE.SphereGeometry(r * 1.07, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), lidM), low = lid.clone();
  g.add(ball, glint, g2, lid, low); g.userData = {lid, low, open, now:open};
  g.userData.set = o => { lid.visible = low.visible = o < .93; lid.rotation.x = mix(1.5, -1.12, o); low.rotation.x = Math.PI + mix(.05, 1.1, o); };   // 1 = wide open, 0 = shut
  g.userData.set(open); return g;
}
export function hairline(points, r0, r1, colour){          // whiskers, mouth lines
  const curve = new THREE.CatmullRomCurve3(points), n = 18, g = new THREE.TubeGeometry(curve, n, 1, 5, false), p = g.attributes.position, no = g.attributes.normal;
  for (let i = 0; i <= n; i++){ const c = curve.getPointAt(i / n), r = mix(r0, r1, i / n); for (let j = 0; j <= 5; j++){ const k = i * 6 + j; p.setXYZ(k, c.x + no.getX(k) * r, c.y + no.getY(k) * r, c.z + no.getZ(k) * r); } }
  return new THREE.Mesh(g, new THREE.MeshStandardMaterial({color:colour, roughness:.6}));
}

// skin rim around an eye, drawn as a closed almond line lying on the face
export function eyeRim(surf, c, rx, ry, slant, colour, thick = .0026){
  const pts = []; for (let i = 0; i < 28; i++){ const a = i / 28 * Math.PI * 2, x = Math.cos(a) * rx, y = Math.sin(a) * ry * (1 - .22 * Math.pow(Math.abs(Math.cos(a)), 3)), sx = c[0] < 0 ? -1 : 1;
    const h = hitSurface(surf, V(c[0] + sx * (x * Math.cos(slant) - y * Math.sin(slant)), c[1] + x * Math.sin(slant) + y * Math.cos(slant), 1), V(0, 0, -1), 2); pts.push(h.p.addScaledVector(h.n, .0012)); }
  const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 60, thick, 8, true), new THREE.MeshStandardMaterial({color:colour, roughness:.7})); return m;
}

// many tapered locks of hair in one piece: manes, forelocks, long tails. each: {pts:[Vector3...], r, c, c2}
export function locks(list){
  const pos = [], col = [], idx = [], S = 12, K = 5;
  for (const l of list){ const cv = new THREE.CatmullRomCurve3(l.pts), fr = cv.computeFrenetFrames(S), b0 = pos.length / 3, c = new THREE.Color();
    for (let i = 0; i <= S; i++){ const t = i / S, p = cv.getPointAt(t), rr = l.r * (.55 + .45 * Math.sin(Math.min(1, t * 2.2) * Math.PI / 2)) * Math.pow(1 - t, .6) + .0006; c.copy(l.c).lerp(l.c2 || l.c, t);
      for (let j = 0; j < K; j++){ const a = j / K * Math.PI * 2, q = p.clone().addScaledVector(fr.normals[i], Math.cos(a) * rr * 1.5).addScaledVector(fr.binormals[i], Math.sin(a) * rr * .8); pos.push(q.x, q.y, q.z); col.push(c.r, c.g, c.b); if (i < S){ const A = b0 + i * K + j, B = b0 + i * K + (j + 1) % K; idx.push(A, B, A + K, B, B + K, A + K); } } } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshPhysicalMaterial({vertexColors:true, roughness:.55, sheen:.6, sheenRoughness:.4, sheenColor:new THREE.Color("#fff"), envMapIntensity:.8, side:THREE.DoubleSide})); m.castShadow = m.receiveShadow = true; return m;
}

// soft fluffy balls joined together: tree tops, bushes, clouds
export function fluff(balls, o = {}){
  const pos = [], nor = [], col = [], fur = [], idx = [], A = new THREE.Color(o.a), B = new THREE.Color(o.b), c = new THREE.Color(), N = Math.max(8, Math.round((o.shells || 14) * quality.shells)), W = o.seg || 26, H = Math.round(W * .7);
  let y0 = 9, y1 = -9; balls.forEach(b => { y0 = Math.min(y0, b[1] - b[3]); y1 = Math.max(y1, b[1] + b[3]); });
  for (const [bx, by, bz, r, sy = 1] of balls){ const k0 = pos.length / 3; for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++){ const a = i / W * Math.PI * 2, b = j / H * Math.PI, n = V(Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)), q = r * (1 + (o.lump ?? .12) * (noise(n.x * 2.4 + bx * 5, n.y * 2.4 + by * 5, n.z * 2.4) - .5) * 2), x = bx + n.x * q, y = by + n.y * q * sy, z = bz + n.z * q;
      pos.push(x, y, z); nor.push(n.x, n.y, n.z); c.copy(A).lerp(B, clamp((y - y0) / (y1 - y0) * .8 + noise(x * 6, y * 6, z * 6) * .4)); col.push(c.r, c.g, c.b); fur.push(0, o.droop ?? -.35, 0, o.len || .06); if (i < W && j < H){ const k = k0 + j * (W + 1) + i; idx.push(k, k + 1, k + W + 1, k + 1, k + W + 2, k + W + 1); } } }
  const g = new THREE.InstancedBufferGeometry(); g.setIndex(idx); [["position", pos, 3], ["normal", nor, 3], ["color", col, 3], ["aFur", fur, 4]].forEach(([k, a, n]) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, n))); g.setAttribute("aShell", new THREE.InstancedBufferAttribute(new Float32Array(N).map((_, i) => i / (N - 1)), 1)); g.instanceCount = N;
  const time = {value:0}, m = new THREE.Mesh(g, furMaterial({time, density:o.density || 40, thin:o.thin || .85, rough:.95, env:o.env ?? .8})); m.frustumCulled = false; m.userData.time = time; m.receiveShadow = !!o.shade; return m;
}
