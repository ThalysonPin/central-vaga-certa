/** Efeitos do Match: confete, sons curtos e vibração. Nada aqui muda dados. */
const calm = matchMedia("(prefers-reduced-motion: reduce)");
export const reducedMotion = () => calm.matches;

// ------------------------------------------------------------------ partículas
const COLORS = ["#ea580c", "#f97316", "#fbbf24", "#22a55a", "#0ea5e9", "#ec4899"];
let canvas;
let ctx;
let parts = [];
let last = 0;

function frame(now) {
  const passed = (now - last) / 1000 || 0.016;
  const dt = Math.min(0.05, passed); // o movimento não dá saltos, mas a duração segue o relógio
  last = now;
  ctx.clearRect(0, 0, innerWidth, innerHeight);
  parts = parts.filter((p) => (p.life -= passed) > 0 && p.y < innerHeight + 40);
  for (const p of parts) {
    p.vy += p.gravity * dt;
    p.vx *= 1 - 1.6 * dt;
    p.vy *= 1 - 0.9 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.spin += p.turn * dt;
    ctx.save();
    ctx.globalAlpha = Math.min(1, p.life * 2.5);
    ctx.translate(p.x, p.y);
    ctx.rotate(p.spin);
    ctx.fillStyle = p.color;
    if (p.round) {
      ctx.beginPath();
      ctx.arc(0, 0, p.size / 2, 0, 7);
      ctx.fill();
    } else {
      ctx.scale(1, Math.cos(p.spin * 1.7)); // papel girando no ar
      ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size / 1.5);
    }
    ctx.restore();
  }
  if (parts.length) return requestAnimationFrame(frame);
  canvas.remove();
  canvas = null;
}
function add(list) {
  if (calm.matches || document.hidden) return;
  if (!canvas) {
    canvas = document.createElement("canvas");
    canvas.className = "fx";
    canvas.setAttribute("aria-hidden", "true");
    const ratio = Math.min(2, devicePixelRatio || 1);
    canvas.width = innerWidth * ratio;
    canvas.height = innerHeight * ratio;
    ctx = canvas.getContext("2d");
    ctx.scale(ratio, ratio);
    document.body.appendChild(canvas);
    last = performance.now();
    requestAnimationFrame(frame);
  }
  parts = parts.concat(list).slice(-320); // teto para celulares mais lentos
}
const rand = (min, max) => min + Math.random() * (max - min);
const piece = (x, y, angle, speed, extra) => ({
  x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, gravity: 900, size: rand(6, 11), color: COLORS[(Math.random() * COLORS.length) | 0],
  round: Math.random() < 0.3, spin: rand(0, 6), turn: rand(-9, 9), life: rand(0.8, 1.5), ...extra,
});

/** Estouro a partir de um elemento. */
export function burst(el, { count = 40, power = 520, colors } = {}) {
  const box = el?.getBoundingClientRect();
  if (!box) return;
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  add(Array.from({ length: count }, () => piece(x, y, rand(-Math.PI, 0) + rand(-0.3, 0.3), rand(0.35, 1) * power, colors ? { color: colors[(Math.random() * colors.length) | 0] } : {})));
}
/** Chuva de confete das duas laterais, para as conquistas. */
export function celebrate(count = 140) {
  add(Array.from({ length: count }, (_, i) => {
    const left = i % 2 === 0;
    return piece(left ? -10 : innerWidth + 10, innerHeight * rand(0.35, 0.75), left ? rand(-1.35, -0.55) : Math.PI + rand(0.55, 1.35), rand(500, 1150), { life: rand(1.6, 2.8), gravity: 620 });
  }));
}

// ------------------------------------------------------------------ sons
const MUTE_KEY = "match-mudo";
let muted = false;
try {
  muted = localStorage.getItem(MUTE_KEY) === "1";
} catch {
  /* navegação privada: fica só nesta visita */
}
export const isMuted = () => muted;
export function setMuted(value) {
  muted = value;
  try {
    localStorage.setItem(MUTE_KEY, value ? "1" : "0");
  } catch {
    /* idem */
  }
}

let audio;
/** O navegador só libera som depois de um toque: chamado no primeiro toque da tela. */
export function unlockSound() {
  if (muted) return;
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context) return;
  audio ||= new Context();
  if (audio.state !== "running") audio.resume().catch(() => {});
}
function note(freq, at, length, { type = "sine", gain = 0.09, to } = {}) {
  const start = audio.currentTime + at;
  const osc = audio.createOscillator();
  const volume = audio.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, start + length);
  volume.gain.setValueAtTime(0.0001, start);
  volume.gain.exponentialRampToValueAtTime(gain, start + 0.012);
  volume.gain.exponentialRampToValueAtTime(0.0001, start + length);
  osc.connect(volume).connect(audio.destination);
  osc.start(start);
  osc.stop(start + length + 0.02);
}
// Escala pentatônica: cada decisão em sequência sobe um degrau e nenhuma combinação soa desafinada
const SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51];
const step = (combo) => SCALE[Math.min(SCALE.length - 1, Math.max(0, combo - 1))];
const SOUNDS = {
  archive: (combo) => note(step(combo) / 2, 0, 0.14, { type: "triangle", gain: 0.1 }),
  publish: (combo) => [1, 1.25, 1.5].forEach((ratio, i) => note(step(combo) * ratio, i * 0.07, 0.28)),
  later: () => note(420, 0, 0.12, { to: 300, gain: 0.05 }),
  undo: () => note(520, 0, 0.16, { to: 330, type: "triangle", gain: 0.07 }),
  milestone: () => [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => note(f, i * 0.09, 0.4, { gain: 0.1 })),
  finish: () => [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((f, i) => note(f, i * 0.1, i === 4 ? 0.8 : 0.3, { gain: 0.1 })),
};
export function play(name, combo = 1) {
  if (muted || !audio || audio.state !== "running") return;
  SOUNDS[name](combo);
}

/** Vibração curta. Só no Android: o iPhone não oferece isso a sites. */
export const buzz = (pattern) => !calm.matches && navigator.vibrate?.(pattern);
