const $=q=>document.querySelector(q),PRE='pokerclub-v1-';
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const load=(k,d)=>{try{return JSON.parse(localStorage[k])??d}catch{return d}},save=(k,v)=>{try{localStorage[k]=JSON.stringify(v)}catch{}};
const token=load('pc_token')||crypto.randomUUID();save('pc_token',token);
const stats=load('pc_stats',{mains:0,gagnées:0,'plus gros pot':0,'tapis':0});
for(const k of ['parties','tournois gagnés','tournois perdus'])stats[k]??=0;
const AV=['🙂','🦊','🐯','🐸','👑','🤠'],faces=new Map(),SID=Date.now(),calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
let av='🙂',moving=false;
let peer,conn,isHost,T,cfg,code,name,S,timer,last,seen=Date.now(),shown=0,counted=0,sound=load('pc_sound',true),ac;
const links=new Map(),waiting=new Map(),heard=new Map();
const banner=t=>{$('#banner').textContent=t;$('#banner').hidden=!t};
function beep(f){if(!sound)return;try{ac=ac||new AudioContext();const o=ac.createOscillator(),g=ac.createGain();o.frequency.value=f;g.gain.value=.05;o.connect(g).connect(ac.destination);o.start();o.stop(ac.currentTime+.09)}catch{}}
function addChat(m){const d=document.createElement('p');d.textContent=new Date(m.at).toLocaleTimeString('fr',{hour:'2-digit',minute:'2-digit'})+' '+m.name+' : '+m.text;$('#log').append(d);d.scrollIntoView({block:'nearest'})}
function chat(who,text){const m={t:'chat',name:who,text,at:Date.now()};for(const c of links.values())if(c.open)c.send(m);addChat(m)}
const find=tok=>T.seats.findIndex(p=>p&&p.tok===tok),count=()=>T.seats.filter(Boolean).length;
function enter(){name=$('#name').value.trim().slice(0,14)||'Joueur';save('pc_name',name);av=$('#avatar').value;save('pc_av',av);$('#home').hidden=true;$('#game').hidden=false}
function host(){
 enter();isHost=true;
 const num=(id,min,max)=>Math.min(max,Math.max(min,+$(id).value||min));
 cfg={mode:$('#mode').value,stack:num('#stack',100,1e6),bb:num('#bb',2,1e4),max:num('#max',2,8),think:num('#think',10,120),every:num('#every',1,60),mult:num('#mult',1.25,4),delay:num('#delay',.5,10),talk:$('#talk').checked,fill:$('#fill').checked};
 T={seats:Array(8).fill(null),dealer:-1,board:[],street:4,turn:-1,hand:0,seq:0,bb:cfg.bb,msg:'Partagez le code, puis distribuez',rank:[],started:false};
 serve(newCode(),()=>{faces.set(token,av);join(token,name)});
}
const newCode=()=>Array.from({length:5},()=>'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[rnd(31)]).join('');
function serve(c2,ready){
 code=c2;peer=new Peer(PRE+code);
 peer.on('open',()=>{banner('');ready()});
 peer.on('disconnected',()=>setTimeout(()=>!peer.destroyed&&peer.reconnect(),1500));
 peer.on('error',e=>banner('Connexion : '+e.type));
 peer.on('connection',c=>{let tok;c.on('data',m=>{
  if(!m||typeof m!=='object')return;
  if(m.t==='hello'&&!tok&&typeof m.token==='string'&&m.token!==token){tok=m.token;const old=links.get(tok);links.set(tok,c);old?.close();faces.set(tok,AV.includes(m.av)?m.av:'🙂');heard.set(tok,Date.now());join(tok,String(m.name).slice(0,14))}
  else if(tok&&links.get(tok)===c){heard.set(tok,Date.now());receive(tok,m)}
 });c.on('close',()=>{if(tok&&links.get(tok)===c)away(tok)})});
}
function join(tok,n){const i=find(tok);if(i>=0){T.seats[i].away=false;T.seats[i].gone=false}else{waiting.set(tok,n);if(T.street===4)seat()}chat('•',n+' arrive');sync()}
function away(tok){links.delete(tok);waiting.delete(tok);const p=T.seats[find(tok)];if(p){p.away=true;chat('•',p.name+' est déconnecté')}sync()}
function seat(){
 if(cfg.mode==='tournoi'&&T.started)return;
 for(const [tok,n] of waiting){let i=count()<cfg.max?T.seats.findIndex(p=>!p):T.seats.findIndex(p=>p&&p.bot);if(i<0)break;T.seats[i]={tok,name:n,chips:cfg.stack};waiting.delete(tok)}
}
function addBot(){const i=T.seats.findIndex(p=>!p);if(i<0||count()>=cfg.max||(cfg.mode==='tournoi'&&T.started))return false;const types=Object.keys(BOTS),bot=$('#level').value||types[rnd(types.length)];T.seats[i]={tok:'bot'+crypto.randomUUID(),name:'Bot '+(i+1)+' '+bot,bot,chips:cfg.stack};return true}
function remove(i){const p=T.seats[i];if(!p)return;p.gone=true;if(T.street<4)drop(T,i);else T.seats[i]=null;sync()}
function receive(tok,m){
 const i=find(tok),n=i>=0?T.seats[i].name:waiting.get(tok);
 if(m.t==='ready'&&moving)handOver(m.code);
 if(m.t==='chat'&&n&&cfg.talk)chat(n,String(m.text).slice(0,200));
 if(m.t==='leave'){waiting.delete(tok);links.delete(tok);chat('•',n+' quitte la table');i>=0?remove(i):sync()}
 if(m.t==='act'&&i>=0&&m.hand===T.hand&&m.seq===T.seq&&act(T,i,m.type,+m.to))sync();
}
function deal(){
 clearTimeout(timer);if(T.street<4)return;
 if(T.over){for(const p of T.seats)if(p){p.chips=cfg.stack;p.out=false}Object.assign(T,{over:false,started:false,hand:0,rank:[]})}
 T.seats.forEach((p,i)=>{if(p?.gone)T.seats[i]=null});
 for(const p of T.seats)if(p&&!p.chips){if(cfg.mode==='cash')p.chips=cfg.stack;else if(!p.out){p.out=true;T.rank.unshift(p.name)}}
 seat();if(cfg.fill)while(addBot());
 for(const p of T.seats)if(p)p.sit=p.away&&cfg.mode==='cash';
 const ok=T.seats.filter(p=>p&&p.chips&&!p.sit);
 if(ok.length<2){T.board=[];if(cfg.mode==='tournoi'&&T.started&&ok.length){T.over=true;T.winner=ok[0].tok;T.msg='Vainqueur : '+[ok[0].name,...T.rank].map((n,i)=>(i+1)+'. '+n).join(' ')}else T.msg='Il faut au moins 2 joueurs';return sync()}
 if(!T.started)T.t0=Date.now();T.bb=cfg.mode==='tournoi'?Math.round(cfg.bb*cfg.mult**Math.floor((Date.now()-T.t0)/(cfg.every*60000))):cfg.bb;T.started=true;start(T);sync();
}
function auto(){const i=T.turn,p=T.seats[i];if(!p)return;if(p.bot){if(!act(T,i,...botMove(T,i)))act(T,i,'call')}else act(T,i,T.cur>p.bet?'fold':'call');sync()}
function view(tok){const me=find(tok);return {code,me,hand:T.hand,seq:T.seq,board:T.board,street:T.street,turn:T.turn,cur:T.cur,min:T.min,dealer:T.dealer,sbI:T.sbI,bbI:T.bbI,left:Math.max(0,T.end-Date.now()),talk:cfg.talk,watchers:[...waiting.values()],result:T.over&&me>=0?(T.winner===tok?'gagnés':'perdus'):'',msg:T.msg,watch:waiting.size,pots:pots(T).map(p=>p[0]),
 seats:T.seats.map((p,i)=>p&&{name:p.name,chips:p.chips,bet:p.bet||0,folded:p.folded,allin:p.allin,away:p.away,bot:!!p.bot,av:faces.get(p.tok)||'🙂',in:p.in,action:p.action,acted:p.acted,win:p.win,cards:i===me||(T.show&&!p.folded)?p.cards||[]:p.in&&!p.folded?['','']:[]})}}
function sync(){
 const key=T.hand+':'+T.seq+':'+T.turn+':'+T.street;
 if(key!==last){last=key;clearTimeout(timer);
  if(T.street<4){const p=T.seats[T.turn],ms=p.bot?cfg.delay*1000:p.away?3000:cfg.think*1000;T.end=Date.now()+ms;timer=setTimeout(auto,ms)}
  else if(T.hand&&T.started&&!T.over)timer=setTimeout(deal,7000)}
 for(const [tok,c] of links)if(c.open)c.send({t:'state',s:view(tok)});
 render(view(token));
}
function guest(){
 code=$('#code').value.trim().toUpperCase();if(code.length!==5)return alert('Saisissez le code à 5 caractères');
 enter();banner('Connexion…');peer=new Peer();peer.on('open',link);
 peer.on('disconnected',()=>setTimeout(()=>!peer.destroyed&&peer.reconnect(),1500));
 peer.on('error',()=>banner('Hôte introuvable. Nouvel essai…'));
}
function link(){
 seen=Date.now();conn?.close();const c=conn=peer.connect(PRE+code,{reliable:true});
 c.on('open',()=>{banner('');c.send({t:'hello',token,name,av})});
 c.on('data',m=>{if(c!==conn||isHost)return;seen=Date.now();if(m.t==='give')adopt(m,c);if(m.t==='move'){code=m.code;link()}if(m.t==='state'){banner('');render(m.s)}if(m.t==='chat')addChat(m)});
}
setInterval(()=>{
 if(isHost){for(const [tok,c] of links){if(c.open)c.send({t:'ping'});if(Date.now()-heard.get(tok)>20000){c.close();away(tok)}}}
 else if(conn){if(conn.open)conn.send({t:'ping'});if(Date.now()-seen>12000){banner('Partie interrompue : l’hôte ne répond pas. Reconnexion…');if(peer.disconnected)peer.reconnect();else link()}}
},5000);
setInterval(()=>{if(S?.street<4)$('#clock').textContent=Math.max(0,Math.ceil((S.until-Date.now())/1000))+' s';else $('#clock').textContent=''},500);
const card=(c,fresh)=>c?`<b class="card${'♥♦'.includes(c[1])?' red':''}${fresh?' new':''}">${c[0].replace('T','10')}<i>${c[1]}</i></b>`:'<b class="card back"></b>';
function render(s){
 const old=S;S=s;s.until=old&&old.hand===s.hand&&old.seq===s.seq?old.until:Date.now()+s.left;
 const won=old&&s.street===4&&old.street<4;
 if(old){const i=s.seats.findIndex((p,i)=>p?.action&&p.action!==old.seats[i]?.action);if(won)[660,880,1100].forEach((f,k)=>setTimeout(beep,k*110,f));else if(s.hand!==old.hand||s.board.length!==old.board.length)beep(520);else if(i>=0)beep({Couché:200,Parole:300,Suit:420,Tapis:900}[s.seats[i].action]||620)}
 const ids=s.seats.map((p,i)=>p?i:-1).filter(i=>i>=0),base=Math.max(0,ids.indexOf(s.me));
 $('#seats').innerHTML=ids.map((i,k)=>{const p=s.seats[i],a=Math.PI/2+2*Math.PI*((k-base+ids.length)%ids.length)/ids.length;
  return `<div data-i="${i}" class="seat${p.allin?' allin':''}${i===s.turn?' turn':''}${p.folded?' folded':''}${p.win?' won':''}" style="left:${50+40*Math.cos(a)}%;top:${50+41*Math.sin(a)}%"><div>${p.cards.map(c=>card(c)).join('')}</div>
  <div class="plate">${p.bot?'🤖':esc(p.av)} ${esc(p.name)}<strong>${p.chips}</strong><small>${p.away?'Absent':!p.in&&s.street<4?'Attend':esc(p.action||'')} ${i===s.dealer?'Ⓓ':''}${i===s.sbI?' PB':''}${i===s.bbI?' GB':''}</small></div>
  ${p.bet?`<span class="bet">● ${p.bet}</span>`:''}${isHost&&p.bot?`<button data-kick="${i}">Retirer</button>`:''}</div>`}).join('');
 for(const el of $('#seats').children){const i=+el.dataset.i,p=s.seats[i],q=old?.seats[i];if(q&&old.hand===s.hand){if(won&&p.win)fly(el,true);else if(p.chips<q.chips)fly(el)}}
 $('#watchers').textContent=s.watchers.length?'Spectateurs : '+s.watchers.join(', '):'';
 $('#chatbtn').hidden=!s.talk;if(!s.talk)$('#chat').hidden=true;
 const heirs=isHost&&s.street===4?ids.filter(i=>i!==s.me&&!s.seats[i].bot&&!s.seats[i].away):[];
 $('#heir').innerHTML=heirs.map(i=>`<option value="${i}">${esc(s.seats[i].name)}</option>`).join('');$('#heir').hidden=$('#transfer').hidden=!heirs.length;
 if(s.board.length<shown)shown=0;
 $('#board').innerHTML=s.board.map((c,i)=>card(c,i>=shown)).join('');shown=s.board.length;
 $('#pot').textContent=s.pots.length?s.pots.map((p,i)=>(i?'Pot annexe ':'Pot ')+p).join(' | '):'';
 $('#msg').textContent=s.msg+(s.watch?` (${s.watch} en attente)`:'');
 $('#info').textContent=`Salon ${s.code} · main ${s.hand} · ${ids.length} joueurs`;
 $('#host').hidden=!isHost;$('#deal').hidden=!isHost||s.street<4;
 const p=s.seats[s.me],mine=p&&s.turn===s.me&&s.street<4;$('#actions').hidden=!mine;
 if(mine){const due=Math.min(s.cur-p.bet,p.chips),max=p.bet+p.chips,min=Math.min(s.cur+s.min,max),r=$('#amount');
  $('#call').textContent=due?'Suivre '+due:'Parole';r.min=min;r.max=max;r.value=min;r.oninput=()=>$('#raise').textContent=+r.value===max?'Tapis '+max:'Relancer à '+r.value;r.oninput();
  r.hidden=$('#raise').hidden=p.acted||max<=s.cur}
 if(s.street===4&&p?.in&&s.hand!==counted){counted=s.hand;stats.mains++;if(p.win)stats.gagnées++;stats['plus gros pot']=Math.max(stats['plus gros pot'],p.win);if(p.allin)stats.tapis++;
  const h=load('pc_hist',[]);if(h[0]?.id!==SID){h.unshift({id:SID,date:new Date().toLocaleDateString('fr'),code:s.code,mains:0});stats.parties++}h[0].mains++;h[0].jetons=p.chips;save('pc_hist',h.slice(0,20));save('pc_stats',stats);profile()}
 if(s.result&&!old?.result){stats['tournois '+s.result]++;save('pc_stats',stats);profile()}
}
function send(type){const m={t:'act',hand:S.hand,seq:S.seq,type,to:+$('#amount').value};$('#actions').hidden=true;if(isHost)receive(token,m);else conn.send(m)}
function fly(el,back){if(calm)return;const c=document.createElement('b');c.className='chip';$('#table').append(c);const a={left:el.style.left,top:el.style.top},z={left:'50%',top:'45%'};c.animate(back?[z,a]:[a,z],{duration:650,easing:'ease-in'}).onfinish=()=>c.remove()}
function profile(){$('#stats').textContent=Object.entries(stats).map(([k,v])=>k+' : '+v).join(' · ');$('#history').innerHTML=load('pc_hist',[]).map(h=>`<p>${esc(h.date)} · salon ${esc(h.code)} · ${+h.mains} mains · ${+h.jetons} jetons</p>`).join('')}
// Transfert d'hôte, entre deux mains, avec accusé de réception
function transfer(){const p=T.seats[+$('#heir').value],c=p&&links.get(p.tok);if(!c?.open||T.street<4)return;clearTimeout(timer);moving=true;c.send({t:'give',T:{...T,deck:[]},cfg,faces:[...faces],waiting:[...waiting]})}
function adopt(m,old){T=m.T;cfg=m.cfg;for(const [k,v] of m.faces)faces.set(k,v);for(const [k,v] of m.waiting)waiting.set(k,v);
 for(const p of T.seats)if(p&&!p.bot)p.away=p.tok!==token;
 serve(newCode(),()=>{isHost=true;conn=null;last='';old.send({t:'ready',code});T.msg=name+' est le nouvel hôte';sync()})}
function handOver(c2){moving=false;for(const c of links.values())if(c.open)c.send({t:'move',code:c2});
 setTimeout(()=>{links.clear();peer.destroy();isHost=false;code=c2;seen=Date.now();peer=new Peer();peer.on('open',link);peer.on('error',()=>banner('Hôte introuvable. Nouvel essai…'))},800)}
function say(text){if(!text.trim()||!S.talk)return;if(isHost)chat(name,text.slice(0,200));else conn.send({t:'chat',text});$('#text').value=''}
$('#create').onclick=host;$('#transfer').onclick=transfer;$('#heir').onfocus=()=>clearTimeout(timer);$('#join').onclick=guest;$('#deal').onclick=deal;$('#bot').onclick=()=>{addBot();sync()};
$('#seats').onclick=e=>{const i=e.target.dataset.kick;if(i)remove(+i)};
$('#fold').onclick=()=>send('fold');$('#call').onclick=()=>send('call');$('#raise').onclick=()=>send('raise');
$('#copy').onclick=()=>navigator.clipboard.writeText(code);
$('#leave').onclick=()=>{if(isHost&&!confirm('La partie s’arrêtera pour tout le monde. Quitter ?'))return;conn?.open&&conn.send({t:'leave'});setTimeout(()=>location.reload(),200)};
$('#mute').onclick=()=>{sound=!sound;save('pc_sound',sound);$('#mute').textContent=sound?'🔊':'🔇'};
$('#chatbtn').onclick=()=>$('#chat').hidden=!$('#chat').hidden;
$('#send').onclick=()=>say($('#text').value);$('#text').onkeydown=e=>e.key==='Enter'&&say(e.target.value);
$('#emojis').onclick=e=>e.target.tagName==='BUTTON'&&say(e.target.textContent);
$('#name').value=load('pc_name','');$('#avatar').value=load('pc_av','🙂');profile();
