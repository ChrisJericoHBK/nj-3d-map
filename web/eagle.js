/* Display-scale golden eagle, modelled locally in metres. Forward -Z, up +Y. */
(function (root) {
  'use strict';

  root.createNanjingEagle = function createNanjingEagle(THREE) {
    const group = new THREE.Group();
    group.name = '金雕 · 约四米展示翼展';
    group.userData.displayWingspanMetres = 4;
    group.userData.forwardAxis = '-Z';

    const feathers = new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.85, metalness: 0.0, side: THREE.DoubleSide
    });
    const horn = new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.44, metalness: 0.025, side: THREE.DoubleSide
    });
    const eyeMat = new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.23, metalness: 0.03, side: THREE.DoubleSide
    });
    const colors = new Map();
    function color(hex) {
      if (!colors.has(hex)) colors.set(hex, new THREE.Color(hex));
      return colors.get(hex);
    }

    // Geometry is grouped by moving bone and surface type; individual primaries
    // have real thickness even against a bright sky.
    function batch() {
      return { position: [], color: [], index: [] };
    }
    function vertex(b, p, tint, light = 1) {
      b.position.push(...p);
      b.color.push(tint.r * light, tint.g * light, tint.b * light);
      return b.position.length / 3 - 1;
    }
    function quad(b, a, c, d, e) {
      b.index.push(a, c, d, a, d, e);
    }
    function attach(parent, b, material, name) {
      if (!b.index.length) return;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(b.position, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(b.color, 3));
      geo.setIndex(b.index);
      geo.computeVertexNormals();
      geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, material);
      mesh.name = name;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      parent.add(mesh);
    }
    const clamp = THREE.MathUtils.clamp;
    const mix = THREE.MathUtils.lerp;
    const tau = Math.PI * 2;

    // Closed, cross-sectioned plumage and beak volumes. Rings follow Z.
    function volume(b, sections, tint, sides = 26) {
      const rings = [];
      for (const [z, rx, ry, cy, cx = 0, shade = 1] of sections) {
        const r = [];
        for (let i = 0; i < sides; i++) {
          const a = tau * i / sides;
          r.push(vertex(b, [cx + rx * Math.cos(a), cy + ry * Math.sin(a), z],
            color(tint), shade * (0.94 + 0.06 * Math.sin(a))));
        }
        rings.push(r);
      }
      for (let j = 1; j < rings.length; j++) {
        for (let i = 0; i < sides; i++) {
          const k = (i + 1) % sides;
          quad(b, rings[j-1][i], rings[j-1][k], rings[j][k], rings[j][i]);
        }
      }
      for (let i = 1; i < sides - 1; i++) {
        b.index.push(rings[0][0], rings[0][i+1], rings[0][i]);
        const last = rings[rings.length-1];
        b.index.push(last[0], last[i], last[i+1]);
      }
    }
    function oval(b, p, size, tint) {
      const sections = [];
      for (let j = 0; j <= 12; j++) {
        const a = Math.PI * j / 12;
        const r = Math.max(0.018, Math.sin(a));
        sections.push([p[2]-size[2]*Math.cos(a), size[0]*r, size[1]*r, p[1], p[0]]);
      }
      volume(b, sections, tint, 16);
    }

    // A bowed rachis with broad and narrow vanes, a raised dorsal ridge and
    // tapered ventral surface. X/Z form the plan of the feather.
    function feather(b, start, end, width, arch, tint, options = {}) {
      const dx = end[0] - start[0], dz = end[2] - start[2];
      const len = Math.hypot(dx, dz) || 1;
      const nx = -dz / len, nz = dx / len;
      const camber = options.camber ?? 0;
      const bias = options.bias ?? 0.54;
      const shade = options.shade ?? 1;
      const tipColor = color(options.tip || tint);
      const baseColor = color(tint);
      const shaftColor = color(options.shaft || '#846f50');
      const rows = [];
      const segments = 12;
      for (let j = 0; j <= segments; j++) {
        const u = j / segments;
        const s = Math.sin(Math.PI*u);
        const widthProfile = Math.max(0.015, Math.pow(s, options.rounded ? 0.36 : 0.57) * (0.88 + 0.31*u));
        const half = width * widthProfile;
        const x = mix(start[0],end[0],u) + nx*camber*s;
        const z = mix(start[2],end[2],u) + nz*camber*s;
        const y = mix(start[1],end[1],u) + arch*s;
        const depth = (0.014 + width*0.075) * Math.max(.06,s);
        const base = baseColor.clone().lerp(tipColor, clamp((u-.48)/.52, 0, 1));
        const row = [];
        // Six sections form two distinct vanes and a subtle, physically raised shaft.
        const edgeA = half * bias * 2;
        const edgeB = half * (1-bias) * 2;
        const shaft = Math.min(half*.21, (.0025+.0038*(1-u))*s+.0002);
        const crossSection = [
          [-edgeA,-depth*.60,base,.84],[-shaft,depth*.33,base,1],
          [0,depth*.54,shaftColor,.87], [shaft,depth*.33,base,1],
          [edgeB,-depth*.62,base,.89], [0,-depth*.9,base,.72]
        ];
        for (const [d,h,c,v] of crossSection) {
          row.push(vertex(b,[x+nx*d,y+h,z+nz*d],c,shade*v));
        }
        rows.push(row);
      }
      for (let j = 1; j < rows.length; j++) {
        for (let i = 0; i < 6; i++) {
          const k = (i+1)%6;
          quad(b,rows[j-1][k],rows[j][k],rows[j][i],rows[j-1][i]);
        }
      }
      for (let i=1;i<5;i++) {
        b.index.push(rows[0][0],rows[0][i],rows[0][i+1]);
        const t=rows[segments]; b.index.push(t[0],t[i+1],t[i]);
      }
    }

    const torso = new THREE.Group();
    torso.name = '躯干与飞行姿态';
    group.add(torso);
    const plumage = batch(), beak = batch(), eyes = batch();
    volume(plumage, [
      [-.59,.065,.048,.091,0,1.05],[-.52,.12,.102,.083,0,1.05],
      [-.34,.159,.142,.045],[-.09,.204,.18,.016],
      [.13,.191,.152,.003],[.32,.14,.097,.018],[.48,.068,.049,.040]
    ],'#49392b',32);
    volume(plumage, [
      [-.65,.044,.041,.134],[-.59,.096,.088,.145],[-.51,.120,.117,.138],
      [-.43,.13,.108,.125],[-.34,.125,.089,.106],[-.24,.108,.066,.083]
    ],'#806044',30);
    // Lapped mantle and tawny nape hackles, including individually pointed tips.
    for (let row=0;row<5;row++) {
      for (let i=-3;i<=3;i++) {
        const p=i/3, x=p*(.095+row*.012);
        const z=-.43+row*.115;
        const y=.185+.048*Math.cos(p*1.3)-Math.abs(row-1)*.014;
        const lightNape=row<2;
        feather(plumage,[x*.78,y,z-.065],[x*1.24,y-.048,z+.145],
          .037 + (1-Math.abs(p))*.012,.014,
          lightNape?'#a58258':'#64503a',
          {tip:lightNape?'#836343':'#42372b',shaft:lightNape?'#b49a74':'#79694b'});
      }
    }
    for (let side of [-1,1]) {
      for(let row=0;row<3;row++) {
        for(let i=0;i<5;i++) {
          const t=i/4, z=-.42+row*.19;
          const x=side*(.095+.069*t);
          const y=.150-.106*t+(row===1?.020:0);
          feather(plumage,[x,y,z],[x+side*.020,y-.03,z+.20],.033,.020,
            row===0?'#91714f':'#5f4d38',{shaft:'#837150',tip:'#504233'});
        }
      }
    }
    // The maxilla narrows into a downward hook; the waxy cere sits at its base.
    volume(beak,[[-.793,.006,.011,.049],[-.776,.018,.039,.083],
      [-.748,.030,.040,.113],[-.710,.044,.044,.132],[-.662,.053,.046,.132],
      [-.630,.053,.039,.123]],'#483f33',20);
    volume(beak,[[-.750,.006,.006,.088],[-.725,.030,.014,.084],
      [-.675,.051,.020,.086],[-.624,.046,.025,.092]],'#61563d',18);
    volume(beak,[[-.696,.046,.039,.135],[-.658,.062,.049,.136],
      [-.616,.059,.038,.129]],'#b1954c',20);
    for (const side of [-1,1]) {
      oval(eyes,[side*.101,.155,-.551],[.023,.026,.036],'#4b3321');
      oval(eyes,[side*.116,.155,-.555],[.014,.018,.022],'#ab8740');
      oval(eyes,[side*.127,.155,-.561],[.007,.012,.012],'#151514');
      oval(eyes,[side*.132,.162,-.565],[.003,.004,.0035],'#e6e3c7');
      oval(beak,[side*.052,.147,-.664],[.005,.006,.015],'#58503a');
      feather(plumage,[side*.063,.180,-.591],[side*.116,.178,-.479],
        .023,.016,'#997950',{shaft:'#89714f'});
      // Folded legs and talons tuck against the underside while flying.
      oval(plumage,[side*.095,-.082,.205],[.068,.077,.125],'#6a5540');
      oval(beak,[side*.092,-.126,.30],[.033,.023,.080],'#a48647');
      for (let i=-1;i<=1;i++) {
        const x=side*.094+i*.014;
        volume(beak,[[.315,.011,.008,-.14,x],[.361,.011,.012,-.143,x+i*.005],
          [.384,.008,.012,-.131,x+i*.008],[.3805,.003,.005,-.111,x+i*.009]],
          '#61533c',10);
      }
    }
    attach(torso,plumage,feathers,'覆羽、肩背与金褐色披针状颈羽');
    attach(torso,beak,horn,'上喙弯钩、蜡膜与收拢的爪');
    attach(torso,eyes,eyeMat,'虹膜、瞳孔与高光');

    const tail = new THREE.Group();
    tail.name = '可收展的楔形尾扇';
    tail.position.set(0,.030,.31);
    torso.add(tail);
    const tailMesh=batch();
    for (let i=-5;i<=5;i++) {
      const u=i/5;
      feather(tailMesh,[.055*u,.025-Math.abs(u)*.010,0],
        [.35*u,-.034-Math.abs(u)*.023,.66-.115*Math.pow(Math.abs(u),1.6)],
        .065,.012,'#725f48',{tip:'#3a3431',shaft:'#938369',bias:.5,rounded:true});
    }
    attach(tail,tailMesh,feathers,'十一枚展开的尾羽');

    function makeWing(side) {
      const mirror = new THREE.Group();
      mirror.name = side === 1 ? '右翼肩关节' : '左翼肩关节';
      mirror.position.set(side*.125,.040,-.126);
      mirror.scale.x=side;
      torso.add(mirror);
      const arm = new THREE.Group(), hand = new THREE.Group();
      arm.name='臂翼'; hand.name='手翼';
      mirror.add(arm);
      hand.position.set(.895,.054,-.032);
      arm.add(hand);
      const inner = batch(), outer = batch();

      // Continuous cambered wing cores overlap across the moving wrist.
      function airfoil(b, rows) {
        const top=color('#5b4938'), bottom=color('#715d47');
        const ring=[];
        for (const [x,y,front,back,thickness] of rows) {
          const r=[];
          for (let j=0;j<18;j++) {
            const a=tau*j/18, v=(1-Math.cos(a))*.5;
            const lift=thickness*Math.sin(a)*(1-.54*v);
            r.push(vertex(b,[x,y+lift+thickness*.24*Math.sin(Math.PI*v),mix(front,back,v)],
              Math.sin(a)>=0?top:bottom, .91+.09*(1-v)));
          }
          ring.push(r);
        }
        for (let i=1;i<ring.length;i++) {
          for (let j=0;j<18;j++) {
            const k=(j+1)%18;
            quad(b,ring[i-1][j],ring[i-1][k],ring[i][k],ring[i][j]);
          }
        }
        for (let j=1;j<17;j++) {
          b.index.push(ring[0][0],ring[0][j+1],ring[0][j]);
          const last=ring[ring.length-1];b.index.push(last[0],last[j],last[j+1]);
        }
      }
      const armShape=[[0,0,-.106,.316,.093],[.22,.025,-.135,.391,.081],
        [.51,.064,-.110,.398,.065],[.78,.064,-.085,.300,.047],[.94,.049,-.035,.189,.033]];
      const handShape=[[-.10,.009,-.020,.198,.045],[.12,.013,-.068,.26,.041],
        [.32,.001,-.018,.28,.028],[.49,-.012,.050,.21,.017],[.61,-.017,.14,.19,.008]];
      airfoil(inner,armShape);
      airfoil(outer,handShape);
      function upperSkin(shape,x,z) {
        let i=0;
        while(i<shape.length-2 && shape[i+1][0]<x) i++;
        const a=shape[i], b=shape[i+1];
        const t=clamp((x-a[0])/(b[0]-a[0]),0,1);
        const front=mix(a[2],b[2],t), back=mix(a[3],b[3],t);
        const f=clamp((z-front)/(back-front),0,1);
        const arc=Math.sqrt(Math.max(0,1-(1-2*f)*(1-2*f)));
        return mix(a[1],b[1],t)+mix(a[4],b[4],t)*(arc*(1-.54*f)+.24*Math.sin(Math.PI*f));
      }
      for(let i=0;i<12;i++) {
        const u=i/11;
        feather(inner,[.06+.77*u,.030+.047*Math.sin(u*Math.PI),.035+.015*u],
          [.13+.82*u,-.040+.037*u,.58-.09*u],.088-.026*u,.010,
          i%3===0?'#594b3a':'#64503c',{tip:'#41392f',shaft:'#877658',bias:.57});
      }
      // The coverts overlap like shingles and shorten toward the leading edge.
      for (let row=0;row<3;row++) {
        for (let i=0;i<11-row;i++) {
          const u=i/(10-row);
          const x=.03+.81*u;
          const z=-.095+row*.106;
          const ex=x+.09+.047*u, ez=z+.236-.030*row;
          const bias=(2-row)*.006;
          feather(inner,[x,upperSkin(armShape,x,z)+.018+bias,z],
            [ex,upperSkin(armShape,ex,ez)+.014+bias,ez],
            .067+.009*row,.022,row===0?'#70583d':(i%3===0?'#775e43':'#6b543e'),
            {tip:'#514433',shaft:'#897051',bias:.53});
        }
      }
      // Each primary follows its own sweep, with clear finger slots distal to the wrist.
      const tips=[
        [1.05,-.038,-.034],[1.11,-.060,.071],[1.135,-.076,.19],
        [1.115,-.087,.315],[1.052,-.089,.432],[.947,-.082,.524],
        [.815,-.068,.587],[.665,-.049,.628],[.505,-.025,.628],[.355,-.008,.606]
      ];
      for(let i=0;i<tips.length;i++) {
        const u=i/(tips.length-1);
        feather(outer,[.17-.21*u,.019-.027*u,-.055+.164*u],tips[i],
          .065+.020*u,.026-.012*u,'#5c4e3e',
          {tip:'#302c29',shaft:'#7e7059',camber:.052*(1-u),bias:.62,rounded:true});
      }
      for(let row=0;row<2;row++) {
        for(let i=0;i<11;i++) {
          const u=i/10;
          const x=.05+.36*(1-u);
          const z=-.052+.19*u+row*.042;
          const ex=x+.30-.13*u, ez=z+.12+.18*u;
          feather(outer,[x,upperSkin(handShape,x,z)+.014,z],
            [ex,upperSkin(handShape,ex,ez)+.009,ez],
            .053+.012*u,.016,'#745b40',
            {tip:'#534635',shaft:'#8a7454',bias:.54});
        }
      }
      attach(arm,inner,feathers,'臂翼 · 次级飞羽和三列覆羽');
      attach(hand,outer,feathers,'手翼 · 十枚分叉初级飞羽');
      return {arm,hand,side};
    }
    const wings=[makeWing(-1),makeWing(1)];
    function update(time, turn=0, lift=0, speed=18) {
      time=Number.isFinite(time)?time:0;
      turn=clamp(Number.isFinite(turn)?turn:0,-1,1);
      lift=clamp(Number.isFinite(lift)?lift:0,-1,1);
      speed=Math.max(0,Number.isFinite(speed)?speed:18);
      const glide=clamp((speed-12)/35,0,1);
      const beat=.5+.5*Math.sin(time*.69+.65*Math.sin(time*.29));
      const burst=THREE.MathUtils.smoothstep(beat,.29,.79);
      const work=clamp(.08+.67*(1-glide)*burst+.52*Math.max(0,lift),.035,1);
      const phase=time*5.25;
      for(const w of wings) {
        const bias=w.side*turn;
        w.arm.rotation.z=.09+.028*Math.sin(time*1.25)+work*.45*Math.sin(phase)-.135*bias;
        w.arm.rotation.x=.045*lift+.054*bias;
        w.arm.rotation.y=-.026*glide;
        w.hand.rotation.z=-.115+work*.32*Math.sin(phase-.79)-.052*bias;
        w.hand.rotation.y=-.025-.105*glide-.07*work*(.5+.5*Math.sin(phase-.6));
        w.hand.rotation.x=.055*bias+.06*work*Math.cos(phase);
      }
      tail.scale.x=.83+.27*(1-glide)+.23*Math.abs(turn)+.31*Math.max(0,lift);
      tail.rotation.x=-.06-.19*lift+.022*Math.sin(time*2.1);
      tail.rotation.y=.12*turn;
      torso.rotation.x=.035*lift+.012*work*Math.cos(phase);
      torso.rotation.z=-.055*turn;
      torso.position.y=.016*work*Math.sin(phase-.65);
    }
    update(0,0,0,18);
    return {group,update};
  };
})(typeof window !== 'undefined' ? window : globalThis);
