import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {examples,edition,nearby,identify,outlineURL,csvURL,readings,annual} from '../web/africa/water.mjs';

const file=(id,ext)=>readFileSync(new URL('../web/africa/'+edition+'/'+id+'.'+ext,import.meta.url),'utf8');
test('saved source identities, periods and exact observations support the comparison',()=>{
  for (const {id,uid} of examples.filter(s=>s.saved)) {
    const site=identify(JSON.parse(file(id,'geojson')).features[0]);
    assert.equal(site.id,id);
    assert.equal(site.uid,uid);
    const rows=readings(file(id,'csv'),edition);
    assert.ok(rows.length>0);
    assert.ok(rows.at(-1).date<=edition);
  }
  const south=readings(file(90561,'csv'),edition);
  assert.equal(south.length,186);
  assert.equal(annual(south).get(2018).value,67.49);
  assert.equal(annual(south,3).get(2018).value,22.33);
  assert.equal(annual(south,10).get(2018).value,73.73);
  const kenya=readings(file(397543,'csv'),edition);
  assert.equal(kenya.length,155);
  assert.equal(annual(kenya).get(2018).value,86.625);
});
test('medians preserve true zeros, filter unreliable data and leave empty years absent',()=>{
  const csv=['percent_wet,date,area_wet_m2,percent_invalid,percent_observed',
    '0,2017-12-01,0,0,100','1,2018-01-01,200,0,85','2,2018-05-01,400,5,100',
    '3,2018-02-30,600,0,100',',2018-02-27,200,2,98','18,2019-04-03,350000,0,100',
    '25,2019-03-01,500000,0,100','3,2100-12-11,600,0,100'].join('\r\n');
  const data=annual(readings(csv,edition));
  assert.equal(data.size,2);
  assert.equal(data.get(2017).value,0);
  assert.equal(data.has(2018),false);
  assert.equal(data.get(2019).value,21.5);
  assert.equal(data.get(2019).rows[0].area,0.5);
  assert.throws(()=>readings('<html>upstream error</html>',edition));
});
test('visitor searches support further pages and waterbodies beyond all presets',()=>{
  const q=new URL(nearby(16.25,-15.91,0.1,8)).searchParams;
  assert.equal(q.get('bbox'),'-16.01,16.15,-15.81,16.35,EPSG:4326');
  assert.equal(q.get('startIndex'),'8');
  assert.equal(q.get('sortBy'),'area_m2 D,wb_id A');
  assert.throws(()=>nearby(93,18,.1));
  const site=identify({properties:{wb_id:50248,uid:'edusburwnt',area_m2:255702599.9349},bbox:[-16.5067,16.0266,-14.6066,16.6926]});
  assert.equal(site.name,'Waterbody 50248');
  assert.equal(new URL(outlineURL(site.uid)).searchParams.get('resourceID'),'DEAfrica_Waterbodies.edusburwnt');
  assert.equal(new URL(csvURL(site.id,edition)).pathname,'/waterbodies/waterbody/50248/observations/csv');
  assert.throws(()=>outlineURL('test&query=bad'));
  assert.throws(()=>csvURL('50248',edition));
});

test('visitor requests have fixed routes and validated parameters, with dated responses',async()=>{
  const {searchURL,siteURLs,receipt}=await import('../web/africa/water.mjs');
  const base='https://coolcode-visitor-api.jeffdyer.workers.dev/api/radarscenes/';
  assert.equal(searchURL(-34.04,19.205,.1),base+'nearby?lat=-34.04&lon=19.205&reach=0.1&start=0');
  assert.equal(searchURL(0,30.123456789,.000001,8),base+'nearby?lat=0&lon=30.12345679&reach=0.000001&start=8');
  assert.throws(()=>searchURL(0,0,2.1,0));
  assert.throws(()=>searchURL(0,0,1,3));
  assert.throws(()=>siteURLs({uid:'bad?url',id:90561}));
  assert.deepEqual(siteURLs(examples[0]),{csv:base+'observations?id=90561',shape:base+'outline?uid=k3vwmjdbmc'});
  assert.deepEqual(receipt(JSON.stringify({data:'csv',fetched_at:'2026-12-12T19:10:00Z'})),{data:'csv',day:edition});
  assert.throws(()=>receipt(JSON.stringify({error:{message:'busy'}})));
});
