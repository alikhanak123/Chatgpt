// Salah Tracker — the Learn tab: the 99 Names of Allah (flash cards + a quick quiz) and Maths Sprint.
// The 99 Names come from the AlAdhan API (the same service as the prayer times), never typed by hand.
// Shown in English (transliteration + meaning), following the app's English-only rule.
import { makeQuiz } from "/knowledge.js";

let namesP = null;
export function loadNames(){
  return namesP ||= fetch("https://api.aladhan.com/v1/asmaAlHusna").then(r => r.json()).then(j => (j.data || []).map(n => ({n:n.number, t:n.transliteration, m:n.en?.meaning || ""})))
    .catch(e => { namesP = null; throw e; });
}
const shuffle = a => a.map(v => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map(v => v[1]);
const learnedSet = me => new Set(String(me.names || "").split(",").filter(Boolean).map(Number));

// ctx: {el, img, modal, toast, confetti, sfx, me(), learnName(n) → Promise (saves + gives food), mathsDone(score) → Promise}
export function namesCard(ctx){
  const {el, img} = ctx, got = learnedSet(ctx.me()).size;
  return el("section",{class:"panel stack learn-card", id:"names"},
    el("div",{class:"row", style:"justify-content:space-between;align-items:flex-start"},
      el("div",{class:"sec-title"}, img("sparkles"), el("div",{}, el("h2",{}, "99 Names of Allah"), el("div",{class:"small muted"}, "Learn what each beautiful name means. +1 pet food for each new one!"))),
      el("span",{class:"lvl-chip"}, `${got} of 99`)),
    el("div",{class:"track"}, el("i",{style:`width:${got / 99 * 100}%;background-color:var(--accent)`})),
    el("div",{class:"row", style:"gap:8px;flex-wrap:wrap"},
      el("button",{class:"btn primary sm", onclick:() => openNames(ctx)}, img("book"), got ? "Keep learning" : "Start learning"),
      el("button",{class:"btn ghost sm", onclick:() => openNamesQuiz(ctx)}, img("quiz"), "Names quiz")));
}

function openNames(ctx){
  const {el, img, modal, sfx} = ctx;
  modal(close => {
    const box = el("div",{class:"stack"}, el("div",{class:"muted"}, "Loading the names…"));
    loadNames().then(list => {
      let i = Math.max(0, list.findIndex(x => !learnedSet(ctx.me()).has(x.n)));
      const draw = () => {
        const nm = list[i], known = learnedSet(ctx.me()).has(nm.n);
        let flipped = false;
        const card = el("button",{type:"button", class:"name-card", "aria-label":"Tap to see the meaning"},
          el("div",{class:"nc-front"}, el("span",{class:"nc-num"}, `${nm.n} of 99`), el("b",{}, nm.t), el("span",{class:"small muted"}, "Tap to see what it means")),
          el("div",{class:"nc-back"}, el("span",{class:"nc-num"}, nm.t), el("b",{}, nm.m), known ? el("span",{class:"chip g-ex"}, "Learned ✓") : null));
        card.onclick = () => { flipped = !flipped; card.classList.toggle("flip", flipped); sfx("pop"); };
        box.replaceChildren(
          el("div",{class:"sec-title"}, img("sparkles"), el("div",{}, el("h2",{}, "99 Names of Allah"), el("div",{class:"small muted"}, `${learnedSet(ctx.me()).size} learned`))),
          card,
          el("div",{class:"row", style:"justify-content:space-between;gap:8px"},
            el("button",{class:"btn ghost sm", disabled:i === 0, onclick:() => { i--; draw(); }}, "← Back"),
            known ? el("span",{class:"small muted"}, "Already learned") :
              el("button",{class:"btn approve sm", onclick:async () => { try { await ctx.learnName(nm.n); sfx("coin"); ctx.toast(`MashaAllah! You learned ${nm.t}. +1 pet food`, "food"); if (learnedSet(ctx.me()).size % 10 === 0) ctx.confetti(); } catch { ctx.toast("Couldn't save. Try again.", "lock"); } i = Math.min(list.length - 1, i + 1); draw(); }}, "I know it ✓"),
            el("button",{class:"btn ghost sm", disabled:i === list.length - 1, onclick:() => { i++; draw(); }}, "Next →")),
          el("div",{class:"actions"}, el("button",{class:"btn primary", onclick:close}, "Close")));
      };
      draw();
    }).catch(() => box.replaceChildren(el("p",{}, "Couldn't load the names. Check the internet and try again."), el("div",{class:"actions"}, el("button",{class:"btn primary", onclick:close}, "Close"))));
    return box;
  });
}

function openNamesQuiz(ctx){
  const {el, img, modal, sfx} = ctx;
  modal(close => {
    const box = el("div",{class:"stack"}, el("div",{class:"muted"}, "Loading…"));
    loadNames().then(list => {
      const known = learnedSet(ctx.me()), pool = list.filter(x => known.has(x.n));
      const src = pool.length >= 5 ? pool : list.slice(0, Math.max(10, pool.length));
      const qs = shuffle(src).slice(0, 5).map(a => ({a, opts:shuffle([a, ...shuffle(list.filter(x => x.n !== a.n)).slice(0, 2)])}));
      let k = 0, right = 0;
      const draw = () => {
        if (k >= qs.length){
          if (right >= 4){ ctx.confetti(); sfx("win"); }
          box.replaceChildren(el("div",{class:"sec-title"}, img("trophy"), el("h2",{}, `${right} of ${qs.length} right!`)),
            el("p",{class:"muted"}, right === qs.length ? "Perfect! MashaAllah!" : "Great try! Learn more names and try again."),
            el("div",{class:"actions"}, el("button",{class:"btn ghost", onclick:() => openNamesQuiz(ctx)}, "Play again"), el("button",{class:"btn primary", onclick:close}, "Done")));
          return;
        }
        const q = qs[k]; let answered = false;
        box.replaceChildren(
          el("div",{class:"eyebrow"}, `Question ${k + 1} of ${qs.length}`),
          el("h2",{}, `Which name means “${q.a.m}”?`),
          el("div",{class:"quiz-opts"}, q.opts.map(o => el("button",{class:"quiz-opt", onclick:e => {
            if (answered) return; answered = true;
            const ok = o.n === q.a.n; if (ok){ right++; sfx("tick"); } else sfx("wrong");
            e.currentTarget.classList.add(ok ? "right" : "wrong");
            if (!ok) [...box.querySelectorAll(".quiz-opt")].find(b => b.textContent === q.a.t)?.classList.add("right");
            setTimeout(() => { k++; draw(); }, 1100);
          }}, o.t))),
          el("div",{class:"actions"}, el("button",{class:"btn ghost", onclick:close}, "Stop")));
      };
      draw();
    }).catch(() => box.replaceChildren(el("p",{}, "Couldn't load the names. Check the internet and try again."), el("div",{class:"actions"}, el("button",{class:"btn primary", onclick:close}, "Close"))));
    return box;
  });
}

// ---------- Maths Sprint: 10 quick sums, beat your best time ----------
const LEVELS = [["easy", "Easy", "+ and −"], ["medium", "Medium", "+ − × ÷"], ["hard", "Hard", "bigger × and %"]];
const bestKey = lv => `salah-maths-best:${lv}`;
const getBest = lv => { try { return JSON.parse(localStorage.getItem(bestKey(lv)) || "null"); } catch { return null; } };
export function mathsCard(ctx){
  const {el, img} = ctx;
  return el("section",{class:"panel stack learn-card", id:"maths"},
    el("div",{class:"sec-title"}, img("hundred"), el("div",{}, el("h2",{}, "Maths Sprint"), el("div",{class:"small muted"}, "10 quick sums. Get 8 or more right for +2 pet food (once a day)."))),
    el("div",{class:"row", style:"gap:8px;flex-wrap:wrap"}, LEVELS.map(([k, name, sub]) => { const b = getBest(k);
      return el("button",{class:"btn ghost sm", onclick:() => openSprint(ctx, k)}, el("span",{}, el("b",{}, name), el("span",{class:"small muted"}, ` ${sub}`), b ? el("span",{class:"small"}, ` · best ${b.right}/10 in ${b.secs}s`) : null)); })));
}
function openSprint(ctx, level){
  const {el, img, modal, sfx} = ctx;
  const qs = makeQuiz(10, 4, "maths", level);
  let k = 0, right = 0; const t0 = Date.now();
  modal(close => {
    const box = el("div",{class:"stack sprint"});
    const draw = () => {
      if (k >= qs.length){
        const secs = Math.round((Date.now() - t0) / 1000), best = getBest(level);
        const isBest = !best || right > best.right || (right === best.right && secs < best.secs);
        if (isBest) try { localStorage.setItem(bestKey(level), JSON.stringify({right, secs})); } catch {}
        if (right >= 8){ ctx.confetti(); ctx.mathsDone(right); }
        box.replaceChildren(el("div",{class:"sec-title"}, img(right >= 8 ? "trophy" : "hundred"), el("h2",{}, `${right} of 10 in ${secs} seconds`)),
          isBest ? el("div",{class:"new-chip"}, "New best!") : el("div",{class:"small muted"}, `Your best: ${best.right}/10 in ${best.secs}s`),
          el("div",{class:"actions"}, el("button",{class:"btn ghost", onclick:() => { close(); openSprint(ctx, level); }}, "Again"), el("button",{class:"btn primary", onclick:close}, "Done")));
        return;
      }
      const q = qs[k]; let answered = false;
      box.replaceChildren(
        el("div",{class:"row", style:"justify-content:space-between"}, el("span",{class:"eyebrow"}, `${k + 1} of 10`), el("span",{class:"lvl-chip"}, `${right} right`)),
        el("div",{class:"sprint-q"}, q.q),
        el("div",{class:"quiz-opts sprint-opts"}, q.opts.map(o => el("button",{class:"quiz-opt", onclick:e => {
          if (answered) return; answered = true;
          const ok = o === q.a; if (ok){ right++; sfx("tick"); } else sfx("wrong");
          e.currentTarget.classList.add(ok ? "right" : "wrong");
          if (!ok) [...box.querySelectorAll(".quiz-opt")].find(b => b.textContent === q.a)?.classList.add("right");
          setTimeout(() => { k++; draw(); }, ok ? 450 : 1000);
        }}, o))),
        el("div",{class:"actions"}, el("button",{class:"btn ghost", onclick:close}, "Stop")));
    };
    draw();
    return box;
  });
}
