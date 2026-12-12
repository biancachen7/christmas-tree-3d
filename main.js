import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

/* ================= 參數與顏色（集中在頂部方便調） ================= */
const P={
  treeH:8.2, treeR:3.3, tiers:8, yBase:0.55,
  lightCount:760, ornamentCount:72, bowCount:16, needleCount:4200,
  forestCount:170, snowCount:3200, dustCount:1400, ribbonCount:2000, ribbonTurns:5.5,
  camDist:15, camDistPortrait:21, camHeight:1.0, target:3.3,
  orbitSpeed:0.45, exposure:1.0,
  sky:{top:0x040922,mid:0x2a468f,bot:0x9fb1d8}, fog:0x22397a,
  treeGreen:0x0b2716, forest:0x1a3149, snow:0xe3ebf7,
};
const PAL={
  warm:['#ffcf7a','#ffb54d','#fff0c8','#ffd99a'],
  gold:['#ffd27a','#ffc04f','#fff3d1','#ffe0a0','#ffb347'],
  rainbow:['#ff5a6e','#ffd23f','#4dd9ff','#7dff9b','#c58bff','#ffffff','#ff9a3c'],
  pink:['#ff9ec7','#ffc2dc','#fff0f6','#ff7fb0','#ffd6e8'],
};
const RIB={warm:['#fff4dc'],gold:['#fff4dc','#ffe2a6'],rainbow:['#ffffff','#ffe9a8','#bfe9ff','#ffc6f0'],pink:['#ffe6f1','#ffffff','#ffb8d6']};
const MODES=[
  {name:'經典',pal:'warm',level:.5,dust:0,bokeh:0,snow:.5,bloom:.55,ribbon:false,hearts:false},
  {name:'暖金',pal:'gold',level:1.15,dust:.8,bokeh:0,snow:.5,bloom:.95,ribbon:false,hearts:false},
  {name:'飄雪',pal:'gold',level:1,dust:.35,bokeh:1,snow:1.7,bloom:.9,ribbon:false,hearts:false},
  {name:'彩虹螺旋',pal:'rainbow',level:1,dust:.45,bokeh:0,snow:.6,bloom:.95,ribbon:true,hearts:false},
  {name:'粉色愛心',pal:'pink',level:1,dust:.6,bokeh:.25,snow:.6,bloom:1.05,ribbon:true,hearts:true},
];

/* ================= 工具 ================= */
let seed=20261225;
const rnd=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};
const R=(a,b)=>a+(b-a)*rnd();
const hash=(a,b=0)=>{const s=Math.sin(a*127.1+b*311.7)*43758.5453;return s-Math.floor(s)};
const col=h=>new THREE.Color(h);
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
function radialTex(stops,size=128){
  const c=document.createElement('canvas');c.width=c.height=size;const g=c.getContext('2d');
  const gr=g.createRadialGradient(size/2,size/2,0,size/2,size/2,size/2);
  stops.forEach(([o,cl])=>gr.addColorStop(o,cl));g.fillStyle=gr;g.fillRect(0,0,size,size);
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;
}
function heartTex(){
  const s=128,c=document.createElement('canvas');c.width=c.height=s;const g=c.getContext('2d');
  g.translate(s/2,s/2+6);g.shadowColor='rgba(255,140,190,.9)';g.shadowBlur=18;
  const gr=g.createRadialGradient(-10,-14,4,0,0,52);gr.addColorStop(0,'#fff2f8');gr.addColorStop(.45,'#ffb3d1');gr.addColorStop(1,'#ff6fa6');
  g.fillStyle=gr;g.beginPath();g.moveTo(0,30);
  g.bezierCurveTo(-46,2,-40,-40,-12,-36);g.bezierCurveTo(-4,-35,0,-28,0,-22);
  g.bezierCurveTo(0,-28,4,-35,12,-36);g.bezierCurveTo(40,-40,46,2,0,30);g.fill();
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;
}

/* ================= 渲染器 / 場景 / 相機 ================= */
const canvas=document.getElementById('c');
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio,2));
renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=P.exposure;
const scene=new THREE.Scene();
scene.fog=new THREE.FogExp2(P.fog,0.017);
const camera=new THREE.PerspectiveCamera(42,innerWidth/innerHeight,0.1,500);
const pmrem=new THREE.PMREMGenerator(renderer);
scene.environment=pmrem.fromScene(new RoomEnvironment(),0.04).texture;

const controls=new OrbitControls(camera,canvas);
controls.target.set(0,P.target,0);controls.enableDamping=true;controls.enablePan=false;
controls.minDistance=7;controls.maxDistance=30;controls.minPolarAngle=0.9;controls.maxPolarAngle=1.82;
controls.autoRotate=!reduce;controls.autoRotateSpeed=P.orbitSpeed;

const composer=new EffectComposer(renderer);
composer.addPass(new RenderPass(scene,camera));
const bloom=new UnrealBloomPass(new THREE.Vector2(innerWidth,innerHeight),.9,.5,.92);
composer.addPass(bloom);composer.addPass(new OutputPass());

/* 天空 + 星空 */
{
  const m=new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,fog:false,
    uniforms:{top:{value:col(P.sky.top)},mid:{value:col(P.sky.mid)},bot:{value:col(P.sky.bot)}},
    vertexShader:'varying vec3 vP;void main(){vP=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'uniform vec3 top,mid,bot;varying vec3 vP;void main(){float h=vP.y;vec3 c=h>0.?mix(mid,top,pow(smoothstep(0.,.6,h),.7)):mix(mid,bot,smoothstep(0.,-.1,h));gl_FragColor=vec4(c,1.);}'});
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(250,32,16),m));
  const n=1600,pos=new Float32Array(n*3);
  for(let i=0;i<n;i++){const th=R(0,Math.PI*2),ph=Math.acos(R(.12,1));pos.set([Math.sin(ph)*Math.cos(th)*230,Math.cos(ph)*230,Math.sin(ph)*Math.sin(th)*230],i*3)}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));
  scene.add(new THREE.Points(g,new THREE.PointsMaterial({color:0xcfe0ff,size:1.4,sizeAttenuation:false,fog:false,transparent:true,opacity:.75})));
}

/* 燈光 */
scene.add(new THREE.HemisphereLight(0x9fb7ff,0x6d7fae,.45));
const moon=new THREE.DirectionalLight(0xb9caff,.7);moon.position.set(-12,18,-8);scene.add(moon);
const treeGlow=new THREE.PointLight(0xffb560,30,0,2);treeGlow.position.set(0,3.2,0);scene.add(treeGlow);

/* 雪地 */
const snowMat=new THREE.MeshStandardMaterial({color:0xaebbdc,roughness:.95,metalness:0});
{
  const g=new THREE.Mesh(new THREE.CircleGeometry(300,64),snowMat);g.rotation.x=-Math.PI/2;scene.add(g);
  const mound=new THREE.Mesh(new THREE.SphereGeometry(8,64,16),snowMat);mound.scale.set(1,.0375,1);scene.add(mound);
  const n=2600,pos=new Float32Array(n*3);
  for(let i=0;i<n;i++){const a=R(0,Math.PI*2),r=Math.sqrt(R(9,900));pos.set([Math.cos(a)*r,.03+(r<8?.3*Math.sqrt(Math.max(0,1-(r/8)**2)):0),Math.sin(a)*r],i*3)}
  const gg=new THREE.BufferGeometry();gg.setAttribute('position',new THREE.BufferAttribute(pos,3));
  scene.add(new THREE.Points(gg,new THREE.PointsMaterial({color:0xffffff,size:.05,transparent:true,opacity:.6,map:radialTex([[0,'#fff'],[1,'rgba(255,255,255,0)']]),depthWrite:false})));
}
const groundY=r=>r<8?.3*Math.sqrt(Math.max(0,1-(r/8)**2)):0;

/* 雪夜森林 */
{
  const parts=[];
  for(let k=0;k<4;k++){const h=1.6-k*.18,r=1.25-k*.27;const c=new THREE.ConeGeometry(r,h,9,3);c.translate(0,.8+k*.75+h/2,0);parts.push(c)}
  const tr=new THREE.CylinderGeometry(.09,.12,.9,6);tr.translate(0,.45,0);parts.push(tr);
  const g=mergeGeometries(parts.map(p=>p.toNonIndexed()));
  const p=g.attributes.position,nm=g.attributes.normal,cs=new Float32Array(p.count*3);
  const dark=col(P.forest),snow=col(P.snow),c=new THREE.Color();
  for(let i=0;i<p.count;i++){
    const tri=Math.floor(i/3);const s=nm.getY(i)>.2&&hash(tri,1)>.42;
    c.copy(dark).lerp(snow,s?.85:hash(tri,2)*.15);cs.set([c.r,c.g,c.b],i*3);
  }
  g.setAttribute('color',new THREE.BufferAttribute(cs,3));
  const m=new THREE.InstancedMesh(g,new THREE.MeshLambertMaterial({vertexColors:true,flatShading:true}),P.forestCount);
  const o=new THREE.Object3D();
  for(let i=0;i<P.forestCount;i++){
    const a=R(0,Math.PI*2),r=i<60?R(24,40):R(40,100),s=R(1.6,3.6)*(r>34?1.3:1);
    o.position.set(Math.cos(a)*r,0,Math.sin(a)*r);o.rotation.y=R(0,6);o.scale.set(s*R(.85,1.1),s,s*R(.85,1.1));o.updateMatrix();m.setMatrixAt(i,o.matrix);
  }
  scene.add(m);
}

/* ================= 聖誕樹本體 ================= */
const H=P.treeH,yB=P.yBase;
const tiers=[];
for(let i=0;i<P.tiers;i++){const u0=i/P.tiers*.93,u1=Math.min(1,u0+1.9/P.tiers);tiers.push({u0,u1,rb:P.treeR*Math.pow(1-u0,.95)+.22})}
function surfR(u){let best=0;for(const t of tiers)if(u>=t.u0&&u<t.u1)best=Math.max(best,t.rb*(t.u1-u)/(t.u1-t.u0));return best}
function sample(minU=0,maxU=.96){
  const u=minU+(maxU-minU)*(1-Math.sqrt(rnd()));const a=R(0,Math.PI*2),r=surfR(u);
  return {u,a,r,y:yB+u*H};
}
const tree=new THREE.Group();scene.add(tree);
{
  const mat=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.85,side:THREE.DoubleSide,vertexColors:true});
  tiers.forEach((t,ti)=>{
    const h=(t.u1-t.u0)*H,g=new THREE.ConeGeometry(t.rb,h,72,6,true);
    const p=g.attributes.position,cs=new Float32Array(p.count*3),c=new THREE.Color();
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i),v=(h/2-y)/h,ang=Math.round(Math.atan2(z,x)*1000)/1000,key=Math.abs(ang)<1e-3?0:ang;
      let k=1+(hash(key*7,ti+y)-.5)*.12*v,dy=0;
      if(v>.99){k=.8+hash(key*13,ti)*.42;dy=-hash(key*5,ti)*.38}
      p.setXYZ(i,x*k,y+dy,z*k);
      c.set(P.treeGreen).multiplyScalar(.8+hash(key,y)*.6);cs.set([c.r,c.g,c.b],i*3);
    }
    g.setAttribute('color',new THREE.BufferAttribute(cs,3));g.computeVertexNormals();
    const m=new THREE.Mesh(g,mat);m.position.y=yB+(t.u0+t.u1)/2*H;tree.add(m);
  });
  const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.26,.36,1.3,12),new THREE.MeshStandardMaterial({color:0x3b2617,roughness:.9}));trunk.position.y=.6;tree.add(trunk);
  /* 針葉簇：讓樹看起來毛茸茸 */
  const ng=new THREE.ConeGeometry(.09,.42,5);ng.translate(0,.2,0);
  const nm=new THREE.InstancedMesh(ng,new THREE.MeshStandardMaterial({roughness:.8}),P.needleCount);
  const o=new THREE.Object3D(),up=new THREE.Vector3(0,1,0),d=new THREE.Vector3(),c=new THREE.Color();
  for(let i=0;i<P.needleCount;i++){
    const s=sample(0,.97);d.set(Math.cos(s.a)*.85,R(-.55,.05),Math.sin(s.a)*.85).normalize();
    o.position.set(Math.cos(s.a)*(s.r-.12),s.y,Math.sin(s.a)*(s.r-.12));o.quaternion.setFromUnitVectors(up,d);o.scale.setScalar(R(.7,1.4)*(1-s.u*.45));o.updateMatrix();nm.setMatrixAt(i,o.matrix);
    if(rnd()<.04)c.set(0xdde6ef);else c.setHSL(R(.36,.41),R(.45,.65),R(.05,.11));nm.setColorAt(i,c);
  }
  tree.add(nm);
}

/* 小燈 */
const lights={n:P.lightCount,u:new Float32Array(P.lightCount),ph:new Float32Array(P.lightCount),sp:new Float32Array(P.lightCount),base:new Float32Array(P.lightCount*3),pink:new Float32Array(P.lightCount*3)};
const lightMesh=new THREE.InstancedMesh(new THREE.SphereGeometry(.042,8,6),new THREE.MeshBasicMaterial({color:0xffffff,toneMapped:true}),P.lightCount);
{
  const o=new THREE.Object3D(),c=new THREE.Color();
  for(let i=0;i<P.lightCount;i++){
    const s=sample(0,.97),r=rnd()<.18?s.r*R(.7,.9):s.r+.04;
    o.position.set(Math.cos(s.a)*r,s.y-.03,Math.sin(s.a)*r);o.scale.setScalar(R(.75,1.3));o.updateMatrix();lightMesh.setMatrixAt(i,o.matrix);
    lights.u[i]=s.u;lights.ph[i]=R(0,6.28);lights.sp[i]=R(1.2,4);
    c.set(PAL.pink[i%PAL.pink.length]);lights.pink.set([c.r*3,c.g*3,c.b*3],i*3);
    lightMesh.setColorAt(i,c);
  }
  lightMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);tree.add(lightMesh);
}
function setPalette(name){
  const p=PAL[name],c=new THREE.Color();
  for(let i=0;i<lights.n;i++){c.set(p[Math.floor(hash(i,3)*p.length)]);lights.base.set([c.r*3.2,c.g*3.2,c.b*3.2],i*3)}
  setRibbonColors(name);
  dustMat.uniforms.uTint.value.set(name==='pink'?0xffb8d8:name==='rainbow'?0xfff1d0:0xffd27a);
}

/* 彩球 */
{
  const cols=[0xd9a441,0xe8c77a,0xb8823a,0xf3e6d0,0xc9a36a,0x8a1c24];
  const m=new THREE.InstancedMesh(new THREE.SphereGeometry(.17,24,16),new THREE.MeshStandardMaterial({metalness:1,roughness:.22,envMapIntensity:1.4}),P.ornamentCount);
  const o=new THREE.Object3D(),c=new THREE.Color();
  for(let i=0;i<P.ornamentCount;i++){
    const s=sample(.02,.9);o.position.set(Math.cos(s.a)*(s.r-.02),s.y-.12,Math.sin(s.a)*(s.r-.02));o.scale.setScalar(R(.7,1.35)*(1-s.u*.35));o.updateMatrix();m.setMatrixAt(i,o.matrix);
    c.set(cols[i%7===6?5:Math.floor(rnd()*5)]);m.setColorAt(i,c);
  }
  tree.add(m);
}

/* 白色蝴蝶結 */
{
  const L=new THREE.TorusGeometry(.17,.05,8,24);L.scale(1.35,.8,1);L.rotateZ(.3);L.translate(-.2,.03,0);
  const Rr=L.clone();Rr.scale(-1,1,1);
  const k=new THREE.SphereGeometry(.065,12,8);k.scale(1,1,.7);
  const t1=new THREE.BoxGeometry(.08,.36,.018);t1.rotateZ(.32);t1.translate(-.08,-.2,0);
  const t2=t1.clone();t2.scale(-1,1,1);
  const g=mergeGeometries([L,Rr,k,t1,t2].map(x=>x.toNonIndexed()));g.computeVertexNormals();
  const m=new THREE.InstancedMesh(g,new THREE.MeshStandardMaterial({color:0xf6eee2,roughness:.45,metalness:.05,side:THREE.DoubleSide}),P.bowCount);
  const o=new THREE.Object3D();
  for(let i=0;i<P.bowCount;i++){
    const u=.08+(i/P.bowCount)*.75,a=i*2.399+R(-.2,.2),r=surfR(u);
    o.position.set(Math.cos(a)*(r+.02),yB+u*H,Math.sin(a)*(r+.02));o.lookAt(Math.cos(a)*(r+5),yB+u*H-.6,Math.sin(a)*(r+5));o.scale.setScalar(1.05-u*.5);o.updateMatrix();m.setMatrixAt(i,o.matrix);
  }
  tree.add(m);
}

/* 樹頂星星 */
const star=new THREE.Group();
{
  const sh=new THREE.Shape();
  for(let i=0;i<10;i++){const r=i%2?.2:.48,a=i/10*Math.PI*2+Math.PI/2;const x=Math.cos(a)*r,y=Math.sin(a)*r;i?sh.lineTo(x,y):sh.moveTo(x,y)}
  const g=new THREE.ExtrudeGeometry(sh,{depth:.1,bevelEnabled:true,bevelThickness:.06,bevelSize:.04,bevelSegments:2});g.center();
  star.add(new THREE.Mesh(g,new THREE.MeshStandardMaterial({color:0xffd57a,emissive:0xffc455,emissiveIntensity:2.6,metalness:.6,roughness:.3})));
  const glow=new THREE.Sprite(new THREE.SpriteMaterial({map:radialTex([[0,'rgba(255,236,190,1)'],[.25,'rgba(255,200,110,.45)'],[1,'rgba(255,180,80,0)']]),blending:THREE.AdditiveBlending,depthWrite:false,transparent:true}));
  glow.scale.set(2.4,2.4,1);star.add(glow);
  const pl=new THREE.PointLight(0xffd088,6,8,2);star.add(pl);
  star.position.y=yB+H+.3;scene.add(star);
}

/* 禮物與燈籠 */
{
  const papers=[0xf3ebdc,0xe6d2ad,0xffffff,0xd8b878,0xece2cf],ribbons=[0xc9a35a,0xf7f1e6,0xb8862f];
  for(let i=0;i<13;i++){
    const w=R(.55,1.1),h=R(.4,.9),d=R(.5,1),a=i/13*Math.PI*2+R(-.15,.15),r=R(2.3,3.9);
    const gGroup=new THREE.Group(),paper=new THREE.MeshStandardMaterial({color:papers[i%5],roughness:.6}),rib=new THREE.MeshStandardMaterial({color:ribbons[i%3],roughness:.35,metalness:.4});
    gGroup.add(new THREE.Mesh(new THREE.BoxGeometry(w,h,d),paper));
    const r1=new THREE.Mesh(new THREE.BoxGeometry(w+.02,h+.02,.09),rib),r2=new THREE.Mesh(new THREE.BoxGeometry(.09,h+.02,d+.02),rib);gGroup.add(r1,r2);
    const bw=new THREE.Mesh(new THREE.TorusGeometry(.1,.035,6,14),rib);bw.position.y=h/2+.06;bw.rotation.y=.8;gGroup.add(bw);
    const gy=groundY(r);gGroup.position.set(Math.cos(a)*r,gy+h/2-.04,Math.sin(a)*r);gGroup.rotation.y=R(0,3);scene.add(gGroup);
    if(i%3===0){const sm=gGroup.clone();sm.scale.setScalar(.55);sm.position.set(Math.cos(a+.18)*(r+.5),gy+h*.55/2+h/2-.04,Math.sin(a+.18)*(r+.5));scene.add(sm)}
  }
  const frame=new THREE.MeshStandardMaterial({color:0x1b1b1f,metalness:.7,roughness:.4});
  const glass=new THREE.MeshStandardMaterial({color:0xffffff,transparent:true,opacity:.12,roughness:.1});
  [[.6,4.6,1.4],[2.3,4.4,1],[3.7,4.9,1.6],[5.2,4.3,1.1]].forEach(([a,r,s])=>{
    const g=new THREE.Group();
    const base=new THREE.Mesh(new THREE.BoxGeometry(.5,.05,.5),frame);g.add(base);
    for(const [x,z] of [[-.22,-.22],[.22,-.22],[-.22,.22],[.22,.22]]){const p=new THREE.Mesh(new THREE.BoxGeometry(.04,.72,.04),frame);p.position.set(x,.38,z);g.add(p)}
    const roof=new THREE.Mesh(new THREE.ConeGeometry(.4,.26,4),frame);roof.rotation.y=Math.PI/4;roof.position.y=.87;g.add(roof);
    const gl=new THREE.Mesh(new THREE.BoxGeometry(.42,.68,.42),glass);gl.position.y=.38;g.add(gl);
    const cd=new THREE.Mesh(new THREE.CylinderGeometry(.07,.07,.22,12),new THREE.MeshStandardMaterial({color:0xf5ead8}));cd.position.y=.14;g.add(cd);
    const fl=new THREE.Mesh(new THREE.SphereGeometry(.04,8,6),new THREE.MeshBasicMaterial({color:new THREE.Color(4,2.4,1)}));fl.scale.y=1.7;fl.position.y=.3;g.add(fl);
    const pl=new THREE.PointLight(0xffa850,1.6,4,2);pl.position.y=.35;g.add(pl);
    g.scale.setScalar(s);g.position.set(Math.cos(a)*r,groundY(r),Math.sin(a)*r);scene.add(g);
  });
}

/* ================= 粒子：發光點著色器（燈帶 & 金粉共用） ================= */
function glowMat(size){
  return new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    uniforms:{uProg:{value:1},uTime:{value:0},uSize:{value:size},uPix:{value:500},uOp:{value:1},uTint:{value:new THREE.Color(1,1,1)}},
    vertexShader:`attribute float aS;attribute vec3 aCol;uniform float uProg,uTime,uSize,uPix;uniform vec3 uTint;varying vec3 vC;varying float vA;
      void main(){vec4 mv=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;
      float vis=step(aS,uProg);float head=smoothstep(uProg-.035,uProg,aS)*vis*step(uProg,.999);
      float tw=.55+.45*sin(uTime*(3.+fract(aS*91.)*4.)+aS*157.);
      vA=vis;vC=aCol*uTint*(1.+head*2.5)*(.6+tw*.6);
      gl_PointSize=vis*uSize*(.6+tw*.6)*(1.+head*1.8)*uPix/(-mv.z);}`,
    fragmentShader:`uniform float uOp;varying vec3 vC;varying float vA;
      void main(){float d=length(gl_PointCoord-.5);float a=smoothstep(.5,0.,d);a*=a;if(vA<.5||a<.01)discard;gl_FragColor=vec4(vC*a*uOp,a*uOp);}`});
}
/* 螺旋燈帶 */
const ribGeo=new THREE.BufferGeometry();
const ribMat=glowMat(.075);ribMat.uniforms.uProg.value=0;ribMat.uniforms.uOp.value=0;
{
  const n=P.ribbonCount,pos=new Float32Array(n*3),s=new Float32Array(n),c=new Float32Array(n*3);
  for(let i=0;i<n;i++){
    const t=i/(n-1),a=t*P.ribbonTurns*Math.PI*2,r=P.treeR*Math.pow(t,.95)+.45+R(-.07,.07);
    pos.set([Math.cos(a)*r,yB+H*(1-t)*.97+.15+R(-.05,.05),Math.sin(a)*r],i*3);s[i]=t;
  }
  ribGeo.setAttribute('position',new THREE.BufferAttribute(pos,3));ribGeo.setAttribute('aS',new THREE.BufferAttribute(s,1));ribGeo.setAttribute('aCol',new THREE.BufferAttribute(c,3));
  scene.add(new THREE.Points(ribGeo,ribMat));
}
function setRibbonColors(name){
  const p=RIB[name],a=ribGeo.attributes.aCol,c=new THREE.Color();
  for(let i=0;i<a.count;i++){c.set(p[Math.floor(hash(i,9)*p.length)]);const k=hash(i,4)<.08?3.2:1.7;a.setXYZ(i,c.r*k,c.g*k,c.b*k)}
  a.needsUpdate=true;
}
/* 金粉 */
const dustMat=glowMat(.05);dustMat.uniforms.uOp.value=0;
const dust=new THREE.Points(new THREE.BufferGeometry(),dustMat);
{
  const n=P.dustCount,pos=new Float32Array(n*3),s=new Float32Array(n),c=new Float32Array(n*3).fill(1.4);
  for(let i=0;i<n;i++){const u=R(0,1.05),a=R(0,6.28),r=(P.treeR*(1-Math.min(u,1))+.3)*R(.9,1.8);pos.set([Math.cos(a)*r,yB+u*H,Math.sin(a)*r],i*3);s[i]=hash(i,5)*.9}
  dust.geometry.setAttribute('position',new THREE.BufferAttribute(pos,3));dust.geometry.setAttribute('aS',new THREE.BufferAttribute(s,1));dust.geometry.setAttribute('aCol',new THREE.BufferAttribute(c,3));
  scene.add(dust);
}

/* 下雪 */
const snowTex=radialTex([[0,'rgba(255,255,255,1)'],[.4,'rgba(255,255,255,.6)'],[1,'rgba(255,255,255,0)']],64);
function makeSnow(n,size,op,spread){
  const pos=new Float32Array(n*3),vel=new Float32Array(n);
  for(let i=0;i<n;i++){pos.set([R(-spread,spread),R(0,26),R(-spread,spread)],i*3);vel[i]=R(.5,1.3)}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));
  const m=new THREE.PointsMaterial({size,map:snowTex,transparent:true,opacity:op,depthWrite:false,color:0xf2f6ff});
  const p=new THREE.Points(g,m);p.userData={vel,spread,op};scene.add(p);return p;
}
const snow=makeSnow(P.snowCount,.12,.9,34);
const bokeh=makeSnow(260,.75,0,16);bokeh.material.opacity=0;
function stepSnow(p,dt,t,speed){
  const a=p.geometry.attributes.position.array,v=p.userData.vel,s=p.userData.spread;
  for(let i=0;i<v.length;i++){const k=i*3;a[k+1]-=v[i]*dt*speed;a[k]+=Math.sin(t*.6+i)*dt*.25;
    if(a[k+1]<0){a[k+1]=26;a[k]=R(-s,s);a[k+2]=R(-s,s)}}
  p.geometry.attributes.position.needsUpdate=true;
}

/* 愛心 */
const hTex=heartTex(),hearts=[];
function burstHearts(n=18){
  heartGlow=1;
  for(let i=0;i<n;i++){
    const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:hTex,transparent:true,depthWrite:false,opacity:0,color:new THREE.Color(1.5,1.25,1.35)}));
    const s=sample(.25,1),r=s.r+R(.4,1.6);sp.position.set(Math.cos(s.a)*r,s.y,Math.sin(s.a)*r);
    sp.userData={life:0,max:R(3.2,5),vy:R(.45,.9),ph:R(0,6),sz:R(.35,.75),x0:sp.position.x,z0:sp.position.z,delay:R(0,.6)};
    scene.add(sp);hearts.push(sp);
  }
}
function stepHearts(dt,t){
  for(let i=hearts.length-1;i>=0;i--){
    const sp=hearts[i],u=sp.userData;u.delay-=dt;if(u.delay>0)continue;u.life+=dt;const k=u.life/u.max;
    sp.position.y+=u.vy*dt;sp.position.x=u.x0+Math.sin(t*1.6+u.ph)*.25;sp.position.z=u.z0+Math.cos(t*1.3+u.ph)*.25;
    const pop=Math.min(1,u.life*5);sp.scale.setScalar(u.sz*(.6+.4*pop)*(1+.08*Math.sin(t*6+u.ph)));
    sp.material.opacity=k<.12?k/.12:k>.7?Math.max(0,(1-k)/.3):1;
    if(k>=1){scene.remove(sp);sp.material.dispose();hearts.splice(i,1)}
  }
}

/* ================= 狀態與互動 ================= */
let mode=MODES[1],lightsOn=true,lvl=0,heartGlow=0,ribT=-1,ribShow=false,heartTimer=0,spin=!reduce;
const tgt={bloom:.9,dust:0,bokeh:0,rib:0};
function setMode(i){
  mode=MODES[i];setPalette(mode.pal);
  document.querySelectorAll('#modes button').forEach((b,k)=>b.classList.toggle('on',k===i));
  ribShow=mode.ribbon;if(ribShow)dropRibbon();
}
function toggleLights(){lightsOn=!lightsOn;document.getElementById('bLight').classList.toggle('on',lightsOn);toast(lightsOn?'開燈':'關燈')}
function dropRibbon(){ribShow=true;ribT=0;ribMat.uniforms.uProg.value=0}
let toastT;
function toast(msg,ms=1600){const el=document.getElementById('toast');el.textContent=msg;el.classList.add('show');clearTimeout(toastT);toastT=setTimeout(()=>el.classList.remove('show'),ms)}

document.getElementById('modes').innerHTML=MODES.map((m,i)=>`<button data-i="${i}">${m.name} <kbd>${i+1}</kbd></button>`).join('');
document.getElementById('modes').addEventListener('click',e=>{const b=e.target.closest('button');if(b)setMode(+b.dataset.i)});
document.getElementById('bLight').onclick=toggleLights;
document.getElementById('bRibbon').onclick=dropRibbon;
document.getElementById('bHeart').onclick=()=>burstHearts();
const bSpin=document.getElementById('bSpin');bSpin.classList.toggle('on',spin);
function toggleSpin(){spin=!spin;bSpin.classList.toggle('on',spin)}
bSpin.onclick=toggleSpin;
const dbg=document.getElementById('panel');
function toggleDbg(){dbg.classList.toggle('open');document.getElementById('bDbg').classList.toggle('on',dbg.classList.contains('open'))}
document.getElementById('bDbg').onclick=toggleDbg;
document.getElementById('bGesture').onclick=()=>startGestures();
addEventListener('keydown',e=>{
  if(e.target.tagName==='TEXTAREA')return;const k=e.key.toLowerCase();
  if(k==='l')toggleLights();else if(k==='s')dropRibbon();else if(k==='h')burstHearts();
  else if(k===' '){e.preventDefault();toggleSpin()}else if(k==='d')toggleDbg();else if(k==='g')startGestures();
  else if(k>='1'&&k<='5')setMode(+k-1);
});

/* ================= 手勢（MediaPipe Hands） ================= */
const G={on:false,lm:null,lastVT:-1,snapArm:0,snapCool:0,path:[],stirCool:0,heartStart:0,heartSeen:0,heartCool:0,replaying:false,rec:null,recStart:0};
const $=id=>document.getElementById(id);
const d2=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function fire(msg){$('iLast').textContent=msg;toast(msg)}
function handleHands(hands,now){
  $('iHands').textContent=hands.length;
  if(hands.length){
    const h=hands[0],s=d2(h[0],h[9])||.1,sd=d2(h[4],h[12])/s;$('iSnap').textContent=sd.toFixed(2);
    if(sd<.35)G.snapArm=now;
    else if(sd>.85&&now-G.snapArm<280&&now>G.snapCool){toggleLights();G.snapCool=now+1000;G.snapArm=0;fire('打響指 → 開／關燈')}
    G.path.push({x:h[8].x,y:h[8].y,t:now});while(G.path.length&&now-G.path[0].t>1500)G.path.shift();
    if(G.path.length>12){
      let cx=0,cy=0;for(const p of G.path){cx+=p.x;cy+=p.y}cx/=G.path.length;cy/=G.path.length;
      let sum=0,prev=null,ext=0;
      for(const p of G.path){const a=Math.atan2(p.y-cy,p.x-cx);ext=Math.max(ext,Math.hypot(p.x-cx,p.y-cy));if(prev!==null){let da=a-prev;da=((da+Math.PI)%(2*Math.PI)+2*Math.PI)%(2*Math.PI)-Math.PI;sum+=da}prev=a}
      const turns=Math.abs(sum)/(2*Math.PI);$('iStir').textContent=turns.toFixed(2);
      if(turns>1.3&&ext>.035&&now>G.stirCool){dropRibbon();G.stirCool=now+3000;G.path=[];fire('攪拌 → 燈帶落下')}
    }
  }else{$('iSnap').textContent='–';$('iStir').textContent='–'}
  if(hands.length>=2){
    const [a,b]=hands,s=(d2(a[0],a[9])+d2(b[0],b[9]))/2,ti=d2(a[4],b[4])/s,ii=d2(a[8],b[8])/s;
    $('iHeart').textContent=ti.toFixed(2)+' / '+ii.toFixed(2);
    if(ti<.55&&ii<.55&&(a[8].y+b[8].y)<(a[4].y+b[4].y)){G.heartSeen=now;if(!G.heartStart)G.heartStart=now;if(now-G.heartStart>250&&now>G.heartCool){burstHearts(24);G.heartCool=now+2500;fire('比心 → 愛心')}}
  }else $('iHeart').textContent='–';
  if(G.heartStart&&now-G.heartSeen>200)G.heartStart=0;
  if(G.rec)G.rec.push({t:Math.round(now-G.recStart),hands:hands.map(h=>h.map(p=>[+p.x.toFixed(4),+p.y.toFixed(4),+p.z.toFixed(4)]))});
}
const prev=$('prev'),pctx=prev.getContext('2d');
function drawPreview(video,hands){
  prev.style.display='block';pctx.save();pctx.scale(-1,1);pctx.drawImage(video,-prev.width,0,prev.width,prev.height);pctx.restore();
  pctx.fillStyle='#f4c86f';
  for(const h of hands)for(const p of h){pctx.beginPath();pctx.arc((1-p.x)*prev.width,p.y*prev.height,2.5,0,7);pctx.fill()}
}
async function startGestures(){
  if(G.on){toast('手勢已開啟');return}
  const btn=$('bGesture');btn.classList.add('on');toast('正在開啟相機與手勢模型…',4000);
  const video=$('cam');
  try{
    const stream=await navigator.mediaDevices.getUserMedia({video:{width:640,height:480,facingMode:'user'}});
    video.srcObject=stream;await video.play();
  }catch(err){
    btn.classList.remove('on');
    console.error('[camera]',err);toast('開不了相機（'+(err&&err.name||'Error')+'）：請允許這個網站使用相機，並確認沒有其他 App 正在用相機。現在可以用鍵盤 L / S / H。',8000);return;
  }
  try{
    const V='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
    const vision=await import(V+'/vision_bundle.mjs');
    const files=await vision.FilesetResolver.forVisionTasks(V+'/wasm');
    const opts=d=>({baseOptions:{modelAssetPath:'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',delegate:d},runningMode:'VIDEO',numHands:2});
    try{G.lm=await vision.HandLandmarker.createFromOptions(files,opts('GPU'))}
    catch(e){console.warn('[gesture] GPU failed, using CPU',e);G.lm=await vision.HandLandmarker.createFromOptions(files,opts('CPU'))}
    G.video=video;G.on=true;if(!dbg.classList.contains('open'))toggleDbg();
    toast('手勢已開啟：打響指、攪拌、比心試試看',3000);
  }catch(err){
    btn.classList.remove('on');
    console.error('[gesture]',err);
    toast('相機已開啟，但手勢模型載入失敗：'+(err&&err.message||err),7000);
  }
}
function stepGestures(){
  if(!G.on||G.replaying||G.video.readyState<2||G.video.currentTime===G.lastVT)return;
  G.lastVT=G.video.currentTime;const now=performance.now();
  const res=G.lm.detectForVideo(G.video,now);const hands=res.landmarks||[];
  handleHands(hands,now);if(dbg.classList.contains('open'))drawPreview(G.video,hands);
}
/* 錄製 / 回放：把手勢變成 JSON 方便 debug */
$('bRec').onclick=()=>{
  if(!G.on){toast('先開啟手勢才能錄製；也可以貼上 JSON 直接回放');return}
  if(!G.rec){G.rec=[];G.recStart=performance.now();$('bRec').textContent='停止錄製'}
  else{$('json').value=JSON.stringify(G.rec);const url=URL.createObjectURL(new Blob([$('json').value],{type:'application/json'}));const a=$('bSave');a.href=url;a.click();G.rec=null;$('bRec').textContent='開始錄製';toast('已錄製，JSON 在面板裡')}
};
$('bCopy').onclick=async()=>{try{await navigator.clipboard.writeText($('json').value);toast('已複製')}catch{$('json').select();toast('已選取，按 Ctrl/⌘+C 複製')}};
$('bPlay').onclick=()=>{
  let frames;try{frames=JSON.parse($('json').value)}catch{toast('JSON 格式不對');return}
  if(!Array.isArray(frames)||!frames.length){toast('沒有可回放的資料');return}
  const t0=performance.now();toast('回放中…');G.replaying=true;G.path=[];
  frames.forEach(f=>setTimeout(()=>handleHands((f.hands||[]).map(h=>h.map(([x,y,z])=>({x,y,z}))),t0+f.t),f.t));
  setTimeout(()=>{G.replaying=false},frames[frames.length-1].t+100);
};

/* ================= 動畫循環 ================= */
function resize(){
  const w=innerWidth,h=innerHeight;renderer.setSize(w,h,false);composer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix();
  const pix=renderer.getPixelRatio()*h/(2*Math.tan(camera.fov*Math.PI/360));ribMat.uniforms.uPix.value=pix;dustMat.uniforms.uPix.value=pix;
}
addEventListener('resize',resize);resize();
const dist=()=>innerWidth/innerHeight<.8?P.camDistPortrait:P.camDist;
let intro=reduce?1:0,theta=.6;
camera.position.set(Math.sin(theta)*dist(),P.camHeight,Math.cos(theta)*dist());
const clock=new THREE.Clock();const lc=lightMesh.instanceColor.array;
function tick(){
  const dt=Math.min(clock.getDelta(),.05),t=clock.elapsedTime;
  if(intro<1){
    intro=Math.min(1,intro+dt/4);const e=1-Math.pow(1-intro,3);theta+=dt*.15*(1-e);
    const r=THREE.MathUtils.lerp(30,dist(),e),y=THREE.MathUtils.lerp(9,P.camHeight,e);
    camera.position.set(Math.sin(theta)*r,y,Math.cos(theta)*r);
  }
  controls.autoRotate=spin&&intro>=1;controls.update();
  /* 燈：由下往上點亮 + 閃爍 */
  const sweep=reduce?1.2:Math.min(1.2,t*.45);
  lvl+=((lightsOn?mode.level:.03)-lvl)*Math.min(1,dt*4);heartGlow=Math.max(0,heartGlow-dt*.25);
  for(let i=0;i<lights.n;i++){
    const on=THREE.MathUtils.smoothstep(sweep,lights.u[i],lights.u[i]+.08)*lvl*(.65+.35*Math.sin(t*lights.sp[i]+lights.ph[i]));
    const k=i*3;for(let j=0;j<3;j++)lc[k+j]=(lights.base[k+j]*(1-heartGlow)+lights.pink[k+j]*heartGlow)*on+.04;
  }
  lightMesh.instanceColor.needsUpdate=true;
  treeGlow.intensity=3+lvl*16;treeGlow.color.set(mode.pal==='pink'||heartGlow>.3?0xff9ec0:0xffb560);
  star.rotation.y=t*.6;star.position.y=yB+H+.3+Math.sin(t*1.5)*.04;
  /* 模式過渡 */
  tgt.bloom=mode.bloom*(lightsOn?1:.5);tgt.dust=mode.dust*(lightsOn?1:.2);tgt.bokeh=mode.bokeh;tgt.rib=ribShow&&lightsOn?1:0;
  const ease=Math.min(1,dt*2.5);
  bloom.strength+=(tgt.bloom-bloom.strength)*ease;
  dustMat.uniforms.uOp.value+=(tgt.dust-dustMat.uniforms.uOp.value)*ease;dust.rotation.y=t*.06;
  bokeh.material.opacity+=(tgt.bokeh*.35-bokeh.material.opacity)*ease;
  scene.fog.density+=((mode.bokeh?.024:.017)-scene.fog.density)*ease;
  ribMat.uniforms.uOp.value+=(tgt.rib-ribMat.uniforms.uOp.value)*ease;
  if(ribT>=0){ribT+=dt;ribMat.uniforms.uProg.value=Math.min(1,ribT/2.8);if(ribT>2.8)ribT=-1}
  ribMat.uniforms.uTime.value=dustMat.uniforms.uTime.value=t;
  stepSnow(snow,dt,t,mode.snow);if(bokeh.material.opacity>.01)stepSnow(bokeh,dt,t,.5);
  if(mode.hearts&&lightsOn){heartTimer-=dt;if(heartTimer<0){burstHearts(4);heartTimer=1.6;heartGlow=Math.max(heartGlow,.6)}}
  stepHearts(dt,t);stepGestures();
  composer.render();requestAnimationFrame(tick);
}
setMode(1);ribShow=false;
/* 介面幾秒沒動就自動隱藏，移動滑鼠或點一下再出現 */
const ui=document.getElementById('ui');let idle;
function wake(){ui.classList.remove('hide');clearTimeout(idle);idle=setTimeout(()=>{if(!ui.matches(':hover'))ui.classList.add('hide')},2500)}

requestAnimationFrame(()=>{tick();document.getElementById('load').classList.add('done')});
