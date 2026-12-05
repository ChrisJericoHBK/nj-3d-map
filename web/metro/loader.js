/* Offline passenger rail layer. Projection, ground and model decoder are shared with the city atlas. */
(() => {
  'use strict';
  const data=window.NJMetroData;
  const root=new URL('stations/',document.currentScript.src),waiting=new Map();
  const lines=new Map(data.lines.map(l=>[l.code,l]));
  const gates=s=>s.exits.concat(s.zones);
  const gateTitle=e=>(e.ref?e.ref+' 号口':e.osm?'未编号站口':'站区入口示意');
  const gateNote=e=>[e.osm?'地图实绘站口':e.association,e.status].filter(Boolean).join(' · ');
  function placards(T,group,s){
    const canvas=document.createElement('canvas'),all=gates(s),w=384,h=74;
    const cols=4;canvas.width=cols*w;canvas.height=Math.ceil(all.length/cols)*h;
    const g=canvas.getContext('2d');g.textBaseline='middle';
    const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;
    const mat=new T.MeshBasicMaterial({map:tex,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2});
    all.forEach((e,i)=>{
      const x=i%cols*w,y=Math.floor(i/cols)*h;
      g.fillStyle=e.osm?'#163b39':'#544d3a';g.fillRect(x,y,w,h);
      g.fillStyle=lines.get(s.lines[0]).color;g.fillRect(x,y,w,6);
      g.fillStyle='#fbf6df';g.font='bold 33px "Microsoft YaHei", sans-serif';g.fillText(gateTitle(e),x+10,y+39,153);
      g.font='23px "Microsoft YaHei", sans-serif';g.fillStyle='#dce8dd';g.fillText(s.name,x+168,y+40,207);
      const geo=new T.PlaneGeometry(2.1,.62),uv=geo.attributes.uv;
      for(let k=0;k<uv.count;k++){uv.setXY(k,(x+uv.getX(k)*w)/canvas.width,1-(y+(1-uv.getY(k))*h)/canvas.height)}
      const mesh=new T.Mesh(geo,mat);mesh.position.fromArray(e.sign);mesh.rotation.y=Math.atan2(Math.cos(e.approach),-Math.sin(e.approach));
      mesh.userData={kind:'other',collision:false,gateIndex:i};mesh.name=gateTitle(e);group.add(mesh);
    });
    tex.needsUpdate=true;
  }
  function load(T,s,priority='high',wanted){
    const id=s.stationId,url=new URL(id+'.js',root).href;
    let work=waiting.get(id);
    if(!work){
      if(priority==='low'&&NJAtlasPlaces.readPacket&&/^https?:$/.test(location.protocol)){
        const controller=new AbortController();
        work={controller,promise:NJAtlasPlaces.readPacket(url,'window.NJMetro.accept('+id+',',controller.signal)};
      }else{
        const el=document.createElement('script');let resolve,reject;
        const promise=new Promise((a,b)=>{resolve=a;reject=b});
        work={el,promise,resolve};el.fetchPriority=priority;el.src=url;
        el.onerror=()=>reject(new Error('站区模型没有载入：'+s.name));document.head.append(el);
      }
      waiting.set(id,work);
      work.promise=work.promise.finally(()=>{work.el?.remove();if(waiting.get(id)===work)waiting.delete(id)});
    }else if(work.el&&priority==='high')work.el.fetchPriority='high';
    // Decode per consumer so a stale load cannot dispose geometry used by the next visit.
    return work.promise.then(async packet=>{
      if(wanted&&!wanted())return null;
      const group=await NJPoi3D.decode(T,s.stationId,packet,s);group.userData.stationId=s.stationId;placards(T,group,s);
      const base=group.userData.ground,steps=gates(s).filter(e=>e.stairs).map(e=>({...e,h:base(e.dx,-e.dy),c:Math.cos(e.approach),sn:Math.sin(e.approach)}));
      group.userData.ground=(x,z)=>{for(const e of steps){const dx=x-e.dx,dy=-z-e.dy,u=e.c*dx+e.sn*dy,v=-e.sn*dx+e.c*dy;
        if(u<=0&&u>=-6.94&&Math.abs(v)<1.81)return e.h-.16*Math.min(15,1+Math.floor(-u/.37))}return base(x,z)};
      group.userData.routePacket=packet.traffic;
      group.userData.bounds={minX:-s.radiusXY,maxX:s.radiusXY,minZ:-s.radiusXY,maxZ:s.radiusXY};
      return group;
    });
  }
  function stopFlight(keepId){
    for(const [id,work] of waiting)if(work.controller&&id!==keepId){work.controller.abort();waiting.delete(id)}
  }
  function addFlight(T,world,height){
    const group=new T.Group();group.name='南京地铁 · 地表线路叠图';
    const dotGeom=new T.OctahedronGeometry(7,0);
    for(const l of data.lines){
      const floats=[];
      for(const way of l.paths){const p=way.points;
        for(let j=1;j<p.length;j++)for(const [x,y] of [p[j-1],p[j]])floats.push(x,height(x,y)+5,-y);
      }
      const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(floats,3));
      const material=new T.LineBasicMaterial({color:l.color,transparent:true,opacity:.75,depthWrite:false});
      const track=new T.LineSegments(geo,material);group.add(track);
    }
    const matrix=new T.Matrix4();
    for(const l of data.lines){
      const members=data.stations.filter(s=>s.lines[0]===l.code),mat=new T.MeshBasicMaterial({color:l.color});
      const mesh=new T.InstancedMesh(dotGeom,mat,members.length);
      members.forEach((s,i)=>{matrix.makeTranslation(s.x,s.z+9,-s.y);mesh.setMatrixAt(i,matrix)});
      mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();group.add(mesh);
    }
    world.add(group);return group;
  }
  window.NJMetro={...data,linesByCode:lines,gates,gateTitle,gateNote,load,addFlight,stopFlight,
    hasFlightPacket:id=>!!waiting.get(id)?.controller,accept(id,packet){waiting.get(id)?.resolve?.(packet)}};
  window.dispatchEvent(new Event('atlas-stations-ready'));
})();
