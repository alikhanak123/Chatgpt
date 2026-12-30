// The pet's playground: a garden, a beach or snow, where the pet plays ball, eats treats, pops bubbles, does tricks and strolls.
import * as THREE from "three";
import * as MAKE from "./pets.js";
import { quality, sstep, clamp, hitSurface, fetchShape, making, setLayers } from "./critter.js";
import { makeWorld, land } from "./world.js";
import { engine, roomLight, sunLight, SKY, skyPicture, dim, freeUp, addView, dropView, whenSlow, detail } from "./stage.js";
import { BALL, beachBall, FOOD, bubble, crown, bow, shopItem } from "./toys.js";
import { makeBits, starSprite } from "./bits.js";
import { sfx, PET_SOUND } from "/sounds.js";
const V = (x, y, z) => new THREE.Vector3(x, y, z);
// maker, reach, food, half its height, where the camera looks; head: hat [forward, size, lean], bow tie [height, bone, size]
export const KIND = {
  dog:{make:"puppy", r:.52, f:"bone", h:.4, hat:[.27, .62, -.1], tie:[.43, "chest", .8]}, cat:{make:"kitten", r:.5, f:"fish", h:.42, hat:[.27, .52, -.1], tie:[.43, "chest", .7]},
  parrot:{make:"parrot", r:.32, f:"berry", h:.42, hat:[.05, .55, -.05], tie:[.5, "body", .7]}, rabbit:{make:"bunny", r:.42, f:"carrot", h:.4, hat:[.24, .42, .1], tie:[.3, "chest", .62]},
  fox:{make:"fox", r:.55, f:"berry", h:.42, hat:[.27, .58, -.1], tie:[.43, "chest", .75]}, husky:{make:"husky", r:.52, f:"bone", h:.4, hat:[.27, .64, -.1], tie:[.43, "chest", .85]},
  pony:{make:"pony", r:.68, f:"carrot", h:.52, look:.6, hat:[.32, .52, -.1], tie:[.62, "chest", .85]}, frog:{make:"frog", r:.42, f:"berry", h:.22, look:.34, hat:[.04, .62, 0], tie:[.12, "body", .6]},
  penguin:{make:"penguin", r:.32, f:"fish", h:.38, hat:[.02, .68, 0], tie:[.52, "body", .85]}, pelican:{make:"pelican", r:.72, f:"fish", h:.5, look:.6, wide:1.3, turn:1.05, hat:[.235, .4, -.1], tie:[.62, "neck1", .75]},
  plant:{make:"plant", r:.4, f:"water", h:.5, look:.5, turn:0}};
export const PLACES = {garden:"Garden", beach:"Beach", snow:"Snow"};
const worlds = {}, world = k => worlds[k] ||= makeWorld(k);
const CRUMB = {fish:"#8fd0f5", bone:"#fff4dc", carrot:"#ff9a45", berry:"#ff5c70"};
const turnTo = (a, b, k) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return a + d * k; };

async function actor(type, level, hat){
  const K = KIND[type] || KIND.dog, name = K.make; if (name !== "plant") await fetchShape(name);
  making(name); const p = MAKE[name](type === "plant" ? level : undefined), holder = new THREE.Group(), pivot = new THREE.Group(), s = type === "plant" ? 1 : .76 + .024 * level;
  pivot.position.y = K.h; p.group.position.y = -K.h; pivot.add(p.group); holder.add(pivot); holder.scale.setScalar(s);
  const top = hat ? shopItem(hat) : level >= 5 ? crown() : null;
  if (type === "plant"){ if (top){ top.scale.setScalar(.62); top.position.set(0, .2, 0); top.rotation.x = -.1; p.top.add(top); } }
  else {
    if (top){ const [z, k, lean] = K.hat, y = p.rest.head.y, at = hitSurface(p.surf, V(0, y + .5, z), V(0, -1, 0)).p; top.scale.setScalar(k); top.rotation.x = lean; top.position.set(0, at.y - .035 * k - .004, z); p.attach(top, "head"); }
    if (level >= 3){ const [y, bone, k] = K.tie, h = hitSurface(p.surf, V(0, y, 1.2), V(0, 0, -1), 2), b = bow(); b.scale.setScalar(k * .82); b.position.copy(h.p).addScaledVector(h.n, .012); b.rotation.x = -.25; p.attach(b, bone); }
  }
  const stars = level >= 7 ? [0, 1, 2].map(() => { const q = starSprite(); holder.add(q); return q; }) : [], fur = []; p.group.traverse(o => { if (o.geometry?.attributes.aShell) fur.push([o, o.geometry.attributes.aShell.count]); });
  const A = {type, K, p, holder, pivot, s, stars, r:K.r * s, H:K.h * s, still:!!p.still, walk:0, walkTo:0, happy:0, happyT:0, look:[0, 0, 1], spin:K.turn ?? .5, spinTo:K.turn ?? .5, tired:0, goal:null, trick:null, tn:-1,
    top:() => holder.position.clone().add(V(0, A.H * 2 + .1, .1)), layers(d){ fur.forEach(([o, n]) => setLayers(o, n * d)); }, free(){ freeUp(holder); holder.removeFromParent(); }};
  if (detail < 1) A.layers(detail); return A;
}

// opts: {type, level, mood, small, items:{hat, toy, deco}, place, onPet(pos), onSay(line), onFail()}
export function createPet3D(opts){
  const el = document.createElement("div"); el.className = "pet3d" + (opts.small ? " small" : "");
  const canvas = document.createElement("canvas"); canvas.setAttribute("role", "img"); canvas.setAttribute("aria-label", "Your pet"); el.append(canvas);
  const api = {el, mood:opts.mood, place:opts.place || "garden", ready:false, disposed:false, setMood(m){ api.mood = m; }, setPlace(k){ api.place = PLACES[k] ? k : "garden"; }, do(){}, visit:async () => false, dispose(){ api.disposed = true; }};
  try { engine(); } catch { queueMicrotask(() => opts.onFail?.()); return api; }
  start(api, opts, canvas).catch(e => { console.warn("pet", e); api.disposed = true; opts.onFail?.(); });
  return api;
}
async function start(api, opts, canvas){
  const {small} = opts, me = await actor(opts.type, opts.level || 1, opts.items?.hat); if (api.disposed) return me.free();
  const scene = new THREE.Scene(); scene.environment = roomLight(); const cam = new THREE.PerspectiveCamera(28, 1, .05, 60), sun = sunLight(), rim = new THREE.DirectionalLight("#fff", 1.2), hemi = new THREE.HemisphereLight("#eaf3ff", "#cfd8a8", 1); rim.position.set(-2, 2.5, -3); scene.add(sun, rim, hemi, me.holder);
  const bits = makeBits(scene, small ? 24 : 90), own = new THREE.Group(); scene.add(own); let W = null, lit = "", guest = null, T = Math.random() * 20, lookTo = [0, 0], lookAt = -9, wait = 6;
  const night = () => document.documentElement.dataset.sky === "night";
  // the child's own football is what the pet plays with, if they bought one
  let ball; if (opts.items?.toy === "ball"){ const f = shopItem("ball"); f.position.y = -.13; f.scale.setScalar(1); ball = new THREE.Group(); ball.add(f); ball.scale.setScalar(BALL / .13); ball.visible = false; ball.userData.v = V(0, 0, 0); } else ball = beachBall(); own.add(ball);
  if (!small && opts.items?.toy && opts.items.toy !== "ball"){ const t = shopItem(opts.items.toy); t.position.set(.62, 0, -.42); t.rotation.y = -.45; t.userData.stand = 1; own.add(t); }
  if (!small && opts.items?.deco){ const d = shopItem(opts.items.deco); d.position.set(-.86, 0, -.62); d.rotation.y = .4; d.userData.stand = 1; own.add(d); }
  if (!small && opts.items?.toy === "ball"){ ball.visible = true; ball.position.set(.55, BALL, .3); }
  const bubbles = small ? [] : Array.from({length:14}, (_, i) => { const b = bubble(i); own.add(b); return b; });
  let treat = null, kicks = 0, turn = 0, tired = 0;
  const ground = (x, z) => api.place === "beach" ? 0 : land(x, z) - land(0, 0), reach = () => clamp(cam.aspect, .42, 1.1), say = l => opts.onSay?.(l);
  function set(){                                            // scenery and light for this window (scenery is shared between windows)
    const w = world(small ? "garden" : api.place), k = night() ? "night" : small ? "garden" : api.place;
    if (W !== w){ if (W?.group.parent === scene) scene.remove(W.group); W = w; lit = ""; for (const o of own.children) if (o.userData.stand) o.position.y = ground(o.position.x, o.position.z) - .01; }
    if (w.group.parent !== scene) scene.add(w.group); if (w.rainbow){ w.rainbow.visible = !night(); w.rainbow.material.opacity = .5; } if (w.air) w.air.visible = w.house.visible = true;
    if (w.lit !== k){ w.lit = k; dim(w.group, SKY[k][8]); } if (lit === k) return; lit = k; const s = SKY[k];
    scene.background = skyPicture(k); sun.color.set(s[7]); sun.intensity = s[4]; sun.position.set(...s[6]); hemi.color.set(s[3]); hemi.groundColor.set(s[5]); hemi.intensity = s[9]; [me.holder, own, guest?.holder].forEach(g => g && dim(g, Math.max(.45, s[8])));
  }
  const pop = b => { b.visible = false; bits.burst("dot", b.position, 7, {size:.03, s:1.1, up:.4, g:-1, life:.45, w:.1}); sfx("pop"); };
  const stop = () => { if (me.goal?.kind === "stroll"){ me.goal = {kind:"home"}; api.onStroll?.(false); } };
  const clear = () => { stop(); me.goal = me.trick = null; if (treat){ own.remove(treat); freeUp(treat); treat = null; } };
  const DO = {
    pat(quiet){ me.happyT = 1.6; bits.burst("heart", me.top(), 7); if (!quiet){ sfx(PET_SOUND[me.type] || "pop"); opts.onPet?.(); } },
    ball(){ clear(); kicks = 0; turn = 0; ball.visible = true; const r = reach(); ball.position.set((Math.random() - .5) * .5, .95, 1.1); ball.userData.v.set((Math.random() < .5 ? -1 : 1) * r * (.7 + Math.random() * .3), 1.1, -1.5); me.goal = {kind:"ball"}; if (guest?.goal?.kind === "sit") guest.goal = {kind:"ball"}; sfx("hop"); say(me.still ? "Roll it to me!" : "I'll get it!"); },
    treat(){ clear(); const f = me.K.f; if (f === "water"){ me.goal = {kind:"rain", t:2.4}; say("Ahh, lovely water!"); return; } treat = FOOD[f](); own.add(treat); const s = Math.random() < .5 ? -1 : 1; treat.position.set(s * reach() * .75, 1.0, .35); treat.userData = {v:0, eat:0}; me.goal = {kind:"treat"}; sfx("pop"); say({fish:"Yum, a fish!", bone:"A bone! For me?", carrot:"Crunchy carrot!", berry:"A strawberry!"}[f]); },
    bubbles(){ stop(); const r = Math.max(.35, reach() * .9); bubbles.forEach((b, i) => { b.visible = true; b.scale.setScalar(.045 + Math.random() * .065); b.position.set((Math.random() - .5) * 2 * r, -.1 - i * .12, .15 + Math.random() * .7); b.userData.s = .22 + Math.random() * .16; }); sfx("whoosh"); say("Bubbles! Tap to pop them!"); },
    trick(){ clear(); const l = me.still ? ["dance"] : me.K.h > .45 ? ["spin", "leap", "dance"] : ["spin", "flip", "dance", "roll"]; me.tn = (me.tn + 1) % l.length; const k = l[me.tn]; me.trick = {k, t:0, d:{spin:1.1, flip:1.1, leap:1.5, dance:2.8, roll:1.5}[k]}; sfx("whoosh"); say({spin:"Watch me spin!", flip:"Ta-da! A flip!", leap:"Look how high I jump!", dance:"Dance with me!", roll:"Roly-poly!"}[k]); },
    walk(){ if (me.goal?.kind === "stroll") return stop(); clear(); me.goal = {kind:"stroll", a:0}; api.onStroll?.(true); say("Let's go for a walk!"); }};
  api.do = k => { wait = 9 + Math.random() * 6; DO[k]?.(); }; api.tap = () => DO.pat();
  // a buddy's pet comes to play for a while
  api.visit = async o => {
    if (small || guest) return false; const g = await actor(o.type, o.level || 1); if (api.disposed){ g.free(); return false; } guest = g; const w = reach(), side = -1; g.holder.position.set(side * (w * 1.6 + .5), 0, .1); g.spin = 1.57; scene.add(g.holder); dim(g.holder, Math.max(.45, SKY[lit][8]));
    clear(); me.goal = {kind:"greet"}; g.goal = g.still ? {kind:"sit"} : {kind:"in", x:side * Math.min(.62, w * .62)}; if (g.still) g.holder.position.x = side * .62 * w; g.left = 26; say(`${o.petName} came to play!`); sfx("sparkle"); return true; };

  function go(A, x, z, dt, speed = .8){ const h = A.holder.position, dx = x - h.x, dz = z - h.z, L = Math.hypot(dx, dz); if (L > .01) A.spin = A.spinTo = turnTo(A.spin, Math.atan2(dx, dz), 1 - Math.exp(-8 * dt)); if (L < .05) return true; if (A.still) return false; const s = Math.min(L, speed * dt); h.x += dx / L * s; h.z += dz / L * s; return false; }
  function think(A, i, dt){                                 // what one pet does this moment -> where its head goes
    const h = A.holder.position, G = A.goal; let walk = 0, down = 0;
    if (G?.kind === "ball"){ const p = ball.position, v = ball.userData.v, dx = p.x - h.x, dz = p.z - h.z, L = Math.hypot(dx, dz), mine = !guest || guest.goal?.kind !== "ball" || turn === i;
      if (mine && (A.still ? p.y < .3 && v.y <= 0 : L < A.r + .05 && p.y < .45)){ kicks++; A.happyT = .55; sfx("hop"); bits.burst("star", p.clone().add(V(0, .15, 0)), 4, {size:.08}); turn = 1 - i;
        if (kicks > (guest ? 7 : 4)){ [me, guest].forEach(q => { if (q?.goal?.kind === "ball"){ q.goal = q === me ? {kind:"home"} : {kind:"sit"}; q.happyT = 1.6; } }); v.set(dx * 1.5, .9, .6); bits.burst("heart", A.top(), 6); } else { const o = guest?.goal?.kind === "ball" ? (i ? me : guest).holder.position : null; o ? v.set((o.x - p.x) * 1.1, 1.9, (o.z - p.z) * .9 + .2) : v.set((h.x > 0 ? -1 : 1) * reach() * (.7 + Math.random() * .5), 1.7 + Math.random() * .7, (p.z > .1 ? -1 : 1) * (.4 + Math.random() * .5)); } }
      else if (mine && L > A.r){ go(A, p.x, p.z, dt, .95); walk = 1; } else go(A, p.x, p.z, dt, 0); down = p.y < .4 ? .5 : -.4; }
    else if (G?.kind === "treat" && treat){ const u = treat.userData, p = treat.position, g = ground(p.x, p.z) + .04; if (p.y > g || u.v > 0){ u.v -= 5 * dt; p.y += u.v * dt; if (p.y < g){ p.y = g; u.v = u.v < -.8 ? -u.v * .35 : 0; } } const L = Math.hypot(p.x - h.x, p.z - h.z);
      if (L > A.r * .92 && !u.eat){ go(A, p.x, p.z, dt, .8); walk = 1; down = .3; } else { u.eat += dt; down = .8 + Math.sin(u.eat * 13) * .25; const b = Math.floor(u.eat / .45); if (b !== u.b){ u.b = b; sfx("tap"); bits.burst("dot", p, 3, {size:.022, s:.5, up:.4, g:-2, life:.4, w:.08, colour:CRUMB[A.K.f]}); } treat.scale.setScalar(Math.max(.001, 1 - b * .25)); if (b >= 4){ own.remove(treat); freeUp(treat); treat = null; DO.pat(true); say("That was delicious!"); A.goal = {kind:"home"}; } } }
    else if (G?.kind === "rain"){ G.t -= dt; if (Math.random() < dt * 40) bits.burst("dot", V(h.x + (Math.random() - .5) * .5, 1.35, .05), 1, {size:.03, s:.05, up:-.9, g:-3, life:.6, w:.05, colour:"#6cc4ff"}); if (G.t < 0){ A.goal = null; DO.pat(true); } }
    else if (G?.kind === "stroll"){ const r = Math.max(.35, reach() * .78); G.a += dt * .8 / r; if (A.still) A.happyT = .1; else { go(A, Math.sin(G.a) * r, Math.cos(G.a) * r * .55 - .1, dt, .85); walk = 1; } }
    else if (G?.kind === "greet"){ if (go(A, .42 * reach(), .05, dt, .6) || A.still) A.spinTo = -.9; else walk = 1; }
    else if (G?.kind === "in"){ if (go(A, G.x, .1, dt, .8)){ A.goal = {kind:"hello", t:1.8}; [me, A].forEach(q => { q.happyT = 1.8; bits.burst("heart", q.top(), 6); }); sfx(PET_SOUND[A.type] || "pop"); } else walk = 1; }
    else if (G?.kind === "hello"){ A.spinTo = 1.1; G.t -= dt; if (G.t < 0){ A.goal = {kind:"sit"}; DO.ball(); } }
    else if (G?.kind === "sit"){ A.spinTo = .8; }
    else if (G?.kind === "out"){ if (go(A, -reach() * 1.6 - .6, -.1, dt, .85) || A.still) A.done = true; walk = 1; }
    else if (G?.kind === "home"){ if (go(A, 0, 0, dt, .8) || A.still){ A.goal = null; A.spinTo = A.K.turn ?? .45; } else walk = 1; }
    A.walkTo = walk; h.y = ground(h.x, h.z); return down; }
  function pose(A, dt, look, quick){ const k = r => 1 - Math.exp(-r * dt), pv = A.pivot; let yaw = 0; pv.rotation.set(0, 0, 0); pv.position.set(0, A.K.h, 0);
    if (A.trick){ const t = A.trick; t.t += dt; const u = clamp(t.t / t.d), e = u * u * (3 - 2 * u), arc = 4 * u * (1 - u); if (t.k === "spin"){ yaw = e * Math.PI * 4; pv.position.y += arc * .12; } if (t.k === "flip"){ pv.rotation.x = -sstep(.12, .88, u) * Math.PI * 2; pv.position.y += arc * .55; } if (t.k === "leap"){ pv.position.y += Math.abs(Math.sin(u * Math.PI * 2)) * .26; pv.rotation.x = -Math.sin(u * Math.PI * 4) * .16; A.happyT = .1; } if (t.k === "roll"){ pv.rotation.z = -e * Math.PI * 2; pv.position.y -= A.K.h * .35 * Math.sin(u * Math.PI); } if (t.k === "dance"){ yaw = Math.sin(t.t * 6.7) * .5; pv.rotation.z = Math.sin(t.t * 6.7 + .8) * .16; A.happyT = .1; } if (u >= 1){ bits.burst("star", A.top(), 9); sfx("sparkle"); A.trick = null; A.happyT = .7; } }
    A.walk += (A.walkTo - A.walk) * k(7); A.happyT -= dt; A.happy += ((A.happyT > 0 ? 1 : 0) - A.happy) * k(8); A.spin = turnTo(A.spin, A.spinTo, k(6)); A.look = A.look.map((v, i) => v + ((look[i] ?? 1) - v) * k(quick ? 9 : 4)); A.p.time.value = T; A.p.pose(T, {walk:A.walk, happy:A.happy, look:A.look, tired:A.tired}); A.holder.rotation.y = A.spin + yaw;
    A.stars.forEach((s, i) => { const a = T * .9 + i * 2.09; s.position.set(Math.sin(a) * .34, A.K.h * 2 + .12 + Math.sin(T * 1.7 + i) * .04, Math.cos(a) * .34); s.scale.setScalar((.075 + Math.sin(T * 3 + i * 2) * .012)); }); }
  const v = {canvas, scene, camera:cam, step(dt){ T += dt; set(); W.update(T, dt); bits.tick(dt); const a = cam.aspect;
    if (small){ me.spinTo = me.spin = (me.K.turn ?? .4) + Math.sin(T * .5) * .35; me.happyT = api.mood === "super" ? .1 : me.happyT; if (api.mood === "super" && Math.random() < dt * 1.5) bits.burst("star", me.top(), 2, {size:.09}); pose(me, dt, [Math.sin(T * .4) * .3, 0, 1]); const f = me.K.look || .46, d = 3.5 * Math.max(1, (me.K.wide || 1) / Math.max(.4, a)) * (.55 + .45 * me.s); cam.position.set(0, f * me.s + d * .13, d); cam.lookAt(0, f * me.s + .07, 0); return; }
    if (ball.visible){ const p = ball.position, b = ball.userData.v, r = reach(), g = ground(p.x, p.z) + BALL; b.y -= 5.2 * dt; p.addScaledVector(b, dt); if (p.y < g){ p.y = g; if (b.y < -.5) b.y *= -.62; else b.y = 0; b.x *= 1 - 3.3 * dt; b.z *= 1 - 3.3 * dt; } if (Math.abs(p.x) > r){ p.x = Math.sign(p.x) * r; b.x *= -.7; } if (p.z > .9 && b.z > 0) b.z *= -.6; if (p.z < -.7){ p.z = -.7; b.z = Math.abs(b.z) * .7; } const sp = Math.hypot(b.x, b.z); if (sp > .01) ball.rotateOnWorldAxis(V(b.z / sp, 0, -b.x / sp), sp * dt / BALL); }
    const down = think(me, 0, dt), h = me.holder.position, yaw = me.spin, eye = q => { const d = q.clone().sub(h); let r = Math.atan2(d.x, d.z) - yaw; r = Math.atan2(Math.sin(r), Math.cos(r)); return [clamp(r, -1, 1), clamp((me.H * 1.7 - d.y) * .9, -1, 1), 1]; };
    let near = null; for (const b of bubbles){ if (!b.visible) continue; const p = b.position; p.y += b.userData.s * dt; p.x += Math.sin(T * 1.6 + b.userData.i) * dt * .1; b.rotation.z = Math.sin(T + b.userData.i) * .2; if (p.y > 2.1){ b.visible = false; continue; } if (p.y > .2 && (!near || Math.abs(p.y - .9) < Math.abs(near.position.y - .9))) near = b; if (!me.goal && Math.hypot(p.x - h.x, p.z - h.z) < me.r * .85 && p.y > me.H * 1.4 && p.y < me.H * 2.3){ pop(b); me.happyT = Math.max(me.happyT, .5); } }
    // left alone, it finds something to do; hungry pets stay sleepy until someone plays
    const sleepy = api.mood === "sleepy" && !me.goal && !me.trick && me.happyT < 0 && !guest; tired += ((sleepy ? 1 : 0) - tired) * (1 - Math.exp(-2 * dt)); me.tired = tired; if (!me.goal && !me.trick && !guest && !sleepy){ wait -= dt; if (wait < 0){ wait = 9 + Math.random() * 9; if (Math.random() < .5 && !me.still) me.goal = {kind:"home2", x:(Math.random() - .5) * reach() * 1.1, z:(Math.random() - .5) * .5}; else me.happyT = .8; } }
    if (me.goal?.kind === "home2"){ if (go(me, me.goal.x, me.goal.z, dt, .5)){ me.goal = null; me.spinTo = me.K.turn ?? .45; } else me.walkTo = .7; }
    if (api.mood === "super" && Math.random() < dt * .5) bits.burst("star", me.top(), 1, {size:.09});
    let lt; if (me.goal) lt = [0, down, 1]; else if (tired > .5) lt = [0, .55, 1]; else if (near) lt = eye(near.position); else if (T - lookAt > 2.5 && W.flies[0]) lt = Math.sin(T * .35) > -.2 ? eye(W.flies[0].position) : [clamp(-me.spin, -1, 1), 0, 1]; else lt = [clamp(lookTo[0] - me.spin * .75, -1, 1), lookTo[1] * .5, 1];
    pose(me, dt, lt, me.goal);
    if (guest){ const g = guest, d2 = think(g, 1, dt); pose(g, dt, [0, d2, 1], true); g.left -= dt; if (g.left < 0 && g.goal?.kind !== "out"){ g.goal = {kind:"out"}; if (me.goal?.kind === "ball" || me.goal?.kind === "greet") me.goal = {kind:"home"}; bits.burst("heart", g.top(), 6); say("Bye bye! Come again soon!"); } if (g.done){ guest = null; g.free(); if (me.goal?.kind === "greet") me.goal = {kind:"home"}; } }
    const f = me.K.look || .48, wide = guest ? 1.35 : me.K.wide || 1.05, d = 4.1 * Math.max(1, wide / Math.max(.4, a) * .82); cam.position.set(0, f + d * .13, d); cam.lookAt(0, f + .10, -.1); }, gone(){ api.dispose(); }};
  const off = whenSlow(d => { me.layers(d); guest?.layers(d); });
  api.dispose = () => { if (api.disposed) return; api.disposed = true; off(); dropView(v); if (W?.group.parent === scene) scene.remove(W.group); me.free(); guest?.free(); freeUp(own); sun.shadow.map?.dispose(); };

  // touch: tap to pat or pop, drag sideways to turn; up and down still scrolls the page
  if (!small){ const ray = new THREE.Raycaster(), n = new THREE.Vector2(); let p = null; const aim = e => { const b = canvas.getBoundingClientRect(); n.set((e.clientX - b.left) / b.width * 2 - 1, -(e.clientY - b.top) / b.height * 2 + 1); ray.setFromCamera(n, cam); };
    canvas.addEventListener("pointerdown", e => { p = {x:e.clientX, y:e.clientY, m:0}; aim(e); const b = bubbles.filter(q => q.visible).map(q => [q, ray.ray.distanceToPoint(q.position) / (q.scale.x + .04)]).sort((x, y) => x[1] - y[1])[0]; if (b && b[1] < 1){ pop(b[0]); p.used = 1; } });
    canvas.addEventListener("pointermove", e => { const b = canvas.getBoundingClientRect(); lookTo = [clamp(((e.clientX - b.left) / b.width - .5) * 2, -1, 1), clamp(((e.clientY - b.top) / b.height - .4) * 2, -1, 1)]; lookAt = T; if (!p) return; const dx = e.clientX - p.x; p.x = e.clientX; p.m += Math.abs(dx) + Math.abs(e.clientY - p.y); p.y = e.clientY; if (!me.goal) me.spinTo += dx * .009; });
    canvas.addEventListener("pointerup", e => { const q = p; p = null; if (!q || q.used || q.m > 10) return; aim(e); if (ball.visible && ray.ray.distanceToPoint(ball.position) < BALL * 1.6) api.do("ball"); else api.do("pat"); }); canvas.addEventListener("pointercancel", () => { p = null; }); }
  set(); addView(v); api.view = v; api.ready = true; api.state = () => ({goal:me.goal?.kind || null, trick:me.trick?.k || null, x:me.holder.position.x, guest:!!guest, kicks, treat:!!treat, tired, bubbles:bubbles.filter(b => b.visible).length}); if (!small) me.happyT = 1.2;
}
