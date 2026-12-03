/* Metric material details and mixed broadleaf canopies for close-up local visits. */
window.createNanjingSurfaceDetail=function(T){
 let sharedLeaf=null;
 function random(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}}
 function leafSpray(){
  if(sharedLeaf)return sharedLeaf;
  const canvas=document.createElement('canvas');canvas.width=canvas.height=128;const ctx=canvas.getContext('2d'),rng=random(38527);
  ctx.lineCap='round';ctx.strokeStyle='#80785b';ctx.lineWidth=1.5;
  const leaves=[];
  for(let j=0;j<9;j++){
   const a=(j/8)*4.15-2.05,len=42+13*rng();
   const tx=64+Math.sin(a)*len,ty=82-Math.cos(a)*len;
   ctx.beginPath();ctx.moveTo(64,88);ctx.quadraticCurveTo(65+Math.sin(a)*len*.65,72-Math.cos(a)*len*.33,tx,ty);ctx.stroke();
   for(let k=0;k<8;k++){
    const f=.27+k*.095,spread=4.1+.5*k,s=k%2?1:-1;
    leaves.push([64+(tx-64)*f+s*Math.cos(a)*spread,85+(ty-85)*f+s*Math.sin(a)*spread,a+s*.75,4.2+rng()*2.4,2.3+rng()*1.3,rng()]);
   }
  }
  for(const [x,y,a,l,w,t] of leaves){ctx.save();ctx.translate(x,y);ctx.rotate(a);
   ctx.fillStyle='rgb('+Math.round(145+t*90)+','+Math.round(158+t*85)+','+Math.round(127+t*86)+')';
   ctx.beginPath();ctx.moveTo(0,l);ctx.bezierCurveTo(-w*1.4,l*.25,-w,-l*.6,0,-l);ctx.bezierCurveTo(w,-l*.65,w*1.35,l*.3,0,l);ctx.fill();ctx.restore()}
  sharedLeaf=new T.CanvasTexture(canvas);sharedLeaf.colorSpace=T.SRGBColorSpace;sharedLeaf.anisotropy=4;return sharedLeaf;
 }
 function branchArrays(pos,idx,a,b,r0,r1){
  const dir=new T.Vector3().subVectors(b,a).normalize(),u=new T.Vector3().crossVectors(dir,Math.abs(dir.y)>.9?new T.Vector3(1,0,0):new T.Vector3(0,1,0)).normalize(),v=new T.Vector3().crossVectors(dir,u);
  const k=pos.length/3;for(const [p,r] of [[a,r0],[b,r1]])for(let i=0;i<6;i++){const w=i*Math.PI/3;pos.push(p.x+r*(u.x*Math.cos(w)+v.x*Math.sin(w)),p.y+r*(u.y*Math.cos(w)+v.y*Math.sin(w)),p.z+r*(u.z*Math.cos(w)+v.z*Math.sin(w)))}
  for(let i=0;i<6;i++){const h=(i+1)%6;idx.push(k+i,k+h,k+i+6,k+h,k+h+6,k+i+6)}
 }
 function trees(rows){
  const group=new T.Group(),rng=random(6621),cardPos=[],cardUv=[],cardColor=[],cardIndex=[],branchPos=[],branchIdx=[];
  const up=new T.Vector3(0,1,0),box=new T.Object3D(),columns=['#688250','#6b8b56','#729751','#597d4c','#889957','#58794d'];
  function branch(a,b,r0,r1){branchArrays(branchPos,branchIdx,new T.Vector3(...a),new T.Vector3(...b),r0,r1)}
  branch([0,0,0],[.025,.54,0],.073,.034);
  const crowns=[];
  for(let i=0;i<11;i++){
   const a=i*2.399+.24*rng(),level=i/11,length=.74-level*.40,h=.45+level*.40;
   const bx=length*Math.sin(a),bz=length*Math.cos(a);
   branch([0,.23+level*.40,0],[bx*.5,h-.075,bz*.5],.032,.018);
   branch([bx*.5,h-.075,bz*.5],[bx,h+.085,bz],.021,.008);
   crowns.push([bx,h+.025,bz,.44-level*.16]);crowns.push([.47*bx,h+.13,.47*bz,.47-level*.14]);
  }
  crowns.push([0,.89,0,.35]);
  for(const [cx,cy,cz,rad] of crowns){
   for(let j=0;j<14;j++){
    const az=rng()*Math.PI*2,el=Math.asin(2*rng()-1),co=Math.cos(el),d=rad*(.32+.68*Math.cbrt(rng()));
    const center=new T.Vector3(cx+d*co*Math.cos(az),cy+d*.37*Math.sin(el),cz+d*co*Math.sin(az));
    const turn=az+(rng()-.5)*1.8,side=new T.Vector3(Math.cos(turn),0,Math.sin(turn));
    const tilt=.15+.84*rng(),rise=new T.Vector3(-Math.sin(turn)*tilt,.34+rng()*.40,Math.cos(turn)*tilt).normalize();
    const sw=(.17+rng()*.20),sh=(.088+rng()*.081);
    const off=cardPos.length/3,tint=.67+.31*rng()+.07*(cy-.5);
    for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
     cardPos.push(center.x+side.x*sw*u+rise.x*sh*v,center.y+rise.y*sh*v,center.z+side.z*sw*u+rise.z*sh*v);
     cardUv.push((u+1)/2,(v+1)/2);cardColor.push(tint,tint*.99,tint*.93);
    }cardIndex.push(off,off+1,off+2,off,off+2,off+3);
   }
  }
  function geo(pos,idx){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();return g}
  const cg=geo(cardPos,cardIndex);cg.setAttribute('uv',new T.Float32BufferAttribute(cardUv,2));cg.setAttribute('color',new T.Float32BufferAttribute(cardColor,3));
  const foliage=new T.MeshLambertMaterial({map:leafSpray(),vertexColors:true,side:T.DoubleSide,alphaTest:.34,alphaToCoverage:true});
  const leaves=new T.InstancedMesh(cg,foliage,rows.length),wood=new T.InstancedMesh(geo(branchPos,branchIdx),new T.MeshLambertMaterial({color:0x796854}),rows.length);
  rows.forEach(([x,y,z,r,h],i)=>{const n=Math.abs(Math.sin(x*.37+z*2.6));
   box.position.set(x,y,z);box.rotation.y=6.28*n;box.scale.set(r,h,r*(.89+n*.17));box.updateMatrix();
   leaves.setMatrixAt(i,box.matrix);wood.setMatrixAt(i,box.matrix);leaves.setColorAt(i,new T.Color(columns[Math.min(5,Math.floor(n*6))]));
  });
  for(const o of [leaves,wood]){o.name='树枝与树冠';o.userData.kind='vegetation';o.receiveShadow=true;o.castShadow=false;o.computeBoundingSphere();group.add(o)}
  return group;
 }
 const noise=`
 varying vec3 vSurface;
 float surfaceHash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
 float surfaceNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(surfaceHash(i),surfaceHash(i+vec2(1.,0.)),f.x),mix(surfaceHash(i+vec2(0.,1.)),surfaceHash(i+vec2(1.)),f.x),f.y);}
 `;
 const treatments={
 ground:`float green=smoothstep(.004,.07,diffuseColor.g-diffuseColor.r*.87);float fine=surfaceNoise(u*18.3)+.55*surfaceNoise(u*37.);float grain=surfaceNoise(u*1.8)+.55*surfaceNoise(u*.37);diffuseColor.rgb*=1.+(.18*(fine-.77)+.16*(grain-.77))*nearView;diffuseColor.rgb+=vec3(.014,.022,.006)*green*(grain-.35)*nearView;`,
 asphalt:`float fleck=surfaceNoise(u*63.);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.135,.151,.16),.80);diffuseColor.rgb*=1.+nearView*(.28*(fleck-.5)+.14*(surfaceNoise(u*.17)-.5));`,
 path:`vec2 tiles=u/vec2(.68,.39);tiles.x+=.5*mod(floor(tiles.y),2.);vec2 edge=min(fract(tiles),1.-fract(tiles));float seam=1.-smoothstep(.006,.033,min(edge.x,edge.y));vec3 paving=vec3(.34,.315,.275)*(1.+.17*(surfaceHash(floor(tiles))-.5)+.16*(surfaceNoise(u*32.)-.5));diffuseColor.rgb=mix(diffuseColor.rgb,paving,.80);diffuseColor.rgb*=1.-nearView*.34*seam;`,
 water:`float ripple=sin(dot(u,vec2(3.8,1.3))+3.*surfaceNoise(u*.7))*.5+.5;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.076,.17,.16),.48);diffuseColor.rgb+=vec3(.026,.043,.046)*ripple*ripple*nearView;`,
 masonry:`vec3 fn=normalize(cross(dFdx(vSurface),dFdy(vSurface)));vec2 face=abs(fn.y)>.65?u:vec2(dot(vSurface.xz,normalize(vec2(fn.z,-fn.x)+.0001)),vSurface.y);float grain=surfaceNoise(face*27.);float weather=surfaceNoise(face*1.3);diffuseColor.rgb*=1.+nearView*(.13*(grain-.5)+.085*(weather-.5));`,
 building:`vec3 fn=normalize(cross(dFdx(vSurface),dFdy(vSurface)));float wall=1.-smoothstep(.35,.8,abs(fn.y));float along=dot(vSurface.xz,normalize(vec2(fn.z,-fn.x)+.0001));vec2 pane=fract(vec2(along/3.3,vSurface.y/3.1));float glass=smoothstep(.15,.19,pane.x)*(1.-smoothstep(.73,.77,pane.x))*smoothstep(.24,.28,pane.y)*(1.-smoothstep(.77,.81,pane.y));diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.48,.62,.69),glass*wall*.85);diffuseColor.rgb*=1.+.13*(surfaceNoise(vec2(along,vSurface.y)*29.)-.5)*nearView;`
 };
 function material(m,style){
  if(!m||!treatments[style]||m.userData.surfaceStyle)return;
  m.userData.surfaceStyle=style;const prior=m.onBeforeCompile.bind(m);
  m.onBeforeCompile=shader=>{prior(shader);shader.vertexShader='varying vec3 vSurface;\n'+shader.vertexShader.replace('#include <worldpos_vertex>','#include <worldpos_vertex>\nvSurface=(modelMatrix*vec4(transformed,1.)).xyz;');
   shader.fragmentShader=noise+shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n{ vec2 u=vSurface.xz;float nearView=1.-smoothstep(16.,110.,distance(cameraPosition,vSurface));'+treatments[style]+' }');};
  m.customProgramCacheKey=()=>'njSurfaceDetailV1_'+style;m.needsUpdate=true;
  if(style==='path'||style==='asphalt'){m.polygonOffset=true;m.polygonOffsetFactor=-2;m.polygonOffsetUnits=-2}
 }
 function hydro(root){
  root?.traverse(o=>{if(!o.isMesh||!o.material||o.material.userData.heritageSurface)return;
   const k=o.userData.kind;
   if(!['wall','water','bridge','shore','railing'].includes(k))return;
   const m=o.material;m.userData.heritageSurface=true;const wall=k==='wall',water=k==='water',prior=m.onBeforeCompile.bind(m);
   const photo={value:null},loc={value:new T.Vector4()},hasPhoto={value:0};
   if(water){const region=NJregions.find(r=>r.key===o.userData.regionKey);if(region)NJLandscape.get(region).then(d=>{photo.value=d.img;loc.value.set(d.cx-d.radius,d.cy-d.radius,2*d.radius,2*d.radius);hasPhoto.value=1})}

   m.onBeforeCompile=sh=>{prior(sh);sh.uniforms.tFlow=NJWaterClock;sh.uniforms.regPhoto=photo;sh.uniforms.regExtent=loc;sh.uniforms.regEnabled=hasPhoto;sh.uniforms.regFrame=NJRiverfrontDisplay.uniformFrame;
    sh.vertexShader='varying vec3 waterPos;\n'+sh.vertexShader.replace('#include <worldpos_vertex>','#include <worldpos_vertex>\nwaterPos=(modelMatrix*vec4(transformed,1.)).xyz;');
    const brick=`vec3 n=normalize(cross(dFdx(waterPos),dFdy(waterPos)));float tangent=dot(waterPos.xz,normalize(vec2(n.z,-n.x)+vec2(.00001)));vec2 v=abs(n.y)>.70?waterPos.xz:vec2(tangent,waterPos.y);
    vec2 p=v/vec2(.41,.102);p.x+=mod(floor(p.y),2.)*.50;vec2 q=min(fract(p),1.-fract(p));float joints=1.-smoothstep(.015,.074,min(q.x,q.y));
    float near=1.-smoothstep(18.,92.,distance(cameraPosition,waterPos));float tint=fract(sin(dot(floor(p),vec2(12.9898,78.233)))*43758.5453);
    diffuseColor.rgb*=1.+near*(.145*(tint-.5)-.32*joints);`;
    const stone=`vec2 px=waterPos.xz+vec2(waterPos.y*.55);float fleck=fract(sin(dot(floor(px*34.),vec2(12.99,78.22)))*43275.23);float near=1.-smoothstep(10.,55.,distance(cameraPosition,waterPos));diffuseColor.rgb*=1.+(fleck-.5)*.13*near;`;
    sh.fragmentShader='uniform float tFlow;varying vec3 waterPos;uniform sampler2D regPhoto;uniform vec4 regExtent,regFrame;uniform float regEnabled;\n'+sh.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n{'+(water?'float waterCoverage=1.;vec4 f=regFrame;vec2 q=f.xy+vec2(f.z*waterPos.x+f.w*waterPos.z,f.w*waterPos.x-f.z*waterPos.z);vec2 uv=(q-regExtent.xy)/max(regExtent.zw,vec2(1.));if(regEnabled>.5&&min(uv.x,uv.y)>0.&&max(uv.x,uv.y)<1.){vec3 measured=texture2D(regPhoto,uv).rgb;diffuseColor.rgb=mix(diffuseColor.rgb*vec3(.93,.92,.84),clamp(measured,vec3(.045),vec3(.3,.34,.33)),.41);}'+NJWaterSurfaceGLSL:wall?brick:stone)+'}');
   };m.customProgramCacheKey=()=>'heritageSurface2_'+k;m.needsUpdate=true;
  });
 }
 function polish(root){
  if(!root)return;let incoming=[];
  root.traverse(o=>{if(!o.isMesh)return;
   const k=o.userData.kind,n=o.name;
   if(/登记范围线|地形点位范围示意|林地与园界/.test(n)){o.visible=false;return}
   if(!o.isInstancedMesh&&/树冠覆盖内的代表性植被|实绘单株树木/.test(n)){
    const p=o.geometry.attributes.position,count=p.count/42;if(!Number.isInteger(count))return;
    for(let i=0;i<count;i++){let x=0,z=0;const ix=i*14;for(let j=0;j<7;j++){x+=p.getX(ix+j)/7;z+=p.getZ(ix+j)/7}
     const start=14*count+i*28,y=p.getY(ix),h=p.getY(start+21)-y;let r=0;for(let j=7;j<14;j++)r+=Math.hypot(p.getX(start+j)-x,p.getZ(start+j)-z)/7;
     incoming.push([x,y,z,r,h]);
    }o.material.colorWrite=false;o.material.depthWrite=false;o.material.transparent=true;o.material.opacity=0;o.material.needsUpdate=true;o.castShadow=true;return;
   }
   if(root.userData.stationId!==undefined && k==='building')return;
   let style=k==='ground'||/卫星影像与实际道路/.test(n)?'ground':k==='road'?(/步道|园径/.test(n)?'path':'asphalt'):k==='water'?'water':k==='building'?'building':k==='core'||o.userData.site?'masonry':null;
   if(style)material(o.material,style);if(k==='building'||n.includes('按轮廓及高度重建的邻屋'))NJRiverfrontDisplay.cut(o.material);
  });
  if(incoming.length)root.add(trees(incoming));
 }
 return {polish,hydro,material,isShared:t=>t===sharedLeaf};
};