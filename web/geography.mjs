import {point} from './model.mjs';

// Live search configuration. Keep form hints and bounds in index.html aligned.
export const limits={minKm:5,maxKm:80,maxDays:92,results:100,firstDay:'2014-10-10'};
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
  if(![lat,lon,width].every(Number.isFinite)||Math.abs(lat)>85||Math.abs(lon)>180||width<limits.minKm||width>limits.maxKm)return null;
  const dy=width/222.39, dx=dy/Math.cos(lat*Math.PI/180);
  if(Math.abs(lon)+dx>180)return null;
  return [lon-dx,lat-dy,lon+dx,lat+dy].map(n=>Number(n.toFixed(6)));
}
export function range(start,end) {
  const a=Date.parse(start), b=Date.parse(end);
  return Number.isFinite(a+b)&&a<=b&&b-a<=limits.maxDays*86400000&&start>=limits.firstDay&&end<=new Date().toISOString().slice(0,10);
}
export function catalogue(bounds,start,end) {
  return stac+'search?'+new URLSearchParams({
    collections:'sentinel-1-rtc',bbox:bounds.join(','),
    datetime:start+'T00:00:00Z/'+end+'T23:59:59Z',limit:limits.results
  });
}
export function items(data,lat,lon) {
  if(!Array.isArray(data?.features))throw Error('Unrecognized catalogue');
  return data.features.flatMap(f=>{
    const p=f.properties;
    if(!/^S1[A-Z]_[A-Z0-9_]+_rtc$/.test(f.id)||!Array.isArray(f.bbox)||!p?.['sat:relative_orbit']||
       !['ascending','descending'].includes(p['sat:orbit_state'])||!Number.isFinite(Date.parse(p.datetime)))return [];
    const band=['vv','hh'].find(k=>f.assets?.[k]);
    if(!band)return [];
    return [{id:f.id, day:p.datetime.slice(0,10), clock:p.datetime.slice(11,16),
      track:p['sat:relative_orbit'], state:p['sat:orbit_state'], band,
      center:!!point(lon,lat,f.bbox), platform:p.platform||f.id.slice(0,3)}];
  }).sort((a,b)=>a.day.localeCompare(b.day)||a.clock.localeCompare(b.clock));
}
export const sameTrack=(a,b)=>a.track===b.track&&a.state===b.state&&a.band===b.band;
export function matchingDates(records,first) {
  const a=records[first], dates=new Map();
  records.forEach((record,i)=>{
    if(record.day===a.day||!sameTrack(a,record))return;
    const other=records[dates.get(record.day)];
    if(!other || (record.center&&!other.center)) dates.set(record.day,i);
  });
  return [...dates.values()];
}
export function bestPair(records) {
  let best=[0,Math.max(0,records.length-1)], score=-1;
  records.forEach((a,i)=>{
    for(let j=i+1;j<records.length;j++){
      const b=records[j], days=(Date.parse(b.day)-Date.parse(a.day))/86400000;
      const value=(days>0?1e4:0)+(sameTrack(a,b)?1000:0)+(a.center+b.center)*100+days;
      if(value>score){best=[i,j];score=value;}
    }
  });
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
