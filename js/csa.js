// Connection Scan Algorithm (dopředu = nejdřívější příjezd, zpět = nejpozdější odjezd).
// Proč CSA: jednoduchý, ověřitelný, rychlý pro jedno město; RAPTOR by přinesl víc kódu bez zisku.
export const ymd = d => d.getFullYear()*10000+(d.getMonth()+1)*100+d.getDate();
export function active(s, date) {
  if (!s) return false; const k = ymd(date);
  if (s.rem?.includes(k)) return false; if (s.add?.includes(k)) return true;
  return s.start <= k && k <= s.end && s.days[(date.getDay()+6)%7] === 1;
}
// Spoje dne D (časy beze změny) + spoje dne D-1 (časy po půlnoci, posun o -86400).
export function buildConnections(trips, services, date, delays) {
  const out = [], prev = new Date(date); prev.setDate(prev.getDate()-1);
  for (const [d, off] of [[date,0],[prev,-86400]])
    for (const t of trips) {
      if (!active(services[t.svc], d)) continue;
      const dl = off === 0 && delays?.get(t.id); // realtime jen pro dnešní den
      for (let i=0;i<t.s.length-1;i++)
        out.push({f:t.s[i], t:t.s[i+1], dep:t.d[i]+off+(dl&&i>=dl.j?dl.sec:0), arr:t.a[i+1]+off+(dl&&i+1>=dl.j?dl.sec:0), k:t.id+'@'+off, r:t.r, h:t.h,
        cb:!t.p||(t.p[i]&1)>0, ca:!t.p||(t.p[i+1]&2)>0}); // nástup / výstup povolen (pickup/drop_off_type)
    }
  return out;
}
// xf: Map stop -> [[stop2, sec]] pěší přestupy z transfers.txt (relaxace po každém zlepšení času)
// Při stejném čase vyhrává varianta s méně jízdami (cnt) – jinak by remíza vybrala náhodný přestup.
export function forward(byDep, sources, minT=120, xf=new Map()) {
  const best = new Map(sources), via = new Map(), on = new Map(), cnt = new Map();
  const better = (t, x, n) => x < (best.get(t) ?? Infinity) || (x === best.get(t) && n < (cnt.get(t) ?? 0));
  const relax = (t, v) => { for (const [u,m] of xf.get(t) ?? []) { const x = best.get(t)+m, n = cnt.get(t) ?? 0;
    if (better(u, x, n)) { best.set(u, x); cnt.set(u, n); via.set(u, {...v, xfer:t, xsec:m}); } } };
  for (const [s] of sources) relax(s, null);
  for (const c of byDep) {
    let o = on.get(c.k);
    if (!o && c.cb) { const b = best.get(c.f);
      if (b !== undefined && c.dep >= b + (via.get(c.f) && !via.get(c.f).xfer ? minT : 0)) { o = {c, n:(cnt.get(c.f) ?? 0)+1}; on.set(c.k, o); } }
    if (o && c.ca && better(c.t, c.arr, o.n)) { best.set(c.t, c.arr); cnt.set(c.t, o.n); const v={c, board:o.c}; via.set(c.t, v); relax(c.t, v); }
  }
  return {best, via};
}
export function backward(byArrDesc, targets, minT=120, xr=new Map()) {
  const late = new Map(targets), via = new Map(), on = new Map(), cnt = new Map();
  const better = (t, x, n) => x > (late.get(t) ?? -Infinity) || (x === late.get(t) && n < (cnt.get(t) ?? 0));
  const relax = (t, v) => { for (const [u,m] of xr.get(t) ?? []) { const x = late.get(t)-m, n = cnt.get(t) ?? 0;
    if (better(u, x, n)) { late.set(u, x); cnt.set(u, n); via.set(u, {...v, xfer:t, xsec:m}); } } };
  for (const [s] of targets) relax(s, null);
  for (const c of byArrDesc) {
    let o = on.get(c.k);
    if (!o && c.ca) { const l = late.get(c.t);
      if (l !== undefined && c.arr <= l - (via.get(c.t) && !via.get(c.t).xfer ? minT : 0)) { o = {c, n:(cnt.get(c.t) ?? 0)+1}; on.set(c.k, o); } }
    if (o && c.cb && better(c.f, c.dep, o.n)) { late.set(c.f, c.dep); cnt.set(c.f, o.n); const v={c, alight:o.c}; via.set(c.f, v); relax(c.f, v); }
  }
  return {late, via};
}
export function legsForward(via, stop) { // úseky v pořadí; {walk:true} = pěší přestup
  const legs = []; let s = stop;
  for (let g=0; g<20 && via.has(s); g++) { const v = via.get(s);
    if (v.xfer !== undefined) legs.unshift({walk:true,from:v.xfer,to:s,sec:v.xsec});
    if (!v.c) break;
    legs.unshift({r:v.c.r,h:v.c.h,from:v.board.f,to:v.c.t,dep:v.board.dep,arr:v.c.arr}); s = v.board.f; }
  return legs;
}
export function legsBackward(via, stop) {
  const legs = []; let s = stop;
  for (let g=0; g<20 && via.has(s); g++) { const v = via.get(s);
    if (v.xfer !== undefined) legs.push({walk:true,from:s,to:v.xfer,sec:v.xsec});
    if (!v.c) break;
    legs.push({r:v.c.r,h:v.c.h,from:v.c.f,to:v.alight.t,dep:v.c.dep,arr:v.alight.arr}); s = v.alight.t; }
  return legs;
}
