// Connection Scan Algorithm (dopředu = nejdřívější příjezd, zpět = nejpozdější odjezd).
// Proč CSA: jednoduchý, ověřitelný, rychlý pro jedno město; RAPTOR by přinesl víc kódu bez zisku.
export const ymd = d => d.getFullYear()*10000+(d.getMonth()+1)*100+d.getDate();
export function active(s, date) {
  if (!s) return false; const k = ymd(date);
  if (s.rem?.includes(k)) return false; if (s.add?.includes(k)) return true;
  return s.start <= k && k <= s.end && s.days[(date.getDay()+6)%7] === 1;
}
// Spoje dne D (časy beze změny) + spoje dne D-1 (časy po půlnoci, posun o -86400).
export function buildConnections(trips, services, date) {
  const out = [], prev = new Date(date); prev.setDate(prev.getDate()-1);
  for (const [d, off] of [[date,0],[prev,-86400]])
    for (const t of trips) {
      if (!active(services[t.svc], d)) continue;
      for (let i=0;i<t.s.length-1;i++)
        out.push({f:t.s[i], t:t.s[i+1], dep:t.d[i]+off, arr:t.a[i+1]+off, k:t.id+'@'+off, r:t.r, h:t.h});
    }
  return out;
}
export function forward(byDep, sources, minT=120) {
  const best = new Map(sources), via = new Map(), on = new Map();
  for (const c of byDep) {
    let ok = on.has(c.k);
    if (!ok) { const b = best.get(c.f);
      if (b !== undefined && c.dep >= b + (via.has(c.f) ? minT : 0)) { ok = true; on.set(c.k, c); } }
    if (ok && c.arr < (best.get(c.t) ?? Infinity)) { best.set(c.t, c.arr); via.set(c.t, {c, board:on.get(c.k)}); }
  }
  return {best, via};
}
export function backward(byArrDesc, targets, minT=120) {
  const late = new Map(targets), via = new Map(), on = new Map();
  for (const c of byArrDesc) {
    let ok = on.has(c.k);
    if (!ok) { const l = late.get(c.t);
      if (l !== undefined && c.arr <= l - (via.has(c.t) ? minT : 0)) { ok = true; on.set(c.k, c); } }
    if (ok && c.dep > (late.get(c.f) ?? -Infinity)) { late.set(c.f, c.dep); via.set(c.f, {c, alight:on.get(c.k)}); }
  }
  return {late, via};
}
export function legsForward(via, stop) {
  const legs = []; let s = stop;
  for (let g=0; g<20 && via.has(s); g++) { const {c, board} = via.get(s);
    legs.unshift({r:c.r,h:c.h,from:board.f,to:c.t,dep:board.dep,arr:c.arr}); s = board.f; }
  return legs;
}
export function legsBackward(via, stop) {
  const legs = []; let s = stop;
  for (let g=0; g<20 && via.has(s); g++) { const {c, alight} = via.get(s);
    legs.push({r:c.r,h:c.h,from:c.f,to:alight.t,dep:c.dep,arr:alight.arr}); s = alight.t; }
  return legs;
}
