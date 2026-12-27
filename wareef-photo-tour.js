/* Photo-based illustrative walkthrough; the original schematic free-walk mode
   remains available. The paired entry frames simulate opening the actual door. */
(()=>{
const free={markup:WareefTour.markup,mount:WareefTour.mount,unmount:WareefTour.unmount};
const scenes=[['entry-closed','المدخل'],['entry-open','الباب مفتوح'],['living','غرفة المعيشة'],['kitchen','المطبخ'],['bedroom','غرفة النوم'],['bathroom','دورة المياه']];
let cleanup=null,activeId='',mode='photo';
const url=id=>'./assets/'+id+'.webp', text=(id)=>scenes.find(v=>v[0]===id)?.[1]||'';
const escAttr=s=>String(s).replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
function markup(id){activeId=id;mode='photo';return '<div class="arch-tour" dir="rtl"><div class="arch-tour-stage" id="arch-tour-stage" tabindex="0" aria-label="جولة مرئية، اسحب لاستكشاف المشهد واختر الغرفة"><div class="arch-tour-images"><img class="arch-tour-frame shown" src="'+url('entry-closed')+'" alt="مدخل الشقة" draggable="false"><img class="arch-tour-frame" alt="" draggable="false"></div><div class="arch-tour-shade"></div><div class="arch-tour-top"><span id="arch-tour-room">المدخل</span><span>جولة مرئية توضيحية</span></div><button class="arch-tour-hotspot" id="arch-tour-hotspot" type="button"><i>↗</i><span>افتح الباب</span></button><div class="arch-tour-bottom"><span>اسحب للتفات يميناً ويساراً</span><button type="button" id="arch-tour-view-reset" aria-label="إعادة زاوية النظر">⟲</button></div></div><nav class="arch-tour-rooms" aria-label="غرف الوحدة">'+scenes.filter(([id])=>id!=='entry-open').map(([id,label])=>'<button type="button" data-scene="'+id+'" aria-pressed="'+(id==='entry-closed')+'"><img src="'+url(id)+'" alt="" loading="lazy"><span>'+label+'</span></button>').join('')+'</nav><div class="arch-tour-toolbar"><span>تصوّرات داخلية مولّدة، والتنقل بين مشاهد وليس جولة 360° أو صور الوحدة الفعلية.</span><div><button type="button" class="btn outline" id="arch-tour-free">مخطط حر 3D</button><button type="button" class="btn outline" id="arch-tour-reset">إعادة الجولة</button><button type="button" class="btn outline" id="arch-tour-details">تفاصيل الوحدة</button></div></div></div>'}
function mount(){
 const root=document.querySelector('.arch-tour');if(!root)return;let scene='entry-closed',front=0,pan=0,drag=null,busy=false,dead=false,timer=0,seq=0;
 const stage=root.querySelector('#arch-tour-stage'),frames=[...root.querySelectorAll('.arch-tour-frame')],hot=root.querySelector('#arch-tour-hotspot'),room=root.querySelector('#arch-tour-room'),buttons=[...root.querySelectorAll('[data-scene]')],listeners=[];
 const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const preload=new Map(scenes.map(([id])=>{const img=new Image();img.src=url(id);return [id,img]}));
 function on(el,event,fn,opts){el.addEventListener(event,fn,opts);listeners.push([el,event,fn,opts])}
 function position(){stage.style.setProperty('--pan',pan+'%')}
 function labels(){room.textContent=text(scene);hot.hidden=scene==='living';hot.querySelector('span').textContent=scene==='entry-closed'?'افتح الباب':scene==='entry-open'?'ادخل الشقة':'العودة للمعيشة';buttons.forEach(b=>b.setAttribute('aria-pressed',String((scene==='entry-open'?'entry-closed':scene)===b.dataset.scene)))}
 function show(id){if(dead||!preload.has(id))return;const request=++seq,im=preload.get(id);const change=()=>{if(dead||request!==seq)return;clearTimeout(timer);busy=false;stage.classList.remove('arch-entering');scene=id;pan=0;position();const next=frames[1-front],old=frames[front];next.src=im.src;next.alt=text(id);next.classList.add('shown');old.classList.remove('shown');front=1-front;labels()};if(im.complete&&im.naturalWidth)change();else {im.onload=change;im.onerror=()=>{if(request===seq){room.textContent='تعذر تحميل المشهد';busy=false}}}}
 function advance(){if(busy)return;if(scene==='entry-closed'){show('entry-open')}else if(scene==='entry-open'){busy=true;stage.classList.add('arch-entering');timer=setTimeout(()=>show('living'),reduce?0:530)}else show('living')}
 on(hot,'click',advance);buttons.forEach(b=>on(b,'click',()=>show(b.dataset.scene)));
 on(root.querySelector('#arch-tour-reset'),'click',()=>show('entry-closed'));on(root.querySelector('#arch-tour-view-reset'),'click',()=>{pan=0;position()});
 on(root.querySelector('#arch-tour-details'),'click',()=>customerUnitDetail(activeId));
 on(root.querySelector('#arch-tour-free'),'click',()=>{const id=activeId;WareefTour.unmount();mode='free';root.outerHTML=free.markup(id)+'<button class="btn outline arch-photo-return" type="button">العودة للجولة المرئية</button>';document.querySelector('.arch-photo-return').onclick=()=>openUnitTour(id);free.mount()});
 on(stage,'pointerdown',e=>{if(e.target.closest('button')||busy)return;stage.setPointerCapture(e.pointerId);drag={x:e.clientX,pan,moved:false};stage.classList.add('dragging')});
 on(stage,'pointermove',e=>{if(!drag)return;const dx=e.clientX-drag.x;if(Math.abs(dx)>5)drag.moved=true;pan=clamp(drag.pan+dx/stage.clientWidth*38,-28,28);position()});
 function finish(e){if(drag&&!drag.moved&&e.type==='pointerup'&&(scene==='entry-closed'||scene==='entry-open')){const r=stage.getBoundingClientRect(),x=(e.clientX-r.left)/r.width;if(x>.25&&x<.75)advance()}drag=null;stage.classList.remove('dragging')}
 on(stage,'pointerup',finish);on(stage,'pointercancel',finish);on(stage,'keydown',e=>{if(e.target!==stage)return;if(e.key==='ArrowLeft'||e.key==='ArrowRight'){pan=clamp(pan+(e.key==='ArrowLeft'?6:-6),-28,28);position();e.preventDefault()}else if(e.key==='Enter'){advance();e.preventDefault()}});
 cleanup=()=>{dead=true;seq++;clearTimeout(timer);listeners.forEach(([el,event,fn,opts])=>el.removeEventListener(event,fn,opts));preload.forEach(im=>{im.onload=null;im.onerror=null})};labels();
}
function clamp(x,a,b){return Math.max(a,Math.min(b,x))}
WareefTour.markup=markup;WareefTour.mount=mount;WareefTour.unmount=function(){cleanup?.();cleanup=null;free.unmount()};
})();
