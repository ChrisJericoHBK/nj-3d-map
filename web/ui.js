(()=>{
'use strict';
const $=s=>document.querySelector(s);
let E=window.NJengine,S=E?.state,queuedFlight=null,deferredRoute='';
const guide=NJguide,sites=NJsites,locals=NJplaces,area=r=>guide[r.key]?.area||r.area||E?.district(r.x,r.y)?.name||'南京市';
const title=r=>r?.regionTitle||guide[r?.key]?.title||r?.name||'南京市';
const small=()=>window.NJLayout.mobile;
const modal=$('#dialog'),catalog=$('#catalog'),atlas=$('#atlas'),list=$('#list'),query=$('#search');
const order=['zifeng','sun_yatsen','yangtze_bridge','fuzimiao','nanjing_eye','niushou_palace','zhonghua_gate','olympic','jiming','jiangsu_arts','linggu_pagoda','yuejiang_tower','ming_xiaoling','youth','qixia_sarira','niushou_pagoda'];
const rank=r=>order.includes(r.key)?order.indexOf(r.key):order.length+sites.indexOf(r);
const ordered=[...sites].sort((a,b)=>rank(a)-rank(b)),allPlaces=NJAtlasPlaces.catalogue;
const regionEntries=(window.NJregions||[]).map(d=>{
 const site=d.sites.length?sites.find(r=>r.key===d.sites[0]):null;
 const anchor=d.key==='xuanwu'?allPlaces[524]:site||allPlaces.reduce((a,b)=>Math.hypot(a.x-d.cx,a.y-d.cy)<Math.hypot(b.x-d.cx,b.y-d.cy)?a:b);
 const names={qinhuai:'秦淮河与城南水关',xuanwu:'玄武湖五洲与台城',zijin:'紫金山与中山陵',niushou:'牛首山与佛顶宫',yangtze_north:'南京长江大桥与两岸',yangtze_south:'江心洲、大胜关与南京眼'};
 return {...anchor,regionViewKey:d.key,regionTitle:names[d.key]||d.name};
});
const wallsEntry={...sites.find(r=>r.key==='zhonghua_gate'),regionViewKey:'walls',regionTitle:'南京明城墙 · 现存墙段与城门'};regionEntries.push(wallsEntry);
$('#modelN').textContent=(sites.length+locals.length)+' 个入口';catalog.classList.toggle('fold',small());
let focusKey='';let filter='全目录',shown=40,visible=[],flightTarget=sites[0],noteTimer,nearName='';
const el=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n};
function hint(txt){const n=$('#notice');n.textContent=txt;n.className='show';clearTimeout(noteTimer);noteTimer=setTimeout(()=>n.className='',2400)}
window.addEventListener('atlas-notice',e=>hint(e.detail));
const navButtons={tour:$('#tourTab'),catalog:$('#catalogToggle'),map:$('#mapOpen'),metro:$('#metroOpen')};
function syncNavigation(){
 const phone=small(),catalogOpen=!catalog.classList.contains('fold');
 const current=$('#metroPanel')?.open?'metro':!atlas.hidden?'map':phone&&catalogOpen?'catalog':'tour';
 for(const [key,button] of Object.entries(navButtons)){
  if(key===current)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');
 }
 navButtons.catalog.setAttribute('aria-expanded',String(catalogOpen));navButtons.map.setAttribute('aria-expanded',String(!atlas.hidden));
 const root=document.documentElement;
 navButtons.metro.setAttribute('aria-expanded',String(current==='metro'));
 $('#catalogShade').hidden=!(phone&&current==='catalog');
 for(const elem of [$('#sceneViewport'),$('#flightInfo'),$('#detailInfo')])elem.inert=phone&&current!=='tour';
 if(root.dataset.surface!==current){root.dataset.surface=current;window.dispatchEvent(new Event('atlas-surface'))}
 if(current==='tour'&&deferredRoute&&location.hash===deferredRoute&&E){deferredRoute='';fromHash()}
}
function setCatalog(on){catalog.classList.toggle('fold',!on);syncNavigation()}
function reveal(surface){
 if(!small())return;
 if(surface!=='metro'&&$('#metroPanel')?.open)window.NJMetroPanel.close(false);
 if(surface!=='map'&&!atlas.hidden)$('#mapClose').click();
 if(surface!=='catalog')setCatalog(false);
 closeNearby();
}
window.addEventListener('atlas-opening',e=>reveal(e.detail));
window.addEventListener('atlas-navigation',syncNavigation);
new MutationObserver(syncNavigation).observe(atlas,{attributes:true,attributeFilter:['hidden']});
$('#catalogToggle').onclick=()=>{const open=catalog.classList.contains('fold');if(open)reveal('catalog');setCatalog(open);if(open&&small())$('#closeCatalog').focus({preventScroll:true})};
function closeCatalog(){setCatalog(false);if(small())navButtons.catalog.focus({preventScroll:true})}
$('#closeCatalog').onclick=closeCatalog;$('#catalogShade').onclick=closeCatalog;
$('#tourTab').onclick=()=>{reveal('tour');syncNavigation();$('#view').focus({preventScroll:true})};
window.addEventListener('atlas-layout',()=>{setCatalog(!small());setDetails(false);syncTouchText()});
const resolve=r=>E?E.visits.resolve(r):r.navRecord?allPlaces[r.placeId]:r;
function route(r){
 if(r.stationId!==undefined)return '#station='+r.stationId;
 if(r.regionViewKey)return '#region='+r.regionViewKey;
 if(r.key)return '#site='+encodeURIComponent(r.key);
 let id=r.placeId??locals.findIndex(p=>p.name===r.name&&Math.abs(p.x-r.x)<1&&Math.abs(p.y-r.y)<1);
 return id>=0?'#place='+id:'';
}
window.atlasOpen=r=>{
 queuedFlight=null;deferredRoute='';r=resolve(r);atlas.hidden=true;if(small())setCatalog(false);const path=route(r);
 if(path&&location.hash!==path)history.pushState(null,'',path);
 if(E){E.open(r);highlight();$('#view').focus({preventScroll:true})}else window.NJStartup?.destination(title(r));
};
window.atlasFly=r=>{atlas.hidden=true;if(small())setCatalog(false);try{history.replaceState(null,'',location.pathname+location.search)}catch{location.hash=''};flightTarget=r;deferredRoute='';if(E){E.flyTo(r);$('#view').focus({preventScroll:true})}else{queuedFlight=r;window.NJStartup?.destination(title(r))}};
function returnFly(){
 if(!atlas.hidden){atlas.hidden=true;return}
 queuedFlight=null;deferredRoute='';window.NJStartup?.destination('');if(E&&S.mode!=='fly')E.back();
 if(location.hash){try{history.replaceState(null,'',location.pathname+location.search)}catch{location.hash=''}}
 $('#view').focus({preventScroll:true});
}
async function streetVisit(r,link){
 await E.open(r);const end=performance.now()+15000;
 while(location.hash===link&&E.current===r&&E.modelReady&&!E.orbit.walk&&performance.now()<end){
  if(E.visits.traffic.stats.people){E.focusPoint('pedestrians');E.walk();$('#view').focus({preventScroll:true});return}
  await new Promise(done=>setTimeout(done,100));
 }
}
function preloadVisit(h){
 if(location.protocol==='file:'||document.documentElement.dataset.surface!=='tour')return;
 const region=regionEntries.find(r=>r.regionViewKey===h.get('region'));
 const site=region||sites.find(r=>r.key===h.get('site'));if(!site)return;
 const terrain=region?(region.regionViewKey==='walls'?'qinhuai':region.regionViewKey):NJregions.find(d=>d.sites.includes(site.key))?.key;
 const paths=site.key?['web/sites/'+site.key+'.js','web/site-context/'+site.key+'.js']:[];
 if(terrain)paths.push('web/mountains/'+terrain+'.js');
 for(const path of paths){
  if(document.head.querySelector('link[rel="preload"][href="'+path+'"]'))continue;
  const link=document.createElement('link');link.rel='preload';link.as='script';link.fetchPriority='high';link.href=path;document.head.append(link);
 }
}
function fromHash(){deferredRoute='';const h=new URLSearchParams(location.hash.slice(1));
 const metro=window.NJMetro;
 if(h.has('metro')){if(window.NJMetroPanel)NJMetroPanel.open(false);return}
 if(!E){queuedFlight=null;preloadVisit(h);return}
 if(h.has('station')&&metro){const id=h.get('station'),r=/^\d+$/.test(id)?metro.stations[Number(id)]:null;if(r){
  window.NJMetroPanel?.dismiss();atlas.hidden=true;if(small())setCatalog(false);const link=location.hash;
  E.open(r).then(()=>{if(location.hash!==link||E.current!==r||!E.modelReady)return;
   if(h.has('exit')&&/^\d+$/.test(h.get('exit')))E.focusPoint('exit-'+h.get('exit'));
   if(h.get('walk')==='1')E.walk()});return}}
 window.NJMetroPanel?.dismiss();if(small())reveal('tour');if(h.has('region')){const r=regionEntries.find(x=>x.regionViewKey===h.get('region'));if(r){atlas.hidden=true;E.open(r);return}}if(h.has('site')){const r=sites.find(s=>s.key===h.get('site'));if(r){atlas.hidden=true;if(h.get('start')==='street')streetVisit(r,location.hash);else E.open(r);return}}
 if(h.has('place')){const r=allPlaces[Number(h.get('place'))];if(r){atlas.hidden=true;E.open(resolve(r));return}}
 if(S.mode!=='fly')E.back();}
window.addEventListener('popstate',fromHash);window.addEventListener('hashchange',fromHash);
$('#home').onclick=e=>{e.preventDefault();reveal('tour');returnFly()};$('#detailBack').onclick=returnFly;
$('#walkToggle').onclick=()=>{E.walk();$('#view').focus({preventScroll:true})};
const toPlace=el('button','','从此起飞');$('#detailBack').before(toPlace);toPlace.onclick=()=>{if(E.current)atlasFly(E.current)};
$('#primaryAction').onclick=()=>{E.toggle();$('#view').focus({preventScroll:true})};
$('#secondaryAction').onclick=()=>atlasOpen(flightTarget);
const nearPanel=$('#nearbyList');
function closeNearby(){nearPanel.hidden=true;$('#nearbyToggle').setAttribute('aria-expanded','false')}
function showNearby(){
 if(!nearPanel.hidden){closeNearby();return}
 const rows=E.visits.nearby(S.x,S.y),list=nearPanel.querySelector('ul');
 list.replaceChildren();
 for(const [r,dist] of rows){const row=el('li'),b=el('button');b.append(el('span','',title(r)),el('small','',dist<1000?Math.round(dist)+' m':(dist/1000).toFixed(1)+' km'));b.onclick=()=>{closeNearby();atlasOpen(r)};row.append(b);list.append(row)}
 if(!rows.length)list.append(el('li','empty','附近 4.5 公里内没有登记景点。'));
 nearPanel.hidden=false;$('#nearbyToggle').setAttribute('aria-expanded','true');
}
$('#nearbyToggle').onclick=showNearby;$('#nearbyClose').onclick=closeNearby;
function highlight(){list.querySelectorAll('.row').forEach(b=>b.classList.toggle('sel',b.dataset.id===(E?.current?.regionViewKey?('region-'+E.current.regionViewKey):E?.current?.key||(E?.current?'p'+E.current.placeId:S?.selected))))}
function renderList(reset=true){
 if(reset){shown=40;list.scrollTop=0}const term=query.value.trim().toLowerCase();
 const wanted=filter==='山水联景'?regionEntries:filter==='全目录'?[...ordered.slice(0,5),...regionEntries.slice(0,6),wallsEntry,...ordered.slice(5),...allPlaces]:filter==='地标'?ordered:[...ordered,...allPlaces].filter(r=>((guide[r.key]?.tag||r.tag||'').includes(filter)));
 visible=wanted.filter(r=>[title(r),r.name,area(r),r.tag,guide[r.key]?.tag].filter(Boolean).join(' ').toLowerCase().includes(term));
 list.replaceChildren();
 if(!visible.length){list.append(el('p','empty','没有匹配的地点，试试景点名或区名。'));return}
 for(const r of visible.slice(0,shown)){
  const b=el('button','row'+(r.key?'':' local'));b.dataset.id=r.regionViewKey?'region-'+r.regionViewKey:r.key||('p'+r.placeId);b.type='button';
  {const thumb=el('span','thumb'),img=el('img');img.alt='';img.loading='lazy';img.fetchPriority='low';img.src=r.regionViewKey?'web/region-plates/'+r.regionViewKey+'.jpg':r.key?'web/plates/'+r.key+'.webp':'web/poi3d/previews/'+r.placeId+'.webp';thumb.append(img);b.append(thumb)}
  const d=el('span','description');d.append(el('strong','',title(r)),el('small','',area(r)+'  /  '+(r.regionViewKey?'山水联景':guide[r.key]?.tag||r.tag||'景点')));b.append(d,el('em','','›'));
  b.setAttribute('aria-label','参观'+title(r));b.onclick=()=>atlasOpen(r);list.append(b);
 }if(visible.length>shown){const more=el('button','row local','继续显示 · '+(visible.length-shown)+' 处');more.onclick=()=>{shown+=80;renderList(false)};list.append(more)}highlight();
}
for(const f of ['全目录','山水联景','地标','公园','山水','历史','博物馆']){const b=el('button',f===filter?'active':'',f);b.onclick=()=>{filter=f;$('#filters').querySelectorAll('button').forEach(n=>n.classList.toggle('active',n===b));renderList()};$('#filters').append(b)}
$('#speedSelect').onchange=e=>{S.cruise=Number(e.target.value);$('#view').focus({preventScroll:true})};query.oninput=()=>renderList();renderList();
function hud(){
 if(!E)return;
 if(S.mode==='fly'){
  const d=E.district(S.x,S.y)?.name||'南京市';const nearest=E.visits.nearby(S.x,S.y)[0];
  const r=nearest?.[0]||[...E.visits.entries].reduce((a,b)=>Math.hypot(b.x-S.x,b.y-S.y)<Math.hypot(a.x-S.x,a.y-S.y)?b:a);
  $('#secondaryAction').title='进入'+title(r);
  flightTarget=r;$('#placeTitle').textContent=title(r);$('#regionLabel').textContent='南京  /  '+d;
  $('#metric').textContent='离地 '+Math.round(S.alt-E.height(S.x,S.y))+' m　·　速度 '+Math.round(Math.abs(S.speed)*3.6)+' km/h　·　航程 '+(S.distance/1000).toFixed(1)+' km';
  $('#compass i').style.transform='rotate('+(-S.yaw)+'rad)';
 }else if(E.current){
  const r=E.current;$('#metric').textContent=(E.orbit.walk?'野猪 · '+(Math.abs(E.visits.boar.speed)*3.6).toFixed(1)+' km/h':r.stationId!==undefined?'地铁站区':r.key?'地标外观':'独立景点场景')+'　·　'+(r.placeId===79?'按实绘铁路过江线定位':Number.isFinite(r.lon)?r.lon.toFixed(4)+'° E　'+r.lat.toFixed(4)+'° N':area(r));
  $('#compass i').style.transform='rotate('+(E.orbit.walk?-E.orbit.yaw:E.orbit.angle)+'rad)';
 }
}
function sync(){
 if(!E)return;
 const flying=S.mode==='fly',r=E.current;
 $('#stage').classList.toggle('inspect',!flying);$('#stage').classList.toggle('walk',!flying&&E.orbit.walk);
 if(!flying)closeNearby();$('#flightInfo').hidden=!flying;$('#detailInfo').hidden=flying;$('#miniOpen').hidden=!flying;
 $('#modeLabel').textContent=flying?'鹰视飞行':E.orbit.walk?'野猪漫游':r?.stationId!==undefined?'地铁站区':r?.regionViewKey?'山水联景':S.mode==='model'?'地标游览':'景点游览';
 $('#speedBar').hidden=!flying;$('#viewSub').textContent=flying?(S.playing?'巡航中':'自由观察'):E.orbit.walk?'第三人称':'环绕观察';
 $('#primaryAction').innerHTML=S.playing?'暂停巡航 <b>Ⅱ</b>':'开始飞行 <b>↗</b>';
 $('#hint').textContent=flying?'W/S 前后　A/D 转向　Q/E 升降　Shift 加速':E.orbit.walk?'W/S 行走　A/D 转向　按住 Shift 向前跑　空格跳跃':'拖动旋转　滚轮缩放　双击构件对焦';
 if(!flying&&r){const g=guide[r.key],m=window.NJPoi3D?.meta[r.placeId];$('#detailTag').textContent=area(r)+'　/　'+(g?.tag||r.tag||'片区实景');
 $('#detailName').textContent=title(r);$('#detailNote').textContent=r.stationId!==undefined?(r.streets.slice(0,3).join(' · ')||r.area)+'　｜　'+(r.exits.length?r.exits.length+' 处实绘站口':'站口位置见资料标注'):r.regionViewKey?'拖动观察地形与水岸，点击地名继续游览，或切换野猪到地面行走。':g?.note||[m?.basis,m?.disclosure].filter(Boolean).join(' ');
 $('#detailChips').replaceChildren(...(r.stationId!==undefined?r.lines.map(c=>c+'号线'):g?.details||[m?.label,m?.sourceGeometry==='area'?'登记范围':'登记位置'].filter(Boolean)).map(t=>el('span','',t)));$('#walkToggle').disabled=!E.modelReady;$('#walkToggle').textContent=E.orbit.walk?'返回环绕':E.modelReady?'野猪漫游':S.loadError?'载入失败':'正在载入…';
 }
 const focus=document.querySelector("#focusPoint"),bar=document.querySelector("#focusBar");bar.hidden=flying||!r||E.orbit.walk;
 const land=E.visits.landscape?.userData;const focusID=(r?.regionViewKey||r?.key||(r?.stationId!==undefined?'m'+r.stationId:'p'+r?.placeId))+(land?.name||'')+E.modelReady;
 if(!bar.hidden&&focusKey!==focusID){focusKey=focusID;focus.replaceChildren(new Option(r.stationId!==undefined?'车站街区':r.key?'地标全貌':'景点主体',''));
  if(r.stationId!==undefined){for(const [i,e] of NJMetro.gates(r).entries())focus.add(new Option(NJMetro.gateTitle(e)+' · '+NJMetro.gateNote(e),'exit-'+i));focus.add(new Option('附近的行人','pedestrians'));focus.add(new Option('整个街区','all'))}
  else if(r.key){for(const [i,p] of (NJfocus[r.key]||[]).entries())focus.add(new Option(p.name,i))}
  else focus.add(new Option('整个场地','all'));
  if(land){focus.add(new Option(land.name+'全景','landscape'));if(land.scenic){const opt=new Option('建筑与山水','opening');focus.add(opt,0);focus.value='opening';}}
  if(land&&E.modelReady){for(const p of E.visits.interesting())focus.add(new Option(p.name,p.id))}
  focus.onchange=()=>focus.value==='opening'?E.open(r):E.focusPoint(focus.value===''?null:(!/^\d+$/.test(focus.value))?focus.value:NJfocus[r.key][Number(focus.value)]);}
 if(flying)focusKey="";hud();highlight();
}
let detailRecord=null;
function setDetails(open){
 $('#detailInfo').classList.toggle('expanded',open);$('#detailsToggle').setAttribute('aria-expanded',String(open));
 $('#detailsToggle').textContent=open?'收起简介':'简介';
}
$('#detailsToggle').onclick=()=>setDetails($('#detailsToggle').getAttribute('aria-expanded')!=='true');
window.addEventListener('atlas-change',()=>{if(!E)return;if(detailRecord!==E.current||E.orbit.walk){detailRecord=E.current;setDetails(false)}sync()});
window.addEventListener('atlas-hud',hud);sync();syncNavigation();
const help='<h2>游览操作</h2><p><kbd>W</kbd> / <kbd>S</kbd> 前进和后退，<kbd>A</kbd> / <kbd>D</kbd> 转向，<kbd>Q</kbd> / <kbd>E</kbd> 降低和升高。按住 <kbd>Shift</kbd> 快速跨区。空格开始或暂停持续巡航。</p><p>拖动场景环顾，滚动滚轮调节视距。全域地图可直接选择地点起飞，右下角小地图显示当前位置。</p><p>飞到景点附近，点击画面上的地名或地标即可进入。也可通过目录和全域地图选点。双击场景对焦，点“野猪漫游”落地，用 W/S 行走、A/D 转身、按住 Shift 向前奔跑，奔跑中按空格向前跳跃。附近行人看见野猪会转身沿步道跑开。拖动可环顾，滚轮调整跟随距离。手机上轻点「跑」锁定奔跑，再点解除。按住前进并左右滑动可转向，另一只手点「跳」。单指拖动环顾，双指捏合缩放。</p>';
const cred='<h2>数据与建模</h2><p>南京 11 个区。'+sites.length+' 处重点地标和 '+locals.length+' 条各有独立场景的公开游览记录；部分记录指向同一地标。场景内标注资料依据。道路上的车辆与行人为模拟活动。</p><p>© OpenStreetMap contributors / ODbL；Overture Maps Foundation 及上游贡献者；欧盟 JRC GHSL。© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium.</p><p>Produced using Copernicus WorldDEM-30 © DLR e.V. 2010–2014 and © Airbus Defence and Space GmbH 2014–2018 provided under COPERNICUS by the European Union and ESA. All rights reserved.</p><p><a href="sources/资料索引.html" target="_blank" rel="noopener">查看来源、许可及精度说明 ↗</a></p>';
function showDialog(html){$('#dialogBody').innerHTML=html;modal.showModal()}
const touchHelp='<h2>触屏操作</h2><p><strong>飞行</strong>　左手控制方向，右手点「升」「降」调整高度。轻点地点标签可以进入参观。</p><p><strong>参观</strong>　单指拖动环视，双指捏合缩放。使用「观察点」选择地标、街区或地铁出入口。</p><p><strong>野猪漫游</strong>　按住前进，手指左右滑动可以转弯。轻点「跑」切换奔跑，移动中点「跳」即可越障。</p>';
function syncTouchText(){const g=$('.map-gesture');if(g)g.textContent=small()?'双指缩放 · 拖动平移 · 点选地点':'滚轮缩放 · 拖动平移 · 点击地点进入'}
syncTouchText();$('#helpOpen').onclick=()=>showDialog(small()?touchHelp:help);$('#credits').onclick=()=>showDialog(cred);
$('#dialogClose').onclick=()=>modal.close();modal.addEventListener('click',e=>{if(e.target===modal)modal.close()});
window.addEventListener('keydown',e=>{if(e.code==='Escape'&&!e.defaultPrevented&&!modal.open&&!document.querySelector('#metroPanel[open]')){if(small()&&!catalog.classList.contains('fold'))closeCatalog();else if(!nearPanel.hidden)closeNearby();else if(!atlas.hidden)$('#mapClose').click();else if(E&&S.mode!=='fly')returnFly()}});
function connectEngine(){
 E=window.NJengine;S=E.state;sync();
 if(queuedFlight){const target=queuedFlight;queuedFlight=null;E.flyTo(target)}
 else if(location.hash==='#metro'){deferredRoute=window.NJMetroPanel?.returnHash||''}
 else if(location.hash){
  if(document.documentElement.dataset.surface==='tour')fromHash();else deferredRoute=location.hash;
 }
}
window.addEventListener('atlas-engine-ready',connectEngine);
document.documentElement.dataset.catalogReady='true';window.NJStartup?.moduleReady();
if(E)connectEngine();else if(location.hash)fromHash();
})()






