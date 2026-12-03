import {plan} from './planner.js';
import {RT_URL} from './config.js';
import {decode, estimateDelays, localMidnightUnix} from './realtime.js';
const $ = s => document.querySelector(s), LS = 'kcm.v1';
let data = null, places = JSON.parse(localStorage.getItem(LS) || 'null') ||
  [{label:'Práce',time:'16:00',minStay:0},{label:'Domov',minStay:20},{label:'Divadlo',time:'19:00',minStay:0}];
$('#date').valueAsDate = new Date();
const hms = s => { s=Math.round(s); const d=s>=86400?' (+1 d)':''; s=((s%86400)+86400)%86400; return `${String(Math.floor(s/3600)).padStart(2,'0')}:${String(Math.floor(s%3600/60)).padStart(2,'0')}${d}`; };
const dur = s => { const m=Math.round(s/60); return m>=60 ? `${Math.floor(m/60)} h ${m%60} min` : `${m} min`; };
const tsec = v => { const [h,m]=v.split(':').map(Number); return h*3600+m*60; };
function save() { localStorage.setItem(LS, JSON.stringify(places.map(({label,time,minStay,lat,lon,addr})=>({label,time,minStay,lat,lon,addr})))); }
function render() {
  $('#places').innerHTML = places.map((p,i)=>`<div class="place"><b>${String.fromCharCode(65+i)}</b>
   <div><input data-i="${i}" data-f="label" placeholder="Název" value="${p.label||''}" style="width:26%"> <input data-i="${i}" data-f="addr" list="dl${i}" placeholder="Adresa v Brně" value="${p.addr||''}" style="width:50%"><button type="button" class="pin" data-pick="${i}" title="Vybrat na mapě">📍</button><datalist id="dl${i}"></datalist></div>
   ${i===0||i===places.length-1 ? `<input type="time" data-i="${i}" data-f="time" value="${p.time||''}" title="${i?'nejpozději v cíli':'nejdřív odchod'}">` : `<input type="number" data-i="${i}" data-f="minStay" value="${p.minStay||0}" min="0" title="min. pobyt (min)">`}
   ${places.length>2&&i&&i<places.length-1?`<button data-del="${i}">×</button>`:'<span></span>'}</div>`).join('');
}
let timer;
$('#places').addEventListener('input', e => { const i=+e.target.dataset.i, f=e.target.dataset.f; if (f==null) return;
  places[i][f] = e.target.value; if (f==='addr') { places[i].lat=places[i].lon=undefined; clearTimeout(timer); timer=setTimeout(()=>suggest(i),900); } save(); });
$('#places').addEventListener('click', e => { if (e.target.dataset.pick != null) return openMap(+e.target.dataset.pick); if (e.target.dataset.del) { places.splice(+e.target.dataset.del,1); save(); render(); } });
$('#add').onclick = () => { places.splice(places.length-1,0,{label:'',minStay:0}); render(); };
async function geocode(q) { // Nominatim: max 1 dotaz/s, jen Brno (viewbox + bounded)
  const u = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&accept-language=cs&countrycodes=cz&viewbox=16.40,49.30,16.80,49.10&bounded=1&q=${encodeURIComponent(q)}`;
  const r = await fetch(u); if (!r.ok) throw new Error('Geokódování nedostupné'); return r.json(); }
async function suggest(i) { try { const q=places[i].addr; if (!q||q.length<3) return;
  const res = await geocode(q); places[i]._res = res; $(`#dl${i}`).innerHTML = res.map(r=>`<option value="${r.display_name}">`).join('');
  const m = res.find(r=>r.display_name===q); if (m) { places[i].lat=+m.lat; places[i].lon=+m.lon; save(); } } catch(e){ $('#msg').textContent=e.message; } }
async function load() { try { const r = await fetch('data/brno.json'); if (!r.ok) throw 0; data = await r.json();
  $('#built').textContent = 'Jízdní řády: '+data.built.slice(0,10); } catch { $('#msg').textContent='Data jízdních řádů (data/brno.json) nejsou k dispozici. Spusťte GitHub Action „update-gtfs“ (viz README).'; } }
$('#go').onclick = async () => { const msg=$('#msg'); msg.textContent=''; $('#out').innerHTML='';
  try {
    if (!data) throw new Error('Chybí data jízdních řádů.');
    for (let i=0;i<places.length;i++) { const p=places[i];
      if (p.lat==null && p.addr) { const res = await geocode(p.addr); if (!res.length) throw new Error(`Adresa „${p.addr}“ nenalezena.`); if (res.length>1 && !res.some(r=>r.display_name===p.addr)) throw new Error(`Adresa „${p.addr}“ je nejednoznačná – vyberte z nabídky.`); p.lat=+res[0].lat; p.lon=+res[0].lon; await new Promise(r=>setTimeout(r,1100)); }
      if (p.lat==null) throw new Error(`Zadejte adresu místa ${String.fromCharCode(65+i)}.`); }
    if (!places[0].time || !places.at(-1).time) throw new Error('Zadejte čas odchodu (A) a požadovaný příjezd (poslední místo).');
    const d = new Date($('#date').value+'T00:00'); if (isNaN(d)) throw new Error('Neplatné datum.');
    const P = places.map((p,i)=>({name:p.label||String.fromCharCode(65+i),lat:p.lat,lon:p.lon,minStay:(+p.minStay||0)*60,time:(i===0||i===places.length-1)?tsec(p.time):0}));
    const o = {speed:+$('#speed').value,maxWalk:+$('#maxWalk').value,walkBuffer:+$('#wb').value*60,buffer:+$('#buffer').value*60,minTransfer:+$('#minT').value*60};
    let rtNote='';
    if ($('#rt').checked) { try { const r=await fetch(RT_URL,{cache:'no-store'}); if(!r.ok) throw 0; const feed=decode(await r.arrayBuffer());
        const now=new Date(); if (d.toDateString()!==now.toDateString()) throw new Error('Aktuální provoz lze použít jen pro dnešek.');
        o.delays=estimateDelays(data,feed,localMidnightUnix(now));
        rtNote=`Aktuální provoz: ${o.delays.size} spojů s odhadem, stáří dat ${Math.round(Date.now()/1000-feed.timestamp)} s. Zpoždění je ODHAD z polohy vozidla, ne oficiální údaj; spoje bez vozidla jedou podle jízdního řádu.`;
      } catch(e) { rtNote='Aktuální data se nepodařilo načíst'+(e.message?`: ${e.message}`:' (pravděpodobně CORS, viz README)')+'. Zobrazen je jízdní řád.'; } }
    show(plan(data,d,P,o),P); save(); $('#out').insertAdjacentHTML('afterbegin',`<p><small>${rtNote||'Pouze jízdní řád (bez aktuálního provozu).'}</small></p>`);
  } catch(e){ msg.textContent=e.message; } };
const mins = s => s<30 ? '<1' : Math.round(s/60), nm = i => data.stops[i].name;
const leg = l => l.walk ? `🚶 přestup pěšky ${mins(l.sec)} min: ${nm(l.from)} → ${nm(l.to)}`
  : `<b>${l.r}</b> → ${l.h||''}: ${nm(l.from)} ${hms(l.dep)} → ${nm(l.to)} ${hms(l.arr)}`;
const route = L => !L.length ? `🚶 pěšky ${mins(L.walkOnly)} min`
  : [`🚶 ${mins(L.walkIn)} min pěšky na zastávku ${nm(L[0].from)}`, ...L.map(leg), `🚶 ${mins(L.walkOut)} min pěšky z ${nm(L.at(-1).to)}`].join('<br>');
function show(r,P) { if (!r.ok) { $('#out').innerHTML=`<div class="warn"><b>Nelze stihnout.</b> ${r.why}</div>`; return; }
  let h=''; for (let i=1;i<P.length-1;i++) h+=`<div class="card big"><div>KOLIK ČASU MÁM — ${P[i].name.toUpperCase()}?</div><div class="n">${dur(r.stays[i])}</div><div>příchod ${hms(r.arrive[i])} · nejpozdější odchod ${hms(r.latestDep[i])}</div></div>`;
  h+='<div class="card">'; for (let i=0;i<P.length;i++) { h+=`<b>${String.fromCharCode(65+i)} – ${P[i].name}</b>`;
    if (i<P.length-1) h+=`<div class="step">${i?`odchod nejpozději ${hms(r.latestDep[i])}<br>`:''}${route(i?r.backLegs[i]:r.legs[i])}${i?'':`<br><small>(při odchodu hned: příchod na ${P[i+1].name} ${hms(r.arrive[i+1])})</small>`}</div>`; }
  $('#out').innerHTML=h+'</div><p><small>Zobrazená trasa z mezilehlého místa odpovídá nejpozdějšímu odjezdu. Chůze je odhad (vzdušná čára × 1,3).</small></p>'; }
// ---- Výběr místa z mapy (Leaflet + OSM dlaždice; adresa přes Nominatim reverse) ----
let map, layer, picked, pickIdx;
const cm = (ll,c,r) => L.circleMarker(ll,{radius:r,color:'#003399',weight:2,fillColor:c,fillOpacity:.95});
function openMap(i) { pickIdx=i; picked=null; $('#mapModal').hidden=false; $('#mapOk').disabled=true;
  $('#mapTitle').textContent=`Vyberte místo ${String.fromCharCode(65+i)}${places[i].label?' – '+places[i].label:''}`; $('#mapPick').textContent='Klepněte na mapu.';
  if (!map) { map=L.map('map',{maxBounds:[[49.05,16.35],[49.35,16.85]],minZoom:11}).setView([49.1951,16.6068],13);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© přispěvatelé <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}).addTo(map);
    layer=L.layerGroup().addTo(map); map.on('click',onPick);
    new ResizeObserver(()=>map.invalidateSize()).observe($('#map')); } // přepočet při každé změně velikosti okna
  setTimeout(()=>{ map.invalidateSize(); layer.clearLayers();
    places.forEach((p,k)=>{ if (k!==i && p.lat!=null) cm([p.lat,p.lon],'#fff',9).bindTooltip(String.fromCharCode(65+k),{permanent:true,direction:'center',className:'lt'}).addTo(layer); });
    if (places[i].lat!=null) { map.setView([places[i].lat,places[i].lon],16,{animate:false}); cm([places[i].lat,places[i].lon],'#ffcc00',10).addTo(layer); } },150); }
async function onPick(e) { picked={lat:e.latlng.lat,lon:e.latlng.lng};
  layer.eachLayer(l=>{ if (l.options.fillColor==='#ffcc00') layer.removeLayer(l); }); cm(e.latlng,'#ffcc00',10).addTo(layer);
  $('#mapPick').textContent='Zjišťuji adresu…'; $('#mapOk').disabled=true; picked.addr=`Bod na mapě (${picked.lat.toFixed(5)}, ${picked.lon.toFixed(5)})`;
  try { const r=await (await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&accept-language=cs&lat=${picked.lat}&lon=${picked.lon}`)).json(); const a=r.address||{};
    const street=[a.road||a.pedestrian||a.footway||a.neighbourhood,a.house_number].filter(Boolean).join(' ');
    if (street) picked.addr=`${street}, ${a.suburb||a.city_district||a.city||a.town||''}`.replace(/, $/,''); else if (r.display_name) picked.addr=r.display_name; } catch {}
  $('#mapPick').textContent=picked.addr; $('#mapOk').disabled=false; }
$('#mapOk').onclick=()=>{ Object.assign(places[pickIdx],picked); $('#mapModal').hidden=true; save(); render(); };
$('#mapClose').onclick=()=>{ $('#mapModal').hidden=true; };
document.addEventListener('keydown',e=>{ if (e.key==='Escape') $('#mapModal').hidden=true; });
render(); load();
