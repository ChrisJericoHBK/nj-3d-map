/* Procedural civilian vessels on clipped geographic river axes and lake circuits. */
(() => {
  "use strict";
  const config={
    main:{spacing:1160,speed:4.6,range:4700,kinds:["bulk","container","bulk","ferry","container"]},
    branch:{spacing:720,speed:3.3,range:3400,kinds:["ferry","bulk","ferry"]},
    qinhuai:{spacing:279,speed:1.27,range:915,kinds:["painted"]},
    lake:{spacing:385,speed:1.60,range:1750,kinds:["lake"]}
  };
  function hash(k){ k=Math.imul(k^k>>>16,0x45d9f3b); k=Math.imul(k^k>>>16,0x45d9f3b); return (k^k>>>16)>>>0;}
  function prepare(raw){
    const xy=raw.xy,n=xy.length,arc=new Float64Array(n);
    let left=Infinity,bottom=Infinity,right=-Infinity,top=-Infinity;
    for(let i=0;i<n;i++){const [x,y]=xy[i];if(i)arc[i]=arc[i-1]+Math.hypot(x-xy[i-1][0],y-xy[i-1][1]);left=Math.min(left,x);bottom=Math.min(bottom,y);right=Math.max(right,x);top=Math.max(top,y);}
    const c=config[raw.kind],length=arc[n-1],number=Math.max(1,Math.round(length/c.spacing));
    return {...raw,arc,length,number,c,bounds:[left,bottom,right,top]};
  }
  function sample(r,i,t,out){
    const seed=hash(r.seed+i*613),speed=r.c.speed*(.90+((r.seed>>>8)%22)*.01);
    const cycle=r.length+(r.loop?0:speed*4);
    const s=(t*speed+cycle*((r.seed%65521)/65521+i/r.number))%cycle;
    if(s>r.length)return false;
    let lo=0,hi=r.arc.length-1;
    while(hi-lo>1){const m=(lo+hi)>>1;if(r.arc[m]<=s)lo=m;else hi=m;}
    const dx=r.xy[hi][0]-r.xy[lo][0],dy=r.xy[hi][1]-r.xy[lo][1],len=r.arc[hi]-r.arc[lo];
    if(len<.001)return false;
    const f=(s-r.arc[lo])/len;
    out.x=r.xy[lo][0]+dx*f;out.y=r.xy[lo][1]+dy*f;out.dx=dx/len;out.dy=dy/len;
    out.kind=r.c.kinds[seed%r.c.kinds.length];out.seed=seed;out.source=r.id;out.speed=speed;
    out.opacity=r.loop?1:Math.max(.02,Math.min(1,s/(speed*1.65),(r.length-s)/(speed*1.65)));return true;
  }
  function hull(T,d){
    const pos=[],color=[],p=d.palette.map(h=>new T.Color(h));
    for(const [a,b,c,mat] of d.f){const tint=p[mat];for(const i of [a,b,c]){const [x,y,z]=d.v[i];pos.push(x,z,-y);color.push(tint.r,tint.g,tint.b);}}
    const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(pos,3));g.setAttribute("color",new T.Float32BufferAttribute(color,3));g.computeVertexNormals();g.computeBoundingSphere();return g;
  }
  function wake(T,type,L){
    const pos=[],col=[];
    const small=type==="painted"||type==="lake",length=L*(small?.12:type==="container"?.19:type==="bulk"?.14:.21),w=small?L*.074:L*.052;
    const steps=5,base=L*.40;
    for(const side of [-1,1])for(let wing=0;wing<2;wing++){
      const strip=[];
      for(let i=0;i<=steps;i++){
        const t=i/steps,h=base+t*length,offset=(L*.056+(w*(.35+wing*.36))*t)*side,thick=w*.13*(1-t*.67);
        for(const b of [-1,1])strip.push([offset+b*thick,.037+wing*.003,h,.30*Math.pow(1-t,1.2)*(wing?.52:1)]);
      }
      for(let i=0;i<steps;i++)for(const k of [2*i,2*i+1,2*i+2,2*i+1,2*i+3,2*i+2]){
        const [x,y,z,a]=strip[k];pos.push(x,y,z);col.push(.77,.89,.83,a);
      }
    }
    const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(pos,3));g.setAttribute("color",new T.Float32BufferAttribute(col,4));return g;
  }
  window.createNanjingVessels=function(T,{world,gallery,height,waterHeight}){
    const routes=NJvesselRoutes.routes.map(prepare),models=NJvesselModels;
    const mobile=matchMedia("(max-width:760px), (pointer:coarse)").matches,limit=mobile?14:26;
    const root=new T.Group();root.name="民用轮船与游船";world.add(root);
    const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
    material.onBeforeCompile=s=>{
      s.vertexShader=s.vertexShader.replace("#include <common>","#include <common>\nattribute float shipOpacity; varying float vShipFade;")
        .replace("#include <begin_vertex>","#include <begin_vertex>\nvShipFade=shipOpacity;");
      s.fragmentShader=s.fragmentShader.replace("#include <common>","#include <common>\nvarying float vShipFade;")
        .replace("#include <clipping_planes_fragment>","#include <clipping_planes_fragment>\nif(vShipFade<.999 && fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))>vShipFade)discard;");
    };
    const foam=new T.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.72,side:T.DoubleSide,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2});
    const batches=new Map();
    function batch(geom,mat,name,opacity){
      if(opacity)geom.setAttribute("shipOpacity",new T.InstancedBufferAttribute(new Float32Array(limit).fill(1),1).setUsage(T.DynamicDrawUsage));
      const o=new T.InstancedMesh(geom,mat,limit);o.name=name;o.userData.kind="vessel";o.userData.collision=false;
      o.count=0;o.frustumCulled=false;o.instanceMatrix.setUsage(T.DynamicDrawUsage);root.add(o);return o;
    }
    for(const m of models)batches.set(m.type,{ship:batch(hull(T,m),material,m.name,true),foam:batch(wake(T,m.type,m.length),foam,m.name+"尾波",false),length:m.length});
    const stats={ships:0,counts:{},visible:false,limit},s={},off=new T.Object3D(),on=new T.Object3D();
    let active=[],last=-Infinity,lastX=Infinity,lastY=Infinity,previousSite;
    function near(x,y,time,site){
      active=[];
      for(const r of routes){
        const [l,b,h,u]=r.bounds,range=r.c.range*(mobile?.82:1);
        if(x<l-range||x>h+range||y<b-range||y>u+range)continue;
        for(let i=0;i<r.number;i++){
          if(!sample(r,i,time,s))continue;const dist=Math.hypot(x-s.x,y-s.y);
          if(dist<range)active.push({r,i,dist});
        }
      }
      active.sort((a,b)=>a.dist-b.dist);active.length=Math.min(active.length,limit);
      last=time;lastX=x;lastY=y;previousSite=site;
    }
    function update(args){
      const {x,y,time,site=null,localGround,enabled=true}=args;
      root.visible=!!enabled;stats.visible=!!enabled;
      if(!enabled){stats.ships=0;stats.counts={};last=-Infinity;return;}
      const parent=site?gallery:world;if(root.parent!==parent)parent.add(root);
      if(time-last>.65||time<last||Math.hypot(x-lastX,y-lastY)>90||previousSite!==site)near(x,y,time,site);
      for(const pair of batches.values())pair.ship.count=pair.foam.count=0;
      const th=(site?.heading||0)*Math.PI/180,c=Math.cos(th),sn=Math.sin(th),zWater=args.waterHeight||waterHeight;
      function toLocal(wx,wy){
        if(!site)return [wx,wy];const dx=wx-site.x,dy=wy-site.y;
        return [c*dx+sn*dy,-sn*dx+c*dy];
      }
      stats.counts={};stats.ships=0;
      for(const a of active){
        if(!sample(a.r,a.i,time,s))continue;
        const h=batches.get(s.kind),[lx,ln]=toLocal(s.x,s.y),headDist=h.length*.5,delta=s.seed%61;
        let z;
        if(site&&localGround){
          const [bx,bn]=toLocal(s.x+s.dx*headDist,s.y+s.dy*headDist),[sx,ss]=toLocal(s.x-s.dx*headDist,s.y-s.dy*headDist);
          z=localGround(lx,ln);if(!Number.isFinite(z)||!Number.isFinite(localGround(bx,bn))||!Number.isFinite(localGround(sx,ss)))continue;
        }
        if(zWater){
          const measured=zWater(s.x,s.y);
          if(Number.isFinite(measured))z=measured-(site?(site.z||0):0);
        }
        if(!Number.isFinite(z))z=height(s.x,s.y)+.27-(site?(site.z||0):0);
        // Assets point locally north (-Z in Three.js). Rotation around Y is grid-converged.
        const yaw=-Math.atan2(s.dx,s.dy)-th;
        on.position.set(lx,z+.055+.044*Math.sin(time*.73+delta),-ln);
        on.rotation.set(.0025*Math.sin(time*.56+delta),yaw,.0045*Math.sin(time*.65+delta),"YXZ");
        on.updateMatrix();const i=h.ship.count++;h.ship.setMatrixAt(i,on.matrix);h.ship.geometry.attributes.shipOpacity.setX(i,s.opacity);
        off.position.set(lx,z+.068,-ln);off.rotation.set(0,yaw,0);off.scale.set(1+.04*Math.sin(time*1.2+delta),1,1+.035*Math.cos(time*1.35+delta));
        off.updateMatrix();h.foam.setMatrixAt(h.foam.count++,off.matrix);
        stats.ships++;stats.counts[s.kind]=(stats.counts[s.kind]||0)+1;
      }
      for(const h of batches.values()){h.ship.instanceMatrix.needsUpdate=true;h.foam.instanceMatrix.needsUpdate=true;h.ship.geometry.attributes.shipOpacity.needsUpdate=true;}
    }
    function dispose(){root.removeFromParent();for(const h of batches.values())for(const ob of [h.ship,h.foam]){ob.dispose();ob.geometry.dispose();}material.dispose();foam.dispose();active=[];}
    return {root,stats,update,dispose};
  };
})();
