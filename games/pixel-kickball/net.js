/* Pixel Kickball: Home Run Derby against friends online.
   Everyone kicks in the same stadium at the same time (10 outs each). The strip at the top shows
   everyone's home runs as they go. Most home runs wins; a tie goes to the longest kick. */
(function(){
'use strict';
if(!window.MP||!MP.enabled())return;
let NET=null,chipT=0;
function mine(){const d=G&&G.derby;return d?{hr:d.hr,left:d.left,best:d.best}:{hr:0,left:10,best:0};}
function send(){if(!NET||NET.done)return;const m=mine(),k=m.hr+'/'+m.left+'/'+m.best;if(k!==NET.sent){NET.sent=k;MP.state(m);}}
function chips(){
  if(!NET)return MP.chips(null);
  const m=mine(),list=[{n:'You',txt:'💥'+m.hr+(NET.done?' 🏁':' · '+m.left+' outs left'),me:true}];
  for(const o of MP.others()){if(o.left)continue;const d=o.d||{hr:0,left:10};list.push({n:o.n,txt:o.fin?'🏁 '+o.lbl:'💥'+(d.hr|0)+' · '+(d.left==null?10:d.left)+' outs left'});}
  MP.chips(list);
}
const _end=derbyEnd;
derbyEnd=function(){
  if(!NET)return _end();
  G.state='over';const d=G.derby;NET.done=true;
  SAVE.hr+=d.hr;SAVE.longest=Math.max(SAVE.longest||0,d.best);save();
  showMsg('DERBY OVER!',d.hr+' home runs · longest '+d.best+' ft');
  MP.state(mine());
  // most home runs wins; a tie goes to the longest kick (lower score = better)
  setTimeout(()=>{if(NET&&MP.room)MP.finish((100-d.hr)*10000+(9999-Math.min(9999,d.best)),'💥 '+d.hr+' HR · '+d.best+' ft');},1500);
};
setInterval(()=>{if(!NET)return;send();chips();},400);
MP.setup({g:'derby',title:'Pixel Kickball',vLabel:v=>{const s=STADIUMS[+v];return s?'Home Run Derby · '+s.name:'Home Run Derby';},
  onStart:room=>{
    NET={sent:'',done:false};
    start({mode:'derby',team:SAVE.team,opp:(SAVE.team+1)%8,stad:STADIUMS[+room.v]?+room.v:0,inn:3,limit:0});
    send();chips();
  },
  onQuit:()=>{NET=null;MP.chips(null);titleScreen();}
});
MP.stripAt('calc(env(safe-area-inset-top) + 60px)');
const b=$('t-friend');b.classList.remove('hidden');b.onclick=()=>{auInit();MP.play(null);};
if(MP.autoJoin())MP.play(null);
})();
