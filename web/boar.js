/* Third-person movement in metres, +Y up, -Z forward. Nearby world-space triangles are indexed on a 2 m grid. */
(function (global) {
  'use strict';
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const mix = (a,b,t) => a+(b-a)*t;
  const tau = Math.PI*2;
  const ease = (rate,dt) => 1-Math.exp(-rate*dt);
  const cameraAngles=[[0,.64],[.52,.48],[-.52,.48],[1,.58],[-1,.58],[0,1.05],[1.65,.46],[-1.65,.46],[Math.PI,.50]];

  function createBoar(T){
    const group=global.NJBoar.create(T);let clock=0;
    return {group,update(dt,speed=0,turn=0,slopeX=0,slopeZ=0){
      clock+=dt;global.NJBoar.animate(group,{dt,time:clock,speed,distanceDelta:speed*dt,turn,slopeX,slopeZ});
    },dispose(){global.NJBoar.dispose(group)}};
  }
  function terrainIndex(T) {
    const radius=17,cellSize=2,worldBox=new T.Box3(),localBox=new T.Box3(),inv=new T.Matrix4();
    const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),cross=new T.Vector3(),edge=new T.Vector3();
    const segment=new T.Ray(),hit=new T.Vector3(),end=new T.Vector3();
    let cells=new Map(),cx=Infinity,cz=Infinity,stamp=0,lastRoots=[],solidCount=0,lastCheck=-1;
    const key=(i,j)=>i+','+j, cell=x=>Math.floor(x/cellSize);
    // Regional trails share a single render mesh. Reuse a coarse, mesh-local
    // lookup when the animal moves, then index only triangles near its hooves.
    const pavingCells=new WeakMap(),tile=v=>Math.floor(v/96);
    function nearbyPaving(geo,attr,indices,n,box){
      let table=pavingCells.get(geo);
      if(!table){
        table={cells:new Map(),wide:[]};
        for(let t=0;t<n;t+=3){
          const i=indices?indices[t]:t,j=indices?indices[t+1]:t+1,k=indices?indices[t+2]:t+2;
          a.fromBufferAttribute(attr,i);b.fromBufferAttribute(attr,j);c.fromBufferAttribute(attr,k);
          const x0=tile(Math.min(a.x,b.x,c.x)),x1=tile(Math.max(a.x,b.x,c.x));
          const z0=tile(Math.min(a.z,b.z,c.z)),z1=tile(Math.max(a.z,b.z,c.z));
          if((x1-x0+1)*(z1-z0+1)>36){table.wide.push(t);continue}
          for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++){
            const id=key(x,z);let bucket=table.cells.get(id);
            if(!bucket)table.cells.set(id,bucket=[]);
            bucket.push(t);
          }
        }
        pavingCells.set(geo,table);
      }
      const candidates=new Set(table.wide);
      for(let x=tile(box.min.x);x<=tile(box.max.x);x++)for(let z=tile(box.min.z);z<=tile(box.max.z);z++){
        const bucket=table.cells.get(key(x,z));if(bucket)for(const t of bucket)candidates.add(t);
      }
      return Array.from(candidates);
    }
    function refresh(x,z,env,clock,force=false){
      const outside=Math.abs(x-cx)>6||Math.abs(z-cz)>6;
      if(!outside&&!force&&clock-lastCheck<.24)return;
      const supplied=typeof env.colliders==='function'?env.colliders():env.colliders;
      const solidRoots=(Array.isArray(supplied)?supplied:[supplied]).filter(Boolean);
      const paving=typeof env.walkSurfaces==='function'?env.walkSurfaces():env.walkSurfaces;
      const roots=solidRoots.concat(paving||[]);
      if(!outside&&!force&&solidCount===solidRoots.length&&roots.length===lastRoots.length&&roots.every((o,i)=>o===lastRoots[i])){lastCheck=clock;return}
      cx=x;cz=z;cells=new Map();lastRoots=roots;solidCount=solidRoots.length;lastCheck=clock;
      const x0=x-radius,x1=x+radius,z0=z-radius,z1=z+radius,seen=new Set();
      for(const [i,root] of roots.entries()){
        const surfaceOnly=i>=solidCount;
        root.updateWorldMatrix(true,false);
        root.traverseVisible(mesh=>{
          if(!mesh.isMesh||mesh.isInstancedMesh||seen.has(mesh))return;seen.add(mesh);
          mesh.updateWorldMatrix(true,false);
          const geo=mesh.geometry,attr=geo&&geo.attributes.position;if(!attr)return;
          if(!geo.boundingBox)geo.computeBoundingBox();
          worldBox.copy(geo.boundingBox).applyMatrix4(mesh.matrixWorld);
          if(worldBox.max.x<x0||worldBox.min.x>x1||worldBox.max.z<z0||worldBox.min.z>z1)return;
          localBox.min.set(x0,worldBox.min.y-.01,z0);localBox.max.set(x1,worldBox.max.y+.01,z1);
          localBox.applyMatrix4(inv.copy(mesh.matrixWorld).invert());
          const index=geo.index,ii=index&&index.array,n=index?index.count:attr.count;
          const nearby=surfaceOnly&&n>12000?nearbyPaving(geo,attr,ii,n,localBox):null;
          const count=nearby?nearby.length:n/3;
          for(let k=0;k<count;k++){
            const t=nearby?nearby[k]:3*k;
            const vi=ii?ii[t]:t,vj=ii?ii[t+1]:t+1,vk=ii?ii[t+2]:t+2;
            a.fromBufferAttribute(attr,vi);b.fromBufferAttribute(attr,vj);c.fromBufferAttribute(attr,vk);
            if(Math.max(a.x,b.x,c.x)<localBox.min.x||Math.min(a.x,b.x,c.x)>localBox.max.x||
               Math.max(a.z,b.z,c.z)<localBox.min.z||Math.min(a.z,b.z,c.z)>localBox.max.z||
               Math.max(a.y,b.y,c.y)<localBox.min.y||Math.min(a.y,b.y,c.y)>localBox.max.y)continue;
            a.applyMatrix4(mesh.matrixWorld);b.applyMatrix4(mesh.matrixWorld);c.applyMatrix4(mesh.matrixWorld);
            const minX=Math.max(x0,Math.min(a.x,b.x,c.x)),maxX=Math.min(x1,Math.max(a.x,b.x,c.x));
            const minZ=Math.max(z0,Math.min(a.z,b.z,c.z)),maxZ=Math.min(z1,Math.max(a.z,b.z,c.z));
            if(minX>maxX||minZ>maxZ)continue;
            cross.crossVectors(edge.subVectors(b,a),end.subVectors(c,a)).normalize();
            const tri={surfaceOnly,a:a.clone(),b:b.clone(),c:c.clone(),nx:cross.x,ny:cross.y,nz:cross.z,
                       minY:Math.min(a.y,b.y,c.y),maxY:Math.max(a.y,b.y,c.y),stamp:0};
            for(let i=cell(minX);i<=cell(maxX);i++)for(let j=cell(minZ);j<=cell(maxZ);j++){
              const k=key(i,j);if(!cells.has(k))cells.set(k,[]);cells.get(k).push(tri);
            }
          }
        });
      }
    }
    // With a hits array this returns solid crossings for headroom checks. Road
    // sheets provide a floor but have no volume that could enclose the animal.
    function heightAt(x,z,lo,hi,hits,pavingHi=hi){
      const list=cells.get(key(cell(x),cell(z)));let top=-Infinity;
      if(!list)return top;
      for(const t of list){
        const cap=t.surfaceOnly?pavingHi:hi;
        if((hits&&t.surfaceOnly)||Math.abs(t.ny)<.64||t.maxY<lo||t.minY>cap)continue;
        const {a,b,c}=t,s1=(b.x-a.x)*(z-a.z)-(b.z-a.z)*(x-a.x),
         s2=(c.x-b.x)*(z-b.z)-(c.z-b.z)*(x-b.x),s3=(a.x-c.x)*(z-c.z)-(a.z-c.z)*(x-c.x);
        if(Math.min(s1,s2,s3)<-.000005&&Math.max(s1,s2,s3)>.000005)continue;
        const y=a.y-(t.nx*(x-a.x)+t.nz*(z-a.z))/t.ny;
        if(y>=lo&&y<=cap){top=Math.max(top,y);if(hits)hits.push(y)}
      }
      return top;
    }
    function cast(origin,target,wallOnly=false){
      segment.origin.copy(origin);segment.direction.subVectors(target,origin);
      const length=segment.direction.length();if(length<.00001)return Infinity;segment.direction.divideScalar(length);
      const minY=Math.min(origin.y,target.y),maxY=Math.max(origin.y,target.y);
      const ix=cell(Math.min(origin.x,target.x)),jx=cell(Math.max(origin.x,target.x));
      const iz=cell(Math.min(origin.z,target.z)),jz=cell(Math.max(origin.z,target.z));
      let nearest=Infinity;stamp++;
      for(let i=ix;i<=jx;i++)for(let j=iz;j<=jz;j++){const list=cells.get(key(i,j));if(!list)continue;
        for(const t of list){
          if(t.surfaceOnly||t.stamp===stamp)continue;t.stamp=stamp;
          if((wallOnly&&Math.abs(t.ny)>.65)||t.maxY<minY||t.minY>maxY)continue;
          if(segment.intersectTriangle(t.a,t.b,t.c,false,hit)){
            const d=hit.distanceTo(origin);if(d<=length&&d<nearest)nearest=d;
          }
        }
      }
      return nearest;
    }
    return {refresh,heightAt,cast};
  }
  function createController(T,options={}){
    const animal=createBoar(T);
    const index=terrainIndex(T),pos=animal.group.position;
    let env={...options},cam=env.camera,heading=0,speed=0,clock=0,groundY=0,look=0,pitch=.22,range=3.75;
    let recentLook=-10,started=false,airborne=false,verticalSpeed=0,landing=0,launchSpeed=3.85,jumpQueued=false;
    const gravity=10.4;
    let flightTime=0,flightHeading=0,footCos=1,footSin=0;
    const cameraPoint=new T.Vector3(),cameraVelocity=new T.Vector3(),focus=new T.Vector3(),sight=new T.Vector3(),desired=new T.Vector3(),candidate=new T.Vector3();
    const v1=new T.Vector3(),v2=new T.Vector3(),v3=new T.Vector3();
    const ground=(x,z)=>{const h=env.ground&&env.ground(x,z);return Number.isFinite(h)?h:0};
    function support(x,z,ref){
      const y=ground(x,z),stepTop=ref+.335;
      return Math.max(y,index.heightAt(x,z,y-.01,stepTop,null,Math.max(stepTop,y+.55)));
    }
    function inBounds(x,z){
      const d=env.bounds;return !d||(x>=d.minX&&x<=d.maxX&&z>=d.minZ&&z<=d.maxZ);
    }
    function safe(x,z,ref){
      if(!inBounds(x,z))return null;
      index.refresh(x,z,env,clock);const y=ground(x,z),flo=support(x,z,Number.isFinite(ref)?Math.max(y,ref):y);
      if(env.passable&&!env.passable(x,z,flo))return null;
      const levels=[];index.heightAt(x,z,flo+.04,Infinity,levels);
      const cuts=levels.sort((a,b)=>a-b).filter((h,i,arr)=>!i||h-arr[i-1]>.014);
      if(cuts.length%2||cuts.some(h=>h-flo<1.05))return null;
      for(let j=0;j<8;j++){
        const a=tau*j/8,d=.57;
        if(Math.abs(support(x+d*Math.cos(a),z+d*Math.sin(a),flo)-flo)>.36)return null;
        v1.set(x,flo+.47,z);v2.set(x+d*Math.cos(a),v1.y,z+d*Math.sin(a));
        if(index.cast(v1,v2,true)<Infinity)return null;
      }
      return flo;
    }
    function setEnvironment(next={}){env={...env,...next};cam=env.camera;index.refresh(pos.x,pos.z,env,clock,true)}
    function spawn(p,h=0){
      let x=p.x,z=p.z,y=safe(x,z,p.y);
      if(y===null){
        const d=env.bounds;
        const max=d?Math.max(64,Math.hypot(d.maxX-d.minX,d.maxZ-d.minZ)):1536;
        let found=false;
        for(let r=.85;r<max*1.1&&!found;r=r*1.62+.19)for(let j=0;j<12;j++){
          const a=j*tau/12+.15*Math.log(r+1),xx=p.x+r*Math.cos(a),zz=p.z+r*Math.sin(a);
          const yy=safe(xx,zz,p.y);if(yy!==null){x=xx;z=zz;y=yy;found=true;break}
        }
        if(!found)return false;
      }
      index.refresh(x,z,env,clock);pos.set(x,y,z);groundY=y;speed=0;heading=Number.isFinite(h)?h:0;look=.64;recentLook=clock;pitch=.20;
      airborne=false;verticalSpeed=landing=flightTime=0;flightHeading=heading;jumpQueued=false;
      animal.group.rotation.y=heading;started=true;
      const fx=-Math.sin(heading),fz=-Math.cos(heading);
      const slopePitch=Math.atan((support(x+fx*.34,z+fz*.34,y)-support(x-fx*.34,z-fz*.34,y))/.68);
      const roll=Math.atan((support(x-fz*.18,z+fx*.18,y)-support(x+fz*.18,z-fx*.18,y))/.36);
      animate(0,0,0,slopePitch,roll,true);snapCamera();return true;
    }
    function move(dx,dz){
      const len=Math.hypot(dx,dz);if(len<.00001)return true;
      const x=pos.x+dx,z=pos.z+dz;if(!inBounds(x,z))return false;
      const ux=dx/len,uz=dz/len,far=speed>=0?.84:.68;
      const floor=support(x,z,airborne?pos.y-.29:groundY);
      if(env.passable&&!env.passable(x,z,floor))return false;
      if(airborne ? floor>pos.y+.10||groundY-floor>1.8 : floor-groundY>.339||groundY-floor>.54)return false;
      const front=support(x+ux*.40,z+uz*.40,groundY);
      if(!airborne&&(front-groundY>.38||groundY-front>.58))return false;
      // The torso has width. Check both shoulder and hip before moving it alongside a drop or wall.
      const rx=Math.cos(heading),rz=-Math.sin(heading),bodyY=airborne?pos.y:Math.max(floor,groundY);
      for(const along of [-.38,.36]){
        const xx=x-rz*along,zz=z+rx*along;
        for(const side of [-.24,.24]){
          const sx=xx+side*rx,sz=zz+side*rz,h=support(sx,sz,bodyY);
          if(h>bodyY+.46||!airborne&&bodyY-h>.60){
            const previous=support(sx-dx,sz-dz,bodyY);
            // Allow a step out if a turn or scene update already put a flank over the edge.
            if(Math.abs(h-bodyY)>=Math.abs(previous-bodyY)-.0001&&
               (Math.abs(previous-bodyY)<.45||dx*rx*Math.sign(side)+dz*rz*Math.sign(side)>=-.0001))return false;
          }
          v1.set(xx,bodyY+.52,zz);v2.set(sx,v1.y,sz);
          if(index.cast(v1,v2,true)<Infinity)return false;
        }
      }
      for(const off of [-.215,0,.215]){
        const xx=pos.x-uz*off,zz=pos.z+ux*off;
        for(const dy of [.365,.727]){
          v1.set(xx,(airborne?pos.y:Math.max(floor,groundY))+dy,zz);v2.set(xx+ux*(far+len),v1.y,zz+uz*(far+len));
          if(index.cast(v1,v2,true)<Infinity)return false;
        }
      }
      pos.x=x;pos.z=z;groundY=floor;return true;
    }
    function jump(){
      if(!started||airborne)return false;
      jumpQueued=true;return true;
    }
    function verticalStep(dt){
      if(!airborne)return;
      flightTime+=dt;
      let next=pos.y+verticalSpeed*dt-gravity*dt*dt*.5;
      if(next>pos.y){
        for(const s of [-.35,.25]){
          const x=pos.x+Math.sin(heading)*s,z=pos.z+Math.cos(heading)*s;
          v1.set(x,pos.y+.98,z);v2.set(x,next+.98,z);
          const ceiling=index.cast(v1,v2);
          if(Number.isFinite(ceiling)){next=Math.min(next,pos.y+Math.max(0,ceiling-.018));verticalSpeed=0}
        }
      }
      verticalSpeed-=gravity*dt;
      if(next<=groundY&&verticalSpeed<0){pos.y=groundY;verticalSpeed=0;airborne=false;landing=1}
      else pos.y=Math.max(groundY,next);
    }
    function footSurface(x,z){
      const wx=pos.x+footCos*x+footSin*z,wz=pos.z-footSin*x+footCos*z;
      return support(wx,wz,airborne?Math.max(pos.y,groundY):groundY)-pos.y;
    }
    function animate(dt,distance,turn,slopeX,slopeZ,reset=false){
      footCos=Math.cos(heading);footSin=Math.sin(heading);
      const gap=Math.max(0,pos.y-groundY);
      const remaining=airborne?(verticalSpeed+Math.sqrt(verticalSpeed*verticalSpeed+2*gravity*gap))/gravity:0;
      global.NJBoar.animate(animal.group,{time:clock,dt,speed:dt?distance/dt:0,distanceDelta:distance,turn,slopeX,slopeZ,airborne,
        jumpPhase:clamp((1-verticalSpeed/launchSpeed)*.5,0,1),verticalSpeed,flightTime,timeToLand:remaining,landing,
        groundGap:gap,centerGround:groundY-pos.y,footSurface,reset});
    }
    function canSee(x,y,z){
      v1.set(x,y+1.48,z);v2.set(pos.x,pos.y+.70,pos.z);
      return !Number.isFinite(index.cast(v1,v2));
    }
    function cameraSafe(point){
      v1.subVectors(point,sight);const l=v1.length();if(l<.05)return point;v1.divideScalar(l);
      let allowed=Math.min(l,index.cast(sight,point)-.16);
      for(let d=.3;d<=allowed;d+=.30){
        const x=sight.x+v1.x*d,z=sight.z+v1.z*d;
        if(sight.y+v1.y*d<ground(x,z)+.16){allowed=d-.17;break}
      }
      point.copy(sight).addScaledVector(v1,Math.max(.12,allowed));
      point.y=Math.max(point.y,ground(point.x,point.z)+.15);return point;
    }
    function viewpoint(point,angle,tilt,r){
      point.set(focus.x+r*Math.cos(tilt)*Math.sin(angle),focus.y+r*Math.sin(Math.max(.015,tilt))+.27,focus.z+r*Math.cos(tilt)*Math.cos(angle));
      cameraSafe(point);return point.distanceTo(sight);
    }
    function updateCamera(dt,snap){
      if(!cam)return;
      const arc=airborne?clamp(pos.y-groundY,0,1.15):0,close=clamp((3.3-range)/1.75,0,1);
      const yaw=heading+look,r=range*(cam.aspect&&cam.aspect<.9?1.15:1)+close*arc*.48;
      // Let the animal climb through the frame while the street remains visible.
      focus.set(pos.x-.13*Math.sin(heading),pos.y+.76-arc*(.82-.32*close),pos.z-.13*Math.cos(heading));
      // Use the animal itself as the visibility-ray origin, even when looking lower for a jump.
      sight.set(focus.x,pos.y+.68,focus.z);
      let clearance=viewpoint(desired,yaw,pitch,r);
      const minRange=Math.min(r*.91,2.45);
      if(clearance<minRange){
        // Look over a low obstruction first, then around it. Only use points with clear line of sight.
        for(const [offset,tilt] of cameraAngles){
          const distance=viewpoint(candidate,yaw+offset,Math.max(tilt,pitch),r);
          if(distance>clearance+.045){desired.copy(candidate);clearance=distance}
          if(clearance>=minRange)break;
        }
      }
      if(snap){cameraPoint.copy(desired);cameraVelocity.set(0,0,0)}
      else{
        const w=11,t=Math.exp(-w*dt);v2.subVectors(cameraPoint,desired);v3.copy(cameraVelocity).addScaledVector(v2,w);
        cameraPoint.copy(desired).addScaledVector(v2,t).addScaledVector(v3,dt*t);
        cameraVelocity.addScaledVector(v3,-w*dt).multiplyScalar(t);cameraSafe(cameraPoint);
        // An interpolation between two clear viewpoints can still pass through a corner.
        if(cameraPoint.distanceTo(sight)<Math.min(1.7,minRange)&&clearance>cameraPoint.distanceTo(sight)+.20){
          cameraPoint.copy(desired);cameraVelocity.set(0,0,0);
        }
      }
      cam.position.copy(cameraPoint);v2.copy(focus);
      if(pitch<.015)v2.y+=Math.tan(.015-pitch)*Math.hypot(focus.x-cameraPoint.x,focus.z-cameraPoint.z);
      cam.lookAt(v2);cam.updateMatrixWorld();
    }
    function snapCamera(){updateCamera(0,true)}
    function update(dt,input={}){
      if(!started)return;dt=clamp(Number(dt)||0,0,.10);clock+=dt;
      const forward=clamp(input.forward||0,-1,1),turn=clamp(input.turn||0,-1,1);
      const lx=input.lookX||0,ly=input.lookY||0;
      if(lx||ly){look-=lx;pitch=clamp(pitch-ly,-1.22,1.07);recentLook=clock}
      else if(clock-recentLook>1.35&&Math.abs(speed)>.3)look*=1-ease(1.65,dt);
      range=clamp(range+(input.zoom||0),1.55,7.8);
      const target=forward*(forward<0?1.05:(input.run?5.3:1.72));
      index.refresh(pos.x,pos.z,env,clock);
      if(input.jump&&!airborne&&!jumpQueued&&landing<=.68)jump();
      const steps=Math.max(1,Math.ceil(dt/.0167)),step=dt/steps;
      let signedDistance=0;
      for(let k=0;k<steps;k++){
        if(jumpQueued&&step>0&&!airborne&&landing<=.68){
          jumpQueued=false;launchSpeed=3.85+Math.min(.50,Math.abs(speed)*.09);
          verticalSpeed=launchSpeed;airborne=true;landing=flightTime=0;flightHeading=heading;
        }
        heading-=turn*(Math.abs(speed)>3?1.48:2.14)*step;
        if(airborne){
          // Carry launch momentum. Steering and acceleration have limited purchase in air.
          const steer=Math.atan2(Math.sin(heading-flightHeading),Math.cos(heading-flightHeading));
          flightHeading+=clamp(steer,-.72*step,.72*step);
          if(forward&&Math.sign(target)===Math.sign(speed||target)&&Math.abs(target)>Math.abs(speed)){
            speed+=clamp(target-speed,-4.0*step,4.0*step);
          }
        }else{
          speed+=clamp(target-speed,-step*(target===0?8:6.8),step*(input.run?6:4.4));
          flightHeading=heading;
        }
        const travel=speed*step,dx=-Math.sin(flightHeading)*travel,dz=-Math.cos(flightHeading)*travel;
        verticalStep(step);
        if(travel&&move(dx,dz)){signedDistance+=travel}
        else if(travel&&(!airborne||verticalSpeed<=0))speed=0;
      }
      const fx=-Math.sin(heading),fz=-Math.cos(heading);
      if(!airborne)pos.y=mix(pos.y,groundY,ease(21,dt));landing=Math.max(0,landing-dt*3.4);animal.group.rotation.y=heading;
      const front=support(pos.x+fx*.34,pos.z+fz*.34,groundY),rear=support(pos.x-fx*.34,pos.z-fz*.34,groundY);
      const right=support(pos.x-fz*.18,pos.z+fx*.18,groundY),left=support(pos.x+fz*.18,pos.z-fx*.18,groundY);
      animate(dt,signedDistance,turn,Math.atan((front-rear)/.68),Math.atan((right-left)/.36));updateCamera(dt,false);
    }
    return {group:animal.group,position:pos,update,spawn,jump,canSee,setEnvironment,snapCamera,dispose:animal.dispose,
      get airborne(){return airborne},get verticalSpeed(){return verticalSpeed},get groundY(){return groundY},
      get heading(){return heading},get speed(){return speed},get active(){return started}};
  }
  global.createNanjingBoar=createBoar;
  global.createNanjingBoarController=createController;
})(typeof window!=='undefined'?window:globalThis);
