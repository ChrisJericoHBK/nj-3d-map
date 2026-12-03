/* North-up regional atlas. Coordinates use the same local metres as the flying scene. */
(() => {
  "use strict";
  const panel = document.querySelector("#atlas");
  const canvas = document.querySelector("#atlasCanvas");
  const mini = document.querySelector("#mini");
  if (!panel || !canvas || !mini) return;
  const ctx = canvas.getContext("2d");
  const miniCtx = mini.getContext("2d");
  const regions = window.NJdistricts;
  const terrain = window.NJterrain;
  const guide = window.NJguide || {};
  const records = [...window.NJsites, ...window.NJAtlasPlaces.catalogue.map(r=>{
    const [x,y]=NJAtlasPlaces.positionFor(r);return {...r,x,y,navRecord:true};
  })];
  const photo = new Image();
  const pointers = new Map();
  const $ = (s) => panel.querySelector(s);
  const names = rec => guide[rec.key]?.title || rec.name;
  const scopeOf = rec => guide[rec.key]?.area || rec.area || "";
  const tagOf = rec => rec.key ? "独立精模" : rec.tag;
  const clamp = (v, a, b) => Math.max(a, Math.min(b,v));
  const camera = {x:0, y:0, scale:0};
  const frame = {width:0,height:0};
  let focusArea = "", options = [], hits = [], focusPoint = null, freePick=false;
  const tileCache = new Map();
  const tileIds = new Set(terrain.tiles.map(t=>t[0]));
  let drag = null, gesture = null, writing = false, opener = null, cachedMini = "";
  const limits = {left:Infinity,right:-Infinity,bottom:Infinity,top:-Infinity};
  const districtPaths = regions.map(region => {
    const path = new Path2D();
    const b = {left:Infinity,right:-Infinity,bottom:Infinity,top:-Infinity};
    for (const ring of region.rings) {
      ring.forEach(([x,y], i) => {
        if (i) path.lineTo(x,-y); else path.moveTo(x,-y);
        b.left=Math.min(b.left,x);b.right=Math.max(b.right,x);
        b.bottom=Math.min(b.bottom,y);b.top=Math.max(b.top,y);
      });
      path.closePath();
    }
    limits.left=Math.min(limits.left,b.left);limits.right=Math.max(limits.right,b.right);
    limits.bottom=Math.min(limits.bottom,b.bottom);limits.top=Math.max(limits.top,b.top);
    return {region,path,bounds:b};
  });
  const cityPath = new Path2D();
  districtPaths.forEach(r => cityPath.addPath(r.path));
  const css = document.createElement("style");
  css.textContent = `
  #atlas .region-body{display:flex;min-height:0;flex:1;border-top:1px solid #bec5b2}
  #atlas .region-map{flex:1;position:relative;min-width:0;min-height:0;overflow:hidden;background:#e8e8da}
  #atlasCanvas{display:block;width:100%;height:100%;cursor:grab;outline-offset:-3px}
  #atlasCanvas:active{cursor:grabbing}
  #atlas .region-index{display:flex;flex-direction:column;width:215px;min-width:165px;background:#f4f2e8;border-left:1px solid #c1c6b7}
  #atlas .region-select{background:#f8f6ed;border:1px solid #c3c7b8;border-radius:3px;padding:7px 8px;width:100%;font:inherit;color:#254035}
  #atlas .region-filter{padding:13px 13px 10px;font-size:12px}
  #atlas .region-count{padding:3px 14px 8px;margin:0;font-size:11px;color:#5a6d60;letter-spacing:.35px}
  #atlas .region-list{margin:0;padding:0 8px 12px;list-style:none;overflow:auto;scrollbar-width:thin;min-height:0}
  #atlas .region-list button{display:block;text-align:left;width:100%;padding:8px 6px;border-bottom:1px solid #d9dbce;font-size:12px;line-height:1.45}
  #atlas .region-list button:hover{background:#e3e7d9}
  #atlas .region-list small{display:block;font-size:10px;color:#607366;margin-bottom:1px;letter-spacing:.4px}
  #atlas .region-list .model small{color:#995431}
  #atlas .region-controls{position:absolute;top:11px;left:11px;display:flex;border:1px solid #a6ac98;border-radius:3px;box-shadow:0 2px 5px #263a281c;overflow:hidden}
  #atlas .region-controls button{background:#f6f5ecec;min-width:32px;height:31px;font-size:16px;line-height:22px}
  #atlas .region-controls button+button{border-left:1px solid #c7cbbd}
  #atlas .region-controls .fit{font-size:11px;padding:0 10px}
  #atlas .region-popup{position:absolute;z-index:1;background:#f8f6ed;border:1px solid #b8beb0;border-radius:4px;box-shadow:0 3px 14px #223c2b23;padding:10px 12px;max-width:235px;font-size:12px;color:#20372b}
  #atlas .region-popup strong{display:block;margin-bottom:6px}.region-popup button{font-size:12px}
  #atlas .region-popup .takeoff{margin-top:2px;background:#284837;color:#fffaf0;border-radius:2px;padding:6px 9px}
  #atlas .region-popup .popup-item{display:block;text-align:left;width:100%;padding:5px 0}
  #atlas .region-popup .popup-list{max-height:150px;min-width:120px;overflow:auto;overscroll-behavior:contain}
  #atlas .region-popup .dismiss{position:absolute;right:5px;top:3px;font-size:15px}
  #atlas .region-popup strong{padding-right:15px}
  @media(max-width:1000px){#atlas .region-index{width:178px}}
  @media(max-width:770px){#atlas .region-index{display:none}#atlas .map-head{padding:8px 13px}#atlas .map-foot span:first-child{display:none}#atlas .map-foot{justify-content:center}}
  `;
  document.head.appendChild(css);
  const body = document.createElement("div");
  body.className = "region-body";
  body.innerHTML = `<div class="region-map"><div class="region-controls"><button type="button" class="fit" aria-label="显示南京全市">全市</button><button type="button" class="plus" aria-label="放大地图">＋</button><button type="button" class="minus" aria-label="缩小地图">−</button><button type="button" class="fit pick" aria-pressed="false">选点起飞</button><button type="button" class="mobile-index-toggle" aria-controls="mobileDistrictIndex" aria-expanded="false">按区浏览</button></div><div class="region-popup" hidden></div></div><div class="region-index" id="mobileDistrictIndex"><div class="region-filter"><select class="region-select" aria-label="按行政区浏览"></select></div><p class="region-count" aria-live="polite"></p><ul class="region-list"></ul></div>`;
  panel.insertBefore(body,canvas);
  const mapBox=$(".region-map"), popup=$(".region-popup"), list=$(".region-list"), select=$(".region-select"), count=$(".region-count");
  mapBox.insertBefore(canvas,mapBox.firstChild);
  const indexToggle=$(".mobile-index-toggle");
  function mobileIndex(open){
    body.classList.toggle("show-index",open);indexToggle.setAttribute("aria-expanded",String(open));indexToggle.textContent=open?"收起列表":"按区浏览";
  }
  indexToggle.onclick=()=>mobileIndex(!body.classList.contains("show-index"));
  canvas.tabIndex=0;
  canvas.setAttribute("aria-label","南京全域地图。方向键平移，加减键缩放，回车选择地图中心。");
  select.add(new Option("全市 · 精选地标",""));
  regions.forEach(r=>select.add(new Option(r.name,r.name)));
  function inside(x,y) {
    for (const r of districtPaths) {
      if (x<r.bounds.left || x>r.bounds.right || y<r.bounds.bottom || y>r.bounds.top) continue;
      let flag=false;
      for (const ring of r.region.rings) {
        for (let i=0,j=ring.length-1;i<ring.length;j=i++) {
          const [a,b]=ring[i], [c,d]=ring[j];
          if ((b>y)!==(d>y) && x<(c-a)*(y-b)/(d-b)+a) flag=!flag;
        }
      }
      if (flag)return r.region.name;
    }
    return "";
  }
  function rowButton(rec, container, inPopup=false) {
    const item=document.createElement("button"); item.type="button";
    if (inPopup) {item.className="popup-item";item.textContent=names(rec);}
    else {
      item.className=rec.key?"model":"";
      const sub=document.createElement("small");sub.textContent=tagOf(rec)+" · "+scopeOf(rec);
      item.append(sub,document.createTextNode(names(rec)));
    }
    item.addEventListener("click",()=>{ closeAtlas(); (window.atlasOpen || window.NJengine?.open)?.(rec); });
    container.appendChild(item);
  }
  function showIndex(items, title) {
    count.textContent=title+" · "+items.length+" 处";
    list.replaceChildren();
    const fragment=document.createDocumentFragment();
    items.forEach(rec=>{const li=document.createElement("li");rowButton(rec,li);fragment.appendChild(li);});
    list.appendChild(fragment);list.scrollTop=0;
  }
  function districtIndex() {
    options=focusArea?records.filter(r=>scopeOf(r).includes(focusArea)):window.NJsites;
    showIndex(options,focusArea || "独立建筑模型");
  }
  function onScreen(x,y){
    return [(x-camera.x)*camera.scale+frame.width/2,(camera.y-y)*camera.scale+frame.height/2];
  }
  function toWorld(u,v){
    return [camera.x+(u-frame.width/2)/camera.scale,camera.y-(v-frame.height/2)/camera.scale];
  }
  function fit(box=limits) {
    const w=Math.max(1,frame.width-46),h=Math.max(1,frame.height-46);
    const s=Math.min(w/Math.max(1,box.right-box.left),h/Math.max(1,box.top-box.bottom));
    camera.x=(box.left+box.right)/2;camera.y=(box.top+box.bottom)/2;camera.scale=s;
  }
  function baseScale(){return Math.min((frame.width-40)/(limits.right-limits.left),(frame.height-40)/(limits.top-limits.bottom));}
  function hidePopup(reset=false) {
    popup.hidden=true;focusPoint=null;
    if(reset)districtIndex();
  }
  function constrain(){
    const mx=frame.width/(camera.scale*3),my=frame.height/(camera.scale*3);
    camera.x=clamp(camera.x,limits.left-mx,limits.right+mx);camera.y=clamp(camera.y,limits.bottom-my,limits.top+my);
  }
  function zoomAt(u,v,factor){
    const [x,y]=toWorld(u,v);
    camera.scale=clamp(camera.scale*factor,Math.max(.0001,baseScale()*.8),.85);
    camera.x=x-(u-frame.width/2)/camera.scale;camera.y=y+(v-frame.height/2)/camera.scale;
    constrain();hidePopup(); schedule();
  }
  function sizeCanvas(el,c,w,h) {
    const dpr=Math.min(2,devicePixelRatio||1);
    if(el.width!==Math.round(w*dpr)||el.height!==Math.round(h*dpr)){el.width=Math.round(w*dpr);el.height=Math.round(h*dpr);}
    c.setTransform(dpr,0,0,dpr,0,0);return dpr;
  }
  function resize(){
    if(panel.hidden)return;
    const rect=canvas.getBoundingClientRect();if(rect.width<1||rect.height<1)return;
    const first=!camera.scale;const oldBase=baseScale();const factor=oldBase>0?camera.scale/oldBase:1;
    frame.width=rect.width;frame.height=rect.height;
    sizeCanvas(canvas,ctx,rect.width,rect.height);
    if(first)fit();else camera.scale=clamp(baseScale()*factor,.0001,.85);
    hidePopup();schedule();
  }
  function schedule(){if(writing||panel.hidden)return;writing=true;requestAnimationFrame(()=>{writing=false;if(!panel.hidden)draw();});}
  function snapDistance(target){
    const p=10**Math.floor(Math.log10(target));const n=target/p;return (n>=5?5:n>=2?2:1)*p;
  }
  function basemap(c,w,h,cam,dark=false) {
    c.save();c.translate(w/2,h/2);c.scale(cam.scale,cam.scale);c.translate(-cam.x,cam.y);
    c.fillStyle=dark?"#546a53":"#c5cbb6";c.fill(cityPath);
    if (photo.complete&&photo.naturalWidth) {
      c.save();c.clip(cityPath);
      c.globalAlpha=dark?.62:.68;c.drawImage(photo,terrain.xmin*terrain.tile,-terrain.yend*terrain.tile,
        (terrain.xend-terrain.xmin)*terrain.tile,(terrain.yend-terrain.ymin)*terrain.tile);
      if (!dark && cam.scale>.026) {
        const t=terrain.tile,xMin=Math.floor((cam.x-w/(2*cam.scale))/t),xMax=Math.floor((cam.x+w/(2*cam.scale))/t);
        const yMin=Math.floor((cam.y-h/(2*cam.scale))/t),yMax=Math.floor((cam.y+h/(2*cam.scale))/t);
        let requests=0;
        for(let y=yMin;y<=yMax;y++)for(let x=xMin;x<=xMax;x++){
          const id=x+"_"+y;if(!tileIds.has(id))continue;
          let pic=tileCache.get(id);
          if(!pic && requests<8){
            requests++;pic=new Image();pic.onload=schedule;pic.src="data/tiles/"+id+".jpg";tileCache.set(id,pic);
            if(tileCache.size>88)tileCache.delete(tileCache.keys().next().value);
          }
          if(pic?.complete && pic.naturalWidth)c.drawImage(pic,x*t,-(y+1)*t,t,t);
        }
      }
      c.restore();
    }
    for(const r of districtPaths){
      if(!dark&&focusArea===r.region.name){c.fillStyle="#d6be6c22";c.fill(r.path);}
      c.strokeStyle=dark?"#d6dcc28c":"#f0f1e2";c.lineWidth=(dark?.68:1.65)/cam.scale;c.stroke(r.path);
      if(!dark){c.strokeStyle="#364c3fbd";c.lineWidth=.65/cam.scale;c.stroke(r.path);}
    }
    c.restore();
  }
  window.NJMetroBasemap=basemap;
  function groupMarkers(){
    const cells=new Map();
    const s=camera.scale;const cell=s<.009?37:s<.05?28:22;
    const recordsDrawn=focusArea?records.filter(r=>scopeOf(r).includes(focusArea)):records;
    for(const rec of recordsDrawn) {
      const [u,v]=onScreen(rec.x,rec.y);
      if(u<-18||v<-18||u>frame.width+18||v>frame.height+18)continue;
      // Cells are anchored to world space, so a small pan cannot reshuffle every point.
      const k=Math.floor(rec.x*s/cell)+","+Math.floor(rec.y*s/cell);
      let h=cells.get(k);if(!h){h={sumX:0,sumY:0,weight:0,records:[],model:false};cells.set(k,h);}
      const weight=rec.key?8:1;
      h.sumX+=u*weight;h.sumY+=v*weight;h.weight+=weight;h.records.push(rec);h.model||=!!rec.key;
    }
    hits=[...cells.values()].map(h=>({...h,u:h.sumX/h.weight,v:h.sumY/h.weight}));
    hits.sort((a,b)=>Number(a.model)-Number(b.model));
  }
  function marker(h) {
    const dense=h.records.length>1,low=camera.scale<.012;
    const radius=h.model?(dense?8:6):dense?(low?4:6):(low?2.4:3.9);
    ctx.beginPath();ctx.arc(h.u,h.v,radius,0,Math.PI*2);
    ctx.fillStyle=h.model?"#ae5e36":dense?"#496658":"#637c64";ctx.fill();
    ctx.lineWidth=h.model?1.5:.95;ctx.strokeStyle="#faf5df";ctx.stroke();
    if(dense&&(!low||h.model)){
      ctx.textAlign="center";ctx.textBaseline="middle";ctx.font="bold "+(h.model?9:8)+"px Arial";
      ctx.fillStyle="#fff9e9";ctx.fillText(h.records.length>99?"99+":String(h.records.length),h.u,h.v+.4);
    }
    if(camera.scale>.07&&h.model&&!dense) {
      ctx.textAlign="left";ctx.textBaseline="middle";ctx.font="600 12px Microsoft YaHei, sans-serif";
      const label=names(h.records[0]);ctx.strokeStyle="#f6f3e8";ctx.lineWidth=3;ctx.strokeText(label,h.u+9,h.v);
      ctx.fillStyle="#6a3925";ctx.fillText(label,h.u+9,h.v);
    }
  }
  function labelRegions(){
    const boxes=[];
    const order=[...districtPaths].sort((a,b)=>(b.bounds.top-b.bounds.bottom)-(a.bounds.top-a.bounds.bottom));
    for (const {region:r} of order){
      const [u,v]=onScreen(r.x,r.y);if(u<-20||v<-16||u>frame.width+20||v>frame.height+16)continue;
      const font=camera.scale<.006?11:13;ctx.font="bold "+font+"px Microsoft YaHei, sans-serif";
      const ww=ctx.measureText(r.name).width/2+4;
      const slots=[[0,-12],[0,15],[-25,-10],[26,14],[-32,19],[33,-22],[-44,-26],[42,31]];
      const candidate=slots.find(([a,b])=>!boxes.some(([l,t,w,h])=>u+a+ww>l&&u+a-ww<l+w&&v+b+7>t&&v+b-7<t+h));
      if(!candidate)continue;
      const [dx,dy]=candidate;boxes.push([u+dx-ww,v+dy-7,ww*2,14]);
      if(Math.abs(dx)>12){ctx.beginPath();ctx.moveTo(u,v);ctx.lineTo(u+dx,v+dy);ctx.strokeStyle="#4b5b4a9c";ctx.lineWidth=.75;ctx.stroke();}
      ctx.textAlign="center";ctx.textBaseline="middle";ctx.strokeStyle="#eeeede";ctx.lineWidth=3.7;
      ctx.strokeText(r.name,u+dx,v+dy);ctx.fillStyle="#314b3c";ctx.fillText(r.name,u+dx,v+dy);
    }
  }
  function location(){
    const e=window.NJengine;if(!e)return null;
    const [x,y]=e.getCenter();return {x,y};
  }
  function arrow(c,u,v,heading,dark=false){
    c.save();c.translate(u,v);c.rotate(heading||0);
    c.beginPath();c.moveTo(0,-9);c.lineTo(5.7,5.6);c.lineTo(0,3.0);c.lineTo(-5.7,5.6);c.closePath();
    c.lineWidth=1.6;c.strokeStyle=dark?"#15352c":"#faf5df";c.stroke();c.fillStyle=dark?"#ffcf79":"#8d4026";c.fill();c.restore();
  }
  function draw(){
    const w=frame.width,h=frame.height;if(!w||!h)return;sizeCanvas(canvas,ctx,w,h);
    ctx.clearRect(0,0,w,h);ctx.fillStyle="#e9eadf";ctx.fillRect(0,0,w,h);
    const step=snapDistance(85/camera.scale), [west,north]=toWorld(0,0), [east,south]=toWorld(w,h);
    ctx.strokeStyle="#66765c24";ctx.lineWidth=.7;ctx.setLineDash([2,5]);ctx.beginPath();
    for(let x=Math.ceil(west/step)*step;x<east;x+=step){const [u]=onScreen(x,0);ctx.moveTo(u,0);ctx.lineTo(u,h);}
    for(let y=Math.ceil(south/step)*step;y<north;y+=step){const [,v]=onScreen(0,y);ctx.moveTo(0,v);ctx.lineTo(w,v);}
    ctx.stroke();ctx.setLineDash([]);
    basemap(ctx,w,h,camera);window.NJMetroPanel?.drawOverlay(ctx,onScreen,camera.scale);groupMarkers();hits.forEach(marker);labelRegions();
    const loc=location();if(loc){const [u,v]=onScreen(loc.x,loc.y);arrow(ctx,u,v,window.NJengine.state.yaw);}
    if(focusPoint){const [u,v]=onScreen(...focusPoint);ctx.strokeStyle="#934c2d";ctx.lineWidth=1.4;ctx.beginPath();ctx.arc(u,v,7,0,2*Math.PI);ctx.stroke();}
    ctx.font="11px Georgia, serif";ctx.textAlign="center";ctx.fillStyle="#445548";ctx.fillText("N",w-22,19);
    ctx.beginPath();ctx.moveTo(w-22,24);ctx.lineTo(w-26,40);ctx.lineTo(w-22,36);ctx.lineTo(w-18,40);ctx.closePath();ctx.fill();
    const scale=snapDistance(Math.min(95,w*.23)/camera.scale),len=scale*camera.scale;
    ctx.strokeStyle="#334b3b";ctx.lineWidth=1.4;ctx.beginPath();ctx.moveTo(13,h-18);ctx.lineTo(13,h-14);
    ctx.lineTo(13+len,h-14);ctx.lineTo(13+len,h-18);ctx.stroke();
    ctx.textAlign="left";ctx.font="10px Arial";ctx.fillText(scale>=1000?(scale/1000)+" km":scale+" m",13,h-22);
  }
  function placeBubble(u,v) {
    popup.hidden=false;
    popup.style.left=clamp(u+13,4,Math.max(4,frame.width-popup.offsetWidth-5))+"px";
    popup.style.top=clamp(v+8,4,Math.max(4,frame.height-popup.offsetHeight-5))+"px";
  }
  function chosen(u,v) {
    const near=hits.filter(h=>Math.hypot(h.u-u,h.v-v)<(h.model||h.records.length>1?12:8))
      .sort((a,b)=>Math.hypot(a.u-u,a.v-v)-Math.hypot(b.u-u,b.v-v));
    popup.replaceChildren();
    const dismiss=document.createElement("button");dismiss.className="dismiss";dismiss.type="button";dismiss.textContent="×";
    dismiss.setAttribute("aria-label","收起地点选择");dismiss.onclick=()=>{hidePopup(true);schedule();};
    const header=document.createElement("strong");popup.append(header,dismiss);
    const [x,y]=toWorld(u,v);focusPoint=[x,y];
    const picked=freePick?[]:near.flatMap(h=>h.records);
    if(!freePick&&camera.scale>.012&&window.NJMetro){const station=NJMetro.stations.map(s=>[s,Math.hypot(...onScreen(s.x,s.y).map((p,i)=>p-[u,v][i]))]).sort((a,b)=>a[1]-b[1])[0];
      if(station&&station[1]<9)picked.unshift(station[0])}
    if(picked.length){
      if(picked.length===1){closeAtlas();(window.atlasOpen||window.NJengine?.open)?.(picked[0]);return;}
      picked.sort((a,b)=>Number(!!b.key)-Number(!!a.key)||names(a).localeCompare(names(b),"zh-CN"));
      header.textContent="附近 "+picked.length+" 处";
      const box=document.createElement("div");box.className="popup-list";popup.appendChild(box);
      picked.forEach(rec=>rowButton(rec,box,true));showIndex(picked,"地图选区");
    } else {
      const area=inside(x,y);
      header.textContent=area?area+" · 地图选点":"南京市界以外";
      if(area){
        const btn=document.createElement("button");btn.type="button";btn.className="takeoff";btn.textContent="从这里起飞 ↗";
        btn.onclick=()=>{closeAtlas();(window.atlasFly||window.NJengine?.flyTo)?.({name:area+"选点",x,y,area,mapPoint:true});};
        popup.appendChild(btn);
      }
    }
    placeBubble(u,v);schedule();
  }
  function openAtlas(e){
    opener=e?.currentTarget||document.querySelector("#mapOpen");
    if(!panel.hidden){closeAtlas();return;}
    window.dispatchEvent(new CustomEvent("atlas-opening",{detail:"map"}));
    panel.hidden=false;resize();districtIndex();schedule();canvas.focus({preventScroll:true});
  }
  function closeAtlas(){
    mobileIndex(false);
    hidePopup();panel.hidden=true;drag=null;gesture=null;pointers.clear();setFreePick(false);
    if(opener)opener.focus({preventScroll:true});
  }
  function resetMap(){focusArea="";select.value="";hidePopup();fit();districtIndex();schedule();}
  function setFreePick(v){freePick=v;const b=$(".pick");b.setAttribute("aria-pressed",String(v));
    b.style.background=v?"#294e3c":"";b.style.color=v?"#fff9e9":"";canvas.style.cursor=v?"crosshair":"";}
  $(".pick").onclick=()=>{hidePopup();setFreePick(!freePick);schedule();};
  $(".fit").onclick=resetMap;
  $(".plus").onclick=()=>zoomAt(frame.width/2,frame.height/2,1.75);
  $(".minus").onclick=()=>zoomAt(frame.width/2,frame.height/2,1/1.75);
  select.onchange=()=>{focusArea=select.value;hidePopup();fit(districtPaths.find(r=>r.region.name===focusArea)?.bounds||limits);districtIndex();schedule();};
  function cursor(e){const b=canvas.getBoundingClientRect();return [e.clientX-b.left,e.clientY-b.top];}
  function pinch(){const [p,q]=[...pointers.values()];return {u:(p[0]+q[0])/2,v:(p[1]+q[1])/2,d:Math.max(1,Math.hypot(p[0]-q[0],p[1]-q[1]))};}
  canvas.onpointerdown=e=>{
    if(e.button!==0)return;
    const p=cursor(e);canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,p);
    if(pointers.size>1){gesture=pinch();drag=null;return;}
    drag={start:p,last:p,moved:false};
  };
  canvas.onpointermove=e=>{
    if(!pointers.has(e.pointerId))return;
    const p=cursor(e);pointers.set(e.pointerId,p);
    if(pointers.size>1){
      const next=pinch();if(gesture){const [x,y]=toWorld(gesture.u,gesture.v);zoomAt(gesture.u,gesture.v,next.d/gesture.d);
        camera.x=x-(next.u-frame.width/2)/camera.scale;camera.y=y+(next.v-frame.height/2)/camera.scale;constrain();}
      gesture=next;return;
    }
    if(!drag)return;
    drag.moved ||= Math.hypot(p[0]-drag.start[0],p[1]-drag.start[1])>4;
    if(drag.moved){hidePopup();camera.x-=(p[0]-drag.last[0])/camera.scale;camera.y+=(p[1]-drag.last[1])/camera.scale;constrain();schedule();}
    drag.last=p;
  };
  canvas.onpointerup=e=>{
    const p=cursor(e), click=drag&&!drag.moved&&!gesture;pointers.delete(e.pointerId);drag=null;
    if(!pointers.size)gesture=null;
    if(click)chosen(...p);
  };
  canvas.onpointercancel=e=>{pointers.delete(e.pointerId);drag=null;gesture=null;};
  canvas.addEventListener("wheel",e=>{e.preventDefault();zoomAt(...cursor(e),Math.exp(-clamp(e.deltaY,-250,250)*.0025));},{passive:false});
  canvas.onkeydown=e=>{
    if(e.key==="+"||e.key==="="||e.key==="-"){e.preventDefault();zoomAt(frame.width/2,frame.height/2,e.key==="-"?.70:1.43);return;}
    const d={ArrowUp:[0,1],ArrowDown:[0,-1],ArrowRight:[1,0],ArrowLeft:[-1,0]}[e.key];
    if(d){e.preventDefault();hidePopup();camera.x+=d[0]*60/camera.scale;camera.y+=d[1]*60/camera.scale;constrain();schedule();}
    if(e.key==="Enter"){e.preventDefault();chosen(frame.width/2,frame.height/2);}
    if(e.key==="Home"){e.preventDefault();resetMap();}
  };
  addEventListener("keydown",e=>{if(e.key==="Escape"&&!panel.hidden){e.preventDefault();closeAtlas();}});
  function minimap(force=false){
    const rect=mini.getBoundingClientRect(),w=rect.width,h=rect.height;if(w<=0||h<=0)return;
    const loc=location(),yaw=window.NJengine?.state?.yaw||0;
    const stamp=[Math.round((loc?.x||0)/40),Math.round((loc?.y||0)/40),Math.round(yaw*30),w,h].join("/");
    if(!force&&cachedMini===stamp)return;cachedMini=stamp;
    sizeCanvas(mini,miniCtx,w,h);miniCtx.clearRect(0,0,w,h);
    const cam={x:(limits.left+limits.right)/2,y:(limits.top+limits.bottom)/2,
      scale:Math.min((w-12)/(limits.right-limits.left),(h-5)/(limits.top-limits.bottom))};
    basemap(miniCtx,w,h,cam,true);
    if(loc)arrow(miniCtx,(loc.x-cam.x)*cam.scale+w/2,(cam.y-loc.y)*cam.scale+h/2,yaw,true);
  }
  photo.onload=()=>{schedule();minimap(true);};photo.src="data:image/jpeg;base64,"+terrain.img;
  document.querySelector("#mapOpen").onclick=openAtlas;document.querySelector("#miniOpen").onclick=openAtlas;
  document.querySelector("#mapClose").onclick=closeAtlas;
  new ResizeObserver(resize).observe(mapBox);
  addEventListener("atlas-hud",()=>{minimap();});
  addEventListener("resize",()=>{resize();minimap(true);});
  minimap(true);
  document.documentElement.dataset.mapReady='true';window.NJStartup?.moduleReady();
})();
