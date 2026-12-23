{
const E = Engine, $ = s => document.querySelector(s), app = $('#app'), dlg = $('#dlg');
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const KEY = 'norda-open';
const fresh = (players = [], set) => ({ players, matches: [], live: false, set: set || { format: 'serie', start: 301, double: false, legs: 1, final: true } });
let db = { t: fresh(), old: [], input: 'tavla' }, saved = true;
try { const x = JSON.parse(localStorage.getItem(KEY)); if (x && x.t) db = x; } catch {}
let open = null, mul = 1, note = '';
const t = () => db.t;
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); saved = true; } catch { saved = false; } };
const name = id => esc(t().players.find(p => p.id === id)?.name ?? '?');
const outText = d => d ? 'Double out' : 'Singel out';
const match = () => t().matches.find(m => m.id === open);
const withSet = m => m.set ? m : { ...m, set: t().set };
const dec = x => x.toFixed(1).replace('.', ',');

/* ---------- Startsidan och ställningen ---------- */
const seg = (key, opts) => `<div class="seg">${opts.map(([v, l]) => `<button data-set="${key}" data-v='${JSON.stringify(v)}' aria-pressed="${t().set[key] === v}">${l}</button>`).join('')}</div>`;
function settings() {
  const s = t().set, locked = t().matches.some(E.started);
  return `<fieldset class="opt"><legend>Utgång</legend>${seg('double', [[false, 'Singel out'], [true, 'Double out']])}
    <p>${s.double ? 'Sista pilen måste sitta i en dubbel eller mitt i bull.' : 'Vilket fält som helst duger för att gå ut.'}</p></fieldset>
  <fieldset class="opt"><legend>Räkna ner från</legend>${seg('start', [[101, '101'], [301, '301'], [501, '501']])}</fieldset>
  ${locked ? '' : `<fieldset class="opt"><legend>Upplägg</legend>${seg('format', [['serie', 'Två och två'], ['omgang', 'Alla samtidigt']])}
    <p>${s.format === 'serie' ? 'Alla möter alla en gång. Vinst ger 2 poäng.' : 'Alla kastar i samma omgång. Med fyra spelare ger placeringarna 3, 2, 1 och 0 poäng. Kör så många omgångar ni vill.'}</p></fieldset>`}
  ${s.format === 'serie' ? `<fieldset class="opt"><legend>Vunna leg för att ta matchen</legend>${seg('legs', [[1, '1'], [2, '2'], [3, '3']])}</fieldset>
  <fieldset class="opt"><legend>Final mellan ettan och tvåan</legend>${seg('final', [[true, 'Ja'], [false, 'Nej']])}</fieldset>` : ''}
  ${locked ? '<p class="soft">Ändringar gäller matcher som inte har börjat.</p>' : ''}`;
}
const playerList = () => `<form class="add"><input type="text" id="namn" maxlength="18" autocomplete="off" placeholder="Namn" aria-label="Spelarens namn" enterkeyhint="done"><button>Lägg till</button></form>
  <ul class="names">${t().players.filter(p => !p.out).map(p => `<li>${esc(p.name)}<button data-act="drop" data-id="${p.id}" aria-label="Ta bort ${esc(p.name)}">Ta bort</button></li>`).join('')}</ul>`;

function history() {
  return db.old.length ? `<section><h2>Tidigare vinnare</h2><ul class="names">${db.old.map(o => `<li><span>${esc(o.winner)}</span><span class="soft">${esc(o.date)}</span></li>`).join('')}</ul></section>` : '';
}
const warn = () => saved ? '' : '<p>Webbläsaren sparar inget här, så håll sidan öppen.</p>';

function viewSetup() {
  const n = t().players.length;
  return `<header class="top"><div class="wrap"><h1>Norda Open</h1><p>Lägg in spelarna, välj regler och börja kasta.</p>${warn()}</div></header>
  <main class="wrap cols"><div><section><h2>Spelare</h2>${playerList()}</section></div>
  <div><section><h2>Regler</h2>${settings()}
  <button class="go" data-act="begin" ${n < 2 ? 'disabled' : ''}>${n < 2 ? 'Lägg till minst två spelare' : 'Starta turneringen'}</button></section>${history()}</div></main>`;
}

function rowFor(m) {
  const live = E.started(m), s = live && E.replay(m);
  let right = '<span class="soft">Spela</span>', who = m.players.map(name).join(' – ');
  if (live && m.kind === 'omgang') { right = s.over ? '<span class="soft">Klar</span>' : '<b>Pågår</b>'; who = s.over ? `<b>${name(s.winner)}</b> vann` : who; }
  else if (live) {
    right = s.over ? `<span class="num">${m.players.map(p => s.legs[p]).join('–')}</span>` : '<b>Pågår</b>';
    who = m.players.map(p => s.winner === p ? `<b>${name(p)}</b>` : name(p)).join(' – ');
  }
  const pre = m.kind === 'final' ? 'Final: ' : m.kind === 'omgang' ? `Omgång ${m.nr}: ` : '';
  return `<button data-act="open" data-id="${m.id}"><span>${pre}${who}</span>${right}</button>`;
}

function viewHome() {
  const tt = t(), rows = E.table(tt), st = E.status(tt), serie = tt.set.format === 'serie';
  const live = tt.matches.find(m => E.started(m) && !E.replay(m).over);
  const next = live || tt.matches.find(m => !E.started(m)), nr = tt.matches.length + 1;
  const vs = m => m.kind === 'omgang' ? `omgång ${m.nr}` : m.players.map(name).join(' mot ');
  let cta = '', head = `${tt.set.start}, ${outText(tt.set.double).toLowerCase()}`;
  if (st.champion) head = `${name(st.champion)} vinner Norda Open!`;
  else if (next) cta = `<button class="go" data-act="open" data-id="${next.id}">${live ? 'Fortsätt' : 'Nästa'}: ${vs(next)}</button>`;
  else if (st.needFinal) cta = `<button class="go" data-act="final">Finalen: ${esc(rows[0].name)} mot ${esc(rows[1].name)}</button>`;
  else if (!serie) cta = `<button class="go" data-act="round">Starta omgång ${nr}</button>`;
  const top = (key, low) => rows.filter(r => r[key]).sort((a, b) => low ? a[key] - b[key] : b[key] - a[key])[0];
  const cell = (l, key, low) => { const r = top(key, low); return `<div><dt>${l}<b>${r ? esc(r.name) : ''}</b></dt><dd class="num">${r ? r[key] : '–'}</dd></div>`; };
  const list = serie ? tt.matches : [...tt.matches].reverse();
  return `<header class="top"><div class="wrap"><h1>Norda Open</h1><p>${head}</p>${warn()}${cta}</div></header>
  <main class="wrap cols"><div>
  <section><h2>Ställning</h2><table><thead><tr><th></th><th>Spelare</th><th>Sp</th><th>V</th>${serie ? '<th>Leg</th>' : ''}<th>Snitt</th><th>Poäng</th></tr></thead><tbody>
  ${rows.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(r.name)}</td><td>${r.sp}</td><td>${r.v}</td>${serie ? `<td>${r.diff > 0 ? '+' : r.diff < 0 ? '−' : ''}${Math.abs(r.diff)}</td>` : ''}<td>${r.darts ? dec(r.avg) : '–'}</td><td>${r.p}</td></tr>`).join('')}
  </tbody></table><p class="soft" style="font-size:15px;margin-top:8px">Snitt räknas på tre pilar.</p>
  <button class="link" data-act="copy">${note || 'Kopiera ställningen'}</button></section>
  <section><h2>Kvällens bästa</h2><dl class="best">${cell('Högsta kast', 'best')}${cell('Högsta utgång', 'out')}${cell('Minst pilar i ett leg', 'bestLeg', true)}</dl></section>
  </div><div>
  <section class="ms"><h2>${serie ? 'Matcher' : 'Omgångar'}</h2>${list.map(rowFor).join('') || '<p class="soft">Inga omgångar än.</p>'}</section>
  <section><h2>Regler</h2>${settings()}</section>
  <section><h2>Spelare</h2>${st.final ? '<p class="soft">Finalen är igång, så startfältet är låst.</p>' : playerList()}</section>
  <section><button data-act="new">Ny turnering</button></section>${history()}</div></main>`;
}

/* ---------- Matchen ---------- */
const ORDER = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
// Ringarna är bredare än på en riktig tavla, så att fingret träffar.
const RINGS = [[34, 76, 1], [76, 104, 3], [104, 142, 1], [142, 174, 2]];
const pt = (r, deg) => { const a = (deg - 90) * Math.PI / 180; return [r * Math.cos(a), r * Math.sin(a)].map(x => x.toFixed(1)); };
const same = (d, n, m) => d && d[0] === n && d[1] === m;
function board(s, tip) {
  let g = '<circle r="200" fill="#16130c"/>';
  ORDER.forEach((n, i) => {
    const a = i * 18 - 9, b = a + 18, odd = i % 2;
    for (const [r0, r1, m] of RINGS) {
      const fill = m === 1 ? (odd ? '#efe3c4' : '#16130c') : (odd ? '#0b7a45' : '#c8202b');
      g += `<path data-d="${n},${m}" ${same(tip, n, m) ? 'class="tip"' : ''} fill="${fill}" d="M${pt(r0, a)}L${pt(r1, a)}A${r1} ${r1} 0 0 1 ${pt(r1, b)}L${pt(r0, b)}A${r0} ${r0} 0 0 0 ${pt(r0, a)}Z"/>`;
    }
    const [x, y] = pt(187, i * 18); g += `<text x="${x}" y="${y}">${n}</text>`;
  });
  g += `<circle class="f ${same(tip, 25, 1) ? 'tip' : ''}" data-d="25,1" r="34" fill="#0b7a45"/><circle class="f ${same(tip, 25, 2) ? 'tip' : ''}" data-d="25,2" r="17" fill="#c8202b"/>`;
  s.turn.forEach(([n, m], i) => {
    if (!n) return;
    const r = n === 25 ? (m === 2 ? 6 : 25) : m === 3 ? 90 : m === 2 ? 158 : 123;
    const [x, y] = pt(r, n === 25 ? i * 120 : ORDER.indexOf(n) * 18 + (i - 1) * 3);
    g += `<circle class="hit" cx="${x}" cy="${y}" r="6"/>`;
  });
  return `<svg class="board" viewBox="-202 -202 404 404" role="group" aria-label="Darttavla, tryck där pilen sitter. Välj Siffror för knappar.">${g}</svg>`;
}
const keys = () => `<div class="keys"><div class="mul seg">${[[1, 'Enkel'], [2, 'Dubbel'], [3, 'Trippel']].map(([v, l]) => `<button data-mul="${v}" aria-pressed="${mul === v}">${l}</button>`).join('')}</div>
  ${Array.from({ length: 20 }, (_, i) => `<button data-d="${i + 1},${mul}">${i + 1}</button>`).join('')}
  <div class="bull"><button data-d="25,1">25</button><button data-d="25,2">Bull 50</button></div></div>`;

function viewMatch() {
  const raw = match(), m = withSet(raw), s = E.replay(m), multi = m.kind === 'omgang';
  const title = m.kind === 'final' ? 'Final' : multi ? `Omgång ${m.nr}` : m.set.legs > 1 ? `Först till ${m.set.legs} leg` : 'Match';
  const cards = m.players.map(p => {
    const on = !s.over && p === s.now, st = s.stats[p], place = s.done.indexOf(p) + 1;
    const rem = on ? s.left : s.rem[p];
    return `<div class="${on ? 'on' : ''}"><b><span>${name(p)}</span>${!multi && m.set.legs > 1 ? `<span>${s.legs[p]}</span>` : ''}</b><div class="num">${multi && place ? place + ':a' : rem}</div>${multi ? '' : `<small>Snitt ${st.darts ? dec(st.pts / Math.max(1, st.darts - (on ? s.turn.length : 0)) * 3) : '–'}</small>`}</div>`;
  }).join('');
  let body;
  if (s.over) {
    const f = E.status(t()).final, lock = m.kind === 'serie' && f && E.started(f);
    const win = s.stats[s.winner];
    body = `<div class="done"><p>${m.kind === 'final' ? 'Vinnare av Norda Open' : 'Vinnare'}</p><div class="big">${name(s.winner)}</div>
      ${win.out ? `<p class="soft">Gick ut på ${win.out}</p>` : ''}
      ${multi ? `<ol>${s.places.map(x => `<li><span>${x.place}. ${name(x.p)}</span><b>${m.players.length - x.place} p</b></li>`).join('')}</ol>` : ''}
      <button class="go" style="background:var(--yellow);color:var(--black)" data-act="home">Till ställningen</button>
      ${lock ? '' : '<button class="link" data-act="undo">Ångra sista pilen</button>'}</div>`;
  } else {
    const tip = E.checkout(s.left, 3 - s.turn.length, m.set.double);
    const show = s.turn;
    const slots = [0, 1, 2].map(i => show[i] ? `<div class="num">${E.label(show[i])}</div>` : tip && tip[i - show.length] ? `<div class="num hint">${E.label(tip[i - show.length])}</div>` : '<div></div>').join('');
    const L = s.last;
    let say = '', cls = '';
    if (!m.darts.length) say = `${name(s.now)} börjar.`;
    else if (!s.turn.length && L) {
      const d = L.turn.map(E.label).join(' ');
      if (L.bust) { say = `Bust för ${name(L.p)} (${d}).`; cls = 'bust'; }
      else say = L.out ? `${name(L.p)} gick ut med ${d}.` : `${name(L.p)} fick ${L.sum} (${d}).`;
    } else if (tip) say = 'Streckat visar en väg ut.';
    body = `<div class="slots">${slots}<div class="num sum">${s.turn.reduce((a, d) => a + E.val(d), 0)}</div></div>
      <p class="say ${cls}" role="status">${say}</p>
      ${!m.darts.length && !multi ? '<button class="link" data-act="swap">Låt den andra börja</button>' : ''}
      ${multi && s.done.length ? '<button class="link" data-act="end">Avsluta omgången nu</button>' : ''}
      ${db.input === 'tavla' ? board(s, tip && tip[0]) : keys()}
      <div class="acts"><button class="miss" data-d="0,1">Miss</button><button data-act="undo" ${m.darts.length ? '' : 'disabled'}>Ångra</button><button data-act="input">${db.input === 'tavla' ? 'Siffror' : 'Tavla'}</button></div>`;
  }
  return `<div class="match"><header class="score"><div class="wrap"><div class="bar"><button data-act="home">Ställning</button><span>${title}, ${m.set.start} ${outText(m.set.double).toLowerCase()}</span></div>
    <div class="${multi ? 'pl many' : 'pl'}">${cards}</div></div></header><main class="wrap play">${body}</main></div>`;
}

/* ---------- Händelser ---------- */
function render(top) {
  const typed = $('#namn')?.value;
  if (open && !match()) open = null;
  app.innerHTML = open ? viewMatch() : t().live ? viewHome() : viewSetup();
  if (typed && $('#namn')) $('#namn').value = typed;
  if (top) scrollTo(0, 0);
}
function ask(text, yes, no, fn) {
  dlg.innerHTML = `<h2>${text}</h2><div class="row"><button class="go">${yes}</button><button data-no>${no}</button></div>`;
  dlg.querySelector('.go').onclick = () => { dlg.close(); fn(); };
  dlg.querySelector('[data-no]').onclick = () => dlg.close();
  dlg.showModal();
}
let lock = null;
async function awake() { try { if (open && (!lock || lock.released)) lock = await navigator.wakeLock.request('screen'); } catch {} }
document.addEventListener('visibilitychange', () => { if (!document.hidden) awake(); });
const show = id => { open = id; mul = 1; awake(); render(true); };
const commit = top => { save(); render(top); };

const acts = {
  begin() { t().live = true; t().matches = E.schedule(t()); commit(true); },
  open(b) { show(b.dataset.id); },
  home() { open = null; render(true); },
  input() { db.input = db.input === 'tavla' ? 'siffror' : 'tavla'; commit(); },
  swap() { match().players.reverse(); commit(); },
  undo() {
    const m = match();
    // En final som inte börjat görs om, eftersom tabellen kan ändras.
    if (m.kind === 'serie') t().matches = t().matches.filter(x => x.kind !== 'final' || E.started(x));
    if (m.ended) delete m.ended; else m.darts.pop();
    if (!m.darts.length) delete m.set;
    commit();
  },
  end() { ask('Avsluta omgången?', 'Avsluta', 'Spela vidare', () => { match().ended = true; commit(true); }); },
  final() {
    const r = E.table(t()), m = { id: 'final', kind: 'final', players: [r[0].id, r[1].id], darts: [] };
    t().matches.push(m); save(); show(m.id);
  },
  round() {
    const ids = t().players.filter(p => !p.out).map(p => p.id), nr = t().matches.length + 1, k = (nr - 1) % ids.length;
    if (ids.length < 2) return ask('Lägg till minst två spelare', 'Okej', 'Stäng', () => {});
    const m = { id: 'o' + nr, nr, kind: 'omgang', players: [...ids.slice(k), ...ids.slice(0, k)], darts: [] };
    t().matches.push(m); save(); show(m.id);
  },
  drop(b) {
    const p = t().players.find(x => x.id === b.dataset.id), played = t().matches.some(m => E.started(m) && m.players.includes(p.id));
    const go = () => {
      if (played) p.out = true; else t().players = t().players.filter(x => x !== p);
      if (t().live) t().matches = E.schedule(t());
      commit();
    };
    t().live ? ask(`Ta bort ${esc(p.name)}?${played ? ' Spelade matcher räknas ändå.' : ''}`, 'Ta bort', 'Behåll', go) : go();
  },
  async copy() {
    const rows = E.table(t()), c = E.status(t()).champion;
    const who = c && t().players.find(p => p.id === c).name;
    const text = `Norda Open${who ? `\nVinnare: ${who}` : ''}\n` + rows.map((r, i) => `${i + 1}. ${r.name}, ${r.p} p (snitt ${dec(r.avg)})`).join('\n');
    try { await navigator.clipboard.writeText(text); note = 'Kopierad'; } catch { note = 'Det gick inte att kopiera'; }
    render(); setTimeout(() => { note = ''; if (!open) render(); }, 2000);
  },
  new() {
    ask('Starta en ny turnering? Matcherna rensas men spelarna är kvar.', 'Ny turnering', 'Avbryt', () => {
      const c = E.status(t()).champion || (t().set.format === 'omgang' && t().matches.some(m => E.started(m) && E.replay(m).over) && E.table(t())[0].id);
      if (c) db.old.unshift({ winner: t().players.find(p => p.id === c).name, date: new Date().toLocaleDateString('sv-SE') });
      db.t = fresh(t().players.filter(p => !p.out), t().set); commit(true);
    });
  },
};
app.addEventListener('click', e => {
  const b = e.target.closest('[data-d],[data-act],[data-set],[data-mul]');
  if (!b || b.disabled) return;
  const D = b.dataset;
  if (D.d) {
    const m = match(); if (!m) return;
    if (!m.set) { const { start, double, legs } = t().set; m.set = { start, double, legs }; }
    if (E.replay(m).over) return;
    m.darts.push(D.d.split(',').map(Number)); mul = 1; commit();
  } else if (D.mul) { mul = +D.mul; render(); }
  else if (D.set) {
    t().set[D.set] = JSON.parse(D.v);
    commit();
  } else acts[D.act](b);
});
app.addEventListener('submit', e => {
  e.preventDefault();
  const i = $('#namn'), n = i.value.trim(); if (!n) return;
  i.value = '';
  const gone = t().players.find(p => p.out && p.name.toLowerCase() === n.toLowerCase());
  if (gone) delete gone.out;
  else if (t().players.some(p => p.name.toLowerCase() === n.toLowerCase())) return ask(`${esc(n)} finns redan`, 'Okej', 'Stäng', () => {});
  else t().players.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name: n });
  if (t().live) t().matches = E.schedule(t());
  commit(); $('#namn').focus();
});
save(); render();
}
