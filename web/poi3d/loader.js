/* Offline scene geometry. Terrain is the local collision surface; template
   details and reconstructed facades remain separate selectable meshes. */
(()=>{
 'use strict';
 const app=window.NJPoi3D,root=new URL('tiles/',document.currentScript.src);
 const previewsURL=new URL(app.flightPreviewFile||'flight-previews.js',document.currentScript.src);
 const jobs=new Map(),b64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
 function kind(label){
  if(label==='卫星纹理地形'||label==='站口地形补片')return 'ground';
  if(label==='地形剖面'||label==='底板')return 'base';
  if(/湖面与水岸|河流与渠道/.test(label))return 'water';
  if(/建筑轮廓|周边建筑/.test(label))return 'building';
  if(/代表性植被|单株树木|林地与园界/.test(label))return 'vegetation';
  if(/真实道路|轨道|园径与步道|真实登记线位/.test(label))return 'road';
  if(/登记范围|公园设施|地形点位/.test(label))return 'other';
  return 'core';
 }
 function srgb(x){x/=255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4}
 const lut=Array.from({length:256},(_,i)=>Math.round(srgb(i)*255));
 function bounds(g){g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();return g}
 async function unpack(T,i,asset,meta=app.meta[i]){
  const bytes=await new Response(new Blob([b64(asset.mesh)]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const d=new DataView(bytes),nv=d.getUint32(0,true),nf=d.getUint32(4,true),stride=d.getUint8(8);
  const mn=[12,16,20].map(k=>d.getFloat32(k,true)),s=[24,28,32].map(k=>d.getFloat32(k,true));
  const q=new Uint16Array(bytes,36,nv*3),colors=new Uint8Array(bytes,36+nv*6,nv*3),ib=36+nv*9;
  const indexBuffer=bytes.slice(ib),all=stride===2?new Uint16Array(indexBuffer):new Uint32Array(indexBuffer);
  if(all.length!==nf*3)throw new Error('景点几何索引不完整');
  const texture=await new Promise((resolve,reject)=>new T.TextureLoader().load('data:image/jpeg;base64,'+asset.img,resolve,undefined,reject));
  texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;
  const node=new T.Group();node.name=meta.name;node.userData.poiIndex=i;
  asset.parts.forEach(([label,fo,fc,vo,vc])=>{
   const type=kind(label),p=new Float32Array(3*vc),c=new Uint8Array(3*vc),uv=type==='ground'?new Float32Array(2*vc):null;
   for(let j=0;j<vc;j++){
    const k=3*(vo+j),o=3*j;
    const x=mn[0]+s[0]*q[k],y=mn[1]+s[1]*q[k+1],z=mn[2]+s[2]*q[k+2];
    p[o]=x;p[o+1]=z;p[o+2]=-y;
    c[o]=lut[colors[k]];c[o+1]=lut[colors[k+1]];c[o+2]=lut[colors[k+2]];
    if(uv){uv[2*j]=x/(2*asset.r)+.5;uv[2*j+1]=y/(2*asset.r)+.5}
   }
   const idx=new (vc<65536?Uint16Array:Uint32Array)(fc*3);
   for(let k=0;k<idx.length;k++)idx[k]=all[3*fo+k]-vo;
   const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(p,3));g.setAttribute('color',new T.BufferAttribute(c,3,true));
   if(uv)g.setAttribute('uv',new T.BufferAttribute(uv,2));
   g.setIndex(new T.BufferAttribute(idx,1));bounds(g);
   const material=type==='ground'?new T.MeshLambertMaterial({map:texture,side:T.DoubleSide}):
    new T.MeshStandardMaterial({vertexColors:true,roughness:type==='water'?.48:.88,metalness:0,flatShading:true,side:T.DoubleSide});
   if(label.endsWith('透光玻璃')){
    material.transparent=true;material.opacity=.39;material.depthWrite=false;material.roughness=.24;material.metalness=.16;
   }
   const mesh=new T.Mesh(g,material);mesh.name=label;mesh.userData={kind:type,walkable:type==='ground',label,poiIndex:i};node.add(mesh);
   if(label==='卫星纹理地形'){
    const row=Math.round(Math.sqrt(vc)),n=row-1,r=asset.r;
    if(row*row!==vc)throw new Error('地形格网不完整');
    node.userData.ground=(x,z)=>{
     const fx=Math.min(n-1e-8,Math.max(0,(x+r)*n/(2*r))),fy=Math.min(n-1e-8,Math.max(0,(-z+r)*n/(2*r)));
     const ix=Math.floor(fx),iy=Math.floor(fy),u=fx-ix,v=fy-iy,k=(iy*row+ix)*3+1;
     const a=p[k],b=p[k+3],c=p[k+row*3],d=p[k+(row+1)*3];
     return v<u?a+(b-a)*u+(d-b)*v:a+(d-c)*u+(c-a)*v;
    };
   }
  });
  const spawn=meta.spawn;node.userData.spawn={...spawn,y:node.userData.ground(spawn.x,spawn.z)};
  return node;
 }
 app.decode=unpack;
 app.accept=(i,packet)=>jobs.get(i)?.resolve(packet);
 app.load=(T,i,priority='high')=>{
  if(!Number.isInteger(i)||!app.meta[i])return Promise.reject(new Error('未知景点编号'));
  let job=jobs.get(i);
  if(!job){
   let resolve,reject;const el=document.createElement('script');
   const promise=new Promise((yes,no)=>{resolve=yes;reject=no}).finally(()=>{el.remove();jobs.delete(i)});
   job={resolve,promise,el};jobs.set(i,job);el.fetchPriority=priority;el.src=new URL(i+'.js',root).href;
   el.onerror=()=>reject(new Error('无法打开景点几何 '+i));document.head.append(el);
  }else if(priority==='high')job.el.fetchPriority='high';
  // A background landmark can extract its core meshes while the visitor opens the same complete scene.
  return job.promise.then(packet=>unpack(T,i,packet));
 };
 app.setFlightPreviews=rows=>{app.lowData=rows};
 app.loadFlightPreviews=async signal=>{
  if(app.lowData.length)return;
  if(/^https?:$/.test(location.protocol)){
   const rows=await NJAtlasPlaces.readPacket(previewsURL,'window.NJPoi3D.setFlightPreviews(',signal);
   if(!signal?.aborted)app.setFlightPreviews(rows);
  }else{
   await new Promise((resolve,reject)=>{
    const script=document.createElement('script');script.src=previewsURL.href;
    script.onload=()=>{script.remove();resolve()};script.onerror=()=>{script.remove();reject(Error('无法读取飞行预览模型'))};
    document.head.append(script);
   });
  }
 };
 app.low=(T,i)=>{
  const node=new T.Group(),encoded=app.lowData[i];if(!encoded)return node;
  const buf=b64(encoded).buffer,d=new DataView(buf),nv=d.getUint16(0,true),nf=d.getUint16(2,true);
  const q=new Int16Array(buf,4,3*nv),rgb=new Uint8Array(buf,4+6*nv,nv*3),idx=new Uint8Array(buf,4+9*nv,3*nf);
  const p=new Float32Array(nv*3),c=new Uint8Array(nv*3);
  for(let j=0;j<nv;j++){const o=j*3;p[o]=q[o]/10;p[o+1]=q[o+2]/10;p[o+2]=-q[o+1]/10;c[o]=lut[rgb[o]];c[o+1]=lut[rgb[o+1]];c[o+2]=lut[rgb[o+2]]}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(p,3));g.setAttribute('color',new T.BufferAttribute(c,3,true));g.setIndex(new T.BufferAttribute(idx,1));bounds(g);
  const mat=new T.MeshLambertMaterial({vertexColors:true,flatShading:true,side:T.DoubleSide});
  const mesh=new T.Mesh(g,mat);mesh.name=app.meta[i].name;mesh.userData.kind='core';node.userData.poiIndex=i;node.add(mesh);return node;
 };
 app.dispose=g=>{g.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material){for(const m of Array.isArray(o.material)?o.material:[o.material]){if(m.map)m.map.dispose();m.dispose()}}})};
})();
