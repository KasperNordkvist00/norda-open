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
a.deepStrictEqual(E.toplist(g).map(r => [r.id, r.v, r.titles]), [['b', 2, 0], ['c', 1, 0], ['a', 1, 1]]);
// Utgångsförslag är giltiga, och omöjliga ger null
for (const dbl of [true, false]) for (let r = 1; r <= 180; r++) for (const k of [1, 2, 3]) {
  const c = E.checkout(r, k, dbl); if (!c) continue;
  a(c.length <= k && c.reduce((x, d) => x + E.val(d), 0) === r && (!dbl || c.at(-1)[1] === 2));
}
a(E.checkout(170, 3, true) && E.checkout(180, 3, false));
for (const r of [1, 159, 162, 163, 165, 166, 168, 169, 171]) a(!E.checkout(r, 3, true));
a.strictEqual(E.checkout(40, 3, true).map(E.label).join(), 'D20');
console.log('OK');
