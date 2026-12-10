/* Pixel Football: play a friend online.
   The first player in the room runs the game (the "host") and plays the left team. The friend plays the
   right team: they pick their own plays, hike, run, throw and tackle from their device, which sends the
   joystick and numbered button presses to the host and draws the game from the host's updates. */
(function(){
'use strict';
if(!window.MP||!MP.enabled())return;
const B64='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const e1=v=>B64[Math.max(0,Math.min(63,Math.round(v)))];
const e2=v=>{v=Math.max(0,Math.min(4095,Math.round(v)));return B64[v>>6]+B64[v&63];};
const d1=(s,i)=>B64.indexOf(s[i]);
const d2=(s,i)=>B64.indexOf(s[i])*64+B64.indexOf(s[i+1]);
const ROLES=['OL','OL','OL','QB','RB','WR','WR','DL','DL','DL','LB','CB','CB','S'];
const PICKS={};
let lastHud=0;
function hostOf(room){const p=room.pl.find(q=>!q.left);return p?p.id:null;}
const idx=p=>p?G.P.indexOf(p):-1;
const r1=v=>Math.round(v*10)/10;

const _say=say;
function ev(e){if(NET&&NET.host&&NET.started&&NET.ev.length<10)NET.ev.push(e);}
say=function(t,sub,dur,big){ev(['m',t,sub||'',dur||1.6,big?1:0]);return _say(t,sub,dur,big);};
for(const k of Object.keys(sfx)){const f=sfx[k];sfx[k]=function(a){ev(['s',k,a==null?null:a]);return f.apply(sfx,arguments);};}
const _td=touchdown;
touchdown=function(c){const r=_td(c);ev(['t',c.t,r1(c.x),r1(c.y)]);return r;};

function startHost(A,B){
  audio();show(null);newGame(A.mode,A.t,B.t,false,true);G.qlen=60;G.clock=60;G.snapCam=1;updHUD();
  NET.started=true;
}
function startMirror(inf){
  const A=findT(inf.am,inf.a)||LEAGUE.college[0],B=findT(inf.bm,inf.b)||LEAGUE.college[1];
  audio();show(null);newGame(inf.am||'college',A,B,false);G.user=1;G.user2=-1;G.snapCam=1;
  $('calls').classList.add('hidden');
  NET.mirror=true;NET.started=true;updHUD();
}

/* ---------- the host ---------- */
function sendSnap(){
  const g=G;let ps='';
  for(const p of g.P){const f=(p.down?1:0)|(p.dive>0?2:0)|(p.juke>0?4:0)|(p.eng?8:0)|(p.face<0?16:0)|(p.stun>0?32:0);
    ps+=e2((p.x+4)*10)+e2((p.y+4)*10)+e1((p.vx+16)*2)+e1((p.vy+16)*2)+e1(f)+e1(SKINS.indexOf(p.skin));}
  const b=g.ball;let bs;
  if(b.st==='air')bs=['a',r1(b.sx),r1(b.sy),r1(b.ex),r1(b.ey),Math.round(b.T*100)/100,Math.round(b.t*100)/100,r1(b.h)];
  else if(b.st==='kick'&&g.kick)bs=['k',r1(g.kick.sx),r1(g.kick.ex),r1(g.kick.ey),g.kick.T,g.kick.h,g.kind,Math.round(g.pt*100)/100];
  else bs=['h',idx(g.car)];
  const d={k:'s',p:ps,pid:g.pid,o:g.P[0]?g.P[0].t:g.poss,b:bs,
    g:[g.phase,g.q,Math.round(g.clock),g.score[0],g.score[1],g.poss,r1(g.los),g.down,r1(g.fd),g.ot?1:0,g.canPass?1:0,g.strut?1:0,g.throwA>0?1:0,r1(g.x0||0),g.ocall?1:0,g.dcall?1:0],
    ak:NET.lastSeq,c:idx(g.ctrl2)};
  if(g.phase==='td'&&g.scorer)d.td=[idx(g.scorer),g.cel||'',Math.round(g.celT*10),g.celMode||''];
  if(NET.over)d.ov=1;
  if(NET.ev.length)d.e=NET.ev.slice(0,6);
  while(JSON.stringify(d).length>395&&d.e&&d.e.length)d.e.pop();
  NET.ev.splice(0,d.e?d.e.length:0);
  MP.state(d);
}
function guestAct(a,x,y){
  const g=G;if(!g||NET.over)return;
  if(a==='call'){if(g.phase!=='call')return;const off=g.poss===g.user2;
    const ok=off?(OFF.some(p=>p.id===x)||x==='punt'||x==='fg'):DEF.some(d=>d.id===x);if(!ok)return;
    if(off)g.ocall=x;else g.dcall=x;toPresnap();return;}
  if(a==='hike'){if(g.phase==='presnap'&&g.poss===g.user2)snap();return;}
  if(a==='cel'){if(g.phase==='td'&&g.scorer&&g.scorer.t===g.user2&&!g.cel&&CELK.includes(x))celebrate(x);return;}
  if(a==='throw'){asGuest(()=>{const u=userP();if(g.phase==='live'&&g.car===g.QB&&u===g.QB&&g.canPass&&g.ball.st==='held'){const r=[g.WR[0],g.WR[1],g.RB][(x|0)-1];if(r)throwTo(g.QB,r,Math.max(0,Math.min(1,+y||0)));}});return;}
  if(!['dive','juke','strut','switch'].includes(a))return;
  asGuest(()=>act(a));
}

/* ---------- the friend's device ---------- */
function rebuild(d){
  const g=G,o=d.o,ps=d.p||'',n=Math.floor(ps.length/8);g.P=[];
  for(let i=0;i<n;i++){const p=mkP(i<7?o:1-o,ROLES[i]||'OL',0,0);p.skin=SKINS[d1(ps,i*8+7)]||p.skin;g.P.push(p);}
  const P=g.P;g.OL=P.slice(0,3);g.QB=P[3];g.RB=P[4];g.WR=[P[5],P[6]];g.DL=P.slice(7,10);g.LB=P[10];g.CB=[P[11],P[12]];g.S=P[13];
  NET.pid=d.pid;NET.fresh=true;
}
function applySnap(d){
  const g=G;
  if(d.pid!==NET.pid||!g.P||g.P.length!==Math.floor((d.p||'').length/8))rebuild(d);
  const ps=d.p||'';
  g.P.forEach((p,i)=>{const j=i*8;p.tx=d2(ps,j)/10-4;p.ty=d2(ps,j+2)/10-4;p.vx=d1(ps,j+4)/2-16;p.vy=d1(ps,j+5)/2-16;const f=d1(ps,j+6);
    p.down=!!(f&1);if(f&2){if(!(p.dive>0))p.dive=.42;}else p.dive=0;p.juke=f&4?.3:0;p.eng=f&8?{}:null;p.face=f&16?-1:1;p.stun=f&32?.2:0;
    if(NET.fresh||Math.hypot(p.tx-p.x,p.ty-p.y)>6){p.x=p.tx;p.y=p.ty;}});
  if(NET.fresh)g.snapCam=1;NET.fresh=false;
  const G0=d.g,was=g.phase;
  [g.phase,g.q,g.clock,g.score[0],g.score[1],g.poss,g.los,g.down,g.fd]=G0;g.ot=!!G0[9];g.canPass=!!G0[10];g.strut=!!G0[11];g.throwA=G0[12]?.3:0;g.x0=G0[13];
  if(d.c>=0&&g.P[d.c])g.ctrl=g.P[d.c];
  const b=d.b;
  if(b[0]==='a'){if(g.ball.st!=='air'||Math.abs(g.ball.ex-b[3])>.05||Math.abs((g.ball.t||0)-b[6])>.25)g.ball={st:'air',sx:b[1],sy:b[2],ex:b[3],ey:b[4],T:b[5],t:b[6],h:b[7],x:b[1],y:b[2],z:1.5};g.car=null;}
  else if(b[0]==='k'){g.kick={sx:b[1],ex:b[2],ey:b[3],T:b[4],h:b[5]};g.kind=b[6];if(g.ball.st!=='kick'||Math.abs(g.pt-b[7])>.25)g.pt=b[7];if(g.ball.st!=='kick')g.ball={st:'kick',x:b[1],y:MID,z:0};g.car=null;}
  else{g.ball={st:'held'};g.car=b[1]>=0?g.P[b[1]]:null;}
  // pick a play: show the cards once per play when it's my turn to choose
  const mineOff=g.poss===g.user,mineDone=mineOff?G0[14]:G0[15];
  if(g.phase==='call'&&!mineDone&&NET.calledPid!==d.pid){NET.calledPid=d.pid;showCalls();}
  if(g.phase!=='call')$('calls').classList.add('hidden');
  if(d.td){g.scorer=g.P[d.td[0]]||null;g.cel=d.td[1]||null;g.celT=d.td[2]/10;g.celMode=d.td[3]||null;
    if(was!=='td'&&g.scorer&&g.scorer.t===g.user&&!g.cel){$('celTitle').textContent=(g.celMode==='fum'?'FUMBLE RECOVERY!':g.celMode==='int'?'INTERCEPTION!':'TOUCHDOWN!')+' PICK A CELEBRATION';$('cel').classList.remove('hidden');}
    if(g.cel)$('cel').classList.add('hidden');}
  else{if(was==='td')$('cel').classList.add('hidden');g.scorer=null;g.cel=null;}
  if(typeof d.ak==='number')NET.acts=NET.acts.filter(a=>a[0]>d.ak);
  for(const e of (d.e||[])){
    if(e[0]==='m')_say(e[1],e[2],e[3],!!e[4]);
    else if(e[0]==='s'&&sfx[e[1]])(e[2]==null?sfx[e[1]]():sfx[e[1]](e[2]));
    else if(e[0]==='t'){const T=g.T[e[1]];for(let i=0;i<60;i++)g.parts.push({x:e[2]+rr(-3,3),y:e[3]+rr(-3,3),z:rr(2,6),vx:rr(-4,4),vy:rr(-4,4),vz:rr(4,12),c:pick([T.p,T.s,'#ffd23f','#ffffff']),l:rr(1.5,2.6),conf:1});}
  }
  if(d.ov&&!NET.over)netOver();
}
window.gframe=function(dt){
  const g=G;if(!g)return;
  if(NET.snap&&NET.snap!==NET.used){NET.used=NET.snap;applySnap(NET.snap);}
  if(g.msgT>0&&(g.msgT-=dt)<=0)$('msg').innerHTML='';
  for(const q of g.parts){q.x+=q.vx*dt;q.y+=q.vy*dt;q.z+=q.vz*dt;q.vz-=30*dt;if(q.z<0){q.z=0;q.vz*=-.4;q.vx*=.6;q.vy*=.6;}q.l-=dt;}g.parts=g.parts.filter(q=>q.l>0);
  const k=Math.min(1,dt*10);
  for(const p of g.P){p.anim+=dt;if(p.tx!=null){p.x+=(p.tx-p.x)*k;p.y+=(p.ty-p.y)*k;}if(p.dive>0)p.dive=Math.max(.01,p.dive-dt);}
  const b=g.ball;
  if(b.st==='air'){b.t+=dt;const f=Math.min(1,b.t/b.T);b.x=b.sx+(b.ex-b.sx)*f;b.y=b.sy+(b.ey-b.sy)*f;b.z=1.5+Math.sin(f*Math.PI)*b.h;}
  else if(b.st==='kick'&&g.kick){g.pt+=dt;const K=g.kick,f=Math.min(1,Math.max(0,g.pt-.4)/K.T);b.x=K.sx+(K.ex-K.sx)*f;b.y=MID+(K.ey-MID)*f;b.z=Math.sin(f*Math.PI)*K.h+(g.kind==='fg'?f*3:0);}
  if(g.phase==='td'&&g.cel)g.celT+=dt;
  const now=performance.now();if(now-lastHud>200){lastHud=now;updHUD();}
  updBtns();updPbar();
};
window.netAct=function(a,x,y){
  if(!NET||!NET.mirror)return;const g=G;
  if(a[0]==='t'&&a.length===2){ // start charging a throw here; the power goes to the host when you let go
    if(g.phase==='live'&&g.car===g.QB&&g.QB&&g.QB.t===g.user&&g.canPass&&g.ball.st==='held'&&!g.charge){const r=[g.WR[0],g.WR[1],g.RB][+a[1]-1];
      if(r){g.charge={r,n:a[1],t0:performance.now()};$('pbarT').textContent='POWER';$('pbarF').style.width='0';$('pbar').classList.remove('good');$('pbar').classList.remove('hidden');}}
    return;}
  NET.seq++;NET.acts.push([NET.seq,a,x==null?null:x,y==null?null:y]);if(NET.acts.length>8)NET.acts.shift();
  sendInput(true);
};
function sendInput(force){
  const now=performance.now(),v=inputVec(),d={k:'i',x:Math.round(v[0]*100),y:Math.round(v[1]*100),a:NET.acts},key=d.x+','+d.y+','+NET.acts.length;
  if(!force&&key===NET.inKey&&now-NET.lastIn<400)return;
  if(!force&&now-NET.lastIn<66)return;
  NET.inKey=key;NET.lastIn=now;MP.state(d);
}

/* ---------- both ---------- */
function myPick(){return{m:NET&&NET.mode||'college',t:save[NET&&NET.mode||'college'].me||''};}
window.netTick=function(){
  if(!NET)return;const now=performance.now();
  if(!NET.started){
    if(NET.host){const o=NET.otherId,pk=PICKS[o];if(pk||now-NET.at>4000){
      const mp=myPick(),am=mp.m,A=findT(am,mp.t)||pick(LEAGUE[am]);
      let bm=pk&&LEAGUE[pk.m]?pk.m:'college',B=pk?findT(bm,pk.t):null;if(!B){B=pick(LEAGUE[bm].filter(t=>t!==A));}
      NET.info={a:A.name,am,b:B.name,bm};startHost({mode:am,t:A},{mode:bm,t:B});}}
    else{if(now-NET.pickAt>500){NET.pickAt=now;MP.state(Object.assign({k:'pick'},myPick()));}
      if(NET.init)startMirror(NET.init);}
    return;
  }
  const r=MP.room;
  if(r&&!NET.over&&r.pl.some(q=>q.id===NET.otherId&&q.left)){_say('FRIEND LEFT','You win!',3,true);netOver(true);}
  if(NET.host){
    if(NET.rin&&now-NET.rinAt>1500)NET.gvec=[0,0];
    if(!NET.heard&&now-NET.initAt>450){NET.initAt=now;MP.state(Object.assign({k:'init'},NET.info));}
    else if(now-NET.lastSnap>76){NET.lastSnap=now;sendSnap();}
  }else sendInput(false);
};
window.netOver=function(forfeit){
  if(!NET||NET.over)return;NET.over=true;
  const me=NET.host?0:1,g=G,a=g.score[me],b=g.score[1-me],won=forfeit?true:a>b;
  setTimeout(()=>{if(NET&&MP.room)MP.finish(won?1:2,(won?'🏆 Won ':'Lost ')+a+'-'+b);},NET.host?600:300);
};
window.netGo=function(mode,name){audio();try{store();}catch(e){}window.FRIEND_MODE=mode;MP.play(null);};

MP.setup({g:'football',title:'Pixel Football',vLabel:()=>'4 quarters · 1 min each',
  onStart:room=>{
    const hid=hostOf(room),other=room.pl.find(q=>!q.left&&q.id!==MP.id);
    $('cel').classList.add('hidden');$('pbar').classList.add('hidden');$('calls').classList.add('hidden');
    NET={host:hid===MP.id,otherId:other?other.id:null,mode:window.FRIEND_MODE||(save.pro&&save.pro.me&&!(save.college&&save.college.me)?'pro':'college'),
      ev:[],seq:0,acts:[],lastSeq:0,rin:null,rinAt:0,gvec:[0,0],lastSnap:0,lastIn:0,inKey:'',started:false,mirror:false,over:false,
      at:performance.now(),pickAt:0,snap:null,used:null,heard:false,initAt:0,init:null,info:null,pid:-1,calledPid:-1};
    paused=false;show(null);
    MP.state(Object.assign({k:'pick'},myPick()));
  },
  onState:(id,d)=>{
    if(!d)return;
    if(d.k==='pick'){PICKS[id]={m:String(d.m||'college'),t:String(d.t||'')};return;}
    if(!NET)return;
    if(d.k==='i'&&NET.host&&id===NET.otherId){
      NET.heard=true;NET.rin=d;NET.rinAt=performance.now();NET.gvec=[(d.x|0)/100,(d.y|0)/100];
      if(NET.started)for(const a of (d.a||[])){if(!Array.isArray(a)||a[0]<=NET.lastSeq)continue;NET.lastSeq=a[0];guestAct(a[1],a[2],a[3]);}
    }else if(d.k==='s'&&!NET.host){NET.snap=d;}
    else if(d.k==='init'&&!NET.host){NET.init=d;}
  },
  onQuit:()=>{NET=null;running=false;document.body.classList.remove('playing');$('btns').innerHTML='';btnKey='';$('cel').classList.add('hidden');$('calls').classList.add('hidden');show('scr-title');demo();}
});
$('b-friend').classList.remove('hidden');
$('b-friend').onclick=()=>{audio();window.FRIEND_PICK=1;pickTeam('college','me');};
if(MP.autoJoin()){const m=save.college&&save.college.me?'college':save.pro&&save.pro.me?'pro':null;if(m)netGo(m,save[m].me);else{window.FRIEND_PICK=1;pickTeam('college','me');}}
})();
