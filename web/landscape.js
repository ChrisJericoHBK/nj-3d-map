/* Continuous metric terrain. Local visit meshes share a boundary with the surrounding ground. */
window.NJWaterClock={value:0};
window.NJWaterSurfaceGLSL=`float riverStrength=1.-smoothstep(25.,4700.,distance(cameraPosition,waterPos));vec2 wp=waterPos.xz;
float broad=sin(dot(wp,vec2(.09,.15))+tFlow*.36+sin(wp.x*.044));float fine=sin(dot(wp,vec2(1.72,.64))+tFlow*1.36+1.35*broad);
float filt=1.-smoothstep(.06,1.6,max(fwidth(wp.x),fwidth(wp.y)));float sparkle=pow(max(0.,.56*fine+.44*broad),7.);
vec3 sight=normalize(cameraPosition-waterPos);float reflection=.14*pow(1.-abs(sight.y),2.);
diffuseColor.rgb=mix(diffuseColor.rgb,mix(diffuseColor.rgb,vec3(.28,.37,.40),reflection)+riverStrength*vec3(.047,.065,.072)*(sparkle*filt+.06*broad),waterCoverage);`;
window.NJLandscape=(()=>{
 const catalogue=window.NJregions||[],pending=new Map(),cache=new Map();
 const T=THREE,heritage=new Map(),features=new Map();
 // Share background bandwidth across visits. A new subject never waits for one of these slots.
 const backgroundSlots=Array.from({length:window.NJLayout.mobile?2:3},()=>Promise.resolve());
 async function waterPart(key,priority='low',signal){
  let job=heritage.get(key);
  if(!job){
   job=NJWaterHeritage.loadPart(T,key,priority,signal);heritage.set(key,job);
   const forget=()=>{if(heritage.get(key)===job)heritage.delete(key)};
   signal?.addEventListener('abort',forget,{once:true});
   job.then(()=>{},forget).then(()=>signal?.removeEventListener('abort',forget));
  }else if(priority==='high')NJWaterHeritage.prioritize(key);
  const template=await job,clone=template.clone(true);clone.userData.dispose=()=>clone.removeFromParent();return clone;
 }
 async function waterLayer(key){
  const [main,...details]=await Promise.all(NJWaterHeritage.parts(key).map(part=>waterPart(part)));
  for(const detail of details)for(const mesh of [...detail.children])main.add(mesh);
  return main;
 }
 async function singleFeature(i){
  if(!features.has(i))features.set(i,NJPoi3D.load(T,i,'low').then(full=>{
   const m=NJPoi3D.meta[i],g=new T.Group();
   for(const o of [...full.children])if(o.userData.kind==='core'&&o.name!=='实际登记线位'){g.add(o)}
   NJPoi3D.dispose(full);const r=NJplaces[i];g.position.set(r.x,m.groundZ,-r.y);g.name=r.name;g.userData.placeId=i;return g;
  }).catch(e=>{features.delete(i);throw e}));
  return (await features.get(i)).clone(true);
 }
 const choose=NJAtlasPlaces.regionFor;
 const gzip=async(s,Type)=>new Type(await new Response(new Blob([Uint8Array.from(atob(s),c=>c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
 window.NJMountainTile=async d=>{
  const p=pending.get(d.key);if(!p)return;
  try{const [z,cover,wet,bytes,img,wetTex]=await Promise.all([gzip(d.z,Int16Array),gzip(d.cover,Uint8Array),d.wet?gzip(d.wet,Uint8Array):null,gzip(d.routes,Uint8Array),new T.TextureLoader().loadAsync('data:image/jpeg;base64,'+d.img),d.waterMask?new T.TextureLoader().loadAsync('data:image/png;base64,'+d.waterMask):null]);
   img.colorSpace=T.SRGBColorSpace;img.anisotropy=4;const routes=[],v=new DataView(bytes.buffer);let off=0;
   while(off<bytes.length){const k=v.getUint8(off),n=v.getUint16(off+1,true);off+=3;const pts=new Float32Array(n*2);for(let i=0;i<n;i++){pts[2*i]=d.cx+v.getInt16(off,true)*.5;pts[2*i+1]=d.cy+v.getInt16(off+2,true)*.5;off+=4}routes.push({k,pts})}
   const result={...d,z,cover,wet,img,wetTex,routes};cache.set(d.key,result);p.resolve(result);
  }catch(e){p.reject(e)}
 };
 function get(region,priority='low'){
  if(!region)return Promise.resolve(null);
  if(cache.has(region.key))return Promise.resolve(cache.get(region.key));
  if(pending.has(region.key)){const job=pending.get(region.key);if(priority==='high')job.script.fetchPriority='high';return job.promise}
  let resolve,reject;const script=document.createElement('script');let promise=new Promise((a,b)=>{resolve=a;reject=b}).finally(()=>{pending.delete(region.key);script.remove()});
  pending.set(region.key,{promise,resolve,reject,script});script.fetchPriority=priority;script.src='web/mountains/'+region.key+'.js';script.onerror=()=>reject(new Error('山水地形未能载入 '+region.name));document.head.append(script);return promise;
 }
 function heightAt(d,x,y,fallback){
  if(!d||Math.abs(x-d.cx)>d.radius||Math.abs(y-d.cy)>d.radius)return fallback(x,y);
  const n=d.n,fx=(x-d.cx+d.radius)/d.step,fy=(y-d.cy+d.radius)/d.step,i=Math.min(n-2,Math.floor(fx)),j=Math.min(n-2,Math.floor(fy)),u=fx-i,v=fy-j,k=j*n+i;
  const a=d.z[k],b=d.z[k+1],c=d.z[k+n],e=d.z[k+n+1];return (v<u?a+(b-a)*u+(e-b)*v:a+(e-c)*u+(c-a)*v)*.1;
 }
 const lim=(n,a,b)=>Math.max(a,Math.min(b,n));
 function axis(min,max,inner,range,step){
  let lead=Math.max(1,Math.ceil((min+range)/step)),tail=Math.max(1,Math.ceil((range-max)/step)),axis=[];
  for(let i=0;i<lead;i++)axis.push(-range+(min+range)*i/lead);
  for(let i=0;i<=inner;i++)axis.push(min+(max-min)*i/inner);
  for(let i=1;i<=tail;i++)axis.push(max+(range-max)*i/tail);
  return {axis,first:lead,last:lead+inner};
 }
 function indexOf(a,x){let l=0,r=a.length-1;while(r-l>1){const m=l+r>>1;if(a[m]<=x)l=m;else r=m}return l}
 async function create({r,reg=choose(r),d,localBounds,localGround,height,atlasTex,getSite,addCollider,siteZ,sourceModel,tileMap,extraNodes}){
  if(d===undefined)d=await get(reg);
  const group=new T.Group(),root=new T.Group();group.name=reg?.name||'连续地理环境';group.add(root);
  const a=(r.heading||0)*Math.PI/180,c=Math.cos(a),s=Math.sin(a),B=localBounds;
  const east=(lx,lz)=>r.x+c*lx+s*lz,north=(lx,lz)=>r.y+s*lx-c*lz;
  function local(x,y){const dx=x-r.x,dy=y-r.y;return [c*dx+s*dy,s*dx-c*dy]}
  const native=(x,y)=>heightAt(d,x,y,height);
  function elevation(lx,lz){
   const nx=lim(lx,B.minX,B.maxX),nz=lim(lz,B.minZ,B.maxZ),out=Math.hypot(lx-nx,lz-nz);
   if(out<.001){const z=localGround(nx,nz);if(Number.isFinite(z))return z}
   const raw=native(east(lx,lz),north(lx,lz))-siteZ;
   if(out>92)return raw;
   const target=localGround(nx,nz);if(!Number.isFinite(target))return raw;
   const at=native(east(nx,nz),north(nx,nz))-siteZ;
   let blend=lim(1-out/92,0,1);blend=blend*blend*(3-2*blend);return raw+(target-at)*blend;
  }
  const innerScale=Math.max(30,(B.maxX-B.minX)/14,(B.maxZ-B.minZ)/14);
  const span=d?Math.max(4700,d.radius*1.14,Math.abs(r.x-d.cx)+d.radius*.78,Math.abs(r.y-d.cy)+d.radius*.78):Math.max(2800,innerScale*17);
  const R=Math.ceil(Math.max(r.regionViewKey==='walls'?10800:span,B.maxX+300,-B.minX+300,B.maxZ+300,-B.minZ+300)/120)*120;
  const step=d?Math.max(32,Math.ceil(R/142/4)*4):80;
  let countX=Math.max(12,Math.min(110,Math.round((B.maxX-B.minX)/12))),countZ=Math.max(12,Math.min(110,Math.round((B.maxZ-B.minZ)/12)));
  // Match every actual edge vertex; interpolation then meets along the whole boundary on either side.
  sourceModel?.traverse(o=>{if(!o.isMesh||!(o.userData.kind==='ground'||o.name.includes('卫星影像与实际道路')))return;
   const p=o.geometry.attributes.position;let cols=1;while(cols<p.count&&Math.abs(p.getZ(cols)-p.getZ(0))<.025)cols++;
   const rows=p.count/cols;if(cols>=3&&cols<=640&&Number.isInteger(rows)&&rows>=3&&rows<=640){countX=cols-1;countZ=rows-1}
  });
  const ax=axis(B.minX,B.maxX,countX,R,step),az=axis(B.minZ,B.maxZ,countZ,R,step);
  const xs=ax.axis,zs=az.axis,nx=xs.length,nz=zs.length,p=new Float32Array(nx*nz*3),uv=new Float32Array(nx*nz*2),regionUv=new Float32Array(nx*nz*2),faces=[];
  const map=NJterrain;
  for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){const x=xs[i],z=zs[j],wx=east(x,z),wy=north(x,z),k=j*nx+i;
   const h=elevation(x,z);p[3*k]=x;p[3*k+1]=h;p[3*k+2]=z;
   uv[2*k]=(wx/map.tile-map.xmin)/(map.xend-map.xmin);uv[2*k+1]=(wy/map.tile-map.ymin)/(map.yend-map.ymin);
   if(d){regionUv[2*k]=(wx-d.cx+d.radius)/(2*d.radius);regionUv[2*k+1]=(wy-d.cy+d.radius)/(2*d.radius)}
   if(i===nx-1||j===nz-1||i>=ax.first&&i<ax.last&&j>=az.first&&j<az.last)continue;
   faces.push(k,k+nx+1,k+1,k,k+nx,k+nx+1);
  }
  function inside(x,z){return x>=B.minX&&x<=B.maxX&&z>=B.minZ&&z<=B.maxZ}
  function ground(x,z){
   if(inside(x,z)){const g=localGround(x,z);if(Number.isFinite(g))return g}
   if(Math.abs(x)>R||Math.abs(z)>R)return Infinity;
   const i=indexOf(xs,x),j=indexOf(zs,z),u=(x-xs[i])/(xs[i+1]-xs[i]),v=(z-zs[j])/(zs[j+1]-zs[j]);
   const k=j*nx+i,a=p[3*k+1],b=p[3*(k+1)+1],c=p[3*(k+nx)+1],e=p[3*(k+nx+1)+1];return v<u?a+(b-a)*u+(e-b)*v:a+(e-c)*u+(c-a)*v;
  }
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(p,3));geo.setAttribute('uv',new T.BufferAttribute(uv,2));geo.setAttribute('regionalUv',new T.BufferAttribute(regionUv,2));geo.setIndex(faces);geo.computeVertexNormals();
  const mat=new T.MeshLambertMaterial({map:atlasTex});
  if(d){mat.onBeforeCompile=sh=>{sh.uniforms.localSatellite={value:d.img};sh.uniforms.waterMap={value:d.wetTex};sh.uniforms.tFlow=NJWaterClock;
    sh.vertexShader='attribute vec2 regionalUv;varying vec2 vReg;varying vec3 waterPos;\n'+sh.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\nvReg=regionalUv;waterPos=(modelMatrix*vec4(position,1.)).xyz;');
    sh.fragmentShader='uniform sampler2D localSatellite;uniform sampler2D waterMap;uniform float tFlow;varying vec2 vReg;varying vec3 waterPos;\n'+sh.fragmentShader.replace('#include <map_fragment>',`vec4 colorMap=texture2D(map,vMapUv);vec2 rim=min(vReg,1.-vReg);float interior=smoothstep(0.,.013,min(rim.x,rim.y));diffuseColor*=mix(colorMap,texture2D(localSatellite,clamp(vReg,0.,1.)),interior);float waterCoverage=interior*texture2D(waterMap,clamp(vReg,0.,1.)).r;`+NJWaterSurfaceGLSL);};mat.customProgramCacheKey=()=>'regionalSatelliteV2'}
  const groundMesh=new T.Mesh(geo,mat);groundMesh.name='连续山体、水面与两岸地形';groundMesh.userData.kind='ground';groundMesh.receiveShadow=true;root.add(groundMesh);
  const held=[geo],materials=[mat],ownership=[];
  if(d){
   const pos=[],col=[],idx=[],palette=['','#a59e8a','#6e8e94','#85888a','#747b7e'].map(v=>new T.Color(v||'#888888'));
   for(const {k,pts} of d.routes){
    const width=[0,1.55,2.2,5.3,10][k];let prev=null;
    for(let v=0;v<pts.length;v+=2){const [x,z]=local(pts[v],pts[v+1]);
     if(prev){
      const dx=x-prev[0],dz=z-prev[1],len=Math.hypot(dx,dz),cut=Math.max(1,Math.ceil(len/28));
      if(len>.18){const sx=-dz/len*width/2,sz=dx/len*width/2;
       for(let j=0;j<cut;j++){const x1=prev[0]+dx*j/cut,z1=prev[1]+dz*j/cut,x2=x1+dx/cut,z2=z1+dz/cut;
        if(Math.max(Math.abs(x1),Math.abs(z1),Math.abs(x2),Math.abs(z2))>=R-12||inside((x1+x2)/2,(z1+z2)/2))continue;
        const pi=pos.length/3;
        for(const [xx,zz] of [[x1-sx,z1-sz],[x1+sx,z1+sz],[x2+sx,z2+sz],[x2-sx,z2-sz]]){pos.push(xx,ground(xx,zz)+.065,zz);col.push(palette[k].r,palette[k].g,palette[k].b)}
        idx.push(pi,pi+1,pi+2,pi,pi+2,pi+3);
       }
      }
     }prev=[x,z];
    }
   }
   const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('color',new T.Float32BufferAttribute(col,3));g.setIndex(idx);g.computeVertexNormals();
   const m=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});const paths=new T.Mesh(g,m);paths.name='城外道路与实际登山步道';paths.userData.kind='road';root.add(paths);addCollider(paths);held.push(g);materials.push(m);
   const forest=[];for(let j=2;j<d.n-1;j+=2)for(let i=2;i<d.n-1;i+=2){
    if(d.cover[j*d.n+i]!==10)continue;const seed=((Math.imul(i,73856093)^Math.imul(j,19349663))>>>0);
    let rand=seed;const rnd=()=>{rand=(Math.imul(rand,1664525)+1013904223)>>>0;return rand/4294967296};const dense=Math.abs(d.cx-d.radius+i*d.step-r.x)<2600&&Math.abs(d.cy-d.radius+j*d.step-r.y)<2600;
    for(let k=0;k<(dense?6:2);k++){const wx=d.cx-d.radius+i*d.step+(rnd()-.5)*d.step*2,wy=d.cy-d.radius+j*d.step+(rnd()-.5)*d.step*2,[xx,zz]=local(wx,wy);
     if(inside(xx,zz)||Math.max(Math.abs(xx),Math.abs(zz))>R-60)continue;
     forest.push([xx,ground(xx,zz),zz,6.6+8.2*rnd(),Math.floor(rnd()*2147483647)]);}}
   // Three offset bough clusters form one reusable canopy; the separate trunks keep
   // the regional trees grounded when the visitor walks beyond a landmark compound.
   const branch=new T.IcosahedronGeometry(1,0),bp=branch.attributes.position,cp=[],cc=[];
   for(const [ox,oy,oz,sx,sy,sz] of [[-.26,-.12,.08,.73,.77,.74],[.29,-.14,-.12,.76,.72,.81],[.07,.24,.13,.70,.76,.68]]){
    for(let i=0;i<bp.count;i++){const x=bp.getX(i),y=bp.getY(i),z=bp.getZ(i),r=1+.13*Math.sin(x*6.1+z*4.4)*Math.cos(y*7.3-x);
     cp.push(ox+x*sx*r,oy+y*sy*r,oz+z*sz*r);const light=.82+.12*y+.07*Math.sin(x*4.1+z*3.2);cc.push(light,light+.022,light*.90)}
   }
   branch.dispose();const crown=new T.BufferGeometry();crown.setAttribute('position',new T.Float32BufferAttribute(cp,3));crown.setAttribute('color',new T.Float32BufferAttribute(cc,3));crown.computeVertexNormals();
   const m2=new T.MeshLambertMaterial({vertexColors:true}),inst=new T.InstancedMesh(crown,m2,forest.length),ob=new T.Object3D();
   const bark=new T.CylinderGeometry(.66,1,1,5),wood=new T.MeshLambertMaterial({color:'#675c48'}),trunks=new T.InstancedMesh(bark,wood,forest.length);
   const colors=['#506f48','#5d7b53','#637f4e','#4b6945','#6c8053','#566f49'].map(h=>new T.Color(h));
   forest.forEach(([x,y,z,h,seed],i)=>{ob.rotation.y=seed%43;ob.position.set(x,y+h*.63,z);ob.scale.set(h*.44,h*.39,h*.47);ob.updateMatrix();inst.setMatrixAt(i,ob.matrix);inst.setColorAt(i,colors[seed%6]);
    ob.position.set(x,y+h*.245,z);ob.scale.set(h*.023,h*.49,h*.023);ob.updateMatrix();trunks.setMatrixAt(i,ob.matrix)});
   inst.name='WorldCover 林地树冠';trunks.name='林地树干';root.add(inst,trunks);held.push(crown,bark);materials.push(m2,wood);ownership.push(inst,trunks);
  }
  const globalFrame=new T.Group();globalFrame.rotation.y=-a;const origin=new T.Group();origin.position.set(-r.x,-siteZ,r.y);globalFrame.add(origin);root.add(globalFrame);
  let lastMirror=-10;const mirrored=new Map(),matMaps=new Map();
  function masked(base,bounds,type){
   const id=base.uuid+type;if(matMaps.has(id))return matMaps.get(id);
   const m=base.clone(),prior=base.onBeforeCompile.bind(base);
   m.onBeforeCompile=sh=>{
    prior(sh);sh.uniforms.regionalExclusion={value:new T.Vector4(bounds.minX,bounds.maxX,bounds.minZ,bounds.maxZ)};
    sh.vertexShader='varying vec2 vDisplayLocal;\n'+sh.vertexShader.replace('#include <worldpos_vertex>','#include <worldpos_vertex>\nvDisplayLocal=(modelMatrix*vec4(transformed,1.)).xz;');
    sh.fragmentShader='varying vec2 vDisplayLocal;uniform vec4 regionalExclusion;\n'+sh.fragmentShader.replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\nif(vDisplayLocal.x>regionalExclusion.x&&vDisplayLocal.x<regionalExclusion.y&&vDisplayLocal.y>regionalExclusion.z&&vDisplayLocal.y<regionalExclusion.w)discard;');};
   m.customProgramCacheKey=()=>base.customProgramCacheKey()+'regCut'+type;matMaps.set(id,m);materials.push(m);return m;
  }
  const horizon={minX:-R+.6,maxX:R-.6,minZ:-R+.6,maxZ:R-.6};
  for(const t of tileMap.values()){
   if(Math.hypot((t.ix+.5)*NJterrain.tile-r.x,(t.iy+.5)*NJterrain.tile-r.y)>48000)continue;
   const ob=t.coarse.clone();ob.material=masked(t.coarse.material,horizon,'far');ob.visible=true;origin.add(ob);
  }
  function syncCity(time){
   if(time>=lastMirror&&time-lastMirror<.5)return;lastMirror=time;
   const needed=new Set();
   function copy(id,src,outer,source){
    needed.add(id);if(mirrored.get(id)?.src===src)return;
    mirrored.get(id)?.ob.removeFromParent();const ob=src.clone(true);ob.visible=true;ob.traverse(o=>{if(o.isMesh)o.material=masked(o.material,B,'buildings')});
    if(outer)ob.position.add(outer);origin.add(ob);mirrored.set(id,{src,ob});
   }
   for(const [k,t] of tileMap){if(!t.vector||Math.hypot((t.ix+.5)*NJterrain.tile-r.x,(t.iy+.5)*NJterrain.tile-r.y)>R+4600)continue;
    for(const child of t.vector.children)if(child.userData.kind==='building')copy('b'+k,child,t.vector.position);
   }
   for(const [k,ob] of extraNodes)if(ob)copy('e'+k,ob);
   for(const [k,v] of mirrored)if(!needed.has(k)){v.ob.removeFromParent();mirrored.delete(k)}
  }
  syncCity(0);
  let alive=true;const backgroundWater=new AbortController();
  const self=r.key||window.NJPoi3D?.meta[r.placeId]?.landmarkKey;
  const distance=other=>Math.hypot(other.x-r.x,other.y-r.y);
  const peers=NJsites.filter(other=>other.key!==self&&distance(other)<Math.min(R*.96,r.regionViewKey==='walls'?11100:6400)).sort((a,b)=>distance(a)-distance(b));
  const installedPeers=[];
  async function addPeer(peer){
   const near=distance(peer)<1850||d?.sites.includes(peer.key);
   const node=await getSite(near?peer.key:peer.key+'_lod','low');if(!alive)return;
   const copy=node.clone(true);copy.visible=true;origin.add(copy);copy.updateWorldMatrix(true,true);
   if(near)addCollider(copy);installedPeers.push(peer);
  }
  async function addFeature(i){
   const ob=await singleFeature(i);if(!alive)return;
   origin.add(ob);ob.updateWorldMatrix(true,true);addCollider(ob);
  }
  async function addWater(key,priority){
   const node=await waterPart(key,priority,priority==='low'?backgroundWater.signal:undefined);
   if(!alive){node.userData.dispose();return}
   origin.add(node);ownership.push(node);node.updateWorldMatrix(true,true);addCollider(node);
  }
  const regionPOIs={yangtze_south:[79],zijin:[605],qinhuai:[629,636,648,685],xuanwu:[582],laoshan:[431]};
  const waterKeys=catalogue.filter(q=>['qinhuai','xuanwu'].includes(q.key)&&(r.regionViewKey==='walls'||Math.hypot(q.cx-r.x,q.cy-r.y)<R+1300)).map(q=>q.key);
  if(d?.key==='yangtze_south')waterKeys.push('dashengguan-road');
  const required=new Set(window.NJWaterHeritage?NJAtlasPlaces.waterFor(r):[]);
  const walkable=Promise.all([...required].map(key=>addWater(key,'high')));
  const localWater=[],distantWater=[];
  if(window.NJWaterHeritage)for(const key of new Set([...required,...waterKeys])){
   const list=key===d?.key||required.has(key)?localWater:distantWater;
   for(const part of NJWaterHeritage.parts(key))if(!required.has(part))list.push(()=>addWater(part,'low'));
  }
  const nearbyJobs=peers.map(peer=>({distance:distance(peer),load:()=>addPeer(peer)}));
  for(const i of regionPOIs[d?.key]||[])if(i!==r.placeId)nearbyJobs.push({distance:distance(NJplaces[i]),load:()=>addFeature(i)});
  nearbyJobs.sort((a,b)=>a.distance-b.distance);
  const jobs=[...localWater,...nearbyJobs.map(job=>job.load),...distantWater];
  async function loadSurroundings(){
   await walkable;
   await new Promise(done=>setTimeout(done,0));
   let next=0,firstError;
   async function worker(){
    while(alive&&next<jobs.length){
     try{await jobs[next++]()}catch(error){firstError??=error}
    }
   }
   if(!alive)return;
   const workers=backgroundSlots.slice(0,jobs.length).map((previous,i)=>{
    const work=previous.then(worker);backgroundSlots[i]=work;return work;
   });
   await Promise.all(workers);
   if(firstError)throw firstError;
  }
  const scenic=!!r.regionViewKey||!!d&&((r.key&&d.sites.includes(r.key))||['hill','water','quarry','basalt'].includes(window.NJPoi3D?.meta[r.placeId]?.code)||/江大桥|大胜关|玄武湖|城墙|秦淮河/.test(r.name));
  const center=d?local(d.cx,d.cy):[0,0];
  const isWater=d?.kind==='river'||d?.kind==='lake'||d?.kind==='heritage';
  function overview(wide=true){
   if(r.regionViewKey==='walls'&&wide){const [x,z]=local(-2010,1840);return {center:[x,45-siteZ,z],radius:4480,angle:.3,tilt:.7}}
   const fraction=wide?1:0;let x=center[0]*(wide?.65:.16),z=center[1]*(wide?.65:.16);
   if(!wide&&self==='sun_yatsen'){x=0;z=-120}
   if(!wide&&r.placeId===79){const p=NJPoi3D.meta[79].focus.center;x=p[0];z=p[2]}
   if(!wide&&self==='niushou_palace'){x=-25;z=56}
   const radius=wide?(d?Math.min(3550,d.radius*.75):1700):(d?.kind==='river'?1450:d?.kind==='lake'?780:d?.kind==='heritage'?420:self==='sun_yatsen'?640:self==='niushou_palace'||self==='niushou_pagoda'?320:340);
   return {center:[x,(ground(x,z)||0)+radius*(isWater?.024:.054),z],radius,angle:isWater?(self==='yangtze_bridge'?.83:.68):d?.key==='niushou'?-1.31:.13,tilt:wide?.42:isWater?.34:d?.key==='niushou'?.167:.075};
  }
  const bounds={minX:-R+3,maxX:R-3,minZ:-R+3,maxZ:R-3};
  const ready=loadSurroundings().finally(()=>{group.userData.loadingDetails=false});
  group.userData={name:reg?.name||'周边山水',regionKey:reg?.key,innerBounds:{...B},syncCity,bounds,ready,walkable,loadingDetails:true,ground,overview,scenic,origin,peers:installedPeers,
    isWater:(lx,lz)=>{if(!d?.wet||inside(lx,lz))return false;const x=east(lx,lz),y=north(lx,lz),i=Math.round((x-d.cx+d.radius)/d.step),j=Math.round((y-d.cy+d.radius)/d.step);if(i<0||i>=d.n||j<0||j>=d.n)return false;const k=j*d.n+i;return !!(d.wet[k>>3]&(1<<(k%8)))},
    waterHeight:(x,y)=>{const p=local(x,y);return ground(p[0],p[1])+siteZ+.09},
    dispose(){alive=false;backgroundWater.abort();group.removeFromParent();for(const g of held)g.dispose();for(const m of materials)m.dispose();for(const o of ownership){if(o.isInstancedMesh)o.dispose();else o.userData.dispose?.()}root.clear();}};
  return group;
 }
 return {create,choose,get,heightAt,waterPart,waterLayer};
})();

/* On approach the city terrain yields to the same measured relief used on foot. */
window.createNanjingFlightLandscape=function(T,{world,baseline,atlasTex}){
 const uniform={value:new T.Vector4(0,0,-1,0)};let key=null,view=null,serial=0,current=null,last=-1;
 const groups=new Map();let pendingPart=null;
 function mask(m){
  const prior=m.onBeforeCompile.bind(m);m.onBeforeCompile=sh=>{prior(sh);sh.uniforms.ridgeArea=uniform;
   sh.vertexShader='varying vec2 vCityPlane;\n'+sh.vertexShader.replace('#include <worldpos_vertex>','#include <worldpos_vertex>\nvCityPlane=(modelMatrix*vec4(transformed,1.)).xz;');
   sh.fragmentShader='varying vec2 vCityPlane;uniform vec4 ridgeArea;\n'+sh.fragmentShader.replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\nif(ridgeArea.z>0.&&max(abs(vCityPlane.x-ridgeArea.x),abs(vCityPlane.y-ridgeArea.y))<ridgeArea.z)discard;');};
  m.customProgramCacheKey=()=>'flightReliefMask';return m;
 }
 function mesh(d){
  const stride=d.n>440?3:2,seq=[];for(let i=0;i<d.n-1;i+=stride)seq.push(i);seq.push(d.n-1);
  const n=seq.length,p=[],uv=[],idx=[];
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){const xi=seq[i],yi=seq[j],x=xi*d.step-d.radius,y=yi*d.step-d.radius,dist=Math.min(d.radius-Math.abs(x),d.radius-Math.abs(y));
   let z=d.z[yi*d.n+xi]*.1;if(dist<130){const f=Math.max(0,Math.min(1,dist/130));z=f*z+(1-f)*baseline(d.cx+x,d.cy+y)}
   p.push(x,z+.09,-y);uv.push(xi/(d.n-1),yi/(d.n-1));
   if(i<n-1&&j<n-1){const k=j*n+i;idx.push(k,k+1,k+n+1,k,k+n+1,k+n)}
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();
  const mesh=new T.Mesh(g,new T.MeshLambertMaterial({map:d.img}));mesh.position.set(d.cx,0,-d.cy);mesh.name=d.name;return mesh;
 }
 async function change(r){
  key=r?.key;const id=++serial;if(view){view.removeFromParent();view.geometry.dispose();view.material.dispose();view=null}
  uniform.value.z=-1;current=null;if(!r)return;
  const d=await NJLandscape.get(r);if(serial!==id)return;
  view=mesh(d);world.add(view);current=d;uniform.value.set(d.cx,-d.cy,d.radius,0);
 }
 function update(x,y,t){
  if(t>=last&&t-last<.55)return;last=t;
  const r=NJLandscape.choose({x,y,name:''});if((r?.key||null)!==(key||null))change(r).catch(console.error);
  const important=window.NJWaterHeritage;
  if(!important)return;
  let next=null,nearest=Infinity;
  for(const key of ['qinhuai','xuanwu','dashengguan-road']){
   const a=NJregions.find(r=>r.key===(key==='dashengguan-road'?'yangtze_south':key)),dist=Math.hypot(x-a.cx,y-a.cy);
   for(const part of important.parts(key)){
    if(groups.has(part))groups.get(part).visible=dist<10800;
    else if(dist<10800&&dist<nearest){nearest=dist;next=part}
   }
  }
  if(next&&!pendingPart){
   const job={key:next,controller:new AbortController()};pendingPart=job;
   NJLandscape.waterPart(next,'low',job.controller.signal).then(g=>{
    if(job.controller.signal.aborted){g.userData.dispose();return}world.add(g);groups.set(next,g);
   }).catch(e=>{if(!job.controller.signal.aborted)console.error(e)}).finally(()=>{if(pendingPart===job)pendingPart=null});
  }
 }
 function pause(keep){
  if(pendingPart&&!(keep&&NJAtlasPlaces.waterFor(keep).includes(pendingPart.key))){pendingPart.controller.abort();pendingPart=null}
 }
 return {mask,update,pause,height:(x,y)=>NJLandscape.heightAt(current,x,y,baseline),get current(){return current},get pendingWater(){return pendingPart?.key}};
};
