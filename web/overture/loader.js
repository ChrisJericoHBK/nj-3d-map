/* Offline loader for this atlas' glTF 2.0 tiles. All URLs resolve relative
   to this script; the atlas and its tile geometry can be opened on file://. */
(() => {
  'use strict';
  const atlas = window.NJ_OVERTURE;
  const tileRoot = new URL('../../data/basemap_detail/tiles/', document.currentScript.src);
  const pending = new Map();

  async function decode(THREE, key, text) {
    const compressed = Uint8Array.from(atob(text), c => c.charCodeAt(0));
    const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip'));
    const buffer = await new Response(stream).arrayBuffer();
    const header = new DataView(buffer);
    if (header.getUint32(0,true)!==0x46546c67 || header.getUint32(8,true)!==buffer.byteLength) {
      throw new Error('Invalid glTF tile '+key);
    }
    const jsonSize = header.getUint32(12,true);
    const gltf = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,jsonSize)));
    const bin = 28+jsonSize;
    function attribute(id) {
      const a=gltf.accessors[id], v=gltf.bufferViews[a.bufferView];
      const count=a.type==='VEC3'?3:1;
      const Typed=a.componentType===5126?Float32Array:a.componentType===5125?Uint32Array:Uint16Array;
      return new THREE.BufferAttribute(new Typed(buffer,bin+(v.byteOffset||0)+(a.byteOffset||0),a.count*count),count);
    }
    const group = new THREE.Group();
    group.name='补充建筑 '+key;
    for (const node of gltf.nodes) {
      const primitive=gltf.meshes[node.mesh].primitives[0];
      const geometry=new THREE.BufferGeometry();
      geometry.setAttribute('position',attribute(primitive.attributes.POSITION));
      geometry.setIndex(attribute(primitive.indices));
      geometry.computeVertexNormals();
      geometry.computeBoundingSphere();
      const pbr=gltf.materials[primitive.material].pbrMetallicRoughness;
      const color=new THREE.Color().setRGB(...pbr.baseColorFactor.slice(0,3));
      // Each mesh owns its material so the streaming viewer can evict a tile safely.
      const material=new THREE.MeshStandardMaterial({color,roughness:.9,metalness:0,flatShading:true});
      const mesh=new THREE.Mesh(geometry,material);
      mesh.name=node.name;
      mesh.position.fromArray(node.translation);
      mesh.userData=node.extras;
      group.add(mesh);
    }
    return group;
  }

  atlas.accept=(key, data) => {
    const entry=pending.get(key);
    if (entry) decode(entry.three,key,data).then(entry.resolve,entry.reject);
  };
  atlas.load=(THREE,key) => {
    if (!Object.prototype.hasOwnProperty.call(atlas.tiles,key)) {
      return Promise.reject(new Error('Unknown footprint tile '+key));
    }
    const previous=pending.get(key);
    if (previous) return previous.promise;
    const tag=document.createElement('script');
    let resolve,reject;
    const promise=new Promise((yes,no)=>{resolve=yes;reject=no;}).finally(()=>{
      tag.remove();pending.delete(key);
    });
    pending.set(key,{three:THREE,promise,resolve,reject});
    tag.src=new URL(key+'.js',tileRoot).href;
    tag.onerror=()=>reject(new Error('Cannot open footprint tile '+key));
    document.head.appendChild(tag);
    return promise;
  };
})();
