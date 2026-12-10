/* Pixel Wrestling: wrestle a friend online.
   The first player in the room runs the match (the "host") with their own buttons for the left wrestler
   and the friend's buttons for the right one. The friend's device sends its button presses and draws the
   match from the host's updates (about 13 a second). Taps are sent as running counts, so none get lost. */
(function(){
'use strict';
if(!window.MP||!MP.enabled())return;
const PICKS={};
const PAL=['#ffd23f','#fff','#fb923c','#cbd5e1','#f472b6','#60a5fa','#34d399','#f87171','#ffffff'];
const ci=c=>{const i=PAL.indexOf(c);return i<0?1:i;};
const STS=['idle','walk','punch','kick','whiff','recover','jump','dropkick','climb','top','dive','lift','held','hurt','down','getup','win','pinning','pinned'];
const PHS=['intro','fight','pin','over'];
const KEYS=['jump','punch','kick','grab','left','right'];
const clean=n=>{n=String(n||'').toUpperCase().replace(/[^A-Z0-9 !?.\-']/g,'').trim().slice(0,10);return n||'FRIEND';};
function hostOf(room){const p=room.pl.find(q=>!q.left);return p?p.id:null;}

// a second look for a wrestler when both friends pick the same one
function altDef(d){
  const p=Object.assign({},d.pal),swap={top:'#dc2626',trunks:'#7f1d1d',boots:'#111827',mask:'#111827',band:'#dc2626',stripe:'#f8fafc',acc:'#f8fafc',visor:'#f43f5e'};
  for(const k in swap)if(p[k])p[k]=swap[k];
  return Object.assign({},d,{pal:p,alt:true});
}

// the host tells the friend about hits, words and sounds so they see and hear them too
const _burst=burst,_pop=pop;
burst=function(x,y,n,cols){if(NET&&NET.host&&NET.started&&NET.ev.length<8)NET.ev.push(['b',Math.round(x),Math.round(y),n,cols.map(ci)]);return _burst(x,y,n,cols);};
pop=function(t,x,y,c,sc){if(NET&&NET.host&&NET.started&&NET.ev.length<8)NET.ev.push(['p',t,Math.round(x),Math.round(y),ci(c||'#ffd23f'),sc||2]);return _pop(t,x,y,c,sc);};
for(const k of Object.keys(sfx)){if(k==='win'||k==='lose')continue;const f=sfx[k];
  sfx[k]=function(a){if(NET&&NET.host&&NET.started&&NET.ev.length<10)NET.ev.push(['s',k,a||0]);return f.apply(sfx,arguments);};}

function startNet(a,b,alt){
  if(!NET||NET.started)return;
  a=ROSTER[a]?a:0;b=ROSTER[b]?b:1;
  audio();clearInput();newMatch(a,b,'normal',false);
  P1.cpu=false;P2.cpu=false;if(alt||a===b)P2.def=altDef(ROSTER[b]);
  NET.me=NET.host?P1:P2;NET.picks=[a,b,P2.def.alt?1:0];NET.started=true;
  show(null);running=true;paused=false;sfx.bell(2);
}

/* ---------- the host ---------- */
window.netInp=function(){
  const inp={left:0,right:0,jumpP:0,punchP:0,kickP:0,grabP:0,any:0},r=NET.rin;
  if(!r)return inp;
  if(performance.now()-NET.rinAt<1500){inp.left=r.l?1:0;inp.right=r.r?1:0;}
  KEYS.forEach((k,i)=>{const c=(r.c&&r.c[i])|0;if(NET.ap[k]==null)NET.ap[k]=c;
    if(c>NET.ap[k]){NET.ap[k]++;inp.any=1;if(i<4)inp[k+'P']=1;}});
  return inp;
};
function w2a(w){return[Math.round(w.x*10)/10,Math.round(w.h*10)/10,w.f,STS.indexOf(w.st),w.t,Math.round(w.hp),Math.round(w.sp),w.inv|0,w.cdir||0,w.mega?1:0,Math.round(w.downT)|0];}
function sendSnap(){
  const m=match,p=m.pin,b=m.big;
  const d={k:'s',w:NET.picks,a:w2a(P1),b:w2a(P2),ph:PHS.indexOf(m.phase),r:[Math.round(ref.x),ref.kneel?1:0,ref.f],sh:shake|0,hy:Math.round(hype*100)/100,
    pn:p?[p.on===P1?1:2,p.count,p.t,p.started?1:0,p.mash,Math.min(p.need,999)]:0,wn:m.winner?(m.winner===P1?1:2):0,
    bg:b&&b.l>0?[NET.bigN,b.t,ci(b.c),Math.min(b.l,999),b.sc,b.yf,b.blink?1:0]:0,e:NET.ev.splice(0)};
  while(JSON.stringify(d).length>390&&d.e.length)d.e.shift();
  MP.state(d);
}

/* ---------- the friend's device ---------- */
function applySnap(s){
  const ap=(w,a)=>{w.tx=a[0];w.th=a[1];w.f=a[2];const st=STS[a[3]]||'idle';
    if(st!==w.st){w.st=st;w.t=a[4];w.hitDone=false;}else if(Math.abs(w.t-a[4])>4)w.t=a[4];
    if(Math.abs(w.tx-w.x)>40)w.x=w.tx;
    w.hp=a[5];w.sp=a[6];w.inv=a[7];w.cdir=a[8];w.mega=!!a[9];w.downT=a[10];};
  ap(P1,s.a);ap(P2,s.b);
  match.phase=PHS[s.ph]||'fight';
  if(s.pn){const p=match.pin||(match.pin={});Object.assign(p,{on:s.pn[0]===1?P1:P2,by:s.pn[0]===1?P2:P1,count:s.pn[1],t:s.pn[2],started:!!s.pn[3],mash:s.pn[4],need:s.pn[5]});}
  else match.pin=null;
  match.winner=s.wn?(s.wn===1?P1:P2):null;
  ref.tx=s.r[0];ref.kneel=!!s.r[1];ref.f=s.r[2];
  shake=Math.max(shake,s.sh|0);hype=s.hy||hype;
  if(s.bg&&s.bg[0]!==NET.gbig){NET.gbig=s.bg[0];match.big={t:s.bg[1],c:PAL[s.bg[2]]||'#fff',l:s.bg[3],age:0,sc:s.bg[4],yf:s.bg[5],blink:!!s.bg[6]};}
  for(const e of (s.e||[])){
    if(e[0]==='b')_burst(e[1],e[2],e[3],(e[4]||[]).map(i=>PAL[i]||'#fff'));
    else if(e[0]==='p')_pop(e[1],e[2],e[3],PAL[e[4]],e[5]);
    else if(e[0]==='s'&&sfx[e[1]])sfx[e[1]](e[2]||undefined);
  }
}
window.gstep=function(){
  if(!NET.started){return;}
  frame++;match.t++;
  if(NET.snap&&NET.snap!==NET.used){NET.used=NET.snap;applySnap(NET.snap);}
  for(const w of [P1,P2]){w.t++;w.anim++;if(w.tx!=null){w.x+=(w.tx-w.x)*.45;w.h+=(w.th-w.h)*.45;}}
  if(ref.tx!=null)ref.x+=(ref.tx-ref.x)*.3;
  for(const p of parts){p.x+=p.vx;p.y+=p.vy;p.vy+=.15;p.l--;}
  parts=parts.filter(p=>p.l>0&&p.y<GROUND+2);
  for(const p of pops){p.y-=.5;p.l--;}
  pops=pops.filter(p=>p.l>0);
  if(match.big){match.big.l--;match.big.age++;if(match.big.l<=0)match.big=null;}
  if(shake>0)shake--;
  if(match.phase==='over'&&match.winner&&NET.overT==null){
    NET.overT=match.t;
    if(match.winner===MEW()){addBelt();setTimeout(()=>sfx.win(),700);}else setTimeout(()=>sfx.lose(),700);
  }
  if(NET.overT!=null&&match.t-NET.overT===160)netOver();
  updateButtons();
};
function sendInput(){
  const now=performance.now(),d={k:'i',l:held.left,r:held.right,c:KEYS.map(k=>pcount[k])},key=JSON.stringify(d);
  if((key!==NET.inKey&&now-NET.lastIn>60)||now-NET.lastIn>450){NET.inKey=key;NET.lastIn=now;MP.state(d);}
}

/* ---------- both ---------- */
window.netTick=function(){
  if(!NET)return;
  const now=performance.now();
  if(!NET.started){
    if(NET.host){const o=NET.otherId;if(PICKS[o]!=null||now-NET.at>3500)startNet(sel.p,PICKS[o]!=null?PICKS[o]:(sel.p+1)%ROSTER.length);}
    else if(now-NET.pickAt>500){NET.pickAt=now;MP.state({k:'pick',p:sel.p});}
    return;
  }
  // a friend who leaves loses the match
  const r=MP.room;
  if(r&&!NET.done&&match.phase!=='over'&&r.pl.some(q=>q.id===NET.otherId&&q.left)){
    match.phase='over';match.pin=null;match.overT=match.t;match.winner=NET.me;set(NET.me,'win');
    big(NET.me===P1?'#W1':'#W2','#ffd23f',{l:999,sc:5});pop('FRIEND LEFT',160,60,'#fff',1);
    if(!NET.host)NET.overT=match.t;addBelt();setTimeout(()=>sfx.win(),700);
  }
  if(NET.host){if(now-NET.lastSnap>76){NET.lastSnap=now;sendSnap();}}
  else sendInput();
};
window.netOver=function(){
  if(!NET||NET.done)return;NET.done=true;
  const won=match.winner===NET.me;
  MP.finish(won?1:2,won?'🏆 Winner!':'🥈 2nd place');
};

MP.setup({g:'wrestle',title:'Pixel Wrestling',vLabel:()=>'1 vs 1 match',
  onStart:room=>{
    const hid=hostOf(room),me=room.pl.find(q=>q.id===MP.id),other=room.pl.find(q=>!q.left&&q.id!==MP.id),hostP=room.pl.find(q=>q.id===hid);
    NET={host:hid===MP.id,otherId:other?other.id:null,names:[clean(hostP&&hostP.n),clean((hid===MP.id?other:me)&&(hid===MP.id?other:me).n)],
      ev:[],ap:{},rin:null,rinAt:0,lastSnap:0,lastIn:0,inKey:'',started:false,done:false,at:performance.now(),pickAt:0,bigN:0,gbig:-1,snap:null,used:null,overT:null,me:null};
    if(NET.host)PICKS[NET.otherId]=PICKS[NET.otherId]!=null?PICKS[NET.otherId]:null;
    show(null);running=false;paused=false;
    MP.state({k:'pick',p:sel.p});
  },
  onState:(id,d)=>{
    if(!d)return;
    if(d.k==='pick'){PICKS[id]=d.p|0;return;}
    if(!NET)return;
    if(d.k==='i'&&NET.host&&id===NET.otherId){NET.rin=d;NET.rinAt=performance.now();}
    else if(d.k==='s'&&!NET.host){NET.snap=d;if(!NET.started&&Array.isArray(d.w))startNet(d.w[0],d.w[1],d.w[2]);}
  },
  onQuit:()=>{NET=null;running=false;titleScreen();}
});
const go=()=>{audio();try{localStorage.setItem('pw_sel',JSON.stringify(sel));}catch(e){}MP.play(null);};
$('b-friend1').classList.remove('hidden');$('b-friend2').classList.remove('hidden');
$('b-friend1').onclick=()=>{audio();buildRoster();show('scr-select');};
$('b-friend2').onclick=go;
if(MP.autoJoin())go();
})();
