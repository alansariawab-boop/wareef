window.APP_MODE='wareef';
window.APP_PROJECT=new URLSearchParams(location.search).get('project')==='najd'?'najd':'livein';
(function(){
 const url='https://dwmxlavkjauecascrlyw.supabase.co/rest/v1/wareef_demo_state';
 const apiKey='sb_publishable_NJBcB20mtbELEDApe_o-pA_yanurNZt';
 const project=window.APP_PROJECT, prefix='real-estate-demo-'+(project==='najd'?'wareefNajd':'wareef')+'-';
 const allowed=new Set(['liwanUnits','facadeRegionsV2','customFacadeMapsV5','facadeImages','liwanMeta','reservations','requests','activity','unitPhotosV6','projects','sideMapsV8','projectFilesV8','modelMapsV8','regaSyncV8']);
 let workspace=localStorage.getItem('wareef-cloud-workspace');
 if(!workspace){workspace=crypto.randomUUID();localStorage.setItem('wareef-cloud-workspace',workspace)}
 const headers={'apikey':apiKey,'x-wareef-workspace':workspace,'Content-Type':'application/json'};
 const pendingKey='wareef-cloud-pending-'+project;
 let pending=new Set();try{pending=new Set(JSON.parse(localStorage.getItem(pendingKey)||'[]'))}catch{}
 function persistPending(){try{localStorage.setItem(pendingKey,JSON.stringify([...pending]))}catch{}}
 let queue=Promise.resolve();
 async function push(key){
  const raw=localStorage.getItem(prefix+key);if(raw===null)return;
  const response=await fetch(url+'?on_conflict=workspace_id,project,state_key',{method:'POST',headers:{...headers,Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify({workspace_id:workspace,project,state_key:key,payload:JSON.parse(raw),updated_at:new Date().toISOString()}),signal:AbortSignal.timeout(12000)});
  if(!response.ok)throw Error('Cloud save '+response.status);
  if(localStorage.getItem(prefix+key)===raw){pending.delete(key);persistPending()}
 }
 function save(key){if(!allowed.has(key))return;pending.add(key);persistPending();queue=queue.catch(()=>{}).then(()=>push(key)).catch(e=>{console.warn(e);if(typeof toast==='function')toast('تعذر الحفظ السحابي؛ محفوظ على الجهاز')});return queue}
 window.WareefCloud={save};
 window.addEventListener('online',()=>[...pending].forEach(save));
 window.wareefCloudReady=(async()=>{
 try{
  const response=await fetch(url+'?project=eq.'+project+'&select=state_key,payload',{headers,signal:AbortSignal.timeout(5000)});
  if(!response.ok)throw Error('Cloud read '+response.status);
  const rows=await response.json();const remote=new Set();
  for(const row of rows){if(!allowed.has(row.state_key))continue;remote.add(row.state_key);if(!pending.has(row.state_key))localStorage.setItem(prefix+row.state_key,JSON.stringify(row.payload))}
  for(const key of allowed)if(!remote.has(key)&&localStorage.getItem(prefix+key)!==null)pending.add(key);
  persistPending();[...pending].forEach(save);
 }catch(e){console.warn(e);window.wareefCloudOffline=true}
 })();
})();
