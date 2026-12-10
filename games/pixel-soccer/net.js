/* Pixel Soccer: play a friend online.
   The first player in the room runs the match (the "host") and controls the left team. The friend controls
   the right team: their device sends its joystick and button presses, and draws the match from the host's
   updates (about 13 a second). Button presses are numbered, so none get lost. A tie goes to a shootout. */
(function(){
'use strict';
if(!window.MP||!MP.enabled())return;
const B64='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const e1=v=>B64[Math.max(0,Math.min(63,Math.round(v)))];
const e2=v=>{v=Math.max(0,Math.min(4095,Math.round(v)));return B64[v>>6]+B64[v&63];};
const d1=(s,i)=>B64.indexOf(s[i]);
const d2=(s,i)=>B64.indexOf(s[i])*64+B64.indexOf(s[i+1]);
const pk=p=>p?(p.t*11+p.i):63;
const PICKS={};
let lastHud=0;
function hostOf(room){const p=room.pl.find(q=>!q.left);return p?p.id:null;}
function byKey(k){if(k===63||k==null)return null;return G.P.find(p=>p.t*11+p.i===k)||null;}

// the host tells the friend about messages, cards, goals and sounds
const _say=say,_showCard=showCard;
function ev(e){if(NET&&NET.host&&NET.started&&NET.ev.length<10)NET.ev.push(e);}
say=function(t,sub,dur,big){ev(['m',t,sub||'',dur||1.6,big?1:0]);return _say(t,sub,dur,big);};
showCard=function(color,p){ev(['c',color]);return _showCard(color,p);};
for(const k of Object.keys(sfx)){const f=sfx[k];sfx[k]=function(a){ev(['s',k,a==null?null:a]);return f.apply(sfx,arguments);};}
const _scoreGoal=scoreGoal;
scoreGoal=function(s){const b=G.ball;const was=G.phase;const r=_scoreGoal(s);if(was!=='goal'&&G.phase==='goal')ev(['g',s,Math.round(b.x*10),Math.round(b.y*10)]);return r;};

function startHost(A,B){
  audio();show(null);newGame('quick',A,B,false,true);G.hl=120;G.snapCam=1;
  sfx.whistle(true);say('KICK OFF!',A.name+' vs '+B.name,2);updHUD();
  NET.started=true;NET.initT=performance.now();
}
function initInfo(){let ap='';const SK=SKINS,HA=HAIRS;
  for(let k=0;k<22;k++){const p=byKey(k);ap+=p?e1(SK.indexOf(p.skin))+e1(HA.indexOf(p.hair)):'AA';}
  return{A:G.T[0].name,B:G.T[1].name,hl:G.hl,ap};}
function startMirror(inf){
  const A=findT(inf.A)||ALL[0],B=findT(inf.B)||ALL[1];
  audio();show(null);newGame('quick',A,B,false);G.user=1;G.user2=-1;G.hl=inf.hl||120;G.snapCam=1;
  for(let k=0;k<22;k++){const p=byKey(k);if(p&&inf.ap){p.skin=SKINS[d1(inf.ap,k*2)]||p.skin;p.hair=HAIRS[d1(inf.ap,k*2+1)]||p.hair;}}
  NET.mirror=true;NET.started=true;updHUD();
}

/* ---------- the host ---------- */
function sendSnap(){
  const g=G,b=g.ball,r=g.ref;let ps='';
  for(const p of g.P){const f=(p.slide>0?1:0)|(p.down>0?2:0)|(p.dive>0?4:0)|(p.kick>0?8:0)|(p.head>0?16:0)|(p.skill>0?32:0)|(p.hold>0?64:0)|(p.face<0?128:0)|(p.stun>0?256:0);
    ps+=e1(pk(p))+e2((p.x+4)*10)+e2((p.y+4)*10)+e1((p.vx+16)*2)+e1((p.vy+16)*2)+e2(f);}
  const bs=e2((b.x+4)*10)+e2((b.y+4)*10)+e1(b.z*8)+e1(pk(b.owner));
  const rs=e2((r.x+4)*10)+e2((r.y+4)*10)+e1((r.vx+16)*2)+e1((r.vy+16)*2)+e1((r.face<0?1:0)|(r.card>0?2:0));
  const s=g.set,P=g.pen;
  const d={k:'s',p:ps,b:bs,r:rs,ph:g.phase,sc:g.score,h:g.half,t:Math.round(g.t),c:[pk(g.ctrl),pk(g.ctrl2)],ak:NET.lastSeq,
    st:s?[s.type,s.team,pk(s.taker),Math.round(s.t*10),D(s.taker,{x:s.taker.tx,y:s.taker.ty})<.6?1:0]:0,
    pn:P?[P.team,pk(P.taker),pk(P.gk),P.shot==null?9:P.shot+1,P.dive==null?9:P.dive+1,Math.round(P.t*10),P.so?1:0]:0,
    so:g.so?[g.so.r[0].map(x=>x?1:0).join(''),g.so.r[1].map(x=>x?1:0).join('')]:0,
    gl:g.phase==='goal'&&g.scorer?[pk(g.scorer),g.cel||'',Math.round(g.celT*10),g.goalEnd?1:0]:0,
    ov:NET.over!=null?NET.over:-2,e:NET.ev.slice(0,6)};
  for(const k of ['st','pn','so','gl'])if(!d[k])delete d[k];if(d.ov===-2)delete d.ov;if(!d.e.length)delete d.e;
  while(JSON.stringify(d).length>395&&d.e&&d.e.length)d.e.pop();
  NET.ev.splice(0,d.e?d.e.length:0);
  NET.lastLen=JSON.stringify(d).length;MP.state(d);
}
function guestAct(a,x,y){
  const g=G;if(!g||NET.over!=null)return;
  if(a==='shot'){asGuest(()=>{const u=userP();if(u&&g.ball.owner===u&&canShoot()){if(g.phase==='set'&&!canTake())return;shoot(u,Math.min(1,+x||0),y==null?null:+y,1);}});return;}
  if(a==='cel'){if(g.phase==='goal'&&g.scorer&&g.scorer.t===g.user2&&!g.cel&&CELS.some(c=>c[0]===x))celebrate(x);return;}
  if(!['pass','skill','switch','tackle','pu','pm','pd','du','dm','dd'].includes(a))return;
  asGuest(()=>act(a));
}

/* ---------- the friend's device ---------- */
function applySnap(d){
  const g=G,ps=d.p||'',seen=new Set();
  for(let i=0;i+9<=ps.length;i+=9){
    const k=d1(ps,i),p=byKey(k);if(!p)continue;seen.add(p);
    p.tx=d2(ps,i+1)/10-4;p.ty=d2(ps,i+3)/10-4;p.vx=d1(ps,i+5)/2-16;p.vy=d1(ps,i+6)/2-16;const f=d2(ps,i+7);
    p.slide=f&1?.3:0;p.down=f&2?.3:0;if(f&4){if(!(p.dive>0))p.dive=.6;}else p.dive=0;
    p.kick=f&8?.2:0;p.head=f&16?.2:0;p.skill=f&32?.3:0;p.hold=f&64?1:0;p.face=f&128?-1:1;p.stun=f&256?.3:0;
    if(Math.hypot(p.tx-p.x,p.ty-p.y)>6){p.x=p.tx;p.y=p.ty;}
  }
  if(seen.size)g.P=g.P.filter(p=>seen.has(p));
  const b=g.ball,bs=d.b;
  if(bs){b.tx=d2(bs,0)/10-4;b.ty=d2(bs,2)/10-4;b.z=d1(bs,4)/8;b.owner=byKey(d1(bs,5));if(Math.hypot(b.tx-b.x,b.ty-b.y)>8){b.x=b.tx;b.y=b.ty;}}
  const r=g.ref,rs=d.r;
  if(rs){r.tx=d2(rs,0)/10-4;r.ty=d2(rs,2)/10-4;r.vx=d1(rs,4)/2-16;r.vy=d1(rs,5)/2-16;const f=d1(rs,6);r.face=f&1?-1:1;if(!(f&2))r.card=0;}
  const was=g.phase;g.phase=d.ph;g.score=d.sc||g.score;g.half=d.h||g.half;g.t=d.t||0;
  g.ctrl=byKey(d.c&&d.c[1]);
  if(d.st){const tk=byKey(d.st[2]);if(tk)g.set={type:d.st[0],team:d.st[1],taker:tk,t:d.st[3]/10,x:b.tx,y:b.ty,ready:!!d.st[4]};}else g.set=null;
  if(d.pn){const tk=byKey(d.pn[1]),gk=byKey(d.pn[2]);if(tk&&gk)g.pen={team:d.pn[0],taker:tk,gk,shot:d.pn[3]===9?null:d.pn[3]-1,dive:d.pn[4]===9?null:d.pn[4]-1,t:d.pn[5]/10,so:!!d.pn[6]};}else g.pen=null;
  if(d.so){if(!g.so){g.so={r:[[],[]],turn:0,idx:[0,0]};$('pens').classList.remove('hidden');$('qt').textContent='PENS';}
    g.so.r=[d.so[0].split('').map(x=>x==='1'),d.so[1].split('').map(x=>x==='1')];updPens();}
  if(d.gl){g.scorer=byKey(d.gl[0]);g.cel=d.gl[1]||null;g.celT=d.gl[2]/10;g.goalEnd=d.gl[3]?FL:0;
    if(was!=='goal'&&g.scorer&&g.scorer.t===g.user&&!g.cel)$('cel').classList.remove('hidden');
    if(g.cel)$('cel').classList.add('hidden');}
  else if(was==='goal')$('cel').classList.add('hidden');
  if(typeof d.ak==='number')NET.acts=NET.acts.filter(a=>a[0]>d.ak);
  for(const e of (d.e||[])){
    if(e[0]==='m')_say(e[1],e[2],e[3],!!e[4]);
    else if(e[0]==='c')_showCard(e[1]);
    else if(e[0]==='s'&&sfx[e[1]])(e[2]==null?sfx[e[1]]():sfx[e[1]](e[2]));
    else if(e[0]==='g'){const s=e[1],x=e[2]/10,y=e[3]/10;g.flash=.15;
      for(let i=0;i<70;i++)g.parts.push({x:x+rr(-3,3),y:y+rr(-4,4),z:rr(1,5),vx:rr(-4,4),vy:rr(-4,4),vz:rr(4,12),c:pick([g.kit[s].J,g.kit[s].S,'#ffd23f','#ffffff']),l:rr(1.5,2.8)});}
  }
  if(d.ov!=null&&d.ov!==-2&&NET.over==null)netOver(d.ov);
}
window.gframe=function(dt){
  const g=G;if(!g)return;
  if(NET.snap&&NET.snap!==NET.used){NET.used=NET.snap;applySnap(NET.snap);}
  g.time+=dt;
  if(g.msgT>0){g.msgT-=dt;if(g.msgT<=0)$('msg').innerHTML='';}
  if(g.cardT>0){g.cardT-=dt;if(g.cardT<=0)$('card').style.display='none';}
  if(g.ref.card>0)g.ref.card-=dt;
  const k=Math.min(1,dt*9);
  for(const p of [...g.P,g.ref]){p.anim+=dt;if(p.tx!=null){p.x+=(p.tx-p.x)*k;p.y+=(p.ty-p.y)*k;}if(p.dive>0)p.dive=Math.max(.01,p.dive-dt);}
  const b=g.ball;if(b.tx!=null){const ox=b.x,oy=b.y;b.x+=(b.tx-b.x)*Math.min(1,dt*12);b.y+=(b.ty-b.y)*Math.min(1,dt*12);b.roll+=Math.hypot(b.x-ox,b.y-oy);}
  for(const q of g.parts){q.vz-=14*dt;q.x+=q.vx*dt;q.y+=q.vy*dt;q.z+=q.vz*dt;if(q.z<0){q.z=0;q.vx*=.5;q.vy*=.5;q.vz=0;}q.l-=dt;}g.parts=g.parts.filter(q=>q.l>0);
  const now=performance.now();if(now-lastHud>250){lastHud=now;updHUD();}
};
window.netAct=function(a,x,y){
  if(!NET||!NET.mirror)return;const g=G;
  if(a==='shoot'){const u=userP();if(!u||g.ball.owner!==u||g.charge)return;
    if(g.phase==='set'&&!(g.set&&g.set.type==='fk'&&canTake()))return;if(g.phase!=='live'&&g.phase!=='set')return;
    g.charge={t0:g.time};$('pbarF').style.width='0';$('pbar').classList.remove('good','hidden');$('pbarT').textContent='POWER';return;}
  NET.seq++;NET.acts.push([NET.seq,a,x==null?null:(typeof x==='number'?Math.round(x*100)/100:x),y==null?null:Math.round(y*100)/100]);
  if(NET.acts.length>8)NET.acts.shift();
  sendInput(true);
};
function sendInput(force){
  const now=performance.now(),v=inputVec(),d={k:'i',x:Math.round(v[0]*100),y:Math.round(v[1]*100),a:NET.acts},key=d.x+','+d.y+','+NET.acts.length;
  if(!force&&key===NET.inKey&&now-NET.lastIn<400)return;
  if(!force&&now-NET.lastIn<66)return;
  NET.inKey=key;NET.lastIn=now;MP.state(d);
}

/* ---------- both ---------- */
window.netTick=function(){
  if(!NET)return;const now=performance.now();
  if(!NET.started){
    if(NET.host){const o=NET.otherId;if(PICKS[o]!=null||now-NET.at>4000){
      const A=findT(save.me)||pick(LEAGUE.wc),B=findT(PICKS[o])||pick(LEAGUE.wc.filter(t=>t!==A));startHost(A,B);}}
    else{if(now-NET.pickAt>500){NET.pickAt=now;MP.state({k:'pick',t:save.me||''});}
      if(NET.init)startMirror(NET.init);}
    return;
  }
  const r=MP.room;
  if(r&&NET.over==null&&r.pl.some(q=>q.id===NET.otherId&&q.left)){
    G.phase='over';_say('FRIEND LEFT','You win!',3,true);netOver(NET.host?0:1);
  }
  if(NET.host){
    if(NET.rin&&now-NET.rinAt>1500)NET.gvec=[0,0];
    if(!NET.heard&&now-NET.initAt>450){NET.initAt=now;MP.state(Object.assign({k:'init'},initInfo()));}
    else if(now-NET.lastSnap>76){NET.lastSnap=now;sendSnap();}
  }else sendInput(false);
};
window.netOver=function(w){
  if(!NET||NET.over!=null)return;NET.over=w;
  const me=NET.host?0:1,g=G,a=g.score[me],b=g.score[1-me],pens=g.so?' pens':'';
  setTimeout(()=>{if(NET&&MP.room)MP.finish(w===me?1:2,(w===me?'🏆 Won ':'Lost ')+a+'-'+b+pens);},NET.host?600:300);
};
window.netGo=function(){audio();try{store();}catch(e){}MP.play(null);};

MP.setup({g:'soccer',title:'Pixel Soccer',vLabel:()=>'2 halves · 2 min each',
  onStart:room=>{
    const hid=hostOf(room),other=room.pl.find(q=>!q.left&&q.id!==MP.id);
    $('cel').classList.add('hidden');$('pbar').classList.add('hidden');$('pens').classList.add('hidden');
    NET={host:hid===MP.id,otherId:other?other.id:null,ev:[],seq:0,acts:[],lastSeq:0,rin:null,rinAt:0,gvec:[0,0],lastSnap:0,lastIn:0,inKey:'',
      started:false,mirror:false,over:null,initAt:0,init:null,at:performance.now(),pickAt:0,snap:null,used:null,heard:false,initT:0};
    paused=false;show(null);
    MP.state({k:'pick',t:save.me||''});
  },
  onState:(id,d)=>{
    if(!d)return;
    if(d.k==='pick'){PICKS[id]=String(d.t||'');return;}
    if(!NET)return;
    if(d.k==='i'&&NET.host&&id===NET.otherId){
      NET.heard=true;NET.rin=d;NET.rinAt=performance.now();NET.gvec=[(d.x|0)/100,(d.y|0)/100];
      if(NET.started)for(const a of (d.a||[])){if(!Array.isArray(a)||a[0]<=NET.lastSeq)continue;NET.lastSeq=a[0];guestAct(a[1],a[2],a[3]);}
    }else if(d.k==='s'&&!NET.host){NET.snap=d;}
    else if(d.k==='init'&&!NET.host){NET.init=d;}
  },
  onQuit:()=>{NET=null;running=false;document.body.classList.remove('playing');$('btns').innerHTML='';btnKey='';$('cel').classList.add('hidden');show('scr-title');demo();}
});
$('b-friend').classList.remove('hidden');$('b-friendbr').classList.remove('hidden');
$('b-friend').onclick=()=>{audio();pickTeam('friend','me');};
if(MP.autoJoin()){if(save.me&&findT(save.me))netGo();else pickTeam('friend','me');}
})();
