/* Original offline WebGL apartment walkthrough. All geometry is fictional.
   First-person navigation, collision, animated proximity doors, mobile controls. */
const WareefTour=(()=>{
 let instance=null;
 const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
 const radians=Math.PI/180;
 function markup(id){return '<div class="tour-shell"><div class="tour-canvas-wrap" dir="ltr"><canvas id="tourCanvas" tabindex="0" aria-label="جولة داخل الوحدة. اسحب للنظر، انقر على الباب لفتحه، أو على الأرض للمشي."></canvas><div class="tour-overlay"><span class="tour-room" id="tourRoom">مدخل الشقة</span><span id="tourDoor" class="tour-message">اقترب من الباب ليفتح تلقائياً</span></div><div class="tour-crosshair" aria-hidden="true">+</div><div class="tour-minimap"><div class="tour-map-room top-left">نوم</div><div class="tour-map-room top-right">حمام</div><div class="tour-map-room bottom-left">معيشة</div><div class="tour-map-room bottom-right">مطبخ</div><i id="tourDot"></i></div><div class="tour-intro" id="tourIntro"><span>جولة داخل الوحدة '+id+'</span></div><div class="tour-controls" dir="ltr"><div class="tour-movement"><button type="button" data-move="forward" aria-label="للأمام">↑</button><div><button type="button" data-move="left" aria-label="يسار">←</button><button type="button" data-move="back" aria-label="للخلف">↓</button><button type="button" data-move="right" aria-label="يمين">→</button></div></div><div class="tour-look"><button type="button" data-move="turnLeft" aria-label="دور الكاميرا يسار">⟲</button><button type="button" data-move="turnRight" aria-label="دور الكاميرا يمين">⟳</button></div></div></div><div class="tour-footer" dir="rtl"><p><b>جولة تفاعلية توضيحية</b> · الأسهم أو WASD للحركة، والسحب لتدوير الكاميرا. الأبواب تفتح عند الاقتراب.</p><button type="button" class="btn outline" id="tourReset">إعادة الجولة</button><button type="button" class="btn outline" onclick="customerUnitDetail(&quot;'+id+'&quot;)">العودة للصور والتفاصيل</button></div><p class="muted small">المخطط والمفروشات نموذج أصلي للمحاكاة وليس مخطط الوحدة الفعلي من شركة ليوان.</p></div>'}
 const vec=(x,y,z)=>[x,y,z], sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a.reduce((t,v,i)=>t+v*b[i],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],norm=a=>{let m=Math.hypot(...a)||1;return a.map(v=>v/m)};
 function mul(a,b){const c=new Float32Array(16);for(let col=0;col<4;col++)for(let row=0;row<4;row++)for(let k=0;k<4;k++)c[col*4+row]+=a[k*4+row]*b[col*4+k];return c}
 function perspective(fov,ar,n,f){let q=1/Math.tan(fov/2);return new Float32Array([q/ar,0,0,0,0,q,0,0,0,0,(f+n)/(n-f),-1,0,0,2*f*n/(n-f),0])}
 function look(eye,at){const z=norm(sub(eye,at)),x=norm(cross([0,1,0],z)),y=cross(z,x);return new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1])}
 function model(x,y,z,w,h,d,a=0){const c=Math.cos(a),s=Math.sin(a);return new Float32Array([c*w,0,-s*w,0,0,h,0,0,s*d,0,c*d,0,x,y,z,1])}
 const color=h=>[parseInt(h.slice(1,3),16)/255,parseInt(h.slice(3,5),16)/255,parseInt(h.slice(5,7),16)/255];
 const palette={wall:'#f0e6d7',ceiling:'#f8f4ec',floor:'#d9c5ad',wood:'#876145',dark:'#473b32',ivory:'#e7dfd0',fabric:'#d1b99d',glass:'#aac4cf',gold:'#bd9763',white:'#fbf7ef',stone:'#d3bca4',green:'#67836a',black:'#323437'};
 const objects=[],walls=[],doors=[];
 function cube(x,y,z,w,h,d,c,mat=0,angle=0,collision=false){objects.push({x,y,z,w,h,d,c:color(c),mat,angle});if(collision)walls.push({x0:x-w/2,x1:x+w/2,z0:z-d/2,z1:z+d/2})}
 function wallX(x,z0,z1){cube(x,1.48,(z0+z1)/2,.16,2.96,z1-z0,palette.wall,0,0,true)}
 function wallZ(z,x0,x1){cube((x0+x1)/2,1.48,z,x1-x0,2.96,.16,palette.wall,0,0,true)}
 function lintelX(x,z0,z1){cube(x,2.66,(z0+z1)/2,.18,.60,z1-z0,palette.wall);cube(x,1.15,z0,.23,2.3,.08,palette.wood,1);cube(x,1.15,z1,.23,2.3,.08,palette.wood,1);cube(x,2.29,(z0+z1)/2,.22,.09,z1-z0,palette.wood,1)}
 function addDoor(name,x,z,len,angle,turn){doors.push({name,x,z,len,angle,turn,progress:0,manual:0})}
 function build(){
  objects.length=walls.length=doors.length=0;
  // Apartment footprint: hallway with a room pair on either side.
  cube(0,-.10,.25,11.9,.20,11.3,palette.floor,2);cube(0,3.02,.25,11.9,.15,11.3,palette.ceiling);
  cube(0,-.10,6.28,1.9,.20,1.4,'#d3cbc0',2);
  wallZ(5.6,-5.85,-.65);wallZ(5.6,.65,5.85);
  cube(0,2.68,5.6,1.3,.56,.18,palette.wall);cube(-.63,1.15,5.6,.09,2.3,.22,palette.wood,1);cube(.63,1.15,5.6,.09,2.3,.22,palette.wood,1);
  addDoor('باب الدخول',-.59,5.6,1.18,0,Math.PI*.5);
  wallZ(-5.1,-5.85,5.85);
  // Exterior side walls split around tall picture windows. Glass is a light opaque vista in the schematic.
  for(const x of [-5.8,5.8]){
   wallX(x,-5.1,-4.6);wallX(x,-1.3,1.2);wallX(x,4.8,5.6);
   for(const [a,b] of [[-4.6,-1.3],[1.2,4.8]]){
    cube(x,.48,(a+b)/2,.16,.96,b-a,palette.wall,0,0,true);cube(x,2.72,(a+b)/2,.16,.5,b-a,palette.wall);
    cube(x,1.78,(a+b)/2,.12,1.65,b-a,palette.glass,4,0,true);
    for(const z of [a,(a+b)/2,b])cube(x,1.8,z,.18,1.73,.055,palette.dark);
    cube(x,.96,(a+b)/2,.2,.07,b-a,palette.dark);cube(x,2.62,(a+b)/2,.2,.07,b-a,palette.dark);
   }
  }
  for(const x of [-1.25,1.25]){
   wallX(x,-5.1,-3.75);wallX(x,-2.50,2.15);wallX(x,3.4,5.6);
   lintelX(x,-3.75,-2.50);lintelX(x,2.15,3.4);
   addDoor(x<0?'باب غرفة النوم':'باب دورة المياه',x,-3.72,1.19,-Math.PI/2,x<0?-Math.PI/2:Math.PI/2);
   addDoor(x<0?'باب المعيشة':'باب المطبخ',x,2.19,1.17,-Math.PI/2,x<0?-Math.PI/2:Math.PI/2);
  }
  wallZ(.5,-5.8,-1.25);wallZ(.5,1.25,5.8);
  // Warm skirting and corridor console.
  cube(-1.15,.12,-.3,.05,.20,4.1,palette.wood,1);cube(1.15,.12,-.3,.05,.20,4.1,palette.wood,1);
  cube(.78,.44,4.65,.52,.85,.78,palette.wood,1,0,true);cube(.79,.90,4.65,.58,.08,.86,palette.stone,2);
  cube(0,.013,0,1.65,.028,4.1,'#c3af97',3);
  for(const z of [-3.8,-.8,2.1,4.6])cube(0,2.88,z,.45,.05,.45,'#ffefd1');
  // Living room: rug, upholstered sofa, pillows, coffee table and TV.
  cube(-3.65,.015,3.1,3.6,.03,2.7,'#c9b69c',3);
  cube(-4.85,.36,3.2,.88,.55,2.65,palette.ivory,3,0,true);cube(-5.28,.86,3.2,.20,.92,2.7,palette.ivory,3);
  for(const z of [2.02,4.38])cube(-4.80,.73,z,.9,.42,.24,palette.ivory,3);
  for(const z of [2.5,3.2,3.9]){cube(-4.86,.62,z,.71,.14,.65,'#e7ddcd',3);cube(-5.08,.89,z,.19,.48,.53,'#dbcbb1',3)}
  cube(-3.6,.28,3.25,1.11,.50,.75,palette.wood,1,0,true);cube(-3.6,.55,3.25,1.28,.09,.90,palette.stone,2);cube(-3.47,.64,3.25,.13,.12,.13,palette.green);
  cube(-2.60,.29,4.86,1.48,.49,.34,palette.wood,1,0,true);cube(-2.60,1.27,5.37,1.5,.86,.07,palette.black);
  cube(-5.15,.39,1.24,.35,.7,.35,'#867c65',2);for(let i=0;i<4;i++)cube(-5.15+(i%2-.5)*.18,.9+i*.12,1.24+(i%3-1)*.12,.28,.35,.16,palette.green,0,i*.45);
  // Bedroom.
  cube(-3.65,.013,-2.55,3.5,.025,3.8,'#c4b297',3);
  cube(-4.20,.32,-3.25,2.22,.58,2.54,palette.wood,1,0,true);cube(-4.20,.69,-3.25,2.12,.31,2.42,'#f3e9da',3);
  cube(-4.20,.97,-4.46,2.24,.95,.18,palette.fabric,3);
  cube(-4.20,.87,-2.96,2.05,.14,1.75,'#d5c3aa',3);
  for(const x of [-4.75,-3.65])cube(x,.92,-4.03,.9,.22,.65,'#fcf7ed',3);
  cube(-2.7,.38,-4.45,.62,.69,.58,palette.wood,1,0,true);cube(-2.7,.77,-4.45,.07,.19,.07,palette.gold);cube(-2.7,.92,-4.45,.28,.2,.28,'#ead7ac');
  cube(-2.08,1.18,-.28,1.4,2.25,.58,palette.wood,1,0,true);cube(-2.08,1.14,-.59,.02,2.15,.035,palette.dark);
  // Kitchen: oak cabinetry, stone counter, refrigerator, island.
  cube(4.92,.48,3.18,1.38,.94,3.5,palette.wood,1,0,true);cube(4.86,.99,3.18,1.55,.12,3.6,palette.stone,2);
  cube(5.35,1.72,3.18,.55,1.08,3.35,palette.wood,1);
  for(let i=0;i<5;i++)cube(4.2,.51,1.85+i*.65,.03,.77,.025,palette.dark);
  cube(4.48,1.09,3.85,.65,.055,.60,palette.black);for(const z of [3.68,4.01])for(const x of [4.35,4.6])cube(x,1.13,z,.13,.035,.13,'#8b9090');
  cube(4.56,1.07,2.37,.65,.06,.55,'#868f8f');cube(4.92,1.28,2.37,.075,.35,.075,palette.gold);
  cube(2.96,.46,3.4,1.17,.88,1.8,palette.wood,1,0,true);cube(2.96,.94,3.4,1.36,.12,1.96,palette.stone,2);
  for(const z of [2.85,3.85]){cube(2.05,.37,z,.38,.73,.38,palette.wood,1,0,true);cube(2.05,.78,z,.45,.13,.45,palette.ivory,3)}
  cube(4.93,1.05,5.04,1.0,2.07,.75,'#9aa1a1',0,0,true);cube(4.40,1.14,5.05,.055,.73,.05,palette.dark);
  // Bath: tile floor, vanity, mirror, shower, toilet.
  cube(3.53,.013,-2.29,4.35,.03,5.37,'#d0c4b5',2);
  cube(4.95,.43,-1.0,1.36,.82,1.2,palette.wood,1,0,true);cube(4.95,.89,-1.0,1.48,.13,1.32,palette.stone,2);
  cube(4.80,.97,-1.0,.67,.08,.65,'#f8f8f4');cube(5.3,1.2,-1,.06,.35,.06,palette.gold);
  cube(5.67,1.77,-1.0,.07,1.12,1.38,'#b6c5ca',4);
  cube(4.65,.08,-4.00,1.90,.15,1.94,'#e4dbcf',2,0,true);cube(5.55,1.05,-4.0,.08,2.1,1.95,'#d9ddd7',4);cube(4.68,1.55,-4.9,1.75,2.75,.09,'#d8c5ae',2);
  cube(4.4,1.92,-4.73,.88,.09,.09,palette.gold);cube(4.22,1.87,-4.55,.18,.06,.18,palette.gold);
  cube(2.05,.32,-4.3,.6,.57,.73,'#f7f5ef',0,0,true);cube(2.05,.66,-4.62,.66,.85,.25,'#f7f5ef');cube(2.05,.62,-4.20,.59,.1,.62,'#fdfcf9');
  for(const [x,z] of [[-3.5,2.8],[-3.7,-2.6],[3.6,3.3],[3.7,-2.4]])cube(x,2.89,z,1.1,.05,.62,'#fff1d8');
 }
 // Position/face normals for a centered cube.
 const verts=[];
 function quad(n,a,b,c,d){for(const p of [a,b,c,a,c,d])verts.push(...p,...n)}
 const k=.5;
 quad([0,0,1],[-k,-k,k],[k,-k,k],[k,k,k],[-k,k,k]);quad([0,0,-1],[k,-k,-k],[-k,-k,-k],[-k,k,-k],[k,k,-k]);
 quad([1,0,0],[k,-k,k],[k,-k,-k],[k,k,-k],[k,k,k]);quad([-1,0,0],[-k,-k,-k],[-k,-k,k],[-k,k,k],[-k,k,-k]);
 quad([0,1,0],[-k,k,k],[k,k,k],[k,k,-k],[-k,k,-k]);quad([0,-1,0],[-k,-k,-k],[k,-k,-k],[k,-k,k],[-k,-k,k]);
 function unmount(){if(instance){instance.destroy();instance=null}}
 function mount(){
  unmount();const canvas=document.querySelector('#tourCanvas');if(!canvas)return;const gl=canvas.getContext('webgl',{antialias:true,alpha:false,preserveDrawingBuffer:false});
  if(!gl){document.querySelector('.tour-canvas-wrap').classList.add('tour-fallback');document.querySelector('#tourDoor').textContent='هذا المتصفح لا يدعم WebGL. استخدم الصور والتفاصيل بدلاً من ذلك.';return}
  build();
  function shader(type,src){const sh=gl.createShader(type);gl.shaderSource(sh,src);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));return sh}
  const vs=shader(gl.VERTEX_SHADER,'attribute vec3 aPos;attribute vec3 aNormal;uniform mat4 uVP,uModel;varying vec3 vWorld,vNormal;void main(){vec4 w=uModel*vec4(aPos,1.);vWorld=w.xyz;vNormal=normalize(mat3(uModel)*aNormal);gl_Position=uVP*w;}');
  const fs=shader(gl.FRAGMENT_SHADER,'precision mediump float;uniform vec3 uColor;uniform float uMat;varying vec3 vWorld,vNormal;float noise(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}void main(){vec3 n=normalize(vNormal);float direct=max(0.,dot(n,normalize(vec3(-0.45,.82,.45))));float light=.73+direct*.26;vec3 c=uColor;float grain=(noise(vWorld.xz*120.+vWorld.y*90.)-.5)*.025;if(uMat>.5&&uMat<1.5){float wood=sin(vWorld.y*75.+sin(vWorld.x*12.)*4.+vWorld.z*25.);c*=.95+wood*.045;}if(uMat>1.5&&uMat<2.5){vec2 tile=abs(fract(vWorld.xz*1.4)-.5);if(abs(n.y)>.5&&max(tile.x,tile.y)>.478)c*=.85;c*=.99+sin(vWorld.x*20.+vWorld.z*9.)*.018;}if(uMat>2.5&&uMat<3.5)c*=.97+grain;if(uMat>3.5){c=mix(c,vec3(.92,.94,.91),clamp(vWorld.y*.16,0.,.35));light=1.;}c*=light;c+=vec3(grain);float ao=smoothstep(0.,.35,vWorld.y);c*=.91+.09*ao;gl_FragColor=vec4(c,1.);}');
  const pr=gl.createProgram();gl.attachShader(pr,vs);gl.attachShader(pr,fs);gl.linkProgram(pr);if(!gl.getProgramParameter(pr,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(pr));gl.useProgram(pr);
  const buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(verts),gl.STATIC_DRAW);
  const pa=gl.getAttribLocation(pr,'aPos'),na=gl.getAttribLocation(pr,'aNormal');gl.enableVertexAttribArray(pa);gl.enableVertexAttribArray(na);gl.vertexAttribPointer(pa,3,gl.FLOAT,false,24,0);gl.vertexAttribPointer(na,3,gl.FLOAT,false,24,12);
  const vp=gl.getUniformLocation(pr,'uVP'),mm=gl.getUniformLocation(pr,'uModel'),cc=gl.getUniformLocation(pr,'uColor'),mt=gl.getUniformLocation(pr,'uMat');
  gl.enable(gl.DEPTH_TEST);gl.clearColor(.82,.87,.90,1);
  const player={x:0,z:6.45,yaw:0,pitch:0};let intro=1.0,last=performance.now(),raf=0,dead=false,drag=null,mouseTarget=null,clickMessage='',clickUntil=0;
  const held=new Set(),keys={ArrowUp:'forward',w:'forward',W:'forward',ArrowDown:'back',s:'back',S:'back',ArrowLeft:'turnLeft',ArrowRight:'turnRight',a:'left',A:'left',d:'right',D:'right'};
  const activeRoom=document.querySelector('#tourRoom'),msg=document.querySelector('#tourDoor'),dotEl=document.querySelector('#tourDot'),introEl=document.querySelector('#tourIntro'),reset=document.querySelector('#tourReset');
  function renderCube(o){gl.uniformMatrix4fv(mm,false,model(o.x,o.y,o.z,o.w,o.h,o.d,o.angle||0));gl.uniform3fv(cc,o.c);gl.uniform1f(mt,o.mat||0);gl.drawArrays(gl.TRIANGLES,0,36)}
  function doorObj(d){const ang=d.angle+d.turn*d.progress;return {x:d.x+Math.cos(ang)*d.len/2,y:1.14,z:d.z-Math.sin(ang)*d.len/2,w:d.len,h:2.24,d:.082,c:color(palette.wood),mat:1,angle:ang}}
  function blocked(x,z){const r=.19;if(x< -5.6||x>5.6||z< -4.92||z>6.65)return true;for(const w of walls)if(x+r>w.x0&&x-r<w.x1&&z+r>w.z0&&z-r<w.z1)return true;
    for(const d of doors){if(d.progress>.72)continue;const o=doorObj(d),dx=x-o.x,dz=z-o.z,c=Math.cos(o.angle),s=Math.sin(o.angle),lx=dx*c-dz*s,lz=dx*s+dz*c;if(Math.abs(lx)<o.w/2+r&&Math.abs(lz)<o.d/2+r)return true}return false}
  function resize(){const r=canvas.getBoundingClientRect(),d=Math.min(devicePixelRatio||1,1.5);canvas.width=Math.max(1,r.width*d);canvas.height=Math.max(1,r.height*d);gl.viewport(0,0,canvas.width,canvas.height)}
  function resetTour(){Object.assign(player,{x:0,z:6.45,yaw:0,pitch:0});mouseTarget=null;doors.forEach(d=>{d.progress=0;d.manual=0;d.closedUntil=0});intro=1;introEl?.classList.remove('done')}
  function tick(now){
   if(dead)return;const dt=Math.min(.05,(now-last)/1000);last=now;
   if(intro>0){intro=Math.max(0,intro-dt*.73);player.z=4.65+1.8*intro;if(intro===0)introEl?.classList.add('done')}
   if(held.size){intro=0;introEl?.classList.add('done')}
   if(held.has('turnLeft'))player.yaw-=dt*1.7;if(held.has('turnRight'))player.yaw+=dt*1.7;
   if(held.size)mouseTarget=null;
   if(mouseTarget){const dx=mouseTarget.x-player.x,dz=mouseTarget.z-player.z,d=Math.hypot(dx,dz);if(d<.16)mouseTarget=null;else{const step=Math.min(d,dt*2.05),nx=player.x+dx/d*step,nz=player.z+dz/d*step;if(!blocked(nx,player.z))player.x=nx;else if(blocked(nx,nz))mouseTarget=null;if(!blocked(player.x,nz))player.z=nz}}
   const front=(held.has('forward')?1:0)-(held.has('back')?1:0),side=(held.has('right')?1:0)-(held.has('left')?1:0),speed=2.05*dt/Math.max(1,Math.hypot(front,side));
   const dx=(Math.sin(player.yaw)*front+Math.cos(player.yaw)*side)*speed,dz=(-Math.cos(player.yaw)*front+Math.sin(player.yaw)*side)*speed;
   if(!blocked(player.x+dx,player.z))player.x+=dx;if(!blocked(player.x,player.z+dz))player.z+=dz;
   let nearest=null,nearestDist=99;
   for(const d of doors){const cx=d.x+Math.cos(d.angle)*d.len/2,cz=d.z-Math.sin(d.angle)*d.len/2,dist=Math.hypot(player.x-cx,player.z-cz);if(dist<nearestDist){nearestDist=dist;nearest=d}
    const open=(d.closedUntil||0)<now&&(dist<1.65||d.progress>.65&&dist<2.30||d.manual>now);d.progress=clamp(d.progress+(open?1:-1)*dt*1.65,0,1)}
   const eye=[player.x,1.63,player.z],dir=[Math.sin(player.yaw)*Math.cos(player.pitch),Math.sin(player.pitch),-Math.cos(player.yaw)*Math.cos(player.pitch)],target=eye.map((v,i)=>v+dir[i]);
   gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.uniformMatrix4fv(vp,false,mul(perspective(68*radians,canvas.width/canvas.height,.035,36),look(eye,target)));
   for(const o of objects)renderCube(o);
   for(const d of doors){const o=doorObj(d);renderCube(o);const a=o.angle;renderCube({x:d.x+Math.cos(a)*d.len*.84,y:1.02,z:d.z-Math.sin(a)*d.len*.84,w:.13,h:.055,d:.18,c:color(palette.gold),mat:0,angle:a})}
   const room=player.z>5.6?'مدخل الشقة':player.x< -1.3?(player.z>.5?'غرفة المعيشة':'غرفة النوم'):player.x>1.3?(player.z>.5?'المطبخ':'دورة المياه'):'الممر الداخلي';if(activeRoom)activeRoom.textContent=room;
   if(msg)msg.textContent=clickUntil>now?clickMessage:nearestDist<1.65?nearest.name+(nearest.progress>.85?' مفتوح':' يفتح تلقائياً'):'انقر على الباب أو اقترب منه لفتحه';
   if(dotEl){dotEl.style.left=clamp((player.x+5.85)/11.7*100,3,97)+'%';dotEl.style.top=clamp((player.z+5.1)/11.8*100,3,97)+'%';dotEl.style.transform='translate(-50%,-50%) rotate('+player.yaw+'rad)'}
   raf=requestAnimationFrame(tick)
  }
  function keydown(e){const k=keys[e.key];if(!k)return;e.preventDefault();held.add(k)}function keyup(e){held.delete(keys[e.key])}
  function ray(e){const r=canvas.getBoundingClientRect(),ndcX=(e.clientX-r.left)/r.width*2-1,ndcY=1-(e.clientY-r.top)/r.height*2,f=Math.tan(34*radians),a=r.width/r.height,fw=[Math.sin(player.yaw)*Math.cos(player.pitch),Math.sin(player.pitch),-Math.cos(player.yaw)*Math.cos(player.pitch)],rt=[Math.cos(player.yaw),0,Math.sin(player.yaw)],up=cross(rt,fw);return {o:[player.x,1.63,player.z],v:norm(fw.map((n,i)=>n+rt[i]*ndcX*f*a+up[i]*ndcY*f))}}
  function rayBox(r,o){const c=Math.cos(o.angle||0),s=Math.sin(o.angle||0),delta=[r.o[0]-o.x,r.o[1]-o.y,r.o[2]-o.z],origin=[delta[0]*c-delta[2]*s,delta[1],delta[0]*s+delta[2]*c],dir=[r.v[0]*c-r.v[2]*s,r.v[1],r.v[0]*s+r.v[2]*c],half=[o.w/2,o.h/2,o.d/2];let a=0,b=100;for(let i=0;i<3;i++){if(Math.abs(dir[i])<.000001){if(Math.abs(origin[i])>half[i])return Infinity;continue;}const t1=(-half[i]-origin[i])/dir[i],t2=(half[i]-origin[i])/dir[i];a=Math.max(a,Math.min(t1,t2));b=Math.min(b,Math.max(t1,t2));if(a>b)return Infinity;}return a}
  function doorHit(e){const r=ray(e);let hit=null,t=Infinity;for(const d of doors){const n=rayBox(r,doorObj(d));if(n<t){t=n;hit=d}}if(!hit||t>5.5)return null;for(const obj of objects){if(rayBox(r,obj)<t-.03)return null}return hit}
  function interact(e){const d=doorHit(e);if(d){const now=performance.now();if(d.progress>.7){d.manual=0;d.closedUntil=now+3800;clickMessage=d.name+' يُغلق'}else{d.closedUntil=0;d.manual=now+6500;clickMessage=d.name+' يفتح'}clickUntil=now+2500;mouseTarget=null;return}const r=ray(e);if(r.v[1]<-.1){const t=-r.o[1]/r.v[1];if(t<6){const x=r.o[0]+r.v[0]*t,z=r.o[2]+r.v[2]*t;if(!blocked(x,z))mouseTarget={x,z}}}}
  function down(e){canvas.focus();canvas.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,yaw:player.yaw,pitch:player.pitch};intro=0;introEl?.classList.add('done')}
  function move(e){if(!drag){canvas.style.cursor=doorHit(e)?'pointer':'grab';return;}player.yaw=drag.yaw+(e.clientX-drag.x)*.006;player.pitch=clamp(drag.pitch-(e.clientY-drag.y)*.005,-.72,.72)}
  function up(e){if(drag&&e?.type==='pointerup'&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<5)interact(e);drag=null}
  const buttons=[...document.querySelectorAll('[data-move]')],handlers=[];
  for(const b of buttons){const start=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);held.add(b.dataset.move);b.classList.add('active')},stop=()=>{held.delete(b.dataset.move);b.classList.remove('active')};b.addEventListener('pointerdown',start);b.addEventListener('pointerup',stop);b.addEventListener('pointercancel',stop);handlers.push([b,start,stop])}
  const events={pointerdown:down,pointermove:move,pointerup:up,pointercancel:up};for(const [k,v] of Object.entries(events))canvas.addEventListener(k,v);
  window.addEventListener('keydown',keydown);window.addEventListener('keyup',keyup);reset?.addEventListener('click',resetTour);
  const ro=new ResizeObserver(resize);ro.observe(canvas);resize();raf=requestAnimationFrame(tick);
  instance={destroy(){dead=true;cancelAnimationFrame(raf);ro.disconnect();window.removeEventListener('keydown',keydown);window.removeEventListener('keyup',keyup);reset?.removeEventListener('click',resetTour);for(const [k,v] of Object.entries(events))canvas.removeEventListener(k,v);for(const [b,a,z] of handlers){b.removeEventListener('pointerdown',a);b.removeEventListener('pointerup',z);b.removeEventListener('pointercancel',z)}gl.deleteBuffer(buf);gl.deleteProgram(pr);gl.deleteShader(vs);gl.deleteShader(fs)}};
 }
 return {markup,mount,unmount};
})();
