/* Independent, metric neighbourhoods for the 25 detailed landmarks. Works directly over file://. */
(() => {
  "use strict";
  const inflight=new Map();
  window.NJSiteContextTile=d=>inflight.get(d.key)?.ok(d);
  function data(key) {
    if(inflight.has(key))return inflight.get(key).promise;
    let ok,no;const promise=new Promise((a,b)=>{ok=a;no=b;});
    inflight.set(key,{ok,no,promise});
    const script=document.createElement("script");script.fetchPriority='high';script.src="web/site-context/"+key+".js";
    script.onerror=()=>{script.remove();no(new Error("未能读取地标周边 "+key));};
    script.onload=()=>script.remove();document.head.appendChild(script);
    promise.then(()=>inflight.delete(key),()=>inflight.delete(key));return promise;
  }
  async function unpack(base64,ArrayType) {
    const b=Uint8Array.from(atob(base64),v=>v.charCodeAt(0));
    const buffer=await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
    return new ArrayType(buffer);
  }
  function base(T,d,h,texture) {
    const [left,bottom,right,top]=d.bounds,[nx,ny]=d.grid;
    const pos=new Float32Array(nx*ny*3),uv=new Float32Array(nx*ny*2),idx=new Uint32Array((nx-1)*(ny-1)*6);
    let q=0;
    for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
      const a=j*nx+i,u=i/(nx-1),v=j/(ny-1);uv[2*a]=u;uv[2*a+1]=v;
      pos[3*a]=left+u*(right-left);pos[3*a+1]=h[a]*.05;pos[3*a+2]=-(bottom+v*(top-bottom));
      if(i+1<nx&&j+1<ny){idx[q++]=a;idx[q++]=a+1;idx[q++]=a+nx+1;idx[q++]=a;idx[q++]=a+nx+1;idx[q++]=a+nx;}
    }
    const g=new T.BufferGeometry();g.setAttribute("position",new T.BufferAttribute(pos,3));g.setAttribute("uv",new T.BufferAttribute(uv,2));g.setIndex(new T.BufferAttribute(idx,1));
    g.computeVertexNormals();g.computeBoundingSphere();
    texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;
    const mat=new T.MeshLambertMaterial({map:texture});
    const mesh=new T.Mesh(g,mat);mesh.name="卫星影像与实际道路、水岸";mesh.receiveShadow=true;mesh.userData.kind="ground";mesh.userData.collision=false;
    function ground(x,z){
      const y=-z;if(x<left||x>right||y<bottom||y>top)return Infinity;
      const gx=(x-left)/(right-left)*(nx-1),gy=(y-bottom)/(top-bottom)*(ny-1);
      const i=Math.min(nx-2,Math.floor(gx)),j=Math.min(ny-2,Math.floor(gy)),u=gx-i,v=gy-j,n=j*nx+i;
      const a=h[n],b=h[n+1],c=h[n+nx],e=h[n+nx+1];
      return .05*(v<u?a+(b-a)*u+(e-b)*v:a+(e-c)*u+(c-a)*v);
    }
    return [mesh,ground];
  }
  function buildings(T,raw,colors) {
    const [p,ci,idx]=raw;const xyz=new Float32Array(p.length),rgb=new Float32Array(p.length),wall=new Float32Array(ci.length);
    const palette=colors.map(c=>new T.Color(c));
    for(let j=0;j<ci.length;j++){
      const t=j*3,material=ci[j];xyz[t]=p[t]*.1;xyz[t+1]=p[t+2]*.1;xyz[t+2]=-p[t+1]*.1;
      const color=palette[material];rgb[t]=color.r;rgb[t+1]=color.g;rgb[t+2]=color.b;wall[j]=Number(material<12);
    }
    const g=new T.BufferGeometry();g.setAttribute("position",new T.BufferAttribute(xyz,3));g.setAttribute("color",new T.BufferAttribute(rgb,3));g.setAttribute("wall",new T.BufferAttribute(wall,1));
    g.setIndex(new T.BufferAttribute(idx,1));g.computeVertexNormals();g.computeBoundingSphere();
    const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
    mat.onBeforeCompile=shader=>{
      shader.vertexShader=shader.vertexShader.replace("#include <common>","#include <common>\nattribute float wall; varying float wallFacet; varying vec3 streetPosition;")
        .replace("#include <begin_vertex>","#include <begin_vertex>\nwallFacet=wall;streetPosition=position;");
      shader.fragmentShader=shader.fragmentShader.replace("#include <common>","#include <common>\nvarying float wallFacet; varying vec3 streetPosition;")
        .replace("#include <color_fragment>","#include <color_fragment>\nif(wallFacet>0.5){vec3 n=normalize(cross(dFdx(streetPosition),dFdy(streetPosition)));vec2 dir=normalize(vec2(n.z,-n.x)+vec2(.00001));vec2 t=fract(vec2(dot(streetPosition.xz,dir)/3.4,streetPosition.y/3.2));float pane=smoothstep(.16,.21,t.x)*(1.-smoothstep(.72,.76,t.x))*smoothstep(.22,.28,t.y)*(1.-smoothstep(.73,.79,t.y));float sill=smoothstep(.18,.23,t.y)*(1.-smoothstep(.23,.28,t.y));diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.49,.64,.66),pane*.74);diffuseColor.rgb*=1.-.07*sill;}");
    };
    const mesh=new T.Mesh(g,mat);mesh.name="按轮廓及高度重建的邻屋";mesh.userData.kind="building";mesh.receiveShadow=true;return mesh;
  }
  function trees(T,rows) {
    const group=new T.Group();group.name="已标注树木和林地植被";
    if(!rows.length)return group;
    const n=rows.length/6,material=new T.MeshLambertMaterial({flatShading:true});
    const trunk=new T.InstancedMesh(new T.CylinderGeometry(.60,1,1,6),material,n);
    const crown=new T.InstancedMesh(new T.IcosahedronGeometry(1,1),material,n);
    const conifers=new T.InstancedMesh(new T.ConeGeometry(1,1,8),material,n);
    const leaf=crown.geometry.getAttribute("position");
    for(let i=0;i<leaf.count;i++){
      const x=leaf.getX(i),y=leaf.getY(i),z=leaf.getZ(i),k=1+.09*Math.sin(5*x+3*z)*Math.cos(3*y-2*z);
      leaf.setXYZ(i,k*x,y*(1+.05*Math.cos(4*x))+x*.06,z*k);
    }crown.geometry.computeVertexNormals();
    const temp=new T.Object3D(),bark=new T.Color("#756c54");
    const colors=["#789265","#65845f","#85976b","#668354","#708d62","#738454","#77976e","#719061","#6b875e","#879e73","#66875c","#718963"].map(c=>new T.Color(c));
    trunk.count=crown.count=conifers.count=0;
    function set(mesh,x,y,z,sx,sy,sz,angle,col){
      temp.position.set(x,y,z);temp.scale.set(sx,sy,sz);temp.rotation.set(0,angle,0);
      temp.updateMatrix();const k=mesh.count++;mesh.setMatrixAt(k,temp.matrix);mesh.setColorAt(k,col);
    }
    for(let i=0;i<rows.length;i+=6){
      const x=rows[i]*.1,z=-rows[i+1]*.1,e=rows[i+2]*.1,h=rows[i+3]*.1,r=rows[i+4]*.1,variant=rows[i+5];
      const spin=(i*1.256+variant*5.32)%6.283;
      set(trunk,x,e+h*.24,z,r*.071,h*.48,r*.071,spin,bark);
      if(variant===1||variant===8)set(conifers,x,e+h*.62,z,r*.87,h*.76,r*.87,spin,colors[variant]);
      else set(crown,x,e+h*.69,z,r,h*.32,r*(.89+.02*(variant%6)),spin,colors[variant]);
    }
    for(const m of [trunk,crown,conifers]){m.userData.kind="vegetation";m.userData.collision=false;m.computeBoundingSphere();group.add(m);}
    return group;
  }
  async function load(T,r) {
    const d=await data(r.key),b=d.buildings;
    const result=await Promise.all([unpack(d.z,Int16Array),new T.TextureLoader().loadAsync("data:image/webp;base64,"+d.img),
      b.p?Promise.all([unpack(b.p,Int16Array),unpack(b.c,Uint8Array),unpack(b.i,Uint32Array)]):null,unpack(d.trees,Int16Array),
      d.water?Promise.all([unpack(d.water.p,Int16Array),unpack(d.water.i,Uint32Array)]):null]);
    const root=new T.Group();root.name="实景周边 · "+r.name;
    const [terrain,sample]=base(T,d,result[0],result[1]);root.add(terrain);
    if(result[2])root.add(buildings(T,result[2],d.colors));
    root.add(trees(T,result[3]));
    if(result[4]){
      const [packed,indices]=result[4],xyz=new Float32Array(packed.length);
      for(let i=0;i<packed.length;i+=3){xyz[i]=packed[i]*.1;xyz[i+1]=packed[i+2]*.1;xyz[i+2]=-packed[i+1]*.1;}
      const g=new T.BufferGeometry();g.setAttribute("position",new T.BufferAttribute(xyz,3));g.setIndex(new T.BufferAttribute(indices,1));
      const water=new T.Mesh(g,new T.MeshBasicMaterial({side:T.DoubleSide}));water.visible=false;
      water.name="实测水域边界";water.userData.kind="water";water.userData.collision=false;root.add(water);
    }
    const [left,bottom,right,top]=d.bounds;
    root.userData.ground=sample;root.userData.bounds={minX:left,maxX:right,minZ:-top,maxZ:-bottom};root.userData.boundsEN=d.bounds.slice();root.userData.key=r.key;
    root.userData.dispose=()=>{
      root.removeFromParent();const mats=new Set();
      root.traverse(o=>{if(o.isInstancedMesh)o.dispose();if(o.geometry)o.geometry.dispose();if(o.material)mats.add(o.material);});
      for(const m of mats){m.map?.dispose();m.dispose();}
      root.clear();
    };
    return root;
  }
  window.NJSiteContext={load};
})();
