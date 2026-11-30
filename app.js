'use strict';
/* ================= COSTANTI ================= */
const KEY = 'dieta_v1';
const SLOT_DEF = [
  { k: 'colazione', n: 'Colazione', t: '07:30' },
  { k: 'spuntino1', n: 'Spuntino mattina', t: '10:30' },
  { k: 'pranzo', n: 'Pranzo', t: '13:00' },
  { k: 'spuntino2', n: 'Spuntino pomeriggio', t: '16:30' },
  { k: 'post', n: 'Post workout', t: '19:30', tr: true },
  { k: 'cena', n: 'Cena', t: '20:30' }
];
const COURSES = ['Primo', 'Secondo', 'Contorno', 'Piatto unico', 'Pane', 'Frutta', 'Condimento', 'Bevanda', 'Integratore', 'Dolce', 'Altro'];
// MET dal Compendium of Physical Activities (valori indicativi). Si conta solo la quota NETTA (MET-1): il basale è già conteggiato.
const TRAIN = [
// sph = passi/ora tipici durante l'attività: già contati dall'orologio, quindi esclusi dal consumo dell'allenamento
  { k: 'pesi_m', n: 'Sala pesi – moderato', met: 3.5, sph: 1000 },
  { k: 'pesi_i', n: 'Sala pesi – intenso', met: 6.0, sph: 1000 },
  { k: 'circuito', n: 'Circuito / functional / crossfit', met: 8.0, sph: 3000 },
  { k: 'corsa8', n: 'Corsa ~8 km/h', met: 8.3, sph: 9000 },
  { k: 'corsa10', n: 'Corsa ~10 km/h', met: 9.8, sph: 10000 },
  { k: 'bici_m', n: 'Bici / cyclette moderata', met: 6.8, sph: 0 },
  { k: 'bici_i', n: 'Bici / cyclette intensa', met: 8.8, sph: 0 },
  { k: 'nuoto', n: 'Nuoto moderato', met: 5.8, sph: 0 },
  { k: 'padel', n: 'Padel / tennis', met: 6.5, sph: 5000 },
  { k: 'calcetto', n: 'Calcetto', met: 7.0, sph: 6000 },
  { k: 'cammino', n: 'Camminata veloce', met: 4.3, sph: 6500 },
  { k: 'yoga', n: 'Yoga / stretching', met: 2.5, sph: 300 }
];
const JOB = {
  sed: { n: 'Sedentario (scrivania, auto)', f: 0 },
  misto: { n: 'Misto (in piedi parte del giorno)', f: 0.1 },
  att: { n: 'Fisico (sempre in piedi / lavoro manuale)', f: 0.2 }
};
const DAYS = ['Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato', 'Domenica'];
const DS = ['L', 'M', 'M', 'G', 'V', 'S', 'D'];
const ICS_DAYS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
const KCAL_KG = 7700; // kcal per ~1 kg di massa grassa

/* ================= UTIL ================= */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const r0 = x => Math.round(+x || 0);
const r1 = x => Math.round((+x || 0) * 10) / 10;
const num = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return isFinite(n) ? n : 0; };
const clone = o => JSON.parse(JSON.stringify(o ?? null));
const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const pad = n => String(n).padStart(2, '0');
const iso = dt => dt.getFullYear() + '-' + pad(dt.getMonth() + 1) + '-' + pad(dt.getDate());
const today = () => iso(new Date());
const D = s => new Date(s + 'T12:00:00');
const addDays = (s, n) => { const d = D(s); d.setDate(d.getDate() + n); return iso(d); };
const dowOf = s => (D(s).getDay() + 6) % 7;
const fmtD = s => { const d = D(s); return DAYS[dowOf(s)] + ' ' + d.getDate() + '/' + (d.getMonth() + 1); };
const fmtShort = s => { const d = D(s); return pad(d.getDate()) + '/' + pad(d.getMonth() + 1); };
const monday = s => addDays(s, -dowOf(s));
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const fmtK = x => r0(x).toLocaleString('it-IT');

/* ================= STATO ================= */
let OFF = [], OFFMAP = {};
let S = load();
const UI = { tab: 'oggi', cur: today(), mday: dowOf(today()), week: monday(today()), month: today().slice(0, 7), brk: false, fq: '', ff: 'all' };

function defState() {
  const menu = {}; for (let i = 0; i < 7; i++) menu[i] = {};
  return {
    v: 1, start: today(),
    profile: { setup: false, name: '', sex: 'M', age: 40, height: 175, weight: 80, bmr: '', job: 'sed', tef: true, water: 2500, pin: '' },
    targets: { train: { k: 2400, p: 160, c: 260, f: 70 }, rest: { k: 2100, p: 160, c: 200, f: 70 } },
    slots: SLOT_DEF.map(s => ({ ...s })), trainDays: [0, 2, 4], defTrain: { t: 'pesi_m', min: 90 },
    menu, foods: [], dishes: [], supps: [], log: {}, weights: [], por: {},
    rem: { meals: true, supps: true, water: true, waterFrom: '09:00', waterTo: '21:00', waterEvery: 2, weigh: true, weighDay: 0, weighTime: '07:30', evening: '21:30' },
    shop: {}
  };
}
function load() {
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.v) return Object.assign(defState(), s); } catch (e) { }
  return defState();
}
let saveT = null;
function save() { clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast('Errore salvataggio: memoria piena?'); } }, 150); }
function saveNow() { clearTimeout(saveT); localStorage.setItem(KEY, JSON.stringify(S)); }
window.addEventListener('pagehide', () => { try { saveNow(); } catch (e) { } });
document.addEventListener('visibilitychange', () => { if (document.hidden) { try { saveNow(); } catch (e) { } } else if (UI.cur < today() && UI.lastToday !== today()) { UI.lastToday = today(); UI.cur = today(); freeze(); render(); } });

function toast(m, undo) {
  const t = $('#toast'); t.innerHTML = `<span>${esc(m)}</span>${undo ? '<button id="undoBtn">Annulla</button>' : ''}`; t.classList.toggle('act', !!undo); t.classList.add('on');
  if (undo) $('#undoBtn').onclick = e => { e.stopPropagation(); t.classList.remove('on'); undo(); };
  clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('on'), undo ? 5000 : 2200);
}
const UNDO = { mdSt: 'Stato del pasto cambiato', dayUnok: 'Giorno riaperto', mealSkip: 'Pasto saltato', mealReset: 'Pasto ripristinato', foodDel: 'Alimento eliminato', dishDel: 'Piatto eliminato', spDel: 'Integratore eliminato', wDel: 'Misurazione eliminata', trDel: 'Allenamento rimosso', trTog: 'Allenamento modificato', cpDo: 'Giorni copiati', shopReset: 'Spunte tolte', dayOk: 'Giorno confermato', edDelI: 'Alimento rimosso', edDelC: 'Portata eliminata', water: '' };

/* ================= ALIMENTI / NUTRIENTI ================= */
const Z = () => ({ k: 0, p: 0, c: 0, f: 0, fi: 0, al: 0, g: 0 });
function addN(a, b) { for (const k in a) a[k] += b[k] || 0; return a; }
function food(r) {
  if (!r) return null;
  if (r[0] === 'd') { const d = S.dishes.find(x => x.id === r); return d ? dishPer100(d) : null; }
  if (r[0] === 'u') return S.foods.find(x => x.id === r) || null;
  return OFFMAP[r] || null;
}
function dishPer100(d) {
  const t = sumItems(d.it); const w = num(d.y) || t.g || 1;
  return { id: d.id, n: d.n, u: 'g', k: t.k * 100 / w, p: t.p * 100 / w, c: t.c * 100 / w, f: t.f * 100 / w, fi: t.fi * 100 / w, al: t.al * 100 / w, dish: true, cat: 'Piatti', tot: w };
}
function itemN(it) {
  const f = food(it.r); const g = num(it.g);
  if (!f) return { ...Z(), g };
  const m = g / 100;
  return { k: f.k * m, p: f.p * m, c: f.c * m, f: f.f * m, fi: (f.fi || 0) * m, al: (f.al || 0) * m, g };
}
function sumItems(items) { const t = Z(); (items || []).forEach(i => addN(t, itemN(i))); return t; }
function sumCourses(cs) { const t = Z(); (cs || []).forEach(c => addN(t, sumItems(c.it))); return t; }
function unitOf(r) { const f = food(r); return f && f.u === 'ml' ? 'ml' : 'g'; }
function nameOf(r) { const f = food(r); return f ? f.n : '(alimento eliminato)'; }

/* ================= GIORNATA ================= */
function L(d, create) { if (!S.log[d]) { if (!create) return null; S.log[d] = {}; } return S.log[d]; }
function planFor(d) { const l = S.log[d]; return (l && l.plan) || S.menu[dowOf(d)] || {}; }
function trainFor(d) { const l = S.log[d]; if (l && l.tr) return l.tr; return S.trainDays.includes(dowOf(d)) ? [{ ...S.defTrain }] : []; }
function isTrain(d) { return trainFor(d).length > 0; }
function slotsFor(d) {
  const tr = isTrain(d), l = S.log[d] || {};
  return S.slots.filter(s => !s.tr || tr || (l.meals && l.meals[s.k] && l.meals[s.k].st === 'swap')).sort((a, b) => a.t.localeCompare(b.t));
}
function mealSt(d, k) { const l = S.log[d]; return (l && l.meals && l.meals[k]) || { st: 'plan' }; }
function mealActual(d, k) { const m = mealSt(d, k); if (m.st === 'swap') return m.act || []; if (m.st === 'skip') return []; return planFor(d)[k] || []; }
function suppsFor(d) { const tr = isTrain(d); return S.supps.filter(s => s.days === 'all' || (s.days === 'train' && tr) || (s.days === 'rest' && !tr)).sort((a, b) => (a.t || '').localeCompare(b.t || '')); }
function dayIntake(d) {
  const t = Z();
  slotsFor(d).forEach(s => addN(t, sumCourses(mealActual(d, s.k))));
  const l = S.log[d] || {};
  if (l.extra) addN(t, sumCourses(l.extra));
  suppsFor(d).forEach(s => { if (s.r && l.sup && l.sup[s.id]) addN(t, itemN({ r: s.r, g: s.g })); });
  return t;
}
function dayPlanned(d) { const t = Z(); const p = planFor(d); slotsFor(d).forEach(s => addN(t, sumCourses(p[s.k]))); return t; }
function target(d) { return isTrain(d) ? S.targets.train : S.targets.rest; }
function weightsSorted() { return [...S.weights].sort((a, b) => a.d.localeCompare(b.d)); }
function weightAt(d) { let w = null; for (const x of weightsSorted()) if (x.d <= d && num(x.kg) > 0) w = num(x.kg); return w || num(S.profile.weight) || 75; }
function bmrAt(d) {
  let b = null; for (const x of weightsSorted()) if (x.d <= d && num(x.bmr) > 0) b = num(x.bmr);
  if (b) return { v: b, src: 'BIA' };
  if (num(S.profile.bmr) > 0) return { v: num(S.profile.bmr), src: 'BIA' };
  const p = S.profile, W = weightAt(d);
  return { v: 10 * W + 6.25 * num(p.height) - 5 * num(p.age) + (p.sex === 'F' ? -161 : 5), src: 'formula' };
}
function stepKcal(steps, W) {
  const p = S.profile; const stride = num(p.height) / 100 * (p.sex === 'F' ? 0.413 : 0.415);
  return 0.5 * W * (steps * stride / 1000); // costo NETTO del cammino ≈ 0,5 kcal/kg/km
}
function trainKcal(sessions, W) {
  return (sessions || []).reduce((s, x) => {
    const t = TRAIN.find(y => y.k === x.t) || TRAIN[0], h = num(x.min) / 60;
    const gross = (t.met - 1) * W * h, stepsPart = stepKcal((t.sph || 0) * h, W);
    return s + Math.max(0, gross - stepsPart);
  }, 0);
}
function stepsFor(d) {
  const l = S.log[d] || {};
  if (l.steps != null && l.steps !== '') return { v: num(l.steps), est: false };
  let s = 0, n = 0;
  for (let i = 1; i <= 7; i++) { const x = S.log[addDays(d, -i)]; if (x && x.steps != null && x.steps !== '') { s += num(x.steps); n++; } }
  return { v: n ? Math.round(s / n) : 0, est: true, none: !n };
}
function isUnc(d) { const l = S.log[d]; return d < today() && d >= S.start && !(l && l.ok); }
function uncList() { const t = today(), r = []; for (let i = 1; i <= 14; i++) { const d = addDays(t, -i); if (isUnc(d)) r.push(d); } return r; }
function energy(d) {
  const l = S.log[d] || {}, p = S.profile, W = weightAt(d), B = bmrAt(d);
  const neat = B.v * (JOB[p.job] || JOB.sed).f;
  const st = stepsFor(d), steps = st.v; const sk = stepKcal(steps, W);
  const tk = trainKcal(trainFor(d), W);
  const I = dayIntake(d);
  const tef = p.tef ? (I.p * 4 * 0.25 + I.c * 4 * 0.075 + I.f * 9 * 0.025 + I.al * 7 * 0.15) : 0;
  const out = B.v + neat + sk + tk + tef;
  return { I, B, neat, sk, tk, tef, out, bal: I.k - out, W, steps, hasSteps: !st.est, stepsEst: st.est, stepsNone: !!st.none };
}
function freeze() {
  const t = today(); let d = S.start, n = 0;
  if (!d || d > t) return;
  while (d < t && n < 800) {
    const l = L(d, true);
    if (!l.plan) l.plan = clone(S.menu[dowOf(d)] || {});
    if (!l.tr) l.tr = clone(trainFor(d));
    d = addDays(d, 1); n++;
  }
  save();
}

/* ================= RENDER GENERALE ================= */
/* ================= DIALOGHI (alert/confirm/prompt non funzionano negli artifact) ================= */
function ask(title, msg, btns) {
  return new Promise(res => {
    const el = $('#dlg');
    el.innerHTML = `<div class="sheet" style="z-index:150;align-items:center;justify-content:center;padding:20px"><div class="card" style="max-width:420px;width:100%"><h2>${esc(title)}</h2>${msg ? `<div class="sm" style="margin-bottom:12px">${esc(msg)}</div>` : ''}<div style="display:flex;flex-direction:column;gap:8px">${btns.map((b, i) => `<button class="${b.c || ''}" data-dlg="${i}">${esc(b.t)}</button>`).join('')}</div></div></div>`;
    el.onclick = e => { const b = e.target.closest('[data-dlg]'); if (!b) return; e.stopPropagation(); el.innerHTML = ''; el.onclick = null; res(btns[+b.dataset.dlg].v); };
  });
}
const yes = (t, m, ok = 'Conferma') => ask(t, m, [{ t: ok, v: true, c: 'danger' }, { t: 'Annulla', v: false }]);
const canScan = () => !(typeof claude !== 'undefined' && claude && typeof claude.use === 'function');
function rawCooked(n) { const x = norm(n); if (/(cott[oaie]|bollit|al vapore|alla griglia|stufat|arrostit|brasat|preparat|fritt|al forno|nel forno|sgocciolat|lessat)/.test(x)) return 'cotto'; if (/(crud[oaie]|secc[oaie]|in polvere|fresc[oaie])/.test(x)) return 'crudo'; return ''; }

const IC = {
  home: '<svg viewBox="0 0 24 24"><path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1z"/></svg>',
  cal: '<svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M8 3v4M16 3v4M3.5 10h17"/></svg>',
  search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/></svg>',
  dish: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/></svg>',
  chart: '<svg viewBox="0 0 24 24"><path d="M12 3.5a8.5 8.5 0 1 0 8.5 8.5H12z"/><path d="M15 3.8A8.5 8.5 0 0 1 20.2 9H15z"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  gear: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/></svg>',
  left: '<svg viewBox="0 0 24 24"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>',
  right: '<svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  ur: '<svg viewBox="0 0 24 24"><path d="M7 17 17 7M8 7h9v9"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
  dcheck: '<svg viewBox="0 0 28 24"><path d="m2 12.5 4.5 4.5L16 7.5M11 15l2 2 9.5-9.5"/></svg>',
  dots: '<svg viewBox="0 0 24 24"><circle cx="12" cy="5.5" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="12" cy="18.5" r="1.3"/></svg>',
  leaf: '<svg viewBox="0 0 24 24"><path d="M5 19c0-8 5-13 14-14-1 9-6 14-14 14z"/><path d="M5 19 13 11"/></svg>',
  copy: '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8"/></svg>',
  cart: '<svg viewBox="0 0 24 24"><path d="M3 4h2.5l2.2 11h10.6L20.5 8H6.6"/><circle cx="9" cy="19" r="1.4"/><circle cx="17" cy="19" r="1.4"/></svg>',
  drop: '<svg viewBox="0 0 24 24"><path d="M12 3.5s6.5 7 6.5 11.3a6.5 6.5 0 0 1-13 0C5.5 10.5 12 3.5 12 3.5z"/></svg>',
  flame: '<svg viewBox="0 0 24 24"><path d="M12 21c4 0 7-2.8 7-6.8 0-4.4-4-6.2-4.6-10.7C11 6 9.5 9 10 11.5 8.6 11 8 9.6 8 8.4 6 10 5 12.2 5 14.2 5 18.2 8 21 12 21z"/></svg>',
  steps: '<svg viewBox="0 0 24 24"><path d="M8 14c-2 0-3-1.8-3-4.5S6.2 4 8 4s3 2.5 3 5.5S10 14 8 14zM16 20c-2 0-3-1.8-3-4.5S14.2 10 16 10s3 2.5 3 5.5S18 20 16 20z"/></svg>',
  pill: '<svg viewBox="0 0 24 24"><rect x="3" y="8.5" width="18" height="7" rx="3.5" transform="rotate(-35 12 12)"/><path d="m9.7 8.7 4.6 6.6"/></svg>',
  scale: '<svg viewBox="0 0 24 24"><rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M8.5 9.5a5 5 0 0 1 7 0L12 12.5"/></svg>',
  edit: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"/></svg>',
  close: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
  bar: '<svg viewBox="0 0 24 24"><path d="M4 6v12M7.5 6v12M11 6v12M13.5 6v12M17 6v12M20 6v12"/></svg>',
  hdots: '<svg viewBox="0 0 24 24"><circle cx="5.5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18.5" cy="12" r="1.3"/></svg>'
};
const TABS = [['oggi', 'Oggi', IC.home], ['menu', 'Menu', IC.cal], ['alimenti', 'Alimenti', IC.search], ['piatti', 'Piatti', IC.dish], ['report', 'Report', IC.chart]];
let renderT = null;
function later() { clearTimeout(renderT); renderT = setTimeout(render, 180); }
function render() {
  clearTimeout(renderT);
  const sc = [...document.querySelectorAll('.sheet .bd')].map(e => e.scrollTop);
  $('#tabs').innerHTML = `<div class="navcap">${TABS.map(([k, n, ic]) => `<button data-a="tab" data-v="${k}" class="${UI.tab === k ? 'on' : ''}" aria-label="${n}">${ic}</button>`).join('')}</div><button class="fab" data-a="fab" aria-label="Aggiungi fuori pasto">${IC.plus}</button>`;
  const v = { oggi: vOggi, menu: vMenu, alimenti: vAlimenti, piatti: vPiatti, report: vReport }[UI.tab];
  $('#main').innerHTML = v();
  $('#s1').innerHTML = sheet1();
  $('#s2').innerHTML = UI.pk ? sPicker() : '';
  [...document.querySelectorAll('.sheet .bd')].forEach((e, i) => { if (sc[i] != null) e.scrollTop = sc[i]; });
  bindSwipes();
}
/* --- componenti --- */
const circ = (a, icon, label, extra = '', cls = '') => `<button class="circ ${cls}" data-a="${a}" aria-label="${label}" ${extra}>${icon}</button>`;
function header(title, left = '', right = '') { return `<header class="hdr"><div>${left}</div><h1>${title}</h1><div>${right}</div></header>`; }
function topBar(title) { return header(title, circ('goToday', IC.flame, 'Oggi', '', 'logo'), circ('settings', IC.gear, 'Impostazioni')); }
const nb = (v, unit, cls = '') => `<span class="num ${cls}">${v}${unit ? `<sup>${unit}</sup>` : ''}</span>`;
const sgn = v => (v < 0 ? '−' : '+') + fmtK(Math.abs(v));
function seg(items, cur, act, cls = '') { return `<div class="seg ${cls}">${items.map(([v, l]) => `<button class="pill ${String(v) === String(cur) ? 'on' : ''}" data-a="${act}" data-v="${v}">${l}</button>`).join('')}</div>`; }
function tog(on, act, extra = '') { return `<button class="tog ${on ? 'on' : ''}" data-a="${act}" ${extra} aria-pressed="${on}"><span>${on ? 'On' : 'Off'}</span><i>${on ? IC.check : ''}</i></button>`; }
function fillPill(label, v, tg, unit) {
  const pct = tg > 0 ? v / tg * 100 : 0, over = pct > 105;
  return `<div class="fpw"><div class="fpl"><span>${label}</span><span class="${over ? 'warn' : 'mu'}">${over ? 'oltre ' : ''}obiettivo ${fmtK(tg)}${unit === 'kcal' ? '' : ' ' + unit}</span></div>
  ${fpBar(fmtK(v), unit, r0(pct) + '%', pct, over)}</div>`;
}
function fpBar(val, unit, extra, pct, over = false, big = false) {
  const w = Math.max(36, Math.min(100, pct)), inside = w >= 78;
  return `<div class="fp ${big ? 'big' : ''}"><i class="${over ? 'over' : ''}" style="width:${w}%"><b>${val}</b><sup>${unit}</sup>${inside && extra ? `<em>${extra}</em>` : ''}</i>${!inside && extra ? `<em class="out">${extra}</em>` : ''}</div>`;
}
function macroLine(t, kcal = true) {
  return `<div class="macro">${kcal ? `<span class="kc">${nb(fmtK(t.k), 'kcal', 'md')}</span>` : ''}<span>P <b>${r0(t.p)}</b></span><span>C <b>${r0(t.c)}</b></span><span>G <b>${r0(t.f)}</b></span></div>`;
}
function bar(label, v, tg, col, unit = 'g') { return fillPill(label, v, tg, unit); }
function coursesHtml(cs) {
  if (!cs || !cs.length || !cs.some(c => c.it && c.it.length)) return '<div class="empty">Nessun alimento</div>';
  return cs.filter(c => c.it && c.it.length).map(c => `<div class="course"><span class="lb">${esc(c.l)}</span>${c.it.map(i => { const pc = pcs(i.r, i.g); return `${esc(nameOf(i.r))} <span class="mu">${r0(i.g)}${unitOf(i.r)}${pc ? ' · ' + pc : ''}</span>`; }).join('<br>')}</div>`).join('');
}
function coursesShort(cs) {
  const it = (cs || []).flatMap(c => c.it || []);
  if (!it.length) return 'Nessun alimento';
  return it.map(i => { const pc = pcs(i.r, i.g); return esc(nameOf(i.r).split(',')[0]) + ' ' + r0(i.g) + unitOf(i.r) + (pc ? ` (${pc})` : ''); }).join(' · ');
}
function porOf(r) { return (S.por && S.por[r]) || ((food(r) || {}).por) || null; }
function porTxt(p, u = 'g') { return `1 ${esc(p.n)}: ${String(r1(p.g)).replace('.', ',')} ${u}`; }
function pcs(r, g) {
  const p = porOf(r); if (!p || !num(p.g) || !num(g)) return '';
  const q = num(g) / num(p.g); if (q < 0.25) return '';
  const near = Math.abs(q - Math.round(q)) < 0.08, v = near ? Math.round(q) : Math.round(q * 10) / 10;
  return `${String(v).replace('.', ',')} ${esc(v === 1 ? p.n : (p.p || p.n))}`;
}
function swipe(act, label, icon = IC.check, extra = '') {
  return `<div class="swipe" data-a="${act}" ${extra} role="button" tabindex="0" aria-label="${label}"><span class="knob">${icon}</span><span class="st">${label}</span><span class="chev"><i>›</i><i>›</i><i>›</i></span></div>`;
}
function bindSwipes() {
  document.querySelectorAll('.swipe').forEach(sw => {
    const k = sw.querySelector('.knob'); if (!k || k._b) return; k._b = 1;
    let x0 = null, max = 0, dx = 0;
    k.addEventListener('pointerdown', e => { x0 = e.clientX; max = sw.clientWidth - k.offsetWidth - 12; dx = 0; k.setPointerCapture(e.pointerId); k.style.transition = 'none'; e.stopPropagation(); });
    k.addEventListener('pointermove', e => { if (x0 == null) return; dx = Math.max(0, Math.min(max, e.clientX - x0)); k.style.transform = `translateX(${dx}px)`; sw.style.setProperty('--p', dx / max); });
    const end = e => {
      if (x0 == null) return; const done = dx > max * 0.6 || dx < 4; x0 = null; k.style.transition = '';
      if (done) { k.style.transform = `translateX(${max}px)`; sw._fire = true; setTimeout(() => sw.click(), dx < 4 ? 0 : 160); }
      else { k.style.transform = ''; sw.style.setProperty('--p', 0); }
    };
    k.addEventListener('pointerup', end); k.addEventListener('pointercancel', () => { x0 = null; k.style.transform = ''; });
    k.addEventListener('click', e => { if (!sw._fire) e.stopPropagation(); sw._fire = false; });
  });
}
/* grafico a linea morbida */
function lineChart(vals, labels, selIdx, opts = {}) {
  const W = 360, H = 150, pad = 14, pts = vals.map((v, i) => v == null ? null : [i]);
  const real = vals.filter(v => v != null);
  if (!real.length) return `<div class="chart empty-ch">Nessun dato ancora</div>`;
  let mn = Math.min(...real, opts.tg ?? Infinity, opts.zero ? 0 : Infinity), mx = Math.max(...real, opts.tg ?? -Infinity, opts.zero ? 0 : -Infinity);
  if (mx - mn < 1) { mx += 1; mn -= 1; }
  const rng = mx - mn; mn -= rng * 0.06; mx += rng * 0.06;
  const X = i => vals.length === 1 ? W / 2 : 22 + i / (vals.length - 1) * (W - 44), Y = v => H * 0.40 + (mx - v) / (mx - mn) * (H * 0.54);
  const P = vals.map((v, i) => v == null ? null : [X(i), Y(v)]);
  let d = '', seg0 = null, segs = [];
  P.forEach(p => { if (!p) { if (seg0) segs.push(seg0); seg0 = null; return; } (seg0 = seg0 || []).push(p); }); if (seg0) segs.push(seg0);
  segs.forEach(s => {
    d += `M${s[0][0].toFixed(1)} ${s[0][1].toFixed(1)}`;
    for (let i = 1; i < s.length; i++) { const p0 = s[i - 2] || s[i - 1], p1 = s[i - 1], p2 = s[i], p3 = s[i + 1] || p2; const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6]; d += `C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`; }
  });
  const single = segs.filter(s => s.length === 1).map(s => `<circle cx="${s[0][0]}" cy="${s[0][1]}" r="5" fill="#dfff4f" vector-effect="non-scaling-stroke" style="filter:drop-shadow(0 0 8px rgba(223,255,79,.7))"/>`).join('');
  const last = segs[segs.length - 1], area = segs.length ? d + `L${last[last.length - 1][0].toFixed(1)} ${H}L${segs[0][0][0].toFixed(1)} ${H}Z` : '';
  const sp = P[selIdx]; const id = 'g' + Math.random().toString(36).slice(2, 7);
  return `<div class="chart"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#dfff4f" stop-opacity=".28"/><stop offset="1" stop-color="#dfff4f" stop-opacity="0"/></linearGradient></defs>
  ${opts.tg != null ? `<line x1="0" x2="${W}" y1="${Y(opts.tg)}" y2="${Y(opts.tg)}" stroke="#fff" stroke-opacity=".25" stroke-dasharray="3 5" vector-effect="non-scaling-stroke"/>` : ''}
  ${opts.zero ? `<line x1="0" x2="${W}" y1="${Y(0)}" y2="${Y(0)}" stroke="#fff" stroke-opacity=".2" stroke-dasharray="3 5" vector-effect="non-scaling-stroke"/>` : ''}
  <path d="${area}" fill="url(#${id})" stroke="none"/><path d="${d}" fill="none" stroke="#dfff4f" stroke-width="3" stroke-linecap="round" vector-effect="non-scaling-stroke" style="filter:drop-shadow(0 0 6px rgba(223,255,79,.45))"/>${single}</svg>
  ${sp ? (() => { const xp = sp[0] / W * 100, yp = sp[1] / H * 100, left = xp > 55, top = 0; return `<div class="cur" style="left:${xp}%;height:${yp - 30}%"><span class="dot top"></span><span class="dot end"></span></div><div class="tip ${left ? 'l' : 'r'}" style="${left ? `right:${100 - xp}%` : `left:${xp}%`};top:${top}%"><b>${opts.fmt ? opts.fmt(vals[selIdx]) : fmtK(vals[selIdx])}${opts.unit ? `<sup>${opts.unit}</sup>` : ''}</b><span>${labels[selIdx]}</span></div>`; })() : ''}
  ${opts.tg != null ? `<span class="tgl" style="top:${Y(opts.tg) / H * 100}%">obiettivo ${fmtK(opts.tg)}</span>` : ''}
  ${opts.taps ? `<div class="taps">${vals.map((v, i) => v == null || !opts.taps[i] ? `<span></span>` : `<button data-a="${opts.taps[i].a}" data-v="${opts.taps[i].v}" aria-label="${labels[i]}"></button>`).join('')}</div>` : ''}</div>`;
}

/* ================= OGGI ================= */
function weekStrip(d) {
  const m = monday(d), t = today();
  const mName = D(d).toLocaleDateString('it-IT', { month: 'long', year: 'numeric' });
  return `<div class="wkh"><span class="mlabel">${mName}</span><div class="row auto">${circ('wkDay', IC.left, 'Settimana precedente', 'data-v="-7"', 'sm')}${circ('wkDay', IC.right, 'Settimana successiva', 'data-v="7"', 'sm')}</div></div>
  <div class="wstrip">${[0, 1, 2, 3, 4, 5, 6].map(i => { const x = addDays(m, i); return `<button class="wd ${x === d ? 'on' : ''} ${x === t ? 'today' : ''} ${isUnc(x) ? 'unc' : ''}" data-a="selDay" data-v="${x}"><span>${DS[i]}</span><b>${D(x).getDate()}</b>${isTrain(x) ? '<i></i>' : ''}</button>`; }).join('')}</div>`;
}
function metricSeries(d, met) {
  const t = today(), vals = [], labels = [], dates = [];
  for (let i = 0; i < 7; i++) {
    const x = addDays(d, i - 6); dates.push(x); labels.push(DAYS[dowOf(x)].slice(0, 3) + ' ' + D(x).getDate());
    if (x > t || x < S.start) { vals.push(null); continue; }
    const e = energy(x), l = S.log[x] || {};
    vals.push(met === 'b' ? r0(e.bal) : met === 'p' ? r0(e.I.p) : met === 's' ? e.steps : r0(e.I.k));
  }
  return { vals, labels, dates, idx: 6 };
}
function homeSlots(d) {
  const p = planFor(d);
  return slotsFor(d).filter(s => mealSt(d, s.k).st === 'swap' || (p[s.k] || []).some(c => c.it && c.it.length));
}
function eatenSoFar(d) {
  const now = new Date(), hm = pad(now.getHours()) + ':' + pad(now.getMinutes()), t = Z(), l = S.log[d] || {};
  homeSlots(d).forEach(s => { if (s.t <= hm && mealSt(d, s.k).st !== 'skip') addN(t, sumCourses(mealActual(d, s.k))); });
  if (l.extra) addN(t, sumCourses(l.extra));
  suppsFor(d).forEach(s => { if (s.r && l.sup && l.sup[s.id]) addN(t, itemN({ r: s.r, g: s.g })); });
  return t;
}
function nextMeal(d) {
  if (d !== today()) return null;
  const now = new Date(), hm = pad(now.getHours()) + ':' + pad(now.getMinutes());
  const s = homeSlots(d).filter(s => mealSt(d, s.k).st !== 'skip');
  const nx = s.find(x => x.t >= hm);
  return nx ? nx.k : null;
}
function mealCard(o) {
  // o: {k,name,time,cs,t,st,delta,hl,act}
  return `<article class="mc ${o.hl ? 'lime' : ''} ${o.st || ''}" data-a="${o.act}" data-k="${o.k}">
    <div class="mc-top"><div><div class="mc-t">${o.time}</div><div class="mc-n">${esc(o.name)}</div></div><span class="circ sm ghosty">${IC.ur}</span></div>
    <div class="mc-v">${nb(fmtK(o.t.k), 'kcal', 'lg')}${o.delta != null ? `<span class="delta ${o.delta > 0 ? 'up' : 'dn'}">${o.delta > 0 ? '▲' : '▼'} ${fmtK(Math.abs(o.delta))}</span>` : ''}</div>
    <div class="mc-d">${o.st === 'skip' ? 'Pasto saltato' : coursesShort(o.cs)}</div>
    <div class="mc-f"><span>P ${r0(o.t.p)} · C ${r0(o.t.c)} · G ${r0(o.t.f)}</span><span class="stt">${o.st === 'menu' ? 'Modifica' : o.st === 'swap' ? 'Modificato' : o.st === 'skip' ? 'Saltato' : 'Previsto'} ${o.st === 'plan' ? IC.dcheck : ''}</span></div>
  </article>`;
}
function vOggi() {
  const d = UI.cur, l = S.log[d] || {}, e = energy(d), tg = target(d), tr = isTrain(d), met = UI.met || 'k';
  let h = topBar(d === today() ? 'Oggi' : fmtD(d).split(' ')[0]);
  h += weekStrip(d);
  const unc = uncList();
  if (isUnc(d)) h += `<div class="ubanner"><div class="ub-t"><b>Giorno da confermare</b><span>Controlla pasti, allenamento e passi: finché non confermi vale il menu previsto.</span></div>${swipe('dayOk', 'Conferma giorno')}</div>`;
  else if (d === today() && unc.length) h += `<button class="hint warnh" data-a="goUnc">${unc.length} ${unc.length === 1 ? 'giorno' : 'giorni'} da confermare ${IC.right}</button>`;
  const pct = tg.k ? e.I.k / tg.k * 100 : 0;
  const fut = d >= today(), isT = d === today();
  h += `<section class="kpis"><div><div>${nb(fmtK(e.I.k), 'kcal', 'xl')}</div><div class="lbl">${fut ? 'Previste' : 'Mangiate'} <span class="up">${r0(pct)}% obiettivo</span></div>${isT ? `<div class="sofar">finora ${fmtK(eatenSoFar(d).k)} kcal</div>` : ''}</div>
  <button class="kpi-r" data-a="brkOpen"><div>${nb(sgn(e.bal), '', 'xl')}</div><div class="lbl">${e.bal < 0 ? 'Deficit' : 'Surplus'}${fut ? ' previsto' : ''} <span class="mu">${IC.ur}</span></div></button></section>`;
  const ms = metricSeries(d, met);
  h += lineChart(ms.vals, ms.labels, ms.idx, { tg: met === 'k' ? tg.k : met === 'p' ? tg.p : null, zero: met === 'b', unit: { k: 'kcal', b: 'kcal', p: 'g', s: '' }[met], fmt: met === 'b' ? sgn : fmtK, taps: ms.dates.map(x => ({ a: 'selDay', v: x })) });
  h += seg([['k', 'Calorie'], ['b', 'Bilancio'], ['p', 'Proteine'], ['s', 'Passi']], met, 'met', 'four');
  if (e.stepsEst && d <= today()) h += `<button class="hint" data-a="focusSteps">${e.stepsNone ? 'Inserisci i passi dell’orologio' : 'Passi stimati (media 7 giorni): inserisci quelli dell’orologio'} ${IC.right}</button>`;
  // macro
  h += `<h3>Calorie e macro${d >= today() ? ' · giornata prevista' : ''}</h3><div class="card">${fillPill('Calorie', e.I.k, tg.k, 'kcal')}${fillPill('Proteine', e.I.p, tg.p, 'g')}${fillPill('Carboidrati', e.I.c, tg.c, 'g')}${fillPill('Grassi', e.I.f, tg.f, 'g')}<div class="xs mu">Fibre ${r0(e.I.fi)} g · obiettivi giorno di ${tr ? 'allenamento' : 'riposo'}</div></div>`;
  // pasti
  const nx = nextMeal(d);
  const hs = homeSlots(d);
  h += `<h3>Pasti</h3>${hs.length ? '' : `<div class="card empty">Nessun pasto nel menu di questo giorno. <button class="pill ghostp wide" data-a="tab" data-v="menu">Vai al Menu ${IC.right}</button></div>`}<div class="tl">`;
  hs.forEach(s => {
    const m = mealSt(d, s.k), act = mealActual(d, s.k), t = sumCourses(act), pl = sumCourses(planFor(d)[s.k]);
    h += mealCard({ k: s.k, name: s.n, time: s.t, cs: act, t, st: m.st, delta: m.st === 'swap' ? r0(t.k - pl.k) : null, hl: s.k === nx, act: 'mealOpen' });
  });
  const ex = l.extra || [];
  if (ex.length) h += mealCard({ k: 'extra', name: 'Fuori pasto', time: 'Extra', cs: ex, t: sumCourses(ex), st: 'swap', act: 'extraEdit' });
  h += `</div>`;
  // acqua
  const w = num(l.water), wg = num(S.profile.water) || 2500;
  h += `<h3>Acqua</h3><div class="card">${fpBar(fmtK(w), 'ml', 'di ' + fmtK(wg), w / wg * 100, false, true)}
  <div class="seg four">${[['-250', '−250'], ['250', '+250'], ['330', '+330'], ['500', '+500']].map(([v, t]) => `<button class="pill ${v === '500' ? 'on' : ''}" data-a="water" data-v="${v}">${t}</button>`).join('')}</div></div>`;
  // attività
  const tsess = trainFor(d), explicit = !!l.tr;
  h += `<h3>Attività</h3><div class="card">
  <div class="lrow"><span class="lic">${IC.steps}</span><span class="lt">Passi<small>${e.stepsEst ? (e.stepsNone ? 'non inseriti' : 'stimati ' + fmtK(e.steps) + ' · media 7 gg') : 'dall’orologio'} · ≈ ${fmtK(e.sk)} kcal</small></span><input class="pin ${e.stepsEst ? 'est' : ''}" id="stepsIn" inputmode="numeric" data-ch="steps" value="${l.steps ?? ''}" placeholder="${e.stepsEst && !e.stepsNone ? fmtK(e.steps) : '0'}"></div>
  <div class="lrow"><span class="lic">${IC.flame}</span><span class="lt">Allenamento${!explicit && tsess.length ? '<small>previsto dal menu</small>' : ''}</span>${tog(tsess.length > 0, 'trTog')}</div>
  ${tsess.map((s, i) => `<div class="trow"><select class="psel" data-ch="trT" data-i="${i}">${TRAIN.map(t => `<option value="${t.k}" ${t.k === s.t ? 'selected' : ''}>${t.n}</option>`).join('')}</select><label class="minp"><input inputmode="numeric" data-ch="trM" data-i="${i}" value="${s.min}"><span>min</span></label>${circ('trDel', IC.close, 'Rimuovi', `data-i="${i}"`, 'sm')}</div>`).join('')}
  ${tsess.length ? `<div class="between sm"><button class="pill ghostp" data-a="trAdd">${IC.plus} Altra sessione</button><span class="mu">≈ ${fmtK(e.tk)} kcal</span></div><div class="xs mu" style="margin:2px 4px 6px">Esclusi i passi fatti durante l’allenamento, già contati dall’orologio.</div>` : ''}
  <div class="lrow"><span class="lic">${IC.scale}</span><span class="lt">Peso di oggi<small>facoltativo</small></span><input class="pin" inputmode="decimal" data-ch="wday" value="${(S.weights.find(x => x.d === d) || {}).kg ?? ''}" placeholder="kg"></div></div>`;
  // integratori
  const sp = suppsFor(d);
  const okEnd = () => d > today() ? '' : (l.ok ? `<div class="okrow"><span class="chipo">${IC.check} Giornata confermata</span><button class="pill ghostp" data-a="dayUnok">Riapri</button></div>` : (d === today() ? `<h3>Fine giornata</h3>${swipe('dayOk', 'Conferma la giornata')}` : ''));
  h += `<h3>Integrazione</h3><div class="card">${sp.length ? sp.map(s => `<div class="lrow"><span class="lic">${IC.pill}</span><span class="lt">${esc(s.n)}<small>${s.t || ''}${s.dose ? ' · ' + esc(s.dose) : ''}${s.r ? ' · ' + fmtK(itemN({ r: s.r, g: s.g }).k) + ' kcal' : ''}</small></span>${tog(!!(l.sup && l.sup[s.id]), 'supTog', `data-id="${s.id}"`)}</div>`).join('') : '<div class="empty">Nessun integratore per oggi. Si impostano nel Menu.</div>'}</div>`;
  h += okEnd();
  return h;
}

/* ================= MENU ================= */
function vMenu() {
  const di = UI.mday, day = S.menu[di] || {}, tr = S.trainDays.includes(di), tg = tr ? S.targets.train : S.targets.rest;
  let h = header('Menu', circ('copyDay', IC.copy, 'Copia giorno'), circ('shop', IC.cart, 'Lista della spesa'));
  h += `<div class="seg seven">${DS.map((x, i) => `<button class="pill ${i === di ? 'on' : ''}" data-a="mday" data-v="${i}">${x}${S.trainDays.includes(i) ? '<i class="tdot"></i>' : ''}</button>`).join('')}</div>`;
  const slots = S.slots.filter(s => !s.tr || tr).sort((a, b) => a.t.localeCompare(b.t));
  const tot = Z(); slots.forEach(s => addN(tot, sumCourses(day[s.k])));
  const diff = tot.k - tg.k;
  h += `<section class="dhero"><div class="between"><span class="lbl">${DAYS[di]}</span><span class="chipo">${Math.abs(diff) < 50 ? '✓ in linea' : (diff > 0 ? '▲ ' : '▼ ') + fmtK(Math.abs(diff)) + ' vs obiettivo'}</span></div>
  <div class="dtit">${nb(fmtK(tot.k), 'kcal', 'xxl')}</div>
  <div class="mrow"><div><b>${r0(tot.p)}</b><span>/ ${tg.p} g</span><small>Proteine</small></div><div><b>${r0(tot.c)}</b><span>/ ${tg.c} g</span><small>Carboidrati</small></div><div><b>${r0(tot.f)}</b><span>/ ${tg.f} g</span><small>Grassi</small></div></div>
  <div class="lrow nb"><span class="lt">Giorno di allenamento</span>${tog(tr, 'trdayTog')}</div></section>`;
  h += `<div class="tl">`;
  slots.forEach(s => { const cs = day[s.k] || [], t = sumCourses(cs); h += mealCard({ k: s.k, name: s.n, time: s.t, cs, t, st: 'menu', act: 'menuEdit' }); });
  h += `</div>`;
  if (!tr) h += `<div class="xs mu" style="margin:-2px 6px 10px">Il Post workout compare solo nei giorni di allenamento.</div>`;
  h += `<h3>Integrazione</h3><div class="card">${S.supps.length ? S.supps.slice().sort((a, b) => (a.t || '').localeCompare(b.t || '')).map(s => `<div class="lrow tap" data-a="suppEdit" data-id="${s.id}"><span class="lic">${IC.pill}</span><span class="lt">${esc(s.n)}<small>${s.t || ''} · ${{ all: 'tutti i giorni', train: 'giorni allenamento', rest: 'giorni riposo' }[s.days]}${s.dose ? ' · ' + esc(s.dose) : ''}</small></span><span class="circ sm ghosty">${IC.ur}</span></div>`).join('') : '<div class="empty">Creatina, vitamine, aminoacidi… Le proteine in polvere dentro un pasto aggiungile come alimento del pasto.</div>'}<button class="pill ghostp wide" data-a="suppNew">${IC.plus} Integratore</button></div>`;
  let wk = Z(), rows = '';
  for (let i = 0; i < 7; i++) {
    const t2 = Z(), tri = S.trainDays.includes(i);
    S.slots.filter(s => !s.tr || tri).forEach(s => addN(t2, sumCourses((S.menu[i] || {})[s.k])));
    addN(wk, t2);
    rows += `<tr class="${i === di ? 'sel' : ''}" data-a="mday" data-v="${i}"><td>${DAYS[i].slice(0, 3)}${tri ? ' <i class="tdot"></i>' : ''}</td><td>${fmtK(t2.k)}</td><td>${r0(t2.p)}</td><td>${r0(t2.c)}</td><td>${r0(t2.f)}</td></tr>`;
  }
  h += `<h3>Settimana</h3><div class="card"><table><tr><th>Giorno</th><th>kcal</th><th>P</th><th>C</th><th>G</th></tr>${rows}<tr class="tot"><td>Media</td><td>${fmtK(wk.k / 7)}</td><td>${r0(wk.p / 7)}</td><td>${r0(wk.c / 7)}</td><td>${r0(wk.f / 7)}</td></tr></table></div>`;
  return h;
}

/* ================= ALIMENTI ================= */
function searchFoods(q, flt, withDishes) {
  const toks = norm(q).split(/\s+/).filter(Boolean);
  let pool = [];
  if (flt !== 'off') pool = pool.concat(S.foods.map(f => ({ ...f, mine: true })));
  if (withDishes && (flt === 'all' || flt === 'dish')) pool = pool.concat(S.dishes.map(dishPer100));
  if (flt === 'dish') pool = pool.filter(x => x.dish);
  if (flt === 'all' || flt === 'off') pool = pool.concat(OFF);
  if (!toks.length) return pool.slice(0, 80);
  const res = [];
  for (const f of pool) {
    const n = f._n || (f._n = norm(f.n));
    if (toks.every(t => n.includes(t))) { let sc = (f.mine || f.dish) ? 0 : 10; if (n.startsWith(toks[0])) sc -= 5; sc += n.length / 40; res.push([sc, f]); }
  }
  return res.sort((a, b) => a[0] - b[0]).slice(0, 80).map(x => x[1]);
}
function vAlimenti() {
  let h = header('Alimenti', canScan() ? circ('scan', IC.bar, 'Scansiona codice a barre') : circ('goToday', IC.flame, 'Oggi', '', 'logo'), circ('foodNew', IC.plus, 'Nuovo alimento'));
  h += `<div class="sbox">${IC.search}<input type="search" placeholder="Cerca: pasta secca, petto pollo…" data-in="fq" value="${esc(UI.fq)}"></div>`;
  h += seg([['all', 'Tutti'], ['mine', 'I miei'], ['off', 'Ufficiali']], UI.ff, 'ff', 'three');
  h += `<div id="fres">${foodResults()}</div>`;
  return h;
}
function foodRow(f, act) {
  return `<div class="frow" data-a="${act}" data-id="${f.id}"><div class="fl"><div class="fn">${esc(f.n)}</div><div class="fm">P ${r1(f.p)} · C ${r1(f.c)} · G ${r1(f.f)}${f.u === 'ml' ? ' · per 100 ml' : ''}</div>${(porOf(f.id) && !f.dish) || rawCooked(f.n) ? `<div class="tags">${rawCooked(f.n) ? `<span class="rc ${rawCooked(f.n)}">${rawCooked(f.n)}</span>` : ''}${porOf(f.id) && !f.dish ? `<span class="fpor">${porTxt(porOf(f.id), f.u === 'ml' ? 'ml' : 'g')}</span>` : ''}</div>` : ''}</div><div class="fk">${nb(r0(f.k), 'kcal', 'sm')}${f.mine ? '<span class="chipo s">mio</span>' : f.dish ? '<span class="chipo s">piatto</span>' : ''}</div></div>`;
}
function foodResults() {
  const res = searchFoods(UI.fq, UI.ff, false);
  if (!res.length) return `<div class="card empty">${UI.ff === 'mine' && !UI.fq ? 'Non hai ancora alimenti tuoi. Creane uno con +.' : 'Nessun risultato. Puoi crearlo con +.'}</div>`;
  return `<div class="xs mu pad">Valori per 100 g</div><div class="card list0">${res.map(f => foodRow(f, 'foodOpen')).join('')}</div>`;
}

/* ================= PIATTI ================= */
function vPiatti() {
  let h = header('Piatti', circ('goToday', IC.flame, 'Oggi', '', 'logo'), circ('dishNew', IC.plus, 'Nuovo piatto'));
  h += `<article class="mc lime big" data-a="dishNew"><div class="mc-top"><div><div class="mc-t">Ricetta nuova o pasto fuori</div><div class="mc-n xl">Componi un piatto</div></div><span class="circ sm ghosty">${IC.ur}</span></div><div class="mc-d">Scegli gli alimenti e i grammi: calorie e macro in tempo reale. Salvalo e usalo nel menu.</div></article>`;
  h += `<h3>Piatti salvati</h3>`;
  if (!S.dishes.length) h += `<div class="card empty">Nessun piatto salvato.</div>`;
  h += `<div class="grid2c">${S.dishes.map(d => { const t = sumItems(d.it), p = dishPer100(d); return `<article class="mc mini" data-a="dishOpen" data-id="${d.id}"><div class="mc-top"><div class="mc-n">${esc(d.n)}</div><span class="circ sm ghosty">${IC.ur}</span></div><div class="mc-v">${nb(fmtK(t.k), 'kcal', 'md')}</div><div class="mc-f"><span>${r0(p.tot)} g · ${r0(p.k)} kcal/100g</span></div></article>`; }).join('')}</div>`;
  return h;
}

/* ================= REPORT ================= */
function vReport() {
  let h = header('Report', circ('wk', IC.left, 'Settimana precedente', 'data-v="-7"'), circ('wk', IC.right, 'Settimana successiva', 'data-v="7"'));
  const t = today(), ws = UI.week;
  let rows = '', tot = Z(), totOut = 0, totBal = 0, nd = 0, totPl = 0, totSteps = 0, totW = 0; const vals = [], labels = [];
  for (let i = 0; i < 7; i++) {
    const d = addDays(ws, i); labels.push(DAYS[i].slice(0, 3) + ' ' + D(d).getDate());
    if (d > t || d < S.start) { vals.push(null); rows += `<tr class="mu"><td>${DAYS[i].slice(0, 3)} ${D(d).getDate()}</td><td colspan="5">–</td></tr>`; continue; }
    const e = energy(d), pl = dayPlanned(d), l = S.log[d] || {};
    vals.push(r0(e.bal)); nd++; addN(tot, e.I); totOut += e.out; totBal += e.bal; totPl += pl.k; totSteps += num(l.steps); totW += num(l.water);
    rows += `<tr data-a="goDay" data-v="${d}" class="${isUnc(d) ? 'uncr' : ''}"><td>${DAYS[i].slice(0, 3)} ${D(d).getDate()}${isTrain(d) ? ' <i class="tdot"></i>' : ''}${isUnc(d) ? '<small>da confermare</small>' : ''}</td><td>${fmtK(e.I.k)}${Math.abs(e.I.k - pl.k) > 5 ? `<small>prev. ${fmtK(pl.k)}</small>` : ''}</td><td>${r0(e.I.p)}</td><td>${r0(e.I.c)}</td><td>${r0(e.I.f)}</td><td class="${e.bal < 0 ? 'lim' : 'warn'}">${sgn(e.bal)}</td></tr>`;
  }
  h += `<div class="mlabel c">Settimana ${fmtShort(ws)} – ${fmtShort(addDays(ws, 6))}</div>`;
  h += `<section class="kpis"><div><div>${nb(nd ? sgn(totBal) : '–', nd ? 'kcal' : '', 'xl')}</div><div class="lbl">Bilancio settimana</div></div><div class="kpi-r"><div>${nb(nd ? (totBal < 0 ? '−' : '+') + r1(Math.abs(totBal) / KCAL_KG).toString().replace('.', ',') : '–', nd ? 'kg' : '', 'xl')}</div><div class="lbl">Stima peso</div></div></section>`;
  { const end = addDays(ws, 6) < t ? addDays(ws, 6) : t, cv = [], cl = [];
    for (let i = 13; i >= 0; i--) { const x = addDays(end, -i); cl.push(DAYS[dowOf(x)].slice(0, 3) + ' ' + D(x).getDate()); cv.push(x < S.start || x > t ? null : r0(energy(x).bal)); }
    const sel = UI.rsel != null && cv[UI.rsel] != null ? UI.rsel : 13;
    h += `<div class="xs mu" style="margin:14px 4px -6px">Bilancio ultimi 14 giorni · tocca il grafico</div>` + lineChart(cv, cl, sel, { zero: true, unit: 'kcal', fmt: sgn, taps: cv.map((v, i) => ({ a: 'rsel', v: i })) }); }
  if (nd) h += `<div class="stats3"><div><b>${fmtK(tot.k / nd)}</b><span>kcal medie</span></div><div><b class="${tot.k > totPl ? 'warn' : ''}">${sgn(tot.k - totPl)}</b><span>fuori menu</span></div><div><b>${fmtK(totSteps / nd)}</b><span>passi medi</span></div></div>`;
  h += `<div class="card"><table><tr><th>Giorno</th><th>kcal</th><th>P</th><th>C</th><th>G</th><th>Bil.</th></tr>${rows}${nd ? `<tr class="tot"><td>Media</td><td>${fmtK(tot.k / nd)}</td><td>${r0(tot.p / nd)}</td><td>${r0(tot.c / nd)}</td><td>${r0(tot.f / nd)}</td><td>${sgn(totBal / nd)}</td></tr>` : ''}</table><div class="xs mu" style="margin-top:8px">Tocca un giorno per aprirlo · acqua media ${fmtK(nd ? totW / nd : 0)} ml · consumo medio ${fmtK(nd ? totOut / nd : 0)} kcal</div></div>`;
  // mese
  const [yy, mm] = UI.month.split('-').map(Number); const first = UI.month + '-01'; const dim = new Date(yy, mm, 0).getDate();
  let mt = Z(), mb = 0, mo = 0, mn = 0, ms = 0, mw = 0;
  for (let i = 0; i < dim; i++) { const d = addDays(first, i); if (d > t || d < S.start) continue; const e = energy(d); addN(mt, e.I); mb += e.bal; mo += e.out; mn++; ms += num((S.log[d] || {}).steps); mw += num((S.log[d] || {}).water); }
  const mName = new Date(yy, mm - 1, 1).toLocaleDateString('it-IT', { month: 'long', year: 'numeric' });
  h += `<h3>Media mensile</h3><div class="card"><div class="between">${circ('mo', IC.left, 'Mese precedente', 'data-v="-1"', 'sm')}<b class="cap">${mName}</b>${circ('mo', IC.right, 'Mese successivo', 'data-v="1"', 'sm')}</div>
  ${mn ? `<div class="mhero">${nb(fmtK(mt.k / mn), 'kcal', 'xl')}<span class="lbl">media giornaliera · ${mn} giorni</span></div>
  <div class="mrow"><div><b>${r0(mt.p / mn)}</b><span>g</span><small>Proteine</small></div><div><b>${r0(mt.c / mn)}</b><span>g</span><small>Carboidrati</small></div><div><b>${r0(mt.f / mn)}</b><span>g</span><small>Grassi</small></div></div>
  <table><tr><td>Consumo medio</td><td>${fmtK(mo / mn)} kcal</td></tr><tr><td>Bilancio medio</td><td class="${mb < 0 ? 'lim' : 'warn'}">${sgn(mb / mn)} kcal</td></tr><tr><td>Bilancio del mese</td><td class="${mb < 0 ? 'lim' : 'warn'}">${sgn(mb)} kcal ≈ ${r1(Math.abs(mb) / KCAL_KG)} kg</td></tr><tr><td>Passi medi</td><td>${fmtK(ms / mn)}</td></tr><tr><td>Acqua media</td><td>${fmtK(mw / mn)} ml</td></tr></table>` : '<div class="empty">Nessun dato in questo mese.</div>'}</div>`;
  // peso
  const W = weightsSorted(), wp = W.filter(w => num(w.kg) > 0).slice(-30);
  h += `<h3>Peso e BIA</h3><div class="card"><div class="between"><div>${wp.length ? nb(r1(wp[wp.length - 1].kg).toString().replace('.', ','), 'kg', 'xl') : '<span class="mu">Nessuna pesata</span>'}${wp.length > 1 ? `<div class="lbl">${(() => { const dd = num(wp[wp.length - 1].kg) - num(wp[0].kg); return `<span class="${dd <= 0 ? 'up' : 'warn'}">${dd <= 0 ? '▼' : '▲'} ${r1(Math.abs(dd))} kg</span> dal ${fmtShort(wp[0].d)}`; })()}</div>` : ''}</div>${circ('wNew', IC.plus, 'Nuova misurazione')}</div>
  ${wp.length > 1 ? lineChart(wp.map(w => num(w.kg)), wp.map(w => fmtShort(w.d)), wp.length - 1, { unit: 'kg', fmt: v => r1(v).toString().replace('.', ',') }) : '<div class="xs mu" style="margin:8px 0">Il grafico compare dalla seconda pesata.</div>'}
  <div class="list0">${W.slice().reverse().slice(0, 20).map(w => `<div class="frow" data-a="wEdit" data-v="${w.d}"><div class="fl"><div class="fn">${fmtShort(w.d)}/${w.d.slice(2, 4)}</div><div class="fm">${w.fat ? 'MG ' + w.fat + '% ' : ''}${w.ffm ? '· MM ' + w.ffm + ' kg ' : ''}${w.bmr ? '· BMR ' + w.bmr : ''}</div></div><div class="fk">${w.kg ? nb(r1(w.kg).toString().replace('.', ','), 'kg', 'sm') : ''}</div></div>`).join('')}</div></div>`;
  return h;
}

/* ================= SHEETS ================= */
function sheetWrap(title, body, foot = '', closeA = 'close1', right = '') {
  return `<div class="sheet"><div class="pan"><div class="hd">${circ(closeA, IC.left, 'Chiudi')}<b>${title}</b>${right || '<span style="width:48px"></span>'}</div><div class="bd">${body}</div>${foot ? `<div class="ft">${foot}</div>` : ''}</div></div>`;
}
function sheet1() {
  if (UI.scan) return sScan();
  if (UI.ed) return sEditor();
  if (UI.fd) return sFood();
  if (UI.sp) return sSupp();
  if (UI.cp) return sCopy();
  if (UI.shop) return sShop();
  if (UI.wm) return sWeight();
  if (UI.md) return sMeal();
  if (UI.brkS) return sBrk();
  if (UI.set) return sSettings();
  return '';
}
function sMeal() {
  const d = UI.cur, k = UI.md.k, s = S.slots.find(x => x.k === k), m = mealSt(d, k), act = mealActual(d, k), t = sumCourses(act), pl = sumCourses(planFor(d)[k]);
  let b = `<div class="big-t">${esc(s.n)}</div><div class="between" style="margin:-4px 0 14px"><span class="mu">${s.t} · ${fmtD(d)}</span>${m.st === 'swap' ? `<span class="chipo ${t.k > pl.k ? 'w' : ''}">${t.k >= pl.k ? '▲' : '▼'} ${fmtK(Math.abs(t.k - pl.k))} vs previsto</span>` : ''}</div>`;
  b += `<div class="lbl2">Calorie del pasto</div>${fpBar(fmtK(t.k), 'kcal', '', 100, false, true)}<div class="mrow"><div><b>${r0(t.p)}</b><span>g</span><small>Proteine</small></div><div><b>${r0(t.c)}</b><span>g</span><small>Carboidrati</small></div><div><b>${r0(t.f)}</b><span>g</span><small>Grassi</small></div></div>`;
  b += `<div class="lbl2">Stato</div>${seg([['plan', 'Previsto'], ['swap', 'Altro'], ['skip', 'Saltato']], m.st, 'mdSt', 'three')}`;
  b += `<div class="lbl2">${m.st === 'swap' ? 'Cosa hai mangiato' : 'Cosa prevede il menu'}</div><div class="card">${m.st === 'skip' ? '<div class="empty">Pasto saltato</div>' : coursesHtml(act)}</div>`;
  if (m.st === 'swap') b += `<div class="card soft"><div class="lbl2" style="margin-top:0">Era previsto · ${fmtK(pl.k)} kcal</div>${coursesHtml(planFor(d)[k])}</div>`;
  return sheetWrap('Pasto', b, swipe('mdEdit', m.st === 'swap' ? 'Modifica il pasto' : 'Ho mangiato altro', IC.edit, `data-k="${k}"`), 'mdClose');
}
function sBrk() {
  const e = energy(UI.cur);
  const r = (ic, l, v, sub) => `<div class="lrow"><span class="lic">${ic}</span><span class="lt">${l}${sub ? `<small>${sub}</small>` : ''}</span><b class="rv">${fmtK(v)}</b></div>`;
  let b = `<div class="big-t">${e.bal < 0 ? 'Deficit' : 'Surplus'}</div><div class="kpis one">${nb(sgn(e.bal), 'kcal', 'xxl')}</div><div class="lbl" style="margin-bottom:16px">≈ ${r1(Math.abs(e.bal) / KCAL_KG * 1000)} g di massa grassa ${e.bal < 0 ? 'in meno' : 'in più'}</div>`;
  b += `<div class="card">${r(IC.dish, 'Mangiate', e.I.k)}</div>`;
  b += `<h3>Consumo · ${fmtK(e.out)} kcal</h3><div class="card">${r(IC.clock, 'Metabolismo basale', e.B.v, e.B.src === 'BIA' ? 'dalla BIA' : 'stima con formula')}${r(IC.home, 'Attività quotidiana', e.neat, (JOB[S.profile.job] || JOB.sed).n)}${r(IC.steps, 'Passi', e.sk, fmtK(e.steps) + ' passi' + (e.stepsEst ? ' · stimati' : ''))}${r(IC.flame, 'Allenamento', e.tk, 'esclusi i passi già contati')}${r(IC.leaf, 'Digestione', e.tef, 'effetto termico del cibo')}</div>`;
  b += `<div class="xs mu pad">Peso usato ${r1(e.W)} kg. Passi e allenamento contano solo la quota oltre il basale, per non conteggiarlo due volte. Valori stimati.</div>`;
  return sheetWrap('Bilancio', b, '', 'brkClose');
}
/* --- Editor --- */
function openEditor(o) { UI.ed = o; }
function sEditor() {
  const E = UI.ed, isDish = E.mode === 'dish', t = sumCourses(E.cs);
  let b = `<div class="big-t">${esc(isDish ? (E.n || 'Nuovo piatto') : E.title.split(' · ')[0])}</div><div class="mu" style="margin:-4px 0 14px">${esc(isDish ? 'Componi e salva' : E.title.split(' · ').slice(1).join(' · '))}</div>`;
  if (isDish) b += `<div class="lbl2">Nome</div><input class="gin" data-ch="edN" value="${esc(E.n || '')}" placeholder="es. Pasta al pesto di mamma"><div class="lbl2">Peso finale cotto (facoltativo)</div><label class="gpill"><input inputmode="decimal" data-ch="edY" value="${E.y || ''}" placeholder="somma ingredienti"><span>g</span></label><div class="xs mu" style="margin:6px 4px 0">Pesando il piatto finito, i valori per 100 g restano esatti anche se l'acqua evapora o viene assorbita.</div>`;
  E.cs.forEach((c, ci) => {
    b += `<div class="lbl2 between">${isDish ? 'Ingredienti' : `<input class="cin" list="courses" data-ch="edL" data-ci="${ci}" value="${esc(c.l)}">${circ('courseMenu', IC.hdots, 'Opzioni portata', `data-ci="${ci}"`, 'sm')}`}</div><div class="card">
    ${c.it.map((it, ii) => { const n = itemN(it); return `<div class="irow"><div class="nm">${esc(nameOf(it.r))}${rawCooked(nameOf(it.r)) ? ` <span class="rc ${rawCooked(nameOf(it.r))}">${rawCooked(nameOf(it.r))}</span>` : ''}<small id="ek${ci}_${ii}">${r0(n.k)} kcal · P ${r0(n.p)} C ${r0(n.c)} G ${r0(n.f)}${pcs(it.r, it.g) ? ' · ≈ ' + pcs(it.r, it.g) : ''}</small></div><label class="gpill s"><input inputmode="decimal" data-in="edG" data-ci="${ci}" data-ii="${ii}" value="${it.g}"><span>${unitOf(it.r)}</span></label><button class="x" data-a="itemMenu" data-ci="${ci}" data-ii="${ii}" aria-label="Opzioni">${IC.hdots}</button></div>`; }).join('') || '<div class="empty">Nessun alimento</div>'}
    <button class="pill ghostp wide" data-a="pkOpen" data-ci="${ci}">${IC.plus} ${isDish ? 'Ingrediente' : 'Alimento o piatto'}</button></div>`;
  });
  if (!isDish) b += `<button class="pill wide" data-a="edAddC">${IC.plus} Portata</button><datalist id="courses">${COURSES.map(c => `<option value="${c}">`).join('')}</datalist>`;
  { const st = {}; E.cs.forEach(c => c.it.forEach(it => { const n = nameOf(it.r), k = norm(n.split(',')[0]), rc = rawCooked(n); if (rc) (st[k] = st[k] || new Set()).add(rc); })); const mix = Object.entries(st).filter(([k, v]) => v.size > 1).map(([k]) => k); if (mix.length) b += `<div class="note">Attenzione: hai ${esc(mix.join(', '))} sia crudo che cotto. Controlla di non contarlo due volte.</div>`; }
  if (E.mode === 'day') b += `<div class="xs mu pad">Il pasto previsto resta salvato: nel report vedi la differenza tra previsto e reale.</div>`;
  if (isDish) b += `<button class="pill wide" style="margin-top:16px" data-a="dishUse">${IC.dish} Usa in un pasto di oggi</button>${E.id ? `<button class="pill danger wide" data-a="dishDel">${IC.trash} Elimina piatto</button>` : ''}`;
  let f = `<div id="edTot">${edTotHtml()}</div>` + swipe(isDish ? 'dishSave' : 'edSave', isDish ? 'Salva piatto' : 'Salva');
  return sheetWrap(isDish ? 'Piatto' : E.mode === 'menu' ? 'Menu' : 'Pasto reale', b, f, 'edClose');
}
function edTotHtml() {
  const E = UI.ed, t = sumCourses(E.cs);
  let x = `<div class="ftot">${nb(fmtK(t.k), 'kcal', 'lg')}<span>P ${r0(t.p)} · C ${r0(t.c)} · G ${r0(t.f)}</span></div>`;
  if (E.mode === 'dish') { const w = num(E.y) || t.g; if (w) x += `<div class="xs mu ftx">Per 100 g: ${r0(t.k * 100 / w)} kcal · P ${r1(t.p * 100 / w)} · C ${r1(t.c * 100 / w)} · G ${r1(t.f * 100 / w)} — peso ${r0(w)} g</div>`; }
  else if (E.planK != null) x += `<div class="xs mu ftx">Previsto ${fmtK(E.planK)} kcal</div>`;
  return x;
}
function edRefresh(ci, ii) {
  const it = UI.ed.cs[ci].it[ii]; const el = document.getElementById(`ek${ci}_${ii}`); const n = itemN(it);
  if (el) el.textContent = `${r0(n.k)} kcal · P ${r0(n.p)} C ${r0(n.c)} G ${r0(n.f)}`;
  const t = document.getElementById('edTot'); if (t) t.innerHTML = edTotHtml();
}
/* --- Picker --- */
function sPicker() {
  const P = UI.pk; let b = '';
  if (P.sel) {
    const f = food(P.sel), n = itemN({ r: P.sel, g: P.g }), u = f.u === 'ml' ? 'ml' : 'g';
    const rcs = rawCooked(f.n);
    b += `<div class="mc lime selc"><div class="mc-t">per 100 ${u}: ${r0(f.k)} kcal · P ${r1(f.p)} · C ${r1(f.c)} · G ${r1(f.f)}</div><div class="mc-n">${esc(f.n)}</div>${rcs ? `<div class="rch">${rcs === 'crudo' ? 'Valori a crudo: pesalo prima di cuocerlo' : 'Valori da cotto: pesalo dopo la cottura'}</div>` : ''}
    <div class="qty"><label><input inputmode="decimal" data-in="pkG" value="${P.g}" id="pkG"><span>${u}</span></label><b id="pkK">${r0(n.k)}<sup>kcal</sup></b></div>
    ${(() => { const po = porOf(P.sel); if (po && num(po.g) && !f.dish) return `<div class="pcs"><span class="pct">${porTxt(po, u)}</span><div class="step"><button data-a="pkPc" data-v="-1" aria-label="Meno">−</button><b id="pkPcs">${pcs(P.sel, P.g) || '0 ' + esc(po.p || po.n)}</b><button data-a="pkPc" data-v="1" aria-label="Più">+</button></div></div>`; if (f.dish) return `<div class="seg"><button class="pill" data-a="pkPor" data-v="${r0(f.tot)}">Intero</button><button class="pill" data-a="pkPor" data-v="${r0(f.tot / 2)}">Metà</button></div>`; return ''; })()}
    <div class="row"><button class="pill" data-a="pkCancel">Annulla</button><button class="pill dark" data-a="pkAdd">${IC.check} Aggiungi</button></div></div>`;
  }
  b += `<div class="sbox">${IC.search}<input type="search" data-in="pkQ" value="${esc(P.q)}" placeholder="Cerca alimento…" id="pkQ"></div>`;
  b += seg([['all', 'Tutti'], ['mine', 'Miei'], ...(P.noDish ? [] : [['dish', 'Piatti']]), ['off', 'Ufficiali']], P.f, 'pkF', P.noDish ? 'three' : 'four');
  if (canScan() && !P.cb) b += `<button class="pill ghostp wide" style="margin:0 0 12px" data-a="scan">${IC.bar} Scansiona codice a barre</button>`;
  b += `<div id="pkRes">${pkResults()}</div>`;
  return sheetWrap('Aggiungi', b, '', 'pkClose', circ('pkNewFood', IC.plus, 'Nuovo alimento')).replace('class="sheet"', 'class="sheet" style="z-index:50"');
}
function pkResults() {
  const P = UI.pk; let r = searchFoods(P.q, P.f, !P.noDish); if (P.noDish) r = r.filter(x => !x.dish);
  if (!r.length) return '<div class="card empty">Nessun risultato. Crea l’alimento con +.</div>';
  return `<div class="card list0">${r.map(f => foodRow(f, 'pkSel')).join('')}</div>`;
}
/* --- Alimento --- */
function sFood() {
  const F = UI.fd, f = F.f, ro = F.mode === 'view';
  const inp = (k, lab, unit) => `<div><div class="lbl2">${lab}</div><label class="gpill"><input ${ro ? 'disabled' : ''} inputmode="decimal" data-ch="fd" data-k="${k}" value="${esc(f[k] ?? '')}" placeholder="0"><span>${unit}</span></label></div>`;
  let b = `<div class="big-t">${esc(f.n || 'Nuovo alimento')}</div><div class="mu" style="margin:-4px 0 12px">${ro ? 'Banca dati ufficiale · sola lettura' : 'Valori per 100 ' + (f.u === 'ml' ? 'ml' : 'g')}</div>`;
  if (f.src === 'off') b += `<div class="note">Dati da Open Food Facts (codice ${esc(f.code)}): confrontali con l’etichetta prima di salvare.</div>`;
  if (!ro) b += `<div class="lbl2">Nome</div><input class="gin" data-ch="fd" data-k="n" value="${esc(f.n || '')}" placeholder="es. Whey isolate MyBrand"><div class="lbl2">Valori riferiti a</div>${seg([['g', '100 g'], ['ml', '100 ml']], f.u === 'ml' ? 'ml' : 'g', 'fdU', 'two')}`;
  b += `<div class="lbl2">Calorie</div><label class="gpill lime"><input ${ro ? 'disabled' : ''} inputmode="decimal" data-ch="fd" data-k="k" value="${esc(f.k ?? '')}" placeholder="0"><span>kcal</span></label>`;
  b += `<div class="grid2">${inp('p', 'Proteine', 'g')}${inp('c', 'Carboidrati', 'g')}${inp('f', 'Grassi', 'g')}${inp('fi', 'Fibre', 'g')}</div>`;
  if (!ro) {
    const calc = num(f.p) * 4 + num(f.c) * 4 + num(f.f) * 9 + num(f.al) * 7 + num(f.fi) * 2;
    if (num(f.k) && calc && Math.abs(calc - num(f.k)) > Math.max(15, num(f.k) * 0.12)) b += `<div class="note">Controlla: dai macro risultano circa ${r0(calc)} kcal, tu hai scritto ${r0(f.k)}.</div>`;
    b += `<div class="lbl2">Porzione comoda (facoltativa)</div><div class="row"><input class="gin" data-ch="fdPorN" value="${esc((f.por || {}).n || '')}" placeholder="misurino, uovo, fetta"><label class="gpill auto" style="width:120px"><input inputmode="decimal" data-ch="fdPorG" value="${(f.por || {}).g || ''}" placeholder="0"><span>g</span></label></div>${f.por && f.por.n && num(f.por.g) ? `<div class="fpor big">${porTxt(f.por)}</div>` : ''}`;
  } else {
    const po = porOf(f.id) || {};
    b += `<div class="lbl2">Porzione · modificabile</div><div class="row"><input class="gin" data-ch="porN" value="${esc(po.n || '')}" placeholder="es. uovo, fetta"><label class="gpill auto" style="width:120px"><input inputmode="decimal" data-ch="porG" value="${po.g || ''}" placeholder="0"><span>${f.u === 'ml' ? 'ml' : 'g'}</span></label></div>${po.n && po.g ? `<div class="fpor big">${porTxt(po, f.u === 'ml' ? 'ml' : 'g')}</div>` : ''}<div class="xs mu pad">Pesi medi indicativi della parte che si mangia. Se i tuoi sono diversi, correggili: vale per tutta l'app.</div>`;
    if (f.cat) b += `<div class="xs mu pad">Categoria: ${esc(f.cat)}<br>Fonte: Banca dati svizzera dei valori nutritivi (USAV).</div>`;
  }
  if (F.mode === 'edit') b += `<button class="pill danger wide" style="margin-top:16px" data-a="foodDel">${IC.trash} Elimina alimento</button>`;
  const foot = ro ? swipe('foodDup', 'Duplica come mio', IC.copy) : swipe('foodSave', 'Salva');
  return sheetWrap(F.mode === 'new' ? 'Nuovo' : ro ? 'Ufficiale' : 'Modifica', b, foot, 'close1');
}
/* --- Integratore --- */
function sSupp() {
  const s = UI.sp, ex = s.id && S.supps.some(x => x.id === s.id);
  let b = `<div class="big-t">${esc(s.n || 'Integratore')}</div><div class="lbl2">Nome</div><input class="gin" data-ch="sp" data-k="n" value="${esc(s.n || '')}" placeholder="es. Creatina monoidrato">
  <div class="grid2"><div><div class="lbl2">Dose</div><input class="gin" data-ch="sp" data-k="dose" value="${esc(s.dose || '')}" placeholder="5 g, 2 cps"></div><div><div class="lbl2">Orario</div><input class="gin" type="time" data-ch="sp" data-k="t" value="${s.t || ''}"></div></div>
  <div class="lbl2">Quando</div>${seg([['all', 'Sempre'], ['train', 'Allenamento'], ['rest', 'Riposo']], s.days, 'spDays', 'three')}
  <div class="lbl2">Calorie (facoltativo)</div>
  ${s.r ? `<div class="card"><div class="irow"><div class="nm">${esc(nameOf(s.r))}</div><label class="gpill s"><input inputmode="decimal" data-ch="sp" data-k="g" value="${s.g || ''}"><span>g</span></label><button class="x" data-a="spUnlink">${IC.close}</button></div></div>` : `<button class="pill ghostp wide" data-a="spLink">${IC.plus} Collega un alimento con calorie</button>`}
  <div class="xs mu pad">Le calorie si contano quando lo segni come preso nella giornata.</div>`;
  if (ex) b += `<button class="pill danger wide" data-a="spDel">${IC.trash} Elimina integratore</button>`;
  return sheetWrap(ex ? 'Integratore' : 'Nuovo', b, swipe('spSave', 'Salva'));
}
function sCopy() {
  const C = UI.cp;
  let b = `<div class="big-t">Copia ${DAYS[UI.mday]}</div><div class="mu" style="margin:-4px 0 14px">Su quali giorni? I pasti verranno sovrascritti.</div><div class="card">${DAYS.map((d, i) => i === UI.mday ? '' : `<div class="lrow"><span class="lt">${d}</span>${tog(!!C[i], 'cpTog', `data-v="${i}"`)}</div>`).join('')}</div>`;
  return sheetWrap('Copia', b, swipe('cpDo', 'Copia i giorni', IC.copy));
}
/* --- Spesa --- */
function shopList(mode) {
  const agg = {};
  const addIt = (r, g, depth) => {
    if (r[0] === 'd') { const d = S.dishes.find(x => x.id === r); if (!d || depth > 2) return; const t = sumItems(d.it), w = num(d.y) || t.g || 1; d.it.forEach(i => addIt(i.r, num(i.g) * g / w, depth + 1)); return; }
    agg[r] = (agg[r] || 0) + g;
  };
  const from = mode === 'rest' ? dowOf(today()) : 0;
  for (let i = from; i < 7; i++) { const tr = S.trainDays.includes(i); S.slots.filter(s => !s.tr || tr).forEach(s => ((S.menu[i] || {})[s.k] || []).forEach(c => c.it.forEach(it => addIt(it.r, num(it.g), 0)))); }
  const groups = {};
  Object.entries(agg).forEach(([r, g]) => { const f = food(r); const cat = f ? (f.cat ? f.cat.split('/')[0] : 'I miei alimenti') : 'Altro'; (groups[cat] = groups[cat] || []).push({ r, g, n: nameOf(r), u: unitOf(r) }); });
  return groups;
}
function sShop() {
  const G = shopList(UI.shopMode), keys = Object.keys(G).sort(); const all = keys.reduce((a, k) => a + G[k].length, 0), done = keys.reduce((a, k) => a + G[k].filter(x => S.shop[x.r]).length, 0);
  let b = `<div class="big-t">Lista della spesa</div><div class="mu" style="margin:-4px 0 4px">${done}/${all} presi</div>${seg([['week', 'Tutta la settimana'], ['rest', 'Fino a domenica']], UI.shopMode || 'week', 'shopMode', 'two')}`;
  if (!keys.length) b += '<div class="card empty">Il menu è vuoto.</div>';
  keys.forEach(k => {
    b += `<div class="lbl2">${esc(k)}</div><div class="card">${G[k].sort((a, c) => a.n.localeCompare(c.n)).map(x => `<button class="chk ${S.shop[x.r] ? 'on' : ''}" data-a="shopTog" data-v="${x.r}"><i>${S.shop[x.r] ? IC.check : ''}</i><span>${esc(x.n)}${pcs(x.r, x.g) ? `<small class="mu"> · ≈ ${pcs(x.r, x.g)}</small>` : ''}</span><b>${x.g >= 1000 ? r1(x.g / 1000) + (x.u === 'ml' ? ' l' : ' kg') : r0(x.g) + ' ' + x.u}</b></button>`).join('')}</div>`;
  });
  b += `<div class="xs mu pad">Quantità come scritte nel menu (crudo o cotto). I piatti sono scomposti negli ingredienti.</div><button class="pill wide" data-a="shopReset">Togli tutte le spunte</button>`;
  return sheetWrap('Spesa', b, swipe('shopShare', 'Condividi lista', IC.cart));
}
function sWeight() {
  const w = UI.wm;
  const inp = (k, lab, u) => `<div><div class="lbl2">${lab}</div><label class="gpill"><input inputmode="decimal" data-ch="wm" data-k="${k}" value="${esc(w[k] ?? '')}" placeholder="0"><span>${u}</span></label></div>`;
  let b = `<div class="big-t">Misurazione</div><div class="lbl2">Data</div><input class="gin" type="date" data-ch="wm" data-k="d" value="${w.d}"><div class="lbl2">Peso</div><label class="gpill lime"><input inputmode="decimal" data-ch="wm" data-k="kg" value="${esc(w.kg ?? '')}" placeholder="0"><span>kg</span></label><div class="grid2">${inp('fat', 'Massa grassa', '%')}${inp('ffm', 'Massa magra', 'kg')}</div>${inp('bmr', 'Metabolismo basale BIA', 'kcal')}<div class="xs mu pad">Con il metabolismo basale della BIA, da questa data il bilancio usa quel valore.</div>`;
  if (UI.wm.old) b += `<button class="pill danger wide" data-a="wDel">${IC.trash} Elimina misurazione</button>`;
  return sheetWrap('Peso e BIA', b, swipe('wSave', 'Salva peso'));
}
/* --- Impostazioni --- */
function sSettings() {
  const p = S.profile, T = S.targets, R = S.rem, B = bmrAt(today());
  const pi = (k, lab, u, im = 'decimal') => `<div><div class="lbl2">${lab}</div><label class="gpill"><input inputmode="${im}" data-ch="pf" data-k="${k}" value="${esc(p[k] ?? '')}"><span>${u}</span></label></div>`;
  const ti = (g, k, lab, u) => `<div><div class="lbl2">${lab}</div><label class="gpill s"><input inputmode="decimal" data-ch="tg" data-g="${g}" data-k="${k}" value="${T[g][k]}"><span>${u}</span></label></div>`;
  let b = '';
  if (!p.setup) b += `<article class="mc lime big"><div class="mc-n xl">Benvenuto</div><div class="mc-d">Compila il profilo e salva in fondo. Poi vai su Menu e inserisci la tua dieta settimanale.</div></article>`;
  b += `<h3>Profilo</h3><div class="lbl2">Nome</div><input class="gin" data-ch="pf" data-k="name" value="${esc(p.name)}" placeholder="Il tuo nome">
  <div class="lbl2">Sesso</div>${seg([['M', 'Uomo'], ['F', 'Donna']], p.sex, 'sexSet', 'two')}
  <div class="grid3">${pi('age', 'Età', 'anni', 'numeric')}${pi('height', 'Altezza', 'cm', 'numeric')}${pi('weight', 'Peso', 'kg')}</div>
  <div class="lbl2">Metabolismo basale dalla BIA</div><label class="gpill lime"><input inputmode="numeric" data-ch="pf" data-k="bmr" value="${esc(p.bmr)}" placeholder="${fmtK(B.v)}"><span>kcal</span></label>
  <div class="xs mu pad">In uso: ${fmtK(B.v)} kcal (${B.src === 'BIA' ? 'da BIA' : 'stima Mifflin-St Jeor'}). Quando rifai la BIA aggiornalo dal Report.</div>
  <div class="lbl2">Attività durante la giornata (esclusi passi e allenamento)</div>${seg(Object.entries(JOB).map(([k, v]) => [k, v.n.split(' (')[0]]), p.job, 'jobSet', 'three')}
  <div class="card" style="margin-top:12px"><div class="lrow nb"><span class="lt">Calorie spese per digerire<small>consigliato</small></span>${tog(!!p.tef, 'tefTog')}</div></div>
  <div class="lbl2">Obiettivo acqua</div><label class="gpill"><input inputmode="numeric" data-ch="pf" data-k="water" value="${p.water}"><span>ml</span></label>`;
  b += `<h3>Obiettivi · allenamento</h3><div class="grid4">${ti('train', 'k', 'Kcal', '')}${ti('train', 'p', 'Prot.', 'g')}${ti('train', 'c', 'Carb.', 'g')}${ti('train', 'f', 'Grassi', 'g')}</div>
  <h3>Obiettivi · riposo</h3><div class="grid4">${ti('rest', 'k', 'Kcal', '')}${ti('rest', 'p', 'Prot.', 'g')}${ti('rest', 'c', 'Carb.', 'g')}${ti('rest', 'f', 'Grassi', 'g')}</div>`;
  b += `<h3>Allenamento</h3><div class="lbl2">Giorni previsti</div><div class="seg seven">${DS.map((x, i) => `<button class="pill ${S.trainDays.includes(i) ? 'on' : ''}" data-a="trToggle" data-v="${i}">${x}</button>`).join('')}</div>
  <div class="lbl2">Allenamento tipo</div><div class="trow"><select class="psel" data-ch="dtT">${TRAIN.map(t => `<option value="${t.k}" ${t.k === S.defTrain.t ? 'selected' : ''}>${t.n}</option>`).join('')}</select><label class="minp"><input inputmode="numeric" data-ch="dtM" value="${S.defTrain.min}"><span>min</span></label></div>
  <div class="xs mu pad">Conta il tempo totale in palestra, pause comprese.</div>`;
  b += `<h3>Pasti e orari</h3><div class="card">${S.slots.map((s, i) => `<div class="trow"><input class="gin" data-ch="slN" data-i="${i}" value="${esc(s.n)}"><input class="gin tm" type="time" data-ch="slT" data-i="${i}" value="${s.t}"></div>`).join('')}</div>`;
  b += `<h3>Promemoria</h3><div class="card">
  <div class="lrow"><span class="lt">Pasti<small>con il menu del giorno</small></span>${tog(R.meals, 'rmTog', 'data-v="meals"')}</div>
  <div class="lrow"><span class="lt">Integratori</span>${tog(R.supps, 'rmTog', 'data-v="supps"')}</div>
  <div class="lrow"><span class="lt">Acqua</span>${tog(R.water, 'rmTog', 'data-v="water"')}</div>
  <div class="grid3"><div><div class="lbl2">Dalle</div><input class="gin" type="time" data-ch="rmv" data-k="waterFrom" value="${R.waterFrom}"></div><div><div class="lbl2">Alle</div><input class="gin" type="time" data-ch="rmv" data-k="waterTo" value="${R.waterTo}"></div><div><div class="lbl2">Ogni</div><label class="gpill"><input inputmode="decimal" data-ch="rmv" data-k="waterEvery" value="${R.waterEvery}"><span>h</span></label></div></div>
  <div class="lrow"><span class="lt">Pesata settimanale</span>${tog(R.weigh, 'rmTog', 'data-v="weigh"')}</div>
  <div class="grid2"><div><div class="lbl2">Giorno</div><select class="gin" data-ch="rmv" data-k="weighDay">${DAYS.map((d, i) => `<option value="${i}" ${+R.weighDay === i ? 'selected' : ''}>${d}</option>`).join('')}</select></div><div><div class="lbl2">Ora</div><input class="gin" type="time" data-ch="rmv" data-k="weighTime" value="${R.weighTime}"></div></div>
  <div class="lbl2">Promemoria serale “inserisci passi e allenamento”</div><input class="gin" type="time" data-ch="rmv" data-k="evening" value="${R.evening}">
  <button class="pri" style="width:100%;margin-top:12px" data-a="ics">Crea calendario promemoria</button></div>`;
  b += `<h3>Accesso e dati</h3><div class="card"><div class="lbl2" style="margin-top:0">PIN di accesso (4–6 cifre)</div><div class="row"><input class="gin" inputmode="numeric" type="password" id="pinIn" placeholder="${p.pin ? 'PIN attivo' : 'nessun PIN'}"><button class="pill auto on" data-a="pinSet">Imposta</button>${p.pin ? '<button class="pill auto danger" data-a="pinOff">Togli</button>' : ''}</div>
  <div class="xs mu" style="margin-top:4px">Il PIN blocca l'app su questo telefono. I dati restano solo qui: chi apre il link sul suo telefono ha la sua app, vuota e personale.</div>
  <div class="row" style="margin-top:12px"><button class="pill" data-a="backup">Backup dati</button><button class="pill" data-a="restore">Ripristina</button></div>
  <button class="pill wide" style="margin-top:8px" data-a="csv">Esporta diario CSV (Excel)</button>
  <input type="file" id="restoreF" accept=".json,application/json" style="display:none">
  <div class="note">Fai un backup ogni tanto e salvalo su iCloud Drive: se cambi telefono ripristini tutto.</div>
  <button class="pill danger wide" data-a="reset">${IC.trash} Cancella tutti i dati</button></div>
  <div class="xs mu pad" style="margin-bottom:10px">Fonte alimenti: Banca dati svizzera dei valori nutritivi, USAV, V5.3 (naehrwertdaten.ch). Consumi: stime dal Compendium of Physical Activities. Tutti i calcoli sono stime e non sostituiscono il parere del medico o del nutrizionista.</div>`;
  return sheetWrap('Impostazioni', b, swipe('setSave', p.setup ? 'Salva' : 'Salva e inizia'), 'setSave');
}

function sScan() {
  const sc = UI.scan;
  let b = `<div class="big-t">Scansiona</div><div class="mu" style="margin:-4px 0 14px">Inquadra il codice a barre del prodotto</div>
  <div id="scanv" class="scanv">${sc.st === 'load' ? '<div class="scanmsg">Cerco il prodotto…</div>' : sc.st !== 'cam' ? `<div class="scanmsg">${IC.bar}<span>Fotocamera in avvio…</span></div>` : ''}</div>
  ${sc.msg ? `<div class="note">${esc(sc.msg)}</div>` : ''}
  <div class="lbl2">Oppure scrivi il codice</div><div class="row"><input class="gin" id="scanCode" inputmode="numeric" placeholder="es. 8001234567890" value="${esc(sc.code || '')}"><button class="pill on auto" data-a="scanGo">Cerca</button></div>
  <div class="xs mu pad">Dati da Open Food Facts, database aperto (licenza ODbL). Controlla sempre i valori con l’etichetta.</div>`;
  return sheetWrap('Codice a barre', b, '', 'scanClose');
}

/* ================= AZIONI ================= */
const A = {
  dayOk: () => { const l = L(UI.cur, true); l.ok = 1; if (!l.plan && UI.cur < today()) l.plan = clone(planFor(UI.cur)); if (!l.tr) l.tr = clone(trainFor(UI.cur)); save(); const u = uncList(); if (u.length && UI.cur < today()) UI.cur = u[u.length - 1]; },
  dayUnok: () => { const l = L(UI.cur, true); delete l.ok; save(); },
  goUnc: () => { const u = uncList(); if (u.length) { UI.cur = u[u.length - 1]; window.scrollTo(0, 0); } },
  rsel: v => { UI.rsel = +v; },
  shopMode: v => { UI.shopMode = v; },
  itemMenu: async (v, el) => {
    const ci = +el.dataset.ci, ii = +el.dataset.ii, E = UI.ed, c = E.cs[ci], it = c.it[ii];
    const opts = [];
    if (ii > 0) opts.push({ t: 'Sposta su', v: 'up' });
    if (ii < c.it.length - 1) opts.push({ t: 'Sposta giù', v: 'down' });
    E.cs.forEach((o, k) => { if (k !== ci) opts.push({ t: 'Sposta in “' + (o.l || 'Portata') + '”', v: 'to' + k }); });
    opts.push({ t: 'Rimuovi', v: 'del', c: 'danger' }, { t: 'Annulla', v: null, c: 'ghost' });
    const a = await ask(nameOf(it.r), r0(it.g) + ' ' + unitOf(it.r), opts); if (!a) return false;
    const snap = clone(E.cs);
    if (a === 'up') { c.it.splice(ii, 1); c.it.splice(ii - 1, 0, it); }
    else if (a === 'down') { c.it.splice(ii, 1); c.it.splice(ii + 1, 0, it); }
    else if (a === 'del') c.it.splice(ii, 1);
    else { c.it.splice(ii, 1); E.cs[+a.slice(2)].it.push(it); }
    render(); toast(a === 'del' ? 'Alimento rimosso' : 'Spostato', () => { UI.ed.cs = snap; render(); }); return false;
  },
  courseMenu: async (v, el) => {
    const ci = +el.dataset.ci, E = UI.ed, c = E.cs[ci], opts = [];
    if (ci > 0) opts.push({ t: 'Sposta portata su', v: 'up' });
    if (ci < E.cs.length - 1) opts.push({ t: 'Sposta portata giù', v: 'down' });
    opts.push({ t: 'Elimina portata', v: 'del', c: 'danger' }, { t: 'Annulla', v: null, c: 'ghost' });
    const a = await ask(c.l || 'Portata', c.it.length + ' alimenti', opts); if (!a) return false;
    const snap = clone(E.cs);
    if (a === 'up') { E.cs.splice(ci, 1); E.cs.splice(ci - 1, 0, c); } else if (a === 'down') { E.cs.splice(ci, 1); E.cs.splice(ci + 1, 0, c); } else E.cs.splice(ci, 1);
    render(); toast(a === 'del' ? 'Portata eliminata' : 'Spostata', () => { UI.ed.cs = snap; render(); }); return false;
  },
  scan: () => { UI.scanFromPk = !!UI.pk; if (UI.pk) { UI.pkStash2 = UI.pk; UI.pk = null; } UI.scan = { st: 'idle', code: '', msg: '' }; setTimeout(scanCam, 50); },
  scanClose: () => { scanStop(); UI.scan = null; if (UI.scanFromPk) { UI.pk = UI.pkStash2; UI.scanFromPk = false; } },
  scanGo: () => { const v = ($('#scanCode') || {}).value || ''; lookupCode(v.trim()); return false; },
  goToday: () => { UI.cur = today(); UI.tab = 'oggi'; window.scrollTo(0, 0); },
  wkDay: v => { UI.cur = addDays(UI.cur, +v); },
  selDay: v => { UI.cur = v; },
  met: v => { UI.met = v; },
  focusSteps: () => { const el = $('#stepsIn'); if (el) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); setTimeout(() => el.focus(), 350); } return false; },
  brkOpen: () => { UI.brkS = true; },
  brkClose: () => { UI.brkS = false; },
  mealOpen: (v, el) => { UI.md = { k: el.dataset.k }; },
  mdClose: () => { UI.md = null; },
  mdSt: v => {
    const k = UI.md.k, l = L(UI.cur, true); l.meals = l.meals || {};
    if (v === 'plan') delete l.meals[k];
    else if (v === 'skip') l.meals[k] = { st: 'skip' };
    else { UI.md = null; A.mealEdit(null, { dataset: { k } }); return; }
    save();
  },
  mdEdit: (v, el) => { const k = el.dataset.k; UI.md = null; A.mealEdit(null, { dataset: { k } }); },
  trTog: () => { const l = L(UI.cur, true); l.tr = trainFor(UI.cur).length ? [] : [{ ...S.defTrain }]; save(); },
  supTog: (v, el) => { const l = L(UI.cur, true); l.sup = l.sup || {}; const id = el.dataset.id; if (l.sup[id]) delete l.sup[id]; else l.sup[id] = 1; save(); },
  trdayTog: () => { const i = S.trainDays.indexOf(UI.mday); if (i >= 0) S.trainDays.splice(i, 1); else S.trainDays.push(UI.mday); save(); },
  fab: () => { if (UI.tab !== 'oggi') { UI.cur = today(); UI.tab = 'oggi'; } A.extraEdit(); },
  sexSet: v => { S.profile.sex = v; save(); },
  jobSet: v => { S.profile.job = v; save(); },
  tefTog: () => { S.profile.tef = !S.profile.tef; save(); },
  rmTog: v => { S.rem[v] = !S.rem[v]; save(); },
  fdU: v => { UI.fd.f.u = v; },
  spDays: v => { UI.sp.days = v; },
  cpTog: v => { UI.cp[v] = !UI.cp[v]; },
  shopTog: v => { if (S.shop[v]) delete S.shop[v]; else S.shop[v] = 1; save(); },
  tab: v => { UI.tab = v; window.scrollTo(0, 0); },
  settings: () => { UI.set = true; },
  close1: () => { UI.fd = UI.sp = UI.cp = UI.shop = UI.wm = null; if (UI.fdFromPk) { UI.fdFromPk = false; UI.ed = UI.fdStash.ed; UI.sp = UI.fdStash.sp; UI.pk = UI.pkStash; } },
  setSave: () => { if (!S.profile.setup) { S.profile.setup = true; toast('Profilo salvato. Ora compila il Menu.'); UI.tab = 'menu'; } UI.set = false; save(); },
  day: v => { UI.cur = +v === 0 ? today() : addDays(UI.cur, +v); },
  goDay: v => { UI.cur = v; UI.tab = 'oggi'; window.scrollTo(0, 0); },
  brk: () => { UI.brk = !UI.brk; },
  water: v => { const l = L(UI.cur, true); l.water = Math.max(0, num(l.water) + +v); save(); },
  trAdd: () => { const l = L(UI.cur, true); l.tr = clone(trainFor(UI.cur)); l.tr.push({ ...S.defTrain }); save(); },
  trDel: (v, el) => { const l = L(UI.cur, true); l.tr = clone(trainFor(UI.cur)); l.tr.splice(+el.dataset.i, 1); save(); },
  mealEdit: (v, el) => {
    const k = el.dataset.k, s = S.slots.find(x => x.k === k), m = mealSt(UI.cur, k);
    const cs = clone(m.st === 'swap' ? m.act : (planFor(UI.cur)[k] || []));
    if (!cs.length) cs.push({ l: 'Piatto unico', it: [] });
    openEditor({ mode: 'day', d: UI.cur, k, title: s.n + ' · ' + fmtShort(UI.cur) + ' (reale)', cs, planK: sumCourses(planFor(UI.cur)[k]).k });
  },
  mealSkip: (v, el) => { const l = L(UI.cur, true); l.meals = l.meals || {}; l.meals[el.dataset.k] = { st: 'skip' }; save(); },
  mealReset: (v, el) => { const l = L(UI.cur, true); if (l.meals) delete l.meals[el.dataset.k]; save(); },
  extraEdit: () => { const l = S.log[UI.cur] || {}; const cs = clone(l.extra || []); if (!cs.length) cs.push({ l: 'Extra', it: [] }); openEditor({ mode: 'extra', d: UI.cur, title: 'Fuori pasto · ' + fmtShort(UI.cur), cs }); },
  mday: v => { UI.mday = +v; },
  menuEdit: (v, el) => {
    const k = el.dataset.k, s = S.slots.find(x => x.k === k), cs = clone((S.menu[UI.mday] || {})[k] || []);
    if (!cs.length) cs.push({ l: 'Primo', it: [] });
    openEditor({ mode: 'menu', di: UI.mday, k, title: s.n + ' · ' + DAYS[UI.mday], cs });
  },
  edClose: () => { UI.ed = null; },
  edAddC: () => { UI.ed.cs.push({ l: COURSES[Math.min(UI.ed.cs.length, COURSES.length - 1)], it: [] }); },
  edDelC: (v, el) => { UI.ed.cs.splice(+el.dataset.ci, 1); },
  edDelI: (v, el) => { UI.ed.cs[+el.dataset.ci].it.splice(+el.dataset.ii, 1); },
  edSave: () => {
    const E = UI.ed; const cs = E.cs.map(c => ({ l: (c.l || 'Altro').trim(), it: c.it.filter(i => num(i.g) > 0) })).filter(c => c.it.length);
    if (E.mode === 'menu') { S.menu[E.di] = S.menu[E.di] || {}; S.menu[E.di][E.k] = cs; }
    else if (E.mode === 'day') {
      const l = L(E.d, true); l.meals = l.meals || {};
      const plan = planFor(E.d)[E.k] || [];
      if (JSON.stringify(cs) === JSON.stringify(plan.map(c => ({ l: c.l, it: c.it.filter(i => num(i.g) > 0) })).filter(c => c.it.length))) delete l.meals[E.k];
      else l.meals[E.k] = { st: 'swap', act: cs };
    } else if (E.mode === 'extra') { const l = L(E.d, true); if (cs.length) l.extra = cs; else delete l.extra; }
    UI.ed = null; save(); toast('Salvato');
  },
  pkOpen: (v, el) => { UI.pk = { q: '', f: 'all', sel: null, g: 100, ci: +el.dataset.ci, noDish: UI.ed && UI.ed.mode === 'dish', cb: null }; },
  pkClose: () => { UI.pk = null; },
  pkF: v => { UI.pk.f = v; },
  pkSel: (v, el) => { const f = food(el.dataset.id); UI.pk.sel = el.dataset.id; UI.pk.g = f && f.dish ? r0(f.tot) : (f && f.por && num(f.por.g) ? num(f.por.g) : 100); document.querySelector('#s2 .bd') && (document.querySelector('#s2 .bd').scrollTop = 0); },
  pkPor: v => { UI.pk.g = +v; },
  pkPc: v => { const po = porOf(UI.pk.sel); if (!po || !num(po.g)) return; const q = Math.round(num(UI.pk.g) / num(po.g)); UI.pk.g = r1(Math.max(1, q + +v) * num(po.g)); },
  pkCancel: () => { UI.pk.sel = null; },
  pkAdd: () => {
    const P = UI.pk; const g = num(P.g); if (!g) { toast('Inserisci la quantità'); return false; }
    if (P.cb) { P.cb(P.sel, g); UI.pk = null; return; }
    UI.ed.cs[P.ci].it.push({ r: P.sel, g }); UI.pk = null;
  },
  pkNewFood: () => { UI.fdFromPk = true; UI.fdStash = { ed: UI.ed, sp: UI.sp }; UI.ed = null; UI.sp = null; UI.fd = { mode: 'new', f: { n: UI.pk.q || '', u: 'g' } }; UI.pkStash = UI.pk; UI.pk = null; },
  ff: v => { UI.ff = v; },
  foodNew: () => { UI.fd = { mode: 'new', f: { n: '', u: 'g' } }; },
  foodOpen: (v, el) => { const f = food(el.dataset.id); if (!f) return; UI.fd = { mode: f.id[0] === 'u' ? 'edit' : 'view', f: clone(f) }; },
  foodDup: () => { const f = clone(UI.fd.f); delete f.cat; delete f._n; f.id = null; f.n = f.n + ' (mio)'; UI.fd = { mode: 'new', f }; },
  foodSave: () => {
    const f = UI.fd.f; if (!String(f.n || '').trim()) { toast('Scrivi il nome'); return false; }
    const o = { id: f.id && f.id[0] === 'u' ? f.id : uid('u'), n: f.n.trim(), u: f.u === 'ml' ? 'ml' : 'g', k: num(f.k), p: num(f.p), c: num(f.c), f: num(f.f), fi: num(f.fi), al: num(f.al), cat: 'I miei alimenti' };
    if (f.por && f.por.n && num(f.por.g)) o.por = { n: f.por.n, g: num(f.por.g) };
    const i = S.foods.findIndex(x => x.id === o.id); if (i >= 0) S.foods[i] = o; else S.foods.unshift(o);
    save(); UI.fd = null; toast('Alimento salvato');
    if (UI.fdFromPk) { UI.fdFromPk = false; UI.ed = UI.fdStash.ed; UI.sp = UI.fdStash.sp; UI.pk = UI.pkStash; UI.pk.sel = o.id; UI.pk.g = o.por ? o.por.g : 100; UI.pk.q = o.n; }
  },
  foodDel: async () => { if (!(await yes('Eliminare questo alimento?', '', 'Elimina'))) return false; S.foods = S.foods.filter(x => x.id !== UI.fd.f.id); UI.fd = null; save(); },
  dishNew: () => { openEditor({ mode: 'dish', title: 'Componi piatto', cs: [{ l: 'Ingredienti', it: [] }], n: '', y: '' }); },
  dishOpen: (v, el) => { const d = S.dishes.find(x => x.id === el.dataset.id); openEditor({ mode: 'dish', id: d.id, title: d.n, cs: [{ l: 'Ingredienti', it: clone(d.it) }], n: d.n, y: d.y || '' }); },
  dishSave: () => {
    const E = UI.ed; if (!String(E.n || '').trim()) { toast('Dai un nome al piatto'); return false; }
    const it = E.cs[0].it.filter(i => num(i.g) > 0); if (!it.length) { toast('Aggiungi almeno un ingrediente'); return false; }
    const o = { id: E.id || uid('d'), n: E.n.trim(), it, y: num(E.y) || '' };
    const i = S.dishes.findIndex(x => x.id === o.id); if (i >= 0) S.dishes[i] = o; else S.dishes.unshift(o);
    UI.ed = null; save(); toast('Piatto salvato');
  },
  dishDel: async () => { if (!(await yes('Eliminare il piatto?', '', 'Elimina'))) return false; S.dishes = S.dishes.filter(x => x.id !== UI.ed.id); UI.ed = null; save(); },
  dishUse: async () => {
    const E = UI.ed; const it = E.cs[0].it.filter(i => num(i.g) > 0); if (!it.length) { toast('Aggiungi almeno un ingrediente'); return false; }
    const opts = slotsFor(today()).map(s => s.n).concat(['Fuori pasto']);
    const ix = await ask('In quale pasto di oggi?', '', opts.map((n, i) => ({ t: n, v: i, c: i === 0 ? 'pri' : '' })).concat([{ t: 'Annulla', v: -1, c: 'ghost' }])); if (!(ix >= 0 && ix < opts.length)) return false;
    const d = today(), l = L(d, true), course = { l: E.n ? E.n : 'Piatto', it: clone(it) };
    if (ix === opts.length - 1) { l.extra = l.extra || []; l.extra.push(course); }
    else {
      const k = slotsFor(d)[ix].k; l.meals = l.meals || {}; const m = mealSt(d, k);
      const base = m.st === 'swap' ? m.act : [];
      l.meals[k] = { st: 'swap', act: base.concat([course]) };
      if (m.st !== 'swap') toast('Il pasto previsto è stato sostituito con questo piatto');
    }
    save(); UI.ed = null; UI.tab = 'oggi'; UI.cur = d;
  },
  suppNew: () => { UI.sp = { n: '', dose: '', t: '08:00', days: 'all' }; },
  suppEdit: (v, el) => { UI.sp = clone(S.supps.find(x => x.id === el.dataset.id)); },
  spLink: () => { UI.pk = { q: '', f: 'all', sel: null, g: 10, noDish: true, cb: (r, g) => { UI.sp.r = r; UI.sp.g = g; } }; },
  spUnlink: () => { delete UI.sp.r; delete UI.sp.g; },
  spSave: () => { const s = UI.sp; if (!String(s.n || '').trim()) { toast('Scrivi il nome'); return false; } s.id = s.id || uid('s'); s.g = num(s.g); const i = S.supps.findIndex(x => x.id === s.id); if (i >= 0) S.supps[i] = s; else S.supps.push(s); UI.sp = null; save(); },
  spDel: () => { S.supps = S.supps.filter(x => x.id !== UI.sp.id); UI.sp = null; save(); },
  copyDay: () => { UI.cp = {}; },
  cpDo: () => { const n = Object.keys(UI.cp).filter(k => UI.cp[k]); if (!n.length) { toast('Scegli almeno un giorno'); return false; } n.forEach(i => { S.menu[i] = clone(S.menu[UI.mday] || {}); }); UI.cp = null; save(); toast('Copiato su ' + n.length + ' giorni'); },
  shop: () => { UI.shop = true; },
  shopReset: () => { S.shop = {}; save(); },
  shopShare: () => {
    const G = shopList(); let t = 'Lista della spesa\n';
    Object.keys(G).sort().forEach(k => { t += '\n' + k.toUpperCase() + '\n'; G[k].forEach(x => { if (!S.shop[x.r]) t += '- ' + x.n + ': ' + (x.g >= 1000 ? r1(x.g / 1000) + (x.u === 'ml' ? ' l' : ' kg') : r0(x.g) + ' ' + x.u) + '\n'; }); });
    if (navigator.share) navigator.share({ title: 'Lista della spesa', text: t }).catch(() => { }); else { navigator.clipboard && navigator.clipboard.writeText(t); toast('Lista copiata'); }
    return false;
  },
  wk: v => { UI.week = addDays(UI.week, +v); },
  mo: v => { let [y, m] = UI.month.split('-').map(Number); m += +v; if (m < 1) { m = 12; y--; } if (m > 12) { m = 1; y++; } UI.month = y + '-' + pad(m); },
  wNew: () => { const ex = S.weights.find(x => x.d === today()); UI.wm = ex ? { ...clone(ex), old: ex.d } : { d: today() }; },
  wEdit: v => { UI.wm = { ...clone(S.weights.find(x => x.d === v)), old: v }; },
  wSave: () => {
    const w = UI.wm; if (!w.d) return false;
    const o = { d: w.d }; ['kg', 'fat', 'ffm', 'bmr'].forEach(k => { if (num(w[k]) > 0) o[k] = num(w[k]); });
    S.weights = S.weights.filter(x => x.d !== w.old && x.d !== w.d); S.weights.push(o);
    if (o.kg && w.d >= (weightsSorted().slice(-1)[0] || { d: '' }).d) S.profile.weight = o.kg;
    UI.wm = null; save(); toast('Misurazione salvata');
  },
  wDel: () => { S.weights = S.weights.filter(x => x.d !== UI.wm.old); UI.wm = null; save(); },
  trToggle: v => { v = +v; const i = S.trainDays.indexOf(v); if (i >= 0) S.trainDays.splice(i, 1); else S.trainDays.push(v); save(); },
  ics: () => { makeIcs(); return false; },
  pinSet: async () => { const v = ($('#pinIn').value || '').trim(); if (!/^\d{4,6}$/.test(v)) { toast('PIN di 4–6 cifre'); return false; } S.profile.pin = await hash(v); save(); toast('PIN impostato'); },
  pinOff: () => { S.profile.pin = ''; save(); },
  backup: () => { saveNow(); download('fuel-backup-' + today() + '.json', JSON.stringify(S), 'application/json'); return false; },
  restore: () => { $('#restoreF').click(); return false; },
  csv: () => { exportCsv(); return false; },
  reset: async () => { if (!(await yes('Cancellare TUTTI i dati?', 'Fai prima un backup.', 'Cancella'))) return false; if (!(await yes('Sicuro?', 'Operazione definitiva, anche nel cloud.', 'Sì, cancella tutto'))) return false; try { localStorage.removeItem(KEY); } catch (e) { } S = defState(); UI.set = true; save(); }
};

document.addEventListener('click', async e => {
  const el = e.target.closest('[data-a]'); if (!el) return;
  if (el.tagName === 'LABEL' || e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  const fn = A[el.dataset.a]; if (!fn) return;
  e.preventDefault();
  const act = el.dataset.a, snapS = act in UNDO ? JSON.stringify(S) : null, snapE = act in UNDO && UI.ed ? clone(UI.ed.cs) : null;
  const r = await fn(el.dataset.v, el);
  if (r !== false) render();
  if (snapS && r !== false && UNDO[act] && (JSON.stringify(S) !== snapS || (snapE && JSON.stringify(UI.ed && UI.ed.cs) !== JSON.stringify(snapE)))) {
    toast(UNDO[act], () => { S = JSON.parse(snapS); if (snapE && UI.ed) UI.ed.cs = snapE; saveNow(); render(); toast('Annullato'); });
  }
});

// input live (senza ri-render completo)
document.addEventListener('input', e => {
  const el = e.target, k = el.dataset.in; if (!k) return;
  if (k === 'fq') { UI.fq = el.value; $('#fres').innerHTML = foodResults(); }
  else if (k === 'pkQ') { UI.pk.q = el.value; $('#pkRes').innerHTML = pkResults(); }
  else if (k === 'pkG') { UI.pk.g = el.value; const n = itemN({ r: UI.pk.sel, g: el.value }); $('#pkK').innerHTML = r0(n.k) + '<sup>kcal</sup>'; const pe = $('#pkPcs'); if (pe) pe.textContent = pcs(UI.pk.sel, el.value) || '–'; }
  else if (k === 'edG') { const ci = +el.dataset.ci, ii = +el.dataset.ii; UI.ed.cs[ci].it[ii].g = num(el.value); edRefresh(ci, ii); }
});
// change (salva e ri-render ritardato, così il tap su un pulsante non si perde)
document.addEventListener('change', e => {
  const el = e.target, k = el.dataset.ch;
  if (el.id === 'restoreF') { restoreFile(el.files[0]); return; }
  if (!k) return;
  const v = el.value, d = UI.cur;
  switch (k) {
    case 'steps': { const l = L(d, true); if (v === '') delete l.steps; else l.steps = num(v); break; }
    case 'trT': case 'trM': { const l = L(d, true); l.tr = clone(trainFor(d)); const i = +el.dataset.i; if (k === 'trT') l.tr[i].t = v; else l.tr[i].min = num(v); break; }
    case 'wday': {
      const kg = num(v); const ex = S.weights.find(x => x.d === d);
      if (kg > 0) { if (ex) ex.kg = kg; else S.weights.push({ d, kg }); if (d >= (weightsSorted().slice(-1)[0] || { d: '' }).d) S.profile.weight = kg; }
      else if (ex) { delete ex.kg; if (!ex.fat && !ex.bmr && !ex.ffm) S.weights = S.weights.filter(x => x !== ex); }
      break;
    }
    case 'sup': { const l = L(d, true); l.sup = l.sup || {}; if (el.checked) l.sup[el.dataset.id] = 1; else delete l.sup[el.dataset.id]; break; }
    case 'trday': { const i = S.trainDays.indexOf(UI.mday); if (el.checked && i < 0) S.trainDays.push(UI.mday); if (!el.checked && i >= 0) S.trainDays.splice(i, 1); break; }
    case 'edL': UI.ed.cs[+el.dataset.ci].l = v; return;
    case 'edN': UI.ed.n = v; return;
    case 'edY': UI.ed.y = num(v) || ''; $('#edTot').innerHTML = edTotHtml(); return;
    case 'fd': UI.fd.f[el.dataset.k] = v; break;
    case 'fdPorN': UI.fd.f.por = UI.fd.f.por || {}; UI.fd.f.por.n = v; later(); return;
    case 'fdPorG': UI.fd.f.por = UI.fd.f.por || {}; UI.fd.f.por.g = num(v); later(); return;
    case 'porN': case 'porG': { const id = UI.fd.f.id; S.por = S.por || {}; const cur = S.por[id] || { ...(porOf(id) || {}) }; if (k === 'porN') { cur.n = v.trim(); cur.p = v.trim(); } else cur.g = num(v); if (cur.n && cur.g) S.por[id] = cur; else delete S.por[id]; break; }
    case 'sp': UI.sp[el.dataset.k] = v; return;
    case 'cp': UI.cp[el.dataset.v] = el.checked; return;
    case 'shopC': if (el.checked) S.shop[el.dataset.v] = 1; else delete S.shop[el.dataset.v]; break;
    case 'wm': UI.wm[el.dataset.k] = v; return;
    case 'pf': S.profile[el.dataset.k] = ['name', 'sex', 'job'].includes(el.dataset.k) ? v : (v === '' ? '' : num(v)); break;
    case 'pfTef': S.profile.tef = el.checked; break;
    case 'tg': S.targets[el.dataset.g][el.dataset.k] = num(v); break;
    case 'dtT': S.defTrain.t = v; break;
    case 'dtM': S.defTrain.min = num(v); break;
    case 'slN': S.slots[+el.dataset.i].n = v; break;
    case 'slT': S.slots[+el.dataset.i].t = v || S.slots[+el.dataset.i].t; break;
    case 'rm': S.rem[el.dataset.k] = el.checked; break;
    case 'rmv': S.rem[el.dataset.k] = el.dataset.k === 'waterEvery' || el.dataset.k === 'weighDay' ? num(v) : v; break;
  }
  save(); later();
});

/* ================= FILE: ICS / BACKUP / CSV ================= */
async function download(name, text, type) {
  const blob = new Blob([text], { type });
  const file = new File([blob], name, { type });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
}
function icsEsc(s) { return String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n'); }
function icsFold(line) { const ch = Array.from(line), out = []; for (let i = 0; i < ch.length; i += 60) out.push((i ? ' ' : '') + ch.slice(i, i + 60).join('')); return out.join('\r\n'); }
function makeIcs() {
  const R = S.rem, t = today(), stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const ev = [];
  const nextDate = di => { let d = t; while (dowOf(d) !== di) d = addDays(d, 1); return d.replace(/-/g, ''); };
  const add = (id, date, time, rrule, sum, desc) => {
    ev.push(['BEGIN:VEVENT', 'UID:' + id + '@fuel-app', 'DTSTAMP:' + stamp, 'DTSTART:' + date + 'T' + time.replace(':', '') + '00', 'DURATION:PT10M', 'RRULE:' + rrule, 'SUMMARY:' + icsEsc(sum), desc ? 'DESCRIPTION:' + icsEsc(desc) : '', 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsEsc(sum), 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT'].filter(Boolean));
  };
  if (R.meals) for (let i = 0; i < 7; i++) {
    const tr = S.trainDays.includes(i);
    S.slots.filter(s => !s.tr || tr).forEach(s => {
      const cs = (S.menu[i] || {})[s.k] || []; if (!cs.length) return;
      const tt = sumCourses(cs);
      const desc = cs.map(c => c.l + ': ' + c.it.map(it => nameOf(it.r) + ' ' + r0(it.g) + unitOf(it.r)).join(', ')).join('\n');
      add('m' + i + s.k, nextDate(i), s.t, 'FREQ=WEEKLY;BYDAY=' + ICS_DAYS[i], s.n + ' – ' + r0(tt.k) + ' kcal', desc);
    });
  }
  if (R.supps) S.supps.forEach(s => {
    if (!s.t) return;
    const days = [0, 1, 2, 3, 4, 5, 6].filter(i => s.days === 'all' || (s.days === 'train' && S.trainDays.includes(i)) || (s.days === 'rest' && !S.trainDays.includes(i)));
    if (!days.length) return;
    add('s' + s.id, nextDate(days[0]), s.t, 'FREQ=WEEKLY;BYDAY=' + days.map(i => ICS_DAYS[i]).join(','), '💊 ' + s.n + (s.dose ? ' ' + s.dose : ''), '');
  });
  if (R.water) {
    const [h1, m1] = R.waterFrom.split(':').map(Number), [h2, m2] = R.waterTo.split(':').map(Number); const step = Math.max(0.5, num(R.waterEvery) || 2) * 60;
    for (let m = h1 * 60 + m1, n = 0; m <= h2 * 60 + m2 && n < 30; m += step, n++) add('w' + n, t.replace(/-/g, ''), pad(Math.floor(m / 60)) + ':' + pad(Math.round(m % 60)), 'FREQ=DAILY', '💧 Bevi un bicchiere d’acqua', '');
  }
  if (R.weigh) add('pesata', nextDate(+R.weighDay), R.weighTime, 'FREQ=WEEKLY;BYDAY=' + ICS_DAYS[+R.weighDay], '⚖️ Pesata settimanale', 'A digiuno, dopo il bagno. Inseriscila nell’app.');
  if (R.evening) add('sera', t.replace(/-/g, ''), R.evening, 'FREQ=DAILY', '📝 Inserisci passi, acqua e allenamento', 'Apri Fuel e completa la giornata.');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Fuel App//IT', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:Fuel promemoria'];
  ev.forEach(e => lines.push(...e)); lines.push('END:VCALENDAR');
  download('fuel-promemoria.ics', lines.map(icsFold).join('\r\n'), 'text/calendar');
  toast(ev.length + ' promemoria creati');
}
function exportCsv() {
  const rows = [['Data', 'Allenamento', 'kcal mangiate', 'kcal previste', 'Proteine g', 'Carboidrati g', 'Grassi g', 'Fibre g', 'Consumo kcal', 'Bilancio kcal', 'Passi', 'Acqua ml', 'Peso kg']];
  let d = S.start; const t = today(); let n = 0;
  while (d <= t && n < 1500) {
    const e = energy(d), l = S.log[d] || {}, w = S.weights.find(x => x.d === d);
    rows.push([d, isTrain(d) ? trainFor(d).map(x => (TRAIN.find(y => y.k === x.t) || {}).n + ' ' + x.min + 'min').join(' + ') : '', r0(e.I.k), r0(dayPlanned(d).k), r0(e.I.p), r0(e.I.c), r0(e.I.f), r0(e.I.fi), r0(e.out), r0(e.bal), l.steps ?? '', l.water ?? '', w && w.kg ? String(w.kg).replace('.', ',') : '']);
    d = addDays(d, 1); n++;
  }
  download('fuel-diario-' + t + '.csv', '\ufeff' + rows.map(r => r.map(x => /[;"\n]/.test(String(x)) ? '"' + String(x).replace(/"/g, '""') + '"' : x).join(';')).join('\r\n'), 'text/csv');
}
function restoreFile(f) {
  if (!f) return;
  const rd = new FileReader();
  rd.onload = async () => {
    try { const o = JSON.parse(rd.result); if (!o || !o.v || !o.menu) throw 0; if (!(await yes('Sostituire i dati attuali con il backup?', '', 'Sostituisci'))) return; S = Object.assign(defState(), o); saveNow(); UI.set = false; render(); toast('Backup ripristinato'); }
    catch (e) { toast('File di backup non valido'); }
  };
  rd.readAsText(f);
}
/* ================= CODICE A BARRE (Open Food Facts) ================= */
let scanner = null;
function loadScript(src) { return new Promise((res, rej) => { if (window.Html5Qrcode) return res(); const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); }); }
async function scanCam() {
  if (!UI.scan) return;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { UI.scan.msg = 'Fotocamera non disponibile qui: scrivi il codice a mano.'; render(); return; }
  try {
    await loadScript('https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js');
    if (!UI.scan || !$('#scanv')) return;
    const F = window.Html5QrcodeSupportedFormats;
    scanner = new Html5Qrcode('scanv', { formatsToSupport: [F.EAN_13, F.EAN_8, F.UPC_A, F.UPC_E], verbose: false });
    UI.scan.st = 'cam';
    await scanner.start({ facingMode: 'environment' }, { fps: 10, qrbox: (w, h) => ({ width: Math.min(280, w * 0.85), height: 120 }) }, code => { scanStop(); lookupCode(code); }, () => { });
  } catch (e) { UI.scan && (UI.scan.msg = 'Non riesco ad aprire la fotocamera: consenti l’accesso o scrivi il codice a mano.', UI.scan.st = 'idle'); render(); }
}
function scanStop() { try { if (scanner) { scanner.stop().catch(() => { }); scanner = null; } } catch (e) { scanner = null; } }
async function lookupCode(code) {
  if (!/^\d{8,14}$/.test(code)) { toast('Codice non valido'); return; }
  UI.scan = UI.scan || {}; UI.scan.st = 'load'; UI.scan.code = code; render();
  try {
    const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=product_name,product_name_it,brands,nutriments,serving_quantity`);
    const j = await r.json();
    if (!j || j.status !== 1 || !j.product) throw 'nf';
    const p = j.product, n = p.nutriments || {};
    const kcal = n['energy-kcal_100g'] != null ? n['energy-kcal_100g'] : (n.energy_100g != null ? n.energy_100g / 4.184 : '');
    const f = { n: [(p.product_name_it || p.product_name || 'Prodotto ' + code).trim(), (p.brands || '').split(',')[0].trim()].filter(Boolean).join(' – '), u: 'g', k: r1(kcal), p: r1(n.proteins_100g), c: r1(n.carbohydrates_100g), f: r1(n.fat_100g), fi: r1(n.fiber_100g), al: 0, src: 'off', code };
    if (num(p.serving_quantity) > 0) f.por = { n: 'porzione', g: num(p.serving_quantity) };
    UI.scan = null;
    if (UI.scanFromPk) { UI.scanFromPk = false; UI.pk = UI.pkStash2; A.pkNewFood(); UI.fd.f = f; }
    else UI.fd = { mode: 'new', f };
    render();
  } catch (e) {
    if (UI.scan) { UI.scan.st = 'idle'; UI.scan.msg = e === 'nf' ? 'Prodotto non trovato: crealo a mano copiando l’etichetta.' : 'Connessione non riuscita. Riprova.'; render(); }
  }
}
async function hash(s) {
  try { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('dieta:' + s)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
  catch (e) { let h = 0; for (const c of 'dieta:' + s) h = (h * 31 + c.charCodeAt(0)) | 0; return 'x' + h; }
}

/* ================= PIN ================= */
function showLock() {
  $('#lock').innerHTML = `<div class="lock"><h1>Fuel</h1><div class="mu">Inserisci il PIN</div><input id="pinL" type="password" inputmode="numeric" autocomplete="off"><button class="pri" id="pinGo">Entra</button></div>`;
  const go = async () => { if (await hash($('#pinL').value) === S.profile.pin) { $('#lock').innerHTML = ''; } else { $('#pinL').value = ''; toast('PIN errato'); } };
  $('#pinGo').onclick = go; $('#pinL').addEventListener('keyup', e => { if (e.key === 'Enter') go(); });
  setTimeout(() => $('#pinL') && $('#pinL').focus(), 100);
}

/* ================= AVVIO ================= */
async function init() {
  try {
    const r = await fetch('foods.json'); OFF = await r.json();
    OFF.forEach(f => { OFFMAP[f.id] = f; });
  } catch (e) { toast('Database alimenti non caricato'); }
  UI.lastToday = today();
  freeze();
  if (!S.profile.setup) UI.set = true;
  render();
  if (S.profile.pin) showLock();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { });
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });
}
init();
// aggiorna ogni minuto il pasto in evidenza (solo su Oggi, senza disturbare se stai scrivendo o hai una finestra aperta)
setInterval(() => {
  const ae = document.activeElement, typing = ae && /INPUT|SELECT|TEXTAREA/.test(ae.tagName);
  if (UI.tab === 'oggi' && UI.cur === today() && !typing && !document.querySelector('.sheet') && !$('#lock').innerHTML) { const y = window.scrollY; render(); window.scrollTo(0, y); }
}, 60000);
