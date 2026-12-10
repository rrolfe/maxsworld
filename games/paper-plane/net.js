/* Paper Plane: a throwing contest with friends online. Everyone gets 3 throws at the same time;
   the strip at the top shows everyone's best throw, and the longest throw wins. */
(function(){
'use strict';
if(!window.MP||!MP.enabled())return;
let NET=null;
const best=()=>NET?Math.round(NET.best):0;
function chips(){
  if(!NET)return MP.chips(null);
  const list=[{n:'You',txt:(NET.done?'🏁 ':'')+best()+' m · '+Math.max(0,3-NET.n)+' throws left',me:true}];
  for(const o of MP.others()){if(o.left)continue;const d=o.d||{};list.push({n:o.n,txt:o.fin?'🏁 '+o.lbl:(d.b|0)+' m · '+(d.l==null?3:d.l)+' throws left'});}
  MP.chips(list);
}
const _land=land;
land=function(){
  const was=phase;const r=_land.apply(this,arguments);
  if(NET&&was==='fly'&&!NET.done){NET.n++;NET.best=Math.max(NET.best,Math.max(0,S.x));MP.state({b:best(),l:3-NET.n});
    if(NET.n>=3){NET.done=true;setTimeout(()=>{if(NET&&MP.room)MP.finish(1e6-best(),'✈️ '+best()+' m');},1600);}}
  return r;
};
setInterval(chips,400);
MP.stripAt('calc(env(safe-area-inset-top) + 50px)');
MP.setup({g:'plane',title:'Paper Plane',vLabel:()=>'3 throws each · longest wins',
  onStart:()=>{NET={n:0,best:0,done:false};audio();show(null);newThrow();MP.state({b:0,l:3});chips();},
  onQuit:()=>{NET=null;MP.chips(null);show('scr-title');}
});
const start=$('b-start');
const b=document.createElement('button');b.className='btn';b.id='b-friend';b.textContent='👥 VS A FRIEND';
b.style.cssText='background:#2563eb;color:#fff;margin-top:10px';b.onclick=()=>{audio();MP.play(null);};
start.parentNode.insertBefore(b,start.nextSibling);start.parentNode.insertBefore(document.createElement('br'),b);
if(MP.autoJoin())MP.play(null);
})();
