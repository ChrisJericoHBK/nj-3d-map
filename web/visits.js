/* Georeferenced outdoor visits, in metres in the current exhibit's local frame. */
// The directory and the 2D atlas can run before a WebGL context exists.
window.NJAtlasPlaces={
 catalogue:NJplaces.map((p,i)=>({...p,placeId:i,extent:NJplaceExtents[i].radius})),
 regionFor(r){
  const byKey=key=>NJregions.find(a=>a.key===key);
  if(r.regionViewKey)return byKey(r.regionViewKey==='walls'?'qinhuai':r.regionViewKey);
  const key=r.key||window.NJPoi3D?.meta[r.placeId]?.landmarkKey,name=r.name;
  if(/大胜关大桥/.test(name))return byKey('yangtze_south');
  if(/玄武湖|梁洲|环洲|樱洲|翠洲|菱洲|解放门|台城/.test(name))return byKey('xuanwu');
  if(/夫子庙|钞库街|内秦淮|中华门|贡院|秦淮河|文德桥|泮池/.test(name))return byKey('qinhuai');
  const matched=NJregions.find(a=>a.sites.includes(key));if(matched)return matched;
  return NJregions.map(a=>[a,Math.hypot(r.x-a.cx,r.y-a.cy)/a.radius]).filter(([,d])=>d<.84).sort((a,b)=>a[1]-b[1])[0]?.[0];
 },
 waterFor(r){
  if(r.regionViewKey==='walls')return ['qinhuai','xuanwu'];
  if(['xuanwu','qinhuai'].includes(r.regionViewKey))return [r.regionViewKey];
  if(r.placeId!==undefined&&r.name==='玄武湖公园')return ['xuanwu'];
  return [];
 },
 waterPath(key){return 'web/waterheritage/packed/'+key+'.js'},
 async readPacket(url,prefix,signal,priority='low'){
  const response=await fetch(url,{signal,priority});if(!response.ok)throw Error('无法读取 '+url);
  const source=(await response.text()).trim();
  if(!source.startsWith(prefix)||!source.endsWith(');'))throw Error('地图数据格式异常 '+url);
  return JSON.parse(source.slice(prefix.length,-2));
 },
 prioritize(r,inFlightPaths=[]){
  if(!/^https?:$/.test(location.protocol))return;
  const paths=new Set();
  if(r?.stationId!==undefined)paths.add('web/metro/stations/'+r.stationId+'.js');
  else if(r){
   if(r.key){paths.add('web/sites/'+r.key+'.js');paths.add('web/site-context/'+r.key+'.js')}
   else if(r.placeId!==undefined)paths.add('web/poi3d/tiles/'+r.placeId+'.js');
   const region=this.regionFor(r);if(region)paths.add('web/mountains/'+region.key+'.js');
   for(const key of this.waterFor(r))paths.add(this.waterPath(key));
  }
  for(const path of inFlightPaths)paths.delete(path);
  for(const link of document.head.querySelectorAll('link[data-visit-preload]')){
   if(!paths.delete(link.getAttribute('href')))link.remove();
  }
  for(const path of paths){
   const link=document.createElement('link');link.rel='preload';link.as='script';link.fetchPriority='high';
   link.href=path;link.dataset.visitPreload='';document.head.append(link);
  }
 },
 positionFor(r){
  const focus=r.placeId===undefined?null:window.NJPoi3D?.meta[r.placeId]?.focus?.center;
  return focus?[r.x+focus[0],r.y-focus[2]]:[r.x,r.y];
 }
};
window.createNanjingVisits=function(T,{world,gallery,camera,orbit,plane,renderer,sun,atlasTex,tileMap,extraNodes,siteNodes,getSite,height,notify,changed,flightSignal}){
 const {catalogue,positionFor}=window.NJAtlasPlaces;
 const surface=createNanjingSurfaceDetail(T);
 const metro=window.NJMetro;
 const entries=[...NJsites,...catalogue,...(metro?.stations||[])],pinBox=document.getElementById('pins');
 let preferred=null,shipTrack=null;let ready=false,current=null,model=null,context=null,landscape=null,box=null,focus=null,token=0,baseZ=0,rad=0,angle=0,trafficSite=null,groundAt=()=>0;
 let waterCache=new Map(),solids=[],walkSurfaces=[],locked=false,boar=null,targetSpawn=null,water=[],pins=[],cameos=new Map(),lastPin=0,lastCameo=0;
 const look={lookX:0,lookY:0,zoom:0};
 const traffic=createNanjingTraffic(T,{world,gallery,height});
 const vessels=window.createNanjingVessels?.(T,{world,gallery,height,waterHeight:(x,y)=>landscape?.userData.waterHeight(x,y)??height(x,y)+.12});
 const v=new T.Vector3(),ray=new T.Raycaster(),down=new T.Vector3(0,-1,0);
 const poiMeta=r=>r?.stationId!==undefined?r:r?.placeId===undefined?null:window.NJPoi3D?.meta[r.placeId];
 const displayName=r=>window.NJguide?.[r.key]?.title||r.name;
 function resolve(rec){
  if(rec?.stationId!==undefined)return metro.stations[rec.stationId];
  if(rec?.navRecord)return catalogue[rec.placeId];
  if(!rec||rec.key||rec.placeId!==undefined)return rec;
  return catalogue.find(p=>p.name===rec.name&&Math.abs(p.x-rec.x)<1&&Math.abs(p.y-rec.y)<1)||rec;
 }
 function dispose(group){
  if(!group)return;if(group.userData.dispose){group.userData.dispose();return}group.removeFromParent();const mats=new Set(),geos=new Set(),textures=new Set();
  group.traverse(o=>{if(o.isInstancedMesh)o.dispose();if(o.geometry)geos.add(o.geometry);if(o.material)for(const m of [].concat(o.material))mats.add(m)});
  for(const m of mats){if(m.map)textures.add(m.map);m.dispose()}for(const t of textures)if(!surface.isShared(t))t.dispose();for(const g of geos)g.dispose();
 }
 function clear(){
  token++;shipTrack=preferred=null;ready=false;if(model){if(current?.key)model.removeFromParent();else dispose(model)}dispose(context);dispose(landscape);landscape=null;
  if(boar)boar.group.visible=false;orbit.walk=false;locked=false;model=context=current=trafficSite=null;groundAt=()=>0;solids=[];walkSurfaces=[];water=[];waterCache.clear();targetSpawn=null;
  look.lookX=look.lookY=look.zoom=0;plane.visible=false;
 }
 function frame(center,radius,tilt=.39){
  orbit.center.fromArray(center);orbit.radius=Math.max(3,radius);orbit.range=orbit.radius*2.68/Math.min(1,camera.aspect);orbit.angle=.60;orbit.tilt=tilt;
 }
 function lights(){
  const a=Math.max(12,orbit.radius),b=orbit.center,sh=sun.shadow.camera;
  sun.target.position.copy(b);sun.position.copy(b).addScaledVector(new T.Vector3(-.72,1.34,.59),a*2);
  sh.left=sh.bottom=-a*1.35;sh.right=sh.top=a*1.35;sh.near=.1;sh.far=a*8+50;sh.updateProjectionMatrix();sun.target.updateMatrixWorld();renderer.shadowMap.needsUpdate=true;
  gallery.fog.density=Math.max(landscape?.userData.regionKey?.startsWith('yangtze')?.000105:.000085,.019/Math.max(65,a));
 }
 function includeSolids(group){
  const previousWater=water.length;
  group?.traverse(o=>{if(!o.isMesh)return;const k=o.userData.kind;
   if(k==='water')water.push(o);
   if(k==='road'&&o.userData.collision!==false)walkSurfaces.push(o);
   if(!['ground','water','base','vegetation','road','other'].includes(k)&&o.userData.collision!==false)solids.push(o);
  });
  if(previousWater!==water.length)waterCache.clear();
 }
 function fitBounds(r,m){
  if(m)return {minX:-m.radiusXY,maxX:m.radiusXY,minZ:-m.radiusXY,maxZ:m.radiusXY};
  return {minX:r.min[0]-85,maxX:r.max[0]+85,minZ:-r.max[1]-85,maxZ:-r.min[1]+85};
 }
 function fittedGround(group){
  if(group?.userData.ground)return (x,z)=>group.userData.ground(x,z);
  const terrain=[];group?.traverse(o=>{if(o.isMesh&&o.userData.kind==='ground')terrain.push(o)});
  return terrain.length?(x,z)=>{
   ray.set(v.set(x,3000,z),down);ray.far=6500;return ray.intersectObjects(terrain,false)[0]?.point.y??0;
  }:()=>0;
 }
 async function mountSubject(rec,m,id){
  const models=rec.key?Promise.all([getSite(rec.key,'high'),window.NJSiteContext?.load(T,rec).catch(e=>{if(id===token)notify(e.message);return null})]):null;
  const data=models?await models:rec.stationId!==undefined?await metro.load(T,rec):await NJPoi3D.load(T,rec.placeId);
  if(id!==token){dispose(models?data[1]:data);return false}
  if(models){model=data[0].children[0].clone();context=data[1];if(context)gallery.add(context)}
  else model=data;
  gallery.add(model);surface.polish(model);surface.polish(context);for(const g of [model,context])if(g){g.updateMatrixWorld(true);g.traverse(o=>{if(!o.isMesh)return;o.receiveShadow=true;if(g===model&&!['ground','base','water','road','vegetation'].includes(o.userData.kind))o.castShadow=true})}
  const ground=context||model;groundAt=fittedGround(ground);plane.visible=!!rec.key&&!context;plane.position.y=(rec.min?.[2]||0)-.45;
  const bounds=ground.userData.bounds;
  if(bounds&&Number.isFinite(bounds.minX))box=bounds;
  targetSpawn=ground.userData.spawn||m?.spawn||null;
  includeSolids(model);includeSolids(context);
  if(!rec.key){model.traverse(o=>{if(o.userData.kind==='base')o.visible=false})}
  return true;
 }
 async function load(rec){
  clear();const id=token;current=rec;const m=poiMeta(rec);
  baseZ=rec.z??m?.groundZ??height(rec.x,rec.y);angle=(rec.heading||0)*Math.PI/180;trafficSite={x:rec.x,y:rec.y,z:baseZ,heading:rec.heading||0};
  box=fitBounds(rec,m);rad=m?.radiusXY||Math.max(150,Math.hypot(box.maxX-box.minX,box.maxZ-box.minZ)/2);
  if(m){focus=m.focus;frame(focus.center,focus.radius,.45);if(m.code==='music')orbit.angle=2.83}
  else{const a=rec.min,b=rec.max;focus={center:[(a[0]+b[0])/2,(a[2]+b[2])/2,-(a[1]+b[1])/2],radius:Math.hypot(...b.map((x,i)=>x-a[i]))/2};frame(focus.center,focus.radius)}
  lights();
  const region=rec.stationId===undefined?NJLandscape.choose(rec):null;
  const [mounted,terrain]=await Promise.all([mountSubject(rec,m,id),NJLandscape.get(region,'high')]);
  if(!mounted||id!==token)return false;
  const ground=context||model;
  if(rec.stationId!==undefined){trafficSite.routePacket=ground.userData.routePacket;ready=true;lights();return true}
  const regional=await NJLandscape.create({r:rec,reg:region,d:terrain,localBounds:box,localGround:groundAt,height,atlasTex,getSite,sourceModel:ground,siteZ:baseZ,tileMap,extraNodes,addCollider:g=>{if(token===id){surface.hydro(g);includeSolids(g)}}});
  regional.userData.ready.catch(e=>{if(id===token&&ready)notify(e.message)}).then(()=>{
   if(id===token&&ready){lights();changed?.()}
  });
  if(id!==token){dispose(regional);return false}landscape=regional;gallery.add(landscape);landscape.updateWorldMatrix(true,true);
  box=regional.userData.bounds;groundAt=regional.userData.ground;
  if(regional.userData.scenic){const view=regional.userData.overview(!!rec.regionViewKey);frame(view.center,view.radius,view.tilt);orbit.angle=view.angle}
  await (regional.userData.walkable||regional.userData.ready);if(id!==token)return false;ready=true;lights();return true;
 }
 function worldXY(p){
  const c=Math.cos(angle),s=Math.sin(angle);return [current.x+c*p.x+s*p.z,current.y+s*p.x-c*p.z];
 }
 function overWater(x,z,alt=Number.NEGATIVE_INFINITY){
  if(landscape?.userData.isWater(x,z)&&alt<groundAt(x,z)+.55)return true;
  if(!water.length)return false;
  const ix=Math.round(x*2.5),iz=Math.round(z*2.5),key=ix+','+iz;
  let level=waterCache.get(key);
  if(level===undefined){ray.set(v.set(ix/2.5,2000,iz/2.5),down);ray.far=4000;
   level=ray.intersectObjects(water,false)[0]?.point.y??-Infinity;
   if(waterCache.size>5000)waterCache.clear();waterCache.set(key,level)}
  return level!==-Infinity&&alt<level+.55;
 }
 function bridgeStart(){
  const key=current.key||poiMeta(current)?.landmarkKey;if(key!=='nanjing_eye'&&key!=='yangtze_bridge')return null;
  const h=NJsites.find(o=>o.key===key),lx=key==='yangtze_bridge'?-46:0,lz=key==='yangtze_bridge'?7.7:0;
  const a=h.heading*Math.PI/180,dx=h.x-current.x+Math.cos(a)*lx+Math.sin(a)*lz,dn=h.y-current.y+Math.sin(a)*lx-Math.cos(a)*lz;
  const x=Math.cos(angle)*dx+Math.sin(angle)*dn,z=Math.sin(angle)*dx-Math.cos(angle)*dn;
  const reference=h.z-baseZ+(key==='yangtze_bridge'?46:17.3);
  ray.set(v.set(x,reference+1.35,z),down);ray.far=5;
  const hit=ray.intersectObject(model,true).find(k=>Math.abs(k.face?.normal.y||0)>.65);
  if(!hit)return null;return {x,z,y:hit.point.y+.05,heading:key==='yangtze_bridge'?-Math.PI/2-a+angle:-a+angle-.85};
 }
 function walk(){
  if(!ready||!model)return false;
  if(orbit.walk){orbit.walk=false;boar.group.visible=false;look.lookX=look.lookY=look.zoom=0;return true}
  if(!boar){boar=createNanjingBoarController(T,{camera});gallery.add(boar.group)}
  const env={camera,bounds:box,ground:groundAt,colliders:()=>solids,walkSurfaces:()=>walkSurfaces,passable:(x,z,y)=>!overWater(x,z,y)};boar.setEnvironment(env);
  const m=poiMeta(current),c=focus.center;let pts=[];if(preferred){pts.push({...preferred});for(let i=0;i<12;i++)pts.push({x:preferred.x+6*Math.sin(i*Math.PI/6),z:preferred.z+6*Math.cos(i*Math.PI/6)})}const bridge=bridgeStart();if(bridge)pts.push(bridge);
  if(targetSpawn){let p=targetSpawn;if(Array.isArray(p))p={x:p[0],y:p[1],z:p[2]};pts.push(p)}
  if(current.key){const a=current.min,b=current.max;
   pts.push({x:c[0],z:-a[1]+5.2},{x:a[0]-5,z:c[2]},{x:b[0]+5,z:c[2]});}
  for(const d of [Math.min(35,Math.max(4,focus.radius*1.08)),10,24,50,90,160,260,400,650]){
    for(let j=0;j<12;j++){const a=j*Math.PI/6;pts.push({x:c[0]+d*Math.sin(a),z:c[2]+d*Math.cos(a)})}
  }
  for(const p of pts){
   if(p.x<box.minX||p.x>box.maxX||p.z<box.minZ||p.z>box.maxZ||overWater(p.x,p.z,p.y))continue;
   if(boar.spawn(p,p.heading??Math.atan2(p.x-c[0],p.z-c[2]))&&!overWater(boar.position.x,boar.position.z,boar.position.y)){orbit.walk=true;break}
  }
  if(!orbit.walk){notify('当前落脚点受阻，请选择其他观察点。');boar.group.visible=false;return false}
  boar.group.visible=true;orbit.free.copy(boar.position);orbit.yaw=-boar.heading;return true;
 }
 function move(dt,forward,turn,run){if(!boar||!orbit.walk)return;
  camera.fov=58;camera.near=.08;camera.far=16000;boar.update(dt,{forward,turn,run,...look});look.lookX=look.lookY=look.zoom=0;orbit.free.copy(boar.position);orbit.yaw=-boar.heading;
 }
 function nearby(x,y){const range=4500;return entries.map(r=>{const p=positionFor(r);return [r,Math.hypot(x-p[0],y-p[1])]}).filter(a=>a[1]<range).sort((a,b)=>a[1]-b[1])}
 function anchor(r){
  const m=poiMeta(r);const ground=r.z??m?.groundZ??height(r.x,r.y);
  const [x,y]=positionFor(r);return v.set(x,ground+(r.key?Math.min(130,r.max[2]*.88+5):Math.min(32,Math.max(4,m?.focus?.center[1]||4))),-y);
 }
 let previewRequest=null,retryPreviews=0;
 function updateCameos(list){
  const dest=list.filter(([r,d])=>r.placeId!==undefined&&!poiMeta(r)?.landmarkKey&&d<2000).slice(0,18);
  const keep=new Set(dest.map(([r])=>r.placeId));
  for(const [id,node] of cameos)if(!keep.has(id)){dispose(node);cameos.delete(id)}
  if(!window.NJPoi3D?.low)return;
  if(!NJPoi3D.lowData.length){
   if(dest.length&&!previewRequest&&performance.now()>=retryPreviews){
    const signal=flightSignal?.();
    previewRequest=NJPoi3D.loadFlightPreviews(signal).catch(e=>{
     if(!signal?.aborted){retryPreviews=performance.now()+10000;notify(e.message)}
    }).finally(()=>{previewRequest=null});
   }
   return;
  }
  for(const [r] of dest){if(cameos.has(r.placeId))continue;const n=NJPoi3D.low(T,r.placeId);if(!n)continue;n.position.set(r.x,poiMeta(r).groundZ,-r.y);n.userData.placeId=r.placeId;world.add(n);cameos.set(r.placeId,n)}
 }
 function pinsAt(list,localScene=false){
  if(!pinBox)return;const w=pinBox.clientWidth,h=pinBox.clientHeight,shown=[];
  for(const [r,d] of list){
   if(poiMeta(r)?.landmarkKey)continue;
   const pt=anchor(r);
   if(localScene){const gx=pt.x-current.x,gy=-pt.z-current.y,h=pt.y-baseZ;pt.set(Math.cos(angle)*gx+Math.sin(angle)*gy,h,Math.sin(angle)*gx-Math.cos(angle)*gy)}
   const p=pt.project(camera),x=(.5+p.x*.5)*w,y=(.5-p.y*.5)*h;
   if(p.z<0||p.z>=1||x<18||x>w-18||y<65||y>h-105)continue;
   if(shown.some(a=>Math.abs(x-a.x)<100&&Math.abs(y-a.y)<35))continue;
   shown.push({r,x,y,d});if(shown.length>=(window.NJLayout.mobile?(w<540?3:4):6))break;
  }
  if(shown.map(a=>a.r.key??a.r.placeId??('m'+a.r.stationId)).join('/')!==pins.map(a=>a.r.key??a.r.placeId??('m'+a.r.stationId)).join('/')){
   pinBox.replaceChildren(...shown.map(({r})=>{const b=document.createElement('button');b.type='button';b.className='scenePin';b.textContent=displayName(r);b.title='进入'+displayName(r);b.setAttribute('aria-label',b.title);b.onclick=()=>window.atlasOpen(r);return b}));
  }
  // Keep complete place names tappable at both edges as the viewport rotates.
  const insets=window.NJLayout.mobile?Array.from(pinBox.children,b=>Math.ceil(b.offsetWidth/2)+4):null;
  pins=shown;for(let i=0;i<pins.length;i++){
   const a=pins[i],b=pinBox.children[i];
   b.style.left=insets?'clamp('+insets[i]+'px,'+a.x+'px,calc(100% - '+insets[i]+'px))':a.x+'px';
   b.style.top=a.y+'px';
  }
 }
 function update(dt,time,S,viewportChanged=false){
  if(viewportChanged)lastPin=-Infinity;
  const fly=S.mode==='fly',landPins=!fly&&landscape?.userData.scenic&&!orbit.walk&&orbit.range>320;
  if(pinBox)pinBox.hidden=!(fly||landPins);
  if(fly){traffic.update({x:S.x,y:S.y,time,dt,enabled:(S.alt-height(S.x,S.y))<1500});vessels?.update({x:S.x,y:S.y,time,dt,enabled:true});
   if(time-lastCameo>.50||time<lastCameo){updateCameos(nearby(S.x,S.y));lastCameo=time}
   if(time-lastPin>.11||time<lastPin){pinsAt(nearby(S.x,S.y));lastPin=time}
  }else if(model){
   if(!orbit.walk&&shipTrack){const next=closestShip(shipTrack.point,shipTrack.name);if(next&&shipTrack.point.distanceTo(next.point)<120){shipTrack=next;orbit.center.copy(next.point)}}
   const local=orbit.walk?orbit.free:orbit.center,[x,y]=worldXY(local);landscape?.userData.syncCity(time);
   if(landPins&&time-lastPin>.20){const records=nearby(x,y).filter(([p,d])=>p.key!==current.key||p.placeId!==current.placeId).filter(([p,d])=>p.key||['hill','music','gate','bridge','hall','pagoda'].includes(poiMeta(p)?.code));pinsAt(records,true);lastPin=time}
   const localGround=(lx,n)=>{const lz=-n;if(lx<box.minX||lx>box.maxX||lz<box.minZ||lz>box.maxZ)return Infinity;return groundAt(lx,lz)};
   traffic.update({x,y,site:trafficSite,time,dt,enabled:!!context||!current.key,localGround,threat:orbit.walk?{y:boar.position.y,sees:boar.canSee}:null});vessels?.update({x,y,site:trafficSite,time,dt,enabled:true,localGround});
  }else{traffic.update({x:0,y:0,time,dt,enabled:false});vessels?.update({x:0,y:0,time,dt,enabled:false})}
 }
 function pick(ray){
  const nodes=[...siteNodes.values(),...cameos.values()].filter(n=>n.visible);
  const hit=ray.intersectObjects(nodes,true)[0];if(!hit)return null;
  for(let o=hit.object;o;o=o.parent){
   if(o.userData.site)return NJsites.find(r=>r.key===o.userData.site);
   if(o.userData.placeId!==undefined)return catalogue[o.userData.placeId];
  }return null;
 }
 function closestShip(anchor,type=''){
  if(!vessels?.root)return null;let best=null,dist=Infinity;const matrix=new T.Matrix4(),p=new T.Vector3();
  for(const mesh of vessels.root.children){if(!mesh.isInstancedMesh||!mesh.count||mesh.name.includes('尾波')||(type&&mesh.name!==type))continue;
   for(let i=0;i<mesh.count;i++){mesh.getMatrixAt(i,matrix);p.setFromMatrixPosition(matrix);const d=p.distanceToSquared(anchor);
    if(d<dist){dist=d;if(!mesh.geometry.boundingSphere)mesh.geometry.computeBoundingSphere();best={point:p.clone(),name:mesh.name,r:mesh.geometry.boundingSphere.radius}}}
  }return best;
 }
 function interesting(){
  const modes=[],reg=landscape?.userData.regionKey;
  if(!landscape)return modes;
  if(reg==='yangtze_south'&&current.placeId!==79){const p=catalogue[79],m=poiMeta(p),[x,y]=positionFor(p),dx=x-current.x,dy=y-current.y;modes.push({id:'detail-大胜关桥',name:'大胜关六跨主桥',position:[Math.cos(angle)*dx+Math.sin(angle)*dy,m.groundZ+m.focus.center[1]-baseZ,Math.sin(angle)*dx-Math.cos(angle)*dy],radius:520})}

  if(reg==='yangtze_south'){const dx=-14887.65-current.x,dy=-8708.3-current.y;modes.push({id:'detail-长江公路三桥',name:'大胜关公路桥双塔',position:[Math.cos(angle)*dx+Math.sin(angle)*dy,88-baseZ,Math.sin(angle)*dx-Math.cos(angle)*dy],radius:530})}
  const normal=[...(landscape.userData.peers||[])].filter(p=>Math.hypot(p.x-current.x,p.y-current.y)<3500);
  for(const p of normal){if(!['sun_yatsen','ming_xiaoling','linggu_pagoda','niushou_palace','niushou_pagoda','zhonghua_gate','fuzimiao','xuanwu_gate','jiming'].includes(p.key))continue;
   const dx=p.x-current.x,dy=p.y-current.y;modes.push({name:displayName(p),id:'peer-'+p.key,position:[Math.cos(angle)*dx+Math.sin(angle)*dy,p.z-baseZ+(p.min[2]+p.max[2])*.38,Math.sin(angle)*dx-Math.cos(angle)*dy],radius:Math.max(45,Math.hypot(p.max[0]-p.min[0],p.max[1]-p.min[1])*.55)});
  }
  const subjects=reg==='xuanwu'?['环洲','樱洲','梁洲','翠洲','菱洲','樱桥','台城']:reg==='qinhuai'?['文德桥','文源桥','平江桥','大中桥','中华路','大板巷','集庆门','仪凤门']:reg==='zijin'?['头陀岭']:[];
  const sc=landscape.userData.origin,matches=[];
  sc.updateWorldMatrix(true,true);
  for(const name of subjects){
   let box=null;
   sc.traverse(o=>{if(!o.isMesh||!o.name.includes(name)||(!o.name.includes('卫星地表')&&!o.name.includes('桥面')))return;o.geometry.computeBoundingBox();box=o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld)});
   if(box){const center=box.getCenter(new T.Vector3()),size=box.getSize(new T.Vector3());modes.push({id:'detail-'+name,name,position:center.toArray(),radius:Math.max(20,Math.min(440,Math.max(size.x,size.z)*.58))});}
   else{const pt=catalogue.find(r=>r.name===name);if(pt){const dx=pt.x-current.x,dy=pt.y-current.y,x=Math.cos(angle)*dx+Math.sin(angle)*dy,z=Math.sin(angle)*dx-Math.cos(angle)*dy;
     modes.push({id:'detail-'+name,name,position:[x,groundAt(x,z)+6,z],radius:name==='头陀岭'?155:68})}}
  }
  if(reg==='qinhuai'){
   const toLocal=(e,n,h)=>{const dx=e-current.x,dy=n-current.y;return [Math.cos(angle)*dx+Math.sin(angle)*dy,h-baseZ,Math.sin(angle)*dx-Math.cos(angle)*dy]};
   for(const [name,target,eye] of [['泮池南岸河厅',[-1382,-2726,15.5],[-1397,-2711,20]],['桃叶渡临水河房',[-1071,-2454,14],[-1058,-2470,17.5]]]){
    const center=toLocal(...target),position=toLocal(...eye),dx=position[0]-center[0],dy=position[1]-center[1],dz=position[2]-center[2],range=Math.hypot(dx,dy,dz);
    modes.push({id:'detail-'+name,name,position:center,radius:range/2.68,angle:Math.atan2(dx,dz),tilt:Math.atan2(dy,Math.hypot(dx,dz)),range});
   }
  }
  if(['qinhuai','xuanwu'].includes(reg)){
   const gates=current.regionViewKey==='walls'?[['中华门',-2220,-3560],['集庆门',-3482,-2856],['中山门',2045,-585],['解放门',-895,1946],['仪凤门',-5580,5148]]:reg==='xuanwu'?[['台城',-895,1946]]:[['中华门',-2220,-3560]];
   const decks=[];sc.traverse(o=>{if(o.isMesh&&o.name.includes('城垣')&&o.name.includes('顶部通路'))decks.push(o)});
   for(const [label,wx,wy] of gates){
    const dx=wx-current.x,dy=wy-current.y,tx=Math.cos(angle)*dx+Math.sin(angle)*dy,tz=Math.sin(angle)*dx-Math.cos(angle)*dy;
    let nearest=Infinity,point=null;const v=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3();
    for(const deck of decks){const pos=deck.geometry.attributes.position,idx=deck.geometry.index.array;
     for(let j=0;j<idx.length;j+=3){v.fromBufferAttribute(pos,idx[j]);a.fromBufferAttribute(pos,idx[j+1]);b.fromBufferAttribute(pos,idx[j+2]);v.add(a).add(b).multiplyScalar(1/3).applyMatrix4(deck.matrixWorld);
      const dist=(v.x-tx)**2+(v.z-tz)**2;if(dist<nearest){nearest=dist;point=v.clone()}}
    }
    if(point&&nearest<550**2)modes.push({id:'detail-城墙'+label,name:label+'段墙顶',position:point.toArray(),radius:41,spawn:{x:point.x,y:point.y+.08,z:point.z}});
   }
  }
  if(['yangtze_north','yangtze_south','qinhuai','xuanwu'].includes(reg))modes.push({id:'ship',name:reg.startsWith('yangtze')?'江面航船':reg==='xuanwu'?'湖上游船':'秦淮画舫'});
  modes.push({id:'pedestrians',name:'附近的步行街道'});
  return modes;
 }
 function resetFocus(choice='subject'){
  if(current?.stationId!==undefined && typeof choice==='string' && choice.startsWith('exit-')){
   const e=metro.gates(current)[Number(choice.slice(5))];if(!e)return;
   frame([e.dx,groundAt(e.dx,-e.dy)+1.55,-e.dy],6.1,.23);
   orbit.angle=Math.atan2(Math.cos(e.approach),-Math.sin(e.approach))+.28;
   preferred={...e.spawn,heading:Math.atan2(e.spawn.x-e.dx,e.spawn.z+e.dy)};lights();return;
  }
  if(!current)return;shipTrack=preferred=null;
  if(choice==='pedestrians'){
   const walkers=traffic.root.children.find(o=>o.name==='步行者');if(!walkers?.count){notify('附近暂时没有行人经过。');return}
   const m=new T.Matrix4(),p=new T.Vector3(),fwd=new T.Vector3();let best=null,mind=Infinity;
   for(let i=0;i<walkers.count;i++){walkers.getMatrixAt(i,m);p.setFromMatrixPosition(m);fwd.set(0,0,1).transformDirection(m);
    const x=p.x+fwd.x*5,z=p.z+fwd.z*5,d=p.distanceToSquared(orbit.center);
    if(d<mind&&!overWater(x,z,groundAt(x,z))){mind=d;best={x,z,heading:Math.atan2(fwd.x,fwd.z),center:p.toArray()}}}
   if(!best){notify('附近暂时没有适合落脚的步道。');return}
   preferred=best;frame(best.center,8,.28);lights();return;
  }
  if(choice==='ship'){const ship=closestShip(orbit.center);if(ship){shipTrack=ship;frame(ship.point.toArray(),Math.max(7,ship.r*.97),.24);orbit.angle=.95}else notify('此处暂时没有航船经过');return}
  if(typeof choice==='string'&&/^(peer|detail)-/.test(choice)){const item=interesting().find(o=>o.id===choice);if(item){frame(item.position,item.radius,item.tilt??.35);if(item.angle!==undefined)orbit.angle=item.angle;if(item.range)orbit.range=item.range;preferred=item.spawn||{x:item.position[0],z:item.position[2]};lights()}return}
  if(choice==='landscape'&&landscape){const v=landscape.userData.overview(true);frame(v.center,v.radius,v.tilt);orbit.angle=v.angle}
  else if(choice==='all'&&!current.key){const m=poiMeta(current);frame([0,(m.bounds.max[1]+m.bounds.min[1])*.22,0],m.radiusXY*1.26,.57)}
  else {frame(focus.center,focus.radius);if(poiMeta(current)?.code==='music')orbit.angle=2.83}
  lights();
 }
 return {catalogue,entries,resolve,nearby,positionFor,clear,load,walk,move,update,pick,look,worldXY,interesting,resetFocus,traffic,vessels,overWater,releaseTracking(){shipTrack=null},
  get ready(){return ready},get landscape(){return landscape},get model(){return model},get context(){return context},get boar(){return boar},get bounds(){return box},get ground(){return groundAt}};
};
