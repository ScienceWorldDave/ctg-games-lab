import {timing} from '../school-design.js';
import {previewRenderer} from './soft-fish.js';
const view=document.querySelector('#view');
view.onclick=()=>{
 const solo=document.body.classList.toggle('solo');
 view.textContent=solo?'Show projector':'Touchscreen only';
};
let receive;
const status=busy=>receive({type:'status',ready:!busy,busy,idle:120,
 text:busy?'Swimming away…':'Simulation · Ready'});
window.kiosk={
 previewRenderer,
 listen(fn){receive=fn},
 pulse(){},edit(){},
 ready(){receive({type:'initialized'});status(false)},
 submit(){
  if(document.body.classList.contains('solo'))view.click();
  const plan=timing();
  status(true);
  receive({type:'release',plan,start:Date.now()});
  setTimeout(()=>{receive({type:'reset'});status(false)},plan.reset*1000);
 }
};
import('./app.js');
