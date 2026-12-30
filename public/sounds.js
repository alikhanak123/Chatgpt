// Salah Tracker — little sounds, made right here with the browser's Web Audio (no sound files, nothing to license).
// sfx("tick") plays one. Sound can be switched off; the choice is kept on this phone/computer (localStorage).
let ac = null, master = null;
let muted = false; try { muted = localStorage.getItem("salah-sound") === "off"; } catch {}

export const soundOn = () => !muted;
export function setSound(on){
  muted = !on; try { localStorage.setItem("salah-sound", on ? "on" : "off"); } catch {}
  if (on) sfx("pop");
}
function ctx(){
  if (!ac){
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return null;
    ac = new A(); master = ac.createGain(); master.gain.value = .35; master.connect(ac.destination);
  }
  if (ac.state === "suspended") ac.resume().catch(() => {});
  return ac;
}
// one soft note: frequency (Hz), start delay, length, wave shape, loudness, slide to another frequency
function note(f, at = 0, len = .15, type = "sine", vol = .5, to = null){
  const a = ctx(); if (!a) return;
  const t = a.currentTime + at, o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .012); g.gain.exponentialRampToValueAtTime(.0008, t + len);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + len + .02);
}
// a short burst of soft noise (whoosh, rustle)
function noise(at = 0, len = .3, vol = .25, from = 800, to = 3000){
  const a = ctx(); if (!a) return;
  const t = a.currentTime + at, n = Math.floor(a.sampleRate * len), buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  s.buffer = buf; f.type = "bandpass"; f.Q.value = 1.2; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + len * .3); g.gain.linearRampToValueAtTime(0, t + len);
  s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + len + .02);
}
const SOUNDS = {
  tap:    () => note(660, 0, .06, "triangle", .25),
  pop:    () => note(520, 0, .09, "sine", .45, 900),
  tick:   () => { note(784, 0, .16, "sine", .4); note(1175, .07, .26, "sine", .35); },              // prayer ticked: a bright two-note chime
  undo:   () => note(500, 0, .12, "sine", .3, 330),
  win:    () => [523, 659, 784, 1047].forEach((f, i) => note(f, i * .09, i === 3 ? .45 : .16, "triangle", .38)),
  wrong:  () => { note(330, 0, .14, "sine", .3, 260); note(262, .1, .2, "sine", .25, 200); },
  coin:   () => { note(988, 0, .07, "square", .12); note(1319, .06, .22, "square", .12); },
  sparkle:() => [1568, 2093, 1760, 2349, 2637].forEach((f, i) => note(f, i * .05, .18, "sine", .16)),
  shake:  () => [0, .1, .2].forEach(t => noise(t, .07, .18, 400, 900)),
  gift:   () => { noise(0, .35, .2, 600, 4000); [784, 988, 1175, 1568].forEach((f, i) => note(f, .25 + i * .07, .3, "triangle", .3)); },
  whoosh: () => noise(0, .35, .22, 300, 2500),
  hop:    () => note(300, 0, .14, "sine", .35, 620),
  woof:   () => { note(220, 0, .09, "sawtooth", .16, 150); note(200, .14, .1, "sawtooth", .14, 140); },
  meow:   () => note(700, 0, .4, "sine", .22, 520),
  chirp:  () => [0, .08, .16].forEach(t => note(2400, t, .06, "sine", .16, 3200)),
  ribbit: () => [0, .12].forEach(t => note(180, t, .1, "square", .12, 120)),
  neigh:  () => note(900, 0, .45, "sawtooth", .08, 500),
  squeak: () => note(1400, 0, .1, "sine", .2, 1900),
  peep:   () => [0, .1].forEach(t => note(1500, t, .07, "sine", .16, 1900)),
  honk:   () => { note(260, 0, .16, "sawtooth", .1, 210); note(230, .18, .14, "sawtooth", .09, 190); },
  snore:  () => noise(0, .9, .1, 200, 350),
};
export function sfx(name){
  if (muted || !SOUNDS[name]) return;
  try { SOUNDS[name](); } catch {}
}
// the sound each pet makes when you tap it
export const PET_SOUND = {dog:"woof", husky:"woof", fox:"squeak", cat:"meow", parrot:"chirp", rabbit:"squeak", pony:"neigh", frog:"ribbit", plant:"sparkle", penguin:"peep", pelican:"honk"};
