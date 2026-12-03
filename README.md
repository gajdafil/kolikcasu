# Kolik času mám?
Statická aplikace (GitHub Pages) pro výpočet času na mezilehlých místech v brněnské MHD. Data: KORDIS JMK / IDS JMK, CC BY 4.0.
## Spuštění
`node test/csa.test.mjs` (testy) · `npx serve .` (lokálně) · data: `npm i fflate && node tools/build-data.mjs` → `data/brno.json`.
## Nasazení
Repo → Settings → Pages → větev main, kořen. Action `update-gtfs` (denně) vytváří `data/brno.json`. **Nutné ověřit při prvním běhu**: URL gtfs.zip a názvy sloupců.
## Architektura
`js/csa.js` – Connection Scan (dopředu/zpět, přestup, noční spoje z D-1) · `js/planner.js` – řetězení míst, okna pobytu · `js/app.js` – UI, Nominatim, localStorage · `tools/build-data.mjs` – GTFS → JSON.
## Postup výpočtu
Dopředu: nejdřívější příchod na každé místo (+min. pobyt). Zpět od cíle (− rezerva): nejpozdější odchod z každého místa. Pobyt = nejpozdější odchod − příchod. U více mezilehlých míst platí pobyt vždy při minimálním pobytu na ostatních (čas se dělí).
## Známá omezení / NEIMPLEMENTOVÁNO
- Realtime (GTFS-RT): neověřeno, nezapracováno. Aplikace to nepředstírá.
- Chůze: odhad ze vzdušné čáry ×1,3, ne skutečná síť. Přestupy jen na stejné zastávce (ne pěšky mezi zastávkami).
- Mapa, oblíbené adresy, více variant výsledku, filtrování směru nástupiště: chybí.
- CORS kordis-jmk.cz neověřen; proto předzpracování v Action.
