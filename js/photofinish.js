// e) Easter Egg „Photo Finish“ – Sonderrechte. Läuft nur, wenn der Shader Photo Finish aktiv ist (html[data-pf]).
// Regenbogen-Lichtspur an der Maus, Funkenregen beim Klicken, Einblend-Moment, Sound nur auf Wunsch (Lautsprecher-Knopf),
// und vier versteckte Geheimnisse mit Zähler. Alles auf einer eigenen Leinwand obendrauf – die App bleibt unberührt.
const html = document.documentElement;
const an = () => html.dataset.pf === '1' && !matchMedia('(prefers-reduced-motion: reduce)').matches;
const lies = (k, s) => { try { return JSON.parse(localStorage.getItem(k)) ?? s; } catch { return s; } };
const schreib = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const de = () => (html.lang || '').startsWith('de');
const hue = () => (performance.now() / 25) % 360;

// --- Leinwand + Teilchen ---
let lw, cx, teile = [], laeuft = false, turbo = 0;
function leinwand() {
  if (lw) return;
  lw = document.createElement('canvas'); lw.id = 'pf-lw'; lw.setAttribute('aria-hidden', 'true'); document.body.append(lw);
  cx = lw.getContext('2d');
  const groesse = () => { const d = Math.min(devicePixelRatio || 1, 2); lw.width = innerWidth * d; lw.height = innerHeight * d; cx.setTransform(d, 0, 0, d, 0, 0); };
  groesse(); addEventListener('resize', groesse);
}
function tick() {
  cx.clearRect(0, 0, innerWidth, innerHeight);
  cx.globalCompositeOperation = 'lighter';
  teile = teile.filter((t) => (t.l -= t.v) > 0);
  for (const t of teile) {
    t.x += t.dx; t.y += t.dy; t.dy += t.g; t.dx *= 0.98; t.dy *= 0.98;
    cx.globalAlpha = Math.max(0, t.l); cx.fillStyle = `hsl(${t.h} 100% ${t.hell}%)`;
    cx.beginPath(); cx.arc(t.x, t.y, t.r * (0.4 + t.l * 0.6), 0, 7); cx.fill();
  }
  cx.globalAlpha = 1; cx.globalCompositeOperation = 'source-over';
  if (teile.length) requestAnimationFrame(tick); else laeuft = false;
}
const starte = () => { if (!laeuft) { laeuft = true; requestAnimationFrame(tick); } };
const funke = (x, y, o = {}) => { if (teile.length > 600) return; teile.push({ x, y, dx: o.dx || 0, dy: o.dy || 0, g: o.g ?? 0, r: o.r || 2.4, h: o.h ?? hue(), hell: o.hell || 62, l: 1, v: o.v || 0.03 }); };

// Lichtspur: hinter der Maus bleiben kleine Lichter in Regenbogenfarben.
let lx = 0, ly = 0;
function spur(e) {
  if (!an() || e.pointerType !== 'mouse') return;
  const d = Math.hypot(e.clientX - lx, e.clientY - ly); if (d < 6) return;
  const n = Math.min(4, Math.ceil(d / 14)) * (turbo ? 2 : 1);
  for (let i = 0; i < n; i++) { const k = i / n; funke(lx + (e.clientX - lx) * k, ly + (e.clientY - ly) * k, { r: turbo ? 3.2 : 2.2, v: 0.045, dy: -0.15, h: (hue() + i * 12) % 360 }); }
  lx = e.clientX; ly = e.clientY; starte();
}
// Klick: Funkenregen im Farbkreis.
function regen(e) {
  if (!an() || e.button !== 0) return;
  const n = turbo ? 36 : 18;
  for (let i = 0; i < n; i++) { const w = (i / n) * Math.PI * 2, s = 2 + Math.random() * (turbo ? 5 : 3); funke(e.clientX, e.clientY, { dx: Math.cos(w) * s, dy: Math.sin(w) * s - 1, g: 0.09, r: 2.6, v: 0.022, h: (i / n) * 360 }); }
  starte(); ton(e.clientX / innerWidth);
}
// Großer Bogen quer über den Bildschirm (Einblenden, Geheimnisse).
function bogen(staerke = 1) {
  const n = Math.round(120 * staerke);
  for (let i = 0; i < n; i++) { const k = i / n; funke(-20 + k * (innerWidth + 40), innerHeight * (0.75 - Math.sin(k * Math.PI) * 0.5), { dy: -0.6 - Math.random(), dx: (Math.random() - 0.5), r: 3, v: 0.012 + Math.random() * 0.01, h: k * 360 }); }
  starte();
}

// --- Sound: nur nach Einschalten, sanfte Glocke, Tonhöhe nach Klickposition ---
let ac = null;
const tonAn = () => lies('d2a.pfTon', false);
function ton(lage = 0.5, dauer = 0.35, typ = 'sine') {
  if (!tonAn()) return;
  try {
    ac ||= new (window.AudioContext || window.webkitAudioContext)();
    const f = 440 * 2 ** ([0, 2, 4, 7, 9, 12, 14][Math.min(6, Math.floor(lage * 7))] / 12);
    const o = ac.createOscillator(), g = ac.createGain(); o.type = typ; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, ac.currentTime); g.gain.exponentialRampToValueAtTime(0.06, ac.currentTime + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dauer);
    o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + dauer + 0.05);
  } catch {}
}
const melodie = () => [0, 0.3, 0.55, 0.85].forEach((l, i) => setTimeout(() => ton(l, 0.5, 'triangle'), i * 120));

// --- Hinweis-Blase ---
function sag(text, klein = '') {
  const t = document.createElement('div'); t.className = 'pf-toast'; t.innerHTML = `<b>${text}</b>${klein ? `<small>${klein}</small>` : ''}`;
  document.body.append(t); setTimeout(() => t.classList.add('weg'), 3200); setTimeout(() => t.remove(), 3800);
}

// --- Geheimnisse ---
const GEHEIM = { start: ['First light', 'Erstes Licht'], overdrive: ['Overdrive', 'Overdrive'], prisma: ['Prism', 'Prisma'], geist: ['Little light', 'Kleines Licht'] };
function entdeckt(id) {
  const g = lies('d2a.pfGeheim', []); if (g.includes(id)) return false;
  g.push(id); schreib('d2a.pfGeheim', g);
  sag(`${de() ? 'Geheimnis entdeckt' : 'Secret found'}: ${GEHEIM[id][de() ? 1 : 0]}`, `${g.length} / ${Object.keys(GEHEIM).length} ${de() ? 'Photo-Finish-Geheimnisse' : 'Photo Finish secrets'}`);
  if (g.length === Object.keys(GEHEIM).length) setTimeout(() => { sag(de() ? 'Alle Geheimnisse entdeckt' : 'All secrets found', de() ? 'Photo Finish: Overdrive gehört dir – jederzeit mit O' : 'Photo Finish: Overdrive is yours – press O anytime'); html.dataset.pfmeister = '1'; bogen(2); melodie(); }, 3600);
  return true;
}
// Overdrive: alles schneller, kräftiger, mit Lauflicht über die ganze Seite.
function overdrive(sek = 20) {
  turbo = 1; html.dataset.pfturbo = '1'; bogen(1.5); melodie();
  clearTimeout(overdrive.t); overdrive.t = setTimeout(() => { turbo = 0; delete html.dataset.pfturbo; }, sek * 1000);
}
// Konami-Code ↑↑↓↓←→←→BA
const KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
let kpos = 0, getippt = '';
function tasten(e) {
  if (!an() || e.target.closest?.('input,textarea,[contenteditable]')) return;
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  kpos = k === KONAMI[kpos] ? kpos + 1 : (k === KONAMI[0] ? 1 : 0);
  if (kpos === KONAMI.length) { kpos = 0; overdrive(); entdeckt('overdrive') || sag('Overdrive'); }
  if (e.key.length === 1) { getippt = (getippt + k).slice(-8); if (getippt.endsWith('ghost')) { geist(); entdeckt('geist'); } }
  if (k === 'o' && html.dataset.pfmeister) overdrive(12);
}
// „ghost“ tippen: ein kleiner Geist fliegt mit Lichtspur über den Bildschirm.
function geist() {
  const g = document.createElement('div'); g.className = 'pf-geist'; g.setAttribute('aria-hidden', 'true');
  g.innerHTML = '<svg viewBox="0 0 40 40"><path d="M20 3 27 13 37 20 27 27 20 37 13 27 3 20 13 13Z" class="g1"/><path d="M20 11 24 16 29 20 24 24 20 29 16 24 11 20 16 16Z" class="g2"/><circle cx="20" cy="20" r="3.2" class="g3"/></svg>';
  document.body.append(g); const start = performance.now(), dauer = 3200, y0 = innerHeight * (0.25 + Math.random() * 0.4);
  const flieg = (t) => {
    const k = (t - start) / dauer; if (k >= 1) return g.remove();
    const x = -60 + k * (innerWidth + 120), y = y0 + Math.sin(k * Math.PI * 3) * 50;
    g.style.transform = `translate(${x}px,${y}px) rotate(${Math.sin(k * 12) * 12}deg)`;
    funke(x + 20, y + 20, { r: 2.6, v: 0.025, dy: 0.3, h: (k * 720) % 360 }); starte();
    requestAnimationFrame(flieg);
  };
  requestAnimationFrame(flieg); melodie();
}
// Prisma: Maus 3 Sekunden ruhig auf dem Logo halten.
function prisma() {
  const logo = document.querySelector('#logo'); if (!logo) return; let t = 0;
  logo.addEventListener('pointerenter', () => { if (!an()) return; logo.classList.add('pf-lade'); t = setTimeout(() => { logo.classList.remove('pf-lade'); const r = logo.getBoundingClientRect(); for (let i = 0; i < 90; i++) { const w = Math.random() * Math.PI * 2, s = 1 + Math.random() * 7; funke(r.left + r.width / 2, r.top + r.height / 2, { dx: Math.cos(w) * s, dy: Math.sin(w) * s, r: 3, v: 0.012, h: (i * 4) % 360 }); } starte(); melodie(); entdeckt('prisma'); }, 3000); });
  logo.addEventListener('pointerleave', () => { clearTimeout(t); logo.classList.remove('pf-lade'); });
}

// Lautsprecher-Knopf (nur bei Photo Finish sichtbar).
function tonKnopf() {
  const b = document.createElement('button'); b.id = 'pf-ton'; b.type = 'button';
  const mal = () => { b.innerHTML = tonAn() ? '<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>'; b.dataset.tip = tonAn() ? (de() ? 'Photo-Finish-Sound: an' : 'Photo Finish sound: on') : (de() ? 'Photo-Finish-Sound: aus (klicken zum Einschalten)' : 'Photo Finish sound: off (click to turn on)'); b.setAttribute('aria-label', b.dataset.tip); };
  mal(); b.onclick = () => { schreib('d2a.pfTon', !tonAn()); mal(); if (tonAn()) melodie(); };
  document.body.append(b);
}

// Einblende-Moment, wenn Photo Finish gewählt wird (und beim ersten Start damit).
let warAn = false;
function pruefeAn() {
  const jetzt = html.dataset.pf === '1';
  if (jetzt && !warAn && an()) { leinwand(); setTimeout(() => { bogen(1); melodie(); entdeckt('start'); }, 350); }
  warAn = jetzt;
}

export function startePhotoFinish() {
  if (window.__pf) return; window.__pf = true;
  leinwand(); tonKnopf(); prisma();
  addEventListener('pointermove', spur, { passive: true });
  addEventListener('pointerdown', regen, { passive: true });
  addEventListener('keydown', tasten);
  new MutationObserver(pruefeAn).observe(html, { attributes: true, attributeFilter: ['data-pf'] });
  pruefeAn();
}
