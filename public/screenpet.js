// Salah Tracker — the pet that lives in the town under the sky, at the top of the Salah page (so it never covers words). It runs in to say salam when the app opens, gallops over and jumps
// when a prayer is ticked, does a victory lap when all 5 are done, sleeps in its corner at night, and a buddy's pet can
// come over to play. Each pet is a small see-through 3D box (its own little canvas) that moves along the ground.
import { petRig } from "/pet3d.js";
import { sfx, PET_SOUND } from "/sounds.js";

const W = 150, H = 126;                 // size of a pet's box on screen (CSS px)
const SIZE = .82;                       // how big it looks in the scene
const RUN = 210, WALK = 55;             // px per second
const wait = ms => new Promise(r => setTimeout(r, ms));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------- one pet on screen ----------
async function makePet(type, level){
  const rig = await petRig(type), {THREE} = rig;
  const box = document.createElement("div"); box.className = "spet";
  const renderer = new THREE.WebGLRenderer({antialias:true, alpha:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); renderer.setSize(W, H, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
  box.append(renderer.domElement);
  const hit = document.createElement("button"); hit.type = "button"; hit.className = "spet-hit"; hit.setAttribute("aria-label", "Pat your pet"); box.append(hit);
  const scene = new THREE.Scene(), pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new rig.RoomEnvironment(), .04).texture;
  scene.add(new THREE.HemisphereLight("#EAF3FF", "#9CC98A", .9));
  const sun = new THREE.DirectionalLight("#FFF1DC", 2); sun.position.set(2, 4, 3); scene.add(sun);
  const rim = new THREE.DirectionalLight("#FFFFFF", 1.1); rim.position.set(-2, 3, -4); scene.add(rim);
  const camera = new THREE.PerspectiveCamera(28, W / H, .1, 30); camera.position.set(0, .8, 4.3); camera.lookAt(0, .5, 0);
  const s = Math.min(1, 1.55 / Math.max(1, rig.length)) * (.85 + Math.min(level, 10) * .015);
  rig.holder.scale.setScalar(s); scene.add(rig.holder);
  // soft shadow on the "ground"
  const cv = document.createElement("canvas"); cv.width = cv.height = 64; const g = cv.getContext("2d"), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, "rgba(0,0,0,.35)"); gr.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.3 * s * Math.max(1, rig.length), .7 * s), new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(cv), transparent:true, depthWrite:false}));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = .005; scene.add(shadow);
  const v = new THREE.Vector3(0, 0, 0).project(camera), groundPx = (v.y * .5 + .5) * H;   // where the paws touch, from the box bottom

  const A = rig.actions; let current = null;
  const play = (name, fade = .25) => {
    const a = A[name] || (name === "run" ? A.walk : null) || A.idle; if (!a || a === current) return;
    a.reset().setEffectiveWeight(1).fadeIn(fade).play(); current?.fadeOut(fade); current = a;
  };
  rig.mixer.addEventListener("finished", e => { if (e.action === A.happy){ current = null; P.happyT = 0; P.anim(); } });

  const P = {box, hit, type, x:-200, y:8, dir:1, ry:.5, mode:"idle", speed:0, target:null, done:null, hopT:0, hopH:0, happyT:0, spin:0, t:0, gone:false,
    // which animation fits what it's doing now
    anim(){
      if (P.happyT > 0 && A.happy) return play("happy", .15);
      if (P.mode === "run") { play("run"); if (current && !A.run) current.timeScale = 1.7; else if (current) current.timeScale = type === "rabbit" ? 1.8 : 1; return; }
      if (P.mode === "walk") { play("walk"); if (current) current.timeScale = 1; return; }
      if (P.mode === "sleep" || P.mode === "sad") { play("sleep"); if (current) current.timeScale = .5; return; }
      play("idle");
    },
    moveTo(x, fast){ return new Promise(res => { P.done?.(); P.target = x; P.mode = fast ? "run" : "walk"; P.speed = fast ? RUN : WALK; P.done = res; P.anim(); }); },
    stop(){ P.target = null; P.done?.(); P.done = null; if (P.mode === "run" || P.mode === "walk") P.mode = "idle"; P.anim(); },
    hop(h = 34){ P.hopT = .5; P.hopH = h; sfx("hop"); },
    happy(){ P.happyT = 1.2; P.hop(28); P.anim(); },
    face(d){ P.dir = d; },
    bubble(text, ms = 2600){
      box.querySelector(".spet-bubble")?.remove(); if (!text) return;
      const b = document.createElement("div"); b.className = "spet-bubble"; b.textContent = text; box.append(b);
      if (ms) setTimeout(() => b.remove(), ms);
    },
    heart(){ const h = document.createElement("img"); h.src = "/img/e-heart.png"; h.alt = ""; h.className = "spet-heart"; h.style.left = `${40 + Math.random() * 40}%`; box.append(h); setTimeout(() => h.remove(), 1300); },
    update(dt){
      P.t += dt;
      if (P.target != null){
        const d = P.target - P.x;
        if (Math.abs(d) < 3){ P.x = P.target; const r = P.done; P.target = null; P.done = null; P.mode = "idle"; P.anim(); r?.(); }
        else { P.dir = Math.sign(d); P.x += Math.sign(d) * Math.min(Math.abs(d), P.speed * dt); }
      }
      // turn: sideways while moving, three-quarters towards you while standing
      const moving = P.mode === "run" || P.mode === "walk";
      const want = moving ? P.dir * (Math.PI / 2 - .45) : P.dir * .55;
      P.ry += (want - P.ry) * (1 - Math.exp(-8 * dt));
      if (P.spin > 0){ P.spin = Math.max(0, P.spin - dt * 7); }
      rig.holder.rotation.y = P.ry + P.spin;
      if (P.hopT > 0) P.hopT = Math.max(0, P.hopT - dt);
      if (P.happyT > 0 && !A.happy) P.happyT -= dt;
      const hopY = P.hopT > 0 ? Math.sin((1 - P.hopT / .5) * Math.PI) * P.hopH : 0;
      box.style.transform = `translate(${Math.round(P.x - W / 2)}px, ${-Math.round(P.y - groundPx * SIZE + hopY)}px) scale(${SIZE})`;
      shadow.scale.setScalar(1 - Math.min(.5, hopY / 80));
      rig.anim?.reset?.(); rig.mixer.update(dt);
      rig.anim?.update(dt, P.t, {walking:moving, speed:moving ? 1 : 0, speedRaw:moving ? (P.mode === "run" ? 1.2 : .45) : 0, happy:P.happyT, sleepy:P.mode === "sleep"});
      renderer.render(scene, camera);
    },
    dispose(){ P.gone = true; P.done?.(); rig.mixer.stopAllAction(); renderer.dispose(); renderer.forceContextLoss?.(); box.remove(); },
  };
  P.anim();
  return P;
}

// ---------- the controller ----------
// ctx: {visible() → bool, pet() → {type, name, level}, kidName(), isNight(), missedName() → name of a missed prayer today or null}
export function initScreenPet(ctx){
  let pet = null, key = "", loading = false, raf = 0, last = 0, token = 0, idleT = 12, greeted = false, visitor = null;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const layer = document.createElement("div"); layer.id = "pet-layer"; (document.getElementById("sky") || document.body).append(layer);
  let seen = true; new IntersectionObserver(e => { seen = e[e.length - 1].isIntersecting; }).observe(layer);   // rest while scrolled away
  const wide = () => layer.clientWidth || 340;
  const ground = () => document.body.classList.contains("has-now") ? 34 : 30;   // just above the card that overlaps the scene
  const home = () => clamp(wide() * .3, 96, 300);
  const near = x => clamp(x, 60, wide() - 60);

  // run a little "play" of moves; starting a new one stops the old one
  const run = fn => { const my = ++token; idleT = 14 + Math.random() * 8;
    const live = () => { if (my !== token || !pet || pet.gone) throw 0; };
    fn(live).catch(() => {}); };
  const step = async (live, p) => { await p; live(); };

  const loop = ts => {
    raf = requestAnimationFrame(loop);
    if (document.hidden || !seen || !pet){ last = 0; return; }
    const dt = Math.min(.05, (ts - (last || ts)) / 1000); last = ts;
    pet.y = visitor ? visitor.y = ground() : ground();
    pet.update(dt); visitor?.update(dt);
    // left alone: now and then it strolls a little, or naps at night
    if (pet.mode === "idle" && pet.target == null && !visitor){
      idleT -= dt;
      if (idleT <= 0){
        if (ctx.isNight()) return goSleep();
        run(async live => { await step(live, pet.moveTo(near(home() + (Math.random() * 140 - 20)), false)); await step(live, wait(2500)); });
      }
    }
  };
  const goSleep = () => run(async live => {
    if (Math.abs(pet.x - home()) > 4) await step(live, pet.moveTo(home(), false));
    pet.face(1); pet.mode = "sleep"; pet.anim(); pet.bubble("Zzz…", 0); sfx("snore");
  });

  async function sync(){
    const want = ctx.visible() ? ctx.pet() : null, k = want ? want.type : "";
    if (k === key) return;
    key = k; pet?.dispose(); pet = null;
    if (!want) return;
    if (loading) return; loading = true;
    try {
      const p = await makePet(want.type, want.level || 1);
      if (key !== k){ p.dispose(); return; }
      pet = p; layer.append(p.box); p.y = ground();
      p.hit.addEventListener("click", tap);
      if (!raf) raf = requestAnimationFrame(loop);
      greet();
    } catch { /* no WebGL or the model didn't load: no screen pet, nothing breaks */ }
    finally { loading = false; }
  }

  let taps = 0;
  function tap(){
    if (!pet) return;
    const name = ctx.pet()?.name || "Your pet";
    if (pet.mode === "sleep"){ pet.hop(10); pet.bubble(`Shh… ${name} is sleeping. See you at Fajr!`, 2200); return; }
    taps++; pet.stop(); pet.happy(); pet.heart(); sfx(PET_SOUND[pet.type] || "pop");
    if (taps % 3 === 0){ pet.spin = Math.PI * 2; pet.bubble(["Wheee!", "Look, a spin!", "Again!"][taps / 3 % 3 | 0], 1400); }
    idleT = 10;
  }

  function greet(){
    if (!pet) return;
    if (greeted || reduce){ pet.x = home(); pet.mode = "idle"; pet.anim(); if (ctx.isNight()) goSleep(); return; }
    greeted = true;
    pet.x = -60;
    run(async live => {
      await step(live, wait(500));
      await step(live, pet.moveTo(near(wide() * .45), true));
      pet.happy(); sfx(PET_SOUND[pet.type] || "pop");
      pet.bubble(`Salam, ${ctx.kidName()}!`, 2400);
      await step(live, wait(2600));
      const missed = ctx.missedName();
      if (missed){ pet.mode = "sad"; pet.anim(); pet.bubble(`I missed you at ${missed}… let's pray the next one together!`, 3400); await step(live, wait(3500)); pet.mode = "idle"; pet.anim(); }
      await step(live, pet.moveTo(home(), false));
      if (ctx.isNight()) goSleep();
    });
  }

  // a prayer was ticked: gallop to it and jump
  function cheer(x){
    if (!pet || visitor) return;
    run(async live => {
      if (pet.mode === "sleep"){ pet.bubble(""); pet.mode = "idle"; }
      await step(live, pet.moveTo(near(x == null ? wide() * .7 : x - layer.getBoundingClientRect().left), true));
      pet.happy(); pet.heart();
      pet.bubble(["Yay!", "MashaAllah!", "Great job!", "Yum, food!", "Well done!"][Math.random() * 5 | 0], 1800);
      await step(live, wait(1800));
      await step(live, pet.moveTo(home(), false));
      if (ctx.isNight()) goSleep();
    });
  }
  // all 5 done: a victory lap
  function celebrate(){
    if (!pet || visitor) return;
    run(async live => {
      if (pet.mode === "sleep"){ pet.bubble(""); pet.mode = "idle"; }
      pet.bubble("All 5! Victory lap!", 2200);
      if (!reduce){
        await step(live, pet.moveTo(wide() - 70, true)); pet.hop(40);
        await step(live, wait(350));
        await step(live, pet.moveTo(70, true)); pet.hop(40);
        await step(live, wait(350));
      }
      await step(live, pet.moveTo(near(wide() / 2), true));
      pet.happy(); pet.heart(); sfx("win");
      pet.bubble("You're a star!", 2000);
      await step(live, wait(900)); pet.happy(); pet.heart();
      await step(live, wait(1600));
      await step(live, pet.moveTo(home(), false));
      if (ctx.isNight()) goSleep();
    });
  }
  function sad(prayer){
    if (!pet || visitor) return;
    run(async live => {
      pet.stop(); pet.mode = "sad"; pet.anim(); pet.bubble(prayer ? `Oh no, ${prayer}… next time!` : "Oh no… next time!", 2400);
      await step(live, wait(2600)); pet.mode = "idle"; pet.anim();
      if (ctx.isNight()) goSleep();
    });
  }

  // A buddy's pet comes over to play: it runs in from the right, they meet in the middle, hop and play, then it runs home.
  async function visit(friend){
    if (!pet || visitor || !friend?.type) return false;
    let v;
    try { v = await makePet(friend.type, friend.level || 1); } catch { return false; }
    if (!pet){ v.dispose(); return false; }
    visitor = v; layer.append(v.box); v.x = wide() + 70; v.y = ground(); v.dir = -1;
    v.hit.addEventListener("click", () => { v.happy(); v.heart(); sfx(PET_SOUND[v.type] || "pop"); });
    const mid = wide() / 2, gap = Math.min(70, wide() * .16);
    run(async live => {
      if (pet.mode === "sleep"){ pet.bubble(""); pet.mode = "idle"; }
      v.bubble(`${friend.petName} is here!`, 2400);
      await step(live, Promise.all([pet.moveTo(mid - gap, true), v.moveTo(mid + gap, true)]));
      pet.face(1); v.face(-1);
      pet.happy(); await step(live, wait(250)); v.happy(); pet.heart(); v.heart(); sfx(PET_SOUND[v.type] || "pop");
      pet.bubble("Salam!", 1500); await step(live, wait(1500));
      v.bubble(`${friend.owner} says hi!`, 1800); await step(live, wait(1800));
      // a little game of chase
      if (!reduce){
        await step(live, Promise.all([v.moveTo(near(60), true), wait(350).then(() => pet.moveTo(near(150), true))]));
        await step(live, Promise.all([v.moveTo(near(wide() - 60), true), wait(350).then(() => pet.moveTo(near(wide() - 150), true))]));
      }
      pet.face(1); v.face(-1); pet.happy(); v.happy(); pet.heart(); v.heart();
      v.bubble("Bye! See you soon!", 1600); await step(live, wait(1700));
      await step(live, Promise.all([v.moveTo(wide() + 90, true), pet.moveTo(home(), false)]));
    });
    // tidy up the visitor whether the play finished or was interrupted
    const end = Date.now() + 25000;
    (async () => { while (visitor === v && Date.now() < end && !(v.x > wide() + 80)) await wait(300); v.dispose(); if (visitor === v) visitor = null; })();
    return true;
  }

  return {sync, cheer, celebrate, sad, visit, has:() => !!pet};
}
