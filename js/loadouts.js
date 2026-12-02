// Ingame-Loadouts: ansehen, mit einem Klick ausrüsten (holt fehlende Teile selbst), aktuelles Gear speichern.
import * as bungie from './bungie.js';
import { defs } from './defs.js';
import { sammle, merkeAenderung } from './vault.js';
import { meldung } from './app.js';
import { klIkon } from './ikonen.js';

const BILD = 'https://www.bungie.net';
const KLASSE = { 0: 'Titan', 1: 'Hunter', 2: 'Warlock' };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
let charWahl = null;
let laeuft = false;

// Alle Items im Profil (auch Subclass, Ghost usw.) für Icons.
function alleHashes(profil) {
  const m = new Map();
  const nimm = (it) => it.itemInstanceId && m.set(it.itemInstanceId, it.itemHash);
  for (const it of profil.profileInventory?.data?.items || []) nimm(it);
  for (const inv of Object.values(profil.characterInventories?.data || {})) inv.items.forEach(nimm);
  for (const inv of Object.values(profil.characterEquipment?.data || {})) inv.items.forEach(nimm);
  return m;
}

async function bringe(k, it, ziel) {
  let ort = it.ort;
  if (ort.startsWith('post:')) { ort = ort.slice(5); await bungie.abholen(k, it, ort); }
  if (ort === ziel) return;
  if (ort !== 'tresor') { if (it.angelegt) { const { ersatzAnlegen } = await import('./vault.js'); const { zustand } = await import('./app.js'); await ersatzAnlegen(zustand, it); } await bungie.verschiebe(k, it, ort, true); }
  await bungie.verschiebe(k, it, ziel, false);
  it.ort = ziel;
  merkeAenderung(it.id, { ort: ziel, angelegt: false });
}

// Eigene Loadouts: unbegrenzt, auf diesem Gerät. Speichern Items per ID (+ Hash als Ersatz, falls das Teil weg ist).
const appLos = () => { try { return JSON.parse(localStorage.getItem('d2a.appLoadouts') || '[]'); } catch { return []; } };
const merkeLos = (l) => { try { localStorage.setItem('d2a.appLoadouts', JSON.stringify(l)); } catch {} };
const GEAR_T = new Set([2, 3]);
// Feste Slot-Reihenfolge wie im Spiel: Waffen oben, Rüstung darunter, Subklasse links groß.
const W_SLOTS = [[1498876634, 'Kinetic'], [2465295065, 'Energy'], [953998645, 'Power']];
const R_SLOTS = [[3448274439, 'Helmet'], [3551918588, 'Arms'], [14239492, 'Chest'], [20886954, 'Legs'], [1585787867, 'Class']];
const ALLE_SLOTS = [...W_SLOTS, ...R_SLOTS];
// Wo liegt das Teil gerade? Kleines Abzeichen, damit man vor dem Ausrüsten sieht, was erst geholt werden muss.
function ortMarke(it, cid, chars) {
  if (!it || it.ort === cid) return '';
  if (it.ort === 'tresor') return `<b class="lo-ort" data-tip="In the vault – gets pulled when you equip">${klIkon(null)}</b>`;
  if (it.ort.startsWith('post:')) return '<b class="lo-ort post" data-tip="At the postmaster – gets picked up when you equip">P</b>';
  const c = chars.find((x) => x.characterId === it.ort);
  return c ? `<b class="lo-ort" data-tip="On your ${KLASSE[c.classType]} – gets moved when you equip">${klIkon(c.classType)}</b>` : '';
}
// Ein Loadout als aufgeräumtes Raster. teile: [{ h, it }] · opt: { cid, chars, edit, lid }
function raster(teile, opt) {
  const nachSlot = new Map(); let sub = null;
  for (const t of teile) { const d = defs.items[t.h]; if (!d) continue; if (d.t === 16) sub = { ...t, d }; else if (!nachSlot.has(d.b)) nachSlot.set(d.b, { ...t, d }); }
  const exoW = [...nachSlot.values()].filter((t) => t.d.t === 3 && t.d.q === 6).length;
  const exoR = [...nachSlot.values()].filter((t) => t.d.t === 2 && t.d.q === 6).length;
  const zelle = ([b, name]) => {
    const t = nachSlot.get(b);
    const knopf = opt.edit ? `data-lopick="${b}" data-lid="${opt.lid}"` : '';
    if (!t) return `<${opt.edit ? 'button' : 'span'} class="lo-z leer" ${knopf} data-tip="${opt.edit ? `Pick a ${name.toLowerCase()}` : `${name}: not part of this loadout`}"><small>${name}</small>${opt.edit ? '<em>+</em>' : ''}</${opt.edit ? 'button' : 'span'}>`;
    const it = t.it; const pow = it?.power ? `<em class="lo-pow">${it.power}</em>` : '';
    const am = t.d.t === 3 && t.d.a ? `<i class="am am-${t.d.a}"></i>` : '';
    const tag = opt.edit ? 'button' : 'span';
    return `<${tag} class="lo-z ${t.d.q === 6 ? 'exo' : ''} ${it ? '' : 'fehlt'}" ${knopf} data-ih="${t.h}" ${it ? `data-iid="${it.id}"` : ''} style="background-image:url(${BILD}${t.d.i})" aria-label="${esc(t.d.n)}">${t.d.t === 3 ? `<span class="lo-wn"><b>${esc(t.d.n)}</b><small>${esc(t.d.k || '')}</small></span>` : ''}${am}${pow}${ortMarke(it, opt.cid, opt.chars)}${it ? '' : '<b class="lo-ort weg" data-tip="Not in your inventory anymore">!</b>'}${opt.edit ? `<i class="lo-x" data-lorm="${b}" data-lid="${opt.lid}" title="Remove from loadout">×</i>` : ''}</${tag}>`;
  };
  const warn = (exoW > 1 ? ['Two exotic weapons – Destiny only allows one.'] : []).concat(exoR > 1 ? ['Two exotic armor pieces – Destiny only allows one.'] : []);
  return `<div class="lo-raster">
    <span class="lo-sc ${sub ? '' : 'leer'}" ${sub ? `data-ih="${sub.h}" style="background-image:url(${BILD}${sub.d.i})"` : ''} data-tip="${sub ? esc(sub.d.n) : 'No subclass saved'}"></span>
    <div class="lo-reihen"><div class="lo-reihe w">${W_SLOTS.map(zelle).join('')}</div><div class="lo-reihe r">${R_SLOTS.map(zelle).join('')}</div></div>
  </div>${warn.length ? `<p class="lo-warn">${warn.join(' ')}</p>` : ''}`;
}
// DIM-Link lesen: ?loadout=<json> (auch kodiert) → { name, classType, equipped: [{hash, id?}] }
function liesDim(text) {
  const m = /[?&]loadout=([^&\s]+)/.exec(text || ''); const roh = m ? decodeURIComponent(m[1]) : (text || '').trim();
  const j = JSON.parse(roh);
  return { name: j.name || 'DIM loadout', klasse: j.classType ?? 3, items: (j.equipped || []).map((x) => ({ hash: Number(x.hash), id: x.id && x.id !== '0' ? String(x.id) : null })), mods: j.parameters?.mods || [] };
}

export function zeigeLoadouts(haupt, zustand) {
  const profil = zustand.profil;
  const chars = Object.values(profil.characters?.data || {}).sort((a, b) => new Date(b.dateLastPlayed) - new Date(a.dateLastPlayed));
  if (!charWahl || !chars.some((c) => c.characterId === charWahl)) charWahl = chars[0]?.characterId;
  const hashes = alleHashes(profil);
  let bestaetigen = null;
  let loeschen = null;
  let bearbeite = null; // { i, n, ic, f } während der Name/Icon/Farbe-Auswahl
  let appEdit = null; // id des eigenen Loadouts im Bearbeiten-Modus
  let cache = null; const nachId = () => (cache ||= new Map(sammle(profil).map((x) => [x.id, x])));

  // Wie im Spiel: Name, Symbol und Farbe aus Bungies festen Listen wählen.
  const editor = () => {
    const b = bearbeite;
    const vorschau = `background-image:url(${BILD}${defs.lo?.i?.[b.ic] || ''}),url(${BILD}${defs.lo?.f?.[b.f] || ''})`;
    return `<div class="lo-editor"><div class="lo-vor"><i class="lo-icon gross" style="${vorschau}"></i><b>${esc(defs.lo?.n?.[b.n] || '')}</b></div>
      <small>Name</small><div class="lo-wahl">${Object.entries(defs.lo?.n || {}).map(([h, n]) => `<button class="chip" data-lon="${h}" aria-pressed="${String(b.n) === h}">${esc(n)}</button>`).join('')}</div>
      <small>Icon</small><div class="lo-wahl">${Object.entries(defs.lo?.i || {}).map(([h, u]) => `<button class="lo-sw" data-loi="${h}" aria-pressed="${String(b.ic) === h}" style="background-image:url(${BILD}${u}),url(${BILD}${defs.lo?.f?.[b.f] || ''})"></button>`).join('')}</div>
      <small>Color</small><div class="lo-wahl">${Object.entries(defs.lo?.f || {}).map(([h, u]) => `<button class="lo-sw" data-lof="${h}" aria-pressed="${String(b.f) === h}" style="background-image:url(${BILD}${u})"></button>`).join('')}</div>
      <div class="lo-knoepfe"><button class="haupt-knopf" data-losave ${laeuft ? 'disabled' : ''}>Save</button><button data-locancel>Cancel</button></div></div>`;
  };

  const zeichne = () => {
    cache = null;
    const los = profil.characterLoadouts?.data?.[charWahl]?.loadouts || [];
    haupt.innerHTML = `<div class="kopf"><h1>Loadouts</h1><span class="platz"></span><div class="chips">${chars.map((c) => `<button class="chip" data-char="${c.characterId}" aria-pressed="${c.characterId === charWahl}">${KLASSE[c.classType]} <small>${c.light}</small></button>`).join('')}</div></div>
      <h2 class="lo-h">In-game slots <small>synced with Destiny</small></h2><div class="loraster">${los.map((l, i) => {
        const items = (l.items || []).filter((x) => x.itemInstanceId && x.itemInstanceId !== '0');
        const leer = !items.length;
        const name = defs.lo?.n?.[l.nameHash] || `Slot ${i + 1}`;
        return `<article class="lo ${leer ? 'leer-slot' : ''}">
          <div class="lo-kopf"><i class="lo-icon" style="background-image:url(${BILD}${defs.lo?.i?.[l.iconHash] || ''}),url(${BILD}${defs.lo?.f?.[l.colorHash] || ''})"></i><b>${leer ? `<span>Empty slot</span> ${i + 1}` : esc(name)}${leer ? '' : (() => { const ds = items.map((x) => defs.items[hashes.get(x.itemInstanceId)]).filter(Boolean); const sub = ds.find((d) => d.t === 16); const exo = ds.find((d) => d.t === 2 && d.q === 6); return `<small class="lo-sub">${[sub?.n, exo?.n].filter(Boolean).map((n) => `<span>${esc(n)}</span>`).join('<i> · </i>')}</small>`; })()}</b><small>#${i + 1}</small>${leer ? '' : `<button class="lo-edit" data-edit="${i}" title="Change name, icon and color" aria-label="Edit">✎</button>`}</div>
          ${bearbeite?.i === i ? editor() : ''}
          ${leer ? '<p class="leer klein">Empty – put on the gear you want and save it here.</p>' : raster(items.map((x) => ({ h: hashes.get(x.itemInstanceId), it: nachId().get(x.itemInstanceId) || null })), { cid: charWahl, chars })}
          <div class="lo-knoepfe">${leer ? `<button class="haupt-knopf" data-snap="${i}" data-leer="1" ${laeuft ? 'disabled' : ''}>＋ Save current gear here</button>` : `<button class="haupt-knopf" data-equip="${i}" ${laeuft ? 'disabled' : ''}>Equip</button>
            <details class="lo-mehr" ${bestaetigen === i || loeschen === i ? 'open' : ''}><summary aria-label="More">⋯</summary><div class="lo-menue">
              <button data-snap="${i}" data-leer="0" ${laeuft ? 'disabled' : ''}>${bestaetigen === i ? 'Click again to overwrite' : '⟳ Overwrite with current gear'}</button>
              <button data-kopie="${i}">✎ Copy to My loadouts to edit</button><button data-bild="${i}">📸 Share as image</button><button data-teilen="${i}" ${laeuft ? 'disabled' : ''}>🔗 Copy DIM link</button>
              <button class="loeschen" data-clear="${i}" ${laeuft ? 'disabled' : ''}>${loeschen === i ? 'Click again to delete' : '🗑 Delete'}</button></div></details>`}</div>
        </article>`;
      }).join('') || '<p class="leer">No in-game loadouts on this character.</p>'}</div>
      ${eigeneHtml()}`;
  };
  const eigeneHtml = () => {
    const ch = chars.find((c) => c.characterId === charWahl); const meine = appLos().filter((l) => l.klasse === ch?.classType || l.klasse === 3);
    const alle = sammle(profil); const nachId = new Map(alle.map((x) => [x.id, x]));
    const finde = (x) => nachId.get(x.id) || alle.filter((a) => a.hash === x.hash).sort((a, b) => b.power - a.power)[0];
    return `<section class="lo-eigen"><div class="lo-ekopf"><h2>My loadouts <small>unlimited · saved on this device</small></h2><span class="platz"></span>
      <button class="chip" data-appneu>＋ Save current gear</button><button class="chip" data-appleer>＋ New empty</button><button class="chip" data-dimimport>⇩ Import DIM link</button></div>
      ${meine.length ? `<div class="loraster">${meine.map((l) => { const teile = l.items.map((x) => [x, finde(x)]); const fehlt = teile.filter(([x, f]) => !f && GEAR_T.has(defs.items[x.hash]?.t)).length; const ed = appEdit === l.id; return `<article class="lo lo-app ${ed ? 'lo-bearb' : ''}">
        <div class="lo-kopf"><i class="lo-icon app">${esc((l.name || '?')[0])}</i>${ed ? `<input class="lo-name" data-loname="${l.id}" value="${esc(l.name)}" maxlength="40" aria-label="Name">` : `<b>${esc(l.name)}</b>`}<small>${l.quelle === 'dim' ? 'from DIM' : esc(new Date(l.zeit).toLocaleDateString())}${fehlt ? ` · <span class="rot">${fehlt} missing</span>` : ''}</small><button class="lo-edit ${ed ? 'an' : ''}" data-appedit="${l.id}" title="${ed ? 'Done editing' : 'Edit: swap pieces, rename'}" aria-label="Edit">${ed ? '✓' : '✎'}</button></div>
        ${ed ? '<p class="lo-hilfe">Click a slot to pick another piece · × removes it · the name saves as you type.</p>' : ''}
        ${raster(teile.map(([x, f]) => ({ h: f?.hash || x.hash, it: f || null })), { cid: charWahl, chars, edit: ed, lid: l.id })}
        <div class="lo-knoepfe">${ed ? `<button data-appjetzt="${l.id}">Take what I'm wearing</button><button class="haupt-knopf" data-appedit="${l.id}">Done</button>` : `<button class="haupt-knopf" data-appequip="${l.id}" ${laeuft ? 'disabled' : ''}>Equip</button><details class="lo-mehr" ${loeschen === l.id ? 'open' : ''}><summary aria-label="More">⋯</summary><div class="lo-menue"><button data-appedit="${l.id}">✎ Edit</button><button data-appbild="${l.id}">📸 Share as image</button><button class="loeschen" data-appweg="${l.id}">${loeschen === l.id ? 'Click again to delete' : '🗑 Delete'}</button></div></details>`}</div></article>`; }).join('')}</div>`
        : '<p class="leer klein">Save as many loadouts as you like – no in-game slot limit. Or paste a DIM loadout link.</p>'}</section>`;
  };
  zeichne();

  // Auswahlfenster für einen Slot: alle passenden Teile (Klasse beachtet), Suche, Hover zeigt das volle Item-Fenster.
  const waehle = (lid, b) => {
    const l = appLos(); const lo = l.find((x) => x.id === lid); if (!lo) return;
    const name = ALLE_SLOTS.find(([x]) => x === b)?.[1] || 'Item';
    const ch = chars.find((c2) => c2.characterId === charWahl);
    const klasse = lo.klasse === 3 ? ch?.classType : lo.klasse;
    const kand = sammle(profil).filter((x) => x.d.b === b && (x.d.t === 3 || x.d.c === 3 || x.d.c === klasse)).sort((a, c2) => (c2.d.q === 6) - (a.d.q === 6) || c2.power - a.power);
    const box = document.createElement('dialog'); box.className = 'teil-dlg lo-pick';
    const liste = (q) => kand.filter((x) => !q || `${x.d.n} ${x.d.k}`.toLowerCase().includes(q)).map((x) => `<button class="lo-z ${x.d.q === 6 ? 'exo' : ''}" data-nimm="${x.id}" data-ih="${x.hash}" data-iid="${x.id}" style="background-image:url(${BILD}${x.d.i})" aria-label="${esc(x.d.n)}">${x.d.t === 3 && x.d.a ? `<i class="am am-${x.d.a}"></i>` : ''}<em class="lo-pow">${x.power || ''}</em>${ortMarke(x, charWahl, chars)}</button>`).join('') || '<p class="leer klein">Nothing found.</p>';
    box.innerHTML = `<div class="teil-kopf"><b>Pick: ${name}</b><button class="ikon" data-z>✕</button></div><input class="lo-such" placeholder="Search name or type…" aria-label="Search"><div class="lo-pickliste">${liste('')}</div>`;
    document.body.append(box); box.showModal(); box.addEventListener('close', () => box.remove());
    const such = box.querySelector('.lo-such'); such.focus();
    such.oninput = () => { box.querySelector('.lo-pickliste').innerHTML = liste(such.value.trim().toLowerCase()); };
    box.onclick = (ev) => {
      if (ev.target === box || ev.target.closest('[data-z]')) return box.close();
      const n = ev.target.closest('[data-nimm]'); if (!n) return;
      const it = kand.find((x) => x.id === n.dataset.nimm);
      lo.items = lo.items.filter((x) => defs.items[x.hash]?.b !== b).concat({ id: it.id, hash: it.hash });
      merkeLos(l); box.close(); document.querySelector('#tipp')?.setAttribute('hidden', ''); zeichne();
    };
  };
  haupt.oninput = (e) => {
    const n = e.target.closest('[data-loname]'); if (!n) return;
    const l = appLos(); const lo = l.find((x) => x.id === n.dataset.loname); if (lo) { lo.name = n.value.trim().slice(0, 40) || lo.name; merkeLos(l); }
  };
  haupt.onclick = async (e) => {
    const rm = e.target.closest('[data-lorm]');
    if (rm) { e.stopPropagation(); const l = appLos(); const lo = l.find((x) => x.id === rm.dataset.lid); if (lo) { lo.items = lo.items.filter((x) => defs.items[x.hash]?.b !== Number(rm.dataset.lorm)); merkeLos(l); } document.querySelector('#tipp')?.setAttribute('hidden', ''); return zeichne(); }
    const pk = e.target.closest('[data-lopick]');
    if (pk) return waehle(pk.dataset.lid, Number(pk.dataset.lopick));
    const ae = e.target.closest('[data-appedit]');
    if (ae) { appEdit = appEdit === ae.dataset.appedit ? null : ae.dataset.appedit; loeschen = null; return zeichne(); }
    if (e.target.closest('[data-appleer]')) {
      const ch = chars.find((c2) => c2.characterId === charWahl); const l = appLos(); const id = Math.random().toString(36).slice(2, 10);
      l.unshift({ id, name: `${KLASSE[ch.classType]} ${l.filter((x) => x.klasse === ch.classType).length + 1}`, klasse: ch.classType, zeit: Date.now(), items: [] });
      merkeLos(l); appEdit = id; return zeichne();
    }
    const aj = e.target.closest('[data-appjetzt]');
    if (aj) {
      const l = appLos(); const lo = l.find((x) => x.id === aj.dataset.appjetzt); if (!lo) return;
      lo.items = (profil.characterEquipment?.data?.[charWahl]?.items || []).filter((x) => x.itemInstanceId && (GEAR_T.has(defs.items[x.itemHash]?.t) || defs.items[x.itemHash]?.t === 16)).map((x) => ({ id: x.itemInstanceId, hash: x.itemHash }));
      merkeLos(l); meldung('Took your current gear.'); return zeichne();
    }
    const ko = e.target.closest('[data-kopie]');
    if (ko) {
      const lo = profil.characterLoadouts.data[charWahl].loadouts[Number(ko.dataset.kopie)]; const ch = chars.find((c2) => c2.characterId === charWahl);
      const l = appLos(); const id = Math.random().toString(36).slice(2, 10);
      l.unshift({ id, name: defs.lo?.n?.[lo.nameHash] || 'Loadout', klasse: ch.classType, zeit: Date.now(), items: (lo.items || []).filter((x) => x.itemInstanceId && x.itemInstanceId !== '0' && hashes.get(x.itemInstanceId)).map((x) => ({ id: x.itemInstanceId, hash: hashes.get(x.itemInstanceId) })) });
      merkeLos(l); appEdit = id; meldung('Copied to My loadouts – edit it below.'); zeichne();
      haupt.querySelector('.lo-bearb')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); return;
    }
    const ed = e.target.closest('[data-edit]');
    if (ed) { const i = Number(ed.dataset.edit); const l = profil.characterLoadouts.data[charWahl].loadouts[i]; bearbeite = bearbeite?.i === i ? null : { i, n: l.nameHash, ic: l.iconHash, f: l.colorHash }; return zeichne(); }
    if (bearbeite) {
      const w = e.target.closest('[data-lon],[data-loi],[data-lof]');
      if (w) { if (w.dataset.lon) bearbeite.n = Number(w.dataset.lon); if (w.dataset.loi) bearbeite.ic = Number(w.dataset.loi); if (w.dataset.lof) bearbeite.f = Number(w.dataset.lof); return zeichne(); }
      if (e.target.closest('[data-locancel]')) { bearbeite = null; return zeichne(); }
      if (e.target.closest('[data-losave]') && !laeuft) {
        const b = bearbeite; laeuft = true; zeichne();
        try {
          await bungie.post('/Destiny2/Actions/Loadouts/UpdateLoadoutIdentifiers/', { loadoutIndex: b.i, characterId: charWahl, membershipType: zustand.konto.membershipType, nameHash: b.n, iconHash: b.ic, colorHash: b.f });
          Object.assign(profil.characterLoadouts.data[charWahl].loadouts[b.i], { nameHash: b.n, iconHash: b.ic, colorHash: b.f });
          meldung(`Loadout renamed to ${defs.lo?.n?.[b.n] || 'new name'}.`);
          bearbeite = null;
        } catch (err) { meldung(err.message, true); }
        laeuft = false; return zeichne();
      }
    }
    if (e.target.closest('[data-appneu]')) {
      const an = (profil.characterEquipment?.data?.[charWahl]?.items || []).filter((x) => x.itemInstanceId && (GEAR_T.has(defs.items[x.itemHash]?.t) || defs.items[x.itemHash]?.t === 16));
      const ch = chars.find((c2) => c2.characterId === charWahl); const l = appLos();
      const sub = an.map((x) => defs.items[x.itemHash]).find((d) => d?.t === 16);
      l.unshift({ id: Math.random().toString(36).slice(2, 10), name: `${sub?.n || KLASSE[ch.classType]} ${l.filter((x) => x.klasse === ch.classType).length + 1}`, klasse: ch.classType, zeit: Date.now(), items: an.map((x) => ({ id: x.itemInstanceId, hash: x.itemHash })) });
      merkeLos(l); meldung('Saved to My loadouts.'); return zeichne();
    }
    if (e.target.closest('[data-dimimport]')) {
      const box = document.createElement('dialog'); box.className = 'teil-dlg';
      box.innerHTML = '<div class="teil-kopf"><b>⇩ Import a DIM loadout</b><button class="ikon" data-z>✕</button></div><textarea class="dim-feld" placeholder="Paste a DIM loadout link (app.destinyitemmanager.com/loadouts?loadout=…)"></textarea><div class="teil-knoepfe"><button class="haupt-knopf" data-ok>Import</button></div><small class="leer"></small>';
      document.body.append(box); box.showModal(); box.addEventListener('close', () => box.remove());
      box.onclick = (ev) => {
        if (ev.target === box || ev.target.closest('[data-z]')) return box.close();
        if (!ev.target.closest('[data-ok]')) return;
        try {
          const j = liesDim(box.querySelector('textarea').value);
          const items = j.items.filter((x) => defs.items[x.hash]);
          if (!items.length) throw new Error('No items found in that link.');
          const l = appLos(); l.unshift({ id: Math.random().toString(36).slice(2, 10), name: j.name, klasse: j.klasse, zeit: Date.now(), quelle: 'dim', items }); merkeLos(l);
          box.close(); meldung(`Imported “${j.name}” – ${items.length} items.`);
          const ch = chars.find((c2) => c2.classType === j.klasse); if (ch) charWahl = ch.characterId; zeichne();
        } catch (err) { box.querySelector('small').textContent = `That doesn't look like a DIM loadout link (${err.message}).`; }
      };
      return;
    }
    const ap = e.target.closest('[data-appequip],[data-appbild],[data-appumben],[data-appweg]');
    if (ap) {
      const id = ap.dataset.appequip || ap.dataset.appbild || ap.dataset.appumben || ap.dataset.appweg; const l = appLos(); const lo = l.find((x) => x.id === id); if (!lo) return;
      const alle = sammle(profil); const nachId = new Map(alle.map((x) => [x.id, x]));
      const finde = (x) => nachId.get(x.id) || alle.filter((a) => a.hash === x.hash).sort((a, b) => b.power - a.power)[0];
      if (ap.dataset.appweg) { if (loeschen !== id) { loeschen = id; return zeichne(); } loeschen = null; merkeLos(l.filter((x) => x.id !== id)); return zeichne(); }
      if (ap.dataset.appumben) { const neu = window.prompt?.('Name', lo.name); if (neu?.trim()) { lo.name = neu.trim().slice(0, 40); merkeLos(l); zeichne(); } return; }
      if (ap.dataset.appbild) { const ch = chars.find((c2) => c2.characterId === charWahl); const ds = lo.items.map((x) => defs.items[x.hash]).filter(Boolean); return import('./teilen.js').then((m) => m.teileKarte({ art: 'LOADOUT', titel: lo.name, unter: KLASSE[lo.klasse] || '', hinter: ch?.emblemBackgroundPath, bilder: ds.filter((d) => GEAR_T.has(d.t)).map((d) => d.i), zeilen: ds.filter((d) => d.t === 3 || (d.t === 2 && d.q === 6)).map((d) => [d.t === 3 ? d.k : 'Exotic', d.n]) })); }
      if (ap.dataset.appequip && !laeuft) {
        laeuft = true; zeichne(); const fehler = []; const ids = [];
        for (const x of lo.items) {
          const it = finde(x); if (!it) { const d = defs.items[x.hash]; if (d && GEAR_T.has(d.t)) fehler.push(`${d.n} not found.`); else if (d?.t === 16) ids.push(x.id); continue; }
          if (it.ort !== charWahl) { meldung(`Moving ${it.d.n}…`); try { await bringe(zustand.konto, it, charWahl); } catch (err) { fehler.push(err.message); continue; } }
          ids.push(it.id);
        }
        try { if (ids.length) await bungie.ausruestenAlle(zustand.konto, ids.filter(Boolean).sort((a, b) => (nachId.get(a)?.d.q === 6) - (nachId.get(b)?.d.q === 6)), charWahl); meldung(fehler.length ? `Equipped, but: ${fehler.join(' ')}` : `${lo.name} equipped.`, fehler.length > 0); } catch (err) { meldung(err.message, true); }
        laeuft = false; return zeichne();
      }
      return;
    }
    const c = e.target.closest('[data-char]');
    if (c) { charWahl = c.dataset.char; bestaetigen = loeschen = null; return zeichne(); }
    const bi = e.target.closest('[data-bild]');
    if (bi) {
      const lo = profil.characterLoadouts.data[charWahl].loadouts[Number(bi.dataset.bild)];
      const ds = (lo.items || []).map((x) => defs.items[hashes.get(x.itemInstanceId)]).filter(Boolean);
      const ch = chars.find((c) => c.characterId === charWahl);
      const sub = ds.find((d) => d.t === 16);
      return import('./teilen.js').then((m) => m.teileKarte({ art: 'LOADOUT', titel: defs.lo?.n?.[lo.nameHash] || 'Loadout', unter: `${KLASSE[ch?.classType] || ''}${sub ? ` · ${sub.n}` : ''}`, hinter: ch?.emblemBackgroundPath,
        bilder: ds.filter((d) => d.t === 3 || d.t === 2).map((d) => d.i), zeilen: ds.filter((d) => d.t === 3 || (d.t === 2 && d.q === 6)).map((d) => [d.t === 3 ? d.k : 'Exotic', d.n]) }));
    }
    const te = e.target.closest('[data-teilen]');
    if (te) {
      // DIM-Link ohne Instanz-IDs: der Empfänger setzt seine eigenen Items ein. Subclass mit Aspekten/Fragmenten, Rüstungs-Mods als Parameter.
      const lo = profil.characterLoadouts.data[charWahl].loadouts[Number(te.dataset.teilen)];
      const equipped = [];
      const mods = [];
      for (const x of lo.items || []) {
        const h = hashes.get(x.itemInstanceId);
        const d = defs.items[h];
        if (!d) continue;
        const plugs = (x.plugItemHashes || []).filter((p) => p && defs.items[p] && !/^(Empty|Default)/.test(defs.items[p].n));
        if (d.t === 16) equipped.push({ hash: h, socketOverrides: Object.fromEntries((x.plugItemHashes || []).map((p, n) => [n, p]).filter(([, p]) => p && defs.items[p] && !/^Empty/.test(defs.items[p].n))) });
        else equipped.push({ hash: h });
        if (d.t === 2) mods.push(...plugs.filter((p) => /^enhancements\./.test(defs.items[p].pc || '')));
      }
      const name = defs.lo?.n?.[lo.nameHash] || 'Loadout';
      const cls = chars.find((c) => c.characterId === charWahl)?.classType ?? 3;
      const json = { id: Math.random().toString(16).slice(2, 12), name, notes: 'Shared from D2 Allrounder', classType: cls, clearSpace: false, equipped, unequipped: [], parameters: { mods } };
      const link = `https://app.destinyitemmanager.com/loadouts?loadout=${encodeURIComponent(JSON.stringify(json))}`;
      (navigator.clipboard?.writeText(link) || Promise.reject()).then(() => meldung(`DIM link for "${name}" copied. Paste it in Discord.${link.length > 2000 ? ' It is long – Discord may cut it, use a link shortener.' : ''}`))
        .catch(() => { window.prompt?.('Copy this DIM link:', link); });
      return;
    }
    const cl = e.target.closest('[data-clear]');
    if (cl && !laeuft) {
      const i = Number(cl.dataset.clear);
      if (loeschen !== i) { loeschen = i; bestaetigen = null; return zeichne(); }
      loeschen = null; laeuft = true; zeichne();
      try {
        await bungie.post('/Destiny2/Actions/Loadouts/ClearLoadout/', { loadoutIndex: i, characterId: charWahl, membershipType: zustand.konto.membershipType });
        const lo = profil.characterLoadouts.data[charWahl].loadouts[i];
        lo.items = [];
        meldung(`Loadout slot ${i + 1} cleared.`);
      } catch (err) { meldung(err.message, true); }
      laeuft = false; return zeichne();
    }
    const k = zustand.konto;
    const eq = e.target.closest('[data-equip]');
    if (eq && !laeuft) {
      const i = Number(eq.dataset.equip);
      const lo = profil.characterLoadouts.data[charWahl].loadouts[i];
      laeuft = true; zeichne();
      try {
        const liste = sammle(profil);
        const fehler = [];
        for (const x of lo.items || []) {
          const it = liste.find((a) => a.id === x.itemInstanceId);
          if (!it || it.ort === charWahl) continue;
          meldung(`Moving ${it.d.n}…`);
          try { await bringe(k, it, charWahl); } catch (err) { fehler.push(err.message); }
        }
        await bungie.post('/Destiny2/Actions/Loadouts/EquipLoadout/', { loadoutIndex: i, characterId: charWahl, membershipType: k.membershipType });
        meldung(fehler.length ? `Equipped, but: ${fehler.join(' ')}` : `${defs.lo?.n?.[lo.nameHash] || 'Loadout'} equipped.`, fehler.length > 0);
      } catch (err) { meldung(err.message, true); }
      laeuft = false; zeichne();
      return;
    }
    const sn = e.target.closest('[data-snap]');
    if (sn && !laeuft) {
      const i = Number(sn.dataset.snap);
      if (sn.dataset.leer !== '1' && bestaetigen !== i) { bestaetigen = i; loeschen = null; return zeichne(); } // leerer Platz: ohne Rückfrage speichern
      bestaetigen = null;
      const lo = profil.characterLoadouts.data[charWahl].loadouts[i];
      const erst = (o) => Number(Object.keys(o || {}).find((h) => o[h]) || 0);
      laeuft = true; zeichne();
      try {
        await bungie.post('/Destiny2/Actions/Loadouts/SnapshotLoadout/', {
          loadoutIndex: i, characterId: charWahl, membershipType: k.membershipType,
          nameHash: lo.nameHash || erst(defs.lo?.n), iconHash: lo.iconHash || erst(defs.lo?.i), colorHash: lo.colorHash || erst(defs.lo?.f),
        });
        meldung('Current gear saved to this slot. Bungie shows it in about a minute (Refresh).');
      } catch (err) { meldung(err.message, true); }
      laeuft = false; zeichne();
    }
  };
}
