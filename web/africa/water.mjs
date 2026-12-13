// The WFS index can lag the observations. Only the CSV supplies chart values.
export const edition = '2026-12-12';
export const pageSize = 8;
export const examples = [
  {id:90561, uid:'k3vwmjdbmc', name:'Theewaterskloof', country:'South Africa', saved:true},
  {id:397543, uid:'kzcgehvrhm', name:'Lake Naivasha', country:'Kenya', saved:true},
  {id:692220, uid:'stjz9hsnze', name:'Lake Qarun', country:'Egypt',saved:true},
  {id:393989, uid:'kz37rj1x5j', name:'Lake Manyara', country:'Tanzania',saved:true},
  {id:83843, uid:'eveqw7cspc', name:'Bin El Ouidane', country:'Morocco',saved:true}
];
const dateValid = day => /^\d{4}-\d\d-\d\d$/.test(day) && Number.isFinite(Date.parse(day)) &&
  new Date(day).toISOString().startsWith(day);
function wfs(extra) {
  return 'https://geoserver.digitalearth.africa/geoserver/wfs?' + new URLSearchParams({
    service:'WFS',version:'2.0.0',request:'GetFeature',typeNames:'waterbodies:DEAfrica_Waterbodies',
    outputFormat:'application/json',srsName:'EPSG:4326',count:pageSize,...extra
  });
}
export function nearby(lat, lon, halfWidth, startIndex=0) {
  if (![lat,lon,halfWidth].every(Number.isFinite) || Math.abs(lat)>90 || Math.abs(lon)>180 ||
      halfWidth<=0 || !Number.isSafeInteger(startIndex) || startIndex<0) throw Error('Check search area');
  const box = [Math.max(-180,lon-halfWidth), Math.max(-90,lat-halfWidth),
    Math.min(180,lon+halfWidth), Math.min(90,lat+halfWidth)];
  return wfs({bbox:[...box.map(v=>Number(v.toFixed(6))),'EPSG:4326'].join(','),
    sortBy:'area_m2 D,wb_id A', propertyName:'uid,wb_id,area_m2',startIndex});
}
export function outlineURL(uid) {
  if (!/^[a-z0-9]{1,20}$/.test(uid)) throw Error('Invalid waterbody UID');
  return wfs({resourceID:'DEAfrica_Waterbodies.'+uid});
}
export function csvURL(id,end) {
  if (!Number.isSafeInteger(id) || id<=0 || !dateValid(end)) throw Error('Invalid waterbody or date');
  return 'https://api.digitalearth.africa/waterbodies/waterbody/'+id+
    '/observations/csv?start_date=1984-01-01&end_date='+end;
}
export function identify(feature) {
  const {wb_id:id,uid,area_m2} = feature.properties ?? {};
  const b=feature.bbox;
  if (!Number.isSafeInteger(id) || id<=0 || !/^[a-z0-9]{1,20}$/.test(uid||'') ||
      !Array.isArray(b) || b.length!==4 || !b.every(Number.isFinite) ||
      Math.abs(b[0])>180 || Math.abs(b[2])>180 || Math.abs(b[1])>90 || Math.abs(b[3])>90 ||
      b[2]<=b[0] || b[3]<=b[1] || !Number.isFinite(area_m2) || area_m2<=0) throw Error('Bad waterbody');
  const lat=(b[1]+b[3])/2, lon=(b[0]+b[2])/2;
  const width=Math.ceil(135*Math.max(b[3]-b[1],(b[2]-b[0])*Math.cos(lat*Math.PI/180)));
  const known=examples.find(v=>v.uid===uid);
  return {id,uid,lat,lon,width,area:area_m2/1e6,name:known?.name || 'Waterbody '+id,
    country:known?.country || lat.toFixed(4)+', '+lon.toFixed(4), geometry:feature.geometry,bbox:b};
}

// The provider returns plain ISO dates and numeric fields, without quoted text.
export function readings(text,end) {
  const [header,...records]=text.trim().split(/\r?\n/);
  const cols=['date','percent_wet','area_wet_m2','percent_invalid','percent_observed']
    .map(name=>header.split(',').indexOf(name));
  if (cols.includes(-1)) throw Error('Unrecognised observation file');
  const rows=[];
  for (const line of records) {
    if (!line.trim()) continue;
    const fields=line.split(',');
    const [date,...raw]=cols.map(i=>fields[i]?.trim());
    if (!dateValid(date) || date>end || date<'1984-01-01' ||
        raw.some(v=>!v || !Number.isFinite(Number(v)))) continue;
    const [wet,area,invalid,observed]=raw.map(Number);
    if (wet<0 || wet>100 || area<0 || invalid<0 || invalid>=5 || observed<=85 || observed>100) continue;
    rows.push({date,year:+date.slice(0,4),month:+date.slice(5,7),wet,area:area/1e6,invalid,observed});
  }
  return rows.sort((a,b)=>a.date.localeCompare(b.date));
}

export function annual(rows,month=0) {
  const years=new Map();
  for (const row of rows) {
    if (month && row.month!==month) continue;
    if (!years.has(row.year)) years.set(row.year,{rows:[]});
    years.get(row.year).rows.push(row);
  }
  for (const group of years.values()) {
    const values=group.rows.map(row=>row.wet).sort((a,b)=>a-b);
    const middle=Math.floor(values.length/2);
    group.value=(values[middle]+values[Math.floor((values.length-1)/2)])/2;
  }
  return years;
}

// Only the visitor's own action triggers a server request. Never proxy a URL
// chosen by the browser. The service knows the upstream host and dataset.
const visitor='https://coolcode-visitor-api.jeffdyer.workers.dev/api/radarscenes/';
export const reachLimits={min:0.000001,max:2};
export function searchURL(lat,lon,reach,start=0) {
  if (![lat,lon,reach].every(Number.isFinite) || Math.abs(lat)>90 || Math.abs(lon)>180 ||
      reach<reachLimits.min || reach>reachLimits.max || !Number.isSafeInteger(start) ||
      start<0 || start%pageSize!==0 || start>1000000) throw Error('Bad search area');
  const decimal=n=>n.toFixed(8).replace(/\.?0+$/,'');
  return visitor+'nearby?'+new URLSearchParams({lat:decimal(lat),lon:decimal(lon),reach:decimal(reach),start});
}
export function siteURLs({uid,id}) {
  if (!/^[a-z0-9]{10}$/.test(uid||'') || !Number.isSafeInteger(id) || id<1 || id>999999999)
    throw Error('Invalid site identifiers');
  return {csv:visitor+'observations?id='+id,shape:visitor+'outline?uid='+uid};
}
export function receipt(raw) {
  const {data,fetched_at}=JSON.parse(raw);
  if (!data || typeof fetched_at!=='string' || !Number.isFinite(Date.parse(fetched_at)))
    throw Error('Invalid response');
  return {data,day:new Date(fetched_at).toISOString().slice(0,10)};
}
