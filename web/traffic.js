/* Synthetic traffic follows offline, direction-aware paths extracted from the city's OSM snapshot. */
(() => {
  "use strict";
  const requests = new Map();
  window.NJtrafficTile = (key, packed) => {
    const wait = requests.get(key);
    if (!wait) return;
    (async () => {
      const bytes = Uint8Array.from(atob(packed), c => c.charCodeAt(0));
      const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
      wait.resolve(JSON.parse(await new Response(stream).text()));
    })().catch(wait.reject);
  };
  function readTile(key) {
    if (requests.has(key)) return requests.get(key).promise;
    let resolve, reject;
    const promise = new Promise((ok, no) => { resolve=ok; reject=no; });
    requests.set(key, {promise, resolve, reject});
    const script = document.createElement("script");
    script.src = "web/traffic-data/"+key+".js";
    script.onload = () => script.remove();
    script.onerror = () => {script.remove(); reject(new Error("无法读取交通道路 "+key));};
    document.head.append(script);
    promise.then(() => requests.delete(key), () => requests.delete(key));
    return promise;
  }
  function hash(k) {
    k = Math.imul(k ^ k >>> 16, 0x45d9f3b);
    k = Math.imul(k ^ k >>> 16, 0x45d9f3b);
    return (k ^ k >>> 16) >>> 0;
  }
  function geometryKit(T) {
    const p=[], c=[], mask=[];
    function part(geom, color, dye=false, x=0,y=0,z=0,rx=0,ry=0,rz=0) {
      const g=geom.index ? geom.toNonIndexed() : geom;
      g.rotateX(rx);g.rotateY(ry);g.rotateZ(rz);g.translate(x,y,z);
      const a=g.getAttribute("position"),t=new T.Color(color);
      for(let i=0;i<a.count;i++){p.push(a.getX(i),a.getY(i),a.getZ(i));c.push(t.r,t.g,t.b);mask.push(Number(dye));}
      geom.dispose();if(g!==geom)g.dispose();
    }
    function block(x,y,z,w,h,l,color,dye=false){part(new T.BoxGeometry(w,h,l),color,dye,x,y,z);}
    function cylinder(x,y,z,t,b,h,n,color,dye=false,rz=0){
      part(new T.CylinderGeometry(t,b,h,n),color,dye,x,y,z,0,0,rz);
    }
    function oval(x,y,z,rx,ry,rz,color,dye=false){
      const g=new T.SphereGeometry(1,rx<.075?7:10,ry<.10?4:7);g.scale(rx,ry,rz);part(g,color,dye,x,y,z);
    }
    // A sloped car body or window cabin with trapezoidal front, rear and sides.
    function shell(bottom, top, color, dye) {
      function ring(q){const [w,y,back,front]=q;return [[-w,y,back],[w,y,back],[w,y,front],[-w,y,front]];}
      const pts=[...ring(bottom),...ring(top)],v=[];
      for(const f of [[0,1,2,3],[4,7,6,5],[0,4,5,1],[1,5,6,2],[2,6,7,3],[3,7,4,0]]){
        for(const i of [f[0],f[1],f[2],f[0],f[2],f[3]])v.push(...pts[i]);
      }
      const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(v,3));part(g,color,dye);
    }
    function finish(){
      const g=new T.BufferGeometry();
      g.setAttribute("position",new T.Float32BufferAttribute(p,3));
      g.setAttribute("color",new T.Float32BufferAttribute(c,3));
      g.setAttribute("paint",new T.Float32BufferAttribute(mask,1));g.computeVertexNormals();g.computeBoundingSphere();return g;
    }
    return {block,cylinder,oval,shell,finish};
  }
  function carGeometry(T, type) {
    const g=geometryKit(T),van=type===2,suv=type===1,half=van?2.63:suv?2.34:2.25;
    const w=van?.95:suv?.94:.89, waist=van?1.02:suv?.94:.79, roof=van?2.04:suv?1.66:1.4;
    g.shell([w-.09,.28,-half+.09,half-.1],[w,.5,-half,half],"#ced5d5",true);
    g.shell([w,.5,-half,half],[w-.035,waist,-half+.11,half-.24],"#ffffff",true);
    const back=van?-half+.05:suv?-half+.18:-half+.66,front=van?half-.62:half-.75;
    const rBack=back+(van?.11:.43),rFront=front-(van?.30:.57);
    g.shell([w-.06,waist,back,front],[w-.18,roof-.065,rBack,rFront],"#355360",false);
    g.shell([w-.16,roof-.065,rBack-.035,rFront+.035],[w-.19,roof,rBack+.03,rFront-.03],"#ffffff",true);
    for (const side of [-1,1]){
      g.block(side*(w-.10),(waist+roof)/2,(back+front)*.5,.06,roof-waist,.10,"#d5dcdd",true);
      g.block(side*(w+.035),waist+.035,front-.15,.18,.15,.23,"#e4e7e7",true);
      for (const axle of [-half*.62,half*.62]){
        g.cylinder(side*(w-.04),.315,axle,.312,.312,.20,10,"#273037",false,Math.PI/2);
        g.cylinder(side*(w+.069),.315,axle,.17,.17,.022,9,"#98a0a0",false,Math.PI/2);
      }
      g.block(side*w*.68,waist-.16,half-.063,.35,.14,.075,"#fff1c1");
      g.block(side*w*.69,waist-.14,-half+.038,.34,.16,.075,"#d75845");
      if(van||suv)g.block(side*(w-.27),roof+.045,-.2,.065,.08,half*.78,"#434c4e");
    }
    g.block(0,.445,half-.005,.65,.1,.055,"#53616a");
    g.block(0,.51,-half+.014,.35,.13,.052,"#5c83ad");
    return g.finish();
  }
  function peopleGeometry(T) {
    const torso=geometryKit(T),arm=geometryKit(T),leg=geometryKit(T),forearm=geometryKit(T),shin=geometryKit(T);
    torso.oval(0,1.205,0,.238,.299,.151,"#ffffff",true);
    torso.oval(0,.950,-.009,.183,.146,.128,"#424b53");
    torso.cylinder(0,1.47,0,.064,.079,.106,10,"#bd8d72");
    torso.oval(0,1.610,.010,.111,.141,.110,"#d3a281");
    torso.oval(0,1.678,-.008,.115,.089,.113,"#393330");
    torso.oval(0,1.593,.111,.024,.031,.024,"#c69476");
    for(const side of [-1,1]){
      torso.oval(side*.105,1.61,.006,.019,.033,.015,"#cb997c");
      torso.oval(side*.044,1.630,.103,.017,.005,.005,"#493b32");
      torso.oval(side*.046,1.649,.094,.022,.005,.006,"#50483f");
      torso.oval(side*.187,1.404,-.004,.073,.081,.09,"#ffffff",true);
      torso.oval(side*.131,1.34,.105,.018,.104,.015,"#465054");
    }
    torso.oval(0,1.258,-.127,.143,.164,.076,"#45545b");
    torso.oval(0,1.198,-.184,.089,.050,.019,"#53666d");
    arm.cylinder(0,-.108,0,.069,.060,.223,7,"#ffffff",true);
    forearm.cylinder(0,-.098,.018,.050,.038,.21,7,"#d4a17d");
    forearm.cylinder(0,-.209,.026,.048,.040,.087,6,"#c99a78");
    leg.cylinder(0,-.218,0,.091,.068,.437,7,"#3d4650");
    shin.cylinder(0,-.150,0,.068,.055,.31,7,"#46515b");
    shin.oval(0,-.347,.041,.069,.061,.135,"#373c3d");
    shin.block(0,-.393,.034,.116,.026,.223,"#5a5b59");
    return [torso.finish(),arm.finish(),leg.finish(),forearm.finish(),shin.finish()];
  }
  function decode(rows,key,index) {
    const [tx,ty]=key.split("_").map(Number),cells=new Map(),cell=192;
    function add(k,route){const a=cells.get(k);if(a)a.push(route);else cells.set(k,[route]);}
    for(const raw of rows) {
      const n=(raw.length-3)/3,pts=new Float32Array(n*3),cum=new Float32Array(n);
      let px=0,py=0,pz=0,length=0,minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
      for(let i=0;i<n;i++){
        let j=i*3;px+=raw[j+3];py+=raw[j+4];pz+=raw[j+5];
        const x=tx*index.size+px*index.step,y=ty*index.size+py*index.step;
        pts[j]=x;pts[j+1]=y;pts[j+2]=pz*.1;
        if(i)length+=Math.hypot(x-pts[j-3],y-pts[j-2]);
        cum[i]=length;minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
      }
      if(length<1)continue;
      const seed=hash(raw[2]^Math.imul(raw[3],19)^Math.imul(raw[4],197)^Math.imul(raw[0],401));
      const population=Math.max(1,Math.min(4,Math.floor(length/(raw[0]===2?116:78))));
      const route={id:key+"/"+raw[2]+"/"+raw[3]+"/"+raw[4]+"/"+raw[0],kind:raw[0],way:raw[2],speed:raw[1]*.1,length,pts,cum,seed,population};
      for(let x=Math.floor(minX/cell);x<=Math.floor(maxX/cell);x++)
        for(let y=Math.floor(minY/cell);y<=Math.floor(maxY/cell);y++)add(x+","+y,route);
    }
    return cells;
  }
  function locate(r,t,ordinal,out) {
    const seed=hash(r.seed),car=r.kind===2, speed=r.speed*(.85+(seed%32)*.01);
    // Cars enter at one end and leave at the other. People turn around at the end of their same mapped path.
    const period=car?r.length+speed*2:r.length*2;
    const phase=(t*speed+((seed%65536)/65536+ordinal/r.population)*period)%period;
    if(car&&phase>=r.length)return false;
    const dir=phase<=r.length?1:-1,d=dir===1?phase:period-phase;
    fromDistance(r,d,dir,out);
    out.fade=car?Math.max(.04,Math.min(1,d/(speed*.50),(r.length-d)/(speed*.50))):1;
    out.stride=t*speed*4.7+seed%43+ordinal*3.1;return true;
  }
  function fromDistance(r,d,dir,out){
    const stops=r.cum;
    let lo=0,hi=stops.length-1;while(hi-lo>1){const m=(lo+hi)>>1;if(stops[m]<=d)lo=m;else hi=m;}
    const p=r.pts,j=lo*3,b=hi*3,len=stops[hi]-stops[lo],q=(d-stops[lo])/len;
    const dx=p[b]-p[j],dy=p[b+1]-p[j+1],dz=p[b+2]-p[j+2];
    out.x=p[j]+dx*q;out.y=p[j+1]+dy*q;out.z=p[j+2]+dz*q;
    out.dir=dir;out.distance=d;out.yaw=Math.atan2(dx*dir,-dy*dir);out.pitch=r.kind===2?-Math.atan2(dz,len):0;out.fade=1;
  }
  window.createNanjingTraffic = function(T, config) {
    const {world,gallery,height}=config,index=window.NJtrafficIndex;
    if(!index)throw new Error("缺少离线路网索引");
    const allowed=new Set(index.tiles),cache=new Map(),loading=new Set(),failed=new Map();
    const carPaint=["#dfe4e1","#bcc3bf","#51687b","#8d3937","#547064","#323d49","#d0b497","#7095a0"];
    const jackets=["#b45b4f","#739399","#c4934a","#8a5871","#cad0b6","#4d7062","#657898","#b1aba2"];
    const compact=matchMedia("(max-width: 760px), (pointer: coarse)").matches;
    const maxCars=compact?26:52,maxPeople=compact?34:68;
    const cRadius=compact?445:605,pRadius=compact?205:280;
    const root=new T.Group();root.name="道路车辆与步行者";world.add(root);
    const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
    mat.onBeforeCompile=shader=>{
      shader.vertexShader=shader.vertexShader.replace("#include <common>","#include <common>\nattribute float paint; attribute float vehicleFade; varying float trafficOpacity;")
        .replace("#include <color_vertex>","#include <color_vertex>\n trafficOpacity=vehicleFade;\n#if defined(USE_INSTANCING_COLOR) && defined(USE_COLOR)\n vColor.xyz = mix(color.xyz, vColor.xyz, paint);\n#endif");
      shader.fragmentShader=shader.fragmentShader.replace("#include <common>","#include <common>\nvarying float trafficOpacity;")
        .replace("#include <clipping_planes_fragment>","#include <clipping_planes_fragment>\n if(trafficOpacity<.999 && fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))>trafficOpacity)discard;");
    };
    const meshes=[];
    function batch(g,n,name) {
      g.setAttribute("vehicleFade",new T.InstancedBufferAttribute(new Float32Array(n).fill(1),1).setUsage(T.DynamicDrawUsage));
      const ob=new T.InstancedMesh(g,mat,n);
      ob.name=name;ob.count=0;ob.frustumCulled=false;ob.instanceMatrix.setUsage(T.DynamicDrawUsage);
      ob.setColorAt(0,new T.Color(0xffffff));ob.instanceColor.setUsage(T.DynamicDrawUsage);root.add(ob);meshes.push(ob);return ob;
    }
    const carMeshes=[0,1,2].map((t)=>batch(carGeometry(T,t),maxCars,["轿车","城市 SUV","旅行客车"][t]));
    const [body,arm,leg,forearm,shin]=peopleGeometry(T).map((g,i)=>batch(g,i?maxPeople*2:maxPeople,["步行者","上臂","大腿","前臂","小腿与鞋"][i]));
    const paintCar=carPaint.map(c=>new T.Color(c)),paintPerson=jackets.map(c=>new T.Color(c));
    const reactions=new Map(),probeA={},probeB={},childJoint=new T.Object3D();
    const actor=new T.Object3D(),joint=new T.Object3D(),scratch={},groups={car:[],person:[]};
    const stats={cars:0,people:0,fleeing:0,sightings:0,loadedTiles:0,pending:0,carLimit:maxCars,peopleLimit:maxPeople,errors:0,visible:false};
    const self={stats,root,update,dispose};
    let revision=0,lastRev=-1,lastSelect=-Infinity,lastX=Infinity,lastY=Infinity,lastSite=null,destroyed=false;
    function manage(x,y){
      const S=index.size,eps=cRadius+510,wanted=new Set();
      for(let i=Math.floor((x-eps)/S);i<=Math.floor((x+eps)/S);i++)for(let j=Math.floor((y-eps)/S);j<=Math.floor((y+eps)/S);j++){
        const key=i+"_"+j;if(!allowed.has(key))continue;wanted.add(key);
        if(cache.has(key)||loading.has(key)||(failed.get(key)||0)>performance.now())continue;
        loading.add(key);
        readTile(key).then(rows=>{if(!destroyed){cache.set(key,decode(rows,key,index));revision++;}}).catch(()=>{
          if(!destroyed){stats.errors++;failed.set(key,performance.now()+12000);}
        }).finally(()=>{loading.delete(key);});
      }
      for(const key of cache.keys())if(!wanted.has(key))cache.delete(key);
      stats.loadedTiles=cache.size;stats.pending=loading.size;
    }
    function select(x,y,time,site){
      const routes=new Set(),d=cRadius,cell=192;
      if(site?.routePacket&&!site.routeCells)site.routeCells=decode(site.routePacket.rows,site.routePacket.tile,{size:6144,step:.25});
      for(const cells of site?.routeCells?[site.routeCells]:cache.values()){
        for(let i=Math.floor((x-d)/cell);i<=Math.floor((x+d)/cell);i++)for(let j=Math.floor((y-d)/cell);j<=Math.floor((y+d)/cell);j++){
          const bin=cells.get(i+","+j);if(bin)for(const r of bin)routes.add(r);
        }
      }
      groups.car.length=groups.person.length=0;
      for(const r of routes){
        const isCar=r.kind===2;
        for(let i=0;i<r.population;i++){
          if(!locate(r,time,i,scratch))continue;
          const entry=reactions.get(r.id+'/'+i);if(entry)fromDistance(r,entry.d,entry.dir,scratch);
          const dist=(scratch.x-x)**2+(scratch.y-y)**2;
          if(dist>(isCar?cRadius:pRadius)**2)continue;
          const seed=hash(r.seed+i*197);(isCar?groups.car:groups.person).push({r,i,dist,seed});
        }
      }
      for(const [list,limit] of [[groups.car,maxCars],[groups.person,maxPeople]]){
        list.sort((a,b)=>a.dist-b.dist||a.seed-b.seed);list.length=Math.min(limit,list.length);
      }
    }
    function put(mesh,matrix,paint,opacity=1){
      const i=mesh.count++;mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,paint);
      mesh.geometry.attributes.vehicleFade.setX(i,opacity);
    }
    function update({x,y,time,dt,site=null,enabled=true,localGround,threat=null}){
      if(lastSite!==site||time<lastSelect)reactions.clear();
      stats.fleeing=0;
      if(destroyed)return;root.visible=enabled;stats.visible=enabled;
      if(!enabled){
        if(stats.cars||stats.people){for(const m of meshes)m.count=0;stats.cars=stats.people=0;}
        lastSelect=-Infinity;reactions.clear();return;
      }
      const target=site?gallery:world;if(root.parent!==target)target.add(root);
      if(time-lastSelect>.64||Math.hypot(x-lastX,y-lastY)>54||revision!==lastRev||site!==lastSite||time<lastSelect){
        manage(x,y);select(x,y,time,site);lastX=x;lastY=y;lastSite=site;lastRev=revision;lastSelect=time;
      }
      for(const m of meshes)m.count=0;
      const angle=(site?.heading||0)*Math.PI/180,ca=Math.cos(angle),sa=Math.sin(angle);
      function place(sample,scale,isCar){
        let px=sample.x,py=sample.y,pz=sample.z,pitch=sample.pitch;
        if(site){
          const dx=px-site.x,dy=py-site.y;px=ca*dx+sa*dy;py=-sa*dx+ca*dy;
          if(localGround){
            const floor=localGround(px,py);
            if(!Number.isFinite(floor))return false;
            pz=floor+(isCar?.05:.035);pitch=0;
          }
          else pz-=site.z||0;
        }else pz=Math.max(pz, height(px,py)+.015);
        actor.position.set(px,pz+.025,-py);
        actor.rotation.order="YXZ";actor.rotation.set(pitch,sample.yaw-angle,0,"YXZ");
        actor.scale.setScalar(scale);actor.updateMatrix();return true;
      }
      for(const a of groups.car){
        if(!locate(a.r,time,a.i,scratch))continue;
        if(!place(scratch,1,true))continue;
        put(carMeshes[a.seed%11<6?0:a.seed%11<10?1:2],actor.matrix,paintCar[(a.seed>>>7)%paintCar.length],scratch.fade);
      }
      function reaction(a){
        const id=a.r.id+'/'+a.i,r=a.r;
        let p=reactions.get(id);
        if(p)fromDistance(r,p.d,p.dir,scratch);
        const dx=x-scratch.x,dy=y-scratch.y,dist=Math.hypot(dx,dy);
        const heading=p?.yaw??scratch.yaw;
        const sees=!!threat&&dist<15&&(dist<2.6||(Math.sin(heading)*dx-Math.cos(heading)*dy)>-.2*dist);
        if(sees&&(!p||time>=p.sightAt)){
          const ex=scratch.x-site.x,ny=scratch.y-site.y,lx=ca*ex+sa*ny,lz=sa*ex-ca*ny,h=localGround(lx,-lz);
          if(Math.abs(h-threat.y)<4.2&&threat.sees(lx,h,lz)){
            if(!p){p={d:scratch.distance,dir:scratch.dir,yaw:heading,v:r.speed,walkSpeed:r.speed*(.85+(hash(r.seed)%32)*.01),
              stride:scratch.stride,until:-1,reactAt:0,sightAt:0};reactions.set(id,p)}
            if(p.until<time){stats.sightings++;p.reactAt=time+.10+(a.seed%24)*.01}
            p.until=Math.max(p.until,time+2.4+(a.seed%13)*.1);
          }
          if(p)p.sightAt=time+.14;
        }
        if(!p)return 0;
        const fleeing=time<p.until&&time>=p.reactAt;
        const target=fleeing?3.9+(a.seed%14)*.10:p.walkSpeed;
        p.v+=Math.max(-3.4*dt,Math.min(7.2*dt,target-p.v));p.lastSeen=time;
        // Choose an escape direction on the same mapped footway. In a dead end wait instead of turning back into the boar.
        let travel=true;
        if(fleeing&&threat&&dist<20){
          const reach=5,lo=Math.max(0,p.d-reach),hi=Math.min(r.length,p.d+reach);
          fromDistance(r,lo,-1,probeA);fromDistance(r,hi,1,probeB);
          const da=Math.hypot(probeA.x-x,probeA.y-y),db=Math.hypot(probeB.x-x,probeB.y-y);
          if(Math.abs(db-da)>.24)p.dir=db>da?1:-1;
          travel=(p.dir===1?hi-p.d:p.d-lo)>.01;
        }
        if(travel){
          let wanted=p.d+p.dir*p.v*dt;
          if(wanted<0||wanted>r.length){
            if(fleeing)wanted=Math.max(0,Math.min(r.length,wanted));
            else {p.dir*=-1;wanted=wanted<0?-wanted:2*r.length-wanted}
          }
          const next=Math.max(0,Math.min(r.length,wanted)),moved=Math.abs(next-p.d);p.d=next;p.stride+=moved*(fleeing?3.55:4.7);
        }
        fromDistance(r,p.d,p.dir,scratch);
        const delta=Math.atan2(Math.sin(scratch.yaw-p.yaw),Math.cos(scratch.yaw-p.yaw));
        p.yaw+=Math.sign(delta)*Math.min(Math.abs(delta),(fleeing?12:7)*dt);scratch.yaw=p.yaw;scratch.stride=p.stride;
        if(fleeing)stats.fleeing++;return travel?Math.max(0,Math.min(1,(p.v-p.walkSpeed)/2.6)):0;
      }
      for(const a of groups.person){
        locate(a.r,time,a.i,scratch);const run=reaction(a),s=.92+(a.seed%18)*.01;
        if(!place(scratch,s,false))continue;
        const phase=Math.sin(scratch.stride),paint=paintPerson[(a.seed>>>7)%paintPerson.length];
        actor.rotation.x+=.15*run;actor.position.y+=run*(.10+.04*Math.cos(2*scratch.stride));actor.updateMatrix();put(body,actor.matrix,paint);
        for(const side of [-1,1]){
          joint.position.set(side*.218,1.408,0);joint.rotation.set(side*phase*(.54+.46*run),0,side*(.08+.07*run));
          joint.updateMatrix();joint.matrix.premultiply(actor.matrix);put(arm,joint.matrix,paint);
          childJoint.position.set(0,-.218,0);childJoint.rotation.x=-(.12+.92*run);childJoint.updateMatrix();childJoint.matrix.premultiply(joint.matrix);put(forearm,childJoint.matrix,paint);
          joint.position.set(side*.087,.823,0);joint.rotation.set(-side*phase*(.47+.54*run)-run*.16,0,0);
          joint.updateMatrix();joint.matrix.premultiply(actor.matrix);put(leg,joint.matrix,paint);
          childJoint.position.set(0,-.426,0);childJoint.rotation.x=(.10+.85*run)*Math.max(0,.1-side*phase);childJoint.updateMatrix();childJoint.matrix.premultiply(joint.matrix);put(shin,childJoint.matrix,paint);
        }
      }
      if(reactions.size)for(const [k,p] of reactions)if(time-p.lastSeen>3)reactions.delete(k);
      for(const m of meshes){m.instanceMatrix.needsUpdate=true;m.instanceColor.needsUpdate=true;m.geometry.attributes.vehicleFade.needsUpdate=true;}
      stats.cars=carMeshes.reduce((a,m)=>a+m.count,0);stats.people=body.count;stats.loadedTiles=cache.size;stats.pending=loading.size;
    }
    function dispose(){
      destroyed=true;root.removeFromParent();for(const m of meshes){m.dispose();m.geometry.dispose();}
      mat.dispose();cache.clear();loading.clear();failed.clear();reactions.clear();
    }
    return self;
  };
})();
