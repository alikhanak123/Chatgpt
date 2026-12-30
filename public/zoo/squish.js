// Squishies: soft toys that dent where you press, bulge out at the sides, and rise back slowly.
import { COLOURS, NAMES } from "./squish-list.js"; export { COLOURS, NAMES };
import * as THREE from "three";
const V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t, sst = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const DEFORM = `
uniform vec4 uP[3]; uniform vec3 uD[3]; uniform vec3 uFlat; uniform vec3 uWob; uniform float uSize;
vec3 squash(vec3 p){ vec3 q = p; float y0 = clamp((p.y) / uSize, 0., 1.4);
  for (int i = 0; i < 3; i++){ float a = uP[i].w; if (a < .0005) continue; vec3 c = uP[i].xyz, d = uD[i]; vec3 v = p - c; float along = dot(v, d); vec3 sideV = v - d * along; float r2 = dot(sideV, sideV);
    float R = uSize * .34, g = exp(-r2 / (R*R)) * exp(-max(along, 0.) / (uSize * .55));
    q += d * g * a * uSize * .62;                                             // the dent, following the finger
    float ring = exp(-pow((sqrt(r2) - R * 1.45) / (R * .7), 2.)) * exp(-abs(along) / (uSize * .5)); q -= d * ring * a * uSize * .10; q += normalize(sideV + 1e-5) * ring * a * uSize * .13; }
  q.xz *= 1. + uFlat.x * (1. - .45 * y0) ; q.y *= 1. - uFlat.y; q.x += uWob.x * y0 * y0; q.z += uWob.z * y0 * y0; q.y *= 1. + uWob.y; q.xz *= 1. - uWob.y * .5; q.y = max(q.y, .002 * sin(p.x * 40.)); return q; }`;
function soften(m, U, extra){
  m.onBeforeCompile = s => { Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vRest;" + DEFORM)
      .replace("#include <beginnormal_vertex>", `vec3 T = normalize(abs(normal.y) < .9 ? cross(normal, vec3(0.,1.,0.)) : cross(normal, vec3(1.,0.,0.))), B2 = cross(normal, T); float ee = uSize * .012; vec3 P0 = squash(position);
        vec3 objectNormal = normalize(cross(squash(position + T * ee) - P0, squash(position + B2 * ee) - P0)); if (dot(objectNormal, normal) < 0. && uFlat.y < .01) objectNormal = -objectNormal;`)
      .replace("#include <begin_vertex>", "vec3 transformed = P0; vRest = position;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vRest; uniform float uSize; float sh(vec3 p){ p = fract(p*.3183099+.1); p *= 17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }").replace("#include <opaque_fragment>", (extra || "") + "\n#include <opaque_fragment>"); };
  m.customProgramCacheKey = () => "sq" + (extra || ""); return m;
}
// light glowing through a soft toy: brighter where it is thin and along the edges
const GLOW = (k = .35) => `{ float f = pow(1. - clamp(dot(normalize(vViewPosition), normal), 0., 1.), 2.); outgoingLight += diffuseColor.rgb * (f * ${k.toFixed(3)} + .05); }`;
const GLITTER = `{ vec3 c = floor(vRest * 95.); float h = sh(c); if (h > .955){ vec3 n = normalize(vec3(sh(c+3.), sh(c+7.), sh(c+11.)) - .5); float s = pow(max(0., dot(n, normalize(vViewPosition + vec3(0.,0.,.2)))), 5.); outgoingLight += s * vec3(1.6, 1.5, 1.7); } }`;
const dome = (seg = 96) => new THREE.SphereGeometry(1, seg, Math.round(seg * .75));
function shape(g, fn){ const p = g.attributes.position, v = V(0, 0, 0); for (let i = 0; i < p.count; i++){ v.fromBufferAttribute(p, i); fn(v, i); p.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); return weld(g); }
function weld(g){ const p = g.attributes.position, n = g.attributes.normal, M = new Map(); for (let i = 0; i < p.count; i++){ const k = [p.getX(i), p.getY(i), p.getZ(i)].map(x => Math.round(x * 2e4)).join(); (M.get(k) || M.set(k, []).get(k)).push(i); } for (const a of M.values()) if (a.length > 1){ const s = V(0, 0, 0); a.forEach(i => s.add(V(n.getX(i), n.getY(i), n.getZ(i)))); s.normalize(); a.forEach(i => n.setXYZ(i, s.x, s.y, s.z)); } return g; }
function box(w, h, d, r, seg = 44, puff = 0){          // soft-cornered block
  const g = new THREE.BoxGeometry(2, 2, 2, seg, seg, seg); return shape(g, v => { const a = V(v.x * w, v.y * h, v.z * d), c = V(clamp(a.x, -w + r, w - r), clamp(a.y, -h + r, h - r), clamp(a.z, -d + r, d - r)), n = a.clone().sub(c); if (n.lengthSq() > 1e-9) n.normalize().multiplyScalar(r); v.copy(c).add(n);
    if (puff){ const u = V(v.x / w, v.y / h, v.z / d); v.x *= 1 + puff * (1 - u.y * u.y) * (1 - u.z * u.z); v.y *= 1 + puff * (1 - u.x * u.x) * (1 - u.z * u.z); v.z *= 1 + puff * (1 - u.y * u.y) * (1 - u.x * u.x); } v.y += h; }); }
const canvasTex = (w, h, draw) => { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };



const FEEL = {dumpling:[26, 5.2, .9], cube:[95, 5.5, 1.25], butter:[9, 5.5, .7], mochi:[20, 4.6, 1], bear:[110, 6, 1.1], peach:[12, 5.5, .8], toast:[7, 5, .75], berry:[16, 5, .85]};      // spring, damping, wobble

export function makeSquishy(type, colour){
  const group = new THREE.Group(), U = {uP:{value:[0, 1, 2].map(() => new THREE.Vector4())}, uD:{value:[0, 1, 2].map(() => V(0, -1, 0))}, uFlat:{value:V(0, 0, 0)}, uWob:{value:V(0, 0, 0)}, uSize:{value:1}}, base = new THREE.Color(colour), parts = [];
  [base.r, base.g, base.b] = [base.r, base.g, base.b].map(x => Math.pow(x, 1.45) * .97);
  const mat = (o, extra) => soften(new THREE.MeshPhysicalMaterial({roughness:.5, envMapIntensity:.75, ...o}), U, extra), add = (g, m, cast = true) => { const x = new THREE.Mesh(g, m); x.castShadow = cast; x.receiveShadow = true; x.frustumCulled = false; group.add(x); parts.push(x); return x; };
  const dot = (x, y, z, r, c, s = [1, 1, 1], o = {}) => { const g = new THREE.SphereGeometry(1, 24, 18); g.scale(r * s[0], r * s[1], r * s[2]); g.translate(x, y, z); return add(g, mat({color:c, roughness:.25, clearcoat:.8, ...o}), false); };
  const tube = (pts, r, c) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 30, r, 8), mat({color:c, roughness:.5}), false);
  let body;
  const front = (x, y) => { const h = new THREE.Raycaster(V(x, y, 3), V(0, 0, -1)).intersectObject(body)[0]; return h ? h.point.z : .4; };
  const smile = (y, w, c = "#5a3327", r = .009, cx = 0) => { const p = []; for (let i = 0; i <= 16; i++){ const u = i / 8 - 1, x = cx + u * w, yy = y - Math.abs(Math.sin(u * Math.PI)) * w * .5; p.push(V(x, yy, front(x, yy) + .002)); } tube(p, r, c); };
  const open = [], shut = [];
  const eyes = (x, y, r = .04, c = "#33211d", cx = 0) => [1, -1].forEach(s => { const X0 = cx + s * x, P = (a, b) => V(X0 + s * a * r, y + b * r, front(X0 + s * a * r, y + b * r) + .003), n0 = parts.length; tube([P(1, .8), P(.2, .3), P(-.9, 0)], r * .2, c); tube([P(1, -.8), P(.2, -.3), P(-.9, 0)], r * .2, c); shut.push(...parts.slice(n0)); const n1 = parts.length; eye(s, x, y, r, c, cx); open.push(...parts.slice(n1)); });
  const eye = (s, x, y, r, c, cx) => { const X = cx + s * x, z = front(X, y); dot(X, y, z - r * .35, r, c, [1, 1.12, .8]); dot(X + r * .3, y + r * .42, z + r * .36, r * .3, "#fff"); dot(X - r * .3, y - r * .4, z + r * .4, r * .15, "#fff"); };
  const cheeks = (y, x, r = .055, cx = 0) => [1, -1].forEach(s => dot(cx + s * x, y, front(cx + s * x, y) - r * .12, r, "#ff7f98", [1, .62, .3], {roughness:.8, clearcoat:0, transparent:true, opacity:.6}));
  if (type === "dumpling"){                                   // pleats twisting up to a pinched knot
    const g = shape(dome(160), v => { const a = Math.atan2(v.z, v.x), t = clamp(v.y * .5 + .5); let r, y;
      if (t < .10){ r = .50 * Math.sqrt(t / .10); y = 0; } else if (t < .36){ const q = (t - .10) / .26 * Math.PI / 2; r = .50 + .26 * Math.sin(q); y = .27 * (1 - Math.cos(q)); } else { const u = (t - .36) / .64; r = .76 * Math.pow(1 - Math.pow(u, 2.1), .82); y = .27 + .50 * Math.sin(u * Math.PI / 2) + .10 * sst(.80, 1, u); r = Math.max(r, .085 * (1 - sst(.93, 1, u) ** 3) * (u > .8 ? 1 : 0)); }
      const up = sst(.46, .92, t), pl = Math.pow(Math.abs(Math.sin((a + up * 1.2) * 7)), .75); r *= 1 - .17 * up * (1 - pl); y += .02 * up * pl; v.set(Math.cos(a) * r, y, Math.sin(a) * r); });
    body = add(g, mat({color:base, roughness:.42, clearcoat:.55, clearcoatRoughness:.35, sheen:.3, sheenColor:new THREE.Color("#fff")}, GLOW(.3) + GLITTER)); eyes(.17, .31); smile(.262, .05); cheeks(.235, .29);
  } else if (type === "cube"){
    body = add(box(.55, .52, .55, .15, 46, .05), mat({color:base, roughness:.12, clearcoat:1, clearcoatRoughness:.05, envMapIntensity:1.2, emissive:base, emissiveIntensity:.28}, GLOW(.55) + GLITTER));
    for (let i = 0; i < 34; i++){ const r = k => { const s = Math.sin(i * 12.9898 + k * 78.233) * 43758.5; return s - Math.floor(s); }; dot((r(1) - .5) * .94, .1 + r(2) * .86, .548 + r(3) * .004, .008 + r(4) * .018, "#ffffff", [1, 1, .15], {roughness:.05, transparent:true, opacity:.32}); }
  } else if (type === "butter"){                              // a stick of butter, half unwrapped
    body = add(box(.78, .30, .32, .055, 46, .015), mat({color:base, roughness:.38, clearcoat:.35, clearcoatRoughness:.45}, GLOW(.35)));
    const wrap = canvasTex(1024, 512, (x, w, h) => { x.fillStyle = "#fffdf6"; x.fillRect(0, 0, w, h); x.fillStyle = "#3a7bd5"; x.fillRect(0, h * .1, w, h * .06); x.fillRect(0, h * .84, w, h * .06); x.font = "800 190px 'Baloo 2', 'Trebuchet MS', sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText("BUTTER", w * .5, h * .52); });
    const g = new THREE.BoxGeometry(2, 2, 2, 40, 24, 24); shape(g, v => { const w = .47, h = .312, d = .332, r = .06, a = V(v.x * w, v.y * h, v.z * d), c = V(a.x, clamp(a.y, -h + r, h - r), clamp(a.z, -d + r, d - r)), n = a.clone().sub(c); if (n.lengthSq() > 1e-9) n.normalize().multiplyScalar(r); const q = c.add(n), edge = sst(.5, 1, v.x), z = Math.sin(v.y * 9 + v.z * 7); v.set(q.x - .32 + edge * z * .035, q.y + h - .008, q.z); const o = 1 + .012 * z * edge; v.z *= o; });
    { const n = g.attributes.normal, p = g.attributes.position; for (let i = 0; i < n.count; i++) if (p.getX(i) > -.6){ let y = n.getY(i), z = n.getZ(i), l = Math.hypot(y, z); if (!(l > .3)){ y = (p.getY(i) - .3) / .3; z = p.getZ(i) / .33; l = Math.hypot(y, z) || 1; } n.setXYZ(i, 0, y / l, z / l); } }
    add(g, [0, 0, 1, 1, 2, 0].map(k => k === 2 ? mat({map:wrap, roughness:.55}) : mat({color:"#fffdf6", roughness:.6}))).material[0].visible = false;
    for (let i = 1; i < 4; i++){ const x = .18 + i * .145; tube([V(x, .47, .3215), V(x, .57, .3215)], .004, "#c08a1c"); }
    eyes(.105, .31, .031, "#4a2e12", .48); smile(.275, .038, "#4a2e12", .0075, .48); cheeks(.245, .18, .036, .48);
  } else if (type === "mochi"){
    const g = shape(dome(120), v => { const y = v.y * .5 + .5; const ear = [1, -1].reduce((m, s) => Math.max(m, Math.exp(-(Math.pow((v.x - s * .50) / .15, 2) + Math.pow(v.z / .22, 2)))) , 0) * (v.y > 0 ? 1 : 0); const f = 1 - .1 * Math.pow(y, 2); v.set(v.x * .80 * f, (v.y < 0 ? .40 * (1 - Math.pow(-v.y, .72)) : .40 + v.y * .47) + ear * .235, v.z * .66 * f); });
    body = add(g, mat({color:base, roughness:.72, sheen:1, sheenRoughness:.5, sheenColor:new THREE.Color("#fff")}, GLOW(.45)));
    eyes(.2, .44, .046, "#2d2320"); dot(0, .40, front(0, .40) + .004, .020, "#f08a98", [1.2, .8, .6]); smile(.375, .045, "#6b4038", .0075); cheeks(.35, .33, .06);
    const paw = new THREE.Color(base).lerp(new THREE.Color("#ffffff"), .3); dot(.2, .075, .59, .1, paw, [1, .75, .9], {roughness:.75, clearcoat:0}); dot(-.2, .075, .59, .1, paw, [1, .75, .9], {roughness:.75, clearcoat:0});
  } else if (type === "bear"){
    const gel = () => mat({color:base, roughness:.10, clearcoat:1, clearcoatRoughness:.04, transparent:true, opacity:.9, envMapIntensity:1.3, emissive:base, emissiveIntensity:.22}, GLOW(.5));
    const blob = (x, y, z, a, b, c) => { const q = new THREE.SphereGeometry(1, 60, 44); q.scale(a, b, c); q.translate(x, y, z); return add(q, gel()); };
    body = blob(0, .40, 0, .37, .39, .31); blob(0, .87, .03, .31, .275, .275); [1, -1].forEach(s => { blob(s * .23, 1.09, .01, .105, .11, .08); blob(s * .33, .55, .17, .12, .115, .19); blob(s * .22, .13, .24, .145, .13, .20); }); blob(0, .80, .27, .135, .10, .085);
    { const b0 = body; body = parts[1]; eyes(.115, .92, .034, "#2a0d14"); body = b0; } dot(0, .84, .352, .035, "#2a0d14", [1.2, .8, .6]);
  } else if (type === "peach"){
    const g = shape(dome(120), v => { const a = Math.atan2(v.x, v.z), y = v.y, r = Math.sqrt(Math.max(0, 1 - y * y)), cl = Math.exp(-Math.pow((a - 1.25) / .15, 2)) * .09 * sst(-.8, .3, y); const top = .13 * Math.exp(-r * r * 9) * (y > 0 ? 1 : 0); v.set(Math.sin(a) * r * .72 * (1 - cl), (y < 0 ? .50 * (1 - Math.pow(-y, .85)) : .50 + y * .58) - top, Math.cos(a) * r * .72 * (1 - cl)); });
    const c = new Float32Array(g.attributes.position.count * 3), p = g.attributes.position, B = base, R = new THREE.Color("#ff6a7d"), Y = new THREE.Color("#ffdf9e"); for (let i = 0; i < p.count; i++){ const k = B.clone().lerp(R, .75 * sst(.45, 1.05, p.getY(i) + p.getX(i) * .35)).lerp(Y, .6 * sst(.4, .05, p.getY(i))); k.toArray(c, i * 3); } g.setAttribute("color", new THREE.BufferAttribute(c, 3));
    body = add(g, mat({vertexColors:true, roughness:.85, sheen:1, sheenRoughness:.4, sheenColor:new THREE.Color("#ffe3da")}, GLOW(.6))); tube([V(0, .92, 0), V(.01, 1.04, 0), V(.04, 1.12, .01)], .022, "#7a5230");
    [[.9, 1], [-.75, .8]].forEach(([dir, k]) => { const q = new THREE.SphereGeometry(1, 40, 20); q.scale(.25 * k, .018, .11 * k); const m = new THREE.Matrix4().makeRotationZ(dir * .35).setPosition(dir * .2, 1.06, .02); q.applyMatrix4(m); add(q, mat({color:"#58b54f", roughness:.45, clearcoat:.3})); });
    eyes(.18, .5, .04, "#4b2320"); smile(.445, .045, "#7a332d", .008); cheeks(.42, .31, .055);
  } else if (type === "toast"){
    const g = new THREE.BoxGeometry(2, 2, 2, 60, 44, 40); shape(g, v => { const w = .66, h = .40, d = .42, r = .17, a = V(v.x * w, v.y * h, v.z * d), c = V(clamp(a.x, -w + r, w - r), clamp(a.y, -h + r, h - r), clamp(a.z, -d + r, d - r)), n = a.clone().sub(c); if (n.lengthSq() > 1e-9) n.normalize().multiplyScalar(r); v.copy(c.add(n)); const t = (v.y + h) / (2 * h), bump = 1 - .15 * Math.pow(Math.abs(Math.sin((v.x / w) * Math.PI * 1.5)), .0 + 6) ; v.y = Math.max(0, (v.y + h) * (1 + .22 * sst(.45, 1, t) * (.45 + .55 * Math.abs(Math.cos(v.x / w * Math.PI * 1.5))))); v.z *= 1 + .13 * sst(.4, .85, t) * bump; });
    const p = g.attributes.position, c = new Float32Array(p.count * 3), crust = new THREE.Color("#b5682a"), pale = new THREE.Color("#ffe9c4"); for (let i = 0; i < p.count; i++) base.clone().lerp(crust, .85 * sst(.45, .95, p.getY(i))).lerp(pale, .55 * sst(.42, .22, Math.abs(p.getY(i) - .3))).toArray(c, i * 3); g.setAttribute("color", new THREE.BufferAttribute(c, 3));
    body = add(g, mat({vertexColors:true, roughness:.62, clearcoat:.22, clearcoatRoughness:.5, sheen:.3}, GLOW(.35))); eyes(.16, .37, .037, "#4a2814"); smile(.32, .045, "#4a2814", .008); cheeks(.30, .28, .05);
  } else {                                                    // strawberry
    const g = shape(dome(120), v => { const y = v.y * .5 + .5, r = .60 * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(clamp(y), 1.5))), .44), a = Math.atan2(v.z, v.x); v.set(Math.cos(a) * r, y * 1.12, Math.sin(a) * r); });
    body = add(g, mat({color:base, roughness:.28, clearcoat:.8, clearcoatRoughness:.2}, GLOW(.25))); const ray = new THREE.Raycaster(), tmp = new THREE.Mesh(g, new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));
    for (let j = 0; j < 6; j++) for (let i = 0; i < 13; i++){ const a = (i + (j % 2) * .5) / 13 * Math.PI * 2, y = .2 + j * .14; if (j > 0 && j < 5 && Math.abs(Math.atan2(Math.cos(a) * 1, Math.sin(a) * 1)) < .62) continue; ray.set(V(Math.cos(a) * 2, y, Math.sin(a) * 2), V(-Math.cos(a), 0, -Math.sin(a))); const h = ray.intersectObject(tmp)[0]; if (h){ const q = dot(0, 0, 0, .021, "#ffe08a", [.7, 1.25, .5], {roughness:.4}); q.geometry.applyMatrix4(new THREE.Matrix4().makeRotationY(Math.PI / 2 - a).setPosition(h.point)); } }
    for (let i = 0; i < 7; i++){ const a = i / 7 * Math.PI * 2, q = new THREE.SphereGeometry(1, 28, 14); q.scale(.21, .02, .085); q.translate(.19, 0, 0); q.applyMatrix4(new THREE.Matrix4().makeRotationZ(-.22)); q.applyMatrix4(new THREE.Matrix4().makeRotationY(a).setPosition(0, 1.125, 0)); add(q, mat({color:"#4caf50", roughness:.5, clearcoat:.2})); } tube([V(0, 1.10, 0), V(.01, 1.18, 0), V(.05, 1.26, 0)], .028, "#5fae4a");
    eyes(.16, .60, .038, "#3a0a12"); smile(.54, .045, "#5c121d", .008); cheeks(.52, .27, .045);
  }
  if (type === "dumpling"){                                   // the little bamboo steamer it comes in
    const bam = canvasTex(1024, 128, (x, w, h) => { x.fillStyle = "#e3bd7c"; x.fillRect(0, 0, w, h); for (let i = 0; i < 260; i++){ x.fillStyle = i % 2 ? "#b9853f33" : "#fff2cf2e"; x.fillRect(0, Math.random() * h, w, 1 + Math.random() * 3); } x.fillStyle = "#8a5a2744"; x.fillRect(0, h * .46, w, 7); for (let i = 0; i < 8; i++){ x.fillStyle = "#c79750"; x.fillRect(i * w / 8 + 30, h * .22, 26, h * .56); } }); bam.wrapS = THREE.RepeatWrapping;
    const wood = new THREE.MeshStandardMaterial({map:bam, roughness:.6, side:THREE.DoubleSide}), pts = [[.90, .005], [1.0, .005], [1.0, .22], [.985, .235], [.915, .235], [.90, .22], [.90, .03]].map(a => new THREE.Vector2(...a)), rim = new THREE.Mesh(new THREE.LatheGeometry(pts, 80), wood), mat2 = new THREE.Mesh(new THREE.CylinderGeometry(.9, .9, .01, 60), new THREE.MeshStandardMaterial({color:"#f2dfb8", roughness:.9}));
    rim.castShadow = rim.receiveShadow = mat2.receiveShadow = true; rim.position.y = -.03; mat2.position.y = -.008; group.add(rim, mat2); }
  U.uSize.value = type === "bear" ? 1.0 : .85;
  // ---- the squish itself ----
  const [K, D, W] = FEEL[type], P = [0, 1, 2].map(() => ({on:false, x:0, v:0})), flat = {x:0, v:0}, wob = {x:0, vx:0, z:0, vz:0, y:0, vy:0};
  const toy = {group, parts, body, type,
    press(i, point, dir){ const p = P[i]; p.on = true; p.t = 0; U.uP.value[i].set(point.x, point.y, point.z, U.uP.value[i].w); U.uD.value[i].copy(dir).normalize(); },
    drag(i, dx, dy){ if (!P[i].on) return; wob.vx += dx * 9; wob.vz += dy * 5; },
    release(i){ if (!P[i].on) return; P[i].on = false; wob.vy += P[i].x * 2.4 * W; },
    pressed:() => P.some(p => p.on), depth:() => Math.max(...P.map(p => p.x)),
    tick(dt){ const sq = P.some(p => p.on) || flat.x > .28; open.forEach(o => o.visible = !sq); shut.forEach(o => o.visible = sq); let total = 0; for (const [i, p] of P.entries()){ if (p.on){ p.t += dt; const goal = Math.min(1, .55 + p.t * .7); p.x += (goal - p.x) * (1 - Math.exp(-11 * dt)); p.v = 0; } else { p.v += (-K * p.x - 2 * D * (K > 60 ? .55 : 1.5) * p.v) * dt; p.x += p.v * dt; if (K <= 60 && p.x < 0) p.x = 0, p.v = 0; } U.uP.value[i].w = Math.max(0, p.x) * .62; total += Math.max(0, p.x); }
      const goal = Math.min(1, total); flat.x += (goal - flat.x) * (1 - Math.exp(-(goal > flat.x ? 9 : K / 9) * dt)); U.uFlat.value.set(flat.x * .16, flat.x * .20, 0);
      const spring = (k, v) => { wob[v] += (-120 * wob[k] - 7 * wob[v]) * dt; wob[k] = clamp(wob[k] + wob[v] * dt, -.3, .3); }; spring("x", "vx"); spring("z", "vz"); spring("y", "vy"); U.uWob.value.set(wob.x, clamp(wob.y, -.18, .18), wob.z); }};
  return toy;
}
let ac = null;          // a soft squelch, made on the spot; no sound files
export const hush = {on:false};
export function squelch(up, type){ if (hush.on) return; try { ac ||= new (window.AudioContext || window.webkitAudioContext)(); ac.resume?.(); const t = ac.currentTime, jelly = type === "cube" || type === "bear", len = up ? .22 : .16, n = ac.createBufferSource(), b = ac.createBuffer(1, ac.sampleRate * len, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(Math.sin(Math.PI * i / d.length), 1.5) * (.6 + .4 * Math.sin(i / 90));
    const f = ac.createBiquadFilter(), g = ac.createGain(), o = ac.createOscillator(), og = ac.createGain(); n.buffer = b; f.type = "bandpass"; f.Q.value = 2.5; f.frequency.setValueAtTime(up ? 380 : 950, t); f.frequency.exponentialRampToValueAtTime(up ? 1200 : 260, t + len); g.gain.value = .22; n.connect(f).connect(g).connect(ac.destination); n.start(t);
    o.type = "sine"; o.frequency.setValueAtTime(up ? 150 : 260, t); o.frequency.exponentialRampToValueAtTime(up ? (jelly ? 420 : 240) : 90, t + len); og.gain.setValueAtTime(.0001, t); og.gain.linearRampToValueAtTime(jelly ? .16 : .09, t + .03); og.gain.exponentialRampToValueAtTime(.0001, t + len); o.connect(og).connect(ac.destination); o.start(t); o.stop(t + len + .02); } catch {} }
