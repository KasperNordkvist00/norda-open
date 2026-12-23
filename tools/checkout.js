// Räknar fram js/checkout.js: vad man bör sikta på för varje poäng och antal pilar kvar.
// Pilarna sprids som en normalfördelning runt siktpunkten på en tavla med riktiga mått, med ungefär proffsprecision.
// För varje läge väljs det sikte som ger störst chans att gå ut nu, med hänsyn till vad en miss lämnar kvar.
const R = [6.35, 15.9, 99, 107, 162, 170], ORDER = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
const SIGMA = +process.env.SIGMA || 8.2, LATER = 0.5; // LATER: vad en utgång i nästa kast är värd jämfört med nu
function land(x, y) {
  const r = Math.hypot(x, y); if (r > R[5]) return [0, 1]; if (r < R[0]) return [25, 2]; if (r < R[1]) return [25, 1];
  const n = ORDER[Math.floor(((Math.atan2(x, y) * 180 / Math.PI + 369) % 360) / 18)];
  return [n, r > R[4] ? 2 : r > R[2] && r < R[3] ? 3 : 1];
}
const Z = []; { const N = 61; for (let i = 0; i < N; i++) { const z = -3.3 + 6.6 * i / (N - 1); Z.push([z, Math.exp(-z * z / 2)]); } const s = Z.reduce((a, b) => a + b[1], 0); Z.forEach(z => z[1] /= s); }
const AIMS = [];
function aim(d, r, i) {
  const a = i * Math.PI / 10, x = r * Math.sin(a), y = r * Math.cos(a), p = new Map();
  for (const [u, pu] of Z) for (const [v, pv] of Z) { const [n, m] = land(x + u * SIGMA, y + v * SIGMA), k = n * 10 + m; p.set(k, (p.get(k) || 0) + pu * pv); }
  AIMS.push({ d, p: [...p].map(([k, q]) => [Math.floor(k / 10) * (k % 10), k % 10 === 2, q]) });
}
ORDER.forEach((n, i) => { aim([n, 1], 134, i); aim([n, 2], 166, i); aim([n, 3], 103, i); });
aim([25, 2], 0, 0); aim([25, 1], 0, 0); // "25" siktar man på med samma kast som bull
// Småsaker som avgör när två vägar är i stort sett lika bra: T20/T19 och de vanliga dubblarna.
const FAV = { '20,3': .004, '19,3': .003, '18,3': .002, '20,2': .006, '16,2': .006, '8,2': .003, '18,2': .003, '12,2': .002, '10,2': .002, '20,1': .002 };
const MAX = 230;
function solve(dbl) {
  // can[k][r]: går det att gå ut på k pilar?
  const can = [new Uint8Array(MAX + 1)]; can[0][0] = 1;
  const over = (r, v, two) => r - v < 0 || (dbl && (r - v === 1 || (r === v && !two)));
  for (let k = 1; k <= 3; k++) { can[k] = new Uint8Array(MAX + 1); for (let r = 1; r <= MAX; r++) can[k][r] = AIMS.some(({ d: [n, m] }) => { const v = n * m; if (dbl && m === 2 && n !== 25 && r !== v) return false; return !over(r, v, m === 2) && (r === v || (k > 1 && can[k - 1][r - v])); }) ? 1 : 0; }
  let next = new Float64Array(MAX + 1).fill(.1), pick;
  for (let it = 0; it < 60; it++) {
    const start = new Float64Array(MAX + 1); pick = [];
    for (let r = 1; r <= MAX; r++) {
      const memo = {};
      const val = (q, k) => {
        if (k === 0) return LATER * next[q];
        const key = q * 4 + k; if (memo[key]) return memo[key][0];
        let best = [-1];
        for (const A of AIMS) {
          const [n, m] = A.d, v = n * m; if (over(q, v, m === 2)) continue;
          if (can[k][q] && !(q === v || can[k - 1][q - v])) continue; // går det att gå ut så ska förslaget gå ut
          if (dbl && m === 2 && n !== 25 && q !== v && k > 1) continue; // proffs siktar inte på en dubbel mitt i kastet
          let e = FAV[A.d] || 0;
          for (const [w, two, p] of A.p) e += p * (over(q, w, two) ? LATER * next[r] : q === w ? 1 : val(q - w, k - 1));
          if (e > best[0]) best = [e, A.d];
        }
        memo[key] = best; return best[0];
      };
      start[r] = Math.max(0, val(r, 3)); pick[r] = [];
      // Med färre pilar kvar antas kastet ha börjat här; en bust kostar ungefär lika mycket.
      for (let k = 1; k <= 3; k++) { val(r, k); pick[r][k] = memo[r * 4 + k][1]; }
    }
    let diff = 0; for (let r = 0; r <= MAX; r++) diff = Math.max(diff, Math.abs(start[r] - next[r])); next = start; if (diff < 1e-6) break;
  }
  // Bull och 25 är samma kast. Skriv 25 när den ger kortare väg ut, annars Bull.
  const len = (r, k) => { let n = 0; while (r > 0 && k > 0 && pick[r]?.[k]) { r -= pick[r][k][0] * pick[r][k][1]; k--; n++; } return r === 0 ? n : 9; };
  for (let k = 1; k <= 3; k++) for (let r = 1; r <= MAX; r++) {
    if (pick[r][k]?.[0] !== 25 || r === 50) continue;
    const a = r > 50 ? len(r - 50, k - 1) : 9, b = r > 25 ? len(r - 25, k - 1) : 9;
    pick[r][k] = [25, r === 25 || b < a || r < 50 ? 1 : 2];
  }
  return { pick, can };
}
const label = ([n, m]) => n === 25 ? (m === 2 ? 'Bull' : '25') : (m === 3 ? 'T' : m === 2 ? 'D' : '') + n;
const code = d => d ? String.fromCharCode(48 + (d[0] === 25 ? 60 : (d[0] - 1) * 3) + d[1] - 1) : ' ';
const route = (S, r, k) => { const o = []; while (k && r > 0 && S.pick[r][k]) { const d = S.pick[r][k]; o.push(label(d)); r -= d[0] * d[1]; k--; } return o.join(' ') + (r ? ` (${r} kvar)` : ''); };
if (require.main === module) {
  const D = solve(true), S = solve(false);
  if (process.argv[2]) { for (const a of process.argv.slice(2)) { const [r, k = 3] = a.split('/').map(Number); console.log(a, route(D, r, k)); } process.exit(); }
  const str = (s, k) => Array.from({ length: 181 }, (_, r) => r ? code(s.pick[r][k]) : ' ').join('');
  const T = [S, D].map(s => [1, 2, 3].map(k => str(s, k)));
  require('fs').writeFileSync(__dirname + '/../js/checkout.js', `// Skapad av tools/checkout.js. Ett tecken per poäng (0-180): första siktet. [singel out, double out][pilar kvar - 1]\nconst AIM = ${JSON.stringify(T, null, 1)};\nif (typeof module !== 'undefined') module.exports = AIM;\n`);
  console.log('sparad');
}
module.exports = { solve, route };
