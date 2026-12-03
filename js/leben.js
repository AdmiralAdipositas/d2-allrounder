// d) Lebendige Seite: kleine Reaktionen auf Maus, Klick und Scrollen – in der Farbe des aktiven Shaders (var(--gold)).
// Alles ohne Eingriff in bestehende Layouts: eigene, nicht klickbare Elemente obendrauf. Respektiert „Bewegung reduzieren“.
const KARTEN = '.karte,.lo,.wkachel,.fliste>*,.gast-wahl button,.tkarte,.st-karte,.feed-karte,.farmkarte,.akt,.xk,.kombi,.sq,.okarten>*,.dx,.wbox,.kachel';
const ruhig = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.leben === 'aus';

// Lichtschein, der der Maus über Karten folgt.
function glanz() {
  let ziel = null, raf = 0, px = 0, py = 0;
  const setze = () => { raf = 0; if (!ziel) return; const r = ziel.getBoundingClientRect(); ziel._gl.style.setProperty('--mx', `${px - r.left}px`); ziel._gl.style.setProperty('--my', `${py - r.top}px`); };
  document.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || ruhig()) return;
    const k = e.target.closest?.(KARTEN);
    if (k !== ziel) {
      ziel?.classList.remove('leb-an'); ziel = k;
      if (k) {
        if (!k._gl) { if (getComputedStyle(k).position === 'static') k.style.position = 'relative'; k._gl = document.createElement('span'); k._gl.className = 'leb-glanz'; k._gl.setAttribute('aria-hidden', 'true'); k.append(k._gl); }
        else if (!k._gl.isConnected) k.append(k._gl);
        k.classList.add('leb-an');
      }
    }
    px = e.clientX; py = e.clientY; if (ziel && !raf) raf = requestAnimationFrame(setze);
  }, { passive: true });
}

// Klick-Welle: ein Ring breitet sich an der Klickstelle aus.
function welle() {
  document.addEventListener('pointerdown', (e) => {
    if (ruhig() || e.button !== 0) return;
    const el = e.target.closest?.('button,.chip,[data-tab],[data-panel],a,summary,.ic,.ck,.lo-z'); if (!el || el.disabled) return;
    const w = document.createElement('i'); w.className = 'leb-welle';
    const z = window.d2aZ ? window.d2aZ() : 1;
    w.style.left = `${e.clientX / z}px`; w.style.top = `${e.clientY / z}px`;
    (el.closest('dialog[open]') || document.body).append(w);
    setTimeout(() => w.remove(), 650);
  }, { passive: true, capture: true });
}

// Scrollen: Leiste oben zeigt den Fortschritt, Karten gleiten beim Erscheinen herein.
function scrollen() {
  const leiste = document.createElement('div'); leiste.id = 'leb-leiste'; leiste.setAttribute('aria-hidden', 'true'); document.body.append(leiste);
  let raf = 0;
  const miss = () => {
    raf = 0; const d = document.scrollingElement || document.documentElement;
    const max = d.scrollHeight - d.clientHeight; const p = max > 120 ? d.scrollTop / max : 0;
    leiste.style.transform = `scaleX(${p})`; leiste.classList.toggle('an', p > 0.003);
  };
  addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(miss); }, { passive: true });
  const io = 'IntersectionObserver' in window ? new IntersectionObserver((es) => es.forEach((x) => { if (x.isIntersecting) { x.target.classList.remove('leb-warte'); x.target.classList.add('leb-auf'); io.unobserve(x.target); } }), { rootMargin: '0px 0px -30px 0px' }) : null;
  const pruefe = (wurzel) => {
    if (!io || ruhig() || wurzel.nodeType !== 1) return;
    const liste = wurzel.matches?.(KARTEN) ? [wurzel] : [...wurzel.querySelectorAll(KARTEN)];
    for (const k of liste.slice(0, 200)) { const r = k.getBoundingClientRect(); if (r.top > innerHeight) { k.classList.add('leb-warte'); io.observe(k); } }
  };
  const haupt = document.querySelector('#haupt');
  if (haupt) new MutationObserver((ms) => { for (const m of ms) m.addedNodes.forEach(pruefe); miss(); }).observe(haupt, { childList: true, subtree: true });
}

export function starteLeben() {
  if (window.__leben) return; window.__leben = true;
  glanz(); welle(); scrollen();
  import('./photofinish.js').then((m) => m.startePhotoFinish());
}
