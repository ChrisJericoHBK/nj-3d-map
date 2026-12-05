/* The atlas uses metres in UTM 50N. Three.js axes are east, up and south. */
(()=>{
'use strict';
const T=THREE,meta=NJterrain,sites=NJsites,view=document.querySelector('#view'),stage=document.querySelector('#sceneViewport');
const touchDevice=window.NJLayout.mobile;
let renderer;
try{
 renderer=new T.WebGLRenderer({canvas:view,antialias:!touchDevice,alpha:false,powerPreference:'high-performance',logarithmicDepthBuffer:true});
}catch(error){
 window.NJStartup?.fail('浏览器未能开启 WebGL 2。景点目录、全域地图和地铁仍可使用。');
 return;
}
let firstFrame=true;
view.addEventListener('webglcontextlost',e=>{e.preventDefault();window.NJStartup?.fail('三维画面已中断。可以重新载入，或继续浏览地图和地铁。')});
view.addEventListener('webglcontextrestored',()=>{firstFrame=true});
renderer.setPixelRatio(Math.min(devicePixelRatio,touchDevice?1.35:1.65));renderer.outputColorSpace=T.SRGBColorSpace;
renderer.toneMapping=T.NeutralToneMapping;renderer.toneMappingExposure=1.06;renderer.autoClear=false;renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false;
const world=new T.Scene(), gallery=new T.Scene(), birdScene=new T.Scene();
const cam=new T.PerspectiveCamera(51,1,.5,115000),birdCam=new T.PerspectiveCamera(46,1,.05,30);
cam.aspect=birdCam.aspect=stage.clientWidth/Math.max(1,stage.clientHeight);
const coarseRoot=new T.Group(),detailRoot=new T.Group(),siteRoot=new T.Group();world.add(coarseRoot,detailRoot,siteRoot);
function light(scene){
 const sky=new T.HemisphereLight(0xdceaff,0x8f9884,1.55);scene.add(sky);
 const sun=new T.DirectionalLight(0xfff3df,2.22);sun.position.set(-.65,1,.45);scene.add(sun);
 const rim=new T.DirectionalLight(0xc6ddf4,.38);rim.position.set(.5,.25,-1);scene.add(rim);
}
[world,gallery,birdScene].forEach(light);world.fog=new T.FogExp2(0xcbdae3,.000058);
const sky=new T.Mesh(new T.SphereGeometry(1,32,16),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,depthTest:false,
 uniforms:{zen:{value:new T.Color('#82aed7')},hor:{value:new T.Color('#d5e2ec')},low:{value:new T.Color('#a5b4a4')}},
 vertexShader:'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:'varying vec3 v;uniform vec3 zen,hor,low;void main(){vec3 d=normalize(v);float h=d.y;vec3 col=mix(hor,zen,pow(max(h,0.),0.47));col=mix(col,low,smoothstep(0.,.85,-h));float sun=max(dot(d,normalize(vec3(-.65,.45,-.55))),0.);col+=vec3(.22,.14,.055)*pow(sun,45.);gl_FragColor=vec4(col,1.);\n#include <colorspace_fragment>\n}'}));
sky.frustumCulled=false;sky.renderOrder=-1000;world.add(sky);
gallery.background=new T.Color('#c7d8e4');gallery.fog=new T.FogExp2(0xd6e1e8,.00027);const visitSky=sky.clone();gallery.add(visitSky);
const gallerySun=gallery.children.find(o=>o.isDirectionalLight);gallerySun.castShadow=true;gallery.add(gallerySun.target);gallerySun.shadow.mapSize.setScalar(touchDevice?1024:2048);gallerySun.shadow.normalBias=.045;gallerySun.shadow.bias=-.0003;
const plane=new T.Mesh(new T.PlaneGeometry(30000,30000),new T.MeshLambertMaterial({color:0x879480}));plane.rotation.x=-Math.PI/2;gallery.add(plane);plane.receiveShadow=true;
plane.visible=false;
const bird={group:NJEagle.create(T)};birdScene.add(bird.group);bird.group.position.set(0,-1.07,-7);bird.group.scale.setScalar(1.85);bird.group.rotation.x=.21;
const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function unzip(s){return new Response(new Blob([bytes(s)]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()}
const loadTexture=s=>{const tex=new T.TextureLoader().load('data:image/jpeg;base64,'+s);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());return tex};
const atlasTex=loadTexture(meta.img);const landmat=new T.MeshLambertMaterial({map:atlasTex});
const flightLand=createNanjingFlightLandscape(T,{world,baseline:height,atlasTex});flightLand.mask(landmat);
const vertexMat=new T.MeshStandardMaterial({vertexColors:true,flatShading:true,roughness:.85,side:T.DoubleSide});
const regionalTint=vertexMat.clone();regionalTint.transparent=true;regionalTint.opacity=.16;regionalTint.depthWrite=false;const architecture=vertexMat.clone();architecture.roughness=.64;
const facade=vertexMat.clone();
facade.onBeforeCompile=shader=>{
 shader.vertexShader='varying vec3 vAtlasPos;\n'+shader.vertexShader.replace('#include <worldpos_vertex>','#include <worldpos_vertex>\nvAtlasPos=(modelMatrix*vec4(transformed,1.)).xyz;');
 shader.fragmentShader='varying vec3 vAtlasPos;\n'+shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n vec3 fn=normalize(cross(dFdx(vAtlasPos),dFdy(vAtlasPos)));float wall=smoothstep(.65,.9,1.-abs(fn.y));float along=dot(vAtlasPos.xz,normalize(vec2(fn.z,-fn.x)+vec2(.00001)));vec2 w=fract(vec2(along/3.35,vAtlasPos.y/3.25));float windowMask=smoothstep(.10,.18,w.x)*(1.-smoothstep(.72,.82,w.x))*smoothstep(.22,.30,w.y)*(1.-smoothstep(.73,.83,w.y));float nearView=1.-smoothstep(220.,1150.,distance(cameraPosition,vAtlasPos));diffuseColor.rgb*=mix(vec3(1.),vec3(.54,.66,.68),windowMask*wall*nearView*.68);');
};
NJRiverfrontDisplay.cut(facade);
const tileMap=new Map(),siteNodes=new Map(),pending=new Map(),extraNodes=new Map(),active=[];
const coarseMap=new Map(meta.coarse.map(c=>[c[0],c]));const vecKeys=new Set(NJvectors.tiles);
function addGrid(key,arr,packed,n,tex,isCoarse){
 const [ix,iy]=key.split('_').map(Number),s=meta.tile/n,ps=[],uv=[],idx=[];let h=0;
 for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){ps.push(i*s,arr[h++]/10,-j*s);
  if(isCoarse)uv.push((ix-meta.xmin+i/n)/(meta.xend-meta.xmin),(iy-meta.ymin+j/n)/(meta.yend-meta.ymin));else uv.push(i/n,j/n)}
 const patch=window.NJterrainPatch?.tile===key?window.NJterrainPatch[n]:null;
 const cut=patch?new Set(patch.cells):null;
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){const k=j*n+i;if(!(packed[k>>3]&(1<<(k%8)))||cut?.has(k))continue;const a=j*(n+1)+i;idx.push(a,a+1,a+n+2,a,a+n+2,a+n+1)}
 if(patch){
  for(const [x,y,z] of patch.vertices){ps.push(x,z,-y);
   if(isCoarse)uv.push((ix-meta.xmin+x/meta.tile)/(meta.xend-meta.xmin),(iy-meta.ymin+y/meta.tile)/(meta.yend-meta.ymin));else uv.push(x/meta.tile,y/meta.tile)}
  for(const vertex of patch.faces)idx.push(vertex);
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(ps,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();
 const mesh=new T.Mesh(g,isCoarse?landmat:flightLand.mask(new T.MeshLambertMaterial({map:tex})));mesh.position.set(ix*meta.tile,0,-iy*meta.tile);
 (isCoarse?coarseRoot:detailRoot).add(mesh);return mesh;
}
for(const [key,ix,iy] of meta.tiles){
 const p=coarseMap.get(key),a=new Int16Array(bytes(p[1]).buffer),mask=bytes(p[2]);
 tileMap.set(key,{key,ix,iy,coarse:addGrid(key,a,mask,16,atlasTex,true),a,mask,detail:null,vector:null});
}
const canopy=createCanopy(T,world,tileMap,meta.tile,height);
const cityPalette=NJvectors.colors.slice();
Object.assign(cityPalette,{0:'#cbcac4',1:'#b6b8b5',2:'#c8beb2',3:'#aeb7b8',4:'#c8c5b9',5:'#a7b1b2',6:'#9faeb2',7:'#a69689',8:'#abaeac',9:'#899da3',10:'#9da29e',12:'#b1a89b',13:'#595e60',14:'#676c6e',15:'#929391',16:'#777c7c',17:'#616762',18:'#5c8283',19:'#587957',20:'#7c925e',21:'#ac9d80',22:'#a3a179',23:'#999b98',24:'#b7aca2',25:'#638676',26:'#646e68',27:'#71969d'});
const paletteCache=new Map();
async function meshPacket(s,palette,mat){
 const buf=await unzip(s),dv=new DataView(buf);const nv=dv.getUint32(0,true),nt=dv.getUint32(4,true),stride=dv.getUint8(32);
 const min=[8,12,16].map(i=>dv.getFloat32(i,true)),q=[20,24,28].map(i=>dv.getFloat32(i,true));
 const packed=new Uint16Array(buf.slice(33,33+nv*6)),ids=new Uint8Array(buf,33+nv*6,nv);
 let cs=paletteCache.get(palette);if(!cs){cs=palette.map(h=>new T.Color(h));paletteCache.set(palette,cs)}
 const pos=new Float32Array(nv*3),colors=new Uint8Array(nv*3);
 for(let i=0;i<nv;i++){
  const j=i*3;pos[j]=packed[j]*q[0]+min[0];pos[j+1]=packed[j+2]*q[2]+min[2];pos[j+2]=-(packed[j+1]*q[1]+min[1]);
  const c=cs[ids[i]];colors[j]=Math.round(255*c.r);colors[j+1]=Math.round(255*c.g);colors[j+2]=Math.round(255*c.b);
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('color',new T.BufferAttribute(colors,3,true));
 const ib=buf.slice(33+nv*7);g.setIndex(new T.BufferAttribute(stride===2?new Uint16Array(ib):new Uint32Array(ib),1));
 g.computeVertexNormals();g.computeBoundingSphere();return new T.Mesh(g,mat);
}
const hooks=new Map();
function transport(id,url,priority='low'){
 if(pending.has(id)){const hook=hooks.get(id);if(hook&&priority==='high')hook.el.fetchPriority='high';return pending.get(id)}
 const promise=new Promise((res,rej)=>{const el=document.createElement('script');
 hooks.set(id,{res,rej,el});el.fetchPriority=priority;el.src=url;el.onerror=()=>finish(new Error('无法读取 '+url));function finish(err){el.remove();if(err){hooks.delete(id);rej(err)}}
 el.onload=()=>finish();document.head.append(el)}).finally(()=>pending.delete(id));pending.set(id,promise);return promise;
}
function dispatch(id,fn){const hook=hooks.get(id);if(!hook)return;hooks.delete(id);Promise.resolve().then(fn).then(hook.res,hook.rej)}
async function installTerrain(d,signal){
 const rec=tileMap.get(d.id);
 const [heights,forest,roof]=await Promise.all([unzip(d.z),d.forest&&unzip(d.forest),d.forest&&unzip(d.roof)]);
 if(signal?.aborted)return;
 const z=new Int16Array(heights);rec.fine=z;if(forest){rec.forest=new Uint8Array(forest);rec.roof=new Uint16Array(roof)}
 rec.detail=addGrid(d.id,z,bytes(d.mask),64,loadTexture(d.img),false);rec.detail.visible=rec.wantedTerrain;rec.coarse.visible=!rec.wantedTerrain;
}
async function installVector(key,payload,signal){
 const rec=tileMap.get(key);if(!rec)return;const group=new T.Group();group.position.set(rec.ix*meta.tile,0,-rec.iy*meta.tile);
 for(const [k,s] of Object.entries(payload)){
  const ob=await meshPacket(s,cityPalette,k==='building'?facade:['park','landuse','water','stream'].includes(k)?regionalTint:vertexMat);
  ob.userData.kind=k;group.add(ob);if(signal?.aborted){release(group);return}
 }
 rec.vector=group;group.visible=rec.wantedVector;world.add(group);
}
window.NJtile=d=>dispatch('t'+d.id,()=>installTerrain(d));
window.NJvector=(key,payload)=>dispatch('v'+key,()=>installVector(key,payload));
let cityController=new AbortController();
const flightSites=new Map();
function stopBackgroundRequests(keep){
 cityController.abort();cityController=new AbortController();metroStream?.pause?.(keep?.stationId);flightLand.pause?.(keep);
 for(const [key,job] of flightSites)if(key!==keep?.key)job.controller.abort();
}
function loadCityTile(key,kind){
 const id=kind+key,url='web/tiles/'+key+'_'+kind+'.js';
 if(!NJAtlasPlaces.readPacket||!/^https?:$/.test(location.protocol))return transport(id,url);
 if(pending.has(id))return pending.get(id);
 const signal=cityController.signal;
 // The same generated packets are classic scripts on file:// and cancellable data over HTTP.
 async function read(){
  const prefix=kind==='t'?'NJtile(':'NJvector('+JSON.stringify(key)+',';
  const payload=await NJAtlasPlaces.readPacket(url,prefix,signal);
  if(signal.aborted)return;
  if(kind==='v')return installVector(key,payload,signal);
  if(payload.id!==key)throw Error('地形编号不匹配 '+key);
  return installTerrain(payload,signal);
 }
 const promise=read().catch(error=>{if(!signal.aborted)throw error}).finally(()=>pending.delete(id));
 pending.set(id,promise);return promise;
}
async function installSite(id,s,signal){
 const k=id.replace(/_lod$/,''),r=sites.find(o=>o.key===k);const mesh=await meshPacket(s,r.colors,architecture);mesh.userData.site=k;
 if(signal?.aborted||siteNodes.has(id)){mesh.geometry.dispose();return siteNodes.get(id)}
 const geo=mesh.geometry;geo.computeBoundingBox();
 const node=new T.Group();node.position.set(r.x,r.z,-r.y);node.rotation.y=r.heading*Math.PI/180;
 node.add(mesh);siteRoot.add(node);node.visible=false;siteNodes.set(id,node);return node;
}
window.NJsite=(id,s)=>dispatch('s'+id,()=>installSite(id,s));
function getSite(key,priority='low',flight=false){
 if(siteNodes.has(key))return Promise.resolve(siteNodes.get(key));
 const running=flightSites.get(key);if(running&&!running.controller.signal.aborted)return running.promise;
 const url='web/sites/'+key+'.js';
 if(!flight||!NJAtlasPlaces.readPacket||!/^https?:$/.test(location.protocol)||pending.has('s'+key))return transport('s'+key,url,priority);
 const controller=new AbortController(),signal=controller.signal;
 const promise=NJAtlasPlaces.readPacket(url,'NJsite('+JSON.stringify(key)+',',signal,priority)
  .then(payload=>signal.aborted?undefined:installSite(key,payload,signal))
  .catch(error=>{if(!signal.aborted)throw error})
  .finally(()=>{if(flightSites.get(key)?.controller===controller)flightSites.delete(key)});
 flightSites.set(key,{promise,controller});return promise;
}
function height(x,y){
 const exterior=window.NJMetroFringe?.height(x,y);if(exterior!=null)return exterior;
 const ix=Math.floor(x/meta.tile),iy=Math.floor(y/meta.tile),r=tileMap.get(ix+'_'+iy);
 if(!r)return 0;const n=r.fine?64:16,a=r.fine||r.a;
 if(window.NJterrainPatch?.tile===r.key){const z=NJterrainPatch.sample(n,x-ix*meta.tile,y-iy*meta.tile,a);if(z!==null)return z}
 const fx=(x/meta.tile-ix)*n,fy=(y/meta.tile-iy)*n,i=Math.min(n-1,Math.floor(fx)),j=Math.min(n-1,Math.floor(fy)),u=fx-i,v=fy-j;
 const k=j*(n+1)+i;const A=a[k],B=a[k+1],C=a[k+n+1],D=a[k+n+2];return (v<u?A+(B-A)*u+(D-B)*v:A+(D-C)*u+(C-A)*v)/10;
}
function ringContains(x,y,ring){
 let yes=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){
 const a=ring[i],b=ring[j];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])yes=!yes}return yes;
}
for(const d of NJdistricts){const pts=d.rings.flat();const x=pts.map(p=>p[0]),y=pts.map(p=>p[1]);d.bounds=[Math.min(...x),Math.min(...y),Math.max(...x),Math.max(...y)]}
function district(x,y){return NJdistricts.find(d=>x>=d.bounds[0]&&x<=d.bounds[2]&&y>=d.bounds[1]&&y<=d.bounds[3]&&d.rings.some(r=>ringContains(x,y,r)))}
function release(group,releaseMat=false){
 if(!group)return;group.removeFromParent();group.traverse(o=>{o.geometry?.dispose();if(releaseMat&&o.material){o.material.map?.dispose();o.material.dispose()}});
}
const S={mode:'fly',x:0,y:0,alt:300,yaw:0,pitch:-.1,playing:false,cruise:66,selected:'zifeng',zoom:1,frame:0,distance:0,speed:0,ready:false};
const keys=new Set(),orbit={angle:.68,tilt:.40,range:200,center:new T.Vector3(),free:new T.Vector3(),yaw:0,pitch:0,walk:false};
let inspect=null,saved=null,opening=null,gen=0,prev=performance.now(),ticks=0,lastStream=-2,lastHud=0,sceneTime=0,drag,dragged=false;
const notify=msg=>window.dispatchEvent(new CustomEvent('atlas-notice',{detail:msg}));const changed=()=>window.dispatchEvent(new Event('atlas-change'));
const visits=createNanjingVisits(T,{world,gallery,camera:cam,orbit,plane,renderer,sun:gallerySun,atlasTex,tileMap,extraNodes,siteNodes,getSite,height,notify,changed,flightSignal:()=>cityController.signal});
function getCenter(){return inspect?visits.worldXY(orbit.walk?orbit.free:orbit.center):[S.x,S.y]}
const streamBudget=touchDevice?3:5;
function queue(job){if(active.length<streamBudget){const p=job().catch(e=>{console.error(e);notify(e.message)}).finally(()=>active.splice(active.indexOf(p),1));active.push(p)}}
function stream(){
 // The gallery loads its own walkable ground and landmarks. Give those packets the connection first.
 if(inspect&&(!visits.ready||visits.landscape?.userData.loadingDetails))return;
 const [xx,yy]=getCenter(),near=[...tileMap.values()].map(r=>[Math.hypot((r.ix+.5)*meta.tile-xx,(r.iy+.5)*meta.tile-yy),r]).sort((a,b)=>a[0]-b[0]);
 for(const [dist,r] of near){
  r.wantedTerrain=dist<(touchDevice?12000:17000);r.wantedVector=dist<(touchDevice?6400:8600);
  if(r.detail){r.detail.visible=r.wantedTerrain;r.coarse.visible=!r.wantedTerrain;
   if(dist>(touchDevice?16500:24500)){release(r.detail,true);r.detail=null;r.fine=null;r.forest=null;r.roof=null;r.coarse.visible=true}}
  if(r.vector){r.vector.visible=r.wantedVector;if(dist>(touchDevice?9800:14200)){release(r.vector);r.vector=null}}
  if(r.wantedTerrain&&!r.detail&&!pending.has('t'+r.key))queue(()=>loadCityTile(r.key,'t'));
  if(r.wantedVector&&!r.vector&&vecKeys.has(r.key)&&!pending.has('v'+r.key))queue(()=>loadCityTile(r.key,'v'));
 }
 if(S.mode==='fly'){
  for(const r of sites){
   const dist=Math.hypot(xx-r.x,yy-r.y),range=Math.max(1000,...r.max.map((a,i)=>2*(a-r.min[i])));
   const full=dist<range,desired=full?r.key:r.key+'_lod',other=siteNodes.get(full?r.key+'_lod':r.key);
   const node=siteNodes.get(desired);if(node)node.visible=dist<20000;
   if(other)other.visible=dist<20000&&!node;
   if(dist<20000&&!node&&!pending.has('s'+desired)&&!flightSites.has(desired))queue(()=>getSite(desired,'low',true));
  }
  canopy.refresh(xx,yy,S.alt);
 }
 const ext=window.NJ_OVERTURE;if(!ext?.load)return;
 const gridSize=ext.size,ix=Math.floor(xx/gridSize),iy=Math.floor(yy/gridSize);
 const candidates=[];
 for(let dy=-3;dy<=3;dy++)for(let dx=-3;dx<=3;dx++){const key=(ix+dx)+'_'+(iy+dy),dist=Math.hypot((ix+dx+.5)*gridSize-xx,(iy+dy+.5)*gridSize-yy);if(dist<(touchDevice?2650:3700)&&ext.tiles[key])candidates.push([dist,key])}
 for(const [key,node] of extraNodes){const [a,b]=key.split('_').map(Number);if(Math.hypot((a+.5)*gridSize-xx,(b+.5)*gridSize-yy)>(touchDevice?3800:5200)){if(node){release(node,true);extraNodes.delete(key)}}}
 candidates.sort((a,b)=>a[0]-b[0]);for(const [,key] of candidates){
  if(!extraNodes.has(key)&&active.length<streamBudget){extraNodes.set(key,null);queue(async()=>{try{const g=await ext.load(T,key);g.traverse(o=>{if(o.isMesh)NJRiverfrontDisplay.cut(o.material)});world.add(g);extraNodes.set(key,g)}catch(e){extraNodes.delete(key);throw e}})}
 }
}
const metroLayer=window.NJMetro?.addFlight(T,world,height),metroStream=window.NJMetroFringe?.attach(T,world);
function loadFlight(r){
 if(r.key)getSite(r.key,'high',true).then(g=>{if(g&&S.mode==='fly')g.visible=true}).catch(e=>notify(e.message));
 stream();
}
function flyTo(r,loadNow=true){
 opening=null;if(loadNow){stopBackgroundRequests(r);NJAtlasPlaces.prioritize(null)}
 const actual=visits.positionFor(visits.resolve(r));if(actual[0]!==r.x||actual[1]!==r.y)r={...r,x:actual[0],y:actual[1]};
 gen++;visits.clear()
 inspect=null;saved=null;S.mode='fly';S.selected=r.key||r.name;S.playing=false;orbit.walk=false;
 const h=r.max?Math.max(12,r.max[2]-r.min[2]):20;
 const span=r.max?Math.max(r.max[0]-r.min[0],r.max[1]-r.min[1]):350;
 const dist=Math.max(120,h*1.62,span*.68);
 S.x=r.mapPoint?r.x:r.x-dist*.60;S.y=r.mapPoint?r.y:r.y-dist*.80;if(!district(S.x,S.y)){S.x=r.x;S.y=r.y}
 S.yaw=Math.atan2(r.x-S.x,r.y-S.y);S.alt=height(r.x,r.y)+Math.max(42,.64*h,span*.25);
 S.pitch=Math.atan2((r.z??height(r.x,r.y))+h*.36-S.alt,dist);S.zoom=1;changed();
 if(loadNow)loadFlight(r);
}
async function open(input){
 const r=visits.resolve(input);if(!r||(!r.key&&r.placeId===undefined&&r.stationId===undefined))return;
 if(r===inspect&&opening)return opening;
 stopBackgroundRequests(r);
 const siteJob=flightSites.get(r.key);
 const reused=siteJob&&!siteJob.controller.signal.aborted?'web/sites/'+r.key+'.js':
  window.NJMetro?.hasFlightPacket?.(r.stationId)?'web/metro/stations/'+r.stationId+'.js':null;
 const reusedWater=flightLand.pendingWater;
 NJAtlasPlaces.prioritize(r,[reused,reusedWater&&NJAtlasPlaces.waterPath?.(reusedWater)]);
 const id=++gen;if(S.mode==='fly')saved={...S};
 inspect=r;S.selected=r.key||r.name;S.playing=false;orbit.walk=false;keys.clear();S.mode=r.key?'model':'place';S.loadError='';
 opening=visits.load(r).then(ok=>{if(ok&&id===gen)changed()}).catch(e=>{
  if(id===gen){S.loadError=e.message;notify(e.message);changed();console.error(e)}
 }).finally(()=>{if(id===gen)opening=null});
 changed();return opening;
}
function back(){
 stopBackgroundRequests();opening=null;NJAtlasPlaces.prioritize(null);
 gen++;visits.clear()
 inspect=null;orbit.walk=false;keys.clear();
 if(saved){const s=saved;saved=null;Object.assign(S,s,{mode:'fly',playing:false})}else flyTo(sites[0]);
 changed();stream();
}
const ray=new T.Raycaster(),down=new T.Vector3(0,-1,0);
function walk(){if(!inspect)return;keys.clear();visits.walk();if(orbit.walk)view.focus({preventScroll:true});changed()}
function toggle(){if(S.mode!=='fly')return;S.playing=!S.playing;changed()}
const pointers=new Map();let pinch=0,midX=0,midY=0,tappedPin=null,lastTouchRelease=-Infinity;
function pinchGesture(){const [a,b]=pointers.values();return b?{d:Math.hypot(a[0]-b[0],a[1]-b[1]),x:(a[0]+b[0])/2,y:(a[1]+b[1])/2}:null}
function translatePivot(dx,dy){const q=cam.quaternion,s=orbit.range/stage.clientHeight;orbit.center.addScaledVector(new T.Vector3(1,0,0).applyQuaternion(q),-dx*s);orbit.center.addScaledVector(new T.Vector3(0,1,0).applyQuaternion(q),dy*s)}
stage.addEventListener('pointerdown',e=>{
 if(e.pointerType!=='touch')lastTouchRelease=-Infinity;
 const pin=e.pointerType==='touch'&&e.target.closest('.scenePin');
 if(e.target!==view&&!pin)return;
 view.focus({preventScroll:true});
 pointers.set(e.pointerId,[e.clientX,e.clientY]);
 const gesture=pinchGesture();
 if(gesture){pinch=gesture.d;midX=gesture.x;midY=gesture.y}else pinch=0;
 drag={x:e.clientX,y:e.clientY,ox:e.clientX,oy:e.clientY};
 dragged=!!gesture;tappedPin=gesture?null:pin;
 view.setPointerCapture(e.pointerId);
});
view.addEventListener('pointermove',e=>{if(!drag||!pointers.has(e.pointerId))return;pointers.set(e.pointerId,[e.clientX,e.clientY]);if(pointers.size===2){const gesture=pinchGesture(),d=gesture.d,dx=gesture.x-midX,dy=gesture.y-midY;
  if(pinch>0&&d>0){
   if(S.mode==="fly"){S.zoom=Math.max(.48,Math.min(1.65,S.zoom*pinch/d));S.yaw+=dx*.004;S.pitch=T.MathUtils.clamp(S.pitch-dy*.003,-1.4,1.1)}
   else if(orbit.walk){visits.look.zoom+=4*(pinch/d-1);visits.look.lookX+=dx*.005;visits.look.lookY+=dy*.004}
   else{orbit.range=Math.max(2,Math.min(orbit.radius*9,orbit.range*pinch/d));if(dx||dy){visits.releaseTracking();translatePivot(dx,dy)}}
  }
  pinch=d;midX=gesture.x;midY=gesture.y;dragged=true;return}const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
 if(Math.hypot(e.clientX-drag.ox,e.clientY-drag.oy)>4)dragged=true;drag.x=e.clientX;drag.y=e.clientY;
 if(S.mode==='fly'){S.yaw+=dx*.004;S.pitch=Math.max(-1.4,Math.min(1.1,S.pitch-dy*.003))}
 else if(orbit.walk){visits.look.lookX+=dx*.005;visits.look.lookY+=dy*.004}
 else if(e.shiftKey){translatePivot(dx,dy)}else{orbit.angle-=dx*.006;orbit.tilt=Math.max(.035,Math.min(1.5,orbit.tilt+dy*.004))}
});
function finishPointer(e){
 if(!pointers.delete(e.pointerId))return;
 if(e.pointerType==='touch'&&e.type==='pointerup')lastTouchRelease=performance.now();
 pinch=0;
 const pin=tappedPin;tappedPin=null;
 if(pointers.size){const [x,y]=pointers.values().next().value;drag={x,y,ox:x,oy:y};dragged=true;return}
 drag=null;
 if(e.type!=='pointerup'||dragged)return;
 if(pin){pin.click();return}
 if(S.mode!=='fly')return;
 const rect=view.getBoundingClientRect(),point=new T.Vector2((e.clientX-rect.left)/rect.width*2-1,1-(e.clientY-rect.top)/rect.height*2);
 ray.setFromCamera(point,cam);ray.far=15000;
 const r=visits.pick(ray);if(r)window.atlasOpen?.(r);
}
for(const type of ['pointerup','pointercancel','lostpointercapture'])view.addEventListener(type,finishPointer);
// The pointer handler already activated a tapped label. Some touch browsers then
// send a compatibility click to the original label even after capture moved.
stage.addEventListener('click',e=>{
 if(e.isTrusted&&e.detail>0&&e.target.closest('.scenePin')&&performance.now()-lastTouchRelease<700){
  e.preventDefault();e.stopPropagation();
 }
},true);
view.addEventListener('wheel',e=>{e.preventDefault();if(S.mode==='fly'){S.zoom=Math.max(.48,Math.min(1.65,S.zoom*Math.exp(e.deltaY*.001)))}else if(orbit.walk){visits.look.zoom+=e.deltaY*.006}else{orbit.range=Math.max(2,Math.min(orbit.radius*9,orbit.range*Math.exp(e.deltaY*.0014))) }},{passive:false});
const flyKeys=new Set(['KeyW','KeyS','KeyA','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyQ','KeyE','ShiftLeft','ShiftRight','Space']);
const striding=()=>keys.has('ShiftLeft')||keys.has('ShiftRight')||keys.has('KeyW')||keys.has('ArrowUp')||keys.has('KeyS')||keys.has('ArrowDown');
let spaceHeld=false;
function keyCode(e){
 if(flyKeys.has(e.code))return e.code;
 if(e.key===' '||e.key==='Spacebar'||e.keyCode===32)return 'Space';
 if(e.key==='Shift')return e.location===2?'ShiftRight':'ShiftLeft';
 if(/^Arrow(Up|Down|Left|Right)$/.test(e.key))return e.key;
 return /^[wasdqe]$/i.test(e.key)?'Key'+e.key.toUpperCase():'';
}
function gameAccepts(e,code){
 if(!code||e.ctrlKey||e.altKey||e.metaKey||e.target.isContentEditable||e.target.closest?.('input,textarea,select,[contenteditable="true"]'))return false;
 if(document.querySelector('dialog[open]')||!document.querySelector('#atlas').hidden||document.documentElement.dataset.surface==='catalog'&&window.NJLayout.mobile)return false;
 if(!e.target.closest?.('button,a[href]'))return true;
 return orbit.walk&&(code!=='Space'||striding()||e.shiftKey);
}
addEventListener('keydown',e=>{
 const code=keyCode(e),wasHeld=spaceHeld;
 if(code==='Space')spaceHeld=true;
 if(!gameAccepts(e,code))return;
 e.preventDefault();
 if(code==='Space'){
  if(!wasHeld&&!e.repeat){if(orbit.walk)visits.boar?.jump();else if(S.mode==='fly')toggle()}
 }else keys.add(code);
},true);
addEventListener('keyup',e=>{
 const code=keyCode(e);keys.delete(code);
 if(code==='Space'){
  // Some input methods consume Shift+Space on press but deliver its release.
  if(orbit.walk&&gameAccepts(e,code)&&(striding()||e.shiftKey)){
   e.preventDefault();if(!spaceHeld)visits.boar?.jump();
  }
  spaceHeld=false;
 }
},true);
function releaseKeyboard(){keys.clear();spaceHeld=false;S.playing=false;changed()}
addEventListener('blur',releaseKeyboard);
document.addEventListener('visibilitychange',()=>{if(document.hidden)releaseKeyboard()});
const touchKeys=new Map(),runButton=document.querySelector('[data-key=ShiftLeft]');
let sprintLocked=false;
function setSprint(on){sprintLocked=on;runButton.setAttribute('aria-pressed',String(on))}
function releaseTouches(){touchKeys.clear();pointers.clear();tappedPin=null;drag=null;pinch=0;document.querySelectorAll('#touchPad .pressed').forEach(b=>b.classList.remove('pressed'))}
function clearTouch(){releaseTouches();setSprint(false)}
matchMedia('(orientation:portrait)').addEventListener('change',releaseTouches);
addEventListener('atlas-surface',()=>{keys.clear();spaceHeld=false;releaseTouches()});
addEventListener('atlas-change',()=>{if(!orbit.walk)clearTouch()});
addEventListener('blur',clearTouch);document.addEventListener('visibilitychange',()=>{if(document.hidden)clearTouch()});
document.querySelectorAll('[data-key]').forEach(button=>{
 const key=button.dataset.key;
 button.onpointerdown=e=>{
  e.preventDefault();button.setPointerCapture(e.pointerId);button.classList.add('pressed');
  touchKeys.set(e.pointerId,{key,startX:e.clientX,time:performance.now(),turn:0});
  if(key==='Space'&&orbit.walk)visits.boar?.jump();
 };
 button.onpointermove=e=>{
  const input=touchKeys.get(e.pointerId);
  if(input&&(key==='KeyW'||key==='KeyS'))input.turn=T.MathUtils.clamp((e.clientX-input.startX)/43,-1,1);
 };
 function release(e){
  const input=touchKeys.get(e.pointerId);if(!input)return;
  if(e.type==='pointerup'&&key==='ShiftLeft'&&orbit.walk&&performance.now()-input.time<290)setSprint(!sprintLocked);
  touchKeys.delete(e.pointerId);button.classList.remove('pressed');
 }
 button.onpointerup=button.onpointercancel=button.onlostpointercapture=release;
});
function motion(dt){
 const fingers=touchKeys.values(),pressed=touchKeys.size?new Set(keys):keys;let steering=0;
 for(const input of fingers){pressed.add(input.key);if(Math.abs(input.turn)>Math.abs(steering))steering=input.turn}
 const sign=(a,b)=>Number(pressed.has(a))-Number(pressed.has(b));
 const turn=T.MathUtils.clamp(sign('KeyD','KeyA')+sign('ArrowRight','ArrowLeft')+steering,-1,1),lift=sign('KeyE','KeyQ'),forward=T.MathUtils.clamp(sign('KeyW','KeyS')+sign('ArrowUp','ArrowDown'),-1,1);
 const boost=pressed.has('ShiftLeft')||pressed.has('ShiftRight')||orbit.walk&&sprintLocked;S.speed=0;
 if(S.mode==='fly'){
  S.yaw+=turn*dt*.94;const velocity=(forward||Number(S.playing))*(boost?1060:S.cruise);
  if(velocity){const x=S.x+Math.sin(S.yaw)*velocity*dt,y=S.y+Math.cos(S.yaw)*velocity*dt;
   if(district(x,y)||window.NJMetroFringe?.height(x,y)!=null){S.distance+=Math.abs(velocity*dt);S.x=x;S.y=y;S.speed=velocity}else{if(S.playing)notify('已到市界，可以转向或打开全域地图。');S.playing=false}}
  const clearance=(x,y)=>{const a=canopy.sample(x,y);return flightLand.height(x,y)+Math.max(0,a.roof,a.forest?10:0)+10};
  const ahead=Math.min(125,Math.abs(velocity)*.5)*Math.sign(velocity),safe=clearance(S.x,S.y),anticipate=clearance(S.x+Math.sin(S.yaw)*ahead,S.y+Math.cos(S.yaw)*ahead);
  S.alt=Math.min(10000,Math.max(safe,S.alt+lift*(boost?650:75)*dt, S.alt+(anticipate-S.alt)*Math.min(1,dt*3)));
  cam.fov=51*S.zoom;cam.near=.6;cam.far=115000;
  cam.position.set(S.x,S.alt,-S.y);cam.rotation.order='YXZ';cam.rotation.set(S.pitch,-S.yaw,-turn*.034,'YXZ');
  if(bird){NJEagle.animate(bird.group,{time:sceneTime,dt,turn,lift,speed:Math.abs(S.speed)});bird.group.rotation.z=T.MathUtils.lerp(bird.group.rotation.z,-turn*.25,dt*4)}
 }else if(orbit.walk){
  const keySprint=keys.has('ShiftLeft')||keys.has('ShiftRight');
  const hasDirection=pressed.has('KeyW')||pressed.has('KeyS')||pressed.has('ArrowUp')||pressed.has('ArrowDown');
  visits.move(dt,keySprint&&!hasDirection?1:forward,turn,boost);
 }else{
  orbit.angle+=turn*dt*.9;orbit.range=Math.max(2,Math.min(orbit.radius*9,orbit.range*Math.exp(-forward*dt)));orbit.tilt=Math.max(.03,Math.min(1.5,orbit.tilt+lift*dt));
  const h=Math.cos(orbit.tilt)*orbit.range;
  cam.position.set(orbit.center.x+Math.sin(orbit.angle)*h,orbit.center.y+Math.sin(orbit.tilt)*orbit.range,orbit.center.z+Math.cos(orbit.angle)*h);
  cam.lookAt(orbit.center);cam.fov=44;cam.near=.06;cam.far=115000;
 }
 cam.updateProjectionMatrix();cam.updateMatrixWorld();const dome=S.mode==='fly'?sky:visitSky;dome.position.copy(cam.position);dome.scale.setScalar(Math.min(70000,cam.far*.8));
}
const portraitLayout=matchMedia('(orientation:portrait)');
function render(now){
 requestAnimationFrame(render);if(document.hidden)return;let dt=Math.min(.08,Math.max(0,(now-prev)/1000));prev=now;
 const surface=document.documentElement.dataset.surface;
 if(window.NJLayout.mobile && S.frame>0 && (surface==='metro'||surface==='map'||(surface==='catalog'&&portraitLayout.matches)))return;
 if(!document.querySelector('#atlas').hidden||document.querySelector('dialog[open]')||(window.NJLayout.mobile&&surface==='catalog'))dt=0;
 sceneTime+=dt;
 const width=stage.clientWidth,height=stage.clientHeight;
 const resized=width>0&&height>0&&(render.width!==width||render.height!==height);
 if(resized){renderer.setSize(width,height,false);render.width=width;render.height=height;const old=cam.aspect;cam.aspect=birdCam.aspect=width/Math.max(height,1);if(S.mode!=="fly"&&!orbit.walk)orbit.range*=Math.min(1,old)/Math.min(1,cam.aspect);if(bird){const portrait=Math.max(1,.93/cam.aspect);bird.group.position.set(0,-1.07*portrait,-7*portrait)}birdCam.updateProjectionMatrix()}
 motion(dt);if(S.mode==='fly'){flightLand.update(S.x,S.y,sceneTime);metroStream?.(S.x,S.y,S.alt,sceneTime)}if(now-lastStream>380){stream();lastStream=now}
 NJRiverfrontDisplay.frame(S.mode==='fly'?null:inspect);NJWaterClock.value=sceneTime;visits.update(dt,sceneTime,S,resized);renderer.clear();renderer.render(S.mode==='fly'?world:gallery,cam);
 if(S.mode==='fly'&&bird){renderer.clearDepth();renderer.render(birdScene,birdCam)}
 if(firstFrame){firstFrame=false;window.NJStartup?.ready()}
 S.frame++;if(now-lastHud>200){window.dispatchEvent(new Event('atlas-hud'));lastHud=now}
}
function focusPoint(p){if(!inspect)return;if(orbit.walk)walk();
 if(!p||typeof p==='string')visits.resetFocus(p||'subject');
 else{orbit.center.set(p.center[0],p.center[2],-p.center[1]);orbit.range=Math.max(3,p.radius*2.55/Math.min(1,cam.aspect))}changed()}
view.addEventListener('dblclick',e=>{if(S.mode==='fly'||!visits.model||orbit.walk)return;const r=view.getBoundingClientRect();ray.setFromCamera(new T.Vector2(2*(e.clientX-r.left)/r.width-1,1-2*(e.clientY-r.top)/r.height),cam);ray.far=12000;const hit=ray.intersectObject(visits.model,true)[0];if(hit){orbit.center.copy(hit.point);orbit.range=Math.max(2,orbit.range*.36);notify('已对焦所点位置');changed()}});
window.NJengine={metroLayer,state:S,focusPoint,orbit,sites,open,back,walk,toggle,flyTo,height,district,renderer,cam,siteNodes,tileMap,extraNodes,visits,flightLand,getCenter,get current(){return inspect},get modelReady(){return visits.ready}};
const homeSite=sites.find(o=>o.key==='zifeng');
flyTo(homeSite,false);S.ready=true;window.dispatchEvent(new Event('atlas-engine-ready'));
if(S.mode==='fly'&&S.selected===homeSite.key)loadFlight(homeSite);
requestAnimationFrame(render);
})()





