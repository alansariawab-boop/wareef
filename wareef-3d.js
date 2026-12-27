/* Procedural, offline 3D architectural explorer. All coordinates are original,
   schematic geometry; no third-party assets, libraries, APIs, or real unit plan. */
const Wareef3D=(()=>{
 const views={};let active=null;
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 const statusStyle={available:{fill:'rgba(24,172,108,.47)',stroke:'#65efad'},pending:{fill:'rgba(244,154,35,.56)',stroke:'#ffdb91'},sold:{fill:'rgba(219,65,82,.53)',stroke:'#ffadb4'}};
 const statusLabel={available:'متاحة',pending:'محجوزة مؤقتاً',sold:'محجوزة نهائياً'};
 const W=10.8,D=6.4,BASE=1.05,FH=1.10;
 const faceOrder=['front','right','back','left'];
 const normal={front:[0,0,1],right:[1,0,0],back:[0,0,-1],left:[-1,0,0]};
 const lit={front:'#e8e1d6',right:'#c6bfb4',back:'#dfd8cd',left:'#d0c8bc'};
 const rail={front:'#f7f0e4',right:'#d9d1c2',back:'#eee7da',left:'#e5dfd2'};
 function patch(side,t,y,o=0){
  if(side==='front')return [W*(t-.5),y,D/2+o];
  if(side==='right')return [W/2+o,y,D*(.5-t)];
  if(side==='back')return [W*(.5-t),y,-D/2-o];
  return [-W/2-o,y,D*(t-.5)];
 }
 function face(side,t0,y0,t1,y1,o=0){return [patch(side,t0,y0,o),patch(side,t1,y0,o),patch(side,t1,y1,o),patch(side,t0,y1,o)]}
 function top(w,d,y,dx=0,dz=0){return [[dx-w/2,y,dz-d/2],[dx+w/2,y,dz-d/2],[dx+w/2,y,dz+d/2],[dx-w/2,y,dz+d/2]]}
 function box(w,d,y0,y1,dx=0,dz=0){
  let a=top(w,d,y0,dx,dz),b=top(w,d,y1,dx,dz);
  return [{n:[0,0,1],p:[a[3],a[2],b[2],b[3]],c:'#bbb1a0'},{n:[1,0,0],p:[a[2],a[1],b[1],b[2]],c:'#a39989'},{n:[0,0,-1],p:[a[1],a[0],b[0],b[1]],c:'#c7beb0'},{n:[-1,0,0],p:[a[0],a[3],b[3],b[0]],c:'#b7ac9d'},{n:[0,1,0],p:b,c:'#ddd6c7'}];
 }
 function contains(poly,x,y){let hit=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){let a=poly[i],b=poly[j];if(((a.y>y)!==(b.y>y))&&x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x)hit=!hit}return hit}
 function slots(units){
  const output=[];const levels=[...new Set(units.map(u=>u.floor))].sort((a,b)=>a-b);
  for(const floor of levels){
   const rows=units.filter(u=>u.floor===floor).sort((a,b)=>a.no-b.no);
   // 11 per floor in the illustrative seed: five front, one right, four back, one left.
   const n=rows.length;let counts=n===11?[5,1,4,1]:[Math.ceil(n*.40),Math.max(0,Math.floor(n*.15)),Math.floor(n*.35),0];
   counts[3]=Math.max(0,n-counts[0]-counts[1]-counts[2]); let cursor=0;
   faceOrder.forEach((side,i)=>{let c=counts[i];for(let j=0;j<c&&cursor<n;j++){const u=rows[cursor++];const left=(j+.10)/c,right=(j+.90)/c,bottom=BASE+(floor-1)*FH+.16,topY=bottom+FH-.30;output.push({u,side,t0:left,t1:right,bottom,top:topY})}})
  }
  return output;
 }
 function markup(editing=false){return '<div class="model3d" dir="ltr"><div class="model3d-tools"><span class="model3d-caption" dir="rtl">تصوّر معماري 3D · مستوحى من المشروع</span><div class="model3d-controls"><button type="button" data-model-action="zoomOut" aria-label="تصغير">−</button><button type="button" data-model-action="zoomIn" aria-label="تكبير">+</button><button type="button" data-model-action="reset" aria-label="إعادة منظور المبنى">⟲</button></div></div><canvas id="wareef-model-canvas" tabindex="0" aria-label="مبنى ثلاثي الأبعاد تفاعلي، اسحب لتدويره أو استخدم الأسهم. اختر وحدة بالنقر."></canvas><div class="model3d-hud" dir="rtl"><span class="model3d-compass"><i></i><b id="model3d-facing">واجهة المبنى</b></span><span id="model3d-info">اسحب لتدوير المبنى واضغط على وحدة</span></div></div><div class="model3d-help" dir="rtl"><span>السحب: دوران أفقي ورأسي · الأزرار: تكبير وتصغير</span><span>'+(editing?'النقر يحدد الوحدة في لوحة المطور':'النقر يعرض تفاصيل الوحدة والحجز')+'</span></div>'}
 function unmount(){if(active){active.destroy();active=null}}
 function mount({project:projectId='livein',block,units,selected,filter,showColors,onSelect,regions=null,mesh=null,drawing=false,onRegion}){
  unmount();const canvas=document.querySelector('#wareef-model-canvas');if(!canvas)return;
  const ctx=canvas.getContext('2d');if(!ctx)return;
  const viewId=projectId+'-'+block;const state=views[viewId]||(views[viewId]={yaw:.48,pitch:.34,zoom:1}),maxFloor=Math.max(7,...units.map(u=>u.floor)),H=BASE+maxFloor*FH+.22;
  let surfaceHits=[],preview=null,hits=[],hover='',drag=null,width=0,height=0,dpr=1,raf=0,disposed=false;
  const info=document.querySelector('#model3d-info'),facing=document.querySelector('#model3d-facing');
  const defaults=slots(units),entries=regions===null?defaults:Object.entries(regions).map(([id,r])=>{const u=units.find(v=>v.id===id);return u?{u,side:r.side,t0:r.t0,t1:r.t1,bottom:r.y0*H,top:r.y1*H}:null}).filter(Boolean),camera=()=>[Math.sin(state.yaw)*Math.cos(state.pitch),Math.sin(state.pitch),Math.cos(state.yaw)*Math.cos(state.pitch)];
  function visible(n){let c=camera();return c[0]*n[0]+c[1]*n[1]+c[2]*n[2]>.012}
  function project(p){const [x,y,z]=p,cy=Math.cos(state.yaw),sy=Math.sin(state.yaw),cp=Math.cos(state.pitch),sp=Math.sin(state.pitch),rz=x*sy+z*cy,xx=x*cy-z*sy,yy=(y-H*.43)*cp-rz*sp;const k=Math.min(width/17.7,height/14.4)*state.zoom;return{x:width/2+xx*k,y:height*.53-yy*k,d:(y-H*.43)*sp+rz*cp}}
  function depth(points){return points.reduce((n,p)=>n+project(p).d,0)/points.length}
  function polygon(points,fill,stroke=null,line=1){const p=points.map(project);ctx.beginPath();p.forEach((v,i)=>i?ctx.lineTo(v.x,v.y):ctx.moveTo(v.x,v.y));ctx.closePath();if(fill){ctx.fillStyle=fill;ctx.fill()}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=line;ctx.stroke()}return p}
  function drawBox(w,d,y0,y1,x=0,z=0){box(w,d,y0,y1,x,z).filter(f=>visible(f.n)).sort((a,b)=>depth(a.p)-depth(b.p)).forEach(f=>polygon(f.p,f.c,'#b0a696',.5))}
  function draw(){
   if(disposed)return;raf=0;ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,width,height);hits=[];
   const grad=ctx.createLinearGradient(0,0,0,height);grad.addColorStop(0,'#e9eef5');grad.addColorStop(.64,'#f3f3f4');grad.addColorStop(1,'#ece8e3');ctx.fillStyle=grad;ctx.fillRect(0,0,width,height);
   polygon(top(16.1,10.7,-.22),'#d8d9d9','#c8c9cc',1);polygon(top(15.4,10.1,-.18),'#e8e5df','#d2cec7',.7);
   // Render an offset architectural shadow, podium and pavement.
   polygon(top(W+1.8,D+1.7,-.15,1.05,-.70),'rgba(81,70,63,.13)');
   polygon(top(W+1.1,D+1.1,-.12),'#c3baaa','#9e9587',.7);
   // Planter boxes around podium, visible above ground.
   for(const [x,z] of [[-6.5,-3.9],[-6.5,3.9],[6.5,3.9],[6.5,-3.9]]){
    drawBox(.65,.65,-.10,.12,x,z);const b=project([x,.35,z]),rr=Math.max(4,Math.min(width/110,height/90)*state.zoom);ctx.beginPath();ctx.arc(b.x,b.y,rr,0,Math.PI*2);ctx.fillStyle='#668867';ctx.fill();ctx.beginPath();ctx.arc(b.x-rr*.23,b.y-rr*.22,rr*.67,0,Math.PI*2);ctx.fillStyle='#83a37b';ctx.fill();
   }
   drawBox(W+.42,D+.42,-.12,.32);
   let sides=faceOrder.filter(s=>visible(normal[s])).sort((a,b)=>depth(face(a,0,0,1,H))-depth(face(b,0,0,1,H)));
   if(!mesh){
   for(const side of sides){
    polygon(face(side,0,.25,1,H),projectId==='najd'?({front:'#e3d2b9',right:'#c0a78a',back:'#d7c1a6',left:'#c8b396'})[side]:lit[side],'#afa79c',.7);
    // Ground-floor glazing and limestone columns.
    for(let j=0;j<5;j++){let a=(j+.12)/5,b=(j+.88)/5;polygon(face(side,a,.38,b,.94,.013),'#596774','#9f9a93',.7);polygon(face(side,a,.40,a+.017,.92,.022),'#b4c0c1')}
    for(let floor=0;floor<=maxFloor;floor++){
     const y=BASE+floor*FH;polygon(face(side,0,y-.06,1,y+.055,.035),rail[side],'#bcb3a7',.55)
    }
    for(const entry of defaults.filter(e=>e.side===side)){
     const {u,t0,t1,bottom,top:ty}=entry;const isFiltered=filter&&!filter(u),isHovered=hover===u.id,isSelected=selected===u.id,st=statusStyle[u.status]||statusStyle.available;
     polygon(face(side,t0-.008,bottom-.025,t1+.008,ty+.025,.025),rail[side],'#b6ab9b',.75);
     polygon(face(side,t0,bottom,t1,ty,.035),'#454b52','#b4ac9d',.8);
     const columns=side==='left'||side==='right'?3:2;
     for(let i=0;i<columns;i++){const lo=t0+(t1-t0)*(i+.028)/columns,hi=t0+(t1-t0)*(i+.972)/columns;
      polygon(face(side,lo,bottom+.045,hi,ty-.045,.035),side==='right'?'#536775':'#647987','#3d4b55',.5);
      polygon(face(side,lo,bottom+.045,hi,bottom+.11,.042),'#8da0a8');
      polygon(face(side,lo,ty-.11,hi,ty-.045,.044),'rgba(225,239,244,.24)');
     }
     // Low stone sill and glass balcony rail, then status layer.
     polygon(face(side,t0-.006,bottom-.04,t1+.006,bottom+.02,.045),rail[side],'#a89f90',.5);
    }
   }
   }
   function drawOverlays(sides){
   for(const side of sides){
    for(const entry of entries.filter(e=>e.side===side)){
     const {u,t0,t1,bottom,top:ty}=entry;const isFiltered=filter&&!filter(u),isHovered=hover===u.id,isSelected=selected===u.id,st=statusStyle[u.status]||statusStyle.available;
     const vertices=face(side,t0,bottom,t1,ty,.075);
     const hitPoly=polygon(vertices,showColors?(isFiltered?'rgba(236,236,237,.11)':st.fill):null,isSelected?'#ffffff':isHovered?'#fff':showColors&&!isFiltered?st.stroke:'rgba(255,255,255,.38)',isSelected?2.5:isHovered?2:1);
     if(isSelected)polygon(face(side,t0-.006,bottom-.017,t1+.006,ty+.017,.075),null,'#792d9c',2);
     hits.push({id:u.id,unit:u,poly:hitPoly,filtered:isFiltered});
     const minX=Math.min(...hitPoly.map(p=>p.x)),maxX=Math.max(...hitPoly.map(p=>p.x)),minY=Math.min(...hitPoly.map(p=>p.y)),maxY=Math.max(...hitPoly.map(p=>p.y));
     if(!isFiltered&&maxX-minX>38&&maxY-minY>18&&(showColors||isHovered||isSelected)){
      const m=project(patch(side,(t0+t1)/2,(bottom+ty)/2,.08));ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='600 '+(width<600?8:10)+'px Arial';ctx.fillStyle='#fff';ctx.shadowColor='#142331';ctx.shadowBlur=3;ctx.fillText(u.id,m.x,m.y);ctx.shadowBlur=0;
     }
    }
   }
   }
   if(!mesh){
   // Roof slab, parapet, small service penthouse and rooftop solar-tinted skylight.
   polygon(top(W+.13,D+.13,H),'#d9d2c4','#a8a092',1);
   polygon(top(W-.40,D-.40,H+.01),'#e9e4d9','#bfb7aa',.8);
   const roofEdges=[{w:W+.1,d:.16,x:0,z:D/2},{w:W+.1,d:.16,x:0,z:-D/2},{w:.16,d:D,x:W/2,z:0},{w:.16,d:D,x:-W/2,z:0}];
   roofEdges.sort((a,b)=>depth(top(a.w,a.d,H,a.x,a.z))-depth(top(b.w,b.d,H,b.x,b.z))).forEach(o=>drawBox(o.w,o.d,H,H+.27,o.x,o.z));
   drawBox(2.15,1.6,H,H+.64,1.4,-.65);polygon(top(1.6,1.05,H+.65,1.4,-.65),'#8b9ca6','#738692',1);
   polygon(top(3.1,1.35,H+.03,-2.3,.95),'#9ca793','#7b8b76',.7);polygon(top(2.7,1.02,H+.04,-2.3,.95),'#73936d');
   }else{
    const tris=mesh.faces.map(f=>({points:f.p.map(p=>[p[0]*W,p[1]*H,p[2]*D]),c:f.c})).sort((a,b)=>depth(a.points)-depth(b.points));
    for(const t of tris)polygon(t.points,t.c,null);
   }
   surfaceHits=sides.map(side=>({side,poly:face(side,0,0,1,H,.078).map(project)}));
   drawOverlays(sides);
   if(preview)polygon(face(preview.side,preview.t0,preview.y0*H,preview.t1,preview.y1*H,.105),'rgba(110,63,176,.33)','#7938a0',2);
   if(facing){const a=((state.yaw%(2*Math.PI))+2*Math.PI)%(2*Math.PI),labels=['الأمامية','اليمنى','الخلفية','اليسرى'];facing.textContent='الواجهة '+labels[Math.round(a/(Math.PI/2))%4]}
  }
  function schedule(){if(!raf)raf=requestAnimationFrame(draw)}
  function resize(){const r=canvas.getBoundingClientRect();width=Math.max(1,r.width);height=Math.max(1,r.height);dpr=Math.min(window.devicePixelRatio||1,2);canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);schedule()}
  function point(e){const r=canvas.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top}}
  function hit(e){let p=point(e);for(let i=hits.length-1;i>=0;i--){let h=hits[i];if(!h.filtered&&contains(h.poly,p.x,p.y))return h}return null}
  function planePoint(side,p){
   const a=project(patch(side,0,0,.078)),b=project(patch(side,1,0,.078)),c=project(patch(side,0,H,.078));
   const ux=b.x-a.x,uy=b.y-a.y,vx=c.x-a.x,vy=c.y-a.y,det=ux*vy-uy*vx;
   if(Math.abs(det)<.0001)return null;
   const dx=p.x-a.x,dy=p.y-a.y;return {t:clamp((dx*vy-dy*vx)/det,0,1),y:clamp((ux*dy-uy*dx)/det,0,1)};
  }
  function updatePreview(e){if(!drag?.face)return;const q=planePoint(drag.face,point(e));if(!q)return;const a=drag.start;preview={side:drag.face,t0:Math.min(a.t,q.t),t1:Math.max(a.t,q.t),y0:Math.min(a.y,q.y),y1:Math.max(a.y,q.y)};schedule();}
  function down(e){if(e.button!==undefined&&e.button!==0)return;if(drawing){const p=point(e),side=[...surfaceHits].reverse().find(f=>contains(f.poly,p.x,p.y))?.side;if(!side){if(info)info.textContent='ابدأ الرسم داخل واجهة المبنى';return;}const start=planePoint(side,p);if(!start)return;drag={face:side,start};canvas.setPointerCapture(e.pointerId);updatePreview(e);e.preventDefault();return;}drag={x:e.clientX,y:e.clientY,yaw:state.yaw,pitch:state.pitch,moved:false};canvas.setPointerCapture(e.pointerId);canvas.classList.add('is-grabbing');e.preventDefault()}
  function move(e){if(drag?.face){updatePreview(e);return;}if(drawing){canvas.style.cursor='crosshair';return;}if(drag){const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.hypot(dx,dy)>5)drag.moved=true;if(drag.moved){state.yaw=drag.yaw-dx*.009;state.pitch=clamp(drag.pitch+dy*.008,.045,1.38);hover='';schedule();if(info)info.textContent='اسحب لتدوير المبنى · '+Math.round(state.pitch*180/Math.PI)+'°'}return}
    const h=hit(e),id=h?.id||'';if(id!==hover){hover=id;canvas.style.cursor=id?'pointer':'grab';if(info)info.textContent=h?h.id+' · '+statusLabel[h.unit.status]+' · '+h.unit.area+' م²':'اسحب لتدوير المبنى واضغط على وحدة';schedule()}}
  function up(e){if(!drag)return;if(drag.face){updatePreview(e);const r=preview;preview=null;drag=null;schedule();if(r&&r.t1-r.t0>.012&&r.y1-r.y0>.012)onRegion?.(r);else if(info)info.textContent='اسحب منطقة أكبر على سطح المبنى';return;}const moved=drag.moved;drag=null;canvas.classList.remove('is-grabbing');if(!moved){const h=hit(e);if(h)onSelect(h.id)}}
  function cancel(){drag=null;preview=null;schedule();canvas.classList.remove('is-grabbing')}
  function key(e){let used=true;switch(e.key){case'ArrowLeft':state.yaw-=.17;break;case'ArrowRight':state.yaw+=.17;break;case'ArrowUp':state.pitch=clamp(state.pitch+.12,.045,1.38);break;case'ArrowDown':state.pitch=clamp(state.pitch-.12,.045,1.38);break;case'+':case'=':state.zoom=clamp(state.zoom+.12,.75,1.6);break;case'-':state.zoom=clamp(state.zoom-.12,.75,1.6);break;default:used=false;}if(used){e.preventDefault();schedule()}}
  function action(e){const name=e.currentTarget.dataset.modelAction;if(name==='reset')Object.assign(state,{yaw:.48,pitch:.34,zoom:1});else state.zoom=clamp(state.zoom+(name==='zoomIn'?.15:-.15),.75,1.6);schedule()}
  const eventMap={pointerdown:down,pointermove:move,pointerup:up,pointercancel:cancel,keydown:key};for(const [k,v] of Object.entries(eventMap))canvas.addEventListener(k,v);
  const buttons=[...document.querySelectorAll('[data-model-action]')];buttons.forEach(b=>b.addEventListener('click',action));
  if(drawing){canvas.style.cursor='crosshair';if(info)info.textContent='اسحب مستطيلاً على واجهة المبنى لتحديد الوحدة';}const obs=new ResizeObserver(resize);obs.observe(canvas);resize();
  active={destroy(){disposed=true;obs.disconnect();if(raf)cancelAnimationFrame(raf);for(const [k,v] of Object.entries(eventMap))canvas.removeEventListener(k,v);buttons.forEach(b=>b.removeEventListener('click',action))}};
 }
 return {markup,mount,unmount,slots};
})();
