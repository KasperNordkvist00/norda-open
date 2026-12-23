// Regler, spelschema och ställning. Ingen DOM här, så att allt går att testa med node.
// En match sparar bara kastade pilar ([siffra, multipel]); allt annat räknas fram.
const Engine = (() => {
  const val = d => d[0] * d[1];
  const label = ([n, m]) => n === 0 ? 'Miss' : n === 25 ? (m === 2 ? 'Bull' : '25') : (m === 3 ? 'T' : m === 2 ? 'D' : '') + n;

  // m: {kind:'serie'|'final'|'omgang', players:[id], darts:[[n,m]], set:{start,double,legs}, ended}
  function replay(m) {
    const n = m.players.length, multi = m.kind === 'omgang';
    const need = multi ? 1 : m.set.legs;
    const s = { legs: {}, stats: {}, legNo: 0, over: false, winner: null, places: [], turn: [], last: null };
    for (const p of m.players) { s.legs[p] = 0; s.stats[p] = { pts: 0, darts: 0, best: 0, out: 0, bestLeg: 0 }; }
    const newLeg = () => {
      s.rem = {}; s.legDarts = {}; s.done = [];
      for (const p of m.players) { s.rem[p] = m.set.start; s.legDarts[p] = 0; }
      s.cur = s.legNo % n; s.turn = [];
    };
    const next = () => { do s.cur = (s.cur + 1) % n; while (s.done.includes(m.players[s.cur])); s.turn = []; };
    newLeg();
    for (const d of m.darts) {
      if (s.over) break;
      const p = m.players[s.cur], st = s.stats[p];
      s.turn.push(d); st.darts++; s.legDarts[p]++;
      const sum = s.turn.reduce((a, x) => a + val(x), 0);
      const left = s.rem[p] - sum;
      const out = left === 0 && (!m.set.double || d[1] === 2);
      const bust = !out && (left < 0 || left === 0 || (m.set.double && left === 1));
      if (!out && !bust && s.turn.length < 3) continue;
      s.last = { p, turn: s.turn, sum: bust ? 0 : sum, bust, out };
      if (bust) { next(); continue; }
      const before = s.rem[p];
      s.rem[p] = left; st.pts += sum; st.best = Math.max(st.best, sum);
      if (!out) { next(); continue; }
      st.out = Math.max(st.out, before);
      st.bestLeg = st.bestLeg ? Math.min(st.bestLeg, s.legDarts[p]) : s.legDarts[p];
      s.done.push(p); s.legs[p]++;
      if (multi) {
        if (s.done.length >= n - 1) s.over = true; else next();
      } else if (s.legs[p] >= need) s.over = true;
      else { s.legNo++; newLeg(); }
    }
    if (m.ended) s.over = true;
    if (s.over) {
      s.turn = [];
      if (multi) {
        // De som inte hunnit ut placeras efter lägst kvar; lika kvar delar plats.
        s.done.forEach((p, i) => s.places.push({ p, place: i + 1 }));
        const rest = m.players.filter(p => !s.done.includes(p)).sort((a, b) => s.rem[a] - s.rem[b]);
        for (const p of rest) s.places.push({ p, place: s.done.length + 1 + rest.filter(q => s.rem[q] < s.rem[p]).length });
        s.winner = s.places[0].p;
      } else s.winner = m.players.find(p => s.legs[p] >= need);
    }
    s.now = m.players[s.cur];
    s.left = s.rem[s.now] - s.turn.reduce((a, x) => a + val(x), 0);
    return s;
  }

  // Förslag på utgång: färst pilar, helst enkla fält och vanliga dubblar.
  const ALL = [];
  for (let i = 1; i <= 20; i++) ALL.push([i, 1], [i, 2], [i, 3]);
  ALL.push([25, 1], [25, 2]);
  const setup = ([n, m]) => n === 25 ? 9 : m === 1 ? 1 + (20 - n) / 40 : m === 3 ? 4 + (20 - n) / 5 : 7;
  const pref = [20, 16, 8, 10, 12, 18, 4, 14, 6, 2];
  const finish = (d, dbl) => dbl ? (d[0] === 25 ? 8 : pref.includes(d[0]) ? pref.indexOf(d[0]) / 5 : 4) : setup(d);
  const memo = {};
  function checkout(r, darts, dbl) {
    const key = r + '/' + darts + '/' + dbl;
    if (key in memo) return memo[key];
    const search = (r, k) => {
      let best = null;
      for (const d of ALL) {
        const v = val(d);
        if (v > r) continue;
        let c, path;
        if (k === 1) {
          if (v !== r || (dbl && d[1] !== 2)) continue;
          c = finish(d, dbl); path = [d];
        } else {
          if (r - v < (dbl ? 2 : 1) || r - v > (k - 1) * 60) continue;
          const rest = search(r - v, k - 1);
          if (!rest) continue;
          c = setup(d) + rest.c; path = [d, ...rest.path];
        }
        if (!best || c < best.c) best = { c, path };
      }
      return best;
    };
    let res = null;
    for (let k = 1; k <= darts && !res; k++) if (r <= k * 60) res = search(r, k);
    return memo[key] = res ? res.path : null;
  }

  // Alla möter alla enligt cirkelmetoden, så att ingen spelar för många matcher i rad.
  function pairs(ids) {
    const a = ids.length % 2 ? [...ids, null] : [...ids], out = [];
    for (let r = 0; r < a.length - 1; r++) {
      for (let i = 0; i < a.length / 2; i++) {
        const x = a[i], y = a[a.length - 1 - i];
        if (x !== null && y !== null) out.push(r % 2 ? [y, x] : [x, y]);
      }
      a.splice(1, 0, a.pop());
    }
    return out;
  }
  const started = m => m.darts.length > 0;
  function schedule(t) {
    const keep = t.matches.filter(started);
    if (t.set.format !== 'serie') return keep;
    const met = new Set(keep.filter(m => m.kind === 'serie').map(m => [...m.players].sort().join()));
    const fresh = pairs(t.players.filter(p => !p.out).map(p => p.id))
      .filter(x => !met.has([...x].sort().join()))
      .map(players => ({ id: 'm' + players.join('-'), kind: 'serie', players, darts: [] }));
    return [...keep.filter(m => m.kind === 'serie'), ...fresh, ...keep.filter(m => m.kind !== 'serie')];
  }

  function table(t) {
    const rows = {};
    for (const p of t.players) rows[p.id] = { id: p.id, name: p.name, sp: 0, v: 0, diff: 0, p: 0, pts: 0, darts: 0, best: 0, out: 0, bestLeg: 0 };
    for (const m of t.matches) {
      if (!started(m)) continue;
      const s = replay(m);
      for (const id of m.players) {
        const r = rows[id], st = s.stats[id];
        r.pts += st.pts; r.darts += st.darts;
        r.best = Math.max(r.best, st.best); r.out = Math.max(r.out, st.out);
        if (st.bestLeg) r.bestLeg = r.bestLeg ? Math.min(r.bestLeg, st.bestLeg) : st.bestLeg;
        if (!s.over || m.kind === 'final') continue;
        r.sp++;
        if (s.winner === id) r.v++;
        if (m.kind === 'omgang') r.p += m.players.length - s.places.find(x => x.p === id).place;
        else { r.p += s.winner === id ? 2 : 0; for (const q of m.players) r.diff += q === id ? s.legs[q] : -s.legs[q]; }
      }
    }
    const list = Object.values(rows).filter(r => r.sp || !t.players.find(p => p.id === r.id).out);
    for (const r of list) r.avg = r.darts ? r.pts / r.darts * 3 : 0;
    return list.sort((a, b) => b.p - a.p || b.diff - a.diff || b.v - a.v || b.avg - a.avg);
  }

  function status(t) {
    const serie = t.matches.filter(m => m.kind === 'serie'), final = t.matches.find(m => m.kind === 'final');
    const done = m => started(m) && replay(m).over;
    const serieDone = t.set.format === 'serie' && serie.length > 0 && serie.every(done);
    const wantFinal = t.set.final && table(t).length > 2;
    let champion = null;
    if (serieDone) champion = final && done(final) ? replay(final).winner : wantFinal || final ? null : table(t)[0].id;
    return { serieDone, final, champion, needFinal: serieDone && wantFinal && !final };
  }
  return { val, label, replay, checkout, pairs, schedule, table, status, started };
})();
if (typeof module !== 'undefined') module.exports = Engine;
