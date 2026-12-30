// Salah Tracker — becoming Salah Buddies, safely.
// 1. A child sends an invite link. 2. Whoever opens it asks to be buddies, with a grown-up's PIN.
// 3. The child who sent the link sees the request, and their grown-up says yes with a PIN too.
// Each child's app changes only its own buddy list (firestore.rules enforces this), so nobody can add themselves to a child.
//   users/<inviter>/requests/<asker> = {name, avatar, t, ok}     users/<uid>/private/asked = {to:{<inviter>:true}}
//   users/<uid>/private/buddies = {names}: this child's buddies, for the grown-up view
//   cards/<uid> = {name, avatar}: the only thing somebody who isn't a buddy can see
export function initBuddies(ctx){
  // ctx: {db, fs, me(), people, asParent(), el, img, avatar, toast, confetti, modal, grownUp(opts, then), rerender}
  const {db, fs, el, img, avatar, toast} = ctx;
  const {doc, collection, getDoc, setDoc, deleteDoc, onSnapshot, writeBatch, arrayUnion, deleteField, serverTimestamp} = fs;
  let incoming = [], offIn = null, uid = null;
  const asked = new Map();   // inviter uid -> stop watching
  const reqRef = (to, from) => doc(db, "users", to, "requests", from), askedRef = () => doc(db, "users", uid, "private", "asked");
  const isBuddy = f => (ctx.me()?.friends || []).includes(f);

  function start(){
    const me = ctx.me(); if (!me || offIn) return;
    uid = me.uid;
    offIn = onSnapshot(collection(db, "users", uid, "requests"), snap => {
      incoming = snap.docs.map(d => ({uid:d.id, ...d.data()})).filter(r => !r.ok);
      ctx.rerender();
    }, () => {});
    if (ctx.asParent()) return;
    getDoc(askedRef()).then(s => { for (const to of Object.keys(s.data()?.to || {})) watch(to); }).catch(() => {});
    publishCard();
  }
  function stop(){ offIn?.(); offIn = null; incoming = []; for (const off of asked.values()) off(); asked.clear(); uid = null; known = null; }

  // The name card shown on an invite. Saved again only when the name or picture changes.
  let cardSig = "";
  function publishCard(){
    const me = ctx.me(); if (!me || ctx.asParent()) return;
    const card = {name:String(me.name || "Buddy").slice(0, 24), avatar:String(me.avatar || "cat").slice(0, 24)}, sig = me.uid + JSON.stringify(card);
    if (sig === cardSig) return; cardSig = sig;
    setDoc(doc(db, "cards", me.uid), card).catch(() => { cardSig = ""; });
  }
  // The child's app keeps a private note of its buddies' names, so the grown-up view can name buddies who haven't opened the new version yet.
  let known = null, knownSig = "";
  function rememberNames(){
    const me = ctx.me(); if (!me || ctx.asParent()) return;
    const names = {}; for (const f of me.friends || []){ const p = ctx.people.get(f); if (p?.name) names[f] = {name:p.name, avatar:p.avatar || "cat"}; }
    const sig = me.uid + JSON.stringify(names); if (sig === knownSig || !Object.keys(names).length) return; knownSig = sig;
    setDoc(doc(db, "users", me.uid, "private", "buddies"), {names}, {merge:true}).catch(() => { knownSig = ""; });
  }
  async function loadCard(id){
    const card = await getDoc(doc(db, "cards", id)).then(s => s.data()).catch(() => null);
    if (card) return {uid:id, ...card};
    known ||= getDoc(doc(db, "users", ctx.me().uid, "private", "buddies")).then(s => s.data()?.names || {}).catch(() => ({}));
    const k = (await known)[id]; return k ? {uid:id, ...k} : null;
  }

  // ---------- asking ----------
  async function openInvite(from){
    if (from === ctx.me().uid) return;
    if (isBuddy(from)) return toast("You're already Salah Buddies!", "hands");
    const card = await loadCard(from), name = card?.name || "Your friend";
    ctx.modal(close => el("div",{class:"stack buddy-ask"},
      card ? avatar(card, 110) : img("hands", "ask-ic"),
      el("h2",{}, `${name} wants to be your Salah Buddy!`),
      el("p",{class:"muted"}, "Do you know them in real life? Show a grown-up. They type their PIN to say it's OK."),
      el("div",{class:"actions", style:"justify-content:center"},
        el("button",{class:"btn ghost", onclick:close}, "No thanks"),
        el("button",{class:"btn primary", onclick:() => { close(); ctx.grownUp({title:`Is ${name} a real friend?`, intro:`Buddies can chat, play games and see each other's prayers. Type your PIN only if you know ${name}'s family.`, ok:"Say it's OK"}, () => ask(from, name)); }}, "Ask a grown-up"))));
  }
  async function ask(to, name){
    const me = ctx.me();
    try {
      await deleteDoc(reqRef(to, uid)).catch(() => {});   // an old answered request would block a new one
      await setDoc(reqRef(to, uid), {name:String(me.name).slice(0, 24), avatar:String(me.avatar || "cat").slice(0, 24), t:serverTimestamp()});
      await setDoc(askedRef(), {to:{[to]:true}}, {merge:true});
      watch(to);
      toast(`Sent! You'll be buddies when ${name}'s grown-up says yes.`, "hands");
    } catch { toast("Couldn't send it. Check the internet and tap the link again.", "lock"); }
  }
  // Wait for the answer. Yes = add them to my own list. No = the request disappears; forget it quietly.
  function watch(to){
    if (asked.has(to)) return;
    asked.set(to, onSnapshot(reqRef(to, uid), async s => {
      if (s.exists() && !s.data().ok) return;
      asked.get(to)?.(); asked.delete(to);
      try {
        const b = writeBatch(db);
        if (s.exists()) b.update(doc(db, "users", uid), {friends:arrayUnion(to)});
        b.set(askedRef(), {to:{[to]:deleteField()}}, {merge:true});
        await b.commit();
        if (!s.exists()) return;
        deleteDoc(reqRef(to, uid)).catch(() => {});
        const card = await loadCard(to); ctx.confetti(); toast(`You and ${card?.name || "your friend"} are Salah Buddies!`, "hands");
      } catch { /* tried again next time the app opens */ }
    }, () => {}));
  }

  // ---------- answering ----------
  const yes = r => ctx.grownUp({title:`Is ${r.name} a real friend?`, intro:`Buddies can chat, play games and see each other's prayers. Type your PIN only if you know ${r.name}'s family.`, ok:"Say yes"}, async () => {
    try {
      const b = writeBatch(db);
      b.update(doc(db, "users", uid), {friends:arrayUnion(r.uid)});
      b.update(reqRef(uid, r.uid), {ok:true});
      await b.commit(); ctx.confetti(); toast(`${r.name} is a Salah Buddy now!`, "hands");
    } catch { toast("Couldn't save. Try again.", "lock"); }
  });
  const no = async r => { try { await deleteDoc(reqRef(uid, r.uid)); toast("Request removed", "check"); } catch { toast("Couldn't save. Try again.", "lock"); } };
  // Requests waiting for a yes or no; null when there are none.
  function panel(){
    if (!incoming.length) return null;
    return el("section",{class:"panel stack req-panel", id:"requests"},
      el("div",{class:"sec-title"}, img("hands"), el("div",{}, el("h2",{}, incoming.length > 1 ? "New buddy requests" : "New buddy request"),
        el("div",{class:"small muted"}, ctx.asParent() ? "Say yes only to children you know in real life." : "A grown-up needs to say yes. Do you know them in real life?"))),
      incoming.map(r => el("div",{class:"req-row"}, avatar({avatar:r.avatar}, 48), el("b",{}, r.name),
        el("button",{class:"btn ghost sm", onclick:() => no(r)}, "No"),
        el("button",{class:"btn approve sm", onclick:() => yes(r)}, "Yes"))));
  }
  return {start, stop, publishCard, rememberNames, openInvite, panel, loadCard, count:() => incoming.length};
}
