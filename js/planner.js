import {buildConnections, forward, backward, legsForward, legsBackward} from './csa.js';
const R = 6371000, rad = x => x*Math.PI/180;
export function dist(a, b) { const dl=rad(b.lat-a.lat), dn=rad(b.lon-a.lon);
  const h=Math.sin(dl/2)**2+Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(dn/2)**2; return 2*R*Math.asin(Math.sqrt(h)); }
// POZOR: pěší čas = vzdušná čára × 1,3 (odhad), ne skutečná pěší síť. Viz README.
export const walkSec = (a, b, kmh) => Math.round(dist(a,b)*1.3/(kmh/3.6));
function near(p, stops, o) { const m = new Map();
  stops.forEach((s,i) => { if (dist(p,s)*1.3 <= o.maxWalk) m.set(i, walkSec(p,s,o.speed)+o.walkBuffer); }); return m; }
function prep(d) { if (d.xf || !d.transfers) return; d.xf=new Map(); d.xr=new Map();
  for (const [a,b,m] of d.transfers) { (d.xf.get(a)??d.xf.set(a,[]).get(a)).push([b,m]); (d.xr.get(b)??d.xr.set(b,[]).get(b)).push([a,m]); } }
/** places: [{name,lat,lon,minStay(s),time(s od půlnoci; první=nejdřív odchod, poslední=nejpozdější příjezd)}] */
export function plan(data, date, places, o) {
  prep(data);
  const conns = buildConnections(data.trips, data.services, date, o.delays);
  const byDep = [...conns].sort((a,b)=>a.dep-b.dep), byArr = [...conns].sort((a,b)=>b.arr-a.arr);
  const n = places.length, arrive = [places[0].time], legs = [], latestDep = [], backLegs = [];
  let t = places[0].time;
  for (let i=0;i<n-1;i++) {
    const src = new Map([...near(places[i],data.stops,o)].map(([s,w])=>[s,t+w]));
    const {best, via} = forward(byDep, src, o.minTransfer, data.xf);
    let arr = Infinity, at = null;
    for (const [s,w] of near(places[i+1],data.stops,o)) { const b=best.get(s); if (b!==undefined && b+w<arr){arr=b+w;at=s;} }
    const direct = t + walkSec(places[i],places[i+1],o.speed);
    if (direct <= arr && dist(places[i],places[i+1])*1.3 <= o.maxWalk*3) { arr = direct; const L=[]; L.walkOnly=direct-t; legs.push(L); }
    else if (at === null) return {ok:false, why:`Úsek ${i+1} (${places[i].name}→${places[i+1].name}): žádné spojení v dosahu.`};
    else { const L=legsForward(via, at); L.walkIn=walkSec(places[i],data.stops[L[0].from],o.speed); L.walkOut=walkSec(data.stops[L.at(-1).to],places[i+1],o.speed); legs.push(L); }
    arrive[i+1] = arr; t = arr + (i+1<n-1 ? places[i+1].minStay : 0);
  }
  let d = places[n-1].time - o.buffer;
  for (let i=n-1;i>=1;i--) {
    const tg = new Map([...near(places[i],data.stops,o)].map(([s,w])=>[s,d-w]));
    const {late, via} = backward(byArr, tg, o.minTransfer, data.xr);
    let dep = -Infinity, at = null;
    for (const [s,w] of near(places[i-1],data.stops,o)) { const l=late.get(s); if (l!==undefined && l-w>dep){dep=l-w;at=s;} }
    const walkOnly = d - walkSec(places[i-1],places[i],o.speed);
    if (walkOnly >= dep && dist(places[i-1],places[i])*1.3 <= o.maxWalk*3) { dep = walkOnly; const L=[]; L.walkOnly=d-walkOnly; backLegs[i-1]=L; }
    else if (at === null) return {ok:false, why:`Z ${places[i-1].name} se do ${places[i].name} nedá dojet včas.`};
    else { const L=legsBackward(via, at); L.walkIn=walkSec(places[i-1],data.stops[L[0].from],o.speed); L.walkOut=walkSec(data.stops[L.at(-1).to],places[i],o.speed); backLegs[i-1]=L; }
    latestDep[i-1] = dep; d = dep - (i-1>0 ? places[i-1].minStay : 0);
  }
  const stays = [];
  for (let i=1;i<n-1;i++) stays[i] = latestDep[i]-arrive[i]; // max. pobyt na i (ostatní pobyty minimální)
  const ok = arrive[n-1] <= places[n-1].time - o.buffer && stays.every((s,i)=>i===0||s>=places[i].minStay);
  return {ok, arrive, latestDep, stays, legs, backLegs, why: ok?'':'Do cíle se včas nedostanete (nebo na mezilehlém místě nezbývá minimální doba pobytu).'};
}
