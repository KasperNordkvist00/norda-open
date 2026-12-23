const E = require('../js/engine.js'), a = require('assert');
const M = (kind, players, darts, set, x) => ({ kind, players, darts, set: { start: 301, double: true, legs: 1, ...set }, ...x });
const T20 = [20, 3], z = [0, 1];
// 301: 180 + (T20 T7 D20 = 121)
let s = E.replay(M('serie', ['a', 'b'], [T20, T20, T20, z, z, z, T20, [7, 3], [20, 2]]));
a(s.over && s.winner === 'a' && s.stats.a.out === 121 && s.stats.a.bestLeg === 6);
// Double out: enkel träff till noll, eller 1 kvar, är bust. Singel out: går ut.
s = E.replay(M('serie', ['a', 'b'], [[20, 1]], { start: 20 })); a(!s.over && s.last.bust && s.rem.a === 20 && s.now === 'b');
s = E.replay(M('serie', ['a', 'b'], [[19, 1]], { start: 20 })); a(s.last.bust);
s = E.replay(M('serie', ['a', 'b'], [[19, 1], [1, 1]], { start: 20, double: false })); a(s.over && s.winner === 'a');
s = E.replay(M('serie', ['a', 'b'], [[25, 2]], { start: 50 })); a(s.over);
s = E.replay(M('serie', ['a', 'b'], [T20], { start: 40, double: false })); a(s.last.bust && s.stats.a.pts === 0);
// Bust mitt i ett besök återställer hela besöket
s = E.replay(M('serie', ['a', 'b'], [[20, 1], T20], { start: 41 })); a(s.rem.a === 41 && s.now === 'b');
// Först till 2 leg, startaren växlar
s = E.replay(M('serie', ['a', 'b'], [[20, 2]], { start: 40, legs: 2 })); a(!s.over && s.legs.a === 1 && s.now === 'b' && s.rem.a === 40);
// Omgång med tre: spelar vidare till en är kvar
s = E.replay(M('omgang', ['a', 'b', 'c'], [z, z, z, [20, 2]], { start: 40 })); a(!s.over && s.now === 'c');
s = E.replay(M('omgang', ['a', 'b', 'c'], [z, z, z, [20, 2], z, z, z, [20, 2]], { start: 40 }));
a.deepStrictEqual(s.places.map(x => x.p + x.place), ['b1', 'a2', 'c3']);
s = E.replay(M('omgang', ['a', 'b', 'c'], [[20, 2]], { start: 40 }, { ended: true })); a.deepStrictEqual(s.places.map(x => x.place), [1, 2, 2]);
// Utgångsförslag är giltiga, och omöjliga ger null
for (const dbl of [true, false]) for (let r = 1; r <= 180; r++) for (const k of [1, 2, 3]) {
  const c = E.checkout(r, k, dbl); if (!c) continue;
  a(c.length <= k && c.reduce((x, d) => x + E.val(d), 0) === r && (!dbl || c.at(-1)[1] === 2));
}
a(E.checkout(170, 3, true) && E.checkout(180, 3, false));
for (const r of [1, 159, 162, 163, 165, 166, 168, 169, 171]) a(!E.checkout(r, 3, true));
a.strictEqual(E.checkout(40, 3, true).map(E.label).join(), 'D20');
// Schema: alla par exakt en gång
for (let n = 2; n < 10; n++) {
  const p = E.pairs([...Array(n).keys()].map(String));
  a.strictEqual(new Set(p.map(x => [...x].sort().join())).size, n * (n - 1) / 2); a.strictEqual(p.length, n * (n - 1) / 2);
}
// Sen spelare: spelade matcher ligger kvar
const t = { set: { format: 'serie', final: true }, players: 'abc'.split('').map(id => ({ id, name: id })), matches: [] };
t.matches = E.schedule(t); a(t.matches.length === 3);
for (const m of t.matches) { m.set = { start: 40, double: true, legs: 1 }; m.darts = [[20, 2]]; }
a(E.status(t).needFinal && E.table(t).reduce((x, r) => x + r.p, 0) === 6);
t.players.push({ id: 'd', name: 'd' }); t.matches = E.schedule(t); a(t.matches.length === 6 && !E.status(t).serieDone);
console.log('OK');
