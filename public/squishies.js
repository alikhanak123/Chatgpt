// Salah Tracker — squishies. They start locked and are earned: every prayer and every finished task is one step,
// and every few steps a new squishy arrives (first all 8 kinds, then their other colours). Earned squishies stay.
// Steps = prayers ticked from SQUISH_START (worked out from the saved prayers) + users/{uid}.squishTasks (a number that only goes up).
import { NAMES, COLOURS } from "/zoo/squish-list.js";
export const SQUISH_START = "2026-12-30";
export const FIRST = 5, EACH = 8;            // steps for the first squishy, and for each one after it
export const LIST = []; for (let c = 0; c < 6; c++) for (const k of Object.keys(NAMES)) if (COLOURS[k][c]) LIST.push({k, c, pic:`sq-${k}-${c}`, name:NAMES[k]});
export function squishState(steps){
  const n = steps < FIRST ? 0 : Math.min(LIST.length, 1 + Math.floor((steps - FIRST) / EACH)), next = LIST[n] || null, from = n ? FIRST + (n - 1) * EACH : 0, need = n ? EACH : FIRST;
  return {n, got:LIST.slice(0, n), next, left:next ? from + need - steps : 0, part:next ? (steps - from) / need : 1};
}
const last = () => { try { return JSON.parse(localStorage.getItem("salah-squishy")) || {}; } catch { return {}; } }, keep = o => { try { localStorage.setItem("salah-squishy", JSON.stringify(o)); } catch {} };
const steps = n => `${n} more prayer${n === 1 ? "" : "s"} or task${n === 1 ? "" : "s"}`;

// a small row for the Salah page: what's coming next
export function squishRow({el, img}, st, open){
  const nx = st.next; return el("button",{type:"button", class:"panel more-row squish-row", id:"squish-row", onclick:open},
    img(nx ? nx.pic : LIST[LIST.length - 1].pic, nx ? "sq-shadow" : ""), el("span",{style:"flex:1;min-width:0"}, el("b",{}, nx ? "Next squishy" : "You have every squishy!"), nx ? el("span",{class:"track", style:"display:block;margin:5px 0 3px"}, el("i",{style:`width:${Math.max(4, st.part * 100)}%;background-color:var(--accent)`})) : null,
      el("span",{class:"small muted", style:"display:block"}, nx ? `${steps(st.left)} to go` : `All ${LIST.length} collected. Tap to play.`)), el("span",{class:"chev go", "aria-hidden":"true"}));
}
let view = null, pickNow = null;
export const showSquishy = i => { pickNow = LIST[i]; };       // open on this one
export function squishPanel(ctx, st){
  const {el, img, toast} = ctx, have = (k, c) => st.got.some(q => q.k === k && q.c === c), kinds = [...new Set(st.got.map(q => q.k))];
  if (pickNow && have(pickNow.k, pickNow.c)){ keep({k:pickNow.k, c:pickNow.c}); view?.api?.use(pickNow.k, pickNow.c); } pickNow = null;
  let cur = last(); if (!have(cur.k, cur.c)) cur = st.got[st.got.length - 1] || {};
  const head = el("div",{class:"row", style:"justify-content:space-between"}, el("div",{class:"sec-title"}, img("sq-dumpling-0"), el("div",{}, el("h2",{}, "Squishies"), el("div",{class:"small muted"}, st.n ? "Press and hold to squish." : "Earn them with prayers and tasks."))), el("span",{class:"lvl-chip"}, `${st.n} of ${LIST.length}`));
  const nx = st.next, goal = nx ? el("div",{class:"sq-goal"}, img(nx.pic, "sq-shadow"), el("div",{style:"flex:1;min-width:0"}, el("b",{}, st.n ? "Next squishy" : "Your first squishy"), el("div",{class:"track", style:"margin:5px 0 3px"}, el("i",{style:`width:${Math.max(4, st.part * 100)}%;background-color:var(--accent)`})), el("div",{class:"small muted"}, `${steps(st.left)} to go. Prayers, challenges, stories and surahs all count.`))) : el("div",{class:"small muted"}, "You collected every squishy. MashaAllah!");
  if (!st.n) return el("section",{class:"panel stack", id:"pet"}, ctx.corner(), head, el("div",{class:"sq-shelf"}, Object.keys(NAMES).map(k => el("div",{class:"sq-lock"}, img(`sq-${k}-0`, "sq-shadow"), el("span",{class:"small muted"}, NAMES[k])))), goal);
  const dots = el("div",{class:"sq-dots", role:"group", "aria-label":"Colour"}), chips = el("div",{class:"sq-chips", role:"group", "aria-label":"Choose a squishy"}), hint = el("div",{class:"sq-count", "aria-live":"polite"}, "Press and hold to squish");
  const paint = () => {
    chips.replaceChildren(...Object.keys(NAMES).map(k => { const has = kinds.includes(k); return el("button",{type:"button", class:`sq-chip ${has ? "" : "locked"}`, "aria-pressed":String(k === cur.k), "aria-label":has ? NAMES[k] : `${NAMES[k]}, not earned yet`,
      onclick:() => has ? pick(k, st.got.find(q => q.k === k).c) : toast(nx?.k === k ? `${steps(st.left)} and the ${NAMES[k].toLowerCase()} is yours!` : `Keep praying to earn the ${NAMES[k].toLowerCase()}!`, "lock")}, img(`sq-${k}-${has && k === cur.k ? cur.c : 0}`, has ? "" : "sq-shadow"), el("span",{}, NAMES[k])); }));
    const cs = st.got.filter(q => q.k === cur.k); dots.replaceChildren(...(cs.length > 1 ? cs.map(q => el("button",{type:"button", class:"sq-dot", style:`--c:${COLOURS[q.k][q.c]}`, "aria-pressed":String(q.c === cur.c), "aria-label":`Colour ${q.c + 1}`, onclick:() => pick(q.k, q.c)})) : []));
  };
  const pick = (k, c) => { cur = {k, c}; keep(cur); view?.api?.use(k, c); paint(); };
  if (!view || view.api?.disposed || view.kinds !== kinds.join()){
    view?.api?.dispose(); const box = el("div",{class:"sq-stage"}), v = view = {box, kinds:kinds.join(), api:null};
    import("/zoo/squishies.js").then(m => { if (view !== v) return; v.api = m.createSquishies({toy:last().k || cur.k, colour:last().c ?? cur.c, kinds, onCount:n => v.onCount?.(n), onPick:k => v.onPick?.(k)}); box.append(v.api.canvas); }).catch(e => { console.warn("squishies", e); box.append(el("div",{class:"note small"}, "Squishies need a newer phone or browser.")); });
  }
  view.onCount = n => { hint.textContent = n === 1 ? "1 squish" : `${n} squishes`; }; view.onPick = k => { cur = {k, c:st.got.find(q => q.k === k).c}; keep(cur); paint(); };
  keep(cur); paint();
  return el("section",{class:"panel stack", id:"pet"}, ctx.corner(), head, el("div",{class:"sq-wrap"}, view.box, hint), dots, chips, goal);
}
