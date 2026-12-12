import {$, btn, cls, el, link, opt} from './ui.mjs';
import {limits, area, range, catalogue, items, bestPair, sameTrack, stac, radarURL, photoURL} from './geography.mjs';

let started = false;
const views = [...document.querySelectorAll('.views a')];
function show() {
  const requested = new URL(location.href).searchParams.get('view');
  const key = views.some(a => a.dataset.tab === requested) ? requested : 'original';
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
    if (a.dataset.tab === 'original') url.searchParams.delete('view');
    else url.searchParams.set('view',a.dataset.tab);
    history.pushState(null,'',url);
    show();
  }
};
window.addEventListener('popstate',show);
show();

const day = offset => new Date(Date.now()-offset*86400000).toISOString().slice(0,10);
$('end').max = $('start').max = day(0);
$('recent').onclick = () => {
  $('start').value = day(41);
  $('end').value = day(0);
  clearResults();
};
let placeRequest = 0, sceneRequest = 0;
function clearResults() {
  ++sceneRequest;
  $('compare').hidden = true;
  $('scene-status').textContent = '';
}
$('lookup').oninput = clearResults;
async function getJSON(url) {
  const response = await fetch(url,{credentials:'omit',signal:AbortSignal.timeout(24000)});
  if (!response.ok) throw Error('Unavailable');
  return response.json();
}
$('town').oninput = () => {
  ++placeRequest;
  $('matches').replaceChildren();
  $('places-status').textContent = '';
};
$('geocode').onsubmit = async event => {
  event.preventDefault();
  const name = $('town').value.trim(), msg = $('places-status'), ticket = ++placeRequest;
  $('matches').replaceChildren();
  msg.textContent = 'Looking for places…';
  try {
    const query = new URLSearchParams({name,count:10,language:'en',format:'json'});
    const results = await getJSON('https://geocoding-api.open-meteo.com/v1/search?' + query);
    if (ticket !== placeRequest) return;
    const matches = (results.results||[]).filter(r=>area(r.latitude,r.longitude,limits.minKm));
    msg.textContent = matches.length ? 'Choose a place to fill the coordinates.' :
      'No matching place. Try a larger nearby town or enter the coordinates.';
    for (const hit of matches) {
      const title = [hit.name, hit.admin1, hit.country].filter(Boolean).join(', ');
      $('matches').append(btn(title,() => {
        clearResults();
        $('lat-search').value = hit.latitude;
        $('lon-search').value = hit.longitude;
        msg.textContent = title + ' selected. Check the dates, then search Sentinel-1.';
        $('matches').replaceChildren();
        $('lat-search').focus();
      }));
    }
  } catch {
    if (ticket === placeRequest) msg.textContent = 'Place search unavailable. You can still enter coordinates.';
  }
};

function image(label,url) {
  const img = el('img'), note = el('span','Loading…');
  img.alt = label;
  img.width = img.height = 640;
  img.onload = () => note.remove();
  img.onerror = () => {
    img.hidden = true;
    note.textContent = 'This image is unavailable. Try another pass or a smaller area.';
  };
  img.referrerPolicy = 'no-referrer';
  img.src = url;
  return cls('div','preview',link(label,url),note,img);
}

function compare(rows,bounds) {
  const choices = bestPair(rows), slots=[];
  $('pair').replaceChildren();
  function draw(index) {
    const r = rows[choices[index]];
    const slot = slots[index];
    slot.replaceChildren(image('Radar · '+r.band.toUpperCase()+' · '+r.day,radarURL(bounds,r)));
    if ($('photos').checked) slot.append(image('True colour · '+r.day,photoURL(bounds,r.day)));
    slot.append(link('Acquisition record ↗',stac+'collections/sentinel-1-rtc/items/'+r.id));
    const [a,b] = choices.map(i=>rows[i]);
    $('pairs').textContent = a.id === b.id ? 'One pass selected. Pick different dates to compare.' :
      sameTrack(a,b) ? 'Matched geometry · track '+a.track+', '+a.state+', '+a.band.toUpperCase()+'.' :
      'Viewing geometry differs. Brightness may change with the orbit or polarization. Try matching the track numbers and direction.';
  }
  choices.forEach((selected,i) => {
    const sel = el('select'), slot = el('div');
    slots.push(slot);
    rows.forEach((r,k)=>opt(sel,k,r.day+' · '+r.clock+' UTC · '+r.track+' '+r.state+' · '+r.band.toUpperCase()+(r.center?'':' · edge')));
    sel.value = selected;
    sel.onchange = () => {choices[i]=Number(sel.value); draw(i);};
    $('pair').append(el('div',el('label',i?'Compare with':'First pass',sel),slot));
    draw(i);
  });
  $('photos').onchange = () => choices.forEach((_,i)=>draw(i));
  $('compare').hidden=false;
}

$('lookup').onsubmit = async event => {
  event.preventDefault();
  clearResults();
  const ticket = sceneRequest, status = $('scene-status');
  const [lat,lon,km] = ['lat-search','lon-search','km'].map(id=>$(id).valueAsNumber);
  const start = $('start').value, end = $('end').value, bounds = area(lat,lon,km);
  if (!bounds) {
    status.textContent = 'Use a smaller area that stays clear of the 180° meridian.';
    return;
  }
  if (!range(start,end)) {
    status.textContent = 'Choose dates in order, at most 92 days apart, ending today or earlier.';
    return;
  }
  status.textContent = 'Searching the radar catalogue…';
  try {
    const result = await getJSON(catalogue(bounds,start,end));
    if (ticket !== sceneRequest) return;
    const rows = items(result,lat,lon);
    if (!rows.length) {
      status.textContent = 'No matching passes. Try an earlier month, a longer period or a larger area.';
      return;
    }
    status.textContent = rows.length+(rows.length===1?' pass available':' passes available')+(result.features.length===limits.results?' from the first '+limits.results+' results. Narrow the dates to see more.':'.');
    $('comparison').textContent = km+' km around '+lat.toFixed(4)+', '+lon.toFixed(4);
    compare(rows,bounds);
  } catch {
    if (ticket === sceneRequest) status.textContent = 'The catalogue could not respond. Try again or open a saved study under Radar & elevation.';
  }
};
