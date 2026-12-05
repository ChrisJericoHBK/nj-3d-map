(() => {
  'use strict';
  const M=window.NJMetro;if(!M)return;
  const panel=document.createElement('dialog');panel.id='metroPanel';panel.setAttribute('aria-labelledby','metroHeading');
  panel.innerHTML='<header class="m-head"><div><h2 id="metroHeading">南京地铁</h2><p class="m-total"></p></div><button type="button" class="m-close" aria-label="关闭地铁地图">关闭 ×</button></header>'+
    '<div class="m-layout"><section class="m-side" aria-label="线路与车站"><div class="m-controls"><select class="m-line" aria-label="选择地铁线路"></select><input type="search" class="m-search" aria-label="搜索全网站名" placeholder="搜索全网站名"></div><p class="m-count" aria-live="polite"></p><ol class="m-stops" aria-label="车站列表"></ol></section>'+
    '<div class="m-main"><div class="m-plot"><canvas aria-label="南京地铁地理线路图，可点击车站或使用车站列表" tabindex="0"></canvas><div class="m-mapcaption" hidden></div><div class="m-maptools"><button class="m-local" aria-pressed="false">站口图</button><button class="m-fit" title="适配当前线路">全线</button><button class="m-in" aria-label="放大线路图">＋</button><button class="m-out" aria-label="缩小线路图">−</button></div></div><section class="m-station" aria-live="polite"></section></div></div>'+
    '<div class="m-foot"><span>© OpenStreetMap 贡献者 · Overture Maps · Copernicus</span><span>地理线路图　/　拖动平移 · 滚轮或双指缩放</span></div>';
  document.body.append(panel);
  const $=s=>panel.querySelector(s),lineSelect=$('.m-line'),search=$('.m-search'),list=$('.m-stops'),card=$('.m-station'),canvas=$('canvas'),ctx=canvas.getContext('2d');
  const tag=(name,cls,txt)=>{const v=document.createElement(name);if(cls)v.className=cls;if(txt!==undefined)v.textContent=txt;return v};
  const label=s=>s.name+(s.name.endsWith('站')?'':'站');
  const countTransfers=M.stations.filter(s=>s.lines.length>1).length;
  $('.m-total').textContent=M.lines.length+' 条线路　'+M.stations.length+' 座车站　'+countTransfers+' 座多线车站';
  lineSelect.add(new Option('全部线路',''));for(const line of M.lines)lineSelect.add(new Option(line.code+' 号线',line.code));
  let selected=M.stations.find(s=>s.name==='新街口')||M.stations[0],code='',gate=-1,prevHash='',W=0,H=0,scheduled=false;
  let planMode=false,planImage=null;
  const planURL=new URL('plans/',document.currentScript.src);
  const cam={x:0,y:0,scale:0},pts=new Map();let gesture=null;
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  function positions(x,y){return [W/2+(x-cam.x)*cam.scale,H/2-(y-cam.y)*cam.scale]}
  function ordered(){return code?M.linesByCode.get(code).stops.map(i=>M.stations[i]):M.stations}
  function lineChoice(c,keep){
    leavePlan();code=c;lineSelect.value=c;search.value='';
    if(!keep&&c&&!selected.lines.includes(c))selected=M.stations[M.linesByCode.get(c).stops[0]];
    gate=-1;renderList();renderStation();fit();
  }
  function renderList(){
    const term=search.value.trim().toLowerCase();
    const rows=term?M.stations.filter(s=>[s.name,s.area,...s.streets].join(' ').toLowerCase().includes(term)):ordered();
    const filters=code?M.linesByCode.get(code):null;
    $('.m-count').textContent=term?'搜索结果 · '+rows.length+' 站':filters?M.stations[filters.stops[0]].name+' → '+M.stations[filters.stops.at(-1)].name+'　·　'+rows.length+' 站':'全网车站 · '+rows.length+' 站';
    list.replaceChildren();if(!rows.length){list.append(tag('li','','没有匹配的站名或街道'));return}
    const frag=document.createDocumentFragment();
    for(const s of rows){
      const li=tag('li'),b=tag('button');b.type='button';b.dataset.id=s.stationId;b.setAttribute('aria-current',String(s===selected));
      b.style.setProperty('--route',M.linesByCode.get(code&&s.lines.includes(code)?code:s.lines[0]).color);
      b.append(tag('i','m-bullet'),tag('span','',s.name),tag('small','',s.lines.join(' / ')));b.onclick=()=>choose(s,true);li.append(b);frag.append(li);
    }list.append(frag);
  }
  function choose(s,zoom=false){selected=s;gate=-1;
    if(code&&!s.lines.includes(code)){code='';lineSelect.value='';renderList()}
    for(const b of list.querySelectorAll('[aria-current=true]'))b.setAttribute('aria-current','false');
    list.querySelector('[data-id="'+s.stationId+'"]')?.setAttribute('aria-current','true');renderStation();
    if(zoom||planMode)openPlan();
    schedule();
  }
  function enter(walk=false){
    const r=selected,id=gate,hash='#station='+r.stationId+(id>=0?'&exit='+id:'')+(walk?'&walk=1':'');
    dismiss();document.querySelector('#atlas').hidden=true;
    if(window.NJLayout.mobile)document.querySelector('#catalog')?.classList.add('fold');
    if(location.hash!==hash)history.pushState(null,'',hash);
    if(!window.NJengine){window.NJAtlasPlaces.prioritize(r);window.NJStartup?.destination(label(r));return}
    window.NJengine.open(r).then(()=>{if(NJengine.current!==r||!NJengine.modelReady||location.hash!==hash)return;
      if(id>=0)NJengine.focusPoint('exit-'+id);if(walk)NJengine.walk();document.querySelector('#view').focus({preventScroll:true})});
  }
  function renderStation(){
    const s=selected,all=M.gates(s),header=tag('div','m-heading'),routes=tag('div','m-routes');
    for(const c of s.lines){const b=tag('button','',c+' 号线');b.style.setProperty('--route',M.linesByCode.get(c).color);b.onclick=()=>lineChoice(c,true);routes.append(b)}
    header.append(tag('h3','',label(s)),routes);
    const info=tag('p','',s.area+'　·　'+(s.streets.slice(0,3).join(' / ')||'站区地形与周围建筑'));
    if(s.name==='南京南站'&&s.lines.includes('6'))info.append('　·　6 号线与 S1 贯通');
    const pick=tag('div','m-gates'),select=tag('select','m-gate');select.setAttribute('aria-label','选择站口或街区全景');
    select.add(new Option('街区全景','-1'));for(const [i,e] of all.entries())select.add(new Option(M.gateTitle(e)+' · '+M.gateNote(e),i));
    const unfixed=s.references.filter(e=>!e.hasZone);
    for(const [i,e] of unfixed.entries())select.add(new Option(e.ref+' 号口 · 导向资料，点位待核',-2-i));
    select.value=String(gate);const show=tag('button','m-action','进入站区'),walk=tag('button','m-walk','野猪落地');
    show.onclick=()=>enter();walk.onclick=()=>enter(true);pick.append(select,show,walk);
    const note=tag('p'),photos=s.photos||[],details=tag('details'),summary=tag('summary','','站口导向与实拍');
    const figure=tag('figure','m-photo');details.append(summary,figure);
    function detail(){
      const e=all[gate],reference=gate<-1?unfixed[-2-gate]:null,entry=e||reference;
      const matches=entry?photos.filter(p=>p.ref===entry.ref):photos,photo=matches.find(p=>p.local)||matches[0];
      show.textContent=reference?'看本站街区':'进入站区';note.replaceChildren();figure.replaceChildren();figure.hidden=true;
      if(reference){
        note.textContent=reference.ref+' 号口　'+(reference.signTo||reference.dest.join('、')||'已登记编号')+'　·　街口坐标待核，进入时显示本站周边。';
      }else{
        note.textContent=e?[M.gateNote(e),e.designNote||e.form,e.signTo||e.note||(e.dest||[]).join('、')||e.street].filter(Boolean).join('　·　'):
          [s.exits.length+' 处实绘站口',s.zones.length?s.zones.length+' 处参考位置':'',unfixed.length?unfixed.length+' 个仅有导向资料的站口':''].filter(Boolean).join('　·　');
      }
      if(!photo)return;
      const title=label(s)+' '+photo.ref+' 号口实拍';
      if(photo.local){
        const img=tag('img'),a=tag('a'),cap=tag('figcaption','',title+' · '+photo.author+' · '),lic=tag('a','',photo.license);
        img.src=photo.local;img.alt=title;img.loading='lazy';a.href=photo.url;a.target='_blank';a.rel='noopener';a.append(img);
        lic.href=photo.licenseUrl||photo.url;lic.target='_blank';lic.rel='noopener';cap.append(lic);figure.append(a,cap);figure.hidden=false;
        if(entry){const button=tag('button','m-show-photo','看这个站口的实拍');button.onclick=()=>{details.open=true;figure.scrollIntoView({block:'nearest'})};note.append('　',button)}
      }else if(entry){
        const a=tag('a','','查看该口实拍 ↗');a.href=photo.url;a.rel='noopener';a.target='_blank';note.append('　',a);
      }
    }
    select.onchange=()=>{gate=Number(select.value);detail();if(gate>=0&&!planMode)openPlan();else schedule()};detail();
    if(s.references.length){const ul=tag('ul');for(const e of s.references){const des=e.signTo||(e.dest||[]).join('、');ul.append(tag('li','',e.ref+' 号口　'+(des||'已登记编号')+(e.status?' · '+e.status:'')+(e.hasZone?' · 图中位置为推定':' · 具体街口待核实')))}details.append(ul)}
    if(s.accessNote)details.append(tag('p','',s.accessNote));
    if(s.positionNote)details.append(tag('p','',s.positionNote));
    if(s.guide?.plannedAccess)details.append(tag('p','','运营方车站简介记载 '+s.guide.plannedAccess+' 处出入口，统计可能含预留出入口。'));
    details.append(tag('p','','道路和建筑以地图轮廓建模。站口构件、一般立面和未实测尺寸为外观复原。'));
    if(photos.length){const photoLinks=tag('div','m-source');for(const p of photos.filter((p,i,a)=>a.findIndex(v=>v.ref===p.ref)===i)){const a=tag('a','',p.ref+'号口实拍 ↗');a.href=p.url;a.target='_blank';a.rel='noopener';photoLinks.append(a)}details.append(photoLinks)}
    const citations=tag('div','m-source');for(const [title,href] of [['运营方车站简介',s.guide?.url],['站口导向',s.directionUrl||s.referenceUrl],['出入口补充资料',s.accessUrl],['建设设计说明',s.designUrl],['站址工程资料',s.positionUrl],['地图资料与精度','sources/南京地铁.html']]){
      if(!href)continue;const a=tag('a','',title+' ↗');a.href=href;a.target='_blank';a.rel='noopener';citations.append(a)
    }details.append(citations);card.replaceChildren(header,info,pick,note,details);
  }
  function path(ctx,project,line){ctx.beginPath();for(const part of line.paths){part.points.forEach(([x,y],i)=>{const [u,v]=project(x,y);if(i)ctx.lineTo(u,v);else ctx.moveTo(u,v)})}}
  function drawOverlay(c,project,scale){
    c.save();c.lineJoin='round';c.lineCap='round';
    for(const l of M.lines){path(c,project,l);c.globalAlpha=.82;c.strokeStyle=l.color;c.lineWidth=scale>.02?2.9:1.55;c.stroke()}
    if(scale>.012){c.fillStyle='#f6f3de';c.strokeStyle='#405447';c.lineWidth=1;for(const s of M.stations){const [u,v]=project(s.x,s.y);c.beginPath();c.arc(u,v,s.lines.length>1?3.0:2.1,0,Math.PI*2);c.fill();c.stroke()}}
    c.restore();
  }
  function resize(){
    if(!panel.open)return;
    const r=canvas.getBoundingClientRect();if(!r.width||!r.height)return;
    const first=!cam.scale,d=Math.min(2,devicePixelRatio||1);
    const width=Math.round(r.width*d),height=Math.round(r.height*d),changed=canvas.width!==width||canvas.height!==height;
    W=r.width;H=r.height;
    if(changed){
      canvas.width=width;canvas.height=height;ctx.setTransform(d,0,0,d,0,0);
    }
    if(first)fit();else if(changed&&planMode)fitPlan();
    if(changed||first)draw();else schedule();
  }
  function leavePlan(){
    planMode=false;planImage=null;$('.m-local').setAttribute('aria-pressed','false');$('.m-mapcaption').hidden=true;
  }
  function fitPlan(){
    const all=M.gates(selected),x=all.map(e=>e.dx),y=all.map(e=>e.dy);
    const left=Math.min(-70,...x)-32,right=Math.max(70,...x)+32,low=Math.min(-70,...y)-32,high=Math.max(70,...y)+32;
    cam.x=selected.x+(left+right)/2;cam.y=selected.y+(low+high)/2;
    cam.scale=clamp(Math.min((W-40)/(right-left),(H-64)/(high-low)),.15,3.1);schedule();
  }
  function openPlan(){
    planMode=true;$('.m-local').setAttribute('aria-pressed','true');
    const caption=$('.m-mapcaption'),name=label(selected);caption.hidden=false;caption.textContent=name+' · 正在载入街区图';
    const img=new Image();planImage=img;
    img.onload=()=>{
      if(planImage!==img)return;
      caption.textContent=name+'周边 · 点击站口';
      if(panel.open){draw();schedule()}
    };
    img.onerror=()=>{if(planImage===img)caption.textContent=name+' · 街区底图未载入，可点选站口'};
    img.src=new URL(selected.stationId+'.png',planURL).href;
    fitPlan();schedule();
  }
  function drawPlan(){
    ctx.fillStyle='#e9e8de';ctx.fillRect(0,0,W,H);
    const r=selected.radiusXY,[left,top]=positions(selected.x-r,selected.y+r),span=2*r*cam.scale;
    if(planImage?.complete&&planImage.naturalWidth)ctx.drawImage(planImage,left,top,span,span);
    ctx.save();ctx.setLineDash([4,5]);ctx.globalAlpha=.45;
    for(const c of selected.lines){const l=M.linesByCode.get(c);path(ctx,positions,l);ctx.strokeStyle=l.color;ctx.lineWidth=2;ctx.stroke()}ctx.restore();
    const gates=M.gates(selected),order=gates.map((_,i)=>i).filter(i=>i!==gate);if(gate>=0)order.push(gate);
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 12px "Microsoft YaHei",sans-serif';
    for(const i of order){
      const e=gates[i],[u,v]=positions(selected.x+e.dx,selected.y+e.dy),active=i===gate,lab=e.ref||'口',rad=lab.length>2?15:11;
      if(u<-18||u>W+18||v<-18||v>H+18)continue;
      if(active){ctx.beginPath();ctx.arc(u,v,rad+5,0,2*Math.PI);ctx.fillStyle='rgba(232,144,38,.50)';ctx.fill()}
      ctx.beginPath();ctx.arc(u,v,rad,0,2*Math.PI);ctx.fillStyle=e.osm?'#285748':'#765533';ctx.fill();
      ctx.strokeStyle='#fffbea';ctx.lineWidth=active?2.8:1.6;ctx.stroke();ctx.fillStyle='#fffdf5';ctx.fillText(lab,u,v+1,2*rad-2);
    }
    ctx.textBaseline='alphabetic';ctx.textAlign='left';const metres=cam.scale>1.2?25:cam.scale>.48?50:100;
    ctx.fillStyle='#304b3c';ctx.fillRect(13,H-12,metres*cam.scale,2);ctx.font='11px sans-serif';ctx.fillText(metres+' m',13,H-17);
  }
  function fit(){
    leavePlan();if(!W||!H)return;const rows=ordered(),xs=rows.map(s=>s.x),ys=rows.map(s=>s.y);
    const x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
    cam.x=(x0+x1)/2;cam.y=(y0+y1)/2;cam.scale=clamp(Math.min((W-56)/(x1-x0),(H-42)/(y1-y0)),.0004,.4);schedule();
  }
  function schedule(){if(!panel.open||scheduled)return;scheduled=true;requestAnimationFrame(()=>{scheduled=false;if(panel.open)draw()})}
  function draw(){
    if(planMode){drawPlan();return}ctx.fillStyle='#dfe4d6';ctx.fillRect(0,0,W,H);window.NJMetroBasemap?.(ctx,W,H,cam,true);
    ctx.fillStyle='rgba(240,241,225,.54)';ctx.fillRect(0,0,W,H);
    ctx.lineJoin='round';ctx.lineCap='round';
    const sorted=code?M.lines.filter(l=>l.code!==code).concat(M.linesByCode.get(code)):M.lines;
    for(const l of sorted){
      path(ctx,positions,l);ctx.strokeStyle='#f8f7eb';ctx.globalAlpha=code&&l.code!==code?.3:.90;ctx.lineWidth=l.code===code?6:3.5;ctx.stroke();
      ctx.strokeStyle=l.color;ctx.lineWidth=l.code===code?3.8:2.2;ctx.stroke();
    }
    ctx.globalAlpha=1;const busy=[],active=code?new Set(M.linesByCode.get(code).stops):null;
    const rows=[selected,...M.stations.filter(s=>s!==selected&&(s.lines.length>1||active?.has(s.stationId))),...M.stations.filter(s=>s!==selected&&s.lines.length===1&&!active?.has(s.stationId))];
    const labels=[];for(const s of rows){
      const [x,y]=positions(s.x,s.y);if(x<-5||x>W+5||y<-5||y>H+5)continue;
      if(active&&!active.has(s.stationId)&&s!==selected&&cam.scale<.02)continue;
      const rad=s===selected?5:s.lines.length>1?3.6:2.3;ctx.beginPath();ctx.arc(x,y,rad,0,Math.PI*2);
      ctx.fillStyle=s===selected?'#173e34':'#f9f7eb';ctx.fill();ctx.strokeStyle=s===selected?'#fffbe4':'#4a6554';ctx.lineWidth=s===selected?2:1;ctx.stroke();
      if(s!==selected&&cam.scale<.012&&s.lines.length<2&&!active)continue;
      const name=s.name,ww=Math.min(145,name.length*11+4),lx=x+rad+3,ly=y-5;
      if(s!==selected&&busy.some(b=>lx<b[2]&&lx+ww>b[0]&&ly<b[3]&&ly+14>b[1]))continue;
      if(s===selected||cam.scale>=.005||active?.has(s.stationId)){busy.push([lx,ly,lx+ww,ly+14]);labels.push({s,x:lx,y:ly+10})}
    }
    ctx.font='11px "Microsoft YaHei",sans-serif';ctx.textAlign='left';for(const p of labels){ctx.lineWidth=3;ctx.strokeStyle='#f8f6ea';ctx.strokeText(p.s.name,p.x,p.y,145);ctx.fillStyle=p.s===selected?'#103d2e':'#31493c';ctx.fillText(p.s.name,p.x,p.y,145)}
    const metres=1000*(cam.scale<.002?20:cam.scale<.01?5:cam.scale<.035?1:.1),span=metres*cam.scale;
    ctx.fillStyle='#253f34';ctx.fillRect(12,H-12,span,2);ctx.fillText(metres>=1000?metres/1000+' km':metres+' m',12,H-16);
  }
  function zoom(x,y,k){const scale=clamp(cam.scale*k,planMode?.12:.00043,planMode?5:1.5),dx=x-W/2,dy=y-H/2;cam.x+=dx/cam.scale-dx/scale;cam.y-=dy/cam.scale-dy/scale;cam.scale=scale;schedule()}
  canvas.addEventListener('wheel',e=>{e.preventDefault();const r=canvas.getBoundingClientRect();zoom(e.clientX-r.left,e.clientY-r.top,Math.exp(-e.deltaY*.00165))},{passive:false});
  const dist=()=>{const [a,b]=pts.values();return Math.hypot(a.x-b.x,a.y-b.y)};
  canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);pts.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pts.size===1)gesture={x:e.clientX,y:e.clientY,moved:false,pinch:0};else if(pts.size===2){gesture.moved=true;gesture.pinch=dist()}};
  canvas.onpointermove=e=>{const last=pts.get(e.pointerId);if(!last||!gesture)return;pts.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(pts.size===2){const [a,b]=pts.values(),r=canvas.getBoundingClientRect(),d=dist();if(gesture.pinch>0)zoom((a.x+b.x)/2-r.left,(a.y+b.y)/2-r.top,d/gesture.pinch);gesture.pinch=d}
    else{cam.x-=(e.clientX-last.x)/cam.scale;cam.y+=(e.clientY-last.y)/cam.scale;if(Math.hypot(e.clientX-gesture.x,e.clientY-gesture.y)>4)gesture.moved=true;schedule()}};
  function release(e){if(!pts.has(e.pointerId))return;pts.delete(e.pointerId);if(!pts.size&&gesture&&!gesture.moved&&e.type==='pointerup'){
    const r=canvas.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;
    if(planMode){
      const hits=M.gates(selected).map((g,i)=>{const [u,v]=positions(selected.x+g.dx,selected.y+g.dy);return {i,d:Math.hypot(u-x,v-y)}})
        .filter(h=>h.d<20).sort((a,b)=>a.d-b.d);
      if(hits.length){const best=hits[0],over=hits.filter(h=>h.d-best.d<3);gate=over[(over.findIndex(h=>h.i===gate)+1)%over.length].i;renderStation();schedule()}
      gesture=null;return;
    }
    const options=(code?ordered():M.stations).map(s=>{const [u,v]=positions(s.x,s.y);return [Math.hypot(u-x,v-y),s]}).sort((a,b)=>a[0]-b[0]);
    if(options[0]?.[0]<19)choose(options[0][1])
  }if(!pts.size)gesture=null}
  canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=release;
  canvas.onkeydown=e=>{if(e.key==='+'||e.key==='=')zoom(W/2,H/2,1.6);else if(e.key==='-')zoom(W/2,H/2,.63);else if(e.key.startsWith('Arrow')){e.preventDefault();cam.x+=(Number(e.key==='ArrowRight')-Number(e.key==='ArrowLeft'))*W*.14/cam.scale;cam.y+=(Number(e.key==='ArrowUp')-Number(e.key==='ArrowDown'))*H*.14/cam.scale;schedule()}};
  lineSelect.onchange=()=>lineChoice(lineSelect.value);search.oninput=renderList;
  $('.m-local').onclick=()=>{if(planMode)fit();else openPlan()};
  $('.m-in').onclick=()=>zoom(W/2,H/2,1.65);$('.m-out').onclick=()=>zoom(W/2,H/2,1/1.65);$('.m-fit').onclick=fit;
  new ResizeObserver(resize).observe(canvas);
  function present(){
    if(window.NJLayout.mobile){panel.setAttribute('aria-modal','false');panel.show()}
    else{panel.setAttribute('aria-modal','true');panel.showModal()}
  }
  function notifyNav(){window.dispatchEvent(new Event('atlas-navigation'))}
  function open(push=true){if(panel.open)return;
    window.dispatchEvent(new CustomEvent('atlas-opening',{detail:'metro'}));
    if(push){prevHash=location.hash;if(location.hash!=='#metro')history.pushState(null,'','#metro')}
    if(window.NJengine?.current?.stationId!==undefined&&selected!==NJengine.current){selected=NJengine.current;gate=-1;leavePlan()}
    lineSelect.value=code;renderList();renderStation();present();notifyNav();resize();schedule();
  }
  function dismiss(){if(panel.open){panel.close();notifyNav()}}
  function close(restoreFocus=true){if(location.hash==='#metro')history.replaceState(null,'',location.pathname+location.search+(prevHash==='#metro'?'':prevHash));dismiss();if(restoreFocus)document.querySelector('#metroOpen').focus({preventScroll:true})}
  window.addEventListener('atlas-layout',()=>{if(panel.open){panel.close();present();notifyNav();resize();schedule()}});
  window.addEventListener('keydown',e=>{if(e.key==='Escape'&&panel.open&&window.NJLayout.mobile&&!document.querySelector('#dialog[open]')){e.preventDefault();close()}});
  $('.m-close').onclick=()=>close();panel.addEventListener('cancel',e=>{e.preventDefault();close()});panel.onclick=e=>{if(e.target===panel)close()};
  document.querySelector('#metroOpen').onclick=()=>open();
  window.NJMetroPanel={open,dismiss,close,drawOverlay,choose,enter,get returnHash(){return prevHash},get selected(){return selected}};
  if(location.hash==='#metro')open(false);
  document.documentElement.dataset.metroReady='true';window.NJStartup?.moduleReady();
})();
