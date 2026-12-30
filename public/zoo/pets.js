import * as THREE from "three";
import { V, cap, ell, cut, both, sculpt, makeEye, hairline, hitSurface, eyeRim, point, locks, noise, sstep, mix, clamp } from "./critter.js";
const C = h => new THREE.Color(h), blend = (a, b, t) => a.clone().lerp(b, clamp(t));
const wave = (t, s, a) => Math.sin(t * s) * a;
// lengthwise tube with its own width / top / bottom at each step: used for bills
function loft(path, fn, seg = 40, ring = 24){
  const pos = [], idx = [], uv = [], curve = new THREE.CatmullRomCurve3(path);
  for (let i = 0; i <= seg; i++){ const t = i / seg, c = curve.getPoint(t), T = curve.getTangent(t), up = V(0, T.z, -T.y).normalize(), o = fn(t);
    for (let j = 0; j <= ring; j++){ const a = j / ring * Math.PI * 2, cx = Math.cos(a), sy = Math.sin(a), h = sy > 0 ? o.top * Math.pow(sy, o.pt || 1) : o.bot * Math.pow(-sy, o.pb || 1) * -1;
      pos.push(c.x + cx * o.w * Math.pow(Math.abs(cx), .0001), c.y + up.y * h, c.z + up.z * h); uv.push(t, j / ring); } }
  for (let i = 0; i < seg; i++) for (let j = 0; j < ring; j++){ const a = i * (ring + 1) + j, b = a + ring + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function paint(g, fn){ const p = g.attributes.position, u = g.attributes.uv, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) fn(u.getX(i), u.getY(i), p, i).toArray(c, i * 3); g.setAttribute("color", new THREE.BufferAttribute(c, 3)); return g; }

// ---------- feathers ----------
function featherTex(){
  const c = document.createElement("canvas"); c.width = 128; c.height = 512; const x = c.getContext("2d");
  const g = x.createLinearGradient(0, 0, 128, 0); g.addColorStop(0, "#c2c2c2"); g.addColorStop(.2, "#ececec"); g.addColorStop(.48, "#fff"); g.addColorStop(.54, "#e6e6e6"); g.addColorStop(.85, "#e2e2e2"); g.addColorStop(1, "#b4b4b4"); x.fillStyle = g; x.fillRect(0, 0, 128, 512);
  for (let i = -20; i < 560; i += 3){ x.strokeStyle = i % 9 ? "#00000012" : "#00000024"; x.lineWidth = 1.2; x.beginPath(); x.moveTo(64, i + 40); x.quadraticCurveTo(24, i + 18, 0, i - 14); x.moveTo(64, i + 40); x.quadraticCurveTo(104, i + 18, 128, i - 14); x.stroke(); }
  x.strokeStyle = "#ffffffcc"; x.lineWidth = 3; x.beginPath(); x.moveTo(64, 512); x.lineTo(64, 20); x.stroke();
  const e = x.createLinearGradient(0, 0, 0, 60); e.addColorStop(0, "#0003"); e.addColorStop(1, "#0000"); x.fillStyle = e; x.fillRect(0, 0, 128, 60);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
let FT = null;
// each feather: {p: root point, d: direction it lies in, n: outward, L: length, W: width, c: colour, tip: tip colour, lift}
function feathers(list){
  const pos = [], uv = [], col = [], idx = [], nor = [], S = 11;
  for (const f of list){ const base = pos.length / 3, d = f.d.clone().normalize(), n = f.n.clone().addScaledVector(d, -f.n.dot(d)).normalize(), side = d.clone().cross(n);
    for (let i = 0; i <= S; i++) for (let j = -1; j <= 1; j++){ const t = 1 - Math.pow(1 - i / S, 1.7), wd = f.W * (.45 + .55 * sstep(0, .35, t)) * Math.sqrt(Math.max(.0004, 1 - Math.pow(sstep(.62, 1, t) * .999, 2.2))), bend = f.lift * t - (f.curl || 0) * t * t, o = f.p.clone().addScaledVector(d, t * f.L).addScaledVector(side, j * wd / 2); if (f.wrap) f.wrap(o); o.addScaledVector(n, bend - Math.abs(j) * wd * .10);
      pos.push(o.x, o.y, o.z); uv.push(.5 + j * .5, t); const c = blend(f.c, f.tip || f.c, sstep(.35, .85, t)); col.push(c.r, c.g, c.b); const m = n.clone().addScaledVector(side, j * .28).addScaledVector(d, .1).normalize(); nor.push(m.x, m.y, m.z);
      if (i < S && j < 1){ const a = base + i * 3 + j + 1; idx.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  const mt = new THREE.MeshStandardMaterial({map:FT ||= featherTex(), vertexColors:true, color:new THREE.Color(1.22, 1.21, 1.18), side:THREE.DoubleSide, roughness:.8, envMapIntensity:1.3});
  mt.onBeforeCompile = q => { q.fragmentShader = q.fragmentShader.replace("#include <normal_fragment_begin>", THREE.ShaderChunk.normal_fragment_begin.replace("gl_FrontFacing ? 1.0 : - 1.0", "1.0")); };
  const m = new THREE.Mesh(g, mt); m.castShadow = m.receiveShadow = true; return m;
}

// ---------- pelican ----------
export function pelican(){
  const white = C("#fffdf8"), cream = C("#fbeccd"), blush = C("#fbe3d2"), grey = C("#dcd8d2");
  const def = {
    box:[-.34, .1, -.66, .34, 1.2, .5], cell:.0135, shells:18, soft:.03,
    bones:{root:[0, 0, 0], body:[0, .42, -.02, "root"], tail:[0, .47, -.36, "body"], neck1:[0, .56, .2, "body"], neck2:[0, .68, .305, "neck1"], neck3:[0, .88, .235, "neck2"], head:[0, 1.0, .245, "neck3"], jaw:[0, 1.0, .31, "head"],
      wingL:[.13, .58, .12, "body"], wingR:[-.13, .58, .12, "body"], legL:[.085, .3, .0, "root"], legR:[-.085, .3, .0, "root"]},
    coat:[ ell("body", [0, .455, -.06], [.195, .185, .33], .06, [-.16, 0, 0]), ell("body", [0, .47, .14], [.165, .18, .165], .09), ell("body", [0, .35, -.04], [.15, .12, .22], .08),
      ell("tail", [0, .475, -.4], [.085, .035, .12], .07, [.12, 0, 0]),
      cap("neck1", [0, .52, .19], [0, .64, .315], .11, .068, .1), cap("neck2", [0, .64, .315], [0, .79, .275], .066, .05, .05), cap("neck3", [0, .79, .275], [0, .98, .218], .05, .046, .04),
      ell("head", [0, 1.025, .258], [.052, .052, .08], .04), ell("head", [0, 1.02, .325], [.038, .033, .04], .04),
      ...both((s, k) => [ell("wing" + k, [s * .165, .5, -.1], [.05, .135, .32], .05, [-.2, s * -.06, 0]), cap("leg" + k, [s * .085, .36, .0], [s * .088, .22, .012], .066, .03, .06)]) ],
    colour(p, n){ let c = blend(white, cream, .55 * sstep(.62, .5, p.y) * sstep(-.1, .2, p.z)); c = blend(c, cream, .8 * sstep(.09, 0, p.distanceTo(V(0, .52, .29)))); c = blend(c, blush, .35 * noise(p.x * 9, p.y * 7, p.z * 5)); c = blend(c, grey, .25 * sstep(.38, .24, p.y));
      const e = Math.min(p.distanceTo(V(.05, 1.045, .305)), p.distanceTo(V(-.05, 1.045, .305))); return blend(c, C("#f0b7a0"), sstep(.05, .032, e) * .95 + sstep(.33, .36, p.z) * sstep(.95, .99, p.y)); },
    fur(p, n, near){ const face = sstep(.29, .335, p.z) * sstep(.95, .99, p.y), e = Math.min(p.distanceTo(V(.05, 1.045, .305)), p.distanceTo(V(-.05, 1.045, .305)));
      let L = near.bone === "head" ? .02 : near.bone.startsWith("neck") ? .024 : .032; if (near.bone.startsWith("leg")) L = .02; if (Math.abs(p.x) > .12 && p.y > .3 && !near.bone.startsWith("leg")) L = Math.min(L, mix(.003, .03, sstep(.08, .16, p.z))); L *= mix(1, .15, sstep(.2, .1, Math.abs(p.x)) * sstep(-.2, -.3, p.z) * sstep(.45, .5, p.y)); L *= (1 - face) * sstep(.03, .05, e); return [L, V(0, near.bone.startsWith("neck") ? -1.1 : -.35, near.bone.startsWith("neck") ? -.2 : -1.25)]; },
    look:{density:84, thin:.8, rough:.9, env:1.25},
  };
  const pet = sculpt(def);
  // bill: a long upper blade with a red hook, and the big stretchy pouch underneath
  const top = loft([V(0, 1.035, .325), V(0, .985, .46), V(0, .915, .62), V(0, .852, .77), V(0, .832, .805)], t => ({w:mix(.036, .021, sstep(0, .55, t)) + .008 * Math.sin(Math.PI * clamp((t - .55) / .45)) - .018 * sstep(.93, 1, t), top:mix(.027, .008, Math.pow(t, .45)), bot:mix(.012, .006, t), pt:.75}));
  paint(top, (t, v) => { let c = blend(C("#9fb0bb"), C("#c9c3b4"), sstep(.05, .5, t)); c = blend(c, C("#e9a48e"), .55 * Math.pow(Math.abs(Math.cos(v * Math.PI * 2)), 6)); return blend(c, C("#e08a5c"), .8 * sstep(.88, .96, t)); });
  const wet = {vertexColors:true, roughness:.42, clearcoat:.45, clearcoatRoughness:.35, envMapIntensity:.9}, up = new THREE.Mesh(top, new THREE.MeshPhysicalMaterial(wet)); up.castShadow = true; pet.attach(up, "head");
  const hook = new THREE.Mesh(new THREE.SphereGeometry(.0095, 20, 14), new THREE.MeshPhysicalMaterial({color:"#d98b5c", roughness:.35, clearcoat:.6})); hook.scale.set(.8, 1.35, .8); hook.position.set(0, .824, .802); pet.attach(hook, "head");
  const pouch = loft([V(0, 1.0, .29), V(0, .965, .44), V(0, .9, .61), V(0, .84, .77), V(0, .826, .796)], t => ({w:mix(.034, .019, sstep(0, .55, t)) + .006 * Math.sin(Math.PI * clamp((t - .55) / .45)) - .012 * sstep(.95, 1, t), top:.003, bot:.012 + .088 * Math.pow(Math.sin(Math.PI * Math.pow(clamp(t * 1.02), .62)), 1.25), pb:.8}));
  { const p = pouch.attributes.position, u = pouch.attributes.uv; for (let i = 0; i < p.count; i++){ const t = u.getX(i), v = u.getY(i), low = v > .5 ? Math.sin((v - .5) * 2 * Math.PI) : 0; p.setX(i, p.getX(i) * (1 + .1 * low * Math.sin(t * 70)) ); p.setY(i, p.getY(i) + .0016 * low * Math.sin(t * 95 + v * 9)); } pouch.computeVertexNormals(); }
  paint(pouch, (t, v) => { const low = v > .5 ? Math.sin((v - .5) * 2 * Math.PI) : 0; let c = blend(C("#f2b23a"), C("#ee8f2c"), low * .75); c = blend(c, C("#f6cf7a"), .5 * sstep(.5, 1, t)); return blend(c, C("#d96f35"), .35 * Math.pow(Math.max(0, Math.sin(t * 52 + v * 3)), 8) * low); });
  const po = new THREE.Mesh(pouch, new THREE.MeshPhysicalMaterial({...wet, side:THREE.DoubleSide, roughness:.5, emissive:"#e07a10", emissiveIntensity:.07})); po.castShadow = true; po.position.set(0, 0, 0); pet.attach(po, "jaw");
  // eyes
  const eyes = both((s, k) => { const h = hitSurface(pet.surf, V(s * .2, 1.047, .312), V(-1 * s, 0, 0)), e = makeEye(.0165, {iris:.95, cols:["#5b2a14", "#8c3f1c", "#5a2412"], dark:"#2a0f06", light:"#c9743a", pupil:[.5, .5]}, "#eab39c", .86); e.position.copy(h.p).addScaledVector(V(s, 0, 0), -.006); e.rotation.y = s * 1.25; pet.attach(e, "head"); return [e]; });
  // crest at the back of the head, a soft tuft on the chest
  const cr = []; for (let i = 0; i < 26; i++){ const s = (i % 13) / 12 - .5, q = Math.floor(i / 13), h = hitSurface(pet.surf, V(s * .07, 1.045 - q * .03 + Math.cos(s * 3) * .012, .02), V(0, 0, 1)); cr.push({p:h.p.addScaledVector(h.n, -.006), d:V(s * .55, -.55 - q * .35, -1), n:V(s * .6, 1, 0), L:.1 - Math.abs(s) * .05 - q * .015, W:.014, c:white, tip:cream, lift:.004, curl:.02}); }
  pet.attach(feathers(cr), "head");
  // wings: rows of overlapping feathers, dark flight feathers at the back
  const ink = C("#3a3634"), ash = C("#8d8680");
  for (const [s, k] of [[1, "L"], [-1, "R"]]){ const list = [];
    const at = (y, z) => hitSurface(pet.surf, V(s * .5, y, z), V(-s, 0, 0)), wrap = up => o => { const h = at(o.y, o.z); if (Math.abs(pet.surf(h.p.x, h.p.y, h.p.z)) < .002 && h.p.x * s > .06) o.x = s * Math.max(s * h.p.x + up, s * o.x); };
    for (let i = 0; i < 9; i++){ const u = i / 8, h = at(.56 - u * .13, -.2 - u * .015); list.push({p:h.p.addScaledVector(h.n, .007 + (1 - u) * .007), d:V(-s * (.16 + .1 * (1 - u)), -.03 - u * .16, -1), n:V(s, .15, 0), L:.36 - u * .1, W:.062, c:blend(ash, ink, .6), tip:ink, lift:.012, curl:.01}); }
    const rows = [[-.235, 8, .2, .07, 0], [-.17, 9, .2, .07, 0], [-.1, 9, .17, .066, 1], [-.03, 9, .14, .06, 2], [.035, 9, .12, .054, 3], [.085, 9, .1, .046, 4], [.125, 7, .085, .04, 5]];
    for (const [z, n, L, W, r] of rows) for (let i = 0; i < n; i++){ const u = i / (n - 1), zz = z + (noise(i * 3.1, r * 5.3, 1) - .5) * .02 + .03 * Math.sin(u * Math.PI), h = at(.605 - u * (.215 - r * .008), zz), v = noise(i * 2.3, r * 7.7, 4); if (Math.abs(pet.surf(h.p.x, h.p.y, h.p.z)) > .003) continue;
      const c = blend(white, r < 1 ? grey : cream, r < 1 ? .55 : .3 * v); list.push({p:h.p.addScaledVector(h.n, .009 + r * .0028), d:V(-s * .1, -.12 - u * .22 + (v - .5) * .1, -1), n:h.n, L:L * (.92 + v * .16), W, wrap:wrap(.013 + r * .003), c, tip:blend(c, r < 1 ? ash : white, r < 1 ? .6 : .4), lift:.016, curl:.006}); }
    pet.attach(feathers(list), "wing" + k); }
  { const list = []; for (let i = 0; i < 9; i++){ const s = i / 4 - 1; list.push({p:V(s * .05, .488, -.42), d:V(s * .42, -.08, -1), n:V(s * .3, 1, 0), L:.17 - Math.abs(s) * .03, W:.052, c:white, tip:blend(white, grey, .6), lift:.004, curl:.012}); } pet.attach(feathers(list), "tail"); }
  // legs and webbed feet
  const footM = new THREE.MeshPhysicalMaterial({color:"#eb9a3e", roughness:.55, clearcoat:.2, side:THREE.DoubleSide});
  for (const [s, k] of [[1, "L"], [-1, "R"]]){ const g = new THREE.Group(), T = [[-.58, .125], [-.02, .155], [.52, .135]], A = V(s * .088, .125, .015);
    const web = []; const ix = []; web.push(A.x, A.y - .006, A.z - .01); const N = 24;
    for (let i = 0; i <= N; i++){ const u = i / N * 2, a0 = T[Math.min(1, u | 0)], a1 = T[Math.min(2, (u | 0) + 1)], f = u - Math.min(1, u | 0), an = mix(a0[0], a1[0], f) + s * .16, L = mix(a0[1], a1[1], f) * (1 - .1 * Math.sin(Math.PI * f)); web.push(A.x + Math.sin(an) * L, .106, A.z + Math.cos(an) * L); if (i < N) ix.push(0, i + 1, i + 2); }
    const wg = new THREE.BufferGeometry(); wg.setAttribute("position", new THREE.Float32BufferAttribute(web, 3)); wg.setIndex(ix); wg.computeVertexNormals(); const w = new THREE.Mesh(wg, footM); g.add(w);
    for (const [an0, L] of [...T, [2.7, .05]]){ const an = an0 + s * .16, e = V(A.x + Math.sin(an) * L, .107, A.z + Math.cos(an) * L); const toe = hairline([A.clone(), A.clone().lerp(e, .5).add(V(0, .004, 0)), e], .0125, .0065, "#e8923a"); g.add(toe); const cl = hairline([e, e.clone().add(V(Math.sin(an) * .012, -.004, Math.cos(an) * .012))], .005, .001, "#5a4636"); g.add(cl); }
    g.add(hairline([V(s * .087, .27, .01), V(s * .088, .2, .004), A], .022, .017, "#e8923a")); g.traverse(o => { o.castShadow = true; o.receiveShadow = true; }); pet.attach(g, "leg" + k); }
  for (const c of pet.group.children) if (c.isBone) c.position.y -= .1;
  pet.sink = .1;
  pet.pose = (t, st) => {
    const w = st.walk || 0, hp = st.happy || 0, [lx, ly] = st.look, ph = t * 5.2, br = wave(t, 1.7, 1);
    pet.move("root", 0, -.1 + hp * Math.abs(Math.sin(t * 7)) * .05, 0); pet.turn("root", 0, 0, w * Math.sin(ph) * .06);
    pet.move("body", 0, br * .003 + w * Math.abs(Math.cos(ph)) * .008, 0); pet.turn("body", -hp * .12, w * Math.sin(ph) * .05, 0);
    pet.turn("neck1", br * .012 - hp * .1 + w * Math.sin(ph * 2) * .03, lx * .15, 0); pet.turn("neck2", -br * .01, lx * .25, wave(t, .6, .02)); pet.turn("neck3", ly * .2, lx * .3, 0);
    pet.turn("head", .16 - br * .01 + ly * .3 - hp * .15 + wave(t, .47, .03), lx * .45, wave(t, .53, .05)); const clap = hp * Math.max(0, Math.sin(t * 16)) * .22 + Math.max(0, Math.sin(t * .9) - .985) * 8; pet.turn("jaw", clap, 0, 0);
    for (const [s, k] of [[1, "L"], [-1, "R"]]){ const f = hp * (.55 + Math.sin(t * 15) * .45); pet.turn("wing" + k, 0, s * -f * .35, s * f * .95 + s * br * .006); const g = Math.sin(ph + (s > 0 ? 0 : Math.PI)); pet.turn("leg" + k, -w * g * .4, 0, 0); pet.move("leg" + k, 0, w * Math.max(0, Math.cos(ph + (s > 0 ? 0 : Math.PI))) * .03, 0); }
    pet.turn("tail", wave(t, 1.1, .05), hp * Math.sin(t * 18) * .3, 0);
    const bl = (t % 4.1) < .13 ? 0 : 1; eyes.forEach(e => e.userData.set(bl * (1 - .7 * (st.tired || 0))));
  };
  return pet;
}

// ---------- four-legged friends ----------
// Shared head parts: eyes with skin rims, whiskers, nose, mouth
function face(pet, o){
  const eyes = [];
  for (const s of [1, -1]){ const h = hitSurface(pet.surf, V(s * o.eye[0], o.eye[1], 1), V(0, 0, -1), 2), e = makeEye(o.r, o.iris, o.lid, 1), deep = Math.sqrt(Math.max(0, o.r * o.r - o.ry * o.ry)) * (o.deep || .86);
    e.position.copy(h.p).addScaledVector(h.n, -deep); e.rotation.set(o.up || 0, s * (o.out || .3), 0); pet.attach(e, "head"); eyes.push(e);
    pet.attach(eyeRim(pet.surf, [s * o.eye[0], o.eye[1]], o.rx, o.ry, o.slant || 0, o.rim, o.rimT), "head"); }
  return eyes;
}
function noseMesh(w, h, d, colour){      // rounded triangle with two nostrils
  const g = new THREE.SphereGeometry(1, 36, 26), p = g.attributes.position;
  for (let i = 0; i < p.count; i++){ let x = p.getX(i), y = p.getY(i), z = p.getZ(i); x *= mix(.42, 1.05, sstep(-1, .45, y)); y = y > 0 ? y * .75 : y; const nx = Math.abs(x) - .5, ny = y + .06, dent = Math.exp(-(nx * nx * 26 + ny * ny * 34)); z -= dent * .55 * (z > 0 ? 1 : 0); z -= .16 * Math.exp(-x * x * 90) * (z > 0 && y < .2 ? 1 : 0); p.setXYZ(i, x * w, y * h, z * d); }
  g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshPhysicalMaterial({color:colour, roughness:.42, clearcoat:.5, clearcoatRoughness:.35, envMapIntensity:.9})); m.castShadow = true; return m;
}
const onFace = (pet, x, y, off = .002) => { const h = hitSurface(pet.surf, V(x, y, 1), V(0, 0, -1), 2); return h.p.addScaledVector(h.n, off); };
function whiskers(pet, o){
  for (const s of [1, -1]) for (let i = 0; i < o.n; i++){ const u = i / (o.n - 1), row = i % 3, a = onFace(pet, s * (o.x + u * .012), o.y + (row - 1) * .009, 0), L = o.L * (.75 + noise(i * 3, s, 2) * .4), up = (row - .6) * .12 + (u - .5) * .1;
    pet.attach(hairline([a, a.clone().add(V(s * L * .5, up * L * .8, L * .12)), a.clone().add(V(s * L, up * L * .9 - L * .16, -L * .04))], .0011, .0002, o.c || "#ffffff"), "head"); }
}
function legs4(o){ return both((s, k) => [
    cap("fu" + k, [s * o.fx, o.fy, o.fz], [s * o.fx, o.fy * .56, o.fz - .025], o.fr * 1.35, o.fr, .05), cap("fl" + k, [s * o.fx, o.fy * .56, o.fz - .025], [s * o.fx, .055, o.fz], o.fr, o.fr * .82, .03), ell("fl" + k, [s * o.fx, .034, o.fz + .022], [o.paw, .034, o.paw * 1.32], .025, null, "paw"),
    ...[-1, 0, 1].map(j => ell("fl" + k, [s * o.fx + j * o.paw * .56, .024, o.fz + .022 + o.paw * (1.02 - Math.abs(j) * .2)], [o.paw * .36, .023, o.paw * .42], .008, null, "paw")),
    ell("hu" + k, [s * o.hx, o.hy, o.hz + .02], [o.th[0], o.th[1], o.th[2]], .05, [.3, 0, 0]), cap("hu" + k, [s * o.hx, o.hy - .06, o.hz + .05], [s * (o.hx + .006), o.hy * .56, o.hz + .055], o.fr * 1.4, o.fr * 1.05, .05),
    cap("hl" + k, [s * (o.hx + .006), o.hy * .56, o.hz + .055], [s * (o.hx + .004), o.hy * .3, o.hz - .06], o.fr * 1.02, o.fr * .74, .03), cap("hf" + k, [s * (o.hx + .004), o.hy * .3, o.hz - .06], [s * (o.hx + .004), .05, o.hz - .03], o.fr * .76, o.fr * .72, .025), ell("hf" + k, [s * (o.hx + .004), .032, o.hz + .002], [o.paw * .95, .032, o.paw * 1.35], .025, null, "paw"),
    ...[-1, 0, 1].map(j => ell("hf" + k, [s * (o.hx + .004) + j * o.paw * .53, .023, o.hz + .002 + o.paw * (1.05 - Math.abs(j) * .2)], [o.paw * .34, .022, o.paw * .4], .008, null, "paw"))]); }
const legBones = o => Object.fromEntries(both((s, k) => [["fu" + k, [s * o.fx, o.fy, o.fz, "chest"]], ["fl" + k, [s * o.fx, o.fy * .56, o.fz - .025, "fu" + k]], ["hu" + k, [s * o.hx, o.hy, o.hz + .02, "hips"]], ["hl" + k, [s * (o.hx + .006), o.hy * .56, o.hz + .055, "hu" + k]], ["hf" + k, [s * (o.hx + .004), o.hy * .3, o.hz - .06, "hl" + k]]]));
const tailBones = pts => Object.fromEntries(pts.slice(0, -1).map((p, i) => ["t" + (i + 1), [...p, i ? "t" + i : "hips"]]));
const tailShapes = (pts, r) => pts.slice(0, -1).map((p, i) => cap("t" + (i + 1), p, pts[i + 1], mix(r[0], r[1], i / (pts.length - 1)), mix(r[0], r[1], (i + 1) / (pts.length - 1)), .03, "tail"));
function pose4(pet, eyes, o){
  pet.pose = (t, st) => {
    const w = st.walk || 0, hp = st.happy || 0, [lx, ly] = st.look, ph = t * (o.pace || 7), br = Math.sin(t * 2.1), hop = hp * Math.abs(Math.sin(t * 6.5));
    pet.move("root", 0, hop * .09 + w * Math.abs(Math.sin(ph)) * .008, 0); pet.turn("hips", br * .006 + w * Math.sin(ph) * .02, w * Math.sin(ph) * .05, w * Math.cos(ph) * .03); pet.turn("chest", -br * .012 - hop * .12, -w * Math.sin(ph) * .06, 0);
    pet.turn("neck", ly * .15 + br * .01, lx * .3, wave(t, .7, .02)); pet.turn("head", ly * .35 + wave(t, .9, .03) - hop * .1 + (o.nod || 0), lx * .5, wave(t, .43, .07) + hp * Math.sin(t * 5) * .12);
    [["L", 0], ["R", Math.PI]].forEach(([k, q], i) => { const s = i ? -1 : 1, a = Math.sin(ph + q), b = Math.sin(ph + q + Math.PI * .5 + Math.PI);
      pet.turn("fu" + k, -w * a * .42 - hop * .5, 0, 0); pet.turn("fl" + k, w * Math.max(0, Math.cos(ph + q)) * .7 + hop * .8, 0, 0);
      pet.turn("hu" + k, -w * b * .4 + hop * .35, 0, 0); pet.turn("hl" + k, w * Math.max(0, Math.cos(ph + q + Math.PI * 1.5)) * .5 + hop * .25, 0, 0); pet.turn("hf" + k, -w * Math.max(0, Math.cos(ph + q + Math.PI * 1.5)) * .5 - hop * .2, 0, 0);
      const tw = Math.max(0, Math.sin(t * .83 + i * 2.1) - .97) * 9; if (pet.bones["ear" + k]) pet.turn("ear" + k, (o.earX || 0) * hop + tw * .2 * Math.sin(t * 34), 0, s * (o.earZ || 0) * hop - s * w * (o.earZ || 0) * .15 * Math.abs(Math.sin(ph))); });
    for (let i = 1; pet.bones["t" + i]; i++) pet.turn("t" + i, wave(t - i * .4, 1.1, .05), 0, 0), pet.bones["t" + i].rotation[o.wag || "z"] = Math.sin(t * (o.wagS || 1.5) * (1 + hp * 1.6) - i * .6) * (o.wagA || .12) * (1 + hp);
    const bl = (t % 3.9) < .12 || ((t + 1.3) % 8.7) < .1 ? 0 : mix(o.open || .82, .5, hp * .6); eyes.forEach(e => e.userData.set(bl * (1 - .7 * (st.tired || 0))));
  };
}

// ---------- ginger kitten ----------
export function kitten(){
  const L = {fx:.07, fy:.3, fz:.135, fr:.036, paw:.043, hx:.082, hy:.3, hz:-.2, th:[.066, .11, .1]};
  const T = [[0, .4, -.29], [0, .45, -.39], [0, .55, -.45], [0, .67, -.45], [0, .78, -.40]], E = [.066, .668, .43];
  const cream = C("#fff3e2"), ginger = C("#eda45c"), deep = C("#c46a26"), pink = C("#eda99b"), dark = C("#5a3420");
  const def = {box:[-.27, -.01, -.56, .27, .98, .6], cell:.0115, shells:26, soft:.018,
    bones:{root:[0, 0, 0], hips:[0, .36, -.16, "root"], chest:[0, .37, .06, "hips"], neck:[0, .43, .17, "chest"], head:[0, .56, .27, "neck"], earL:[.095, .75, .28, "head"], earR:[-.095, .75, .28, "head"], ...tailBones(T), ...legBones(L)},
    coat:[ell("chest", [0, .355, .09], [.115, .125, .13], .06), ell("hips", [0, .345, -.05], [.118, .118, .17], .07), ell("hips", [0, .36, -.2], [.115, .125, .115], .06), cap("neck", [0, .41, .13], [0, .54, .26], .095, .09, .07),
      ell("head", [0, .665, .315], [.15, .128, .13], .04), ...both((s, k) => [ell("head", [s * .072, .622, .365], [.068, .06, .065], .05), ell("head", [s * .026, .6, .445], [.034, .026, .032], .018, null, "muzzle"),
        ell("ear" + k, [s * .098, .795, .275], [.056, .092, .017], .024, [-.12, s * .32, s * -.34], "ear")].map(q => q.tag === "ear" ? point(q) : q)),
      cap("head", [0, .672, .425], [0, .632, .464], .022, .02, .03, "bridge"), ell("head", [0, .574, .43], [.027, .02, .026], .02, null, "chin"),
      ...both((s, k) => [cut(point(ell("ear" + k, [s * .102, .785, .299], [.040, .068, .018], .010, [-.12, s * .32, s * -.34])))]),
      ...legs4(L), ...tailShapes(T, [.034, .026])],
    colour(p, n, near){
      const e = V(Math.abs(p.x) - E[0], (p.y - E[1]) * 1.1, 0).length();
      if (near.tag === "ear" && n.z > .1){ const d = Math.hypot((Math.abs(p.x) - .1) / .034, (p.y - .785) / .06); if (d < 1.05) return blend(pink, cream, sstep(.55, 1.05, d)); }
      const w = noise(p.x * 9, p.y * 9, p.z * 9), stripe = q => sstep(.25, .75, Math.sin(q) * .5 + .5);
      let c = blend(ginger, C("#f6bf82"), w), str = 0;
      if (near.tag === "tail") str = stripe(p.distanceTo(V(0, .4, -.29)) * 62);
      else if (near.bone === "head" || near.tag === "ear") str = p.y > .70 ? stripe(p.x * 125 + Math.PI / 2) * sstep(.70, .74, p.y) * sstep(.2, .3, p.z) * .85 : stripe((p.y - .62 - Math.abs(p.x) * .25) * 150) * sstep(.085, .12, Math.abs(p.x)) * .8;
      else if (/^[fh]/.test(near.bone) && near.bone.length === 3) str = stripe(p.y * 88 + w * 3) * .8 * sstep(.09, .14, p.y); else if (near.bone === "chest" || near.bone === "hips") str = stripe(p.z * 58 + w * 5 + Math.abs(p.x) * 8) * sstep(.27, .36, p.y);
      c = blend(c, deep, str * .8);
      let pale = Math.max(sstep(.31, .24, p.y) * (near.bone === "chest" || near.bone === "hips" ? 1 : 0), near.tag === "paw" ? 1 : 0, near.tag === "muzzle" || near.tag === "chin" ? 1 : 0, sstep(.05, .0, Math.abs(p.x)) * sstep(.13, .19, p.z) * sstep(.56, .5, p.y));
      if (near.bone === "head") pale = Math.max(pale, sstep(.625, .59, p.y) * sstep(.33, .4, p.z), .55 * sstep(.056, .042, e) * (p.z > .36 ? 1 : 0)); c = blend(c, cream, pale);
      return p.z > .37 && near.bone === "head" ? blend(c, dark, sstep(.037, .031, e)) : c; },
    fur(p, n, near){ const e = V(Math.abs(p.x) - E[0], (p.y - E[1]) * 1.1, 0).length(); let l = .032, f = V(0, -.55, -.9);
      if (near.bone === "head"){ const front = sstep(.3, .46, p.z); l = mix(.032, .010, front); f = V(p.x * 6, (p.y - .62) * 3.4, -1.1); if (p.z > .37) l *= sstep(.036, .056, e); if (p.distanceTo(V(0, .626, .478)) < .016) l = 0; }
      if (near.tag === "ear") { l = n.z > .1 && Math.hypot((Math.abs(p.x) - .1) / .034, (p.y - .785) / .06) < .9 ? .003 : .012; f = V(0, 1, -.2); }
      if (/^f[ul]|^h[lf]/.test(near.bone)){ l = near.tag === "paw" ? .010 : .018; f = V(0, -1, 0); } if (near.tag === "tail"){ l = .036; f = V(0, .7, -.5); } if (p.y < .012) l = 0; return [l, f]; },
    look:{density:205, thin:.62}};
  const pet = sculpt(def), eyes = face(pet, {eye:E, r:.040, rx:.0325, ry:.0295, out:.1, slant:.2, rim:"#4a2b1c", lid:"#e8b078", iris:{iris:.93, cols:["#e8dba6", "#c2b878", "#8a9a68", "#3f5340"], dark:"#3c4a30", light:"#f3eccb", pupil:[.60, .66]}});
  const n = noseMesh(.0145, .0125, .010, "#e58f86"); n.position.copy(onFace(pet, 0, .626, .001)); pet.attach(n, "head");
  const y0 = .607, m = both(s => [hairline([onFace(pet, 0, .616), onFace(pet, 0, y0), onFace(pet, s * .012, .596), onFace(pet, s * .027, .594), onFace(pet, s * .043, .602)], .0017, .0006, "#7a4334")]); m.forEach(x => pet.attach(x, "head"));
  whiskers(pet, {n:9, x:.024, y:.606, L:.15}); pose4(pet, eyes, {earX:-.25, wagA:.13, wag:"z", open:1}); return pet.baby(1.17, .78);
}

// ---------- the dog family: golden puppy, husky puppy, little fox ----------
function canine(K){
  const up = K.ears === "up", L = {fx:.082, fy:.3, fz:.14, fr:K.leg || .046, paw:K.paw || .052, hx:.09, hy:.3, hz:-.2, th:K.th || [.075, .115, .11]}, T = K.tail, E = K.eye || [.062, .688, .43], b = K.body || 1, mz = K.muz || 1, mw = K.mw || 1;
  const inEar = (p, n) => up && n.z > .12 ? Math.hypot((Math.abs(p.x) - K.ex) / (K.ew * .62), (p.y - K.ey + .012) / (K.eh * .68)) : 9;
  const def = {box:[-.29, -.01, K.back || -.62, .29, K.top || .92, .74], cell:.0118, shells:K.shells || 28, soft:.02,
    bones:{root:[0, 0, 0], hips:[0, .36, -.16, "root"], chest:[0, .38, .06, "hips"], neck:[0, .45, .17, "chest"], head:[0, .58, .27, "neck"], earL:[up ? K.ex * .9 : .115, .75, .3, "head"], earR:[up ? -K.ex * .9 : -.115, .75, .3, "head"], ...tailBones(T), ...legBones(L)},
    coat:[ell("chest", [0, .365, .10], [.135 * b, .145 * b, .14], .06), ell("hips", [0, .355, -.05], [.13 * b, .128 * b, .18], .07), ell("hips", [0, .365, -.2], [.125 * b, .13 * b, .12], .06), cap("neck", [0, .42, .13], [0, .57, .26], .11 * b, .1 * b, .07),
      ell("head", [0, .69, .31], [.142, .122, .135], .04), ...both((s, k) => [ell("head", [s * .062, .635, .36], [.068, .06, .07], .05), ell("head", [s * .024 * mw, .622, .43 + .065 * mz], [.036 * mw, .032 * mw, .052 * mz], .022, null, "muzzle"),
        up ? point(ell("ear" + k, [s * K.ex, K.ey, .285], [K.ew, K.eh, .018], .026, [-.1, s * .3, s * -.2], "ear"), 1.3, .2) : ell("ear" + k, [s * .150, .672, .30], [.024, .098, .058], .022, [.12, 0, s * .2], "ear")]),
      cap("head", [0, .672, .41], [0, .650, .45 + .075 * mz], .042 * mw, .031 * mw, .04, "bridge"), ell("head", [0, .585, .42 + .055 * mz], [.030 * mw, .019, .048 * mz], .018, null, "chin"), ...both(s => [ell("head", [s * .055, .735, .40], [.034, .018, .022], .03)]),
      ...(up ? both((s, k) => [cut(point(ell("ear" + k, [s * K.ex * 1.03, K.ey - .008, .309], [K.ew * .7, K.eh * .74, .017], .010, [-.1, s * .3, s * -.2]), 1.3, .2))]) : []), ...legs4(L), ...tailShapes(T, K.tr || [.034, .022])],
    colour(p, n, near){ const e = V(Math.abs(p.x) - E[0], p.y - E[1], 0).length(), w = noise(p.x * 8, p.y * 8, p.z * 8), q = inEar(p, n); if (near.tag === "ear" && q < 1.05) return blend(C("#efc0ae"), K.inner || C("#fff4e6"), sstep(.55, 1.05, q));
      const c = K.colour(p, n, near, w, e); return p.z > .37 && near.bone === "head" ? blend(c, C("#2c1a12"), sstep(.034, .028, e)) : c; },
    fur(p, n, near){ const e = V(Math.abs(p.x) - E[0], p.y - E[1], 0).length(); let l = .042, f = V(0, -.75, -.9), nz = .495 + .065 * mz;
      if (near.bone === "head"){ l = mix(.036, .010, sstep(.3, .46, p.z)); if (up) l += .016 * sstep(.08, .13, Math.abs(p.x)) * sstep(.70, .62, p.y); f = V(p.x * 5, (p.y - .64) * 3, -1.1); if (p.z > .37) l *= sstep(.028, .05, e); if (p.distanceTo(V(0, .655, nz)) < .024 * mw) l = 0; }
      if (near.tag === "ear"){ l = up ? (inEar(p, n) < .85 ? .003 : .013) : .022; f = up ? V(0, 1, -.2) : V(0, -1.2, .1); } if (near.bone === "neck" || (near.bone === "chest" && p.z > .15)){ l = .05; f = V(0, -1.1, -.2); }
      if (/^f[ul]|^h[lf]/.test(near.bone)){ l = near.tag === "paw" ? .011 : .024; f = V(0, -1, -.4); } if (near.tag === "tail"){ l = K.tl || .05; f = K.tf || V(0, .3, -1); } if (p.y < .012) l = 0; return [l, f]; },
    look:{density:190, thin:.6}};
  const pet = sculpt(def), eyes = face(pet, {eye:E, r:.0355, rx:.0285, ry:.0268, out:.08, slant:K.slant || .05, rim:"#2a1810", rimT:.003, lid:K.lid, iris:K.iris});
  const n = noseMesh(.0265 * mw, .0215 * mw, .018, "#241c1c"); n.position.copy(onFace(pet, 0, .655, -.003)); pet.attach(n, "head");
  both(s => [hairline([onFace(pet, 0, .636), onFace(pet, 0, .618), onFace(pet, s * .016 * mw, .604), onFace(pet, s * .036 * mw, .603), onFace(pet, s * .056 * mw, .614)], .0024, .0008, "#3a231a")]).forEach(x => pet.attach(x, "head"));
  whiskers(pet, {n:5, x:.034 * mw, y:.622, L:.06, c:K.wh || "#e8d4b4"}); pose4(pet, eyes, {earX:up ? -.2 : 0, earZ:up ? 0 : .5, wagA:.2, wagS:6, open:1, pace:7.5}); return pet.baby(K.head || 1.15, K.legs || .8);
}
const brown = {iris:.97, cols:["#8a5528", "#653a19", "#36190a"], dark:"#1d0d05", light:"#b57d45", pupil:[.58, .58]};
export function puppy(){
  const gold = C("#e2a95f"), light = C("#f9dfb4"), deep = C("#bd7a36");
  return canine({tail:[[0, .41, -.29], [0, .47, -.40], [0, .56, -.48], [0, .66, -.51], [0, .74, -.49]], lid:"#d9ab6d", iris:brown, colour(p, n, near, w, e){ let c = blend(gold, light, w * .3);
    if (near.tag === "ear") c = blend(deep, gold, .35 + w * .4); if (near.tag === "tail") c = blend(gold, light, sstep(.5, .72, p.y)); if (["paw", "muzzle", "chin"].includes(near.tag)) c = blend(c, light, .75);
    if (near.bone === "chest" || near.bone === "neck") c = blend(c, light, sstep(.16, .22, p.z) * .8); if (near.bone === "hips" || near.bone === "chest"){ c = blend(c, light, sstep(.28, .23, p.y)); c = blend(c, deep, .35 * sstep(.42, .5, p.y)); }
    return near.bone === "head" && p.z > .37 ? blend(c, light, .35 * sstep(.075, .045, e)) : c; }});
}
export function husky(){
  const dark = C("#4d545f"), mid = C("#8b94a0"), white = C("#fffdf8");
  return canine({ears:"up", ex:.092, ey:.815, ew:.050, eh:.082, top:1, tail:[[0, .42, -.28], [0, .53, -.36], [0, .64, -.36], [0, .71, -.28], [0, .69, -.19]], tr:[.036, .034], tl:.06, tf:V(0, .5, -.6), lid:"#e9e9e6", inner:C("#f4efe9"), wh:"#ffffff", iris:{iris:.95, cols:["#d8f0fb", "#8fcdec", "#4f97c9", "#23567f"], dark:"#2b6590", light:"#eefaff", pupil:[.44, .44]}, colour(p, n, near, w){ const ax = Math.abs(p.x); let c = blend(dark, mid, w * .55), pale = 0;
    if (near.tag === "ear") return blend(dark, C("#33383f"), .5); if (near.bone === "head" || near.tag === "muzzle"){ const line = mix(.655, .728, sstep(.014, .034, ax)) - .035 * sstep(.09, .13, ax); pale = sstep(.012, -.012, p.y - line) * sstep(.26, .33, p.z + (p.y < .64 ? .06 : 0)); }
    else if (near.tag === "tail") pale = .9 * sstep(.62, .72, p.y + (p.z > -.3 ? .06 : 0)); else if (/^(fu|fl|hl|hf)/.test(near.bone)) pale = sstep(.34, .24, p.y); else pale = Math.max(sstep(.35, .27, p.y + (w - .5) * .05), near.bone !== "hips" ? sstep(.13, .2, p.z) * sstep(.62, .56, p.y) : 0); return blend(c, white, pale); }});
}
export function fox(){
  const org = C("#ea7b2e"), deep = C("#c4551b"), white = C("#fffaf1"), sock = C("#3a2620");
  return canine({ears:"up", ex:.098, ey:.835, ew:.058, eh:.105, top:1.04, body:.88, leg:.038, paw:.043, th:[.062, .1, .1], muz:1.12, mw:.84, back:-.86, tail:[[0, .38, -.29], [0, .36, -.41], [0, .40, -.53], [0, .50, -.62], [0, .62, -.65]], tr:[.040, .058], tl:.075, tf:V(0, .5, -.7), slant:.22, lid:"#ea8a44", shells:30, wh:"#4a3a34", inner:C("#fff6ea"), iris:{iris:.96, cols:["#f3c05a", "#c9822a", "#7a4312"], dark:"#4d2809", light:"#ffdf94", pupil:[.5, .6]}, colour(p, n, near, w){ const ax = Math.abs(p.x); let c = blend(org, deep, w * .5), pale = 0;
    if (near.tag === "ear") return blend(sock, org, sstep(.86, .79, p.y)); if (near.bone === "head"){ const line = .668 - .025 * sstep(.03, .0, ax) - .012 * sstep(.09, .13, ax); pale = near.tag === "chin" ? 1 : sstep(.01, -.01, p.y - line) * sstep(.30, .36, p.z + (ax > .08 ? .05 : 0)); if (near.tag === "bridge") pale = 0; }
    else if (near.tag === "tail") pale = sstep(.50, .58, p.y); else if (/^(fu|fl|hl|hf)/.test(near.bone) && near.bone.length === 3) c = blend(c, sock, sstep(.2, .13, p.y)); else pale = Math.max(near.bone !== "hips" ? sstep(.15, .21, p.z) : 0, sstep(.28, .23, p.y)); return blend(c, white, pale); }});
}

// ---------- bunny ----------
export function bunny(){
  const E = [.092, .5, .30], grey = C("#b9a794"), tan = C("#d9c6ae"), white = C("#fffaf2"), pink = C("#efb9ad"), dark = C("#4a382c");
  const earR = s => [-.12, s * .35, s * -.13], inner = p => V((Math.abs(p.x) - .072) / .03, (p.y - .745) / .13, 0).length();
  const paws = both((s, k) => [cap("fu" + k, [s * .055, .2, .2], [s * .052, .06, .235], .042, .034, .05), ell("fu" + k, [s * .052, .032, .262], [.034, .031, .055], .02, null, "paw"), ell("hu" + k, [s * .115, .155, -.06], [.07, .125, .14], .05, [.15, 0, 0]), ell("hf" + k, [s * .125, .032, .045], [.040, .032, .125], .02, null, "paw")]);
  const def = {box:[-.25, -.01, -.4, .25, 1.0, .52], cell:.0115, shells:28, soft:.02,
    bones:{root:[0, 0, 0], hips:[0, .2, -.1, "root"], chest:[0, .24, .08, "hips"], neck:[0, .33, .16, "chest"], head:[0, .41, .2, "neck"], earL:[.055, .59, .17, "head"], earR:[-.055, .59, .17, "head"], t1:[0, .17, -.27, "hips"],
      fuL:[.055, .2, .2, "chest"], fuR:[-.055, .2, .2, "chest"], huL:[.115, .2, -.06, "hips"], huR:[-.115, .2, -.06, "hips"], hfL:[.125, .04, -.06, "huL"], hfR:[-.125, .04, -.06, "huR"]},
    coat:[ell("hips", [0, .215, -.09], [.165, .195, .19], .07), ell("chest", [0, .22, .09], [.13, .155, .14], .08), cap("neck", [0, .29, .12], [0, .41, .19], .1, .095, .08), ell("head", [0, .49, .225], [.108, .108, .125], .04),
      ...both((s, k) => [ell("head", [s * .05, .447, .275], [.055, .048, .058], .045), ell("head", [s * .018, .446, .335], [.028, .024, .026], .016, null, "muzzle"), point(ell("ear" + k, [s * .072, .735, .15], [.044, .165, .017], .03, earR(s), "ear"), 1.05, .5)]), ell("head", [0, .422, .315], [.02, .015, .02], .016, null, "chin"),
      ell("t1", [0, .17, -.295], [.055, .055, .05], .02, null, "tail"), ...both((s, k) => [cut(point(ell("ear" + k, [s * .074, .73, .172], [.031, .13, .017], .010, earR(s)), 1.05, .5))]), ...paws],
    colour(p, n, near){ const e = V(p.z - E[2], p.y - E[1], 0).length(), side = Math.abs(p.x) > .06, w = noise(p.x * 10, p.y * 10, p.z * 10); let c = blend(grey, tan, w * .9);
      if (near.tag === "ear"){ if (n.z > .15 && inner(p) < 1.05) return blend(pink, tan, sstep(.7, 1.05, inner(p))); return blend(c, grey, .4); } if (near.tag === "tail") return blend(white, grey, sstep(.18, .22, p.y) * .7);
      let pale = Math.max(near.tag === "paw" || near.tag === "muzzle" || near.tag === "chin" ? .9 : 0, sstep(.14, .06, p.y) * .7, near.bone === "chest" || near.bone === "neck" ? sstep(.15, .23, p.z) : 0); if (near.bone === "head"){ pale = Math.max(pale, sstep(.435, .41, p.y), sstep(.024, .008, Math.abs(p.x)) * sstep(.27, .3, p.z) * .8); if (side) pale = Math.max(pale, .8 * sstep(.055, .038, e)); }
      c = blend(c, white, pale); return near.bone === "head" && side ? blend(c, dark, sstep(.032, .026, e)) : c; },
    fur(p, n, near){ const e = V(p.z - E[2], p.y - E[1], 0).length(); let l = .038, f = V(0, -.5, -1); if (near.bone === "head"){ l = mix(.03, .011, sstep(.2, .33, p.z)); f = V(p.x * 4, (p.y - .45) * 3, -1.1); if (Math.abs(p.x) > .06) l *= sstep(.026, .048, e); if (p.distanceTo(V(0, .467, .358)) < .012) l = 0; }
      if (near.tag === "ear"){ l = n.z > .15 && inner(p) < .92 ? .003 : .011; f = V(0, 1, -.2); } if (near.tag === "tail"){ l = .05; f = V(0, .2, -.2); } if (near.tag === "paw") { l = .013; f = V(0, -.3, .8); } if (near.bone === "neck" || (near.bone === "chest" && p.z > .12)){ l = .046; f = V(0, -1, 0); } if (p.y < .012) l = 0; return [l, f]; },
    look:{density:205, thin:.6}};
  const pet = sculpt(def), eyes = both((s, k) => { const h = hitSurface(pet.surf, V(s * .5, E[1], E[2]), V(-s, 0, 0)), e = makeEye(.0335, {iris:.97, cols:["#5a3a22", "#3d2413", "#22120a"], dark:"#120804", light:"#8a5c36", pupil:[.66, .66]}, "#cbb69e", 1); e.position.copy(h.p).addScaledVector(h.n, -.019); e.lookAt(e.position.clone().add(h.n)); pet.attach(e, "head");
    const pts = []; for (let i = 0; i < 24; i++){ const a = i / 24 * Math.PI * 2, q = hitSurface(pet.surf, V(s * .5, E[1] + Math.sin(a) * .0255, E[2] + Math.cos(a) * .0285), V(-s, 0, 0)); pts.push(q.p.addScaledVector(q.n, .001)); } pet.attach(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 50, .0032, 8, true), new THREE.MeshPhysicalMaterial({color:"#3a2a20", roughness:.5, clearcoat:.3})), "head"); return [e]; });
  const n = noseMesh(.0115, .009, .008, "#e3a094"); n.position.copy(onFace(pet, 0, .466, .001)); pet.attach(n, "head");
  both(s => [hairline([onFace(pet, 0, .458), onFace(pet, 0, .447), onFace(pet, s * .010, .438), onFace(pet, s * .022, .437)], .0014, .0005, "#8a5a4a")]).forEach(x => pet.attach(x, "head")); whiskers(pet, {n:7, x:.02, y:.448, L:.12});
  pet.pose = (t, st) => { const w = st.walk || 0, hp = st.happy || 0, [lx, ly] = st.look, q = (t * 1.9) % 1, air = Math.max(w * (q < .55 ? Math.sin(q / .55 * Math.PI) : 0), hp * Math.abs(Math.sin(t * 6))), br = Math.sin(t * 3.2), sn = Math.sin(t * 13) * (Math.sin(t * .7) > .1 ? 1 : 0);
    pet.move("root", 0, air * .13, 0); pet.turn("root", -air * .16 + (w && q > .55 ? .05 : 0), 0, 0); pet.turn("hips", 0, 0, 0); pet.move("chest", 0, br * .0015, 0); pet.turn("chest", air * .12, 0, 0); pet.turn("neck", ly * .1, lx * .3, 0); pet.turn("head", ly * .3 + sn * .008 + wave(t, .8, .03), lx * .45, wave(t, .5, .05));
    for (const [s, k] of [[1, "L"], [-1, "R"]]){ pet.turn("ear" + k, -.05 - air * .45 + wave(t + s, .9, .06), 0, s * (-.03 + .06 * Math.sin(t * .6 + s * 2)) ); pet.turn("fu" + k, -air * .7, 0, 0); pet.turn("hu" + k, air * .55, 0, 0); pet.turn("hf" + k, air * .5, 0, 0); } pet.turn("t1", hp * Math.sin(t * 20) * .3, 0, 0);
    const bl = (t % 5.3) < .12 ? 0 : 1; eyes.forEach(e => e.userData.set(bl * (1 - .7 * (st.tired || 0)))); };
  return pet.baby(1.18);
}

// ---------- baby penguin ----------
export function penguin(){
  const grey = C("#a9b1b9"), pale = C("#e6eaee"), dark = C("#2d3138"), white = C("#fdfdfb"), E = [.074, .665, .1];
  const def = {box:[-.28, .02, -.3, .28, .86, .32], cell:.0118, shells:30, soft:.03,
    bones:{root:[0, 0, 0], body:[0, .2, 0, "root"], neck:[0, .5, .01, "body"], head:[0, .58, .02, "neck"], wingL:[.165, .47, .0, "body"], wingR:[-.165, .47, .0, "body"], legL:[.075, .12, .03, "root"], legR:[-.075, .12, .03, "root"], tail:[0, .14, -.16, "body"]},
    coat:[ell("body", [0, .28, 0], [.2, .22, .185], .08), ell("body", [0, .42, .005], [.155, .16, .145], .09), ell("neck", [0, .54, .01], [.108, .08, .1], .06), ell("head", [0, .665, .03], [.112, .105, .112], .05), ell("tail", [0, .14, -.18], [.05, .035, .06], .05),
      ...both((s, k) => [ell("wing" + k, [s * .205, .36, -.005], [.022, .15, .06], .025, [.05, 0, s * .22], "wing"), ell("leg" + k, [s * .075, .1, .03], [.055, .05, .06], .04)])],
    colour(p, n, near){ const fx = Math.abs(p.x), mask = V((fx - .062) / .066, (p.y - .652) / .072, 0).length(), w = noise(p.x * 9, p.y * 9, p.z * 9); let c = blend(grey, pale, w * .55);
      if (near.tag === "wing") return blend(C("#8f98a2"), pale, sstep(.0, .25, (n.x * Math.sign(p.x)) < 0 ? 1 : 0) * .5); if (near.bone === "body" || near.bone === "leg") c = blend(c, pale, sstep(.02, .12, p.z) * .7);
      if (near.bone === "head"){ c = blend(dark, C("#3b4048"), w); if (p.z > .0) c = blend(c, white, sstep(1.06, .9, mask)); c = blend(c, dark, sstep(.02, .006, fx) * sstep(.62, .66, p.y)); } if (near.bone === "neck") c = blend(c, blend(dark, grey, .4), sstep(.55, .6, p.y) * sstep(.08, .02, p.z)); return c; },
    fur(p, n, near){ let l = .05, f = V(0, -.75, -.1); if (near.bone === "head"){ l = .017; f = V(p.x * 3, .2, -1); l *= sstep(.018, .032, V(Math.abs(p.x) - E[0], p.y - E[1], 0).length() + (p.z < .05 ? 1 : 0)); if (p.distanceTo(V(0, .645, .15)) < .026) l = 0; } if (near.bone === "neck") l = .036; if (near.tag === "wing"){ l = .016; f = V(0, -1, 0); } return [l, f]; },
    look:{density:165, thin:.62, rough:.95, env:1}};
  const pet = sculpt(def), eyes = face(pet, {eye:E, r:.024, rx:.0195, ry:.0195, out:.75, rim:"#15161a", rimT:.0025, lid:"#e9ebee", iris:{iris:.98, cols:["#3a2618", "#22140c", "#120a06"], dark:"#080403", light:"#5c3e28", pupil:[.55, .55]}});
  const bill = loft([V(0, .648, .128), V(0, .645, .16), V(0, .636, .186), V(0, .624, .2)], t => ({w:mix(.021, .003, Math.pow(t, 1.3)), top:mix(.016, .003, t), bot:mix(.013, .003, t)}), 20, 18), bm = new THREE.Mesh(bill, new THREE.MeshPhysicalMaterial({color:"#2a2b30", roughness:.4, clearcoat:.5})); bm.castShadow = true; pet.attach(bm, "head");
  const M = "#3d3b40"; for (const [s, k] of [[1, "L"], [-1, "R"]]){ const g = new THREE.Group(), A = V(s * .078, .045, .04); for (const an0 of [-.45, 0, .42]){ const an = an0 + s * .2, e = V(A.x + Math.sin(an) * .1, .016, A.z + Math.cos(an) * .1); g.add(hairline([A, A.clone().lerp(e, .5).add(V(0, .006, 0)), e], .024, .013, M)); g.add(hairline([e, e.clone().add(V(Math.sin(an) * .022, -.008, Math.cos(an) * .022))], .008, .0015, "#18171a")); } g.traverse(o => { o.castShadow = true; }); pet.attach(g, "leg" + k); }
  pet.pose = (t, st) => { const w = st.walk || 0, hp = st.happy || 0, [lx, ly] = st.look, ph = t * 7, br = Math.sin(t * 2.2); pet.move("root", 0, hp * Math.abs(Math.sin(t * 7)) * .06, 0); pet.turn("root", 0, w * Math.sin(ph) * .1, w * Math.sin(ph) * .13 + hp * Math.sin(t * 7) * .06); pet.move("body", 0, br * .002, 0); pet.turn("body", -hp * .05, 0, 0);
    pet.turn("neck", ly * .1, lx * .35, 0); pet.turn("head", ly * .35 + wave(t, .8, .04) - hp * .1, lx * .55, wave(t, .55, .09)); for (const [s, k] of [[1, "L"], [-1, "R"]]){ pet.turn("wing" + k, 0, 0, s * (.05 + .03 * br + w * .3 + hp * (.7 + Math.sin(t * 16) * .45))); const g = Math.sin(ph + (s > 0 ? 0 : Math.PI)); pet.turn("leg" + k, -w * g * .35, 0, 0); pet.move("leg" + k, 0, w * Math.max(0, g) * .025, 0); }
    const bl = (t % 3.4) < .12 ? 0 : 1; eyes.forEach(e => e.userData.set(bl * (1 - .7 * (st.tired || 0)))); };
  return pet.baby(1.22);
}

// ---------- pony foal ----------
export function pony(){
  const bay = C("#b9723c"), deep = C("#8c4f25"), pale = C("#e9c08e"), white = C("#fff8ec"), dark = C("#4a2a18"), E = [.075, .862, .405], S = both((s, k) => [["fu" + k, [s * .075, .44, .13]], ["hu" + k, [s * .085, .46, -.24]]]);
  const def = {box:[-.24, .02, -.44, .24, 1.12, .7], cell:.0118, shells:20, soft:.022,
    bones:{root:[0, 0, 0], hips:[0, .5, -.16, "root"], chest:[0, .52, .08, "hips"], neck:[0, .6, .2, "chest"], head:[0, .83, .33, "neck"], earL:[.045, .92, .33, "head"], earR:[-.045, .92, .33, "head"], t1:[0, .58, -.35, "hips"],
      ...Object.fromEntries(both((s, k) => [["fu" + k, [s * .075, .44, .13, "chest"]], ["fl" + k, [s * .075, .25, .13, "fu" + k]], ["hu" + k, [s * .085, .46, -.24, "hips"]], ["hl" + k, [s * .09, .28, -.205, "hu" + k]], ["hf" + k, [s * .088, .1, -.25, "hl" + k]]]))},
    coat:[ell("hips", [0, .5, -.06], [.145, .15, .23], .07), ell("chest", [0, .515, .13], [.128, .15, .13], .07), ell("hips", [0, .525, -.23], [.135, .145, .13], .06), cap("neck", [0, .56, .16], [0, .81, .32], .105, .072, .08), ell("head", [0, .872, .345], [.078, .078, .088], .05), cap("head", [0, .85, .38], [0, .752, .53], .066, .046, .05), ell("head", [0, .735, .552], [.052, .046, .05], .03, null, "muzzle"),
      ...both((s, k) => [ell("head", [s * .034, .815, .385], [.05, .06, .062], .04), point(ell("ear" + k, [s * .05, .972, .325], [.027, .062, .015], .02, [-.05, s * .4, s * -.15], "ear"), 1.2, .25), cut(ell("head", [s * .024, .742, .605], [.008, .010, .012], .008)),
        cap("fu" + k, [s * .072, .46, .13], [s * .075, .25, .13], .062, .037, .06), ell("fl" + k, [s * .075, .25, .134], [.036, .042, .036], .02), cap("fl" + k, [s * .075, .24, .13], [s * .075, .085, .125], .029, .027, .02), ell("fl" + k, [s * .075, .09, .128], [.033, .032, .036], .02), ell("hu" + k, [s * .085, .44, -.22], [.07, .11, .095], .06), cap("hu" + k, [s * .088, .4, -.21], [s * .09, .28, -.205], .062, .04, .05), cap("hl" + k, [s * .09, .28, -.205], [s * .088, .1, -.25], .036, .027, .02), ell("hf" + k, [s * .088, .09, -.245], [.033, .032, .036], .02)])],
    colour(p, n, near){ const w = noise(p.x * 7, p.y * 7, p.z * 7); let c = blend(bay, pale, w * .35); if (near.tag === "ear") return n.z > .3 ? blend(C("#e8b79a"), bay, .3) : c; if (/^(fl|hl|hf)/.test(near.bone)) c = blend(c, white, sstep(.2, .15, p.y)); else c = blend(c, deep, .35 * sstep(.58, .66, p.y) * (near.bone === "hips" || near.bone === "chest" ? 1 : 0)); if (near.bone === "hips" || near.bone === "chest") c = blend(c, pale, sstep(.42, .36, p.y) * .7);
      if (near.bone === "head"){ const ax = Math.abs(p.x); c = blend(c, white, sstep(.026, .014, ax - .006 * Math.sin(p.y * 40)) * (n.z > .1 && p.y > .765 ? 1 : 0)); if (near.tag === "muzzle") c = blend(c, C("#e0b9a4"), .75); if (Math.hypot(ax - .024, p.y - .742) < .013 && p.z > .58) c = C("#6a4034"); const e = Math.hypot(p.z - E[2], p.y - E[1]); if (ax > .045) c = blend(c, dark, sstep(.034, .027, e)); } return c; },
    fur(p, n, near){ let l = .018, f = V(0, -.6, -.8); if (near.bone === "head"){ l = .009; const e = Math.hypot(p.z - E[2], p.y - E[1]); if (Math.abs(p.x) > .045) l *= sstep(.026, .042, e); if (near.tag === "muzzle") l = .004; } if (near.tag === "ear") l = .007; if (/^(fl|hl|hf)/.test(near.bone)){ l = p.y < .13 ? .028 : .010; f = V(0, -1, 0); } if (p.y < .05) l = 0; return [l, f]; },
    look:{density:200, thin:.62}};
  const pet = sculpt(def), eyes = sideEyes(pet, E, .034, [.029, .0265], "#c28a58", "#2b1710", {iris:.98, cols:["#6b4022", "#452510", "#241006"], dark:"#120703", light:"#96623a", pupil:[.66, .56]});
  const hoof = C("#6d5a4c"); for (const [s, k, x, z] of [[1, "flL", .075, .134], [-1, "flR", .075, .134], [1, "hfL", .088, -.24], [-1, "hfR", .088, -.24]]){ const h = new THREE.Mesh(new THREE.CylinderGeometry(.032, .042, .058, 28), new THREE.MeshPhysicalMaterial({color:hoof, roughness:.4, clearcoat:.4})); h.position.set(s * x, .03, z); h.castShadow = true; pet.attach(h, k); }
  both(s => [hairline([onFace(pet, 0, .712), onFace(pet, s * .02, .708), onFace(pet, s * .042, .718)], .0018, .0006, "#7b4a3a")]).forEach(x => pet.attach(x, "head"));
  // mane, forelock and tail
  const m1 = C("#fff0d2"), m2 = C("#e9c990"), rnd = i => noise(i * 3.7, i * 1.3, 2), mane = [], fore = [], tail = [];
  for (let i = 0; i < 120; i++){ const t = i / 120, y = mix(.92, .62, t), z = mix(.285, .085, t) - .01, s = i % 3 ? 1 : -1, q = rnd(i), L = .15 + q * .07; mane.push({pts:[V(s * .004, y, z + .02), V(s * (.045 + q * .02), y + .012, z), V(s * (.095 + q * .015), y - L * .45, z + .015 + q * .02), V(s * (.10 + q * .025), y - L, z + .03 * q)], r:.0085 + q * .004, c:blend(m1, m2, rnd(i + 50)), c2:m1}); }
  for (let i = 0; i < 26; i++){ const u = i / 25 - .5, q = rnd(i + 9); fore.push({pts:[V(u * .05, .945, .335), V(u * .07, .962, .39), V(u * .085 + .01, .915, .437), V(u * .10 + .02, .868 - q * .03, .447)], r:.0075, c:blend(m1, m2, q), c2:m1}); }
  for (let i = 0; i < 70; i++){ const a = i * 2.4, q = rnd(i + 30), rr = .026 * Math.sqrt(i / 70); tail.push({pts:[V(Math.cos(a) * rr * .6, .585 + Math.sin(a) * rr * .5, -.345), V(Math.cos(a) * rr * 1.3, .57 + Math.sin(a) * rr, -.42), V(Math.cos(a) * rr * 2.4, .42, -.455 + Math.sin(a) * rr * 1.6), V(Math.cos(a) * rr * 2, .2 + q * .08, -.43 + Math.sin(a) * rr * 1.5)], r:.0095, c:blend(m1, m2, q), c2:m1}); }
  pet.attach(locks(mane.slice(0, 40).concat(fore)), "head"); pet.attach(locks(mane.slice(40)), "neck"); pet.attach(locks(tail), "t1");
  pose4(pet, eyes, {earX:-.3, wagA:.16, wagS:2, open:1, pace:7}); return pet.baby(1.22, .8, ["fuL", "fuR", "huL", "huR"], .44);
}
// eyes on the sides of the head (pony, parrot)
function sideEyes(pet, E, r, ring, lid, rim, look){
  return both(s => { const h = hitSurface(pet.surf, V(s * .5, E[1], E[2]), V(-s, 0, 0)), e = makeEye(r, look, lid, 1), rr = Math.min(...ring); e.position.copy(h.p).addScaledVector(h.n, -Math.sqrt(Math.max(0, r * r - rr * rr)) * .85); e.lookAt(e.position.clone().add(V(h.n.x, h.n.y * .5, h.n.z + .25))); pet.attach(e, "head");
    const pts = []; for (let i = 0; i < 24; i++){ const a = i / 24 * Math.PI * 2, q = hitSurface(pet.surf, V(s * .5, E[1] + Math.sin(a) * ring[1], E[2] + Math.cos(a) * ring[0]), V(-s, 0, 0)); pts.push(q.p.addScaledVector(q.n, .001)); } pet.attach(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 50, .0032, 8, true), new THREE.MeshStandardMaterial({color:rim, roughness:.6})), "head"); return [e]; });
}

// ---------- parrot ----------
export function parrot(){
  const red = C("#e8322b"), deep = C("#b81d1e"), white = C("#fff9f2"), yel = C("#ffc926"), blue = C("#1f6fe0"), navy = C("#173c9c"), green = C("#3faa4a"), E = [.088, .69, .125];
  const def = {box:[-.24, .04, -.3, .24, .86, .26], cell:.0115, shells:18, soft:.025,
    bones:{root:[0, 0, 0], body:[0, .22, 0, "root"], neck:[0, .5, .04, "body"], head:[0, .58, .05, "neck"], jaw:[0, .645, .16, "head"], tail:[0, .22, -.11, "body"], wingL:[.1, .53, .02, "body"], wingR:[-.1, .53, .02, "body"], legL:[.055, .16, .03, "root"], legR:[-.055, .16, .03, "root"]},
    coat:[ell("body", [0, .30, -.02], [.125, .15, .13], .07, [-.3, 0, 0]), ell("body", [0, .43, .035], [.122, .14, .12], .08), ell("neck", [0, .55, .05], [.1, .08, .1], .06), ell("head", [0, .675, .065], [.108, .105, .112], .05), ell("tail", [0, .2, -.13], [.06, .045, .07], .05), ...both((s, k) => [ell("wing" + k, [s * .118, .40, -.03], [.028, .15, .1], .035, [-.25, 0, s * -.05], "wing"), ell("leg" + k, [s * .055, .16, .03], [.045, .055, .05], .04)])],
    colour(p, n, near){ const w = noise(p.x * 10, p.y * 10, p.z * 10), f = V(0, (p.y - .672) / .06, (p.z - .125) / .062).length(); let c = blend(red, deep, w * .45); if (near.bone === "head" && Math.abs(p.x) > .035) c = blend(c, white, sstep(1.1, .9, f)); if (near.bone === "tail") c = blend(c, blue, .4); return c; },
    fur(p, n, near){ let l = .026, f = V(0, -1.2, -.25); if (near.bone === "head"){ const q = Math.hypot((p.y - .672) / .06, (p.z - .125) / .062); l = .015 * (Math.abs(p.x) > .035 ? sstep(.95, 1.2, q) : 1) + .0024; f = V(0, -.4, -1); if (p.z > .15 && Math.abs(p.x) < .045 && Math.abs(p.y - .67) < .055) l = 0; } if (Math.abs(p.x) > .09 && p.y < .56 && p.z < .06) l = .003; return [l, f]; },
    look:{density:92, thin:.8, rough:.8, env:1}};
  const pet = sculpt(def), eyes = sideEyes(pet, E, .023, [.0185, .0185], "#fff3ea", "#3a3034", {iris:.9, white:"#f7efd8", cols:["#fff2b8", "#f4d66a", "#c99a2e"], dark:"#8a6417", light:"#fffbe0", pupil:[.62, .62]});
  const up = loft([V(0, .695, .135), V(0, .704, .178), V(0, .682, .213), V(0, .640, .221), V(0, .606, .206)], t => ({w:.043 * Math.pow(1 - t, .55) + .003, top:.024 * (1 - t) + .004, bot:.036 * (1 - t) + .004}), 30, 24); paint(up, (t, v) => blend(blend(C("#fff0d8"), C("#f0d0a8"), t), C("#2b2728"), sstep(.62, .85, t) + .0));
  const um = new THREE.Mesh(up, new THREE.MeshPhysicalMaterial({vertexColors:true, roughness:.3, clearcoat:.7, clearcoatRoughness:.2})); um.castShadow = true; pet.attach(um, "head");
  const lo = loft([V(0, .650, .135), V(0, .628, .168), V(0, .622, .192)], t => ({w:.034 * (1 - t * .6), top:.012, bot:.022 * (1 - t * .6)}), 16, 18), lm = new THREE.Mesh(lo, new THREE.MeshPhysicalMaterial({color:"#2b2728", roughness:.35, clearcoat:.6})); pet.attach(lm, "jaw");
  for (const [s, k] of [[1, "L"], [-1, "R"]]){ const list = [], at = (y, z) => hitSurface(pet.surf, V(s * .5, y, z), V(-s, 0, 0));      // red, then gold, then blue
    const rows = [[.40, 8, .25, .05, blue, navy], [.435, 8, .19, .05, blue, navy], [.465, 8, .13, .046, yel, green], [.50, 8, .10, .042, yel, yel], [.535, 7, .085, .038, red, red], [.565, 6, .075, .034, red, deep]];
    rows.forEach(([y, n, L, W, c, tip], r) => { for (let i = 0; i < n; i++){ const u = i / (n - 1), z = mix(.075, -.105, u) - (.53 - y) * .25, h = at(y - .02 * Math.abs(u - .4), z), v = noise(i * 2.1, r * 5.1, 7); if (Math.abs(pet.surf(h.p.x, h.p.y, h.p.z)) > .003) continue; list.push({p:h.p.addScaledVector(h.n, .008 + r * .0028), d:V(-s * .06, -1, -.42 - u * .5), n:V(s, .1, 0), L:L * (.85 + u * .3 + v * .08), W, c:blend(c, tip, v * .15), tip, lift:.012, curl:.004}); } }); pet.attach(feathers(list), "wing" + k); }
  { const list = []; for (let i = 0; i < 9; i++){ const s = i / 4 - 1; list.push({p:V(s * .03, .215, -.15), d:V(s * .13, -.32, -1), n:V(s * .3, 1, -.2), L:.36 - Math.abs(s) * .14, W:.042, c:Math.abs(s) > .6 ? blue : red, tip:Math.abs(s) > .6 ? navy : blend(red, blue, .5), lift:.0, curl:-.02 + Math.abs(s) * .012}); } pet.attach(feathers(list), "tail"); }
  for (const [s, k] of [[1, "L"], [-1, "R"]]){ const g = new THREE.Group(), A = V(s * .057, .045, .035); g.add(hairline([V(s * .056, .14, .03), A], .017, .015, "#6b6468")); for (const [an0, L] of [[-.3, .075], [.32, .075], [2.7, .05], [3.5, .05]]){ const an = an0 + s * .1, e = V(A.x + Math.sin(an) * L, .012, A.z + Math.cos(an) * L); g.add(hairline([A, A.clone().lerp(e, .5).add(V(0, .004, 0)), e], .014, .010, "#6b6468"), hairline([e, e.clone().add(V(Math.sin(an) * .02, -.004, Math.cos(an) * .02))], .007, .001, "#26221f")); } g.traverse(o => { o.castShadow = true; }); pet.attach(g, "leg" + k); }
  pet.pose = (t, st) => { const w = st.walk || 0, hp = st.happy || 0, [lx, ly] = st.look, ph = t * 7, br = Math.sin(t * 2.4), bob = Math.sin(t * 1.1) > .55 ? Math.abs(Math.sin(t * 6)) : 0; pet.move("root", 0, hp * Math.abs(Math.sin(t * 7)) * .07, 0); pet.turn("root", 0, w * Math.sin(ph) * .08, w * Math.sin(ph) * .12); pet.move("body", 0, br * .002, 0); pet.turn("body", -hp * .1 + bob * .05, 0, 0); pet.turn("neck", ly * .15 + bob * .12, lx * .35, 0); pet.turn("head", ly * .4 + bob * .15 - hp * .1, lx * .6, wave(t, .6, .2)); pet.turn("jaw", hp * Math.max(0, Math.sin(t * 14)) * .4, 0, 0);
    for (const [s, k] of [[1, "L"], [-1, "R"]]){ pet.turn("wing" + k, 0, 0, s * (hp * (.75 + Math.sin(t * 20) * .6) + .01 * br)); const g = Math.sin(ph + (s > 0 ? 0 : Math.PI)); pet.turn("leg" + k, -w * g * .4, 0, 0); pet.move("leg" + k, 0, w * Math.max(0, g) * .025, 0); } pet.turn("tail", wave(t, 1.3, .05) - hp * .15, wave(t, .9, .05), 0); const bl = (t % 3.8) < .12 ? 0 : 1; eyes.forEach(e => e.userData.set(bl * (1 - .7 * (st.tired || 0)))); };
  return pet.baby(1.18);
}

// ---------- tree frog ----------
export function frog(){
  const g1 = C("#6cc93a"), g2 = C("#3f9c2a"), belly = C("#fdf6d2"), orange = C("#ff9a3c");
  const limb = both((s, k) => [cap("fu" + k, [s * .11, .19, .1], [s * .175, .10, .12], .036, .027, .03), cap("fu" + k, [s * .175, .10, .12], [s * .155, .022, .19], .026, .019, .02), ...[-.75, -.2, .35, .9].flatMap(a => { const x = s * .155 + Math.sin(a + s * .15) * .062, z = .19 + Math.cos(a + s * .15) * .062; return [cap("fu" + k, [s * .155, .018, .19], [x, .012, z], .011, .009, .012, "toe"), ell("fu" + k, [x, .013, z], [.017, .012, .017], .010, null, "toe")]; }),
    cap("hu" + k, [s * .12, .13, -.13], [s * .235, .165, .02], .070, .052, .04), cap("hu" + k, [s * .235, .165, .02], [s * .205, .045, -.13], .046, .030, .02), cap("hu" + k, [s * .205, .032, -.13], [s * .245, .018, .06], .025, .017, .02), ...[-.5, 0, .5].flatMap(a => { const x = s * .245 + Math.sin(a + s * .25) * .085, z = .06 + Math.cos(a + s * .25) * .085; return [cap("hu" + k, [s * .245, .016, .05], [x, .012, z], .012, .009, .014, "toe"), ell("hu" + k, [x, .013, z], [.018, .012, .018], .010, null, "toe")]; })]);
  const def = {box:[-.38, -.005, -.3, .38, .46, .32], soft:.018, skinCell:.0088, skinLook:{roughness:.34, clearcoat:.75, clearcoatRoughness:.22, envMapIntensity:.8},
    bones:{root:[0, 0, 0], body:[0, .12, -.08, "root"], head:[0, .25, .06, "body"], fuL:[.11, .19, .1, "root"], fuR:[-.11, .19, .1, "root"], huL:[.12, .13, -.13, "root"], huR:[-.12, .13, -.13, "root"]},
    skin:[ell("body", [0, .19, -.05], [.155, .125, .2], .06, [-.42, 0, 0]), ell("head", [0, .275, .115], [.152, .088, .125], .05), ell("body", [0, .185, .11], [.115, .085, .1], .06), ...both(s => [ell("head", [s * .092, .35, .115], [.054, .054, .054], .03)]), ...limb],
    skinColour(p, n, near){ const w = noise(p.x * 14, p.y * 14, p.z * 14), sp = noise(p.x * 38, p.y * 38, p.z * 38); let c = blend(g1, g2, w * .55); c = blend(c, C("#a6e05a"), .5 * sstep(.62, .78, sp)); if (near.tag === "toe") return blend(orange, C("#ffc07a"), w); if (near.bone === "head") return blend(c, belly, sstep(.252, .236, p.y)); if (near.bone === "body") return blend(c, belly, sstep(.2, .15, p.y) + sstep(-.1, -.5, n.y)); return blend(c, belly, sstep(-.35, -.8, n.y) * .7); }};
  const pet = sculpt(def), eyes = both(s => { const e = makeEye(.050, {iris:.94, cols:["#ffe27a", "#f0a92c", "#b8641a"], dark:"#7a3d0c", light:"#fff3b0", pupil:[.70, .60]}, "#5db532", 1); e.position.set(s * .100, .362, .132); e.rotation.set(-.12, s * .5, 0); pet.attach(e, "head"); return [e]; });
  { const pts = []; for (let i = 0; i <= 26; i++){ const a = (i / 26 - .5) * 2.75, y = .246 + .030 * Math.pow(Math.abs(a) / 1.37, 2.2), h = hitSurface(pet.surf, V(Math.sin(a) * .5, y, .08 + Math.cos(a) * .5), V(-Math.sin(a), 0, -Math.cos(a))); pts.push(h.p.addScaledVector(h.n, .0004)); } pet.attach(hairline(pts, .0034, .0034, "#2c5a1c"), "head"); }
  both(s => { const h = onFace(pet, s * .02, .305, .0005), m = new THREE.Mesh(new THREE.SphereGeometry(.0045, 12, 8), new THREE.MeshStandardMaterial({color:"#2c5a1c"})); m.position.copy(h); return [m]; }).forEach(m => pet.attach(m, "head")); both(s => { const h = onFace(pet, s * .105, .268, .000), m = new THREE.Mesh(new THREE.SphereGeometry(.02, 18, 12), new THREE.MeshStandardMaterial({color:"#ff9c8a", transparent:true, opacity:.55, roughness:.8})); m.scale.set(1, .65, .25); m.position.copy(h); m.rotation.y = s * .8; return [m]; }).forEach(m => pet.attach(m, "head"));
  pet.pose = (t, st) => { const w = st.walk || 0, hp = st.happy || 0, [lx, ly] = st.look, q = (t * 1.7) % 1, air = Math.max(w * (q < .5 ? Math.sin(q / .5 * Math.PI) : 0), hp * Math.abs(Math.sin(t * 5.5))), br = Math.sin(t * 5), gulp = Math.max(0, Math.sin(t * .8) - .8) * 5; pet.move("root", 0, air * .24, 0); pet.turn("root", -air * .22, 0, 0); pet.bones.body.scale.set(1 + br * .008, 1 + br * .012, 1 + br * .008); pet.turn("head", ly * .25 - air * .1, lx * .35, wave(t, .7, .05)); pet.bones.head.scale.set(1 + gulp * .015, 1 - gulp * .02, 1 + gulp * .01);
    for (const k of ["L", "R"]){ pet.turn("hu" + k, air * .75, 0, 0); pet.turn("fu" + k, air * -.5, 0, 0); } const bl = (t % 4.6) < .16 ? 0 : 1; eyes.forEach(e => e.userData.set(bl * (1 - .7 * (st.tired || 0)))); };
  pet.group.scale.setScalar(1.25); pet.size = 1.25; return pet;
}

// ---------- sunflower friend ----------
export function plant(level = 10){
  const group = new THREE.Group(), time = {value:0}, stem = new THREE.Group(), head = new THREE.Group(), M = (g, o, par = group) => { const m = new THREE.Mesh(g, new THREE.MeshPhysicalMaterial({roughness:.6, envMapIntensity:.8, ...o})); m.castShadow = m.receiveShadow = true; par.add(m); return m; };
  M(new THREE.LatheGeometry([[0, .0], [.15, 0], [.16, .01], [.205, .22], [.225, .225], [.23, .285], [.215, .295], [.195, .285], [.19, .245], [0, .245]].map(a => new THREE.Vector2(...a)), 60), {color:"#ff8f6b", roughness:.35, clearcoat:.6});
  const soil = new THREE.SphereGeometry(.19, 40, 14, 0, 7, 0, Math.PI / 2); soil.scale(1, .16, 1); M(soil, {color:"#5b3a26", roughness:1}).position.y = .245;
  [[-.066, 1], [.066, 1]].forEach(([x]) => { const e = makeEye(.026, {iris:.99, cols:["#3a2618", "#1c100a", "#120a06"], dark:"#080403", light:"#4c3220", pupil:[.7, .7]}, "#ff8f6b", 1); e.position.set(x, .135, .166); group.add(e); (group.userData.eyes ||= []).push(e); }); { const p = []; for (let i = 0; i <= 12; i++){ const u = i / 6 - 1; p.push(V(u * .036, .098 - (1 - u * u) * .016, .1835 - .004 * u * u)); } group.add(hairline(p, .0036, .0036, "#6b2f1f")); } for (const s of [1, -1]){ const k = M(new THREE.SphereGeometry(.02, 16, 10), {color:"#ff6a5e", transparent:true, opacity:.6}); k.scale.set(1.2, .7, .3); k.position.set(s * .108, .1, .152); }
  stem.position.y = .26; group.add(stem); const st = hairline([V(0, 0, 0), V(.02, .16, .0), V(-.01, .32, .01), V(0, .47, .03)], .022, .017, "#5aa83a"); st.castShadow = true; stem.add(st);
  const leaf = [[1, .14, .5], [-1, .22, .4], [1, .31, .3]].map(([s, y, sz], i) => { const g = new THREE.Group(); g.position.set(0, y, 0); const f = feathers([{p:V(0, 0, 0), d:V(s, .35, .3), n:V(-s * .3, 1, .1), L:sz * .5, W:sz * .3, c:C("#4fae3c"), tip:C("#8fd65a"), lift:.03, curl:.06}]); g.add(f); g.userData.s = s; stem.add(g); return g; });
  head.position.set(0, .49, .03); head.rotation.x = .12; stem.add(head); const bloom = () => { const pet = [], head = new THREE.Group(); for (let r = 0; r < 3; r++) for (let i = 0; i < 17; i++){ const a = (i + r * .33) / 17 * Math.PI * 2, d = V(Math.cos(a), Math.sin(a), .22 * r - .1); pet.push({p:V(Math.cos(a) * .085, Math.sin(a) * .085, -.012 + r * .010), d, n:V(0, 0, 1), L:.15 - r * .018, W:.056, c:C("#ff9f1c"), tip:C("#ffd935"), lift:.02, curl:.03}); } head.add(feathers(pet));
  const disk = new THREE.SphereGeometry(.105, 48, 24); disk.scale(1, 1, .42); M(disk, {color:"#6b3f1d", roughness:.9}, head); const seeds = new THREE.InstancedMesh(new THREE.SphereGeometry(.0062, 8, 6), new THREE.MeshStandardMaterial({roughness:.7}), 260), m4 = new THREE.Matrix4(); for (let i = 0; i < 260; i++){ const rr = .1 * Math.sqrt(i / 260), a = i * 2.39996; m4.makeTranslation(Math.cos(a) * rr, Math.sin(a) * rr, .044 * Math.sqrt(Math.max(0, 1 - Math.pow(rr / .105, 2))) + .001); seeds.setMatrixAt(i, m4); seeds.setColorAt(i, blend(C("#c98a3a"), C("#4a2a12"), i / 260 > .45 ? .15 + (i % 3) * .1 : .8)); } head.add(seeds); return head; }; head.add(bloom());
  stem.scale.setScalar(Math.min(1.05, .62 + level * .045)); [[4, .15, .20, .5], [7, -.17, .29, .46], [9, .13, .40, .4]].forEach(([need, x, y, k]) => { if (level < need) return; const f = bloom(); f.scale.setScalar(k); f.position.set(x, y, .06); f.rotation.set(.15, x * 2, -x * 2); stem.add(hairline([V(0, y - .1, 0), V(x * .6, y - .05, .03), V(x, y, .045)], .010, .008, "#5aa83a"), f); });
  return {group, time, still:true, top:head, tris:9000, pose(t, s){ const hp = s.happy || 0; stem.rotation.set(s.look[1] * .06, 0, wave(t, 1.1, .05) + hp * Math.sin(t * 9) * .22); head.rotation.set(.12 + s.look[1] * .3, s.look[0] * .6, wave(t, .8, .06) + hp * Math.sin(t * 9 + .6) * .25); leaf.forEach((l, i) => { l.rotation.z = wave(t + i, 1.4, .08) + hp * l.userData.s * Math.sin(t * 12 + i) * .35; }); group.position.y = hp * Math.abs(Math.sin(t * 7)) * .05; const b = (t % 4) < .12 ? 0 : 1; group.userData.eyes.forEach(e => e.userData.set(b * (1 - .7 * (s.tired || 0)))); }};
}
