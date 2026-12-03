/* Remove GIS building fragments only where the measured riverhouse footprints replace them. */
window.NJRiverfrontDisplay=(()=>{
 const T=THREE,sceneFrame={value:new T.Vector4(0,0,1,0)};let raster=null,extent=null;
 function init(){
  if(raster)return true;const d=window.NJQinhuaiRiverfront;if(!d?.polygons?.length)return false;
  const [left,bottom,right,top]=d.bounds,sx=right-left+4,sy=top-bottom+4,x0=left-2,y0=bottom-2;
  const scale=Math.min(2.5,2048/Math.max(sx,sy)),w=Math.max(8,Math.ceil(sx*scale)),h=Math.max(8,Math.ceil(sy*scale));
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;const ctx=canvas.getContext('2d');ctx.fillStyle='black';ctx.fillRect(0,0,w,h);ctx.fillStyle='white';ctx.strokeStyle='white';ctx.lineWidth=Math.max(1,scale*.38);
  for(const f of d.polygons){ctx.beginPath();for(const ring of f.rings){for(let i=0;i<ring.length;i++){const [x,y]=ring[i],xx=(x-x0)*w/sx,yy=h-(y-y0)*h/sy;if(i)ctx.lineTo(xx,yy);else ctx.moveTo(xx,yy)}ctx.closePath()}ctx.fill('evenodd');ctx.stroke()}
  raster=new T.CanvasTexture(canvas);raster.minFilter=T.LinearFilter;raster.generateMipmaps=false;extent=new T.Vector4(x0,y0,sx,sy);return true;
 }
 function cut(material){
  if(!material||material.userData.qinhuaiFootprints||!init())return;
  material.userData.qinhuaiFootprints=true;const prior=material.onBeforeCompile.bind(material),oldKey=material.customProgramCacheKey();
  material.onBeforeCompile=sh=>{prior(sh);sh.uniforms.riverhouseMap={value:raster};sh.uniforms.riverhouseExtent={value:extent};sh.uniforms.riverhouseFrame=sceneFrame;
   sh.vertexShader='varying vec2 vRiverhouseLocal;\n'+sh.vertexShader.replace('#include <worldpos_vertex>','#include <worldpos_vertex>\nvRiverhouseLocal=(modelMatrix*vec4(transformed,1.)).xz;');
   sh.fragmentShader='varying vec2 vRiverhouseLocal;uniform sampler2D riverhouseMap;uniform vec4 riverhouseExtent,riverhouseFrame;\n'+sh.fragmentShader.replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
   {vec2 p=vRiverhouseLocal;vec4 f=riverhouseFrame;vec2 uv=(f.xy+vec2(f.z*p.x+f.w*p.y,f.w*p.x-f.z*p.y)-riverhouseExtent.xy)/riverhouseExtent.zw;
    if(min(uv.x,uv.y)>=0.&&max(uv.x,uv.y)<=1.&&texture2D(riverhouseMap,uv).r>.35)discard;}`);};
  material.customProgramCacheKey=()=>oldKey+'qinhuaiBuildingFootprints2';material.needsUpdate=true;
 }
 return {cut,uniformFrame:sceneFrame,frame:(r)=>{const a=(r?.heading||0)*Math.PI/180;sceneFrame.value.set(r?.x||0,r?.y||0,Math.cos(a),Math.sin(a))}};
})();