/* Original architectural GLB assets, locally hosted. The existing schematic
   editor remains available for imported meshes and custom region drawing. */
(()=>{
const legacy={mount:Wareef3D.mount,unmount:Wareef3D.unmount};
let current=null,serial=0;
const cache=new Map(), cameraCache=new Map();
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const sub=(a,b)=>a.map((v,i)=>v-b[i]), dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0), cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]], norm=a=>{const l=Math.hypot(...a)||1;return a.map(x=>x/l)};
function multiply(a,b){const c=new Float32Array(16);for(let i=0;i<4;i++)for(let j=0;j<4;j++)for(let k=0;k<4;k++)c[i*4+j]+=a[k*4+j]*b[i*4+k];return c}
function look(eye,at){const z=norm(sub(eye,at)),x=norm(cross([0,1,0],z)),y=cross(z,x);return new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1])}
function persp(a){const f=1/Math.tan(36*Math.PI/360),n=.1,z=180;return new Float32Array([f/a,0,0,0,0,f,0,0,0,0,(z+n)/(n-z),-1,0,0,2*z*n/(n-z),0])}
function decode(buffer,project){
 const d=new DataView(buffer),jlen=d.getUint32(12,true),g=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,jlen))),base=28+jlen;
 if(d.getUint32(0,true)!==0x46546c67)throw Error('Invalid GLB');
 const read=i=>{const a=g.accessors[i],v=g.bufferViews[a.bufferView],n=a.type==='VEC3'?3:1,s={5126:4,5125:4,5123:2,5121:1}[a.componentType],stride=v.byteStride||n*s,off=base+(v.byteOffset||0)+(a.byteOffset||0);const get=p=>a.componentType===5126?d.getFloat32(p,true):a.componentType===5125?d.getUint32(p,true):a.componentType===5123?d.getUint16(p,true):d.getUint8(p);
 return Array.from({length:a.count},(_,j)=>n===1?get(off+j*stride):Array.from({length:n},(_,k)=>get(off+j*stride+k*s)))};
 const result=[];
 function append(node,name,transformY=y=>y){
  for(const p of g.meshes[node.mesh].primitives){const vertices=read(p.attributes.POSITION),ix=p.indices===undefined?vertices.map((_,i)=>i):read(p.indices),material=g.materials[p.material]?.pbrMetallicRoughness||{},color=name.startsWith('tree-')?[.39,.48,.33]:(material.baseColorFactor?.slice(0,3)||[.8,.76,.7]),rough=material.roughnessFactor??.75,points=vertices.map(v=>[v[0],transformY(v[1]),v[2]]),min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity],arr=[];
   for(const v of points)for(let k=0;k<3;k++){min[k]=Math.min(min[k],v[k]);max[k]=Math.max(max[k],v[k])}
   for(let i=0;i<ix.length;i+=3){const a=points[ix[i]],b=points[ix[i+1]],c=points[ix[i+2]],n=norm(cross(sub(b,a),sub(c,a)));for(const v of [a,b,c])arr.push(...v,...n)}
   result.push({name,color,rough,min,max,verts:new Float32Array(arr)})
  }
 }
 for(const n of g.nodes){if(n.mesh===undefined)continue;const name=n.name||'';
  if(project==='najd'){
   if(name==='core'){append(n,name,y=>.6+(y-.6)*7/5);continue}
   if(/^(roof|parapet|penthouse)/.test(name)){append(n,name,y=>y+6.6);continue}
   if(name==='slab-4'){append(n,'slab-5',y=>y+3.3);append(n,'slab-6',y=>y+6.6)}
   if(/^(unit|mullion|balcony|rail(?:-top)?|fin|shade)-5-/.test(name)){
    append(n,name.replace(/-5-/,'-6-'),y=>y+3.3);append(n,name.replace(/-5-/,'-7-'),y=>y+6.6)
   }
  }
  append(n,name)
 }
 return result
}
async function getModel(project){if(!cache.has(project))cache.set(project,fetch('./assets/'+project+'.glb').then(r=>{if(!r.ok)throw Error('Missing model');return r.arrayBuffer()}).then(b=>decode(b,project)).catch(e=>{cache.delete(project);throw e}));return cache.get(project)}
// 14 window bays per level, grouped into eleven existing demo units,
// including larger corner apartments. No mock status data is introduced.
function unitNo(name){const m=name.match(/^unit-(\d+)-(.*)$/);if(!m)return null;let no,side=m[2];if(/^1-[1-4]$/.test(side))no=+side.slice(2);else if(/^-1-[1-4]$/.test(side))no=4+ +side.slice(3);else if(/^side-1-[0-2]$/.test(side))no=side.endsWith('2')?10:9;else if(/^side--1-[0-2]$/.test(side))no=11;return no?[+m[1],no]:null}
function mount(options){
 const original=document.querySelector('#wareef-model-canvas');if(!original)return;
 const key=options.project==='najd'?'najd':'livein',view=key+'-'+options.block,camera=cameraCache.get(view)||{yaw:.56,pitch:.34,zoom:1};cameraCache.set(view,camera);
 // Keep the original canvas intact until the GLB and WebGL have initialized.
 const canvas=original.cloneNode();canvas.id='wareef-architecture-canvas';canvas.classList.add('architecture-canvas');original.after(canvas);original.hidden=true;
 const gl=canvas.getContext('webgl',{alpha:true,antialias:true,preserveDrawingBuffer:false}),ctx=gl?null:canvas.getContext('2d');if(!gl&&!ctx){canvas.remove();original.hidden=false;return legacy.mount(options)}
 const token=++serial;let dead=false,raf=0,drag=null,hover=null,eye=[0,0,0],width=1,height=1,meshes=[],buffers=[],program=null,observer=null;
 const parent=canvas.parentElement,info=parent.querySelector('#model3d-info'),cap=parent.querySelector('.model3d-caption'),facing=parent.querySelector('#model3d-facing'),buttons=[...parent.querySelectorAll('[data-model-action]')];
 cap.textContent='النموذج المعماري التفاعلي · GLB';info.textContent='جارٍ تحميل المجسم المعماري…';
 const ids=new Map(options.units.map(u=>[u.floor+'-'+u.no,u])),status={available:'متاحة',pending:'محجوزة مؤقتاً',sold:'محجوزة نهائياً'},tints={available:[.14,.72,.43],pending:[.94,.61,.21],sold:[.83,.27,.30]};
 function shader(type,src){const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s}
 function init(data){
  if(dead||token!==serial)return;
  let attrs,uniform;
  if(gl){const vs=shader(gl.VERTEX_SHADER,'attribute vec3 p,n;uniform mat4 vp;varying vec3 wn,wp;void main(){wn=n;wp=p;gl_Position=vp*vec4(p,1.);}'),fs=shader(gl.FRAGMENT_SHADER,'precision mediump float;varying vec3 wn,wp;uniform vec3 col,eye,tint;uniform float rough,selection;void main(){vec3 n=normalize(wn);vec3 l=normalize(vec3(-.48,.83,.31));float diffuse=max(0.,dot(n,l));float sky=.58+.19*n.y;vec3 c=col*(sky+.49*diffuse);float grain=fract(sin(dot(wp.xz+wp.y,vec2(12.9898,78.233)))*43758.5453)-.5;c+=grain*.027;if(rough<.4){vec3 v=normalize(eye-wp);float f=pow(1.-abs(dot(v,n)),2.);float glint=pow(max(0.,dot(reflect(-l,n),v)),14.);c=mix(c,vec3(.56,.69,.76),.09+.28*f)+glint*.16;}c=mix(c,tint,selection);gl_FragColor=vec4(clamp(c,0.,1.),1.);}');
  program=gl.createProgram();gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));gl.useProgram(program);gl.deleteShader(vs);gl.deleteShader(fs);
  attrs=['p','n'].map(x=>gl.getAttribLocation(program,x));uniform=Object.fromEntries(['vp','col','rough','eye','selection','tint'].map(x=>[x,gl.getUniformLocation(program,x)]));gl.enableVertexAttribArray(attrs[0]);gl.enableVertexAttribArray(attrs[1]);gl.enable(gl.DEPTH_TEST);}
  meshes=data.map(m=>{let b=null;if(gl){b=gl.createBuffer();buffers.push(b);gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,m.verts,gl.STATIC_DRAW)}const slot=unitNo(m.name),u=slot?ids.get(slot.join('-')):null;return {...m,b,u}});
  function selection(m){const u=m.u,selected=u&&(u.id===hover||u.id===options.selected),show=u&&options.showColors&&(!options.filter||options.filter(u));return {color:selected?[.96,.91,.75]:(tints[u?.status]||[0,0,0]),mix:selected ? .84 : show ? .53 : 0}}
  function software(){
   // True software depth buffer: facade details must occlude the core correctly
   // even without WebGL. Inverse depth is interpolated in screen space.
   const w=canvas.width,h=canvas.height,img=ctx.createImageData(w,h),px=img.data,depth=new Float32Array(w*h);
   const fw=norm(sub([0,11.3,0],eye)),rt=norm(cross(fw,[0,1,0])),up=cross(rt,fw),f=h/(2*Math.tan(36*Math.PI/360)),light=norm([-.48,.83,.31]);
   function project(v){const q=sub(v,eye),z=dot(q,fw);return [w/2+dot(q,rt)*f/z,h/2-dot(q,up)*f/z,z]}
   function triangle(a,b,c,rgb){
    if(Math.min(a[2],b[2],c[2])<=.1)return;
    const den=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]);if(Math.abs(den)<.0001)return;
    const x0=Math.max(0,Math.floor(Math.min(a[0],b[0],c[0]))),x1=Math.min(w-1,Math.ceil(Math.max(a[0],b[0],c[0]))),y0=Math.max(0,Math.floor(Math.min(a[1],b[1],c[1]))),y1=Math.min(h-1,Math.ceil(Math.max(a[1],b[1],c[1])));
    const ia=1/a[2],ib=1/b[2],ic=1/c[2],da=(b[1]-c[1])/den,db=(c[1]-a[1])/den;
    for(let y=y0;y<=y1;y++){let u=((b[1]-c[1])*(x0+.5-c[0])+(c[0]-b[0])*(y+.5-c[1]))/den,v=((c[1]-a[1])*(x0+.5-c[0])+(a[0]-c[0])*(y+.5-c[1]))/den;let i=y*w+x0;
      for(let x=x0;x<=x1;x++,i++,u+=da,v+=db){const q=1-u-v;if(u<-.0001||v<-.0001||q<-.0001)continue;const z=u*ia+v*ib+q*ic;if(z<=depth[i])continue;depth[i]=z;const j=4*i;px[j]=rgb[0];px[j+1]=rgb[1];px[j+2]=rgb[2];px[j+3]=255}
    }
   }
   for(const m of meshes){const arr=m.verts,sel=selection(m);for(let j=0;j<arr.length;j+=18){const a=[arr[j],arr[j+1],arr[j+2]],b=[arr[j+6],arr[j+7],arr[j+8]],c=[arr[j+12],arr[j+13],arr[j+14]],n=[arr[j+3],arr[j+4],arr[j+5]];if(dot(n,sub(eye,a))<=0)continue;const illumination=.58+.19*n[1]+.49*Math.max(0,dot(n,light)),reflection=m.rough<.4 ?.12:0;const rgb=m.color.map((x,i)=>Math.round(clamp((x*illumination+reflection*[.56,.69,.76][i])*(1-sel.mix)+sel.color[i]*sel.mix,0,1)*255));triangle(project(a),project(b),project(c),rgb)}}
   ctx.putImageData(img,0,0)
  }
  function render(){raf=0;if(dead)return;const cy=Math.cos(camera.pitch),dist=53/camera.zoom;eye=[Math.sin(camera.yaw)*cy*dist,11.3+Math.sin(camera.pitch)*dist,Math.cos(camera.yaw)*cy*dist];if(gl){gl.viewport(0,0,canvas.width,canvas.height);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.useProgram(program);gl.uniformMatrix4fv(uniform.vp,false,multiply(persp(width/height),look(eye,[0,11.3,0])));gl.uniform3fv(uniform.eye,eye);
   for(const m of meshes){gl.bindBuffer(gl.ARRAY_BUFFER,m.b);gl.vertexAttribPointer(attrs[0],3,gl.FLOAT,false,24,0);gl.vertexAttribPointer(attrs[1],3,gl.FLOAT,false,24,12);gl.uniform3fv(uniform.col,m.color);gl.uniform1f(uniform.rough,m.rough);const u=m.u,selected=u&&(u.id===hover||u.id===options.selected),show=u&&options.showColors&&(!options.filter||options.filter(u));gl.uniform3fv(uniform.tint,selected?[.96,.91,.75]:(tints[u?.status]||[0,0,0]));gl.uniform1f(uniform.selection,selected ? .84 : show ? .53 : 0);gl.drawArrays(gl.TRIANGLES,0,m.verts.length/6)}}else software();
   const a=(camera.yaw%(2*Math.PI)+2*Math.PI)%(2*Math.PI);facing.textContent='الواجهة '+['الأمامية','اليمنى','الخلفية','اليسرى'][Math.round(a/(Math.PI/2))%4];
  }
  function schedule(){if(!raf)raf=requestAnimationFrame(render)}
  function resize(){const r=canvas.getBoundingClientRect(),d=Math.min(devicePixelRatio||1,gl?2:1.35);width=Math.max(1,r.width);height=Math.max(1,r.height);canvas.width=width*d;canvas.height=height*d;schedule()}
  function pick(e){const r=canvas.getBoundingClientRect(),nx=((e.clientX-r.left)/width*2-1)*width/height,ny=1-(e.clientY-r.top)/height*2,fw=norm(sub([0,11.3,0],eye)),rt=norm(cross(fw,[0,1,0])),up=cross(rt,fw),f=Math.tan(36*Math.PI/360),v=norm(fw.map((x,i)=>x+f*(nx*rt[i]+ny*up[i])));let found=null,best=Infinity;
   for(const m of meshes){if(!m.u)continue;const mx=(m.min[0]+m.max[0])/2,mz=(m.min[2]+m.max[2])/2;if(m.name.includes('-side-')?eye[0]*Math.sign(mx)<Math.abs(mx):eye[2]*Math.sign(mz)<Math.abs(mz))continue;let t0=0,t1=Infinity;for(let i=0;i<3;i++){if(Math.abs(v[i])<1e-8){if(eye[i]<m.min[i]||eye[i]>m.max[i]){t0=Infinity;break}continue}let a=(m.min[i]-eye[i])/v[i],b=(m.max[i]-eye[i])/v[i];t0=Math.max(t0,Math.min(a,b));t1=Math.min(t1,Math.max(a,b));if(t0>t1)break}
    if(t0<=t1&&t0<best){best=t0;found=m.u}
   }return found&&(!options.filter||options.filter(found))?found:null
  }
  function down(e){if(e.button!==0)return;canvas.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,yaw:camera.yaw,pitch:camera.pitch,moved:false};canvas.classList.add('is-grabbing')}
  function move(e){if(drag){if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>5)drag.moved=true;if(drag.moved){camera.yaw=drag.yaw-(e.clientX-drag.x)*.008;camera.pitch=clamp(drag.pitch+(e.clientY-drag.y)*.007,.08,1.2);hover=null;schedule()}return}const u=pick(e);if(hover!==(u?.id||null)){hover=u?.id||null;info.textContent=u?u.id+' · '+status[u.status]+' · '+u.area+' م²':'اسحب لتدوير النموذج واضغط على نافذة';canvas.style.cursor=u?'pointer':'grab';schedule()}}
  function end(e){if(drag&&!drag.moved&&e.type==='pointerup'){const u=pick(e);if(u)options.onSelect(u.id)}drag=null;canvas.classList.remove('is-grabbing')}
  function zoom(delta){camera.zoom=clamp(camera.zoom+delta,.72,1.65);schedule()}
  function wheel(e){e.preventDefault();zoom(Math.sign(-e.deltaY)*.09)}
  function key(e){switch(e.key){case'ArrowLeft':camera.yaw-=.15;break;case'ArrowRight':camera.yaw+=.15;break;case'ArrowUp':camera.pitch=clamp(camera.pitch+.12,.08,1.2);break;case'ArrowDown':camera.pitch=clamp(camera.pitch-.12,.08,1.2);break;case'+':case'=':zoom(.12);break;case'-':zoom(-.12);break;default:return}e.preventDefault();schedule()}
  function action(e){const a=e.currentTarget.dataset.modelAction;if(a==='reset')Object.assign(camera,{yaw:.56,pitch:.34,zoom:1});else zoom(a==='zoomIn'?.15:-.15);schedule()}
  const events={pointerdown:down,pointermove:move,pointerup:end,pointercancel:end,wheel,keydown:key};for(const [name,fn] of Object.entries(events))canvas.addEventListener(name,fn,{passive:false});buttons.forEach(b=>b.addEventListener('click',action));observer=new ResizeObserver(resize);observer.observe(canvas);resize();info.textContent='اسحب لتدوير النموذج واضغط على نافذة';
  current.cleanup=()=>{observer.disconnect();for(const [name,fn] of Object.entries(events))canvas.removeEventListener(name,fn);buttons.forEach(b=>b.removeEventListener('click',action))}
 }
 current={destroy(){dead=true;cancelAnimationFrame(raf);this.cleanup?.();if(gl){buffers.forEach(b=>gl.deleteBuffer(b));if(program)gl.deleteProgram(program);}canvas.remove();original.hidden=false}};
 getModel(key).then(init).catch(e=>{if(dead||token!==serial)return;console.warn('Wareef architectural model fallback',e);current.destroy();current=null;cap.textContent='نموذج تخطيطي بديل';legacy.mount(options)})
}
Wareef3D.unmount=function(){++serial;current?.destroy();current=null;legacy.unmount()};
Wareef3D.mount=function(options){Wareef3D.unmount();if(options.mesh||options.drawing||options.regions!==null&&options.regions!==undefined){legacy.mount(options);const c=document.querySelector('.model3d-caption');if(c&&!options.mesh)c.textContent='محرر التحديدات التخطيطي';return}mount(options)}
})();
