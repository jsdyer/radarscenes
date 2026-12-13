export const colours=['#7fe7d7','#ffbd76'];
const dark='#101d2d';

// Each outline is independently fitted to its frame. Correct the longitude scale
// for latitude so southern reservoirs do not look wider than they are.
export function outline(canvas,site,colour) {
  const {geometry,bbox:[west,south,east,north],lat}=site;
  if (!geometry || !['Polygon','MultiPolygon'].includes(geometry.type)) return false;
  const polygons = geometry.type==='Polygon' ? [geometry.coordinates] : geometry.coordinates;
  const ratio=Math.cos(lat*Math.PI/180), w=canvas.width=360,h=canvas.height=304;
  const scale=Math.min((w-25)/((east-west)*ratio),(h-25)/(north-south));
  const ctx=canvas.getContext('2d');
  ctx.fillStyle=colour;
  for (const polygon of polygons) {
    ctx.beginPath();
    for (const ring of polygon) {
      for (const [i,[lon,latitude]] of ring.entries()) {
        const x=w/2+(lon-site.lon)*ratio*scale,y=h/2-(latitude-lat)*scale;
        if (i===0) ctx.moveTo(x,y);
        else ctx.lineTo(x,y);
      }
      ctx.closePath();
    }
    ctx.fill('evenodd');
  }
  return true;
}

function svg(tag,attrs,content) {
  const node=document.createElementNS('http://www.w3.org/2000/svg',tag);
  for (const [key,value] of Object.entries(attrs)) node.setAttribute(key,value);
  if (content!==undefined) node.textContent=content;
  return node;
}

// Preserve gaps, including missing start/end years and missing monthly samples.
export function draw(container,sites,first,last,selected,choose) {
  const width=container.clientWidth, height=container.clientHeight;
  if (!width) return;
  const left=43, right=width-21, bottom=height-26, top=12;
  const x=year=>first===last?(left+right)/2:left+(year-first)*(right-left)/(last-first);
  const y=value=>bottom-value*(bottom-top)/100;
  const chart=svg('svg',{viewBox:[0,0,width,height].join(' ')});
  for (const level of [0,25,50,75,100]) {
    chart.append(svg('line',{x1:left,x2:right,y1:y(level),y2:y(level),stroke:'#537386'}),
      svg('text',{x:left-7,y:y(level)+4,'text-anchor':'end',fill:'#ddedf9'},level+'%'));
  }
  const ticks=Math.min(last-first,Math.max(1,Math.floor((right-left)/64)));
  for (let i=0;i<=ticks;i++) {
    const t=first+Math.round((last-first)*i/(ticks||1));
    chart.append(svg('text',{x:x(t),y:height-6,'text-anchor':'middle',fill:'#ddedf9'},t));
  }
  chart.append(svg('line',{x1:x(selected),x2:x(selected),y1:top-6,y2:bottom,
    stroke:'#fff','stroke-dasharray':'4 3'}));
  for (const [i,site] of sites.entries()) {
    if (!site) continue;
    let previous;
    const marks=[],colour=colours[i];
    for (let year=first;year<=last;year++) {
      const point=site.history.get(year);
      if (point && previous) chart.append(svg('line',{
        x1:x(year-1),x2:x(year),y1:y(previous.value),y2:y(point.value),
        stroke:colour,'stroke-width':2,'stroke-dasharray':i?'5 2':'none'}));
      if (point) {
        const r=year===selected?5:2.65;
        const attrs={fill:colour,stroke:year===selected?'white':dark,'stroke-width':year===selected?2:1};
        const mark=i?svg('rect',{x:x(year)-r,y:y(point.value)-r,width:2*r,height:2*r,...attrs}):
          svg('circle',{cx:x(year),cy:y(point.value),r,...attrs});
        mark.append(svg('title',{},site.name+' · '+year+' · '+point.value.toFixed(2)+'%'));
        marks.push(mark);
      }
      previous=point;
    }
    chart.append(...marks);
  }
  chart.onclick=event=>{
    const px=event.clientX-chart.getBoundingClientRect().left;
    choose(Math.max(first,Math.min(last,first+Math.round((px-left)/(right-left)*(last-first)))));
  };
  container.replaceChildren(chart);
}
