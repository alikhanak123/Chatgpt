// Salah Tracker — Mystery Gift boxes: collectible plushies ("stuffies") in blind boxes.
// A box is earned for every full day of prayers (from GIFT_START), plus one welcome box; more can be bought with stars.
// The child picks the box style they like (we never guess from boy/girl). Older kids (9+) also get the Glow Squad series.
// Saved on users/{uid}.gifts = {style, opened, bought, got:{id:count}}.
export const GIFT_START = "2026-12-16";
export const BOX_PRICE = 10;   // stars

// rarity: c = common, r = rare, s = super rare, x = secret (golden)
const RARITY = {c:{name:"Common", w:60}, r:{name:"Rare", w:28}, s:{name:"Super rare", w:10}, x:{name:"Secret", w:2}};
export const SERIES = {
  sparkle:{name:"Sparkle & Sweet", note:"Unicorns, bunnies, sweet treats", icon:"unicorn", col:["#FFD6EC", "#E9D5FF"], items:[
    ["Sprinkles", "Unicorn", "unicorn", "r"], ["Bunbun", "Bunny", "bunny", "c"], ["Flutter", "Butterfly", "butterfly", "c"], ["Cupcake Coco", "Cupcake", "av-cupcake", "c"],
    ["Berry", "Strawberry", "av-strawberry", "c"], ["Scoops", "Ice cream", "av-icecream", "r"], ["Rainbow Rae", "Rainbow", "av-rainbow", "s"], ["Sunny", "Sunflower", "av-sunflower", "c"],
    ["Mochi", "Kitten", "cat", "c"], ["Peep", "Chick", "chick", "r"], ["Melon Mo", "Watermelon", "av-watermelon", "c"], ["Golden Sprinkles", "Secret golden unicorn", "unicorn", "x"]]},
  cosy:{name:"Cosy Critters", note:"Cuddly bears, pandas, penguins", icon:"panda", col:["#FFE9C7", "#D7F0FF"], items:[
    ["Honey", "Teddy bear", "bear", "c"], ["Bamboo", "Panda", "panda", "c"], ["Gumleaf", "Koala", "koala", "r"], ["Waddles", "Penguin", "penguin", "c"],
    ["Peanut", "Hamster", "hamster", "c"], ["Hoot", "Owl", "owl", "r"], ["Biscuit", "Puppy", "dog", "c"], ["Ember", "Fox", "fox", "c"],
    ["Shelly", "Turtle", "turtle", "r"], ["Splash", "Dolphin", "dolphin", "s"], ["Lily", "Frog", "frog", "c"], ["Golden Honey", "Secret golden bear", "bear", "x"]]},
  cool:{name:"Cool Crew", note:"Dinos, dragons, robots, space", icon:"dino", col:["#D2F5E3", "#D6E4FF"], items:[
    ["Rex", "Dinosaur", "dino", "c"], ["Blaze", "Dragon", "pet-dragon", "s"], ["Bolt", "Robot", "av-robot", "r"], ["Cosmo", "Astronaut", "av-astronaut", "r"],
    ["Orbit", "Planet", "av-planet", "c"], ["Zoom", "Rocket", "rocket", "c"], ["Roary", "Lion", "lion", "c"], ["Stripes", "Tiger", "tiger", "c"],
    ["Howl", "Wolf", "pet-wolf", "r"], ["Banana Bo", "Monkey", "monkey", "c"], ["Ninja Nate", "Ninja", "av-ninja", "c"], ["Golden Blaze", "Secret golden dragon", "pet-dragon", "x"]]},
  glow:{name:"Glow Squad", note:"Neon glow-in-the-dark (age 9+)", icon:"gem", col:["#2B2F7A", "#5B2A86"], dark:true, minAge:9, items:[
    ["Nova", "Glow unicorn", "unicorn", "r"], ["Pulse", "Glow butterfly", "butterfly2", "c"], ["Gemma", "Glow gem", "gem", "c"], ["Comet", "Glow rocket", "rocket", "c"],
    ["Echo", "Glow dolphin", "dolphin", "c"], ["Zap", "Glow frog", "frog", "c"], ["Luna", "Glow planet", "av-planet", "r"], ["Pixel", "Glow robot", "av-robot", "c"],
    ["Aurora", "Glow peacock", "pet-peacock", "s"], ["Spark", "Glow fox", "fox", "c"], ["Neo", "Glow astronaut", "av-astronaut", "r"], ["Golden Nova", "Secret golden unicorn", "unicorn", "x"]]},
};
for (const [sk, s] of Object.entries(SERIES)) s.items = s.items.map(([name, kind, pic, rar], i) => ({id:`${sk}${i + 1}`, series:sk, name, kind, pic, rar}));
const ITEM = Object.fromEntries(Object.values(SERIES).flatMap(s => s.items.map(it => [it.id, it])));
const stylesFor = age => Object.entries(SERIES).filter(([, s]) => !s.minAge || (age != null && age >= s.minAge));

function pickItem(series){
  const items = SERIES[series].items, total = items.reduce((a, it) => a + RARITY[it.rar].w / items.filter(x => x.rar === it.rar).length, 0);
  let r = Math.random() * total;
  for (const it of items){ r -= RARITY[it.rar].w / items.filter(x => x.rar === it.rar).length; if (r <= 0) return it; }
  return items[0];
}

// A plushie: the 3D emoji sewn onto a soft round cushion, with a little heart tag.
export function plush(ctx, it, size = 96, extra = ""){
  const s = SERIES[it.series];
  return ctx.el("div",{class:`plush r-${it.rar} ${s.dark ? "dark" : ""} ${extra}`, style:`--pw:${size}px;--p1:${s.col[0]};--p2:${s.col[1]}`},
    ctx.img(it.pic, "plush-pic"), el2(ctx, "span", "plush-tag", "♥"));
}
const el2 = (ctx, tag, cls, txt) => ctx.el(tag, {class:cls}, txt);

// ctx: {el, img, modal, toast, confetti, sfx, me(), age, earned() boxes earned so far, stars(),
//       save(patch for gifts object, extra) → Promise, buy() → Promise}
export function giftsState(ctx){
  const g = ctx.me().gifts || {};
  const earned = ctx.earned() + (+g.bought || 0), opened = +g.opened || 0;
  return {g, earned, opened, left:Math.max(0, earned - opened), got:g.got || {}};
}
export function giftCard(ctx){
  const {el, img} = ctx, st = giftsState(ctx), style = st.g.style && SERIES[st.g.style];
  const have = Object.keys(st.got).length, all = Object.keys(ITEM).length;
  return el("section",{class:"panel gift-card", id:"gifts"},
    el("button",{class:`gift-box ${st.left ? "has" : ""}`, onclick:() => openGifts(ctx), "aria-label":"Open mystery gifts"}, img("gift"), st.left ? el("span",{class:"gift-n"}, String(st.left)) : null),
    el("div",{style:"flex:1;min-width:0"},
      el("b",{}, "Mystery Gift"),
      el("div",{class:"small muted"}, st.left ? `You have ${st.left} box${st.left > 1 ? "es" : ""} to open!` : "Pray all 5 prayers in a day to win a box"),
      el("div",{class:"small"}, style ? `${style.name} · ${have} of ${all} plushies collected` : "Collect cute plushies!")),
    el("button",{class:`btn ${st.left ? "primary" : "ghost"} sm`, onclick:() => openGifts(ctx)}, st.left ? "Open" : "My plushies"));
}

export function openGifts(ctx, startAt){
  const {el, img, modal, sfx} = ctx;
  modal(close => {
    const box = el("div",{class:"stack gift-modal"});
    const st = () => giftsState(ctx);
    const head = (title, sub) => el("div",{class:"sec-title"}, img("gift"), el("div",{}, el("h2",{}, title), sub ? el("div",{class:"small muted"}, sub) : null));

    const chooseStyle = () => {
      const age = ctx.age;
      box.replaceChildren(head("Pick your box style", "Which plushies do you like best? You can change it any time."),
        el("div",{class:"style-pick"}, stylesFor(age).map(([k, s]) => el("button",{type:"button", class:`sp ${st().g.style === k ? "on" : ""} ${s.dark ? "dark" : ""}`, style:`--p1:${s.col[0]};--p2:${s.col[1]}`,
          onclick:async () => { sfx("pop"); await ctx.save({style:k}); main(); }},
          el("div",{class:"sp-row"}, s.items.slice(0, 3).map(it => img(it.pic))), el("b",{}, s.name), el("span",{}, s.note)))),
        el("div",{class:"actions"}, el("button",{class:"btn ghost", onclick:() => st().g.style ? main() : close()}, st().g.style ? "Back" : "Later")));
    };

    const main = () => {
      const s = st(); if (!s.g.style || !SERIES[s.g.style]) return chooseStyle();
      const series = SERIES[s.g.style];
      const stage = el("div",{class:"gift-stage"});
      const canBuy = ctx.stars() >= BOX_PRICE;
      box.replaceChildren(head("Mystery Gift", `${series.name} boxes · ${s.left} to open`), stage,
        el("div",{class:"small muted", style:"text-align:center"}, "A new box for every day you pray all 5 prayers."),
        el("div",{class:"actions", style:"flex-wrap:wrap;justify-content:center"},
          el("button",{class:"btn ghost sm", onclick:() => album(s.g.style)}, img("sparkles"), "My collection"),
          el("button",{class:"btn ghost sm", onclick:chooseStyle}, img("palette"), "Box style"),
          el("button",{class:"btn ghost sm", disabled:!canBuy, title:canBuy ? "" : `You need ${BOX_PRICE} stars`, onclick:async () => {
            try { await ctx.buy(); sfx("coin"); ctx.toast(`Bought a box for ${BOX_PRICE} stars!`, "gift"); main(); } catch { ctx.toast("Couldn't buy. Try again.", "lock"); } }}, img("star"), `Buy a box · ${BOX_PRICE} stars`),
          el("button",{class:"btn primary sm", onclick:close}, "Close")));
      if (!s.left){ stage.append(el("div",{class:"gift-empty"}, img("gift", "gift-big off"), el("b",{}, "No boxes right now"), el("span",{class:"small muted"}, "Pray all 5 prayers today and a new box will be waiting!"))); return; }
      // tap the box 3 times: it wobbles more each time, then bursts open
      let taps = 0;
      const big = el("button",{class:"gift-big-btn", "aria-label":"Tap to open the box"}, img("gift", "gift-big"));
      const hint = el("div",{class:"gift-hint"}, "Tap the box 3 times to open it!");
      big.onclick = async () => {
        taps++; sfx(taps < 3 ? "shake" : "gift");
        big.classList.remove("w1", "w2"); void big.offsetWidth; big.classList.add(taps === 1 ? "w1" : "w2");
        hint.textContent = taps === 1 ? "Ooh, something is inside…" : taps === 2 ? "One more tap!" : "";
        if (taps < 3) return;
        big.disabled = true;
        const it = pickItem(s.g.style), dup = !!s.got[it.id];
        try { await ctx.save({opened:s.opened + 1, got:{...s.got, [it.id]:(s.got[it.id] || 0) + 1}}, dup); }
        catch { ctx.toast("Couldn't open. Check the internet and try again.", "lock"); big.disabled = false; taps = 0; return; }
        big.classList.add("burst");
        setTimeout(() => reveal(it, dup), 450);
      };
      stage.append(big, hint);
    };

    const reveal = (it, dup) => {
      ctx.sfx("sparkle"); if (it.rar !== "c" || !dup) ctx.confetti();
      const left = st().left;
      box.replaceChildren(
        el("div",{class:"gift-reveal"},
          el("div",{class:"gift-rays"}),
          plush(ctx, it, 150, "pop-in"),
          el("span",{class:`rar-pill r-${it.rar}`}, RARITY[it.rar].name),
          el("h2",{}, it.name),
          el("div",{class:"muted"}, `the ${it.kind} · ${SERIES[it.series].name}`),
          dup ? el("div",{class:"note small"}, "You already have this one, so you get +2 pet food instead!") : el("div",{class:"new-chip"}, "NEW for your collection!")),
        el("div",{class:"actions", style:"justify-content:center;flex-wrap:wrap"},
          el("button",{class:"btn ghost", onclick:() => album(it.series)}, "My collection"),
          left ? el("button",{class:"btn primary", onclick:main}, `Open next (${left})`) : el("button",{class:"btn primary", onclick:close}, "Yay!")));
    };

    const album = series => {
      const s = st(), got = s.got;
      const tabs = Object.entries(SERIES).filter(([k, ser]) => k === series || k === s.g.style || ser.items.some(it => got[it.id]) || stylesFor(ctx.age).some(([kk]) => kk === k));
      const ser = SERIES[series], have = ser.items.filter(it => got[it.id]).length;
      box.replaceChildren(head("My plushies", `${ser.name}: ${have} of ${ser.items.length} collected`),
        el("div",{class:"seg", role:"group", "aria-label":"Series", style:"flex-wrap:wrap"}, tabs.map(([k, x]) => el("button",{"aria-pressed":String(k === series), onclick:() => album(k)}, x.name))),
        el("div",{class:"album"}, ser.items.map(it => got[it.id]
          ? el("button",{type:"button", class:"album-it", onclick:e => { sfx("squeak"); const p = e.currentTarget.querySelector(".plush"); p.classList.remove("squish"); void p.offsetWidth; p.classList.add("squish"); }},
              plush(ctx, it, 72), el("b",{}, it.name), el("span",{class:`rar-dot r-${it.rar}`}, got[it.id] > 1 ? `${RARITY[it.rar].name} ×${got[it.id]}` : RARITY[it.rar].name))
          : el("div",{class:"album-it locked"}, el("div",{class:"plush mystery", style:"--pw:72px"}, it.rar === "x" ? "★" : "?"), el("b",{}, it.rar === "x" ? "Secret" : "???"), el("span",{class:`rar-dot r-${it.rar}`}, RARITY[it.rar].name)))),
        el("div",{class:"small muted", style:"text-align:center"}, "Tap a plushie to give it a squeeze. Secret ones are golden and very rare!"),
        el("div",{class:"actions"}, el("button",{class:"btn ghost", onclick:main}, "Back to boxes"), el("button",{class:"btn primary", onclick:close}, "Close")));
    };

    if (startAt === "album") album(st().g.style || "sparkle"); else main();
    return box;
  });
}
