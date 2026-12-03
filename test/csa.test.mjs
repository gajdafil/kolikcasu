import assert from 'node:assert/strict';
import {plan} from '../js/planner.js';
const S = [0,1,2,3].map(i=>({lat:49.2+0.01*i,lon:16.6}));
const svc = {x:{start:20260101,end:20261231,days:[1,1,1,1,1,1,1]}};
const T = (id,s,d,a)=>({id,r:id,h:'',svc:'x',s,d,a});
const H=3600, trips = [
  T('1',[0,1],[8*H,0],[0,8*H+600]),        // A→B 8:00–8:10
  T('2',[1,2],[8*H+900,0],[0,8*H+1500]),   // B→C 8:15–8:25
  T('3',[1,2],[8*H+720,0],[0,8*H+1300]),   // B→C 8:12–8:21
  T('N',[0,1],[23*H+3000,0],[0,24*H+600]), // noční, příjezd po půlnoci
  T('B1',[2,3],[9*H,0],[0,9*H+600]), T('B2',[2,3],[11*H,0],[0,11*H+600]),
];
const data = {stops:S, trips, services:svc};
const o = {speed:4.5, maxWalk:150, walkBuffer:0, minTransfer:120, buffer:0};
const P = (i,time=0,minStay=0)=>({name:'P'+i,...S[i],time,minStay});
const D = new Date(2026,5,3);
let r = plan(data,D,[P(0,8*H-60),P(1),P(2,10*H)],o);            // 1) přímé
assert.equal(r.ok,true); assert.equal(r.arrive[1],8*H+600);
r = plan(data,D,[P(0,8*H-60),P(1),P(2,8*H+1300)],o);            // 2) jen spoj 3 stíhá, pobyt přesně 2 min
assert.equal(r.ok,true); assert.equal(r.latestDep[1],8*H+720); assert.equal(r.stays[1],120);
r = plan(data,D,[P(0,8*H-60),P(1),P(2,8*H+1200)],o); assert.equal(r.ok,false);   // 3) nestíhá
r = plan(data,D,[P(0,8*H-60),P(1,0,300),P(2,8*H+1300)],o); assert.equal(r.ok,false); // 4) min. pobyt 5 min nelze
r = plan(data,D,[P(0,8*H-60),P(1),P(2),P(3,9*H+600)],o);        // 5) více mezilehlých míst
assert.equal(r.ok,true); assert.equal(r.stays[2], 9*H-r.arrive[2]);
r = plan(data,D,[P(0,23*H+3000-60),P(1,25*H)],o); assert.equal(r.arrive[1],24*H+600); // 6) přes půlnoc
r = plan({stops:S,trips:[T('L',[0,1],[24*H+300,0],[0,24*H+900])],services:svc},D,[P(0,0),P(1,H)],o);
assert.equal(r.arrive[1],900);                                   // 7) spoj z D-1 po půlnoci
console.log('OK: 7 testů prošlo. Nepokryto: realtime, síťová volání, přestupy s chůzí mezi zastávkami.');
