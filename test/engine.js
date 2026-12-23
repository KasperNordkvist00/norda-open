const E = require('../js/engine.js'), a = require('assert');
const T20 = [20, 3], z = [0, 1];
const M = (players, darts, set, x) => ({ players, darts, start: 301, double: true, ...set, ...x });
let s = E.replay(M(['a', 'b'], [T20, T20, T20, z, z, z, T20, [7, 3], [20, 2]]));
a(s.over && s.winner === 'a' && s.stats.a.out === 121 && s.stats.a.outDarts === 6);
s = E.replay(M(['a', 'b'], [[20, 1]], { start: 20 })); a(!s.over && s.last.bust && s.rem.a === 20 && s.now === 'b');
s = E.replay(M(['a', 'b'], [[19, 1]], { start: 20 })); a(s.last.bust);
s = E.replay(M(['a', 'b'], [[19, 1], [1, 1]], { start: 20, double: false })); a(s.over && s.winner === 'a');
s = E.replay(M(['a', 'b'], [[25, 2]], { start: 50 })); a(s.over);
s = E.replay(M(['a', 'b'], [T20], { start: 40, double: false })); a(s.last.bust && s.stats.a.pts === 0);
s = E.replay(M(['a', 'b'], [[20, 1], T20], { start: 41 })); a(s.rem.a === 41 && s.now === 'b');
s = E.replay(M(['a', 'b', 'c'], [z, z, z, [20, 2]], { start: 40 })); a(!s.over && s.now === 'c');
s = E.replay(M(['a', 'b', 'c'], [z, z, z, [20, 2], z, z, z, [20, 2]], { start: 40 }));
a.deepStrictEqual(s.places.map(x => x.p + x.place), ['b1', 'a2', 'c3']);
s = E.replay(M(['a', 'b', 'c'], [[20, 2]], { start: 40 }, { ended: true })); a.deepStrictEqual(s.places.map(x => x.place), [1, 2, 2]);
s = E.replay(M(['a', 'b'], [z], {}, { ended: true })); a(!s.over);
for (const d of [[21, 1], [25, 3], [0, 2], ['<b>', 1], [20], null, [1.5, 1]]) a(!E.isDart(d));
// Hela kast: 60+60+60 på en gång, bust, och utgång på två pilar
s = E.replay(M(['a', 'b'], [[180, 0], [60, 0], [121, -3]])); a(s.over && s.winner === 'a' && s.stats.a.darts === 6 && s.stats.a.out === 121);
s = E.replay(M(['a', 'b'], [[60, 0]], { start: 40 })); a(s.last.bust && s.rem.a === 40 && s.now === 'b' && s.lastBy.a.bust);
s = E.replay(M(['a', 'b'], [[40, -2]], { start: 40 })); a(s.over && s.stats.a.outDarts === 2);
a(E.isDart([180, 0]) && E.isDart([40, -2]) && !E.isDart([181, 0]) && !E.isDart([40, -4]) && E.impossible(179) && !E.impossible(177));
for (let v = 0; v <= 180; v++) { const F = [0]; for (let i = 1; i <= 20; i++) F.push(i, 2 * i, 3 * i); F.push(25, 50); a.strictEqual(E.impossible(v), !F.some(x => F.some(y => F.includes(v - x - y)))); }
// Turnering på två rundor, sedan en ny. Topplistan räknar alla.
const R = (cup, nr, players) => ({ cup, nr, ...M(players, [[20, 2]], { start: 40 }, { ended: true }) });
const g = { cup: 1, target: 2, players: 'abc'.split('').map(id => ({ id, name: id })), rounds: [R(1, 1, ['a', 'b', 'c'])] };
a(!E.champion(g) && E.table(g, 1)[0].p === 2);
g.rounds.push(R(1, 2, ['b', 'a'])); a(E.champion(g).id === 'a');
a(E.toplist(g).find(r => r.id === 'a').titles === 1);
g.cup = 2; g.rounds.push(R(2, 1, ['b', 'a'])); a(!E.champion(g) && E.table(g, 2).length === 2);
// Fria matcher räknas i topplistan men inte i turneringen, och ger ingen titel.
g.rounds.push(R(0, 1, ['c', 'a']));
a(E.table(g, 2).length === 2 && E.table(g, 0).length === 2);
a.deepStrictEqual(E.toplist(g).map(r => [r.id, r.v, r.titles]), [['b', 2, 0], ['a', 1, 1], ['c', 1, 0]]);
// Utgångsförslag är giltiga, och omöjliga ger null
for (const dbl of [true, false]) for (let r = 1; r <= 180; r++) for (const k of [1, 2, 3]) {
  const c = E.checkout(r, k, dbl); if (!c) continue;
  a(c.length <= k && c.reduce((x, d) => x + E.val(d), 0) === r && (!dbl || c.at(-1)[1] === 2));
}
a(E.checkout(170, 3, true) && E.checkout(180, 3, false));
for (const r of [1, 159, 162, 163, 165, 166, 168, 169, 171]) a(!E.checkout(r, 3, true));
a.strictEqual(E.checkout(40, 3, true).map(E.label).join(), 'D20');
// Råden: går det att gå ut så går förslaget ut, med rätt sista pil. Annars läggs ett tal upp som går att gå ut på.
const adv = (r, k, d = true) => { const a = E.advice(r, k, d); return a && a.path.map(E.label).join(' ') + (a.left ? ' >' + a.left : ''); };
for (const dbl of [true, false]) for (let r = 1; r <= 180; r++) for (const k of [1, 2, 3]) {
  if (dbl && r === 1) continue;
  const p = E.advice(r, k, dbl), can = E.checkout(r, k, dbl);
  a(p && p.path.length <= k && p.path.reduce((x, d) => x + E.val(d), 0) + p.left === r, `${r}/${k}`);
  a.strictEqual(p.left === 0, !!can, `${r}/${k}/${dbl}`);
  if (dbl && !p.left) a(p.path.at(-1)[1] === 2);
  if (dbl) a(p.left !== 1);
}
for (const [r, w] of Object.entries({ 170: 'T20 T20 Bull', 167: 'T20 T19 Bull', 161: 'T20 T17 Bull', 160: 'T20 T20 D20', 141: 'T20 T19 D12', 135: 'Bull T15 D20', 121: 'T20 T11 D14', 120: 'T20 20 D20', 100: 'T20 D20', 97: 'T19 D20', 81: 'T19 D12', 60: '20 D20', 40: 'D20', 32: 'D16' })) a.strictEqual(adv(+r, 3), w);
a.strictEqual(adv(118, 2), 'T20 18 >40');
// Träffbilden: rätt spelare får rätt pilar, summor räknas för sig
const hg = { players: [], rounds: [M(['a', 'b'], [T20, T20, [5, 1], [1, 1], z, [25, 2], [60, 0], [19, 3]])] };
a.deepStrictEqual(E.hits(hg, 'a'), { n: 3, field: { '20,3': 2, '5,1': 1 }, sums: 1 });
a.deepStrictEqual(E.hits(hg, 'b'), { n: 4, field: { '1,1': 1, '0,1': 1, '25,2': 1, '19,3': 1 }, sums: 0 });
// Bäst av 3 set, bäst av 3 legs. 40 ut på D20: ett leg är en pil.
const L = (...w) => { const p = ['a', 'b'], d = []; for (const x of w) { for (let g = 0; ; g++) { const r = E.replay(lm(d)); if (r.now === x) { d.push([20, 2]); break; } d.push(z, z, z); } } return d; };
const lm = (darts, o) => ({ players: ['a', 'b'], darts, start: 40, double: true, sets: 3, legs: 3, ...o });
s = E.replay(lm(L('a'))); a(s.legs.a === 1 && s.now === 'b' && s.rem.a === 40 && !s.over && s.last.leg && !s.last.set);
s = E.replay(lm(L('a', 'a'))); a(s.sets.a === 1 && s.legs.a === 0 && s.now === 'b' && s.last.set, 'set 2 börjar av b');
s = E.replay(lm(L('a', 'b', 'b'))); a(s.sets.b === 1 && s.now === 'b' && s.setLog[0].a === 1);
s = E.replay(lm(L('a', 'a', 'b', 'b', 'a', 'b', 'a'))); a(s.over && s.winner === 'a' && E.score(lm([]), s, 'a') === '2–1' && s.setLog.length === 3 && s.places[1].p === 'b' && s.places[1].place === 2);
a(s.stats.a.outDarts <= 4 && s.stats.a.out === 40);
s = E.replay(lm(L('b', 'b', 'b', 'b'))); a(s.over && s.winner === 'b' && s.sets.b === 2 && s.sets.a === 0);
{ const o = { sets: 1 }; let d = []; for (const x of ['a', 'b', 'a']) { while (E.replay(lm(d, o)).now !== x) d.push(z, z, z); d.push([20, 2]); } s = E.replay(lm(d, o)); a(s.over && E.score(lm(d, o), s, 'a') === '2–1'); }
{ const g2 = { cup: 1, target: 0, players: [{ id: 'a', name: 'a' }, { id: 'b', name: 'b' }], rounds: [{ cup: 0, ...lm(L('a', 'a', 'a', 'a')) }] }; const q = E.toplist(g2); a(q[0].id === 'a' && q[0].v === 1 && q[0].p === 1 && q[1].sp === 1); }
console.log('OK');
