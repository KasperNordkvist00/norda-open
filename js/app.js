{
const E = Engine, $ = s => document.querySelector(s), app = $('#app'), dlg = $('#dlg');
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const dec = x => x.toFixed(1).replace('.', ',');
const outText = d => d ? 'double out' : 'singel out';
const uid = () => [...crypto.getRandomValues(new Uint8Array(12))].map(b => (b % 36).toString(36)).join('');
const uuid = () => { const h = [...crypto.getRandomValues(new Uint8Array(16))]; h[6] = h[6] & 15 | 64; h[8] = h[8] & 63 | 128; return h.map((b, i) => ([4, 6, 8, 10].includes(i) ? '-' : '') + b.toString(16).padStart(2, '0')).join(''); };

/* ---------- Lagring och synk ----------
   Enheten som räknar en match äger dess pilar: de sparas lokalt direkt och skickas så fort det går. */
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const me = read('norda-me', null) || { device: uid() + uid(), input: 'siffror', groups: [] };
const keep = () => write('norda-me', me);
keep();
let code = (new URLSearchParams(location.search).get('g') || '').toLowerCase().replace(/[^a-z0-9]/g, '');
let G = null, pending = {}, offline = false, missing = false;
const store = () => { write('norda-g-' + code, G); write('norda-p-' + code, pending); };

async function rpc(fn, args) {
  const r = await fetch(`${CONFIG.url}/rest/v1/rpc/norda_${fn}`, {
    method: 'POST', headers: { apikey: CONFIG.key, 'Content-Type': 'application/json' }, body: JSON.stringify(args), signal: AbortSignal.timeout(12000) });
  const text = await r.text();
  if (!r.ok) throw Object.assign(new Error(text), { server: r.status < 500 });
  return text ? JSON.parse(text) : null;
}
const clean = r => ({ ...r, darts: (Array.isArray(r.darts) ? r.darts : []).filter(E.isDart) });
function merge(x) {
  const old = Object.fromEntries((G?.rounds || []).map(r => [r.id, r]));
  for (const r of x.rounds.map(clean)) {
    if (r.deleted) { delete old[r.id]; delete pending[r.id]; continue; }
    if (r.mine && old[r.id]?.mine) { r.darts = old[r.id].darts; r.ended = old[r.id].ended; } else delete pending[r.id];
    old[r.id] = r;
  }
  G = { ...x, rounds: Object.values(old).sort((a, b) => (a.at || 0) - (b.at || 0)) };
}
let syncing = null;
function sync() {
  return syncing ||= (async () => {
    const c = code, was = offline;
    try {
      const x = await rpc('sync', { p_code: c, p_since: G?.rev || 0, p_device: me.device });
      if (c !== code) return;
      offline = false;
      if (!x) { missing = true; me.groups = me.groups.filter(g => g.code !== c); keep(); render(); return; }
      if (x.players) {
        merge(x); store();
        me.groups = [{ code: c, name: G.name }, ...me.groups.filter(g => g.code !== c)]; keep();
        render();
      } else if (was) render();
      flush();
    } catch { offline = true; if (!was) render(); }
  })().finally(() => { syncing = null; });
}
let sending = false;
async function flush() {
  if (sending) return;
  sending = true;
  try {
    for (let id; id = Object.keys(pending)[0];) {
      const r = G.rounds.find(x => x.id === id), v = pending[id];
      if (!r) { delete pending[id]; continue; }
      const ok = await rpc('save', { p_code: code, p_id: id, p_darts: r.darts, p_ended: !!r.ended, p_device: me.device });
      if (!ok) { delete pending[id]; r.mine = false; G.rev = 0; syncing || sync(); }
      else if (pending[id] === v) delete pending[id];
      store();
    }
    if (offline) { offline = false; render(); }
  } catch { if (!offline) { offline = true; render(); } }
  sending = false;
}
// Ändringar som kräver kontakt. Visar ett fel om det inte gick.
let busy = false;
async function change(fn, args) {
  if (busy) return false;
  busy = true;
  try { await rpc(fn, { p_code: code, ...args }); if (syncing) await syncing; await sync(); return true; }
  catch (e) { ask(e.server ? 'Det gick inte att spara' : 'Ingen kontakt just nu', 'Försök igen', 'Stäng', () => change(fn, args)); return false; }
  finally { busy = false; }
}

/* ---------- Vyer ---------- */
let view = 'home', open = null, tab = 'alla', mul = 1, typed = '', shown = '', spot = null, allSpots = false, more = false, note = '', pick = null, opt = null;
const name = id => esc(G.players.find(p => p.id === id)?.name ?? '?');
const round = () => G?.rounds.find(r => r.id === open);
const seg = (key, cur, opts) => `<div class="seg">${opts.map(([v, l]) => `<button data-act="set" data-k="${key}" data-v='${JSON.stringify(v)}' aria-pressed="${cur === v}">${l}</button>`).join('')}</div>`;
// Darttavla i hörnet på sidhuvudet, bara som bild.
const ART = (() => {
  const pt = (r, d) => [r * Math.cos(d * Math.PI / 180), r * Math.sin(d * Math.PI / 180)].map(x => x.toFixed(1)).join(' ');
  let g = '<circle r="100" fill="#091318"/>';
  for (let i = 0; i < 20; i++) for (const [a, b, c] of [[16, 48, 0], [48, 56, 1], [56, 82, 0], [82, 90, 1]]) {
    const x = i * 18 - 9, y = x + 18;
    g += `<path fill="${c ? (i % 2 ? '#17915b' : '#d8323a') : i % 2 ? '#efe3c4' : '#14242c'}" d="M${pt(a, x)}L${pt(b, x)}A${b} ${b} 0 0 1 ${pt(b, y)}L${pt(a, y)}A${a} ${a} 0 0 0 ${pt(a, x)}Z"/>`;
  }
  return `<svg class="art" viewBox="-100 -100 200 200" aria-hidden="true">${g}<circle r="16" fill="#17915b"/><circle r="7" fill="#d8323a"/></svg>`;
})();
const top = (h, inner, side = '') => `<header class="top">${ART}<div class="wrap"><div class="toprow"><h1>${h}</h1>${side}</div>${inner}${offline ? '<p><b>Ingen kontakt.</b> Det du räknar sparas här och skickas när nätet är tillbaka.</p>' : ''}</div></header>`;
const field = (id, label, btn, max, val = '') => `<form class="add" data-form="${id}"><input type="text" id="${id}" maxlength="${max}" autocomplete="off" placeholder="${label}" aria-label="${label}" value="${esc(val)}"><button>${btn}</button></form>`;

function viewLanding() {
  return top('Norda Open', '<p>Spela dart när ni vill och se vem som har flest vinster.</p>') + `<main class="wrap cols"><div>
  ${missing ? '<section><p><b>Gänget finns inte.</b> Det kan vara raderat, eller så kom inte hela länken med.</p></section>' : ''}
  ${me.groups.length ? `<section class="ms"><h2>Dina gäng</h2>${me.groups.map(g => `<div class="gang"><button data-act="enter" data-id="${esc(g.code)}"><b>${esc(g.name)}</b><span class="soft">Öppna</span></button><button data-act="ungang" data-id="${esc(g.code)}" aria-label="Ta bort ${esc(g.name)}">Ta bort</button></div>`).join('')}</section>` : ''}
  <section><h2>Starta ett gäng</h2>${field('gang', 'Gängets namn', 'Skapa', 30, me.groups.length ? '' : 'Norda Open')}<p class="soft hintp">Du får en länk att skicka till de andra. Ingen behöver konto.</p></section></div>
  <div><section><h2>Gå med</h2>${field('kod', 'Kod', 'Gå med', 12)}</section></div></main>`;
}

const ord = n => n + (n < 3 ? ':a' : ':e');
const day = at => { const d = new Date(at * 1000); return d.toDateString() === new Date().toDateString() ? 'i dag' : d.toLocaleDateString('sv-SE', { day: 'numeric', month: 'short' }); };
function rowFor(m) {
  const s = E.replay(m), when = m.at ? day(m.at) : '';
  if (s.over) return `<button data-act="open" data-id="${m.id}"><span><b>${name(s.winner)}</b> vann ${s.long ? E.score(m, s, s.winner) + ' ' : ''}<span class="soft wraps">mot ${s.places.slice(1).map(x => name(x.p)).join(', ')}</span></span><span class="soft">${when}</span></button>`;
  return `<button data-act="open" data-id="${m.id}"><span><b>${m.players.map(p => `${name(p)} ${s.done.includes(p) ? 'ute' : s.rem[p]}`).join(', ')}</b>${s.long ? `<br><span class="soft">${E.score(m, s)} i ${m.sets > 1 ? 'set' : 'legs'}</span>` : ''}</span><span class="soft">${m.mine ? 'Fortsätt' : 'Följ'}</span></button>`;
}

function viewHome() {
  const cupOn = G.target > 0, all = !cupOn || tab === 'alla';
  const live = G.rounds.filter(m => !E.replay(m).over), done = G.rounds.filter(m => E.replay(m).over).reverse();
  const n = cupOn ? E.played(G) : 0, champ = E.champion(G);
  const rows = all ? E.toplist(G, me.sort || 'v') : E.table(G, G.cup);
  const list = all ? done : done.filter(m => m.cup === G.cup);
  const lead = rows[0], sub = champ ? `<p class="champ">${esc(champ.name)} vinner turneringen!</p>`
    : cupOn ? `<p>Turnering: match ${Math.min(n + 1, G.target)} av ${G.target}</p>`
    : lead ? `<p>${esc(lead.name)} leder med ${lead[me.sort || 'v']} ${(me.sort || 'v') === 'p' ? 'poäng' : lead.v === 1 ? 'vinst' : 'vinster'}.</p>` : '<p>Spela när ni vill. Varje vinst räknas i topplistan.</p>';
  const head = sub + '<button class="go" data-act="new">Spela en match</button>' + (champ ? '<button class="go line" data-act="stop">Avsluta turneringen</button>' : '');
  const best = (key, low) => rows.filter(r => r[key]).sort((a, b) => low ? a[key] - b[key] : b[key] - a[key])[0];
  const cell = (l, key, low) => { const r = best(key, low); return `<div><dt>${l}<b>${r ? esc(r.name) : ''}</b></dt><dd class="num">${r ? r[key] : '–'}</dd></div>`; };
  const ini = n => esc([...n.trim()].slice(0, 1).join('').toUpperCase());
  const key = all ? me.sort || 'v' : 'p', word = (r, k) => k === 'v' ? (r.v === 1 ? 'vinst' : 'vinster') : 'poäng';
  const pod = [1, 0, 2].filter(i => rows[i]).map(i => { const r = rows[i]; return `<div class="p${i + 1}" data-act="player" data-id="${r.id}"><span class="num ini" aria-hidden="true">${ini(r.name)}</span><b>${esc(r.name)}</b><div class="step"><span class="num">${r[key]}</span><small>${word(r, key)}</small></div></div>`; }).join('');
  const tbl = !rows.length ? '<p class="soft">Listan fylls på när första matchen är klar.</p>'
    : `${rows.length > 1 ? `<div class="pod" aria-hidden="true">${pod}</div>` : ''}<table><thead><tr><th></th><th>Spelare</th><th class="${key === 'v' ? 'k' : ''}">Vinster</th><th class="${key === 'p' ? 'k' : ''}">Poäng</th></tr></thead><tbody>${rows.map((r, i) => `<tr data-act="player" data-id="${r.id}"><td>${i + 1}</td><td><button class="nm" data-act="player" data-id="${r.id}">${esc(r.name)}</button><small>${r.sp} ${r.sp === 1 ? 'match' : 'matcher'}, snitt ${dec(r.avg)}</small>${all && r.titles ? `<small>${r.titles} ${r.titles === 1 ? 'turneringsvinst' : 'turneringsvinster'}</small>` : ''}</td><td class="${key === 'v' ? 'k' : ''}">${r.v}</td><td class="${key === 'p' ? 'k' : ''}">${r.p}</td></tr>`).join('')}</tbody></table>`;
  const sorter = all && rows.length > 1 ? `<div class="seg sort">${[['v', 'Flest vinster'], ['p', 'Flest poäng']].map(([v, l]) => `<button data-act="sort" data-v="${v}" aria-pressed="${key === v}">${l}</button>`).join('')}</div>` : '';
  const active = G.players.filter(p => !p.gone);
  return top(esc(G.name), head, `<button data-act="share">${note || 'Bjud in'}</button>`) + `<main class="wrap cols"><div>
  ${live.length ? `<section class="ms live"><h2>Pågår nu</h2>${live.map(m => `<div class="gang">${rowFor(m)}<button data-act="remove" data-id="${m.id}" aria-label="Ta bort matchen mellan ${m.players.map(name).join(', ')}">Ta bort</button></div>`).join('')}</section>` : ''}
  <section>${cupOn ? `<div class="seg" style="margin-bottom:12px">${[['alla', 'Topplista'], ['nu', 'Turnering']].map(([v, l]) => `<button data-act="tab" data-v="${v}" aria-pressed="${tab === v}">${l}</button>`).join('')}</div>${sorter}${tbl}` : `<h2>Topplista</h2>${sorter}${tbl}`}
    ${rows.length ? `<p class="soft hintp">${all ? 'Tryck på en spelare för att se träffbild och placeringar. Sist i en match ger 0 poäng, varje placering uppåt ger 1 till.' : 'Sist i matchen ger 0 poäng, varje placering uppåt ger 1 till.'}</p>` : ''}</section>
  ${rows.length ? `<section><h2>${all ? 'Rekord' : 'Turneringens bästa'}</h2><dl class="best">${cell('Högsta kast', 'best')}${cell('Högsta utgång', 'out')}${cell('Minst pilar till noll', 'outDarts', true)}</dl></section>` : ''}
  </div><div>
  ${list.length ? `<section class="ms"><h2>Senaste matcherna</h2>${list.slice(0, more ? 200 : 6).map(rowFor).join('')}${list.length > 6 && !more ? '<button class="link" data-act="more">Visa fler</button>' : ''}</section>` : ''}
  <section><h2>Bjud in fler</h2><button class="wide" data-act="share">${note || 'Dela länken'}</button><p class="soft hintp">Alla med länken kan spela matcher och hamnar i samma topplista. Koden är <b>${esc(code)}</b>.</p></section>
  <section><h2>Spelare</h2>${field('namn', 'Namn', 'Lägg till', 18)}<ul class="names">${active.map(p => `<li>${esc(p.name)}<button data-act="drop" data-id="${p.id}" aria-label="Ta bort ${esc(p.name)}">Ta bort</button></li>`).join('')}</ul></section>
  <section><h2>Turnering</h2>${cupOn ? `<p class="soft">Pågår på ${G.target} matcher. Vinsterna räknas även i topplistan.</p>${champ ? '' : '<button class="gap" data-act="stop">Avsluta turneringen</button>'}`
    : `<p class="soft">För kvällar när ni är samlade. Placeringen i varje match ger poäng, och flest poäng vinner. Hur många matcher?</p><div class="seg gap">${[3, 5, 10, 20].map(v => `<button data-act="cup" data-v="${v}">${v}</button>`).join('')}</div>`}</section>
  <section><button class="link" data-act="leave">Byt gäng</button> <button class="link" data-act="ungang" data-id="${esc(code)}">Ta bort gänget</button></section></div></main>`;
}

const lenText = ({ sets, legs }) => {
  const s = (sets + 1) / 2, l = (legs + 1) / 2;
  if (sets === 1 && legs === 1) return 'Ett leg avgör matchen.';
  const leg = l === 1 ? 'Ett vunnet leg ger ett set' : `${l} vunna legs ger ett set`;
  return sets === 1 ? `Först till ${l} legs vinner.` : `${leg}. Först till ${s} set vinner.`;
};
function viewNew() {
  const act = G.players.filter(p => !p.gone);
  pick = pick.filter(id => act.some(p => p.id === id));
  return top('Ny match', '') + `<main class="wrap cols"><div><section><h2>Vilka kastar?</h2>
  <div class="chips">${act.map(p => { const i = pick.indexOf(p.id); return `<button data-act="pick" data-id="${p.id}" aria-pressed="${i >= 0}"><span class="num">${i >= 0 ? i + 1 : ''}</span>${esc(p.name)}</button>`; }).join('')}</div>
  ${field('namn', 'Ny spelare', 'Lägg till', 18)}
  ${pick.length > 1 ? '<button class="link" data-act="mix">Slumpa ordningen</button>' : ''}<p class="soft hintp">Siffran visar kastordningen.</p></section></div>
  <div><section><h2>Regler</h2><fieldset class="opt"><legend>Utgång</legend>${seg('double', opt.double, [[false, 'Singel out'], [true, 'Double out']])}
    <p>${opt.double ? 'Sista pilen måste sitta i en dubbel eller mitt i bull.' : 'Vilket fält som helst duger för att gå ut.'}</p></fieldset>
  <fieldset class="opt"><legend>Räkna ner från</legend>${seg('start', opt.start, [[101, '101'], [301, '301'], [501, '501']])}</fieldset>
  ${G.target && !E.champion(G) ? `<fieldset class="opt"><legend>Räknas i turneringen</legend>${seg('cup', opt.cup, [[true, 'Ja'], [false, 'Nej']])}</fieldset>` : ''}
  ${pick.length === 2 ? `<fieldset class="opt"><legend>Set, bäst av</legend>${seg('sets', opt.sets, [[1, '1'], [3, '3'], [5, '5']])}</fieldset>
  <fieldset class="opt"><legend>Legs per set, bäst av</legend>${seg('legs', opt.legs, [[1, '1'], [3, '3'], [5, '5']])}<p>${lenText(opt)}</p></fieldset>` : '<p class="soft hintp" style="margin-bottom:14px">Välj exakt två spelare om ni vill köra set och legs.</p>'}
  <button class="go" data-act="begin" ${pick.length < 2 || pick.length > 10 ? 'disabled' : ''}>${pick.length < 2 ? 'Välj minst två spelare' : pick.length > 10 ? 'Högst tio spelare' : 'Börja kasta'}</button>
  <button class="link" data-act="home">Tillbaka</button></section></div></main>`;
}

/* ---------- Matchen ---------- */
const PRE = { 1: '', 2: 'D', 3: 'T' };
const keys = can => `<div class="keys m${mul}"><div class="mul">${[[2, 'Dubbel'], [3, 'Trippel']].map(([v, l]) => `<button class="x${v}" data-mul="${v}" aria-pressed="${mul === v}">${l}</button>`).join('')}</div>
  ${Array.from({ length: 20 }, (_, i) => `<button data-d="${i + 1},${mul}"><i>${PRE[mul]}</i>${i + 1}</button>`).join('')}
  <div class="bull"><button data-d="25,1" ${mul > 1 ? 'disabled' : ''}>25</button><button data-d="25,2" ${mul > 2 ? 'disabled' : ''}>Bull</button><button class="miss" data-d="0,1">Miss</button><button class="miss" data-act="undo" ${can ? '' : 'disabled'}>Ångra</button></div></div>`;
const QUICK = [26, 41, 45, 60, 85, 100];
const log = s => `<div class="log"><h2>Senaste kasten</h2>${s.log.length ? `<ul class="names">${s.log.slice(-7).reverse().map(l => `<li><span><b>${name(l.p)}</b> <span class="soft">${E.visit(l.turn[0]) ? '' : l.turn.map(E.label).join(' ')}</span></span><span class="num ${l.bust ? 'red' : ''}">${l.bust ? 'Bust' : l.sum}</span></li>`).join('')}</ul>` : '<p class="soft">Inga kast än.</p>'}</div>`;
const sumPad = () => `<div class="quick">${QUICK.map(n => `<button data-act="quick" data-v="${n}">${n}</button>`).join('')}</div>
  <div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button data-act="digit" data-v="${n}">${n}</button>`).join('')}
  <button data-act="back" aria-label="Sudda">⌫</button><button data-act="digit" data-v="0">0</button><button class="ok" data-act="ok">OK</button></div>`;

function viewRound() {
  const m = round(), s = E.replay(m), n = m.players.length;
  const at = m.players.indexOf(s.now);
  // Övriga i kastordning, så att den som står på tur alltid ligger först.
  const queue = s.over ? [] : [...m.players.slice(at + 1), ...m.players.slice(0, at)];
  const nextUp = queue.find(p => !s.done.includes(p));
  const last = p => { const L = s.lastBy[p]; return !L ? '' : L.bust ? '<span class="bust">Bust</span>' : `Senast ${L.sum}`; };
  const sl = p => s.long ? `<span class="sl">${m.sets > 1 ? `Set <b>${s.sets[p]}</b>` : ''}${m.legs > 1 ? `Leg <b>${s.legs[p]}</b>` : ''}</span>` : '';
  const tiles = [...queue.filter(p => !s.done.includes(p)), ...s.done.filter(p => p !== s.now)].map(p => {
    const place = s.done.indexOf(p) + 1;
    return `<div class="${p === nextUp ? 'next' : ''} ${place ? 'out' : ''}">${p === nextUp ? `<em>Näst på tur</em>${sl(p)}` : ''}<b>${name(p)}</b><div class="num">${place ? ord(place) : s.rem[p]}</div><small>${place ? 'Klar' : !s.lastBy[p] ? '' : s.lastBy[p].bust ? last(p) : '−' + s.lastBy[p].sum}</small></div>`;
  }).join('');
  let body;
  if (s.over) {
    body = `<div class="done"><p>Vinnare</p><div class="big">${name(s.winner)}</div>${s.long ? `<div class="num res">${E.score(m, s, s.winner)}</div><p class="soft">${m.sets > 1 ? 'i set' : 'i legs'}</p>${m.sets > 1 && m.legs > 1 ? `<div class="setrow">${s.setLog.map((x, i) => `<div><small>Set ${i + 1}</small><b>${x[s.winner]}–${x[m.players.find(p => p !== s.winner)]}</b></div>`).join('')}</div>` : ''}` : `<p class="soft">Gick ut på ${s.stats[s.winner].out}</p>`}
      <ol>${s.places.map(x => `<li><span>${x.place}. ${name(x.p)}</span><b>${E.points(n, x.place)} poäng</b></li>`).join('')}</ol>
      <button class="go" data-act="rematch">Spela igen</button><button class="go line" data-act="home">Till topplistan</button>
      ${m.mine ? '<button class="link" data-act="undo">Ångra sista kastet</button>' : ''}<button class="link" data-act="remove">Ta bort matchen</button></div>`;
  } else {
    const adv = E.advice(s.left, 3 - s.turn.length, m.double), tip = adv?.path, mode = !m.mine ? 'folj' : me.input === 'summa' && !s.turn.length ? 'summa' : 'siffror';
    const st = s.stats[s.now], thrown = st.darts - s.turn.length;
    const L = s.last, t = tip ? tip.map(E.label).join(' ') : '';
    const slots = [0, 1, 2].map(i => s.turn[i] ? `<div class="num">${E.label(s.turn[i])}</div>` : tip && tip[i - s.turn.length] ? `<div class="num hint ${adv.left ? 'lay' : ''}">${E.label(tip[i - s.turn.length])}</div>` : '<div></div>').join('');
    const turnKey = m.id + s.now + s.log.length, fresh = turnKey !== shown && s.log.length > 0; shown = turnKey;
    body = `<div class="now ${fresh ? 'fresh' : ''}"><div class="who"><span>${s.long && s.last?.leg && !s.turn.length || !m.darts.length ? 'Börjar' : 'Kastar nu'}${sl(s.now)}</span><b>${name(s.now)}</b><small>${thrown ? `${last(s.now)}, snitt ${dec(st.pts / thrown * 3)}` : '&nbsp;'}</small></div><div class="num">${s.left}</div>
      ${mode === 'summa' ? `<div class="typed"><span>${t ? adv.left ? `Lägg upp ${adv.left}: ${t}` : `Väg ut: ${t}` : 'Summan av tre pilar'}</span><span class="num">${typed || '0'}</span></div>`
        : `<div class="slots">${slots}<div class="num sum">${s.turn.reduce((a, d) => a + E.val(d), 0)}${adv?.left ? `<small>lägg upp ${adv.left}</small>` : ''}</div></div>`}</div>
      ${s.last?.leg && !s.turn.length ? `<p class="legmsg"><b>${name(s.last.p)}</b> tog ${s.last.set ? `set ${s.setLog.length}` : 'leget'}!</p>` : ''}
      <div class="tiles ${n === 2 ? 'one' : n === 3 ? 'two' : ''}">${tiles}</div>`
      + `<p class="sr" role="status">${L && !s.turn.length ? `${name(L.p)} ${L.bust ? 'bust' : L.sum}. ${name(s.now)} kastar.` : ''}</p>
      <div class="mid">${mode === 'summa' ? sumPad() : mode === 'siffror' ? keys(m.darts.length) : log(s)}</div>
      ${m.mine ? `${mode === 'summa' ? `<div class="acts single"><button data-act="undo" ${m.darts.length ? '' : 'disabled'}>Ångra</button></div>` : ''}
        ${s.done.length ? '<button class="link" data-act="end">Avsluta matchen nu</button>' : ''}`
        : '<div class="acts two"><button data-act="take">Räkna här i stället</button><button data-act="remove">Ta bort</button></div>'}`;
  }
  const mid = m.mine && !s.over ? `<button data-act="input" data-v="${me.input === 'summa' ? 'siffror' : 'summa'}" ${s.turn.length ? 'disabled' : ''}>${me.input === 'summa' ? 'Pil för pil' : 'Hela kastet'}</button>` : '';
  return `<div class="match"><div class="bar"><button data-act="home">Topplista</button><span>${offline ? 'Ingen kontakt' : m.mine || s.over ? `${m.start} ${outText(m.double)}` : 'Du följer live'}</span>${m.mine && !s.over ? '<button class="bin" data-act="remove" aria-label="Ta bort matchen"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13M10 11v5M14 11v5"/></svg></button>' : ''}${mid}</div>${body}</div>`;
}

/* ---------- Träffbilden ---------- */
const HEAT = ['#fbe3d3', '#f6bd9f', '#ec8f73', '#d95d50', '#b02d38', '#6d0b1f']; // en färg, ljus till mörk
const NUMS = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
const spotName = ([n, m]) => n === 0 ? 'Miss' : n === 25 ? (m === 2 ? 'Bull' : '25') : (m === 3 ? 'Trippel ' : m === 2 ? 'Dubbel ' : 'Enkel ') + n;
const pct = (a, b) => { const x = a / b * 100; return (x && x < 1 ? '<1' : Math.round(x)) + '%'; };
function heat(id) {
  const h = E.hits(G, id), f = h.field, sums = h.sums ? '<p class="soft hintp">Kast som lagts in med Hela kastet syns inte på tavlan, eftersom appen bara vet summan.</p>' : '';
  if (!h.n) return `<section><h2>Träffbild</h2><p class="soft">Fylls på när pilarna slås in en och en.</p>${sums}</section>`;
  const on = Object.entries(f).filter(([k]) => k !== '0,1').sort((a, b) => b[1] - a[1]), max = on[0]?.[1] || 1;
  // Roten ur gör att även de ovanligare fälten går att skilja åt.
  const col = c => c ? HEAT[Math.min(5, Math.ceil(Math.sqrt(c / max) * 6) - 1)] : '#fffdf9';
  const pt = (r, a) => [r * Math.sin(a * Math.PI / 180), -r * Math.cos(a * Math.PI / 180)].map(x => x.toFixed(1)).join(' ');
  const cls = k => spot === k ? 'class="sel"' : '';
  let g = '<circle r="200" fill="#071015"/>', top = '';
  NUMS.forEach((n, i) => {
    const a = i * 18 - 9, b = a + 18;
    for (const [r0, r1, m] of [[32, 84, 1], [84, 106, 3], [106, 150, 1], [150, 174, 2]]) {
      const k = `${n},${m}`, p = `<path data-act="spot" data-v="${k}" ${cls(k)} fill="${col(f[k])}" d="M${pt(r0, a)}L${pt(r1, a)}A${r1} ${r1} 0 0 1 ${pt(r1, b)}L${pt(r0, b)}A${r0} ${r0} 0 0 0 ${pt(r0, a)}Z"/>`;
      if (spot === k) top += p; else g += p; // det valda fältet ritas sist så att ramen syns
    }
    const [x, y] = pt(187, i * 18).split(' '); g += `<text x="${x}" y="${y}">${n}</text>`;
  });
  g += `<circle data-act="spot" data-v="25,1" ${cls('25,1')} r="32" fill="${col(f['25,1'])}"/><circle data-act="spot" data-v="25,2" ${cls('25,2')} r="15" fill="${col(f['25,2'])}"/>` + top;
  const share = t => Object.entries(f).reduce((x, [k, c]) => x + (t(k.split(',').map(Number)) ? c : 0), 0);
  const pick = spot ? `<b>${spotName(spot.split(',').map(Number))}</b> ${f[spot] || 0} ${f[spot] === 1 ? 'pil' : 'pilar'}, ${pct(f[spot] || 0, h.n)}` : 'Tryck på ett fält för att se antalet.';
  const row = ([k, c]) => `<li><span>${spotName(k.split(',').map(Number))}</span><b>${c}<span class="soft"> ${pct(c, h.n)}</span></b></li>`;
  return `<section class="heat"><h2>Träffbild</h2><p class="soft">${h.n} ${h.n === 1 ? 'pil' : 'pilar'} i alla matcher. Ju mörkare fält, desto fler träffar.</p>
    <svg viewBox="-202 -202 404 404" role="img" aria-label="Darttavla där mörkare fält har fler träffar. Vanligast: ${on.slice(0, 3).map(([k]) => spotName(k.split(',').map(Number))).join(', ')}">${g}</svg>
    <p class="pick" role="status">${pick}</p>
    <div class="scale"><span>Aldrig</span><i style="background:#fffdf9"></i>${HEAT.map(c => `<i style="background:${c}"></i>`).join('')}<span>Oftast</span></div>
    <div class="facts">${[['Trippel', share(d => d[1] === 3)], ['Dubbel', share(d => d[1] === 2 && d[0] !== 25)], ['Bull och 25', share(d => d[0] === 25)], ['Miss', f['0,1'] || 0]].map(([l, c]) => `<div><span class="num">${pct(c, h.n)}</span><small>${l}</small></div>`).join('')}</div>
    <h2 class="sub">Träffar oftast</h2><ul class="names">${on.slice(0, 5).map(row).join('')}</ul>
    ${on.length > 5 ? `<details ${allSpots ? 'open' : ''}><summary>Alla fält</summary><ul class="names">${on.slice(5).map(row).join('')}</ul></details>` : ''}${sums}</section>`;
}

/* ---------- En spelares sida ---------- */
function viewPlayer() {
  const id = open, r = E.toplist(G).find(x => x.id === id);
  const games = G.rounds.map(m => ({ m, s: E.replay(m) })).filter(x => x.s.over && x.m.players.includes(id)).reverse()
    .map(({ m, s }) => ({ m, res: E.score(m, s, id), n: m.players.length, place: s.places.find(x => x.p === id).place, win: s.winner }));
  const max = Math.max(...games.map(g => g.place)), count = Array.from({ length: max }, (_, i) => games.filter(g => g.place === i + 1).length), most = Math.max(...count);
  return top(name(id), `<div class="facts">${[[r.v, r.v === 1 ? 'vinst' : 'vinster'], [r.p, 'poäng'], [r.sp, r.sp === 1 ? 'match' : 'matcher'], [dec(r.avg), 'snitt']].map(([v, l]) => `<div><span class="num">${v}</span><small>${l}</small></div>`).join('')}</div>`, '<button data-act="home">Topplista</button>')
    + `<main class="wrap cols"><div>${heat(id)}<section><h2>Placeringar</h2><div class="bars">${count.map((c, i) => `<div><span>${ord(i + 1)}</span><span class="track"><span class="b${i + 1}" style="width:${c / most * 100}%"></span></span><b>${c}</b></div>`).join('')}</div></section>
    <section><h2>Bästa siffror</h2><dl class="best"><div><dt>Högsta kast</dt><dd class="num">${r.best || '–'}</dd></div><div><dt>Högsta utgång</dt><dd class="num">${r.out || '–'}</dd></div><div><dt>Minst pilar till noll</dt><dd class="num">${r.outDarts || '–'}</dd></div></dl></section></div>
    <div><section class="games"><h2>Match för match</h2>${games.map(g => `<button data-act="open" data-id="${g.m.id}"><span class="num b${g.place}">${ord(g.place)}</span><span><b>${g.res ? `${g.res} i ${g.m.sets > 1 ? 'set' : 'legs'}` : `av ${g.n} spelare`}</b><small>${g.place === 1 ? 'mot ' + g.m.players.filter(p => p !== id).map(name).join(', ') : name(g.win) + ' vann'}${g.m.at ? ', ' + day(g.m.at) : ''}</small></span><span class="pts">+${E.points(g.n, g.place)} p</span></button>`).join('')}</section></div></main>`;
}

// Ett helt kast på en gång. Går summan jämnt ut frågar vi hur många pilar det tog.
function enterSum(v) {
  const m = round(); if (!m?.mine) return;
  const s = E.replay(m); typed = '';
  if (s.over || s.turn.length) return render();
  if (E.impossible(v)) { render(); return ask(`${v} går inte att få på tre pilar`, 'Okej', '', () => {}); }
  const put = d => score(x => x.darts.push(d));
  if (v !== s.left) return put([v, 0]);
  const min = [1, 2, 3].find(k => E.checkout(v, k, m.double));
  if (!min) { render(); return ask(`Det går inte att gå ut på ${v}${m.double ? ' med double out' : ''}`, 'Okej', '', () => {}); }
  if (min === 3) return put([v, -3]);
  render();
  dlg.innerHTML = `<h2>${name(s.now)} går ut! Hur många pilar?</h2><div class="row">${[1, 2, 3].filter(k => k >= min).map(k => `<button class="go">${k}</button>`).join('')}<button data-no>Ångra</button></div>`;
  dlg.querySelectorAll('.go').forEach(b => b.onclick = () => { dlg.close(); put([v, -b.textContent]); });
  dlg.querySelector('[data-no]').onclick = () => dlg.close();
  dlg.showModal();
}

/* ---------- Händelser ---------- */
function render(up) {
  if (view === 'player' && app.querySelector('.heat details')) allSpots = app.querySelector('.heat details').open;
  const f = document.activeElement?.id, vals = [...app.querySelectorAll('input')].map(i => [i.id, i.value, i.selectionStart]);
  if (view === 'round' && !round()) view = 'home';
  if (view === 'player' && !(G && E.table(G).some(r => r.id === open))) view = 'home';
  document.title = G ? G.name : 'Norda Open';
  app.innerHTML = !code || missing ? viewLanding() : !G ? top('Norda Open', `<p>${offline ? 'Försöker igen strax.' : 'Hämtar topplistan.'}</p>`)
    : view === 'round' ? viewRound() : view === 'player' ? viewPlayer() : view === 'new' ? viewNew() : viewHome();
  for (const [id, v, at] of vals) { const i = document.getElementById(id); if (i) { i.value = v; if (f === id) { i.focus(); i.setSelectionRange(at, at); } } }
  if (up) scrollTo(0, 0);
}
function ask(text, yes, no, fn) {
  dlg.innerHTML = `<h2>${text}</h2><div class="row"><button class="go">${yes}</button>${no ? `<button data-no>${no}</button>` : ''}</div>`;
  dlg.querySelector('.go').onclick = () => { dlg.close(); fn(); };
  if (no) dlg.querySelector('[data-no]').onclick = () => dlg.close();
  if (!dlg.open) dlg.showModal();
}
// Glömmer gänget på den här telefonen.
function forget(c) {
  me.groups = me.groups.filter(g => g.code !== c); keep();
  try { localStorage.removeItem('norda-g-' + c); localStorage.removeItem('norda-p-' + c); } catch {}
  if (code === c) enter(''); else render();
}
function askGang(c) {
  const n = me.groups.find(g => g.code === c)?.name ?? G?.name ?? '';
  dlg.innerHTML = `<h2>Ta bort ${esc(n)}?</h2><div class="row"><button class="go">Ta bort från min lista</button><p class="soft">De andra har kvar gänget, och du kan öppna det igen med länken.</p>
    <button class="danger">Radera för alla</button><p class="soft">Topplistan och alla matcher försvinner för hela gänget.</p><button data-no>Avbryt</button></div>`;
  dlg.querySelector('.go').onclick = () => { dlg.close(); forget(c); };
  dlg.querySelector('[data-no]').onclick = () => dlg.close();
  dlg.querySelector('.danger').onclick = () => {
    dlg.innerHTML = `<h2>Radera ${esc(n)} för alla</h2><form class="row"><label for="radera">Skriv gängets namn för att bekräfta</label><input type="text" id="radera" autocomplete="off" placeholder="${esc(n)}"><p class="err" role="alert"></p><button class="danger" disabled>Radera för alla</button><button type="button" data-no>Avbryt</button></form>`;
    const i = $('#radera'), b = dlg.querySelector('.danger'), same = () => i.value.trim().toLowerCase() === n.trim().toLowerCase();
    i.oninput = () => { b.disabled = !same(); };
    dlg.querySelector('[data-no]').onclick = () => dlg.close();
    dlg.querySelector('form').onsubmit = async e => {
      e.preventDefault(); if (!same() || b.disabled) return;
      b.disabled = true;
      try { if (!await rpc('drop', { p_code: c, p_name: n })) throw 0; dlg.close(); forget(c); }
      catch { b.disabled = false; dlg.querySelector('.err').textContent = 'Det gick inte att radera. Kolla nätet och försök igen.'; }
    };
    i.focus();
  };
  dlg.showModal();
}
let lock = null;
async function awake() { try { if (view === 'round' && (!lock || lock.released)) lock = await navigator.wakeLock.request('screen'); } catch {} }
const go = (v, id = null) => { view = v; open = id; mul = 1; typed = ''; awake(); render(true); };
function enter(c, push = true) {
  code = c; missing = false; tab = 'alla'; G = c ? read('norda-g-' + c, null) : null; pending = c ? read('norda-p-' + c, {}) : {};
  if (push) history.pushState(null, '', c ? '?g=' + c : location.pathname);
  go('home'); if (c) sync();
}
addEventListener('popstate', () => enter((new URLSearchParams(location.search).get('g') || '').toLowerCase().replace(/[^a-z0-9]/g, ''), false));
// Ändrar pilarna i en match som räknas här.
function score(fn) { const m = round(); if (!m?.mine) return; fn(m); pending[m.id] = uid(); store(); render(); flush(); }

const acts = {
  enter(b) { enter(b.dataset.id); }, leave() { enter(''); }, ungang(b) { askGang(b.dataset.id); },
  home() { go('home'); }, open(b) { go('round', b.dataset.id); }, player(b) { spot = null; allSpots = false; go('player', b.dataset.id); }, spot(b) { spot = spot === b.dataset.v ? null : b.dataset.v; allSpots = !!app.querySelector('.heat details')?.open; render(); }, tab(b) { tab = b.dataset.v; render(); },
  new() {
    const last = G.rounds.at(-1);
    pick = last ? [...last.players.slice(1), last.players[0]] : G.players.filter(p => !p.gone).slice(0, 10).map(p => p.id);
    opt = { sets: 1, legs: 1, start: G.start, double: G.double, cup: !!G.target && !E.champion(G) }; go('new');
  },
  pick(b) { const id = b.dataset.id; pick = pick.includes(id) ? pick.filter(x => x !== id) : [...pick, id]; render(); },
  mix() { for (let i = pick.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pick[i], pick[j]] = [pick[j], pick[i]]; } render(); },
  async begin() {
    const id = uuid();
    if (await change('start', { p_id: id, p_players: pick, p_start: opt.start, p_double: opt.double, p_device: me.device, p_cup: opt.cup, ...(pick.length === 2 ? { p_sets: opt.sets, p_legs: opt.legs } : {}) })) go('round', id);
  },
  set(b) { opt[b.dataset.k] = JSON.parse(b.dataset.v); render(); },
  sort(b) { me.sort = b.dataset.v; keep(); render(); },
  more() { more = true; render(); },
  cup(b) {
    const n = +b.dataset.v, from = G.cup;
    ask(`Starta en turnering på ${n} matcher?`, 'Starta', 'Avbryt', async () => { if (await change('cup', { p_target: n, p_new: true, p_from: from })) { tab = 'nu'; render(true); } });
  },
  stop() {
    const from = G.cup, l = E.table(G, from)[0], end = async () => { if (await change('cup', { p_target: 0, p_new: true, p_from: from })) { tab = 'alla'; render(true); } };
    E.champion(G) ? end() : ask(`Avsluta turneringen?${l ? ` ${esc(l.name)} leder och räknas som vinnare.` : ''}`, 'Avsluta', 'Fortsätt', end);
  },
  drop(b) {
    const p = G.players.find(x => x.id === b.dataset.id);
    ask(`Ta bort ${esc(p.name)}? Poäng och vinster finns kvar.`, 'Ta bort', 'Behåll', () => change('player', { p_id: p.id, p_name: p.name, p_gone: true }));
  },
  input(b) { me.input = b.dataset.v; typed = ''; keep(); render(); },
  digit(b) { const x = String(+(typed + b.dataset.v)); if (+x <= 180) typed = x; render(); },
  back() { typed = typed.slice(0, -1); render(); },
  ok() { if (typed) enterSum(+typed); }, nil() { enterSum(0); }, quick(b) { enterSum(+b.dataset.v); },
  async rematch() {
    const m = round(), id = uuid(), cup = !!m.cup && m.cup === G.cup && !E.champion(G);
    const ids = [...m.players.slice(1), m.players[0]].filter(p => G.players.some(x => x.id === p && !x.gone));
    if (ids.length < 2) return acts.new();
    if (await change('start', { p_id: id, p_players: ids, p_start: m.start, p_double: m.double, p_device: me.device, p_cup: cup, ...(ids.length === 2 ? { p_sets: m.sets || 1, p_legs: m.legs || 1 } : {}) })) go('round', id);
  },
  undo() { score(m => { if (m.ended) m.ended = false; else m.darts.pop(); }); },
  end() { ask('Avsluta matchen? De som är kvar placeras efter lägst poäng kvar.', 'Avsluta', 'Spela vidare', () => score(m => { m.ended = true; })); },
  take() { const id = open; ask('Räkna matchen på den här telefonen? Den andra slutar räkna.', 'Räkna här', 'Fortsätt följa', () => change('take', { p_id: id, p_device: me.device })); },
  remove(b) {
    const id = b.dataset.id || open, m = G.rounds.find(r => r.id === id); if (!m) return;
    ask(E.replay(m).over ? 'Ta bort matchen? Den försvinner för alla, och vinsten och poängen räknas inte längre.' : 'Ta bort den pågående matchen? Den försvinner för alla och går inte att få tillbaka.', 'Ta bort', 'Behåll', () => change('remove', { p_id: id }));
  },
  async share() {
    const url = location.origin + location.pathname + '?g=' + code;
    try {
      if (navigator.share && matchMedia('(pointer:coarse)').matches) return await navigator.share({ title: G.name, url });
      await navigator.clipboard.writeText(url); note = 'Länken är kopierad';
    } catch (e) { if (e.name === 'AbortError') return; note = 'Det gick inte att dela'; }
    render(); setTimeout(() => { note = ''; render(); }, 2500);
  },
};
app.addEventListener('click', e => {
  const b = e.target.closest('[data-d],[data-act],[data-mul]');
  if (!b || b.disabled) return;
  if (b.dataset.d) score(m => { if (!E.replay(m).over) { m.darts.push(b.dataset.d.split(',').map(Number)); mul = 1; } });
  else if (b.dataset.mul) { mul = +b.dataset.mul; render(); }
  else acts[b.dataset.act](b);
});
app.addEventListener('submit', async e => {
  e.preventDefault();
  const id = e.target.dataset.form, i = $('#' + id), v = i.value.trim();
  if (!v || busy) return;
  if (id === 'kod') return enter(v.toLowerCase().replace(/[^a-z0-9]/g, ''));
  if (id === 'gang') {
    busy = true;
    try { enter(await rpc('create', { p_name: v })); } catch { ask('Det gick inte att skapa gänget. Kolla nätet och försök igen.', 'Okej', 'Stäng', () => {}); }
    busy = false; return;
  }
  i.value = '';
  if (await change('player', { p_id: uid(), p_name: v, p_gone: false })) {
    const p = G.players.find(x => x.name.toLowerCase() === v.toLowerCase());
    if (view === 'new' && p && !pick.includes(p.id)) { pick.push(p.id); render(); }
    $('#namn')?.focus();
  }
});
document.addEventListener('visibilitychange', () => { if (!document.hidden) { awake(); if (code && !missing) sync(); } });
setInterval(() => { if (code && !missing && !document.hidden) sync(); }, 2500);
// Hämtar en ny version av sidan när den finns, men aldrig mitt i en match.
const VER = document.querySelector('script[src*="app.js"]').src.split('v=')[1];
async function update() {
  if (view === 'round' || view === 'new' || dlg.open || document.activeElement?.matches('input')) return;
  try {
    const v = (await (await fetch(location.pathname, { cache: 'no-store' })).text()).match(/app\.js\?v=(\d+)/)?.[1];
    if (!v || v === VER || sessionStorage.getItem('norda-v') === v) return;
    sessionStorage.setItem('norda-v', v);
    location.replace(`${location.pathname}?${code ? `g=${code}&` : ''}r=${v}`);
  } catch {}
}
setInterval(() => { if (!document.hidden) update(); }, 60000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) update(); });
update();
if (code) enter(code, false); else render();
}
