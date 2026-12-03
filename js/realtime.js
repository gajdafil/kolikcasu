// GTFS-RT: ruční dekodér protobufu (jen pole, která feed KORDIS skutečně obsahuje: VehiclePosition).
// Feed NEOBSAHUJE TripUpdate, tedy zpoždění se ODHADUJE z polohy vozidla vůči jízdnímu řádu.
const td = new TextDecoder();
function* fields(b, s=0, e=b.length) { let p=s;
  const vi = () => { let r=0,m=1; while(true){ const x=b[p++]; r+=(x&127)*m; if(x<128) return r; m*=128; } };
  while (p<e) { const k=vi(), f=Math.floor(k/8), w=k&7;
    if (w===0) yield [f,vi()]; else if (w===2) { const l=vi(); yield [f,b.subarray(p,p+l)]; p+=l; }
    else if (w===5) { yield [f,null]; p+=4; } else if (w===1) { yield [f,null]; p+=8; } else return; } }
export function decode(buf) {
  const b = new Uint8Array(buf), out = {timestamp:0, vehicles:[], alerts:0};
  for (const [f,v] of fields(b)) {
    if (f===1) for (const [g,x] of fields(v)) { if (g===3) out.timestamp = x; }
    else if (f===2) for (const [g,x] of fields(v)) {
      if (g===5) out.alerts++;
      if (g===4) { const o = {status:2};
        for (const [h,y] of fields(x)) { if (h===1) for (const [i,z] of fields(y)) { if (i===1) o.trip = td.decode(z); }
          else if (h===7) o.stop = td.decode(y); else if (h===4) o.status = y; else if (h===5) o.ts = y; }
        if (o.trip && o.stop && o.ts) out.vehicles.push(o); } } }
  return out;
}
const norm = s => s.replace(/^U0*(\d+)Z0*(\d+)$/, 'U$1Z$2'); // U01233Z01 → U1233Z1
/** Odhad zpoždění: STOPPED_AT → dep − plán; jinak dolní odhad (vozidlo ještě nedorazilo na další zastávku). */
export function estimateDelays(data, feed, midnightUnix /* půlnoc dnešního dne, Europe/Prague */) {
  const idx = new Map(data.stops.map((s,i)=>[s.id,i])), tr = new Map(data.trips.map(t=>[t.id,t]));
  const out = new Map();
  for (const v of feed.vehicles) { if (feed.timestamp - v.ts > 300) continue; // zastaralá poloha (GPS starší 5 min) → neodhaduj
    const t = tr.get(v.trip), si = idx.get(norm(v.stop)); if (!t || si===undefined) continue;
    const j = t.s.indexOf(si); if (j<0) continue; const sched = v.status===1 ? t.d[j] : t.a[j];
    let best = null;
    for (const off of [0,86400]) { const x = v.ts - (midnightUnix - off) - sched; if (best===null || Math.abs(x)<Math.abs(best)) best = x; }
    if (Math.abs(best) > 3600) continue; // nesedí (jiný den/ŠPATNÉ přiřazení) → ignoruj
    out.set(t.id, {j, sec: Math.max(0, Math.round(best)), exact: v.status===1}); }
  return out;
}
export const localMidnightUnix = (d=new Date()) => { const m=new Date(d); m.setHours(0,0,0,0); return Math.floor(m/1000); };
