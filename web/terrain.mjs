import {$,btn,cls,el,opt,data,save} from './ui.mjs';
import {db,high,sample,middle,elevations} from './geography.mjs';

const base='data/terrain/';
const missing=-32768;
const clamp=(v,top)=>Math.min(top,Math.max(0,v));
async function read(study,key) {
  const response=await fetch('./'+base+study.id+'-'+key+'.bin');
  if(!response.ok) throw Error('Missing grid');
  const buffer=await response.arrayBuffer();
  if(buffer.byteLength!==study.width*study.height*(key==='cdse'?4:2)) throw Error('Incomplete grid');
  if(key==='cdse') return new Uint8Array(buffer);
  const view=new DataView(buffer);
  return Int16Array.from({length:buffer.byteLength/2},(_,i)=>view.getInt16(i*2,true));
}

function paint(canvas,values,terrain) {
  const ctx=canvas.getContext('2d');
  const layer=ctx.createImageData(canvas.width,canvas.height);
  // Keep the middle 96% of heights legible in flat areas. The readout stays unclipped.
  let low,high;
  if(terrain) {
    const ordered=values.filter(v=>v!==missing).sort();
    low=ordered[Math.floor(ordered.length*.02)];
    high=ordered[Math.floor(ordered.length*.98)];
  }
  values.forEach((v,i)=>{
    if(terrain ? v===missing : !v) return;
    if(terrain) {
      const t=clamp((v-low)/Math.max(1,high-low),1);
      layer.data.set([18+220*t*t,60+159*t,107+65*Math.sin(t*Math.PI)-13*t,255],4*i);
    } else {
      // Keep one common display stretch for the two dates and both polarizations.
      const brightness=clamp(((v-1)*40/254-10)*255/25,255);
      layer.data.set([brightness,brightness,brightness,255],4*i);
    }
  });
  ctx.putImageData(layer,0,0);
  return terrain?'≤ '+low+' m → ≥ '+high+' m':'≤ −30 dB → ≥ −5 dB';
}

function profile(study,grids,x,y) {
  const {width:w,bounds:[west,,east]}=study;
  const rows=grids.map(g=>g.subarray(y*w,(y+1)*w));
  const [lo,hi]=elevations([...rows[0],...rows[1]]);
  const canvas=$('profile'), ctx=canvas.getContext('2d');
  const width=canvas.width,height=canvas.height;
  ctx.clearRect(0,0,width,height);
  if(!Number.isFinite(lo)) {
    $('cross-section').textContent='No height samples at this latitude.';
    return;
  }
  const note=west.toFixed(2)+'° to '+east.toFixed(2)+'° longitude · '+lo+' to '+hi+' m · yellow line at the marker';
  $('cross-section').textContent=note;
  canvas.setAttribute('aria-label',note);
  const xpos=i=>(i+.5)*width/w;
  const ypos=v=>height-10-(height-20)*(v-lo)/Math.max(1,hi-lo);
  for(const h of [lo,(hi+lo)/2,hi]) {
    ctx.fillStyle='#597182';
    ctx.fillRect(0,ypos(h),width,1);
  }
  rows.forEach((row,j)=>{
    let start=true;
    ctx.beginPath();
    row.forEach((value,i)=>{
      if(value===missing) { start=true; return; }
      if(start) ctx.moveTo(xpos(i),ypos(value));
      else ctx.lineTo(xpos(i),ypos(value));
      start=false;
    });
    ctx.strokeStyle=j?'#ffaf88':'#7fe7d7';
    ctx.lineWidth=j?2:4;
    ctx.stroke();
  });
  ctx.fillStyle='#ffda35';
  ctx.fillRect(xpos(x)-1,0,3,height);
}

function render(study,edition,radar,nasa,cop) {
  const {width,height,dates}=study;
  const n=width*height;
  let {x,y}=sample(study,...Object.values(study.places)[0]);
  $('maps').replaceChildren();
  $('towns').replaceChildren();
  $('prompt').textContent=study.prompt;
  $('grid-note').textContent='Descending track '+study.track+' · '+dates.join(' and ')+' · '+study.granule+
    ' · saved '+edition+' (UTC). Colour saturates at the outer 2% of elevation values. Point readings use the full range.';
  const titles=dates.map(day=>day.slice(0,10));
  const maps=[...titles,'Elevation'].map((title,i)=>{
    const canvas=el('canvas'),marker=cls('span','marker'),legend=el('small'),reading=el('strong');
    canvas.width=width;
    canvas.height=height;
    canvas.tabIndex=0;
    canvas.setAttribute('aria-label',title+'. Use arrows to sample points.');
    canvas.onclick=ev=>{
      const r=canvas.getBoundingClientRect();
      move(Math.floor((ev.clientX-r.left)*width/r.width),Math.floor((ev.clientY-r.top)*height/r.height));
    };
    canvas.onkeydown=ev=>{
      const dir={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[ev.key];
      if(dir) {
        ev.preventDefault();
        const d=ev.shiftKey?10:1;
        move(x+d*dir[0],y+d*dir[1]);
      }
    };
    $('maps').append(el('div',el('h3',title,' ',reading),cls('div','raster',canvas,marker),
      cls('div',i===2?'scale heights':'scale'),legend));
    return {canvas,marker,reading,legend};
  });
  const surface=()=>$('surface').value==='nasa'?nasa:cop;
  function move(col,row) {
    x=clamp(col,width-1);
    y=clamp(row,height-1);
    const index=y*width+x,band=Number($('band').value);
    const [lon,lat]=middle(study,x,y);
    maps.forEach(({marker,reading},i)=>{
      marker.style.left=100*(x+.5)/width+'%';
      marker.style.top=100*(y+.5)/height+'%';
      reading.textContent=i===2?high(surface()[index]):db(radar[(i*n+index)*2+band]);
    });
    $('values').textContent=lat.toFixed(5)+', '+lon.toFixed(5)+' · '+titles[0]+' '+maps[0].reading.textContent+
      ' · '+titles[1]+' '+maps[1].reading.textContent+' · NASADEM '+high(nasa[index])+' · Copernicus '+high(cop[index]);
    profile(study,[nasa,cop],x,y);
  }
  function redraw() {
    const band=Number($('band').value);
    maps.forEach(({canvas,legend},i)=>{
      const array=i===2?surface():Uint8Array.from({length:n},(_,k)=>radar[(k+i*n)*2+band]);
      legend.textContent=paint(canvas,array,i===2);
    });
    move(x,y);
  }
  for(const [town,coord] of Object.entries(study.places)) {
    $('towns').append(btn(town,()=>{
      const p=sample(study,...coord);
      move(p.x,p.y);
    }));
  }
  $('profile').onclick=ev=>{
    const r=ev.currentTarget.getBoundingClientRect();
    move(Math.floor((ev.clientX-r.left)*width/r.width),y);
  };
  $('export').onclick=()=>{
    const lines=['longitude,latitude,nasadem_hgt_egm96_m,copernicus_glo90_egm2008_m,elevation_sources'];
    const credit='"NASA LP DAAC, NASADEM HGT v001. ESA GLO-90 via OpenTopography. '+$('dem-credit').textContent+'"';
    for(let k=0;k<width;k++) {
      const index=y*width+k;
      lines.push([...middle(study,k,y).map(c=>c.toFixed(6)),
        ...[nasa,cop].map(a=>a[index]===missing?'':a[index]),credit].join(','));
    }
    save(study.id+'-profile-'+y+'.csv',lines.join('\r\n')+'\r\n','text/csv');
  };
  $('band').onchange=$('surface').onchange=redraw;
  redraw();
}

export async function init() {
  const {studies,retrieved}=await data(base+'index.json');
  const select=$('study'),status=$('study-status');
  select.replaceChildren();
  studies.forEach((study,i)=>opt(select,i,study.name));
  let ticket=0;
  async function load() {
    const study=studies[select.value],id=++ticket;
    $('study-results').hidden=true;
    status.textContent='Loading '+study.name+'…';
    $('band').disabled=$('surface').disabled=true;
    try {
      const grids=await Promise.all(['cdse','nasa','opentopo'].map(provider=>read(study,provider)));
      if(id!==ticket)return;
      render(study,retrieved,...grids);
      $('band').disabled=$('surface').disabled=false;
      status.textContent='';
      $('study-results').hidden=false;
    } catch {
      if(id===ticket)status.replaceChildren('The study could not load. ',btn('Try again',load));
    }
  }
  select.onchange=load;
  await load();
}
