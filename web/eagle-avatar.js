/* Adult golden eagle. Three.js axes: x right, y up, -z forward; modelling units are metres.
   Morphology: Cornell Lab, Golden Eagle identification and Golden Eagle age-ID plate.
   Geometry and the feather atlas are original, procedural and fully offline. */
(() => {
  "use strict";
  const TAU=Math.PI*2,clamp=(v,a,b)=>Math.min(b,Math.max(a,v)),mix=(a,b,t)=>a+(b-a)*t;
  const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
  const rigs=new WeakMap();
  function random(seed) {return ()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};}
  const refs=["https://www.allaboutbirds.org/guide/Golden_Eagle/id","https://info.allaboutbirds.org/hs-fs/hub/95627/file-51418229-pdf/docs/sampler_raptor_guide.pdf"];
  function featherAtlas(T) {
    const cv=document.createElement("canvas");cv.width=512;cv.height=512;
    const ctx=cv.getContext("2d"),pixels=ctx.createImageData(512,512),a=pixels.data;
    const styles=8;
    for(let k=0;k<styles;k++){
      const x0=(k%4)*128,y0=Math.floor(k/4)*256,rng=random(22013+171*k),rowNoise=Array.from({length:300},()=>rng()-.5);
      for(let j=0;j<256;j++)for(let i=0;i<128;i++){
        const u=(i+.5)/128,v=1-(j+.5)/256,x=2*u-1,side=Math.abs(x);
        const slant=(k===3?.54:k===2?.40:.29)*side*(1-.20*v),phase=clamp(v-slant,0,1);
        const barb=Math.sin(TAU*(phase*(k===3?69:93)+.48*Math.sin(8*v+2*x)+.45*rowNoise[Math.floor(phase*150)]));
        const shaft=Math.exp(-Math.pow(x/(.011+.013*(1-v)),2));
        const margin=smooth(.65,1,side),end=smooth(.73,1,v),noise=rng()-.5;
        let tone=.93+.049*barb+.014*Math.sin(phase*TAU*205)+.023*noise+.025*x-.055*side;
        if(k===0)tone+=.11*(1-v)-.13*end+.052*Math.sin((v+.095*x)*TAU*5.2)*(1-end);
        else if(k===1)tone+=.075*Math.cos(TAU*(3.1*v+.09*x))*(1-end)-.12*end+.04*margin;
        else if(k===2)tone+=.15*margin*end+.16*smooth(.89,.996,v)-.07*Math.exp(-((v-.78)**2)/.006);
        else if(k===3)tone+=.055*margin+.084*v-.060*Math.exp(-((v-.33)**2)/.018);
        else if(k===4)tone+=.085*Math.sin(TAU*(v*4.5-.07*side))-.16*smooth(.82,.98,v);
        else if(k===5)tone+=.055*margin*end-.035*v;
        else if(k===6)tone+=.045*Math.sin((v-.18*side)*TAU*4.2)-.08*end;
        else tone=.97+.03*noise+.015*barb;
        const q=4*((y0+j)*512+x0+i);
        const rachis=shaft*(k===7?.015:.105)*(1-.65*v);
        a[q]=clamp(Math.round(255*(tone+rachis)),0,255);
        a[q+1]=clamp(Math.round(255*(tone+.82*rachis-.006*end)),0,255);
        a[q+2]=clamp(Math.round(255*(tone+.54*rachis-.01*end)),0,255);a[q+3]=255;
      }
    }
    ctx.putImageData(pixels,0,0);
    const tex=new T.CanvasTexture(cv);tex.name="原创羽枝、羽轴与磨浅羽缘图集";tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;return tex;
  }
  function create(three=globalThis.THREE) {
    const T=three;
    const group=new T.Group();group.name="成年金雕 · Aquila chrysaetos";
    group.userData={species:"Aquila chrysaetos",modelUnits:"m",forwardAxis:"-Z",upAxis:"+Y",nominalWingspan:2.12,sources:refs.slice(),primaryCountPerWing:10,rectrices:12};
    const skinMat=new T.MeshStandardMaterial({vertexColors:true,map:featherAtlas(T),side:T.DoubleSide,roughness:.90,metalness:0});
    const hornMat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.57,metalness:0});
    const irisMat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.23,metalness:0});
    skinMat.name="羽被 · 方向羽枝与纵轴";hornMat.name="喙角质与趾鳞";irisMat.name="瞳孔与角膜";
    const colorCache=new Map();
    const rgb=c=>{if(!colorCache.has(c))colorCache.set(c,new T.Color(c));return colorCache.get(c)};
    const V=p=>new T.Vector3(...p),arr=v=>v.toArray();
    const bones=[],rest=[];
    function bone(name,parent,p){
      const b=new T.Bone(),idx=bones.length;b.name=name;bones.push(b);rest.push(p);
      const o=parent===null?[0,0,0]:rest[parent];b.position.set(p[0]-o[0],p[1]-o[1],p[2]-o[2]);
      (parent===null?group:bones[parent]).add(b);return idx;
    }
    const root=bone("飞行质心",null,[0,0,0]),spine=bone("胸带",root,[0,0,-.025]);
    const neck=bone("颈根",spine,[0,.022,-.174]),head=bone("颅底稳定",neck,[0,.036,-.239]);
    const tail=bone("尾综骨",spine,[0,.006,.128]);
    const wingBones={},footBones=[];
    for(const side of [-1,1]){
      const n=side===1?"右":"左",s=bone(n+"肩",spine,[side*.053,.020,-.080]);
      const e=bone(n+"肘",s,[side*.288,.026,-.010]);
      const w=bone(n+"腕",e,[side*.548,.035,-.121]);
      const h=bone(n+"掌指",w,[side*.739,.031,-.116]);
      wingBones[side]={s,e,w,h};
      footBones.push(bone(n+"跗跖",spine,[side*.047,-.043,.114]));
    }
    const tailBones=Array.from({length:12},(_,i)=>bone("尾羽 "+(i+1),tail,[(i-5.5)*.0065,.006,.139]));
    function batch(){return {p:[],c:[],uv:[],si:[],sw:[],idx:[]};}
    const feathers=batch(),bare=batch(),eyes=batch();
    function vertex(b,p,col,weights,u=.5,v=.5,tile=7,value=1){
      const id=b.p.length/3;b.p.push(...p);const cc=rgb(col);b.c.push(cc.r*value,cc.g*value,cc.b*value);
      const sx=(tile%4)*128,sy=Math.floor(tile/4)*256;
      b.uv.push((sx+2+u*124)/512,1-(sy+254-v*252)/512);
      if(typeof weights==="number"){b.si.push(weights,0,0,0);b.sw.push(1,0,0,0);}
      else {b.si.push(weights[0],weights[1],0,0);b.sw.push(1-weights[2],weights[2],0,0);}
      return id;
    }
    function quad(b,a,c,d,e,reverse=false){if(reverse)b.idx.push(a,d,c,a,e,d);else b.idx.push(a,c,d,a,d,e);}
    function weights(side,x){
      const q=wingBones[side],a=Math.abs(x);
      if(a<.125)return [spine,q.s,smooth(.035,.125,a)];
      if(a<.354)return [q.s,q.e,smooth(.226,.354,a)];
      if(a<.646)return [q.e,q.w,smooth(.466,.646,a)];
      return [q.w,q.h,smooth(.666,.862,a)];
    }
    // A convex feather vane with a light raised rachis, decurved outer margin and asymmetric flight-feather emargination.
    function vane({a,b,w,col,tile=2,joint=spine,n=[0,1,0],bend=0,curve=0,bias=.5,notch=0,steps=9,seed=1,round=false,normalDrop=0}){
      const A=V(a),D=V(b).sub(A),N=V(n).normalize(),U=D.clone().normalize(),R=N.clone().cross(U).normalize();
      if(R.lengthSq()<.5)return;
      const cols=[-1,-.42,-.055,0,.055,.42,1],phase=seed*.769,first=feathers.p.length/3;
      for(let i=0;i<=steps;i++){
        const q=.5-.5*Math.cos(Math.PI*i/steps),sw=Math.sin(Math.PI*q),wid=Math.max(.012,Math.pow(Math.max(0,sw),round?.37:.58)*(1-.10*Math.cos(Math.PI*q)));
        const p=A.clone().addScaledVector(D,q).addScaledVector(N,bend*sw-normalDrop*q*q).addScaledVector(R,curve*sw);
        for(const f of cols){
          const side=f<0?-1:1,edge=side<0?2*bias:2*(1-bias);
          let breadth=wid*edge;
          breadth*=1-notch*smooth(.57,.80,q)*(side<0?.85:.23);
          if(Math.abs(f)>.95)breadth*=1-.045*Math.max(0,Math.sin(q*37+phase))*(q>.42);
          const ridge=w*(.085*(1-f*f)+.040*Math.exp(-Math.abs(f)*20))*(.4+.6*sw);
          const pt=p.clone().addScaledVector(R,.5*w*f*breadth).addScaledVector(N,ridge);
          const j=typeof joint==="function"?joint(pt.x):joint;let shade=1+.045*(1-Math.abs(f))+.025*Math.sin(phase);
          if(tile===2||tile===5)shade+=.036*smooth(.72,1,q);
          vertex(feathers,arr(pt),col,j,(f+1)*.5,q,tile,shade);
        }
      }
      for(let i=0;i<steps;i++)for(let k=0;k<cols.length-1;k++){
        const a=first+i*cols.length+k;quad(feathers,a,a+cols.length,a+cols.length+1,a+1);
      }
    }
    function volume(b,rings,col,joint,n=28,style=7){
      const start=b.p.length/3;
      for(let j=0;j<rings.length;j++){
        const [z,cy,rx,ry,tint=col]=rings[j];
        for(let i=0;i<n;i++){
          const th=TAU*i/n,x=rx*Math.cos(th),y=cy+ry*Math.sin(th),p=[x,y,z];
          const jnt=typeof joint==="function"?joint(z):joint;
          vertex(b,p,tint,jnt,(i+.5)/n,j/(rings.length-1),style,.95+.05*Math.sin(th));
        }
      }
      for(let j=0;j<rings.length-1;j++)for(let i=0;i<n;i++){const k=(i+1)%n;quad(b,start+j*n+i,start+j*n+k,start+(j+1)*n+k,start+(j+1)*n+i);}
      for(let i=1;i<n-1;i++){b.idx.push(start,start+i+1,start+i);const l=start+(rings.length-1)*n;b.idx.push(l,l+i,l+i+1);}
    }
    function ellipsoid(b,c,size,color,joint,segments=14,lat=9){
      const start=b.p.length/3;
      for(let j=0;j<=lat;j++)for(let i=0;i<segments;i++){
        const t=j*Math.PI/lat,s=i*TAU/segments,p=[c[0]+size[0]*Math.sin(t)*Math.cos(s),c[1]+size[1]*Math.cos(t),c[2]+size[2]*Math.sin(t)*Math.sin(s)];
        vertex(b,p,color,joint,(i+.5)/segments,j/lat);
      }
      for(let j=0;j<lat;j++)for(let i=0;i<segments;i++){const k=(i+1)%segments;quad(b,start+j*segments+i,start+j*segments+k,start+(j+1)*segments+k,start+(j+1)*segments+i);}
    }
    function tube(b,path,radii,cols,joint,ns=8){
      const first=b.p.length/3;
      for(let i=0;i<path.length;i++){
        const tangent=V(path[Math.min(i+1,path.length-1)]).sub(V(path[Math.max(0,i-1)])).normalize();
        const q=Math.abs(tangent.y)<.90?V([0,1,0]):V([1,0,0]),u=tangent.clone().cross(q).normalize(),v=tangent.clone().cross(u).normalize();
        for(let j=0;j<ns;j++){const a=j*TAU/ns;const p=V(path[i]).addScaledVector(u,radii[i]*Math.cos(a)).addScaledVector(v,radii[i]*Math.sin(a));
          vertex(b,arr(p),Array.isArray(cols)?cols[i]:cols,joint,j/ns,i/(path.length-1));}
      }
      for(let i=0;i<path.length-1;i++)for(let k=0;k<ns;k++){const j=(k+1)%ns;quad(b,first+i*ns+k,first+i*ns+j,first+(i+1)*ns+j,first+(i+1)*ns+k);}
    }
    const body=[[-.252,.025,.026,.029],[-.220,.022,.058,.055],[-.164,.010,.081,.081],[-.095,-.003,.093,.094],[-.020,-.007,.100,.100],
      [.055,-.001,.091,.082],[.119,.008,.072,.060],[.170,.010,.054,.045],[.219,.009,.018,.020]];
    const bodyWeight=z=>z<-.235?neck:z<-.165?[neck,spine,smooth(-.235,-.165,z)]:spine;
    volume(feathers,body,"#4a3a30",bodyWeight,36,5);
    function radiusAt(rings,z){
      let k=1;while(k<rings.length-1&&z>rings[k][0])k++;const a=rings[k-1],b=rings[k],t=clamp((z-a[0])/(b[0]-a[0]),0,1);
      return [mix(a[1],b[1],t),mix(a[2],b[2],t),mix(a[3],b[3],t)];
    }
    function surface(rings,z,theta,gap=0){
      const [y,rx,ry]=radiusAt(rings,z),c=Math.cos(theta),s=Math.sin(theta);
      return [(rx+gap)*c,y+(ry+gap)*s,z];
    }
    const bodyTones=["#574336","#5e4939","#584537","#634d3c","#574336","#664f3e","#5b4638"];
    const nape=["#91714e","#a48258","#92734f","#aa895d","#9d7d54","#947550","#ac8a5f"];
    const rr=random(5789);
    // Work tail-to-head: contour scales are fully modelled and overlap in the direction of feather growth.
    for(let row=8;row>=0;row--){
      const z=-.155+row*.0375,N=row>=6?16:21;
      for(let i=0;i<N;i++){
        const a=(i+(row%2)*.5)*TAU/N+(rr()-.5)*.045,front=z+(rr()-.5)*.009;
        const top=Math.sin(a)>.40,ft=front+(top?.068:.052)+rr()*.011,sz=top?.038:.032;
        if(ft>.218)continue;
        vane({a:surface(body,front,a,.001),b:surface(body,ft,a+.026*Math.sin(a),.0034),w:sz,col:bodyTones[(i*2+row)%7],
          n:[Math.cos(a),Math.sin(a),.12],bend:.0024,bias:.51,tile:top?2:5,steps:5,joint:bodyWeight((front+ft)*.5),round:true,seed:i+row*5});
      }
    }
    const skull=[[-.315,.030,.015,.017],[-.301,.035,.038,.032],[-.275,.040,.048,.045],[-.251,.042,.050,.047],
      [-.223,.037,.050,.044],[-.202,.032,.041,.038],[-.185,.025,.031,.032]];
    volume(feathers,skull,"#67503b",head,30,3);
    for(let row=4;row>=0;row--)for(let i=0;i<13;i++){
      const theta=(i+.4*(row%2))*Math.PI/12+.075,front=-.275+row*.020;
      const a=surface(skull,front,theta,.0007),end=front+.040+rr()*.01,wrap=end<=-.201?skull:body;
      let b=surface(wrap,end,theta,.0027);b[1]+=.002;
      const tone=front<-.246?["#735a41","#816447","#795e43"][(i+row)%3]:nape[(i*3+row*2)%7];
      vane({a,b,w:.012+rr()*.004,n:[Math.cos(theta),Math.sin(theta),.15],bend:.0007,col:tone,tile:3,steps:7,
        joint:end<-.21?head:[head,neck,.55],bias:.50,seed:i+row*13});
    }
    // The deep maxilla bends down independently of the shorter mandible; a yellow cere surrounds the slit nares.
    volume(bare,[[-.372,-.013,.002,.004],[-.370,-.005,.005,.011],[-.367,.005,.008,.014,"#394047"],
      [-.361,.016,.011,.015,"#50535a"],[-.351,.025,.014,.015,"#71747b"],[-.338,.032,.019,.016,"#8e9190"],
      [-.321,.034,.023,.018,"#a39d82"],[-.306,.032,.023,.017,"#b9a35e"]],"#373a3b",head,20);
    volume(bare,[[-.356,.008,.005,.003],[-.341,.010,.015,.006],[-.316,.013,.022,.009],[-.301,.017,.022,.011]],"#7b7356",head,18);
    volume(bare,[[-.342,.031,.016,.009],[-.331,.036,.021,.013],[-.316,.036,.025,.017],[-.304,.030,.024,.015]],"#aa9557",head,18);
    for(const side of [-1,1]){
      ellipsoid(bare,[side*.0211,.040,-.332],[.0027,.0035,.0061],"#514b36",head,12,7);
      ellipsoid(bare,[side*.046,.044,-.279],[.0058,.012,.0147],"#5c4e31",head);
      ellipsoid(eyes,[side*.0504,.045,-.280],[.0039,.0089,.0108],"#b88e41",head,18,10);
      ellipsoid(eyes,[side*.0532,.0457,-.2811],[.0021,.0058,.0062],"#221f19",head,15,10);
      ellipsoid(eyes,[side*.0547,.0486,-.2834],[.00085,.0013,.00135],"#ebdbc0",head,9,6);
      tube(feathers,[[side*.044,.047,-.300],[side*.051,.055,-.287],[side*.051,.059,-.274],[side*.044,.056,-.258]],
        [.0035,.005,.006,.0045],["#756043","#7c6544","#8b7350","#755b40"],head,9);
      tube(bare,[[side*.016,.016,-.356],[side*.019,.019,-.341],[side*.024,.020,-.322],[side*.031,.024,-.308]],
        [.0007,.0011,.0014,.0004],"#534c39",head,6);
      for(let i=0;i<5;i++)vane({a:[side*.041,.028-i*.003,-.277],b:[side*.052,.024-i*.004,-.234+i*.003],
        w:.010,n:[side,.13,0],col:["#72563a","#805f40","#6b513b"][i%3],tile:3,steps:5,joint:head});
    }
    for(let i=0;i<12;i++){
      const f=(i-5.5)/5.5,abs=Math.abs(f),start=[f*.038,.014-abs*.004,.124+abs*.009];
      vane({a:start,b:[f*.143,-.015-abs*.009,.439-.040*Math.pow(abs,1.7)],w:.048-abs*.007,
        col:["#715c47","#665442","#735d49","#675443"][i%4],tile:4,joint:tailBones[i],bend:.008,curve:-f*.005,
        bias:.5+.13*f,notch:.04,steps:17,round:true,seed:i+3});
    }
    for(const side of [-1,1]){
      const w=wingBones[side],j=x=>weights(side,x),P=(x,y,z)=>[side*x,y,z];
      const prim=["#584a3f","#5e5044","#57483d","#594a42","#51443b","#53463e","#51443d","#4c423b","#493f38","#50443b"];
      const cover=["#63513e","#715b43","#624e3b","#7c674e","#6a543f","#66513d","#715943"];
      // The shoulder has a narrow attachment, broad secondaries; the underside of the arm has a convex section.
      const stations=[[.046,-.132,.130,.022,.047],[.115,-.146,.172,.030,.045],[.230,-.134,.205,.036,.039],
        [.335,-.133,.218,.038,.030],[.448,-.148,.218,.038,.024],[.548,-.158,.206,.037,.020],
        [.660,-.154,.175,.034,.015],[.743,-.145,.115,.029,.012],[.826,-.132,.053,.020,.007]];
      const start=feathers.p.length/3,ns=20;
      for(let i=0;i<stations.length;i++){
        const [x,lead,fullTrail,cy,thick]=stations[i],trail=mix(lead,fullTrail,.69);
        for(let k=0;k<ns;k++){
          const a=TAU*k/ns,z=mix(lead,trail,(1-Math.cos(a))/2),y=cy+thick*Math.sin(a)-.008*((z-lead)/(trail-lead));
          vertex(feathers,P(x,y,z),Math.sin(a)>.0?"#574534":"#514138",j(x),k/ns,i/(stations.length-1),5);
        }
      }
      for(let i=0;i<stations.length-1;i++)for(let k=0;k<ns;k++){const l=(k+1)%ns;quad(feathers,start+i*ns+k,start+i*ns+l,start+(i+1)*ns+l,start+(i+1)*ns+k,side<0);}
      const tips=[[.700,.014,.224],[.761,.013,.218],[.828,.015,.206],[.898,.016,.188],[.962,.018,.158],
                  [1.005,.021,.109],[1.039,.026,.055],[1.061,.029,-.008],[1.047,.034,-.077],[1.014,.037,-.135]];
      for(let i=9;i>=0;i--){
        const f=i/9,tip=tips[i];
        vane({a:P(.505+.204*f,.035+.003*f,-.055-.080*f),b:P(...tip),w:.080-.016*f,
          col:prim[i],tile:0,joint:j,bend:.010+.004*f,curve:side*(.011-.004*f),bias:side>0?.61:.39,
          notch:i>=4?.53:.12,steps:18,round:i<4,seed:9+i});
      }
      for(let i=0;i<16;i++){
        const f=i/15,x=.095+f*.445;
        vane({a:P(x,.043-.004*f,-.046-.061*f),b:P(x+.075+.072*f,.014+.001*f,.150+.075*Math.sin(f*1.90)),
          w:.072-.009*f,col:["#6e5b49","#655342","#76634f","#695746"][i%4],tile:1,joint:j,bend:.009,
          bias:side>0?.55:.45,steps:13,round:true,seed:27+i});
      }
      // Hand coverts continue across the base of the primaries and meet the arm rows in front of the long flight feathers.
      for(let row=0;row<3;row++){
        const count=[12,14,15][row];
        for(let i=0;i<count;i++){
          const f=i/(count-1),x=.075+f*(.51+.035*row),dy=.047+.009*Math.sin(f*Math.PI);
          const lead=-.074-.027*f-row*.010,trailing=.148-.058*row+.020*Math.sin(f*2.8);
          vane({a:P(x,dy-.010+row*.001,lead),b:P(x+.052+.039*f,dy-.010-row*.0006,trailing-.023*f),w:.067-.006*row,
            col:cover[(i+row*3)%7],tile:2,joint:j,bend:.004,steps:8,round:true,bias:side>0?.54:.46,seed:54+i+row*6});
        }
      }
      // Small, tightly overlapping marginal coverts wrap around the muscular leading edge.
      for(let row=0;row<2;row++)for(let i=0;i<25;i++){
        const f=i/24,x=.078+f*.602,lead=-.122-.025*f;
        vane({a:P(x,.044+.016*(1-f),lead+.015*row),b:P(x+.03+.033*f,.054+.018*(1-f),lead+.072+.034*row),
          w:.039+.005*row,col:cover[(i+row)%7],tile:2,joint:j,bend:.0035,steps:6,round:true,seed:211+row+i});
      }
      for(let i=0;i<9;i++){
        const f=i/8;
        vane({a:P(.505+.165*f,.054+.001*f,-.112-.024*f),b:P(.658+.179*f,.046-.002*f,.105-.196*f),w:.055,
          col:cover[(i+2)%7],tile:2,joint:j,bend:.009,steps:9,round:true,seed:43+i});
      }
      for(let i=0;i<4;i++){
        const f=i/3;
        vane({a:P(.492+.025*f,.062,-.120),b:P(.636+.039*f,.055,-.129-.021*f),w:.025-.003*f,
          col:prim[7-i],tile:0,joint:j,bend:.006,steps:9,bias:.58,seed:77+i});
      }
      // Scapulars sweep onto the arm; underwing coverts break up the leading edge in banks and on the upstroke.
      for(let i=0;i<9;i++){
        const f=i/8;
        vane({a:P(.046+.033*f,.067+.013*f,-.131+.035*f),b:P(.112+.151*f,.058-.022*f,.099+.052*f),w:.045,
          col:cover[i%7],tile:2,joint:j,bend:.008,steps:8,round:true,seed:130+i});
      }
      for(let i=0;i<18;i++){
        const f=i/17;
        vane({a:P(.083+.540*f,.002+f*.016,-.094-.032*f),b:P(.133+.548*f,-.013+.018*f,.117-.075*f),
          w:.062,col:["#554333","#604b38","#624f3d","#5a4735"][i%4],tile:6,joint:j,n:[0,-1,0],bend:.006,steps:7,round:true,seed:i+32});
      }
      // A feathered tarsus and four flexed toes tuck against the belly in flight.
      const foot=footBones[side===1?1:0],sx=side;
      tube(feathers,[P(.045,-.049,.094),P(.049,-.065,.122),P(.050,-.061,.153)], [.020,.018,.011],["#584333","#6c5340","#716045"],foot,12);
      tube(bare,[P(.050,-.061,.151),P(.052,-.069,.164),P(.052,-.072,.173)],[.0085,.008,.0068],["#bc984d","#b28f47","#c29b4c"],foot,10);
      for(let t=0;t<4;t++){
        const k=t===3?0:t-1,base=.052+k*.0052,back=t===3,s=back?-.8:1.0,z0=back?.161:.169;
        const path=[P(base,-.070,z0),P(base+k*.004,-.075,z0+.011*s),P(base+k*.005,-.077,z0+.024*s),P(base+k*.004,-.073,z0+.031*s)];
        tube(bare,path,[.0045,.0042,.0036,.0029],["#c2a04e","#ad8b47","#c5a056","#9e8042"],foot,9);
        tube(bare,[path[3],P(base+k*.004,-.067,z0+.033*s),P(base+k*.003,-.061,z0+.031*s),P(base+k*.003,-.057,z0+.026*s)],
          [.0031,.0025,.0017,.0003],["#554d3d","#464239","#37352f","#2b2b28"],foot,8);
      }
    }
    group.updateMatrixWorld(true);
    const skel=new T.Skeleton(bones);
    function finish(src,mat,name){
      const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(src.p,3));g.setAttribute("color",new T.Float32BufferAttribute(src.c,3));
      g.setAttribute("uv",new T.Float32BufferAttribute(src.uv,2));g.setAttribute("skinIndex",new T.Uint16BufferAttribute(src.si,4));g.setAttribute("skinWeight",new T.Float32BufferAttribute(src.sw,4));
      g.setIndex(src.idx);g.computeVertexNormals();g.computeBoundingSphere();
      const m=new T.SkinnedMesh(g,mat);m.name=name;m.bind(skel);m.frustumCulled=false;group.add(m);return m;
    }
    finish(feathers,skinMat,"羽被 · 飞羽、覆羽、肩背与金色披针颈羽");finish(bare,hornMat,"蜡膜、钩喙、收拢的跗趾与角质爪");finish(eyes,irisMat,"眼眶、虹膜与角膜高光");
    rigs.set(group,{T,bones,spine,neck,head,tail,wingBones,tailBones,footBones,turn:0,lift:0,work:0,last:NaN});
    animate(group,{time:0,dt:0,turn:0,lift:0,speed:40,flap:0});
    return group;
  }
  function animate(group,state={}){
    const r=rigs.get(group);if(!r)return;
    const t=Number.isFinite(state.time)?state.time:0,dt=clamp(Number.isFinite(state.dt)?state.dt:1/60,0,.1);
    const turn=clamp(state.turn||0,-1,1),lift=clamp(state.lift||0,-1,1),speed=clamp(state.speed||0,0,1000);
    const pace=smooth(12,52,speed),burst=smooth(.14,.67,Math.sin(.73*t+.39*Math.sin(t*.23)));
    const explicit=Number.isFinite(state.flap),target=explicit?clamp(state.flap,0,1):clamp(.06+(1-.85*pace)*(.32+.56*burst)+.53*Math.max(lift,0),0,1);
    const jump=dt===0||!Number.isFinite(r.last)||Math.abs(t-r.last)>.75;
    const relax=jump?1:1-Math.exp(-dt*5.8);r.turn=mix(r.turn,turn,relax);r.lift=mix(r.lift,lift,relax);
    r.work=mix(r.work,target,explicit?1:relax);r.last=t;
    const work=r.work,bank=r.turn,up=r.lift,ph=t*TAU*1.62+.38*Math.sin(t*.85),beat=Math.sin(ph),lead=Math.cos(ph);
    const recovering=.5+.5*lead,wind=Math.sin(.88*t)*.011+Math.sin(1.65*t+.83)*.0045;
    const b=r.bones;
    b[r.spine].position.y=.006*work*Math.sin(ph-.85);b[r.spine].rotation.set(.075*up+.015*work*Math.cos(ph),-.025*bank,-.102*bank+wind*.22,"YXZ");
    b[r.neck].rotation.set(-.045*up-.014*work*Math.cos(ph),.052*bank,.063*bank,"YXZ");
    b[r.head].rotation.set(-.024*up+.014*Math.sin(t*.56),.035*bank+.032*Math.sin(.42*t+.3),.042*bank,"YXZ");
    for(const sx of [-1,1]){
      const w=r.wingBones[sx],a=sx*bank,drift=wind*(.82+.15*sx);
      b[w.s].rotation.set(.018*up+.035*a,-sx*(.015+.036*work*recovering),sx*(.102+drift+work*.51*beat-.09*a),"ZYX");
      b[w.e].rotation.set(.035*work*Math.sin(ph-.54),-sx*(.025+work*.12*recovering),sx*(-.043+work*.23*Math.sin(ph-.61)-.062*a),"ZYX");
      b[w.w].rotation.set(.046*up+.085*work*Math.cos(ph-.75),-sx*(.016+work*.19*recovering),sx*(.012+work*.24*Math.sin(ph-1.02)+.028*a),"ZYX");
      b[w.h].rotation.set(.05*work*Math.cos(ph-1.13),sx*(.011-.065*work*recovering),sx*(.018+.13*work*Math.sin(ph-1.42)+.016*a),"ZYX");
    }
    const fan=.13*Math.max(up,0)+.12*Math.abs(bank)+.050*(1-pace)-.075*pace;
    b[r.tail].rotation.set(-.13*up+.025*work*Math.sin(ph-.87),.105*bank,.06*bank,"YXZ");
    r.tailBones.forEach((k,i)=>{const f=(i-5.5)/5.5;b[k].rotation.y=f*fan;b[k].rotation.x=.016*f*bank;});
    r.footBones.forEach((k,i)=>b[k].rotation.x=-.045-.07*up+.020*work*Math.cos(ph+i*.35));
  }
  function dispose(group){
    const rig=rigs.get(group);if(!rig)return;let skeleton;
    group.traverse(o=>{if(o.isSkinnedMesh){skeleton=o.skeleton;o.geometry.dispose();o.material.map?.dispose();o.material.dispose();}});
    skeleton?.dispose();rigs.delete(group);
  }
  globalThis.NJEagle={create,animate,dispose,sources:refs};
})();
