// Stáhne GTFS KORDIS JMK a vyrobí data/brno.json (jen zastávky v Brně). Spouští GitHub Action (CORS řeší server-side).
// Použití: npm i fflate && node tools/build-data.mjs [cesta/k/gtfs.zip]
import {unzipSync, strFromU8} from 'fflate'; import fs from 'node:fs';
const URL_ = 'https://kordis-jmk.cz/gtfs/gtfs.zip';
const buf = process.argv[2] ? fs.readFileSync(process.argv[2]) : Buffer.from(await (await fetch(URL_)).arrayBuffer());
const z = unzipSync(new Uint8Array(buf));
function csv(name) { const f = z[name]; if (!f) return [];
  const L = strFromU8(f).replace(/^\uFEFF/,'').split(/\r?\n/).filter(Boolean);
  const split = l => { const o=[]; let c='',q=false; for (const ch of l) { if (ch==='"') q=!q; else if (ch===','&&!q){o.push(c);c='';} else c+=ch; } o.push(c); return o; };
  const h = split(L[0]); return L.slice(1).map(l => Object.fromEntries(split(l).map((v,i)=>[h[i],v]))); }
const sec = t => { const [h,m,s]=t.split(':').map(Number); return h*3600+m*60+s; };
const inBrno = s => +s.stop_lat>49.10 && +s.stop_lat<49.30 && +s.stop_lon>16.40 && +s.stop_lon<16.80;
const stops=[], sidx=new Map();
for (const s of csv('stops.txt')) if (inBrno(s)) { sidx.set(s.stop_id, stops.length); stops.push({id:s.stop_id,name:s.stop_name,lat:+s.stop_lat,lon:+s.stop_lon}); }
const routes = new Map(csv('routes.txt').map(r=>[r.route_id, r.route_short_name||r.route_long_name]));
const tripInfo = new Map(csv('trips.txt').map(t=>[t.trip_id,t]));
const st = new Map();
for (const r of csv('stop_times.txt')) { if (!sidx.has(r.stop_id)) continue;
  (st.get(r.trip_id) ?? st.set(r.trip_id,[]).get(r.trip_id)).push({q:+r.stop_sequence,s:sidx.get(r.stop_id),a:sec(r.arrival_time),d:sec(r.departure_time)}); }
const trips=[];
for (const [id,a] of st) { if (a.length<2) continue; a.sort((x,y)=>x.q-y.q); const t=tripInfo.get(id);
  trips.push({id,r:routes.get(t.route_id),h:t.trip_headsign,svc:t.service_id,s:a.map(x=>x.s),a:a.map(x=>x.a),d:a.map(x=>x.d)}); }
const services={};
for (const c of csv('calendar.txt')) services[c.service_id]={start:+c.start_date,end:+c.end_date,days:['monday','tuesday','wednesday','thursday','friday','saturday','sunday'].map(d=>+c[d]),add:[],rem:[]};
for (const c of csv('calendar_dates.txt')) { const s=(services[c.service_id] ??= {start:0,end:0,days:[0,0,0,0,0,0,0],add:[],rem:[]}); (c.exception_type==='1'?s.add:s.rem).push(+c.date); }
fs.mkdirSync('data',{recursive:true});
fs.writeFileSync('data/brno.json', JSON.stringify({built:new Date().toISOString(),stops,trips,services}));
console.log(stops.length,'zastávek,',trips.length,'spojů');
