import {point} from './model.mjs';

// Live search configuration. Keep form hints and bounds in index.html aligned.
export const limits={pageSize:400,firstDay:'2014-10-10'};
export const stac='https://planetarycomputer.microsoft.com/api/stac/v1/';
export const examples = [
  {label:'Langley · recent', name:'Langley', admin1:'British Columbia', country:'Canada', latitude:49.10107, longitude:-122.65883},
  {label:'Red River · 2022 flood', name:'Morris', admin1:'Manitoba', country:'Canada', latitude:49.35, longitude:-97.37, dates:['2022-04-03','2022-05-09']},
  {label:'Lower Fraser · 2021 flood', name:'Fort Langley', admin1:'British Columbia', country:'Canada', latitude:49.17, longitude:-122.58, dates:['2021-11-04','2021-11-16']},
];
export function recentWeeks(weeks=6, now=Date.now()) {
  // Both endpoints are included. Use UTC throughout, including at year boundaries.
  const day=ms=>new Date(ms).toISOString().slice(0,10);
  return [day(now-(weeks*7-1)*86400000), day(now)];
}
export function area(lat,lon,width) {
  if(![lat,lon,width].every(Number.isFinite)||Math.abs(lat)>=90||Math.abs(lon)>180||width<=0)return null;
  const dy=width/222.39, dx=dy/Math.cos(lat*Math.PI/180);
  if(Math.abs(lon)+dx>180||Math.abs(lat)+dy>90)return null;
  const box=[lon-dx,lat-dy,lon+dx,lat+dy].map(n=>Number(n.toFixed(6)));
  return box[0]<box[2] && box[1]<box[3] ? box : null;
}
export function range(start,end) {
  const valid=d=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().startsWith(d);
  return valid(start)&&valid(end)&&start<=end&&start>=limits.firstDay&&end<=new Date().toISOString().slice(0,10);
}
export function catalogue(bounds,start,end) {
  // Request only the fields needed for ranking and previews.
  return stac+'search?'+new URLSearchParams({
    collections:'sentinel-1-rtc',bbox:bounds.join(','),
    datetime:start+'T00:00:00Z/'+end+'T23:59:59Z',limit:limits.pageSize,
    fields:'id,bbox,properties.datetime,properties.sat:orbit_state,properties.sat:relative_orbit,assets.vv.title,assets.hh.title,geometry'
  });
}
export function continuation(data,base) {
  const next=data.links?.find(k=>k.rel==='next');
  if (!next) return null;
  const target=new URL(next.href,base), url=new URL(base);
  const token=target.searchParams.get('token');
  // Follow only the paging token. Never replace the host, area or dates.
  if(!token||target.origin!==url.origin||target.pathname!==url.pathname||
      (next.method && next.method!=='GET'))throw Error('Invalid page link');
  url.searchParams.set('token',token);
  return url.href;
}
function inRing(x,y,ring) {
  let inside=false;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [a,b]=ring[i], [c,d]=ring[j];
    if((b>y)!==(d>y) && x<(c-a)*(y-b)/(d-b)+a) inside=!inside;
  }
  return inside;
}
// A diagonal swath often misses part of its bounding box. Test the footprint
// at the centre and across the preview, including its four corners.
export function coverage(f,lat,lon,bounds) {
  const g=f.geometry;
  const polygons=g?.type==='Polygon'?[g.coordinates]:g?.type==='MultiPolygon'?g.coordinates:[];
  const has=(x,y)=>polygons.length
    ? polygons.some(p=>p.length && inRing(x,y,p[0]) && !p.slice(1).some(h=>inRing(x,y,h)))
    : !!point(x,y,f.bbox);
  const center=has(lon,lat);
  if(!bounds)return {center,cover:Number(center)};
  const [w,s,e,n]=bounds;
  let hits=0;
  for(let i=0;i<5;i++)for(let j=0;j<5;j++) {
    if(has(w+(e-w)*i/4,s+(n-s)*j/4))hits++;
  }
  return {center,cover:hits/25};
}
export const chronological=(a,b)=>a.day.localeCompare(b.day)||a.clock.localeCompare(b.clock)||a.id.localeCompare(b.id);
export function items(data,lat,lon,bounds) {
  if(!Array.isArray(data?.features))throw Error('Unrecognized catalogue');
  return data.features.flatMap(f=>{
    const p=f.properties;
    if(!/^S1[A-Z]_[A-Z0-9_]+_rtc$/.test(f.id)||!Array.isArray(f.bbox)||!Number.isInteger(p?.['sat:relative_orbit'])||
       !['ascending','descending'].includes(p['sat:orbit_state'])||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(p.datetime)||!Number.isFinite(Date.parse(p.datetime)))return [];
    const band=['vv','hh'].find(k=>f.assets?.[k]);
    if(!band)return [];
    return [{id:f.id, day:p.datetime.slice(0,10), clock:p.datetime.slice(11,16),
      track:p['sat:relative_orbit'], state:p['sat:orbit_state'], band,
      ...coverage(f,lat,lon,bounds), platform:f.id.slice(0,3)}];
  }).sort(chronological);
}

export async function searchPasses(base,lat,lon,bounds,start,end,getPage,onProgress) {
  let url=base;
  const records=new Map(), visited=new Set();
  const result=error=>({rows:[...records.values()].sort(chronological),error});
  try {
    while(url) {
      if(visited.has(url))throw Error('Repeated page');
      visited.add(url);
      const page=await getPage(url);
      for(const r of items(page,lat,lon,bounds)) {
        if(r.day>=start&&r.day<=end)records.set(r.id,r);
      }
      url=continuation(page,base);
      if(url)onProgress(records.size);
    }
    return result(null);
  } catch (err) {
    if(!records.size)throw err;
    return result(err);
  }
}

export const sameTrack=(a,b)=>a.track===b.track&&a.state===b.state&&a.band===b.band;
function betterPass(a,b) {
  return !b || (a.center!==b.center ? a.center : a.cover>b.cover);
}
export function matchingDates(records,first) {
  const a=records[first], dates=new Map();
  records.forEach((record,i)=>{
    if(record.day===a.day||!sameTrack(a,record))return;
    if(betterPass(record,records[dates.get(record.day)]))dates.set(record.day,i);
  });
  return [...dates.values()];
}
export function bestPair(records) {
  // Input is chronological. Retain the best earlier pass overall and on each
  // track so even multi-year queries avoid comparing every pair of records.
  const tracks=new Map();
  const key=r=>[r.track,r.state,r.band].join('/');
  let first, best=[0,Math.max(0,records.length-1)], rank=[];
  function beats(score) {
    for(let i=0;i<rank.length;i++)if(score[i]!==rank[i])return score[i]>rank[i];
    return rank.length===0;
  }
  for(let begin=0;begin<records.length;){
    let end=begin;
    while(end<records.length&&records[end].day===records[begin].day) {
      const b=records[end];
      for(const i of [first,tracks.get(key(b))]) {
        if(i===undefined)continue;
        const a=records[i], x=a.cover??0, y=b.cover??0;
        const score=[Number(a.center)+Number(b.center),Number(sameTrack(a,b)),Math.min(x,y),x+y,Date.parse(b.day)-Date.parse(a.day),end];
        if(beats(score)){best=[i,end]; rank=score;}
      }
      end++;
    }
    for(let i=begin;i<end;i++) {
      const a=records[i],k=key(a);
      if(betterPass(a,records[first]))first=i;
      if(betterPass(a,records[tracks.get(k)]))tracks.set(k,i);
    }
    begin=end;
  }
  return best;
}
export function radarURL(bounds,record){
  return 'https://planetarycomputer.microsoft.com/api/data/v1/item/bbox/'+bounds.join(',')+'/640x640.png?'+
    new URLSearchParams({collection:'sentinel-1-rtc',item:record.id,assets:record.band,rescale:'0,0.20'});
}
export function photoURL(bounds,day,sensor='MODIS_Terra'){
  return 'https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?'+new URLSearchParams({
    SERVICE:'WMS',REQUEST:'GetMap',VERSION:'1.1.1',LAYERS:sensor+'_CorrectedReflectance_TrueColor',
    STYLES:'',SRS:'EPSG:4326',BBOX:bounds.join(','),WIDTH:640,HEIGHT:640,FORMAT:'image/jpeg',TIME:day});
}
export function sample(s,lon,lat) {
  const xy=point(lon,lat,s.bounds);
  if(!xy)return null;
  const x=Math.min(s.width-1,Math.floor(xy[0]*s.width));
  const y=Math.min(s.height-1,Math.floor(xy[1]*s.height));
  return {x,y,index:y*s.width+x};
}
export const db=n=>n===0?'No data':(n===1?'≤ ':n===255?'≥ ':'')+((n-1)*40/254-40).toFixed(1)+' dB';
export const high=n=>n===-32768?'No data':n+' m';
export const middle=(s,x,y)=>{
  const [w,b,e,t]=s.bounds;
  return [w+(x+.5)*(e-w)/s.width,t-(y+.5)*(t-b)/s.height];
};
export function elevations(arr) {
  let min=Infinity,max=-Infinity;
  for(const v of arr)if(v!==-32768){min=Math.min(v,min);max=Math.max(v,max);}
  return [min,max];
}
