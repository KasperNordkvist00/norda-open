// Regler, ställning och topplista. Ingen DOM här, så att allt går att testa med node.
// En match sparar bara kastade pilar ([siffra, multipel]); allt annat räknas fram.
const Engine = (() => {
  // [siffra, 1-3] är en pil. [summa, 0] är ett helt kast på tre pilar, [summa, -k] ett kast som gick ut på k pilar.
  const visit = d => d[1] <= 0;
  const val = d => visit(d) ? d[0] : d[0] * d[1];
  const label = ([n, m]) => m <= 0 ? String(n) : n === 0 ? 'Miss' : n === 25 ? (m === 2 ? 'Bull' : '25') : (m === 3 ? 'T' : m === 2 ? 'D' : '') + n;

  const isDart = d => Array.isArray(d) && d.length === 2 && Number.isInteger(d[0]) && Number.isInteger(d[1]) &&
    (d[1] <= 0 ? d[1] >= -3 && d[0] >= 0 && d[0] <= 180 : d[0] === 0 ? d[1] === 1 : d[0] === 25 ? d[1] === 1 || d[1] === 2 : d[0] >= 1 && d[0] <= 20 && d[1] >= 1 && d[1] <= 3);

  // sets och legs är "bäst av", bara för två spelare. Startaren växlar varje leg, och varje nytt set börjar av den andra.
  // m: {players:[id], darts:[[n,m]], start, double, ended, sets, legs}. Matchen slutar när en är kvar, eller när någon avslutar den.
  function replay(m) {
    const n = m.players.length;
    const long = n === 2 && ((m.sets || 1) > 1 || (m.legs || 1) > 1), needS = ((m.sets || 1) + 1) / 2, needL = ((m.legs || 1) + 1) / 2;
    const s = { long, sets: {}, legs: {}, setLog: [], legDarts: {}, rem: {}, stats: {}, done: [], cur: 0, over: false, winner: null, places: [], turn: [], last: null, lastBy: {}, log: [] };
    for (const p of m.players) { s.sets[p] = s.legs[p] = s.legDarts[p] = 0; s.rem[p] = m.start; s.stats[p] = { pts: 0, darts: 0, best: 0, out: 0, outDarts: 0 }; }
    const next = () => { do s.cur = (s.cur + 1) % n; while (s.done.includes(m.players[s.cur])); s.turn = []; };
    for (const d of m.darts) {
      if (s.over) break;
      const p = m.players[s.cur], st = s.stats[p];
      const used = visit(d) ? -d[1] || 3 : 1;
      s.turn.push(d); st.darts += used; s.legDarts[p] += used;
      const sum = s.turn.reduce((a, x) => a + val(x), 0);
      const left = s.rem[p] - sum;
      const out = left === 0 && (!m.double || d[1] === 2 || d[1] < 0);
      const bust = !out && (left < 0 || left === 0 || (m.double && left === 1));
      if (!out && !bust && !visit(d) && s.turn.length < 3) continue;
      s.last = s.lastBy[p] = { p, turn: s.turn, sum: bust ? 0 : sum, bust, out };
      s.log.push(s.last);
      if (bust) { next(); continue; }
      const before = s.rem[p];
      s.rem[p] = left; st.pts += sum; st.best = Math.max(st.best, sum);
      if (out) {
        st.out = Math.max(st.out, before); st.outDarts = Math.min(st.outDarts || Infinity, s.legDarts[p]);
        if (long) {
          s.legs[p]++; s.last.leg = true;
          if (s.legs[p] === needL) {
            s.setLog.push({ ...s.legs }); s.sets[p]++; s.last.set = true;
            for (const q of m.players) s.legs[q] = 0;
            if (s.sets[p] === needS) { s.done.push(p); s.over = true; continue; }
          }
          for (const q of m.players) { s.rem[q] = m.start; s.legDarts[q] = 0; }
          s.cur = (s.setLog.length + m.players.reduce((x, q) => x + s.legs[q], 0)) % n; s.turn = [];
          continue;
        }
        s.done.push(p);
        if (s.done.length >= n - 1) { s.over = true; continue; }
      }
      next();
    }
    if (m.ended && s.done.length) s.over = true;
    if (s.over) {
      s.turn = [];
      // De som inte hunnit ut placeras efter lägst kvar; lika kvar delar plats.
      s.done.forEach((p, i) => s.places.push({ p, place: i + 1 }));
      const rest = m.players.filter(p => !s.done.includes(p)).sort((a, b) => s.rem[a] - s.rem[b]);
      for (const p of rest) s.places.push({ p, place: s.done.length + 1 + rest.filter(q => s.rem[q] < s.rem[p]).length });
      s.winner = s.done[0];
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

  // Vad man bör sikta på, som proffsen: varje val räknar med vad en miss lämnar kvar (tools/checkout.js).
  // left är 0 om förslaget går ut, annars vad man lägger upp till nästa kast.
  const TARGETS = typeof AIM !== 'undefined' ? AIM : require('./checkout.js');
  function advice(r, darts, dbl) {
    const path = [];
    for (let k = darts; k > 0 && r > 0 && r <= 180; k--) {
      const c = TARGETS[+dbl][k - 1].charCodeAt(r) - 48;
      if (c < 0) break;
      const d = c >= 60 ? [25, c - 59] : [Math.floor(c / 3) + 1, c % 3 + 1];
      path.push(d); r -= val(d);
    }
    return path.length ? { path, left: r } : null;
  }

  // Summor som inte går att få på tre pilar.
  const impossible = n => n > 180 || [163, 166, 169, 172, 173, 175, 176, 178, 179].includes(n);

  // Resultatet i siffror, t.ex. 2–1: set om det spelades i set, annars legs.
  function score(m, s, a = m.players[0]) {
    if (!s.long) return '';
    const b = m.players.find(p => p !== a), x = (m.sets || 1) > 1 ? s.sets : s.over ? s.setLog[0] : s.legs;
    return `${x[a]}–${x[b]}`;
  }

  // Sist ger 0 poäng, varje placering uppåt ger 1 till.
  const points = (n, place) => n - place;

  // Ställning för en turnering, eller för alla matcher när cup utelämnas.
  function table(g, cup) {
    const rows = {};
    for (const p of g.players) rows[p.id] = { id: p.id, name: p.name, sp: 0, v: 0, p: 0, pts: 0, darts: 0, best: 0, out: 0, outDarts: 0, titles: 0 };
    for (const m of g.rounds) {
      if (cup !== undefined && m.cup !== cup) continue;
      const s = replay(m);
      if (!s.over) continue;
      for (const { p, place } of s.places) {
        const r = rows[p], st = s.stats[p];
        if (!r) continue;
        r.sp++; r.p += points(m.players.length, place); if (place === 1) r.v++;
        r.pts += st.pts; r.darts += st.darts;
        r.best = Math.max(r.best, st.best); r.out = Math.max(r.out, st.out);
        if (st.outDarts) r.outDarts = r.outDarts ? Math.min(r.outDarts, st.outDarts) : st.outDarts;
      }
    }
    const list = Object.values(rows).filter(r => r.sp);
    for (const r of list) r.avg = r.darts ? r.pts / r.darts * 3 : 0;
    return list.sort((a, b) => b.p - a.p || b.v - a.v || b.avg - a.avg);
  }
  const played = g => g.rounds.filter(m => m.cup === g.cup && replay(m).over).length;
  // Vinnaren när turneringens antal matcher är spelat. target 0 betyder att ingen turnering pågår.
  const champion = g => g.target && played(g) >= g.target ? table(g, g.cup)[0] || null : null;

  // Var en spelares pilar hamnat, i alla matcher. Hela kast som bara har en summa går inte att placera på tavlan.
  function hits(g, id) {
    const h = { n: 0, field: {}, sums: 0 };
    for (const m of g.rounds) {
      if (!m.players.includes(id)) continue;
      const s = replay(m);
      for (const d of [...s.log.filter(l => l.p === id).flatMap(l => l.turn), ...(s.now === id && !s.over ? s.turn : [])]) {
        if (visit(d)) { h.sums++; continue; }
        h.n++; h.field[d] = (h.field[d] || 0) + 1;
      }
    }
    return h;
  }

  // Topplistan: vinster i alla matcher. cup 0 är fria matcher, övriga nummer är turneringar som kan ge en titel.
  function toplist(g, by = 'v') {
    const all = table(g), cups = new Set(g.rounds.map(m => m.cup).filter(c => c > 0));
    for (const c of cups) {
      const w = c < g.cup ? table(g, c)[0] : champion(g);
      if (w) all.find(r => r.id === w.id).titles++;
    }
    return all.sort((a, b) => b[by] - a[by] || (by === 'v' ? b.p - a.p : b.v - a.v) || b.avg - a.avg);
  }
  return { val, label, visit, impossible, isDart, replay, score, checkout, advice, points, table, played, champion, toplist, hits };
})();
if (typeof module !== 'undefined') module.exports = Engine;
