// Salah Tracker — prayer pet. Every prayer feeds the pet (1 food each, bonus prayers too); food makes it grow.
// Today's prayers set its mood. It lives in a playground (zoo/playground.js): ball, treats, bubbles, tricks and walks.
export const PETS = {
  cat:    {name:"Kitty",       img:"zoo-cat",     note:"soft & cuddly"},
  dog:    {name:"Puppy",       img:"zoo-dog",     note:"loves bones"},
  rabbit: {name:"Bunny",       img:"zoo-rabbit",  note:"loves carrots"},
  fox:    {name:"Fox",         img:"zoo-fox",     note:"quick & clever"},
  husky:  {name:"Husky",       img:"zoo-husky",   note:"big & fluffy"},
  penguin:{name:"Penguin",     img:"zoo-penguin", note:"a fluffy chick"},
  pelican:{name:"Pelican",     img:"zoo-pelican", note:"loves fish"},
  parrot: {name:"Parrot",      img:"zoo-parrot",  note:"loves to dance"},
  pony:   {name:"Pony",        img:"zoo-pony",    note:"leaps & trots"},
  frog:   {name:"Froggy",      img:"zoo-frog",    note:"jumps around"},
  plant:  {name:"Sunflower",   img:"zoo-plant",   plant:true, note:"grows flowers"},
};
// Pets we no longer offer move to the closest one we have. (Saved data is never changed.)
const OLD = {chick:"parrot", dragon:"parrot", turtle:"frog", unicorn:"pony"};
export const petType = t => PETS[t] ? t : (OLD[t] || "dog");
// Food needed for each level (level 1 = 0 food)
const LEVELS = [0, 8, 20, 40, 70, 110, 160, 230, 320, 450];
export function levelFor(food){ let l = 1; LEVELS.forEach((need, i) => { if (food >= need) l = i + 1; }); return l; }
export const nextNeed = level => LEVELS[level] ?? null;
const imgFor = type => PETS[petType(type)].img;

const HAPPY = ["Hehe, that tickles!", "I love you!", "Yay! More pats!", "You're my best friend!", "Purr-fect!", "MashaAllah, you prayed today!", "Wheee!"];
const PLANT_HAPPY = ["Thank you for the water!", "I'm growing so tall!", "Ahh, sunshine!", "Leaves feel happy!"];

// ctx: {el, img, me(), food(uid), todayCount(uid), nextPrayerName(), confetti, toast, save(pet)}
export function petPanel(ctx){
  const {el, img} = ctx, me = ctx.me(), pet = me.pet, tabs = ctx.corner?.() || null;
  const head = el("div",{class:"sec-title"}, img("e-hearts"), el("div",{}, el("h2",{}, pet ? pet.name : "Adopt a pet!"), el("div",{class:"small muted"}, pet ? "Every prayer feeds your pet and helps it grow." : "Choose a pet. Each prayer you pray feeds it and makes it grow!")));
  if (!pet) return el("section",{class:"panel stack", id:"pet"}, tabs, head, choosePet(ctx));
  const food = ctx.food(me.uid), level = levelFor(food), need = nextNeed(level), prev = LEVELS[level - 1];
  const today = ctx.todayCount(me.uid), info = PETS[petType(pet.type)];
  const mood = today >= 5 ? "super" : today >= 3 ? "happy" : today >= 1 ? "ok" : "sleepy";
  const say = mood === "super" ? (info.plant ? "I'm blooming! All 5 prayers today! ✨" : "Best day ever! All 5 prayers! ✨")
    : mood === "sleepy" ? `I'm hungry… pray ${ctx.nextPrayerName() || "your next prayer"} to feed me!`
    : mood === "ok" ? `Yum! ${today} prayer${today > 1 ? "s" : ""} today. More please!` : `So happy! Only ${5 - today} more today!`;
  const scene = petScene(ctx, petType(pet.type), level, mood, false, me.uid);
  const bubble = el("div",{class:"pet-bubble"}, say);
  scene.onPetLine = line => { bubble.textContent = line; };
  const walk = el("button",{type:"button", class:"play-btn", "aria-pressed":String(!!scene.strolling), onclick:() => scene.play("walk")}, info.plant ? "Sway" : "Walk");
  scene.onStroll = on => walk.setAttribute("aria-pressed", String(on));
  const play = el("div",{class:"play-row", role:"group", "aria-label":`Play with ${pet.name}`},
    [["ball", "Ball"], ["treat", info.plant ? "Water" : "Treat"], ["bubbles", "Bubbles"], ["trick", "Trick"]].map(([k, n]) => el("button",{type:"button", class:"play-btn", onclick:() => scene.play(k)}, n)), walk);
  const place = petPlace(), places = el("div",{class:"seg", role:"group", "aria-label":"Place to play"}, Object.entries(PLACES).map(([k, n]) => el("button",{type:"button", "aria-pressed":String(k === place),
    onclick:e => { setPlace(k); e.currentTarget.parentNode.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(b === e.currentTarget))); }}, n)));
  return el("section",{class:"panel stack", id:"pet"}, tabs,
    tabs ? null : head,
    el("div",{class:"pet-stage"}, bubble, el("div",{class:"pet-frame"}, scene, el("span",{class:"lvl-chip pet-lvl"}, `Level ${level}`)), play),
    el("div",{},
      el("div",{class:"track"}, el("i",{style:`width:${need ? Math.min(100, (food - prev) / (need - prev) * 100) : 100}%;background-color:var(--ok)`})),
      el("div",{class:"small muted", style:"margin-top:4px;display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"},
        el("span",{}, need ? `${need - food} more prayer${need - food === 1 ? "" : "s"} to reach Level ${level + 1}` : "Max level! Your pet is a legend 🌟"),
        el("span",{class:"num"}, `${food} food so far`))),
    el("div",{class:"row", style:"justify-content:space-between"},
      places,
      el("button",{class:"linkbtn", onclick:() => ctx.openChooser()}, "Rename or change pet")),
    ctx.openShop ? el("button",{class:"btn primary", style:"align-self:flex-start", onclick:() => ctx.openShop()}, img("s-bag"), `Pet shop · ⭐ ${ctx.stars()} stars`) : null);
}

// Where the pet plays: a choice kept on this phone or computer.
const PLACES = {garden:"Garden", beach:"Beach", snow:"Snow"};
export const petPlace = () => { try { const p = localStorage.getItem("salah-pet-place"); return PLACES[p] ? p : "garden"; } catch { return "garden"; } };
function setPlace(p){ try { localStorage.setItem("salah-pet-place", p); } catch {} for (const a of live.values()) a.api?.setPlace(p); }

// Live 3D pets are kept between page refreshes so they carry on where they were. The 3D code (zoo/) loads the first time a pet is shown.
const live = new Map(); let zoo = null;
const loadZoo = () => zoo ||= import("/zoo/playground.js").catch(e => { zoo = null; throw e; });
export const mainPet = () => { for (const a of live.values()) if (a.main && a.api?.ready && !a.api.disposed && a.wrap.isConnected) return a.api; return null; };
export function petScene(ctx, type, level, mood, small = false, key = ""){
  type = petType(type);
  const items = !small && key && key === ctx.me?.()?.uid ? ctx.me().shop || null : null;   // shop hat, toy and garden thing
  const {el, img} = ctx, info = PETS[type], k = `${key}|${type}|${level}|${small}|${items?.hat || ""}|${items?.toy || ""}|${items?.deco || ""}`;
  let a = live.get(k);
  if (!a || a.api?.disposed){
    for (const [q, o] of live) if (o.api?.disposed || (!small && o.main && o.key === key && o.api)) { o.api?.dispose(); live.delete(q); }
    const wrap = el("div",{class:`pet-home pet-3d ${small ? "small" : ""}`}, img(imgFor(type), "pet-wait")), zzz = img("e-zzz", "pet-zzz3d");
    a = {wrap, zzz, api:null, mood, main:!small, key}; live.set(k, a);
    const fail = () => { const flat = flatScene(ctx, type, level, a.mood, small); flat.play = () => flat.pat(); flat.onPetLine = l => wrap.onPetLine?.(l); wrap.replaceChildren(...flat.childNodes); wrap.className = flat.className; wrap.play = () => flat.pat(); };
    wrap.play = k => a.api?.do(k);
    loadZoo().then(({createPet3D}) => {
      a.api = createPet3D({type, level, mood:a.mood, small, items, place:petPlace(), onSay:l => wrap.onPetLine?.(l), onFail:fail,
        onPet:() => { const lines = info.plant ? PLANT_HAPPY : HAPPY; wrap.onPetLine?.(lines[Math.random()*lines.length | 0]); }});
      a.api.onStroll = on => { wrap.strolling = on; wrap.onStroll?.(on); };
      wrap.append(a.api.el, zzz); const t = setInterval(() => { if (a.api.ready || a.api.disposed){ clearInterval(t); wrap.querySelector(".pet-wait")?.remove(); } }, 60);
    }).catch(e => { console.warn("pet", e); fail(); live.delete(k); });
  }
  a.mood = mood; a.api?.setMood(mood);
  a.zzz.hidden = !(mood === "sleepy" && !small);
  return a.wrap;
}

// Fallback (no 3D support): picture-based garden.
function flatScene(ctx, type, level, mood, small = false){
  const {el, img} = ctx, info = PETS[type] || PETS.cat;
  const scale = Math.min(1.25, .7 + level * .06);
  const sprite = img(imgFor(type), "pet-img");
  const extras = el("div",{class:"pet-extras"},
    level >= 3 ? img("pet-ribbon", "pet-acc ribbon") : null,
    level >= 5 ? img("crown", "pet-acc crown") : null);
  const body = el("div",{class:`pet-body ${info.plant ? "is-plant" : ""} mood-${mood}`, style:`--s:${scale}`}, sprite, extras);
  const walker = el("div",{class:"pet-walker", role:"button", tabindex:"0", "aria-label":"Pet your pet"}, body,
    mood === "sleepy" ? img("e-zzz", "pet-zzz") : null);
  const scene = el("div",{class:`pet-home ${small ? "small" : ""}`, style:"--ground:#A8DD8A"},
    img("cloud", "deco c1"), img("cloud", "deco c2"), level >= 4 ? img("butterfly2", "deco bf") : null,
    level >= 7 ? img("sparkles", "deco sp") : null, walker);
  // wandering
  let x = 50, alive = true;
  if (!info.plant && !small){
    const wander = () => {
      if (!alive || !scene.isConnected) return;
      const nx = 15 + Math.random() * 70, right = nx > x;
      body.classList.toggle("face-right", right); walker.classList.add("walking");
      walker.style.left = `${nx}%`; x = nx;
      setTimeout(() => walker.classList.remove("walking"), 1600);
      setTimeout(wander, mood === "sleepy" ? 6000 : 2600 + Math.random() * 2200);
    };
    setTimeout(wander, 800);
  }
  const pat = () => {
    if (small) return;
    body.classList.remove("jump"); void body.offsetWidth; body.classList.add("jump");
    for (let i = 0; i < 6; i++){
      const h = img(info.plant ? "droplet" : "e-heart", "pet-heart");
      h.style.left = `${x + (Math.random() * 16 - 8)}%`; h.style.animationDelay = `${i * 70}ms`; h.style.setProperty("--dx", `${Math.random() * 60 - 30}px`);
      scene.append(h); setTimeout(() => h.remove(), 1500);
    }
    const lines = info.plant ? PLANT_HAPPY : HAPPY;
    scene.onPetLine?.(lines[Math.random() * lines.length | 0]);
  };
  scene.pat = pat; walker.addEventListener("click", pat);
  walker.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") pat(); });
  return scene;
}

export function choosePet(ctx, current){
  const {el, img} = ctx;
  let type = current?.type ? petType(current.type) : "cat", name = current?.name || "";
  const nameIn = el("input",{id:"pet-name", maxlength:"16", placeholder:"Give your pet a name", value:name});
  const grid = el("div",{class:"pet-pick"}, Object.entries(PETS).map(([k, p]) => el("button",{type:"button", class:"pp", "aria-pressed":String(k === type),
    onclick:e => { type = k; grid.querySelectorAll(".pp").forEach(b => b.setAttribute("aria-pressed", String(b === e.currentTarget))); if (!nameIn.value || Object.values(PETS).some(x => x.name === nameIn.value)) nameIn.value = p.name; }},
    img(p.img), el("b",{}, p.name), el("span",{}, p.note))));
  if (!nameIn.value) nameIn.value = PETS[type].name;
  return el("div",{class:"stack", style:"gap:12px"}, grid,
    el("div",{class:"field"}, el("label",{for:"pet-name"},"Name"), nameIn),
    el("button",{class:"btn primary", onclick:() => {
      const n = nameIn.value.trim() || PETS[type].name;
      ctx.save({type, name:n, since:current?.since || new Date().toISOString().slice(0,10)});
    }}, img("e-hearts"), current ? "Save" : "Adopt!"));
}
