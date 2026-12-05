/* Actual elevation and Sentinel imagery for the intercity ends of S2 and S6. */
(() => {
  const source=window.NJMetroCorridorBase||window.NJMetroCorridor;if(!source)return;
  const imageryURL=new URL('corridor.js',document.currentScript.src);
  const {size,n}=source,tiles=new Map();
  for(const [i,j,heights,mask,img] of source.tiles){
    const data=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
    tiles.set(i+','+j,{i,j,z:new Int16Array(data(heights).buffer),mask:data(mask),img});
  }
  // Terrain heights are available immediately, including for an intercity deep link.
  // Download the original satellite imagery when a flight reaches these tiles.
  let loading=false,nextRetry=0;
  function requestImagery(){
    if(loading||performance.now()<nextRetry)return;
    loading=true;
    const script=document.createElement('script');script.src=imageryURL.href;
    script.onload=()=>{
      for(const [i,j,,,img] of window.NJMetroCorridor?.tiles||[]){
        const tile=tiles.get(i+','+j);if(tile)tile.img=img;
      }
      loading=false;script.remove();
    };
    script.onerror=()=>{loading=false;nextRetry=performance.now()+10000;script.remove()};
    document.head.append(script);
  }
  const covered=(t,x,y)=>{const k=y*n+x;return Boolean(t.mask[k>>3]&(1<<(k%8)))};
  function height(x,y){
    const i=Math.floor(x/size),j=Math.floor(y/size),t=tiles.get(i+','+j);if(!t)return null;
    const fx=(x/size-i)*n,fy=(y/size-j)*n,ix=Math.min(n-1,Math.floor(fx)),iy=Math.min(n-1,Math.floor(fy));
    if(!covered(t,ix,iy))return null;
    const u=fx-ix,v=fy-iy,k=iy*(n+1)+ix,a=t.z[k],b=t.z[k+1],c=t.z[k+n+1],d=t.z[k+n+2];
    return (v<u?a+(b-a)*u+(d-b)*v:a+(d-c)*u+(c-a)*v)/10;
  }
  function attach(T,world){
    const current=new Map(),sites=new Map(),wanted=new Set();
    function build(t){
      const p=[],uv=[],indices=[];
      for(let y=0;y<=n;y++)for(let x=0;x<=n;x++){
        p.push(x/n*size,t.z[y*(n+1)+x]/10,-y/n*size);uv.push(x/n,y/n);
        if(x<n&&y<n&&covered(t,x,y)){const k=y*(n+1)+x;indices.push(k,k+1,k+n+2,k,k+n+2,k+n+1)}
      }
      const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(p,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(indices);geo.computeVertexNormals();
      const mesh=new T.Mesh(geo,new T.MeshLambertMaterial({color:0x98a78b}));mesh.position.set(t.i*size,0,-t.j*size);return mesh;
    }
    function dispose(g){g.removeFromParent();const mats=new Set(),geos=new Set();g.traverse(n=>{if(n.geometry)geos.add(n.geometry);if(n.material)mats.add(n.material)});for(const m of mats){m.map?.dispose();m.dispose()}for(const geo of geos)geo.dispose()}
    let last=-Infinity,pendingStation=null;
    function update(x,y,alt,time){
      if(time-last<.75&&time>=last)return;last=time;
      for(const [key,t] of tiles){const d=Math.hypot((t.i+.5)*size-x,(t.j+.5)*size-y);
        if(d<6800){
          if(!current.has(key)){const g=build(t);world.add(g);current.set(key,g)}
          const material=current.get(key).material;
          if(!t.img){requestImagery()}
          else if(!material.map){
            const texture=new T.TextureLoader().load('data:image/jpeg;base64,'+t.img);
            texture.colorSpace=T.SRGBColorSpace;material.map=texture;material.color.set(0xffffff);material.needsUpdate=true;
          }
        }
        if(d>8500&&current.has(key)){dispose(current.get(key));current.delete(key)}
      }
      wanted.clear();
      for(const s of NJMetro.stations){if(Math.hypot(s.x-x,s.y-y)<850&&alt-s.z<520)wanted.add(s.stationId)}
      for(const [id,m] of sites){if(!wanted.has(id)&&m){dispose(m);sites.delete(id)}}
      if(pendingStation!==null)return;
      const nearest=[...wanted].filter(id=>!sites.has(id)).sort((a,b)=>{
        const sa=NJMetro.stations[a],sb=NJMetro.stations[b];return Math.hypot(sa.x-x,sa.y-y)-Math.hypot(sb.x-x,sb.y-y);
      })[0];
      if(nearest!==undefined){
        const id=nearest,s=NJMetro.stations[id];pendingStation=id;
        NJMetro.load(T,s,'low',()=>wanted.has(id)).then(g=>{
          if(!g)return;
          if(!wanted.has(id)){dispose(g);sites.delete(id);return}
          const outside=s.area==='马鞍山市'||s.area==='句容市';
          for(const child of g.children){child.visible=outside?child.userData.kind!=='base':
            /号口|站口|高架站厅/.test(child.name)||child.userData.gateIndex!==undefined}
          g.position.set(s.x,s.z+(outside?.16:0),-s.y);g.name=s.name+'站区';world.add(g);sites.set(id,g);
        }).catch(()=>sites.delete(id)).finally(()=>{pendingStation=null});
      }
    }
    update.pause=keepId=>{wanted.clear();last=-Infinity;NJMetro.stopFlight?.(keepId)};
    return update;
  }
  window.NJMetroFringe={height,attach};
})();
