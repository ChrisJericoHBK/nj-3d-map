/* Sample 48 m land-cover cells near the eagle to show representative broadleaf crowns. */
window.createCanopy=function(T,world,tileMap,tileSize,getHeight){
 const group=new T.Group();world.add(group);
 const capacity=7600,tree=new T.Object3D();
 const crown=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),new T.MeshLambertMaterial({flatShading:true}),capacity*2);
 const trunk=new T.InstancedMesh(new T.CylinderGeometry(.19,.33,1,5),new T.MeshLambertMaterial({color:0x645a42}),capacity);
 crown.count=trunk.count=0;crown.frustumCulled=false;trunk.frustumCulled=false;group.add(trunk,crown);
 const color=new T.Color();const shades=['#536f42','#426a48','#688149','#517a50','#748652','#405e40'];
 let lastX=Infinity,lastY=Infinity,lastTiles=-1;
 function hash(x,y){let h=Math.imul(x,374761393)+Math.imul(y,668265263);h=Math.imul(h^(h>>>13),1274126177);return (h^(h>>>16))>>>0}
 function sample(x,y){
  const ix=Math.floor(x/tileSize),iy=Math.floor(y/tileSize),tile=tileMap.get(ix+'_'+iy);
  if(!tile)return {roof:0,forest:false};const fx=(x/tileSize-ix),fy=(y/tileSize-iy);
  const k=Math.floor(fy*128)*128+Math.floor(fx*128);
  return {roof:tile.roof?.[Math.floor(fy*512)*512+Math.floor(fx*512)]||0,forest:!!(tile.forest?.[k>>3]&(1<<(k%8)))};
 }
 function refresh(x,y,alt){
  group.visible=alt-getHeight(x,y)<1450;if(!group.visible)return;
  const ready=[...tileMap.values()].filter(t=>t.forest).length;
  if(ready===lastTiles&&Math.hypot(x-lastX,y-lastY)<220)return;
  lastX=x;lastY=y;lastTiles=ready;let n=0;
  const span=25,ci=Math.floor(x/48),cj=Math.floor(y/48);
  for(let j=cj-span;j<=cj+span;j++)for(let i=ci-span;i<=ci+span;i++){
   if((i-ci)**2+(j-cj)**2>span**2)continue;
   const p=sample((i+.5)*48,(j+.5)*48);if(!p.forest)continue;
   for(let o=0;o<4&&n<capacity;o++){
    const seed=hash(i*7+o,j*5-o),tx=(i+.06+.88*((seed&255)/255))*48,ty=(j+.06+.88*((seed>>>8&255)/255))*48;
    if(sample(tx,ty).roof>0)continue;
    const z=getHeight(tx,ty),h=7.6+(seed>>>16&15)*.38,w=h*(.28+(seed>>>21&7)*.019);
    tree.rotation.set(0,(seed%720)*Math.PI/180,0);tree.position.set(tx,z+h*.27,-ty);tree.scale.set(1,h*.55,1);tree.updateMatrix();trunk.setMatrixAt(n,tree.matrix);
    for(let layer=0;layer<2;layer++){
     tree.position.set(tx+layer*.6*w,z+h*(.65+.16*layer),-ty+layer*.21*w);tree.scale.set(w*(1-.17*layer),h*(.34-.08*layer),w*(.96-.09*layer));
     tree.updateMatrix();crown.setMatrixAt(2*n+layer,tree.matrix);color.set(shades[(seed+layer)%shades.length]);crown.setColorAt(2*n+layer,color);
    }n++;
   }
  }trunk.count=n;crown.count=n*2;trunk.instanceMatrix.needsUpdate=crown.instanceMatrix.needsUpdate=true;if(crown.instanceColor)crown.instanceColor.needsUpdate=true;
 }
 return {sample,refresh,group};
}

