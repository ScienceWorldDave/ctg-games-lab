'use strict';
const el=id=>document.getElementById(id);
const dialog=el('settings');
let state, timer, sending=false;
function node(tag,text='',cls=''){
  const n=document.createElement(tag);
  n.textContent=text;n.className=cls;return n;
}
async function send(action,id,config) {
  if(sending) return;
  clearTimeout(timer);
  sending=true;
  document.querySelectorAll('main button,header button,#save').forEach(b=>b.disabled=true);
  try {
    const res=await fetch('/control/api',{method:'POST',headers:{'Content-Type':'application/json','X-VisVis':'1'},
      body:JSON.stringify({action,id,config,version:state?.config.version})});
    const data=await res.json();
    if(!res.ok)throw Error(data.error||'Refresh the VisVis operator page.');
    state=data;
    if(action==='save') {dialog.close();el('pairs').replaceChildren();}
    render();
    if(data.job.busy) timer=setTimeout(()=>send('state'),650);
  }catch(e){
    if(state)render();
    if(state?.job.busy)timer=setTimeout(()=>send('state'),3000);
    if(dialog.open)el('warning').textContent=e.message;
    else {
      el('message').textContent=e.message+' Refresh to read the latest state.';
      el('message').parentNode.className='notice error';
    }
  }finally{sending=false;el('save').disabled=false;}
}
function render(){
  const {config:c,job,projection}=state, d=c.delta;
  const enabled=c.stations.filter(s=>s.enabled).length;
  el('scope').textContent=[enabled+' station'+(enabled===1?'':'s')+' selected',c.projection?'VisVis Live on Pelagia switch':'Live unchanged',d.enabled?'Delta enabled':'Delta excluded'].join('  ·  ');
  el('message').textContent=job.message;
  el('message').parentNode.className='notice'+(job.busy?' busy':job.error?' error':'');
  el('time').textContent=job.at?new Date(job.at).toLocaleTimeString():'';
  el('setup').disabled=job.busy;
  el('molly').disabled=job.busy||!(enabled||d.enabled);
  el('check').disabled=el('pelagia').disabled=job.busy||!(enabled||c.projection||d.enabled);
  el('probe').disabled=job.busy||!d.host;
  function row(id,title,subtitle,hint,actions=[]){
    const info=job.rows[id], box=node('div','','row'),pc=node('div');
    pc.append(node('strong',title),node('small',subtitle));
    const details=node('div','','detail'+(info?.error?' error':''));
    if(info?.mode)details.append(node('b',info.mode[0].toUpperCase()+info.mode.slice(1)+' · '));
    details.append(document.createTextNode(info?.message||hint));
    if(info?.at) details.append(node('small',(info.revision?'Git '+info.revision+'  ·  ':'')+new Date(info.at).toLocaleTimeString()));
    const buttons=node('div','','buttons');
    for(const [text,action] of actions){
      const b=node('button',text);b.disabled=job.busy;
      b.onclick=()=>{
        if(action==='install'&&!confirm('Pull main and install on '+title+' only? This requires Molly mode and a closed Pelagia application.'))return;
        if(['molly','pelagia'].includes(action)&&!confirm('Switch only '+title+' to '+text+'? Delta will stay where it is.'))return;
        send(action,id);
      };
      buttons.append(b);
    }
    box.append(pc,details,buttons);return box;
  }
  el('machines').replaceChildren(row('visvis','VisVis','This PC',projection.playing?'Pelagia is rendering.':projection.online?'Projection connected.':'Projection not detected.',[['Git pull','pull']]));
  for(const s of c.stations){
    const actions=s.paired?[['Status','status'],['Molly','molly'],['Pelagia','pelagia'],['Git pull','pull']]:[];
    if(s.paired&&job.rows[s.id]?.role!=='custom')actions.push(['Pull + install','install']);
    el('machines').append(row(s.id,s.name,(s.host||'Unpaired')+(s.enabled?'':' · Excluded'),
      s.paired?'Use Status to check the app and PM2.':'Add the station IP and pairing key in Setup.',actions));
  }
  el('deltaRow').replaceChildren(row('delta',d.enabled?'Included':'Excluded',d.host?d.host+' · TL '+d.timeline+' · '+d.fps+' fps':'No server selected',
    d.host?'Use Read playhead to test without moving.':'Enter the leader IP and two timecodes in Setup.'));
  if(d.enabled)el('deltaRow').firstChild.lastChild.append(node('small','Molly '+d.molly+'  ·  Pelagia '+d.pelagia+'  ·  '+(d.play?'Play':'Hold')));
}
function addPair(s){
  const box=node('div','','pair');box.dataset.id=s.id;
  function field(text,value,type='text',hint=''){
    const label=node('label',text),input=node('input');
    input.type=type;input.autocomplete='off';input.placeholder=hint;
    if(type==='checkbox'){input.checked=value;label.prepend(input);label.className='toggle';}
    else {input.value=value;label.append(input);}
    box.append(label);
  }
  field('Include',s.enabled,'checkbox');field('Computer',s.name);field('Wired IPv4',s.host);
  field('Pairing key','','password',s.paired?'Saved · leave blank to keep':'32 characters');
  const remove=node('button','Remove');
  remove.onclick=()=>{if(!s.paired||confirm('Remove '+s.name+' from VisVis?'))box.remove();};
  box.append(remove);el('pairs').append(box);
}
const fields=['protocol','host','port','timeline','fps','molly','pelagia','enabled','play'];
const inputFor=k=>el(['molly','pelagia'].includes(k)?k+'Time':k);
el('setup').onclick=()=>{
  const {stations,projection,delta}=state.config;
  el('warning').textContent='';
  el('projection').checked=projection;
  el('pairs').replaceChildren();
  stations.forEach(addPair);
  for(const k of fields){
    const input=inputFor(k);
    if(input.type==='checkbox')input.checked=delta[k];else input.value=delta[k];
  }
  dialog.showModal();dialog.scrollTop=0;
};
el('add').onclick=()=>addPair({id:crypto.randomUUID(),name:'',host:'',enabled:false});
el('cancel').onclick=()=>{dialog.close();el('pairs').replaceChildren();};
el('protocol').onchange=()=>el('port').value=el('protocol').value==='tcp'?23:80;
el('save').onclick=()=>{
  const stations=[...document.querySelectorAll('.pair')].map(box=>{
    const [enabled,name,host,key]=box.querySelectorAll('input');
    return {id:box.dataset.id,enabled:enabled.checked,name:name.value,host:host.value,key:key.value};
  });
  const delta={};
  for(const k of fields){
    const input=inputFor(k);delta[k]=input.type==='checkbox'?input.checked:input.value;
  }
  send('save',null,{stations,projection:el('projection').checked,delta});
};
for(const a of ['molly','pelagia','check'])el(a).onclick=()=>send(a);
el('probe').onclick=()=>send('probe','delta');
send('state');
