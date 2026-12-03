/* Original adult Eurasian wild boar, metres, +Y up, -Z forward.
   A web-ready static surface and named articulated joints also support asset export. */
(() => {
  'use strict';
  const tau=Math.PI*2, clamp=(v,a,b)=>Math.max(a,Math.min(b,v)), lerp=(a,b,t)=>a+(b-a)*t;
  const smooth=(a,b,x)=>{const v=clamp((x-a)/(b-a),0,1);return v*v*(3-2*v)};
  const frac=x=>x-Math.floor(x),mixPhase=(a,b,t)=>a+(((b-a+1.5)%1)-.5)*t;
  const rigs=new WeakMap();
  // Bounding contact patch in the ankle's horizontal frame, in metres. It
  // encloses both hoof digits including their toe tips and rear dewclaws.
  const padX=.045, toeZ=-.061, heelZ=.047, soleDepth=.018;
  function rng(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}}

  function coatMap(T,head){
    const c=document.createElement('canvas');c.width=768;c.height=384;
    const ctx=c.getContext('2d'),rand=rng(head?4181:60183),w=c.width,h=c.height;
    const pixels=ctx.createImageData(w,h);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const a=(1-y/h)*tau,u=x/w,side=Math.sin(a),br=3*Math.cos(a*2-.3)+2*Math.sin(u*13+a*1.7)+1.8*Math.cos(u*20-a);
      const dorsal=clamp(side,0,1),shield=Math.exp(-((u-.27)**2)/.053);
      const muzzle=head?(1-smooth(.1,.58,u))*8:0;
      const k=4*(x+y*w),grain=(rand()-.5)*11;
      pixels.data[k]=84+10*dorsal+7*shield+br+grain-muzzle;
      pixels.data[k+1]=70+10*dorsal+6*shield+br+grain-muzzle;
      pixels.data[k+2]=58+9*dorsal+5*shield+br+grain-muzzle*.65;
      pixels.data[k+3]=255;
    }
    ctx.putImageData(pixels,0,0);ctx.lineCap='round';
    const shades=['61,52,46','78,67,54','101,89,71','128,114,92','151,137,111','178,161,132'];
    for(let i=0;i<38500;i++){
      const x=rand()*w,y=rand()*h,a=(1-y/h)*tau;
      const long=(head?4:5)+(head?9:13)*rand(),v=long*(.12+.80*Math.cos(a))+(rand()-.5)*3;
      const value=rand(),ix=value<.22?0:value<.40?1:value<.63?2:value<.85?3:value<.97?4:5;
      ctx.lineWidth=.42+rand()*.64;ctx.strokeStyle='rgba('+shades[ix]+','+(.28+rand()*.40)+')';
      const draw=y0=>{ctx.beginPath();ctx.moveTo(x,y0);ctx.quadraticCurveTo(x+long*.57,y0+v*.31,x+long,y0+v);ctx.stroke()};
      draw(y);if(y<16)draw(y+h);else if(y>h-16)draw(y-h);
    }
    const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.wrapT=T.RepeatWrapping;map.anisotropy=4;map.name=head?'吻颊短毛与护毛纹理':'躯干顺毛方向与双色针毛纹理';
    return map;
  }

  function create(Three=window.THREE){
    const T=Three;if(!T)throw Error('THREE 未就绪');
    const root=new T.Group(),rand=rng(89329);
    function pivot(parent,name,x=0,y=0,z=0){const p=new T.Group();p.position.set(x,y,z);p.name=name;parent.add(p);return p}
    root.name='欧亚野猪 · 成年雄猪';root.userData.realScaleMetres=true;root.userData.forwardAxis='-Z';
    const torso=pivot(root,'躯干与重心'),head=pivot(torso,'颈椎与头部',0,.685,-.365);
    const textures=[coatMap(T,false),coatMap(T,true)],mats={
      hide:new T.MeshStandardMaterial({map:textures[0],vertexColors:true,roughness:.94,side:T.DoubleSide}),
      face:new T.MeshStandardMaterial({map:textures[1],vertexColors:true,roughness:.92,side:T.DoubleSide}),
      fur:new T.MeshStandardMaterial({vertexColors:true,roughness:.98,side:T.DoubleSide}),
      skin:new T.MeshStandardMaterial({vertexColors:true,roughness:.64,side:T.DoubleSide}),
      eye:new T.MeshStandardMaterial({vertexColors:true,roughness:.12,metalness:.02,side:T.DoubleSide}),
      horn:new T.MeshStandardMaterial({vertexColors:true,roughness:.51,side:T.DoubleSide})
    };
    const titles={hide:'皮毛',face:'短毛',fur:'针毛与软组织',skin:'鼻盘耳廓',eye:'眼球与角膜',horn:'蹄甲与獠牙'};
    for(const id in mats)mats[id].name='野猪 · '+titles[id];
    const records=new Map(),colCache=new Map();
    function part(parent,mat){
      let parts=records.get(parent);if(!parts){parts=new Map();records.set(parent,parts)}
      let v=parts.get(mat);if(!v){v={p:[],c:[],uv:[],f:[],mat};parts.set(mat,v)}return v;
    }
    function col(h){if(!colCache.has(h))colCache.set(h,new T.Color(h));return colCache.get(h)}
    function point(b,p,h,shade=1,u=0,v=0){
      const i=b.p.length/3,c=typeof h==='string'?col(h):h;b.p.push(...p);b.c.push(c.r*shade,c.g*shade,c.b*shade);b.uv.push(u,v);return i;
    }
    function quad(b,a,c,d,e){b.f.push(a,c,d,a,d,e)}
    function tube(b,pts,rs,colour,n=8){
      const coated=b.mat==='hide',ring=coated?n+1:n;
      const start=b.p.length/3,D=new T.Vector3(),A=new T.Vector3(),B=new T.Vector3(),prior=new T.Vector3();
      for(let k=0;k<pts.length;k++){
        const p=pts[k],p0=pts[Math.max(0,k-1)],p1=pts[Math.min(pts.length-1,k+1)];D.set(p1[0]-p0[0],p1[1]-p0[1],p1[2]-p0[2]).normalize();
        if(k===0){A.set(Math.abs(D.x)>.80?0:1,Math.abs(D.x)>.80?1:0,0);A.addScaledVector(D,-A.dot(D)).normalize();}
        else {A.copy(prior).addScaledVector(D,-prior.dot(D)).normalize();}
        prior.copy(A);B.crossVectors(D,A);const r=rs[k],rx=Array.isArray(r)?r[0]:r,ry=Array.isArray(r)?r[1]:r;
        for(let j=0;j<ring;j++){const a=j*tau/n,x=rx*Math.cos(a),y=ry*Math.sin(a);
          point(b,[p[0]+A.x*x+B.x*y,p[1]+A.y*x+B.y*y,p[2]+A.z*x+B.z*y],Array.isArray(colour)?colour[k]:colour,.97+.03*Math.cos(a),.24+.55*k/(pts.length-1),j/n);}
      }
      for(let k=0;k<pts.length-1;k++)for(let i=0;i<n;i++){const a=start+k*ring+i,b1=start+k*ring+(coated?i+1:(i+1)%n);quad(b,a,b1,b1+ring,a+ring)}
      for(let i=1;i<n-1;i++){b.f.push(start,start+i+1,start+i);const k=start+(pts.length-1)*ring;b.f.push(k,k+i,k+i+1)}
    }
    function ell(b,center,r,h,n=16,m=10){
      const base=b.p.length/3;
      for(let j=0;j<=m;j++){const a=Math.PI*(j/m-.5);
        for(let i=0;i<n;i++){const a2=tau*i/n;point(b,[center[0]+r[0]*Math.cos(a)*Math.cos(a2),center[1]+r[1]*Math.sin(a),center[2]+r[2]*Math.cos(a)*Math.sin(a2)],h);}}
      for(let j=0;j<m;j++)for(let i=0;i<n;i++){const k=base+j*n+i,l=base+j*n+(i+1)%n;quad(b,k,k+n,l+n,l)}
    }
    // Axial vertices describe top, belly, maximum width and the height of the
    // widest part. They explicitly define the withers, belly tuck and hindquarters.
    const bodyRows=[
      [-.57,.795,.491,.088,.630],[-.49,.867,.414,.165,.655],[-.40,.949,.351,.221,.649],
      [-.30,.984,.319,.252,.645],[-.16,.963,.313,.276,.634],[.01,.904,.327,.286,.621],
      [.18,.851,.351,.275,.601],[.32,.820,.379,.251,.601],[.46,.825,.385,.244,.607],
      [.57,.819,.393,.229,.616],[.68,.785,.440,.188,.632],[.75,.719,.514,.116,.632],[.785,.676,.583,.043,.640]];
    const headRows=[
      [-.647,-.140,-.256,.062,-.197],[-.596,-.127,-.264,.087,-.192],[-.526,-.112,-.270,.100,-.183],
      [-.448,-.076,-.259,.112,-.160],[-.365,-.008,-.224,.125,-.125],[-.283,.071,-.179,.143,-.066],
      [-.202,.130,-.168,.160,-.029],[-.110,.178,-.184,.180,-.007],[-.020,.170,-.181,.190,-.010],
      [.079,.122,-.150,.154,-.002],[.135,.074,-.091,.094,-.002]];
    function profile(R,z){
      let i=0;while(i<R.length-2&&R[i+1][0]<z)i++;
      const a=R[i],b=R[i+1],previous=R[Math.max(i-1,0)],next=R[Math.min(i+2,R.length-1)];
      const len=b[0]-a[0],u=clamp((z-a[0])/len,0,1),u2=u*u,u3=u2*u,values=[];
      for(let k=1;k<5;k++)values.push((2*u3-3*u2+1)*a[k]+(u3-2*u2+u)*len*(b[k]-previous[k])/(b[0]-previous[0])+
         (-2*u3+3*u2)*b[k]+(u3-u2)*len*(next[k]-a[k])/(next[0]-a[0]));
      return values;
    }
    function surface(R,z,theta){
      const [top,low,w,peak]=profile(R,z),sn=Math.sin(theta),cs=Math.cos(theta);
      const y=peak+(sn>0?top-peak:peak-low)*Math.sign(sn)*Math.pow(Math.abs(sn),.96);
      let x=w*Math.sign(cs)*Math.pow(Math.abs(cs),.90);
      if(R===bodyRows){
        const shield=Math.exp(-(((z+.31)/.225)**2))*Math.exp(-(((sn+.05)/.55)**2));
        const haunch=Math.exp(-(((z-.50)/.15)**2))*Math.exp(-(((sn+.18)/.52)**2));
        x*=1+.065*shield+.037*haunch;
      }
      return [x,y,z];
    }
    function loft(R,parent,tag,n,m){
      const b=part(parent,tag),off=b.p.length/3;
      for(let i=0;i<=n;i++){
        const u=i/n,z=lerp(R[0][0],R[R.length-1][0],u);
        for(let j=0;j<=m;j++){
          const v=j/m,a=tau*v,sn=Math.sin(a);
          const shade=(tag==='hide'?.72+.25*(sn+1)/2:.79+.18*(sn+1)/2)*(.98+.03*Math.sin(6*a+9*u));
          point(b,surface(R,z,a),'#ffffff',shade,u,v);
        }
      }
      for(let i=0;i<n;i++)for(let j=0;j<m;j++){const k=off+i*(m+1)+j;quad(b,k,k+1,k+m+2,k+m+1)}
      for(let j=1;j<m-1;j++){b.f.push(off,off+j+1,off+j);const v=off+n*(m+1);b.f.push(v,v+j,v+j+1)}
    }
    loft(bodyRows,torso,'hide',57,40);loft(headRows,head,'face',41,36);
    function hair(b,p,d,w,side,base,tip){
      const idx=b.p.length/3;
      point(b,[p[0]-side[0]*w,p[1]-side[1]*w,p[2]-side[2]*w],base,.81);
      point(b,[p[0]+side[0]*w,p[1]+side[1]*w,p[2]+side[2]*w],base,.95);
      point(b,[p[0]+d[0]*.51,p[1]+d[1]*.49+w*.5,p[2]+d[2]*.46],tip,.87);
      point(b,[p[0]+d[0],p[1]+d[1],p[2]+d[2]],tip);
      b.f.push(idx,idx+1,idx+2,idx,idx+2,idx+3,idx+1,idx+3,idx+2);
    }
    const straw=['#71614c','#7e6f5a','#97856d','#a18f74','#50483c','#b09e80','#5d5446'];
    const brown=['#5b4e40','#615448','#4c4439','#756650'];
    const randomOf=a=>a[Math.floor(rand()*a.length)];
    function brush(R,parent,n,mane){
      const b=part(parent,'fur');
      for(let j=0;j<n;j++){
        const facial=R===headRows,z=mane?lerp(facial?-.32:-.49,facial?.099:.42,rand()):lerp(R[0][0]+.014,R[R.length-1][0]-.02,rand());
        const a=mane?Math.PI*.5+(rand()-.5)*(facial?.74:.77):tau*rand(),sn=Math.sin(a),cs=Math.cos(a);
        if(!mane&&facial&&z<-.46&&rand()<.78)continue;
        const p=surface(R,z,a),ridge=mane?Math.exp(-(((z+(facial?.11:.25))/(facial?.24:.40))**2)):0;
        const len=(mane?(facial?.029:.044)+(.034+ridge*.062)*rand():(facial?.014:.019)+rand()*.032);
        const dir=[cs*len*(mane?.52:.28),len*(mane?(.53+.19*rand()):(.21*sn-.20*Math.abs(cs))),len*(mane?(.66+.24*rand()):.94)];
        hair(b,p,dir,mane?.0018+rand()*.0021:.0012+rand()*.0018,[mane?1:sn,mane?0:-cs,0],randomOf(brown),randomOf(straw));
      }
    }
    brush(bodyRows,torso,3000,false);brush(bodyRows,torso,1250,true);brush(headRows,head,800,false);brush(headRows,head,280,true);
    const chinRows=[[-.632,-.216,-.247,.031,-.233],[-.59,-.223,-.273,.064,-.249],
      [-.52,-.215,-.281,.090,-.250],[-.42,-.186,-.269,.102,-.233],[-.32,-.134,-.235,.116,-.195],
      [-.22,-.107,-.195,.126,-.154],[-.14,-.079,-.157,.111,-.124]];
    loft(chinRows,head,'face',26,25);
    // Rounded soft triangular nose, an elliptical rostral disk and recessed,
    // directed nostril openings. The snout rises slightly at its dorsal edge.
    const nose=pivot(head,'鼻盘呼吸',0,-.194,-.635),skin=part(nose,'skin');
    const outline=[],sides=34;
    for(let j=0;j<sides;j++){const a=tau*j/sides,c=Math.cos(a),s=Math.sin(a);
      outline.push([.090*Math.sign(c)*Math.pow(Math.abs(c),.84)*(1+.045*s),.063*Math.sign(s)*Math.pow(Math.abs(s),.91)]);}
    const nb=skin.p.length/3;
    for(const [z,sc] of [[.028,.68],[.004,.98],[-.018,1],[-.028,.87]]){
      for(let j=0;j<sides;j++){const [x,y]=outline[j];point(skin,[x*sc,y*sc,z-.14*y*sc],z<-.020?'#695c57':'#75625b',.93+.08*Math.max(0,y/.065));}
    }
    for(let k=0;k<3;k++)for(let j=0;j<sides;j++){const a=nb+k*sides+j,b=nb+k*sides+(j+1)%sides;quad(skin,a,b,b+sides,a+sides)}
    const contour=outline.map(([x,y])=>new T.Vector2(x*.87,y*.87)),holes=[-1,1].map(s=>Array.from({length:16},(_,i)=>{
      const a=i*tau/16;return new T.Vector2(s*.041+.017*Math.cos(a),.010+.010*Math.sin(a)+s*.003*Math.cos(a));}));
    const faceIds=[...contour,...holes.flat()].map(p=>point(skin,[p.x,p.y,-.028-p.y*.14],'#6f5d57'));
    for(const f of T.ShapeUtils.triangulateShape(contour,holes))skin.f.push(...f.map(i=>faceIds[i]));
    for(const [k,h] of holes.entries()){
      const center=new T.Vector2(k===0?-.041:.041,.010),back=[];const j0=contour.length+k*h.length;
      for(const p of h){const q=p.clone().lerp(center,.36);back.push(point(skin,[q.x,q.y,-.011-q.y*.14],'#272322'));}
      const cap=point(skin,[center.x,center.y,-.006],'#201e1c');
      for(let j=0;j<h.length;j++){const l=(j+1)%h.length;quad(skin,faceIds[j0+j],faceIds[j0+l],back[l],back[j]);skin.f.push(back[j],back[l],cap);}
    }
    const eyePivots=[],ears=[];
    for(const s of [-1,1]){
      tube(skin,[[s*.025,.014,-.030],[s*.032,.021,-.032],[s*.049,.023,-.032],[s*.059,.017,-.030]],[.0016,.0025,.0024,.0016],'#83736a',7);
      for(let j=0;j<33;j++){
        const x=s*(.007+.056*rand()),y=lerp(-.042,.044,rand());
        if(((x-s*.046)/.025)**2+((y-.012)/.015)**2<1.3)continue;
        ell(skin,[x,y,-.029-y*.14],[.0011,.0009,.0008],'#433937',5,3);
      }
      const detail=part(head,'skin'),fur=part(head,'fur');
      tube(detail,[[s*.051,-.243,-.622],[s*.079,-.246,-.563],[s*.096,-.228,-.475],[s*.108,-.197,-.383],[s*.119,-.159,-.298]],[.0015,.003,.0032,.003,.0012],'#41372f',8);
      const bone=part(head,'horn');
      tube(bone,[[s*.098,-.228,-.460],[s*.119,-.225,-.470],[s*.137,-.207,-.481],[s*.145,-.183,-.482],[s*.144,-.154,-.475],[s*.137,-.136,-.461]],
        [.017,.017,.0135,.0095,.005,.0007],['#a18e72','#c0ab87','#d5c39f','#e2d4b3','#e4dbbc','#eee6c6'],13);
      tube(bone,[[s*.114,-.171,-.421],[s*.130,-.179,-.421],[s*.137,-.193,-.429]],[.011,.008,.0015],['#b2a082','#cfbd9c','#ded0ac'],9);
      for(let j=0;j<73;j++){
        const z=lerp(-.44,-.18,rand()),p=surface(headRows,z,s===1?-.18-rand()*.30:Math.PI+.18+rand()*.30);
        hair(fur,p,[s*(.024+.021*rand()),-.022-.024*rand(),.035+.047*rand()],.0017,[0,1,0],'#695947',randomOf(straw));
      }
      const z=-.267,ea=s===1?.29:Math.PI-.29,pos=surface(headRows,z,ea);pos[0]+=s*.001;
      const orb=pivot(head,s===1?'右眼与眼睑':'左眼与眼睑',...pos);eyePivots.push(orb);
      const lens=part(orb,'eye'),lids=part(orb,'skin');ell(lids,[0,0,0],[.011,.019,.027],'#544239');
      ell(lens,[s*.008,-.0005,0],[.0085,.012,.019],'#352b24',18,11);
      ell(lens,[s*.0135,.001,-.002],[.005,.0083,.0125],'#100f0f',18,11);
      ell(lens,[s*.018,.005,-.005],[.0015,.00165,.0021],'#d1c7ac',8,5);
      tube(lids,[[s*.008,.004,-.022],[s*.012,.013,-.009],[s*.012,.014,.008],[s*.007,.006,.023]],[.003,.0045,.005,.002],'#44362c',7);
      const brow=part(head,'fur');for(let j=0;j<18;j++)hair(brow,[pos[0]+s*.002,pos[1]+.017+rand()*.008,z-.023+.044*rand()],[s*.008,.011,.015],.0011,[0,1,0],'#534536','#86735b');
      const ear=pivot(head,s===1?'右耳':'左耳',s*.128,.120,-.097);ears.push(ear);const eo=part(ear,'fur'),ei=part(ear,'skin');
      const rim=[[s*-.016,.006,.043],[s*.026,.054,.066],[s*.071,.120,.058],[s*.099,.172,.025],[s*.102,.189,-.005],
                 [s*.078,.174,-.029],[s*.046,.132,-.058],[s*.006,.078,-.062],[s*-.022,.021,-.040]];
      const outer=rim.map((p,j)=>point(eo,p,j<5?'#594b3c':'#504236'));
      const back=point(eo,[s*.039,.072,.040],'#78644e');for(let j=0;j<rim.length;j++)eo.f.push(back,outer[j],outer[(j+1)%rim.length]);
      const f1=rim.map(p=>point(ei,p,'#51463b')),hub=[s*.034,.090,-.017];
      const f2=rim.map(p=>point(ei,p.map((v,i)=>lerp(hub[i],v,.72)),'#80695c')),c=point(ei,hub,'#655343');
      for(let j=0;j<rim.length;j++){let k=(j+1)%rim.length;quad(ei,f1[j],f1[k],f2[k],f2[j]);ei.f.push(c,f2[j],f2[k]);}
      tube(ei,[[s*.002,.030,-.044],[s*.019,.062,-.052],[s*.047,.109,-.042],[s*.068,.146,-.027]],[.003,.005,.0045,.0015],'#907462',7);
      for(let j=0;j<rim.length;j++){
        const p=rim[j],q=rim[(j+1)%rim.length];for(let k=0;k<7;k++){const u=rand(),v=p.map((p,i)=>lerp(p,q[i],u));
          hair(eo,v,[s*.006,.008+rand()*.014,.016+rand()*.021],.0011,[1,0,0],'#64513f',randomOf(straw));}}
    }
    const tail=pivot(torso,'尾根与尾端鬃束',0,.685,.703),tt=part(tail,'fur');
    tube(tt,[[0,0,0],[.016,-.049,.066],[.025,-.108,.101],[.036,-.171,.118],[.046,-.228,.138],[.061,-.259,.157]],[.021,.016,.012,.010,.009,.006],'#5a4b3d',11);
    for(let i=0;i<85;i++){const p=[.054+(rand()-.5)*.018,-.243-rand()*.018,.146+(rand()-.5)*.019];
      hair(tt,p,[.019+(rand()-.5)*.020,-.035-rand()*.029,.017+(rand()-.5)*.028],.0025,[1,0,0],'#423b31',randomOf(brown));}
    const legs=[];
    function hoofDigit(b,sign){
      const c=sign*.019,base=b.p.length/3;
      const rings=[[-.017,.012,.022,-.016],[-.012,.017,.037,-.014],[.009,.019,.039,-.014],[.031,.015,.027,-.006],[.036,.011,.017,-.003]];
      for(const [y,rx,rz,cz] of rings){
        for(let k=0;k<12;k++){
          const a=k*tau/12,co=Math.cos(a),sn=Math.sin(a);
          const xx=c+Math.sign(co)*Math.pow(Math.abs(co),.75)*rx+sign*.003*(-sn);
          point(b,[xx,y+.003*Math.max(0,sn),cz+rz*sn],y<0?'#302e29':y>.025?'#5b5141':'#454036');}}
      for(let j=0;j<rings.length-1;j++)for(let k=0;k<12;k++){const a=base+j*12+k,b1=base+j*12+(k+1)%12;quad(b,a,b1,b1+12,a+12)}
      for(let k=1;k<11;k++){b.f.push(base,base+k+1,base+k);const top=base+48;b.f.push(top,top+k,top+k+1)}
    }
    for(const fore of [true,false])for(const s of [-1,1]){
      const name=(s===1?'右':'左')+(fore?'前':'后'),h=fore?.650:.615,za=fore?-.328:.475;
      const L1=fore?.294:.298,L2=fore?.334:.335,L3=fore?.151:.175;
      const upper=pivot(torso,name+'肢 · 上臂或股骨',s*(fore?.158:.148),h,za),mid=pivot(upper,name+'肢 · 前臂或胫骨',0,-L1,0),
            lower=pivot(mid,name+'肢 · 掌跖部',0,-L2,0),foot=pivot(lower,name+'蹄 · 分趾与悬蹄',0,-L3,0);
      upper.rotation.order='ZXY';
      const a=part(upper,'hide'),bristles=part(upper,'fur'),b=part(mid,'fur'),c=part(lower,'fur'),hoof=part(foot,'horn');
      tube(a,[[-s*.032,.067,0],[0,.008,0],[s*.004,-L1*.37,fore?.014:-.015],[0,-L1*.72,fore?.019:-.008],[0,-L1,0]],
        fore?[[.051,.074],[.096,.115],[.085,.090],[.056,.066],[.042,.052]]:[[.056,.086],[.112,.132],[.098,.113],[.067,.073],[.044,.050]],['#eee8db','#e7e1d6','#dfd5c6','#ccc3b4','#b6ac9e'],18);
      tube(b,[[0,.041,0],[0,-.015,0],[0,-L2*.30,fore?.002:.012],[0,-L2*.68,fore?.002:.015],[0,-L2,0]],
        [[.044,.050],[.054,.060],[.053,.054],[.036,.040],[.032,.033]],'#584a3c',13);
      tube(c,[[0,.028,0],[0,0,0],[0,-L3*.55,0],[0,-L3*.83,.005],[0,-L3,0]],
        [[.034,.038],[.035,.035],[.027,.029],[.030,.032],[.035,.031]],'#4f4437',12);
      ell(b,[0,.017,.004],[.048,.052,.051],'#5f5042',13,8);
      ell(c,[0,.009,fore?.001:.012],[.035,.043,.039],'#554839',12,8);
      for(let i=0;i<50;i++){const u=rand(),angle=rand()*tau,f=lerp(.048,.029,u);
        hair(b,[Math.cos(angle)*f,-L2*u,Math.sin(angle)*f],[.003*Math.cos(angle),-.016,.004],.0011,[1,0,0],'#51483c','#70604e');}
      for(const sign of [-1,1]){hoofDigit(hoof,sign);tube(hoof,[[sign*.025,.065,.022],[sign*.026,.050,.032],[sign*.027,.034,.036]],[.008,.009,.002],'#554b3c',8);}
      for(let j=0;j<100;j++){
        const q=rand(),a0=rand()*tau,rx=lerp(fore?.080:.099,.043,q),rz=lerp(fore?.100:.116,.045,q);
        hair(bristles,[rx*Math.cos(a0),-L1*q,rz*Math.sin(a0)],[.004*Math.cos(a0),-.022-.009*rand(),.004+.008*Math.sin(a0)],.0016,[1,0,0],'#594b3c',randomOf(brown));}
      legs.push({fore,s,mountX:upper.position.x,upper,mid,lower,foot,h,L1,L2,L3,za,patch:{},target:new T.Vector3(),hoofRotation:new T.Quaternion()});
    }
    let tri=0,draws=0;
    for(const [node,parts] of records)for(const [name,b] of parts){
      const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(b.p,3));g.setAttribute('color',new T.Float32BufferAttribute(b.c,3));
      if(name==='hide'||name==='face')g.setAttribute('uv',new T.Float32BufferAttribute(b.uv,2));
      g.setIndex(b.f);g.computeVertexNormals();g.computeBoundingSphere();
      const m=new T.Mesh(g,mats[name]);m.name=node.name+' · '+titles[name];m.castShadow=true;m.receiveShadow=true;node.add(m);tri+=b.f.length/3;draws++;
    }
    for(const leg of legs)leg.hoofVertices=leg.foot.children.find(part=>part.isMesh).geometry.attributes.position;
    const shadowCanvas=document.createElement('canvas');shadowCanvas.width=shadowCanvas.height=64;const sc=shadowCanvas.getContext('2d');
    const rad=sc.createRadialGradient(32,32,1,32,32,31);rad.addColorStop(0,'rgba(36,29,22,.26)');rad.addColorStop(.52,'rgba(33,29,22,.16)');rad.addColorStop(1,'rgba(36,29,22,0)');sc.fillStyle=rad;sc.fillRect(0,0,64,64);
    const smap=new T.CanvasTexture(shadowCanvas),smat=new T.MeshBasicMaterial({map:smap,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
    const sh=pivot(root,'地面接触阴影');const plane=new T.Mesh(new T.PlaneGeometry(.86,1.72),smat);plane.name='地面接触阴影 · 导出时可隐藏';plane.userData.groundShadow=true;plane.rotation.x=-Math.PI/2;plane.position.y=.012;sh.add(plane);
    const rig={torso,head,nose,ears,eyePivots,tail,legs,sh,smat,smap,textures,mats,inverse:new T.Quaternion(),goal:new T.Vector3(),probe:new T.Vector3(),
      parentRotation:new T.Quaternion(),spreadRotation:new T.Quaternion(),angles:new T.Euler(),normal:new T.Vector3(),xAxis:new T.Vector3(1,0,0),zAxis:new T.Vector3(0,0,1),
      phase:.12,time:0,activity:0,flying:0,airTime:0,jumpProgress:0,compression:0,compressionSpeed:0,wasAir:false,gaitSpeed:0,crouch:0,tiltX:0,tiltZ:0};
    root.userData.avatarGeometry={triangles:tri,meshDraws:draws,proceduralFurMaps:2,units:'metres'};
    root.userData.joints=legs.map(l=>l.foot.name);rigs.set(root,rig);animate(root,{dt:0,time:0,speed:0});return root;
  }

  function sampleHoof(read,x,z,patch){
    patch.center=read(x,z);patch.lf=read(x-padX,z+toeZ);patch.rf=read(x+padX,z+toeZ);
    patch.lh=read(x-padX,z+heelZ);patch.rh=read(x+padX,z+heelZ);
    return Math.max(patch.center,patch.lf,patch.rf,patch.lh,patch.rh);
  }
  function animate(root,state={}){
    const r=rigs.get(root);if(!r)return;
    const dt=clamp(+state.dt||0,0,.12),time=Number.isFinite(state.time)?state.time:r.time+dt;r.time=time;
    const speed=Number.isFinite(state.speed)?state.speed:0;
    const delta=Number.isFinite(state.distanceDelta)?state.distanceDelta:speed*dt;
    const v=dt>1e-6?Math.min(12,Math.abs(delta)/dt):Math.abs(speed),turn=clamp(+state.turn||0,-1,1);
    const inAir=state.airborne===true;
    const roll=clamp(state.slopeZ??state.slope?.z??0,-.29,.29);
    const pitch=clamp(state.slopeX??state.slope?.x??(typeof state.slope==='number'?state.slope:0),-.55,.55);
    if(state.reset){
      r.phase=.12;r.activity=r.gaitSpeed=r.flying=r.airTime=r.jumpProgress=r.compression=r.compressionSpeed=0;
      r.wasAir=false;r.crouch=0;r.tiltX=pitch;r.tiltZ=roll;
    }
    r.gaitSpeed=lerp(r.gaitSpeed,v,1-Math.exp(-dt*16));
    const gallop=smooth(2.65,4.65,r.gaitSpeed),trot=smooth(1.4,2.8,r.gaitSpeed);
    const stride=lerp(lerp(.73,1.25,trot),2.10,gallop);
    r.activity=lerp(r.activity,clamp(v/.27,0,1),1-Math.exp(-dt*15));
    r.phase=frac(r.phase+delta/stride);
    if(inAir){
      r.airTime=Number.isFinite(state.flightTime)?state.flightTime:(r.wasAir?r.airTime+dt:dt);
      r.jumpProgress=clamp(state.jumpPhase??.5,0,1);
    }
    const jp=r.jumpProgress,remaining=inAir?Math.max(0,state.timeToLand??(.84*(1-jp))):0;
    const flightPose=inAir?smooth(0,.105,r.airTime)*smooth(0,.155,remaining):0;
    r.flying=lerp(r.flying,flightPose,1-Math.exp(-dt*32));
    const air=r.flying,activity=r.activity;
    if(inAir&&air>.05&&remaining<.54&&v>.35){
      // Align the canter to a forefoot contact before the ground becomes visible
      // between the digits. The stride clock continues through the whole arc.
      const phaseAtContact=frac(r.phase+speed*remaining/stride);
      const adjust=frac(.038-phaseAtContact+.5)-.5;
      r.phase=frac(r.phase+adjust*air*(1-Math.exp(-dt*12)));
    }
    if(r.wasAir&&!inAir)r.compressionSpeed+=2.35*clamp(state.landing??1,0,1);
    r.wasAir=inAir;
    // Critically damped compression starts with velocity, so touchdown preserves
    // torso position. It reaches maximum flexion about 70 ms after contact.
    const damping=14,decay=Math.exp(-damping*dt),c=r.compressionSpeed+damping*r.compression;
    r.compression=(r.compression+c*dt)*decay;r.compressionSpeed=(r.compressionSpeed-damping*c*dt)*decay;
    const theta=tau*r.phase,breath=Math.sin(time*2.05);
    r.tiltX=lerp(r.tiltX,pitch,1-Math.exp(-dt*12));r.tiltZ=lerp(r.tiltZ,roll,1-Math.exp(-dt*12));
    const bob=activity*(1-air)*((.012+.007*trot)*Math.cos(2*theta)+gallop*.030*Math.sin(theta-.6))+.0028*breath-r.compression;
    r.torso.position.y=bob;r.torso.position.x=.0063*activity*(1-air)*Math.sin(theta)*(.9-.45*trot);
    const jumpPitch=lerp(.135,-.125,smooth(.12,.90,jp));
    r.torso.rotation.x=r.tiltX*(1-air)+activity*(1-air)*(.017*Math.sin(2*theta+.3)+.047*gallop*Math.cos(theta))+jumpPitch*air-.82*r.compression;
    r.torso.rotation.z=r.tiltZ*(1-air)+(.015*Math.sin(theta+.3)-turn*.039)*activity*(1-air);
    // Rock the ribcage around its own centre, above the ground-level actor origin.
    const pivotHeight=.59,pivot=r.probe.set(0,pivotHeight,0).applyQuaternion(r.torso.quaternion);
    r.torso.position.x-=pivot.x;r.torso.position.y+=pivotHeight-pivot.y;r.torso.position.z=-pivot.z;
    r.sh.rotation.set(r.tiltX,0,r.tiltZ);
    const gap=Math.max(0,state.groundGap??0);r.sh.position.y=state.centerGround??-gap;
    r.smat.opacity=1-.76*smooth(0,.90,gap);r.sh.scale.setScalar(1+.2*smooth(0,.90,gap));
    const sniff=(1-activity)*(1-air)*Math.pow(Math.max(0,Math.sin(time*.48)),3);
    r.head.rotation.x=.020*breath+.117*sniff+.035*activity*Math.cos(theta*2+.7)-.060*air+.85*r.compression;
    r.head.rotation.y=-turn*.10+.030*(1-activity)*Math.sin(time*.82);r.head.rotation.z=-.012*Math.cos(time*1.13);
    r.nose.scale.set(1+.018*breath+.028*sniff,1+.014*breath,1);
    r.tail.rotation.z=.12*Math.sin(time*1.45)+.18*activity*Math.sin(theta+.7);r.tail.rotation.x=.09*activity+.08*air-.055*Math.sin(time*1.81);
    const blink=Math.sin(time*1.43+.8);for(let i=0;i<r.ears.length;i++){
      const side=i===0?-1:1,ear=r.ears[i],flick=Math.pow(Math.max(0,Math.sin(time*(i===0?1.30:1.09)+i*2.14)),24);
      ear.rotation.z=side*(.038*breath+.18*flick+.048*activity*Math.sin(theta+i));ear.rotation.x=-.09*air+.10*activity*Math.cos(theta+i*.3);
      r.eyePivots[i].scale.y=blink>.998?.38:.98;
    }
    const duty=lerp(lerp(.63,.51,trot),.34,gallop);
    r.inverse.copy(r.torso.quaternion).invert();
    let lowerBody=0;
    for(const l of r.legs){
      const {fore,s,foot,L1,L2,L3,h,za,hoofRotation}=l;
      let phaseOff=fore?(s<0?0:.5):(s<0?.73:.23);
      phaseOff=mixPhase(phaseOff,fore?(s<0?0:.5):(s<0?.5:0),trot);
      phaseOff=mixPhase(phaseOff,fore?(s<0?.06:.19):(s<0?.58:.69),gallop);
      const p=frac(r.phase+phaseOff),swing=clamp((p-duty)/(1-duty),0,1);
      const span=stride*duty,turned=1+turn*s*.12*activity;
      // During stance dz/ddistance is exactly +1 for the forward gait.
      // The cubic flight path has the same derivative at lift-off and contact.
      const fz=p<duty?stride*(p-duty/2):lerp(span/2,-span/2,swing*swing*(3-2*swing))+stride*(1-duty)*swing*(1-swing)*(1-2*swing);
      let z=(fore?-.008:.017)+fz*activity*turned;
      let lift=p<duty?0:(.071+.080*gallop+.017*trot)*Math.sin(Math.PI*swing)**1.35*activity;
      const fold=smooth(fore?.02:.12,fore?.40:.50,jp),reach=smooth(fore?.48:.58,fore?.88:.98,jp);
      const flightZ=fore?lerp(.075,-.28,reach):lerp(.23,-.115,fold);
      const flightLift=fore?.045+.20*fold*(1-reach):.04+.25*fold*(1-.85*reach);
      z=lerp(z,flightZ,air);lift=lerp(lift,flightLift,air);
      let ax=l.mountX,gz=za+z;
      const read=state.footSurface;
      // At walls and drops a foot can plant on the near side of the lip.
      // The mount stays in the ribcage even if neighbouring map layers are metres apart.
      let groundPitch=r.tiltX,groundRoll=r.tiltZ,edge=false;
      const patch=l.patch;
      if(read){
        const hip=r.goal.set(l.mountX,h,za).applyQuaternion(r.torso.quaternion).add(r.torso.position);
        const ceiling=hip.y-.19,low=inAir?-Infinity:(state.centerGround??0)-.49;
        let top=sampleHoof(read,ax,gz,patch);
        if(top>ceiling||top<low){
          const inset=-s*.062;
          // Try a lateral adjustment before shortening the stride on an edge.
          for(const [x,z] of [[inset,gz],[ax,gz*.55],[inset,gz*.55],[ax,0],[ax,gz]]){
            top=sampleHoof(read,x,z,patch);
            if(top<=ceiling&&top>=low){ax=x;gz=z;break}
          }
        }
      }
      const {center,lf,rf,lh,rh}=patch;
      if(read){
        // A hoof landing across a riser rests on the higher tread. Only a
        // continuous surface can tilt the sole, otherwise keep it level.
        edge=Math.max(lf,rf,lh,rh,center)-Math.min(lf,rf,lh,rh,center)>=.078;
        if(!edge){
          groundRoll=clamp(Math.atan((rf+rh-lf-lh)/(4*padX)),-.57,.57);
          groundPitch=clamp(Math.atan((lf+rf-lh-rh)*Math.cos(groundRoll)/(2*(heelZ-toeZ))),-.62,.62);
        }else{groundPitch=0;groundRoll=0}
      }
      const swingPitch=-.10*Math.sin(tau*swing)*activity*(1-air)+.19*air;
      hoofRotation.setFromEuler(r.angles.set(groundPitch*(1-air)+swingPitch,0,groundRoll*(1-air),'ZXY'));
      const normal=r.normal.set(0,1,0).applyQuaternion(hoofRotation);
      let footY;
      if(read){
        // Project the entire sole plane against the surfaces under both toes
        // and heels. Include the center to catch a narrow paving strip.
        const sx=normal.x/normal.y,sz=normal.z/normal.y;
        let contact=Math.max(center,lf-sx*padX+sz*toeZ,rf+sx*padX+sz*toeZ,
                              lh-sx*padX+sz*heelZ,rh+sx*padX+sz*heelZ)+soleDepth/normal.y;
        if(edge){
          // At a step the bounding rectangle may overhang empty space. Use the
          // actual two digits and rear dewclaws to find the first contact point.
          const vertices=l.hoofVertices,point=r.probe;
          contact=-Infinity;
          for(let i=0;i<vertices.count;i++){
            point.fromBufferAttribute(vertices,i).applyQuaternion(hoofRotation);
            contact=Math.max(contact,read(ax+point.x,gz+point.z)-point.y);
          }
          contact+=.001;
        }
        if(!inAir&&swing>0&&v>.2){
          const travel=Math.sign(speed)*Math.min(.25,v*.08)*Math.sin(Math.PI*swing);
          const ahead=read(ax,gz-travel)+soleDepth;
          contact+=Math.max(0,ahead-contact)*.75;
        }
        // In flight the limbs follow the body; the ground remains a hard
        // lower bound should the landing rise sooner than expected.
        footY=Math.max(contact,lerp(contact,soleDepth,air)+lift);
      }else{
        footY=soleDepth+lift+(Math.tan(groundRoll)*ax-Math.tan(groundPitch)*gz)*(1-air);
      }
      const target=l.target.set(ax,footY,gz).sub(r.torso.position).applyQuaternion(r.inverse);
      l.wristAngle=(fore?.09:.45)+(.17+.12*gallop)*Math.sin(Math.PI*swing)*activity+.26*air;
      l.wristY=L3*Math.cos(l.wristAngle);l.wristZ=L3*Math.sin(l.wristAngle)-za;
      const legReach=L1+L2-.0003,wristZ=target.z+l.wristZ,offset=target.x-l.mountX;
      if(read&&!inAir){
        const reachDown=l.wristY+Math.sqrt(Math.max(0,legReach*legReach-wristZ*wristZ));
        lowerBody=Math.max(lowerBody,h-target.y-Math.sqrt(Math.max(0,reachDown*reachDown-offset*offset)));
      }
      foot.userData.stance=!inAir&&(p<duty||activity<.015);foot.userData.swing=swing;foot.userData.gaitPhase=p;
    }
    // The pelvis follows a lower tread over several frames. Let the shoulder
    // complete the remaining reach so an extended leg cannot sweep into a riser.
    r.crouch=lerp(r.crouch,clamp(lowerBody,0,.23),1-Math.exp(-dt*(lowerBody>r.crouch?22:9)));
    r.torso.position.y-=r.crouch;
    const shift=r.probe.set(0,r.crouch,0).applyQuaternion(r.inverse);
    for(const l of r.legs){
      const {upper,mid,lower,foot,fore,L1,L2,h,hoofRotation}=l;
      const target=r.goal.copy(l.target).add(shift),distAngle=l.wristAngle,reach=L1+L2-.0001;
      const wristZ=target.z+l.wristZ,offset=target.x-l.mountX;
      const reachDown=l.wristY+Math.sqrt(Math.max(0,reach*reach-wristZ*wristZ));
      const maxDown=Math.sqrt(Math.max(0,reachDown*reachDown-offset*offset));
      upper.position.y=state.footSurface?clamp(target.y+maxDown,h-.12,h):h;
      const hipDown=Math.max(.012,upper.position.y-target.y);
      const spread=clamp(Math.atan2(offset,hipDown),-.72,.72);
      const down=hipDown/Math.cos(spread)-l.wristY;
      const dist=clamp(Math.hypot(down,wristZ),Math.abs(L1-L2)+.001,reach);
      const sign=fore?-1:1,a=Math.atan2(-wristZ,down)+sign*Math.acos(clamp((dist*dist+L1*L1-L2*L2)/(2*dist*L1),-1,1));
      const b=-sign*(Math.PI-Math.acos(clamp((L1*L1+L2*L2-dist*dist)/(2*L1*L2),-1,1)));
      // Side reach comes from joint rotation; the shoulder and hip never move sideways out of the hide.
      upper.rotation.set(a,0,spread,'ZXY');mid.rotation.x=b;lower.rotation.x=distAngle-a-b;
      r.spreadRotation.setFromAxisAngle(r.zAxis,spread);
      r.parentRotation.setFromAxisAngle(r.xAxis,distAngle).premultiply(r.spreadRotation).premultiply(r.torso.quaternion);
      foot.quaternion.copy(r.parentRotation.invert()).multiply(hoofRotation);
    }
  }
  function dispose(root){
    const r=rigs.get(root);if(!r)return;root.removeFromParent();root.traverse(n=>{if(n.geometry)n.geometry.dispose()});
    for(const m of Object.values(r.mats))m.dispose();for(const x of r.textures)x.dispose();r.smat.dispose();r.smap.dispose();rigs.delete(root);
  }
  window.NJBoar={create,animate,dispose};
})();
