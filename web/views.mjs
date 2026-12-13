import {$, btn, cls, el, link, save} from './ui.mjs';
import {limits, area, range, catalogue, searchPasses, bestPair, sameTrack, stac, radarURL, photoURL, examples, recentWeeks, matchingDates} from './geography.mjs';

let started = false, archiveStarted = false;
const views = [...document.querySelectorAll('.views a[data-tab]')];
function show() {
  const requested = new URL(location.href).searchParams.get('view');
  const hash = new URLSearchParams(location.hash.slice(1));
  const archived = ['a','b','lat','lon'].some(k=>hash.has(k));
  const key = views.some(a => a.dataset.tab === requested) ? requested : archived ? 'original' : 'explore';
  if (key === 'original' && !archiveStarted) {
    archiveStarted = true;
    import('./app.mjs').catch(() => {
      archiveStarted = false;
      $('error').textContent = 'Could not load the flood example. Try again later.';
    });
  }
  for (const a of views) {
    const chosen = a.dataset.tab === key;
    $(a.dataset.tab).hidden = !chosen;
    if (chosen) a.setAttribute('aria-current','page');
    else a.removeAttribute('aria-current');
  }
  if (key === 'terrain' && !started) {
    started = true;
    import('./terrain.mjs').then(module => module.init()).catch(() => {
      started = false;
      $('study-status').textContent = 'Could not load the studies. Try this tab again.';
    });
  }
}

for (const a of views) a.onclick = event => {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button) return;
  event.preventDefault();
  if (!a.hasAttribute('aria-current')) {
    const url = new URL(location.href);
    url.hash = '';
    if (a.dataset.tab === 'original') {
      url.searchParams.set('view','original');
      if (document.body.id==='ready') url.hash = new URLSearchParams({
        a:$('a').value, b:$('b').value, lon:$('lon').value, lat:$('lat').value
      });
    }
    else url.searchParams.set('view',a.dataset.tab);
    history.pushState(null,'',url);
    show();
  }
};
window.addEventListener('popstate',show);
show();

let placeRequest = 0, sceneRequest = 0, place = '', active;
const presets = [['recent',6],['longer',12],['year',52]];
function clearResults() {
  ++sceneRequest;
  active?.abort();
  $('stop').hidden=true;
  $('compare').hidden = true;
  $('scene-status').replaceChildren();
  $('photos').checked = false;
}
function dates([from,to]) {
  clearResults();
  $('end').min = $('start').min = limits.firstDay;
  $('end').max = $('start').max = recentWeeks()[1];
  $('start').value = from;
  $('end').value = to;
  datePreset();
}
function datePreset() {
  for(const [id,weeks] of presets) {
    const [from,to]=recentWeeks(weeks);
    $(id).setAttribute('aria-pressed',String($('start').value===from && $('end').value===to));
  }
}
function areaLabel() {
  const lat=$('lat-search').valueAsNumber,lon=$('lon-search').valueAsNumber;
  const valid=Number.isFinite(lat) && Number.isFinite(lon);
  for(const id of ['search-scenes',...presets.map(([id])=>id)]) $(id).disabled=!valid;
  $('area-label').textContent=valid ?
    (place || 'Custom coordinates') : 'Choose a place or enter both coordinates.';
}
function resetPlace() {
  ++placeRequest;
  place='';
  $('matches').replaceChildren();
  $('places-status').textContent='';
  clearResults();
}
function choosePlace(hit) {
  resetPlace();
  place=[hit.name,hit.admin1,hit.country].filter(Boolean).join(', ');
  $('town').value=hit.name;
  $('lat-search').value=hit.latitude;
  $('lon-search').value=hit.longitude;
  areaLabel();
}
function applyExample(example) {
  choosePlace(example);
  $('area-label').textContent='Example area · '+place;
  $('km').value='28';
  dates(example.dates||recentWeeks());
}
function searchExample(example) {
  applyExample(example);
  $('lookup').requestSubmit();
  $('lookup').scrollIntoView({block:'nearest'});
}
function quickSearch(weeks){
  dates(recentWeeks(weeks));
  $('lookup').requestSubmit();
}
for(const [id,weeks] of presets) $(id).onclick=()=>quickSearch(weeks);
$('lookup').oninput = event => {
  if (['lat-search','lon-search'].includes(event.target.id)) {
    resetPlace();
    $('town').value='';
    areaLabel();
  } else {clearResults(); datePreset();}
};
$('town').oninput=()=>{
  resetPlace();
  $('lat-search').value=$('lon-search').value='';
  areaLabel();
};
for (const example of examples) {
  $('examples').append(btn(example.label,()=>searchExample(example)));
}
$('latest-morris').onclick=()=>{
  document.querySelector('[data-tab="explore"]').click();
  searchExample({...examples.find(e=>e.name==='Morris'),dates:null});
};
applyExample(examples[0]);
// The water comparison fills the form locally. A visitor decides when to search.
const lake = new URLSearchParams(location.hash.slice(1)).get('water');
if (lake) {
  const [latitude, longitude, km] = lake.split(',').map(Number);
  if ([latitude,longitude,km].every(Number.isFinite) && area(latitude,longitude,km)) {
    choosePlace({name:'', latitude, longitude});
    $('km').value=km;
    $('area-label').textContent='African waterbody · centre of mapped bounds';
  }
}
async function getJSON(url,cancel) {
  const timeout=AbortSignal.timeout(30000);
  const signal=cancel && AbortSignal.any ? AbortSignal.any([cancel,timeout]) : timeout;
  const response = await fetch(url,{credentials:'omit',signal,referrerPolicy:'no-referrer'});
  if (response.status === 429) throw Error('Busy');
  if (!response.ok) throw Error('Unavailable');
  return response.json();
}
$('geocode').onsubmit = async event => {
  event.preventDefault();
  const name = $('town').value.trim(), msg = $('places-status'), ticket = ++placeRequest;
  $('matches').replaceChildren();
  msg.textContent = 'Looking for places…';
  try {
    const query = new URLSearchParams({name,count:100,language:'en',format:'json'});
    const results = await getJSON('https://geocoding-api.open-meteo.com/v1/search?' + query);
    if (ticket !== placeRequest) return;
    const matches = (results.results||[]).filter(r=>Number.isFinite(r.latitude)&&Number.isFinite(r.longitude));
    msg.textContent = matches.length ? 'Choose a place to fill the coordinates.' :
      'No matching place. Try a larger nearby town or enter the coordinates.';
    for (const hit of matches) {
      const title = [hit.name, hit.admin1, hit.country].filter(Boolean).join(', ');
      $('matches').append(btn(title,() => {
        choosePlace(hit);
        $('search-scenes').focus();
      }));
    }
  } catch {
    if (ticket === placeRequest) msg.textContent = 'Place search unavailable. You can still enter coordinates.';
  }
};

function image(label,url,backup) {
  const img=el('img'), note=el('span','Loading…'), source=link(label,url);
  const frame=cls('div','preview',source,note,img);
  img.width=img.height=640;
  img.alt=label;
  img.referrerPolicy='no-referrer';
  if (backup) img.crossOrigin='anonymous';
  function unavailable() {
    if (backup && frame.isConnected) {
      source.textContent=img.alt=backup.label;
      source.href=img.src=backup.url;
      backup=null;
    } else {
      img.hidden=true;
      note.textContent='No image available for this area and date. Try another pass.';
    }
  }
  img.onload=()=>{
    // GIBS sometimes returns an all-black JPEG for an empty day (HTTP 200).
    if (img.crossOrigin==='anonymous') {
      const canvas=el('canvas');
      canvas.width=canvas.height=64;
      const ctx=canvas.getContext('2d');
      ctx.drawImage(img,0,0,64,64);
      const pixels=ctx.getImageData(0,0,64,64).data;
      if(!pixels.some((v,i)=>i%4!==3&&v)) return unavailable();
      if(pixels.every((v,i)=>i%4===3||v>216)) {
        note.textContent='Mostly white image. Cloud or snow can hide details. Try another day.';
        return;
      }
    }
    note.remove();
  };
  img.onerror=unavailable;
  img.src=url;
  return frame;
}
function daylight(bounds,r) {
  return image('Terra MODIS · '+r.day,photoURL(bounds,r.day),{
    label:'NOAA-20 VIIRS · '+r.day, url:photoURL(bounds,r.day,'VIIRS_NOAA20')
  });
}
const overlay=$('overlay'), divider=$('divider');
function divide(){
  overlay.style.setProperty('--split',divider.value+'%');
  divider.setAttribute('aria-valuetext',divider.value+' percent first date');
}
divider.oninput=divide;
function drag(event){
  if(!overlay.hasPointerCapture(event.pointerId))return;
  const box=overlay.getBoundingClientRect();
  divider.value=100*(event.clientX-box.left)/box.width;
  divide();
}
overlay.onpointerdown=event=>{overlay.setPointerCapture(event.pointerId);drag(event);};
overlay.onpointermove=drag;

function compare(rows,bounds) {
  $('export-scenes').onclick=()=>{
    const records=rows.map(r=>[r.day,r.clock,r.track,r.state,r.band,r.center?'centre':'edge',r.id].join(','));
    save('sentinel-1-passes.csv',['date_utc,time_utc,relative_orbit,direction,polarization,footprint,item_id',...records].join('\r\n')+'\r\n','text/csv');
  };
  const slider=$('pass-time');
  $('timeline').hidden=true;
  const choices=bestPair(rows),slots=[],selectors=[];
  const swipe=$('swipe'), wipe=$('wipe'), next=$('next-match');
  $('pair').replaceChildren();
  overlay.replaceChildren();
  swipe.hidden=true;
  wipe.setAttribute('aria-pressed','false');
  divider.value=50;
  divide();

  next.hidden=wipe.hidden=rows.length===1;
  if (rows.length===1) {
    const r=rows[0],slot=el('div'),photo=el('div');
    $('pairs').textContent='One pass on track '+r.track+', '+r.state+'. Try a longer period to compare dates.';
    slot.append(image('Radar · '+r.band.toUpperCase()+' · '+r.day,radarURL(bounds,r)),photo,
      link('Acquisition record ↗',stac+'collections/sentinel-1-rtc/items/'+r.id));
    $('pair').append(slot);
    $('photos').onchange=()=>{
      photo.replaceChildren();
      if($('photos').checked)photo.append(daylight(bounds,r));
    };
    $('compare').hidden=false;
    return;
  }

  function refresh() {
    const [a,b] = choices.map(i=>rows[i]);
    const days=Math.round(Math.abs(Date.parse(b.day)-Date.parse(a.day))/86400000);
    const dateGap=days===0?'Same date':days===1?'1 day apart':days+' days apart';
    $('pairs').textContent = a.id===b.id ? 'Pick two different passes to compare.' :
      dateGap + ' · ' + (sameTrack(a,b) ? 'Matched geometry on track '+a.track+', '+a.state+', '+a.band.toUpperCase()+'.' :
        'Different viewing angles or polarization can change the brightness. Match both tracks if possible.');
    const alternatives=matchingDates(rows,choices[0]);
    next.disabled=!alternatives.some(index=>index!==choices[1]);
    next.hidden=next.disabled;
    const position=alternatives.indexOf(choices[1]);
    function choose(index) {
      choices[1]=alternatives[index];
      selectors[1].value=choices[1];
      draw(1);
    }
    next.onclick=()=>choose((position+1)%alternatives.length);
    $('timeline').hidden=alternatives.length<2 || position<0;
    if (!$('timeline').hidden) {
      slider.max=alternatives.length-1;
      slider.value=position;
      slider.setAttribute('aria-valuetext',b.day);
      $('earliest').textContent=rows[alternatives[0]].day;
      $('latest').textContent=rows[alternatives.at(-1)].day;
      const label=day=>day+' · '+(Number(slider.value)+1)+' of '+alternatives.length;
      $('shown-day').textContent=label(b.day);
      slider.oninput=()=>{$('shown-day').textContent=label(rows[alternatives[Number(slider.value)]].day);};
      slider.onchange=()=>choose(Number(slider.value));
    }
    wipe.disabled=a.id===b.id || slots.some(s=>s.img.hidden);
    if(wipe.disabled)swipe.hidden=true;
    wipe.setAttribute('aria-pressed',String(!swipe.hidden));
    wipe.textContent=swipe.hidden?'Slide between dates':'Show side by side';
    $('wipe-a').textContent='Left · '+a.day;
    $('wipe-b').textContent='Right · '+b.day;
    slots.forEach(({radar,img},i)=>{
      // Reuse the existing image instead of downloading it a second time.
      const target=swipe.hidden?radar:overlay;
      if (img.parentElement!==target) {
        if (!swipe.hidden && !i) target.prepend(img);
        else target.append(img);
      }
    });
  }
  function showPhoto(i) {
    const photo=slots[i].photo;
    photo.replaceChildren();
    if ($('photos').checked) photo.append(daylight(bounds,rows[choices[i]]));
  }
  function draw(i) {
    const r=rows[choices[i]],slot=slots[i];
    slot.img?.remove();
    slot.radar=image('Radar · '+r.band.toUpperCase()+' · '+r.day,radarURL(bounds,r));
    slot.img=slot.radar.querySelector('img');
    const ticket=sceneRequest;
    slot.img.addEventListener('error',event=>{
      if(ticket===sceneRequest && event.target===slot.img)refresh();
    },{once:true});
    slot.home.replaceChildren(slot.radar,slot.photo,link('Acquisition record ↗',stac+'collections/sentinel-1-rtc/items/'+r.id));
    showPhoto(i);
    if (slots.length===2) refresh();
  }
  choices.forEach((selected,i) => {
    const sel=el('select'),home=el('div');
    selectors.push(sel);
    slots.push({home,photo:el('div')});
    const options=document.createDocumentFragment();
    rows.forEach((r,k)=>options.append(new Option(r.day+' · '+r.clock+' UTC · '+r.track+' '+r.state+' · '+r.band.toUpperCase()+
      (!r.center?' · edge':r.cover<1?' · partial':''),k)));
    sel.append(options);
    sel.value=selected;
    sel.onchange=()=>{choices[i]=Number(sel.value); draw(i);};
    $('pair').append(el('div',el('label',i?'Compare with':'First pass',sel),home));
    draw(i);
  });
  wipe.onclick=()=>{swipe.hidden=!swipe.hidden; refresh();};
  $('photos').onchange=()=>choices.forEach((_,i)=>showPhoto(i));
  $('compare').hidden=false;
}

$('lookup').onsubmit = async event => {
  event.preventDefault();
  clearResults();
  const ticket = sceneRequest, status = $('scene-status');
  const [lat,lon,km] = ['lat-search','lon-search','km'].map(id=>$(id).valueAsNumber);
  const start = $('start').value, end = $('end').value, bounds = area(lat,lon,km);
  if (!bounds) {
    status.textContent = 'Use a positive width that keeps the map between the poles and on one side of the 180° meridian.';
    return;
  }
  if (!range(start,end)) {
    status.textContent = 'Choose dates in order, from 10 October 2014 to today in UTC.';
    return;
  }
  const controller=active=new AbortController();
  const stop=$('stop');
  stop.hidden=false;
  stop.textContent='Stop search';
  stop.onclick=()=>controller.abort();
  status.textContent='Searching '+start+' to '+end+' UTC…';
  const retry=()=>status.append(' ',btn('Try again',()=>$('lookup').requestSubmit()));
  try {
    const {rows,error}=await searchPasses(catalogue(bounds,start,end),lat,lon,bounds,start,end,
      url=>getJSON(url,controller.signal),
      count=>{
        controller.signal.throwIfAborted();
        status.textContent=count+' passes found so far. Loading earlier dates…';
        stop.textContent='Stop and show these passes';
      });
    if (ticket !== sceneRequest) return;
    if (!rows.length) {
      status.textContent = 'No matching passes. Try earlier dates or a larger area. ';
      if (end!==recentWeeks()[1] || start!==recentWeeks(12)[0]) {
        status.append(btn('Search the last 12 weeks',()=>quickSearch(12)));
      }
      return;
    }
    const days=new Set(rows.map(r=>r.day)).size;
    status.textContent=rows.length+(rows.length===1?' pass available':' passes available')+' · '+
      (days===1?rows[0].day:days+' dates from '+rows[0].day+' to '+rows.at(-1).day)+' UTC.';
    if (error) {
      status.append(controller.signal.aborted?' Search stopped. Earlier dates may be missing.':' Incomplete search. Earlier dates could not be loaded.');
      retry();
    }
    $('comparison').textContent=(place || lat.toFixed(4)+', '+lon.toFixed(4))+' · '+km+' km across';
    compare(rows,bounds);
    status.append(' ',btn('View images ↓',()=>{
      $('compare').focus({preventScroll:true});
      $('compare').scrollIntoView({block:'start'});
    }));
  } catch (err) {
    if (ticket !== sceneRequest) return;
    status.textContent = controller.signal.aborted ? 'Search stopped.' : err.message==='Busy' ?
      'The catalogue is busy. Wait a minute before searching again.' :
      'The catalogue could not respond. You can still open the saved examples.';
    retry();
  } finally {
    if(ticket===sceneRequest)stop.hidden=true;
  }
};
