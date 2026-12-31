// Moteur Texas Hold'em No-Limit, indépendant de l'interface
const R='23456789TJQKA',SUITS='♠♥♦♣';
const rnd=n=>{const a=new Uint32Array(1),l=2**32-2**32%n;do crypto.getRandomValues(a);while(a[0]>=l);return a[0]%n};
const deck=()=>{const d=[];for(const r of R)for(const s of SUITS)d.push(r+s);for(let i=51;i;i--){const j=rnd(i+1);[d[i],d[j]]=[d[j],d[i]]}return d};
const val=c=>R.indexOf(c[0])+2;
const straight=l=>{const u=[...new Set(l)];if(u[0]===14)u.push(1);for(let i=0;i+4<u.length;i++)if(u[i]-u[i+4]===4)return u[i];return 0};
function score(cs){
 const v=cs.map(val).sort((a,b)=>b-a),n={};v.forEach(x=>n[x]=(n[x]||0)+1);
 let fl;for(const s of SUITS){const f=cs.filter(c=>c[1]===s).map(val).sort((a,b)=>b-a);if(f.length>4)fl=f}
 const [a,b]=Object.keys(n).map(Number).sort((a,b)=>n[b]-n[a]||b-a),kick=(x,k)=>v.filter(c=>!x.includes(c)).slice(0,k),sf=fl&&straight(fl),st=straight(v);
 const r=sf?[8,sf]:n[a]===4?[7,a,...kick([a],1)]:n[a]===3&&n[b]>1?[6,a,b]:fl?[5,...fl.slice(0,5)]:st?[4,st]:n[a]===3?[3,a,...kick([a],2)]:n[a]===2&&n[b]===2?[2,a,b,...kick([a,b],1)]:n[a]===2?[1,a,...kick([a],3)]:[0,...v.slice(0,5)];
 return r.reduce((t,x,i)=>t+x*15**(5-i),0);
}
const HANDS=['Carte haute','Paire','Double paire','Brelan','Quinte','Couleur','Full','Carré','Quinte flush'];
const handName=s=>{const c=Math.floor(s/15**5);return c===8&&Math.floor(s/15**4)%15===14?'Quinte flush royale':HANDS[c]};
const nextSeat=(T,i,ok)=>{for(let k=1;k<=8;k++){const j=(i+k+8)%8,p=T.seats[j];if(p&&ok(p))return j}return -1};
const inHand=p=>p.in&&!p.folded;
function pay(p,n){n=Math.min(n,p.chips);p.chips-=n;p.bet+=n;p.total+=n;if(!p.chips)p.allin=true}
function start(T){
 for(const p of T.seats)if(p)Object.assign(p,{in:p.chips>0&&!p.sit,folded:false,allin:false,acted:false,bet:0,total:0,win:0,cards:[],action:''});
 const on=p=>p.in;T.hand++;T.deck=deck();T.board=[];T.street=0;T.show=false;T.msg='';
 T.dealer=nextSeat(T,T.dealer,on);
 T.sbI=T.seats.filter(p=>p&&p.in).length===2?T.dealer:nextSeat(T,T.dealer,on);
 T.bbI=nextSeat(T,T.sbI,on);
 for(const p of T.seats)if(p&&p.in)p.cards=[T.deck.pop(),T.deck.pop()];
 pay(T.seats[T.sbI],Math.floor(T.bb/2));pay(T.seats[T.bbI],T.bb);
 T.cur=T.min=T.bb;next(T,T.bbI);
}
function act(T,i,type,to){
 const p=T.seats[i];if(T.street>3||i!==T.turn||!p||!inHand(p)||p.allin)return false;
 const due=T.cur-p.bet;
 if(type==='fold'){p.folded=true;p.action='Couché'}
 else if(type==='call'){pay(p,due);p.action=p.allin?'Tapis':due?'Suit':'Parole'}
 else if(type==='raise'){
  const max=p.bet+p.chips;to=Math.min(Math.floor(to),max);
  if(p.acted||!(to>T.cur)||(to<T.cur+T.min&&to<max))return false;
  if(to-T.cur>=T.min){T.min=to-T.cur;for(const q of T.seats)if(q)q.acted=false}
  T.cur=to;pay(p,to-p.bet);p.action=p.allin?'Tapis':'Relance '+to;
 } else return false;
 p.acted=true;next(T,i);return true;
}
function drop(T,i){const p=T.seats[i];if(T.street>3||!inHand(p))return;p.folded=true;if(i===T.turn||T.seats.filter(q=>q&&inHand(q)).length<2)next(T,i)}
function next(T,i){
 T.seq++;
 for(;;){
  const live=T.seats.filter(p=>p&&inHand(p)),free=live.filter(p=>!p.allin);
  if(live.length<2)return finish(T);
  const j=nextSeat(T,i,p=>inHand(p)&&!p.allin&&(p.bet<T.cur||(!p.acted&&free.length>1)));
  if(j>=0){T.turn=j;return}
  if(T.street===3)return finish(T);
  for(const p of T.seats)if(p){p.bet=0;p.acted=false;if(inHand(p)&&!p.allin)p.action=''}
  T.cur=0;T.min=T.bb;T.street++;
  T.board.push(...T.deck.splice(0,T.street===1?3:1));i=T.dealer;
 }
}
function pots(T){
 const all=T.seats.map((p,i)=>[p,i]).filter(([p])=>p&&p.total>0),out=[];let prev=0,carry=0;
 for(const L of [...new Set(all.map(([p])=>p.total))].sort((a,b)=>a-b)){
  const amount=all.reduce((s,[p])=>s+Math.max(0,Math.min(p.total,L)-prev),0),el=all.filter(([p])=>inHand(p)&&p.total>=L).map(x=>x[1]);prev=L;
  if(!el.length){if(out.length)out.at(-1)[0]+=amount;else carry+=amount;continue}
  if(out.length&&String(out.at(-1)[1])===String(el))out.at(-1)[0]+=amount;else{out.push([amount+carry,el]);carry=0}
 }
 return out;
}
function finish(T){
 const live=T.seats.filter(p=>p&&inHand(p));T.show=live.length>1;
 if(T.show)while(T.board.length<5)T.board.push(T.deck.pop());
 const sc=i=>T.show?score([...T.seats[i].cards,...T.board]):0,names=[];
 for(const [amount,el] of pots(T)){
  const best=Math.max(...el.map(sc)),w=el.filter(i=>sc(i)===best).sort((a,b)=>(a-T.dealer+7)%8-(b-T.dealer+7)%8);
  w.forEach((i,k)=>{const g=Math.floor(amount/w.length)+(k<amount%w.length?1:0),p=T.seats[i];p.chips+=g;p.win+=g});
  names.push(w.map(i=>T.seats[i].name).join(' et ')+' : '+amount+(T.show&&el.length>1?' ('+handName(best)+')':''));
 }
 for(const p of T.seats)if(p){p.total=0;p.bet=0}
 T.msg=names.join(' · ');T.street=4;T.turn=-1;
}
// Bots : [marge de suivi, agressivité] ; ils ne voient que leurs cartes et le tableau
const BOTS={Débutant:[.2,.1],Prudent:[-.08,.25],Agressif:[.05,.7],Stratège:[0,.45],Imprévisible:null};
function equity(hole,board,n){let w=0;for(let k=0;k<200;k++){const d=deck().filter(c=>!hole.includes(c)&&!board.includes(c)),b=[...board];while(b.length<5)b.push(d.pop());const me=score([...hole,...b]);let ok=1;for(let i=0;i<n&&ok;i++)if(score([d.pop(),d.pop(),...b])>me)ok=0;w+=ok}return w/200}
function botMove(T,i){
 const p=T.seats[i],n=T.seats.filter(q=>q&&inHand(q)).length-1,[loose,ag]=BOTS[p.bot]||[rnd(30)/100-.1,rnd(80)/100];
 const e=equity(p.cards,T.board,n),due=T.cur-p.bet,pot=T.seats.reduce((s,q)=>s+(q?q.total:0),0);
 if(!p.acted&&(e*(n+1)>1.7-ag*.6||rnd(100)<ag*12))return ['raise',T.cur+Math.max(T.min,Math.round(pot*(.4+ag*.5)))];
 return !due||e+loose>=due/(pot+due)?['call']:['fold'];
}
if(typeof module!=='undefined')module.exports={score,handName,start,act,drop,pots,botMove};
