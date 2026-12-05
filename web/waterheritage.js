/* Surveyed waters, islands, paths and extant walls. All input units are metres. */
(() => {
  'use strict';
  const dir = new URL(/^https?:$/.test(location.protocol)?'waterheritage/packed/':'waterheritage/', document.currentScript.src);
  const records = new Map(), requests = new Map();
  const regions = new Set(['qinhuai', 'xuanwu','dashengguan-road']);
  function kind(name) {
    if (name.startsWith('城垣')) return 'wall';
    if (name.startsWith('桥梁')) return 'bridge';
    if (name.endsWith('· 水面')) return 'water';
    if (name.endsWith('· 卫星地表')) return 'island';
    if (name.startsWith('五洲')) return 'vegetation';
    if (/闻鸡亭|藏春亭|花架/.test(name)) return 'pavilion';
    if (name.startsWith('河房')) return 'riverhouse';
    if (name.startsWith('游步道')) return 'path';
    if (name.includes('围栏') || name.includes('栏岸')) return 'railing';
    return 'shore';
  }
  async function decode(packet) {
    const input = Uint8Array.from(atob(packet.mesh), c => c.charCodeAt(0));
    const buffer = await new Response(new Blob([input]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const d = new DataView(buffer), nv = d.getUint32(0, true), nf = d.getUint32(4, true), iw = d.getUint8(8);
    const min = [12, 16, 20].map(k => d.getFloat32(k, true));
    const unit = [24, 28, 32].map(k => d.getFloat32(k, true));
    if (!min.every(Number.isFinite) || !unit.every(Number.isFinite) || ![2,4].includes(iw) ||
        buffer.byteLength !== 36 + 9*nv + 3*nf*iw) throw Error('水域专题几何校验失败');
    const source = new Uint8Array(buffer);
    function values(offset, count, components, Type) {
      const width = Type.BYTES_PER_ELEMENT, length = count*components;
      if (!packet.encoding) {
        return offset%width ? new Type(buffer.slice(offset,offset+length*width)) : new Type(buffer,offset,length);
      }
      if (packet.encoding !== 'delta-planes-v1') throw Error('未知水域模型编码');
      const result = new Type(length);
      for (let component=0;component<components;component++) {
        const first = offset + component*width*count;
        let previous = 0;
        for (let i=0;i<count;i++) {
          let delta = 0;
          for (let byte=0;byte<width;byte++) delta |= source[first+byte*count+i] << (8*byte);
          previous = (previous + delta) | 0;
          result[i*components+component] = previous;
        }
      }
      return result;
    }
    const q = values(36,nv,3,Uint16Array), rgb = values(36+6*nv,nv,3,Uint8Array);
    const ix = values(36+9*nv,3*nf,1,iw===2?Uint16Array:Uint32Array);
    return {min, unit, q, rgb, ix, packet};
  }
  function prioritize(key){
    const request=requests.get(key);if(request)request.el.fetchPriority='high';
  }
  function getPacket(key, priority, signal) {
    if (records.has(key)) {
      if(priority==='high')prioritize(key);
      return records.get(key);
    }
    const url=new URL(key+'.js',dir).href;
    const cancellable=signal&&/^https?:$/.test(location.protocol)&&window.NJAtlasPlaces?.readPacket;
    const pending = cancellable
      ? NJAtlasPlaces.readPacket(url,'window.NJWaterHeritage.accept('+JSON.stringify(key)+',',signal,priority).then(decode)
      : new Promise((resolve, reject) => {
      const el = document.createElement('script');
      requests.set(key, {resolve, reject,el});el.fetchPriority=priority;
      el.onload = () => el.remove();
      el.onerror = () => {el.remove(); requests.delete(key); reject(Error('无法打开水域专题'));};
      el.src = url;
      document.head.append(el);
    });
    records.set(key, pending);
    const forget=()=>{if(records.get(key)===pending)records.delete(key)};
    if(cancellable)signal.addEventListener('abort',forget,{once:true});
    pending.then(()=>{},forget).then(()=>signal?.removeEventListener('abort',forget));
    return pending;
  }
  const lut = Array.from({length:256}, (_, i) => {
    const v=i/255; return Math.round(255*(v<=.04045?v/12.92:((v+.055)/1.055)**2.4));
  });
  async function single(T, key, priority='low',signal) {
    const {min, unit, q, rgb, ix, packet} = await getPacket(key, priority,signal);
    const g = new T.Group(), o = packet.origin;
    g.name = key === 'qinhuai' ? '秦淮河与南城墙' : key === 'dashengguan-road' ? '南京大胜关公路桥' : '玄武湖与北城墙';
    g.position.set(o[0], o[2], -o[1]);
    g.userData = {regionKey:key, origin:o.slice(), metreScale:1};
    for (const [name,first,faces,offset,vertices] of packet.parts) {
      const xyz = new Float32Array(vertices*3), colors = new Uint8Array(vertices*3);
      for (let i=0;i<vertices;i++) {
        const p=3*i, k=3*(offset+i);
        xyz[p]=min[0]+unit[0]*q[k];xyz[p+1]=min[2]+unit[2]*q[k+2];xyz[p+2]=-min[1]-unit[1]*q[k+1];
        colors[p]=lut[rgb[k]];colors[p+1]=lut[rgb[k+1]];colors[p+2]=lut[rgb[k+2]];
      }
      const index=new (vertices<65536?Uint16Array:Uint32Array)(faces*3);
      for (let j=0;j<index.length;j++) index[j]=ix[first*3+j]-offset;
      const mesh = new T.BufferGeometry();
      mesh.setAttribute('position',new T.BufferAttribute(xyz,3));mesh.setAttribute('color',new T.BufferAttribute(colors,3,true));
      mesh.setIndex(new T.BufferAttribute(index,1));mesh.computeVertexNormals();mesh.computeBoundingSphere();mesh.computeBoundingBox();
      const role=key==='dashengguan-road'?'bridge':kind(name), flat=['water','path','island','shore'].includes(role);
      const material=new T.MeshStandardMaterial({vertexColors:true,roughness:role==='water'?.45:.89,side:T.DoubleSide,flatShading:role!=='water',
        polygonOffset:flat,polygonOffsetFactor:-1,polygonOffsetUnits:-2});
      const item=new T.Mesh(mesh,material);item.name=name;item.userData={kind:role,regionKey:key,sourceGeometry:true};
      g.add(item);
    }
    return g;
  }
  const additions={xuanwu:'xuanwu-gardens',qinhuai:'qinhuai-riverfront'};
  function parts(key){
    if(!regions.has(key))throw Error('未知水域专题 '+key);
    return additions[key]?[key,additions[key]]:[key];
  }
  async function load(T, key) {
    const [main,...details]=await Promise.all(parts(key).map(part=>single(T,part)));
    for(const detail of details)for(const obj of [...detail.children])main.add(obj);
    return main;
  }
  window.NJWaterHeritage = {load,parts,loadPart:single,prioritize,accept(key,packet) {
    const job=requests.get(key);if (!job) return;requests.delete(key);
    decode(packet).then(job.resolve,job.reject);
  }, dispose(g) {
    g.traverse(item=>{if(item.geometry)item.geometry.dispose();if(item.material)item.material.dispose();});
  }};
})();
