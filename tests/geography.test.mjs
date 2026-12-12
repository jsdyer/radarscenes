import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {area, searchPasses, coverage, examples, matchingDates, recentWeeks, bestPair, catalogue, db, elevations, high, items, middle, photoURL, radarURL, range, sample} from '../web/geography.mjs';

test('Search bounds, dates and external URLs', () => {
  for(const args of [[90,0,20],[0,179.99,80],[15,NaN,10],[0,0,0],[0,0,-1]])
    assert.equal(area(...args),null);
  for(const args of [[86,0,20],[0,0,2],[0,0,155]])assert.ok(area(...args));
  const b=area(49,-98,40);
  assert.ok(b[0] < -98 && b[1] < 49 && b[2] > -98 && b[3] > 49);
  assert.ok(range('2022-04-01','2022-04-01'));
  assert.ok(range('2014-10-10','2022-06-01'));
  for(const dates of [['2022-06-01','2022-04-30'],['2022-02-31','2022-06-01'],['2012-01-01','2012-01-05'],['','']])
    assert.equal(range(...dates),false);
  const u=new URL(catalogue(b,'2022-04-01','2022-04-30'));
  assert.equal(u.hostname,'planetarycomputer.microsoft.com');
  assert.equal(u.searchParams.get('bbox'),b.join(','));
  assert.equal(u.searchParams.get('datetime'),'2022-04-01T00:00:00Z/2022-04-30T23:59:59Z');
  assert.equal(new URL(photoURL(b,'2022-04-03')).searchParams.get('TIME'),'2022-04-03');
});
test('Select matching passes at the centre and reject unusable catalogue records', () => {
  const features=['01','02','07','15','19'].map((day,i)=>({
    id:'S1A_IW_'+i+'_rtc',assets:{vv:{}},bbox:[-99,48,-97,50],
    properties:{'sat:relative_orbit':i===0?4:12,'sat:orbit_state':'descending',datetime:'2022-04-'+day+'T12:34:56Z'}
  }));
  features[4].bbox=[-98.5,49.1,-97.5,50];
  const rows=items({features:[...features.reverse(),{id:'../../other'}]},49,-98);
  assert.equal(rows.length,5);
  assert.deepEqual(bestPair(rows),[1,3]);
  assert.deepEqual(bestPair([rows[0]]),[0,0]);
  assert.equal(new URL(radarURL(area(49,-98,20),rows[1])).searchParams.get('assets'),'vv');
});
test('All study grids align and heights are encoded in little-endian metres', () => {
  const root='web/data/terrain/';
  for(const s of JSON.parse(readFileSync(root+'index.json')).studies) {
    const n=s.width*s.height;
    const radar=readFileSync(root+s.id+'-cdse.bin');
    assert.equal(radar.length,4*n);
    const grids=['nasa','opentopo'].map(k=>readFileSync(root+s.id+'-'+k+'.bin'));
    for(const g of grids)assert.equal(g.length,2*n);
    for(const p of Object.values(s.places)) {
      const cell=sample(s,...p);
      assert.deepEqual(sample(s,...middle(s,cell.x,cell.y)),cell);
      for(let d=0;d<2;d++) {
        for(let b=0;b<2;b++)assert.match(db(radar[(d*n+cell.index)*2+b]),/dB/);
        assert.match(high(grids[d].readInt16LE(2*cell.index)),/ m/);
      }
    }
    assert.equal(sample(s,0,0),null);
  }
  assert.deepEqual(elevations([-32768,0,-4,133]),[-4,133]);
  assert.equal(db(0),'No data');
  assert.equal(high(-32768),'No data');
});

test('Recent presets use inclusive UTC dates, independent of the two flood comparisons',()=>{
  assert.deepEqual(recentWeeks(6,Date.parse('2026-12-11T23:45:00-07:00')),['2026-11-01','2026-12-12']);
  assert.deepEqual(recentWeeks(12,Date.parse('2024-01-01T04:00Z')),['2023-10-10','2024-01-01']);
  assert.equal(examples[0].dates,undefined);
  for(const example of examples) {
    assert.ok(area(example.latitude,example.longitude,28));
    if(example.dates)assert.ok(range(...example.dates));
  }
});
test('Cycle only through comparable dates, preferring the view over the centre',()=>{
  const scenes=[1,1,2,2,3,4,5,6].map(day=>({day,band:'vv',track:11,state:'ascending',center:true}));
  scenes[2].center=false;
  scenes[4].track=15;
  scenes[5].state='descending';
  scenes[6].band='hh';
  assert.deepEqual(matchingDates(scenes,0),[3,7]);
  assert.deepEqual(matchingDates(scenes,4),[]);
});

test('A full Langley pair outranks a slightly longer pair clipped on the west side',()=>{
  const b=area(49.10107,-122.65883,28);
  const partial=[[-120.64,48.50],[-119.16,48.66],[-119.51,50.16],[-122.96,49.76],[-122.53,48.27],[-120.64,48.50]];
  const whole=[[-121.10,47.81],[-120.70,49.16],[-124.08,49.54],[-124.43,48.05],[-121.10,47.81]];
  const features=['09-26','09-28','12-07','12-09'].map((day,i)=>({
    id:'S1C_IW_'+i+'_rtc',assets:{vv:{}},bbox:[-125,47,-119,51],
    properties:{'sat:relative_orbit':i%2?13:64,'sat:orbit_state':i%2?'descending':'ascending',datetime:'2026-'+day+'T12:00:00Z'},
    geometry:{type:'Polygon',coordinates:[i%2?whole:partial]}
  }));
  const rows=items({features},49.10107,-122.65883,b);
  assert.ok(rows.every(r=>r.center));
  assert.ok(rows[0].cover<1);
  assert.equal(rows[1].cover,1);
  assert.deepEqual(bestPair(rows),[1,3]);
  assert.deepEqual(coverage({geometry:{type:'MultiPolygon',coordinates:[[whole,partial]]}},
    49.10107,-122.65883),{center:false,cover:0});
});
test('Long searches use each page once, preserve the area, deduplicate and sort',async()=>{
  const b=area(49,-98,28), start='2019-01-01',end='2025-12-31';
  const url=catalogue(b,start,end), item=(i,year)=>({
    id:'S1A_IW_'+i+'_rtc',assets:{vv:{}},bbox:b,
    properties:{'sat:relative_orbit':20,'sat:orbit_state':'descending',datetime:year+'-06-08T09:31:00Z'}
  });
  const next={rel:'next',href:url+'&token=next%3A2'};
  const first={features:Array.from({length:101},(_,i)=>item(i,2025)),links:[next]};
  const later={features:[item(1,2025),item(120,2021),item(130,2018)]};
  const calls=[],progress=[];
  const read=async address=>{calls.push(address); return calls.length===1?first:later;};
  const result=await searchPasses(url,49,-98,b,start,end,read,count=>progress.push(count));
  assert.equal(result.error,null);
  assert.deepEqual(calls,[url,next.href]);
  assert.deepEqual(progress,[101]);
  assert.equal(result.rows.length,102);
  assert.equal(result.rows[0].day,'2021-06-08');
  for(const href of ['https://outside.invalid/?token=a',url+'#no-token',next.href]){
    let requests=0;
    const get=()=>{requests++;return {...first,links:[{rel:'next',href}]};};
    const partial=await searchPasses(url,49,-98,b,start,end,get,()=>{});
    assert.equal(requests,href===next.href?2:1);
    assert.equal(partial.rows.length,101);
    assert.ok(partial.error);
  }
});
