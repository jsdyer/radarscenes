import {$,btn,el,cls,link,table} from '../ui.mjs';
import {edition,examples,nearby,outlineURL,csvURL,identify,readings,annual,pageSize,searchURL,siteURLs,receipt,reachLimits} from './water.mjs';
import {colours,outline,draw} from './chart.mjs';

const months=['All months','January','February','March','April','May','June','July','August','September','October','November','December'];
months.slice(1).forEach((m,i)=>$('month').append(new Option(m,i+1)));
const pct=x=>(Math.round((x+Number.EPSILON*100)*100)/100).toFixed(2)+'%';
const area=x=>x.toLocaleString('en-CA',{maximumFractionDigits:4})+' km²';
const locationText=s=>s.lat.toFixed(4)+', '+s.lon.toFixed(4);
const sites=[null,null];
const cards=[], jobs=[], opening=[];
const initial=new URLSearchParams(location.search);
let savedYear=Number(initial.get('year'));
let first,last,year=Number.isInteger(savedYear)&&savedYear>=1984?savedYear:2018,download;
for (const field of ['month','span']) {
  const select=$(field);
  if ([...select.options].some(o=>o.value===initial.get(field))) select.value=initial.get(field);
}

async function request(url,signal,limit=4500000) {
  const response=await fetch(url,{signal,credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'});
  if (response.status===429) throw Error('Busy');
  if (!response.ok) throw Error('Request failed');
  // Some entire rivers are one very large feature. Keep their time series
  // usable even when an outline is too large for a mobile browser.
  const reader=response.body.getReader(), decoder=new TextDecoder();
  let size=0,text='';
  while (true) {
    const {done,value}=await reader.read();
    if (done) return text+decoder.decode();
    size+=value.byteLength;
    if (size>limit) {
      await reader.cancel();
      throw Error('Large outline');
    }
    text+=decoder.decode(value,{stream:true});
  }
}

function siteInfo(i,site) {
  const map=el('canvas');
  map.setAttribute('role','img');
  map.setAttribute('aria-label',site.name+' historical outline, north up');
  const facts=cls('div','facts',
    el('strong',area(site.area)+' mapped'),
    el('div',site.rows.length+' readings · '+site.rows[0].date+' to '+site.rows.at(-1).date),
    el('div',(site.saved?'Saved ':'Retrieved ')+site.end));
  const factsRow=cls('div','row');
  if (outline(map,site,colours[i])) factsRow.append(map);
  else facts.append(el('small','Outline unavailable here. Open its source below.'));
  factsRow.append(facts);
  const radar=link('Find radar scenes ↗','../?view=explore#water='+
    [site.lat.toFixed(5),site.lon.toFixed(5),site.width].join(','));
  const old=cards[i].csv;
  cards[i].csv=site.saved?site.base+'.csv':URL.createObjectURL(new Blob([site.csv],{type:'text/csv'}));
  if (old?.startsWith('blob:')) URL.revokeObjectURL(old);
  const meta=el('details',el('summary','Sources and site ID'),
    el('p','Digital Earth Africa · '+site.id+' · '+site.uid+' · centre '+locationText(site)),
    cls('div','row',link('Provider CSV ↗',csvURL(site.id,site.end)),link('Outline ↗',outlineURL(site.uid))));
  if (site.saved) meta.append(link('Saved outline',site.base+'.geojson'));
  cards[i].info.replaceChildren(factsRow,cls('div','row foot',radar,btn('Refresh from source',()=>load(i,site,false))),meta);
}

async function load(i,choice,saved=false) {
  const card=cards[i], previous=sites[i];
  jobs[i]?.abort();
  const job=jobs[i]=new AbortController();
  const timeout=setTimeout(()=>job.abort(),35000);
  const base='./'+edition+'/'+choice.id;
  const hint=previous?' Keeping '+previous.name+'.':'';
  card.status.textContent='Loading '+choice.name+'…'+hint;
  if (previous) card.picker.value=previous.uid;
  try {
    const urls=saved?null:siteURLs(choice);
    const [{data:csv,day:end},geo]=await Promise.all([
      request(saved?base+'.csv':urls.csv,job.signal)
        .then(text=>saved?{data:text,day:edition}:receipt(text)),
      request(saved?base+'.geojson':urls.shape,job.signal,5000000)
        .then(text=>identify((saved?JSON.parse(text):receipt(text).data).features[0]))
        .catch(error=>{if (choice.bbox) return {...choice,geometry:null}; throw error;})
    ]);
    if (jobs[i]!==job) return;
    if (geo.id!==choice.id || geo.uid!==choice.uid) throw Error('Source ID mismatch');
    const rows=readings(csv,end);
    if (!rows.length) {
      card.status.textContent=choice.name+' has no qualifying readings. Try a smaller waterbody.'+hint;
      return;
    }
    const site={...geo,saved,end,base,rows,csv};
    siteInfo(i,site);
    sites[i]=site;
    if (![...card.picker.options].some(o=>o.value===site.uid)) {
      card.picker.append(new Option(site.name+' · '+site.country,site.uid));
      card.choices.set(site.uid,choice);
    }
    card.picker.value=site.uid;
    card.status.replaceChildren();
    update();
  } catch (error) {
    const message=error.message==='Busy'?'Too many requests. Try again in a minute.':'Could not load '+choice.name+'.';
    if (jobs[i]===job) card.status.replaceChildren(message+hint+' ',
      btn('Try again',()=>load(i,choice,saved)));
  } finally {
    clearTimeout(timeout);
  }
}

for (let i=0;i<2;i++) {
  const picker=el('select'),status=el('div'),info=el('div');
  picker.id='site-'+i;
  status.setAttribute('role','status');
  const choices=new Map();
  for (const entry of examples) {
    picker.append(new Option(entry.name+' · '+entry.country,entry.uid));
    choices.set(entry.uid,entry);
  }
  // Links can only open bundled examples. Live lookups always require a visitor action.
  const choice=examples.find(s=>s.saved && s.uid===initial.get('site'+i))||examples[i];
  picker.value=choice.uid;
  picker.onchange=()=>{
    const entry=choices.get(picker.value);
    load(i,entry,Boolean(entry.saved && !entry.bbox));
  };
  const label=el('label',i?'■ Second · dashed line':'● First · solid line',picker);
  cards.push({status,picker,info,choices});
  $('sites').append(cls('article','site',label,status,info));
  opening.push(load(i,choice,true));
}
Promise.allSettled(opening).then(()=>{
  if (sites.some(Boolean) && location.hash==='#history') {
    $('history').scrollIntoView({block:'start'});
  }
});

function update() {
  const loaded=sites.filter(Boolean);
  if (!loaded.length) return;
  const start=Math.min(...loaded.map(s=>s.rows[0].year));
  last=Math.max(...loaded.map(s=>s.rows.at(-1).year));
  const span=+$('span').value, month=+$('month').value;
  first=span?Math.max(start,last-span+1):start;
  const selectedYear=sites.every(Boolean) && Number.isInteger(savedYear) && savedYear>=1984 ? savedYear:year;
  if (sites.every(Boolean)) savedYear=null;
  year=Math.max(first,Math.min(last,selectedYear));
  for (const site of loaded) site.history=annual(site.rows,month);
  $('year').min=first;
  $('year').max=last;
  $('history').hidden=false;
  $('period').textContent=first+'–'+last+' · '+months[month]+' · % of each historical outline';
  const csv=['wb_id,uid,year,month_filter,median_percent_wet,observations,accessed,source'];
  for (const site of loaded) {
    for (let y=first;y<=last;y++) {
      const point=site.history.get(y);
      csv.push([site.id,site.uid,y,months[month],point?.value.toFixed(3)??'',point?.rows.length??0,
        site.end,csvURL(site.id,site.end)].join(','));
    }
  }
  if (download) URL.revokeObjectURL(download);
  download=URL.createObjectURL(new Blob([csv.join('\r\n')+'\r\n'],{type:'text/csv'}));
  $('comparison-csv').href=download;
  focusYear(year);
}
function plot() {
  if (!$('history').hidden) draw($('plot'),sites,first,last,year,focusYear);
}

function focusYear(y) {
  year=y;
  $('year').value=year;
  $('year-label').textContent=year;
  plot();
  const [a,b]=sites.map(s=>s?.history.get(year));
  const period=months[+$('month').value]+' · '+year;
  $('key').replaceChildren(...sites.map((site,i)=>{
    const point=site?.history.get(year);
    const detail=point?pct(point.value)+' ('+point.rows.length+')':'No reading';
    const item=el('strong',(i?'■ ':'● ')+(site?.name || 'Loading…')+' · '+detail);
    item.style.color=colours[i];
    return item;
  }));
  $('permalink').hidden=!sites.every(site=>site?.saved);
  if (!$('permalink').hidden) $('permalink').href='?'+new URLSearchParams({
    site0:sites[0].uid,site1:sites[1].uid,year,month:$('month').value,span:$('span').value
  })+'#history';
  let summary;
  if (a && b) {
    const [i,j]=a.value>=b.value?[0,1]:[1,0];
    const delta=Math.abs(a.value-b.value);
    summary=delta<.005?'The two medians match.':sites[i].name+' had a median wet share '+
      (Math.round(delta*100+1e-9)/100).toFixed(2)+' percentage points higher than '+sites[j].name+'.';
    summary+=' The sites may have different observation dates.';
  } else summary='Two records are needed for a comparison. Try another year or switch to all months.';
  $('difference').textContent=period+' · '+summary;
  const records=sites.map((site,i)=>{
    const card=cls('article','site');
    if (!site) return card;
    const point=site.history.get(year);
    card.append(el('h3',site.name+' · '+period));
    if (point) {
      const n=point.rows.length;
      const summary=el('p',el('strong',pct(point.value)+' median'),' · '+n+(n===1?' observation':' observations'));
      const data=table(['Date','Wet','Wet km²','Invalid'],point.rows.map(r=>[
        r.date,pct(r.wet),r.area.toFixed(4),pct(r.invalid)]));
      card.append(summary,data);
    } else card.append(el('p','No qualifying readings for this period.'));
    const original=link('Download these readings (CSV)',cards[i].csv);
    original.download='DEAfrica-Waterbodies-'+site.id+'-'+site.end+'.csv';
    card.append(el('p',original,
      el('br'),el('small','Waterbody '+site.id+' · date and percent_wet · '+site.end)));
    return card;
  });
  $('records').replaceChildren(...records);
}
$('year').oninput=()=>focusYear(+$('year').value);
$('month').onchange=$('span').onchange=update;
new ResizeObserver(plot).observe($('plot'));

const search=$('search');
$('reach').min=reachLimits.min;
$('reach').max=reachLimits.max;
$('open-search').onclick=()=>{
  search.hidden=!search.hidden;
  $('open-search').setAttribute('aria-expanded',String(!search.hidden));
  if (!search.hidden) $('town').focus();
};
let townJob,areaJob,found=[];
$('town-form').onsubmit=async event=>{
  event.preventDefault();
  townJob?.abort();
  resetArea();
  const job=townJob=new AbortController(), home=$('town-results');
  const params=new URLSearchParams({name:$('town').value.trim(),count:100,language:'en',format:'json'});
  home.textContent='Looking up places…';
  try {
    const data=JSON.parse(await request('https://geocoding-api.open-meteo.com/v1/search?'+params,job.signal));
    if (townJob!==job) return;
    const places=(data.results||[]).filter(p=>Number.isFinite(p.latitude)&&Number.isFinite(p.longitude));
    if (!places.length) {home.textContent='No matches. Try another town or enter coordinates.';return;}
    const pick=el('select',new Option('Choose a place to fill the coordinates',''));
    for (const [i,p] of places.entries()) pick.append(new Option([p.name,p.admin1,p.country].filter(Boolean).join(', '),i));
    pick.onchange=()=>{
      const place=places[pick.value];
      if (!place) return;
      $('lat').value=place.latitude;
      $('lon').value=place.longitude;
      resetArea();
    };
    home.replaceChildren(el('label','Matching places',pick));
  } catch {
    if (townJob===job) home.textContent='Place search unavailable. Try coordinates.';
  }
};
function resetArea() {
  areaJob?.abort();
  areaJob=null;
  $('found').hidden=true;
  $('area-status').replaceChildren();
}
$('bounds').oninput=resetArea;
$('bounds').onsubmit=event=>{event.preventDefault();find(0);};
async function find(start) {
  resetArea();
  const job=areaJob=new AbortController(), status=$('area-status');
  status.textContent='Looking for mapped waterbodies…';
  try {
    const bounds=['lat','lon','reach'].map(k=>$(k).valueAsNumber);
    const url=nearby(...bounds,start);
    const {data,day}=receipt(await request(searchURL(...bounds,start),job.signal));
    if (job!==areaJob) return;
    found=data.features.map(identify);
    if (!found.length) {status.textContent='No matches in this area. Try a wider box or another point in Africa.';return;}
    $('matches').replaceChildren(...found.map((s,i)=>new Option(area(s.area)+' · '+locationText(s)+' · '+s.id,i)));
    $('found').hidden=false;
    $('previous').disabled=start===0;
    $('next').disabled=start+found.length>=Number(data.numberMatched) || found.length<pageSize;
    $('previous').onclick=()=>find(Math.max(0,start-pageSize));
    $('next').onclick=()=>find(start+pageSize);
    status.replaceChildren('Showing '+(start+1)+'–'+(start+found.length)+' of '+data.numberMatched+' by area · '+day+' · ',
      link('Original WFS query ↗',url));
  } catch (error) {
    if (job===areaJob) status.textContent=error.message==='Busy'?'Too many searches. Try again in a minute.':'Could not load waterbodies. Try again or narrow the box.';
  }
}
for (const i of [0,1]) $('replace-'+i).onclick=()=>{
  const choice=found[+$('matches').value];
  if (!choice) return;
  load(i,choice);
  cards[i].picker.focus();
};
