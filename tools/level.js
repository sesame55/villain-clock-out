// 看懂一關：最快幾回合、提示要寫的「最晚第幾回合」、少了什麼會過不了，還有一種走法。全部用遊戲的規則算。
// 執行：node tools/level.js 37 45                      看遊戲裡的關卡
//       node tools/level.js "七列中間用空格隔開" [--last 9]  看新地圖；沒寫期限就用最快回合加 4
//       哥布林預設能撒 1 次文件，不能撒就加 --papers 0
//       加 --demo 會多印出可以貼進 LEVELS 的示範
//       node tools/level.js --check                     編譯 tools/search.cpp，把它算的最快回合跟遊戲的規則對一次（需要 g++）
const {parseArgs}=require('node:util'),path=require('node:path'),os=require('node:os'),fs=require('node:fs'),{execFileSync}=require('node:child_process');
const H=require('../tests/helper.js'),{LEVELS,makeGame,CAST,swap,GATE,ban,waking,ghosting,CALLED,PRESSED,DROPPED,PUSHED,ringing}=H,{loadMaps}=require('./simulate.js');
const {values,positionals}=parseArgs({allowPositionals:true,options:{last:{type:'string'},papers:{type:'string'},demo:{type:'boolean'},check:{type:'boolean'}}});
const xy=(G,c)=>`${c/G.W|0},${c%G.W}`,has=(l,re)=>re.test(l.map.join(''));
// true 過得了、false 過不了、null 是 20 秒內算不完
const win=(l,make=makeGame,from=s=>s)=>{const G=make(l);return G.canWin(from(G.start()),Date.now()+20000)};
const say=w=>w===null?'算不完':w?'過得了':'過不了';
function fastest(map,papers){for(let last=3;last<=14;last++){const w=win({map,last,papers});if(w)return last;if(w===null)return null}return null}
// 最晚第幾回合做還來得及。make(t) 是「第 t 回合以前不准做」的規則
function latest(l,make){
  if(win(l,make(99)))return'不做也過得了';let ok=0;
  for(let t=1;t<=l.last;t++){const w=win(l,make(t));if(w===null)return`至少第 ${ok} 回合（再晚算不完）`;if(!w)break;ok=t}
  return`最晚第 ${ok} 回合`;
}
function facts(l){
  const G=makeGame(l),s=G.start(),me=CAST[G.ROLE].name,names=['石像',me,'小鬼'],before=line=>t=>ban(line,`s.t<${t}`),out=[];
  out.push('最晚出發：'+names.map((n,i)=>G.NAPS&&i===1?n+'要先叫醒':`${n}第 ${G.LAST-G.need(s,i)+1} 回合`).join('、'));
  if(G.GHOST){
    out.push('穿牆：'+latest(l,t=>ghosting('s.t>='+t)));const walls=[];
    for(let i=0;i<G.W*G.H;i++)if([0,1,2,3].some(d=>{const u=G.side(i,(d+2)%4);return u>=0&&!G.wall(u)&&G.through(u,d)>=0})&&win(l,ghosting('true',[i])))walls.push(xy(G,i));out.push('只穿這幾面牆的其中一面也過得了（列,欄）：'+(walls.join('　')||'沒有'))
  }else if(G.PAPERS)out.push((G.COOK?'放便當：':'撒文件：')+latest(l,before(DROPPED)));
  if(G.NAPS)out.push('叫醒清潔員：'+latest(l,t=>waking('s.t>='+t)),...[0,2].map(i=>`只有${names[i]}去叫：`+say(win(l,waking('i==='+i)))));
  if(G.CALLS)out.push('打電話：'+latest(l,before(CALLED)));
  else if(G.PCS.length)out.push('按電腦：'+latest(l,before(PRESSED)),...G.PCS.map((c,k)=>`只能按 ${xy(G,c)} 那台：`+say(win(l,ban(PRESSED,'pc!=='+k)))));
  if(s.c>=0)out.push((G.BOSS?'推魔王：':'推寶箱：')+latest(l,before(PUSHED)),(G.BOSS?'沒有魔王：':'沒有寶箱：')+say(win(swap(l,/[CD]/,'.'))));
  if(G.CLOCK>=0){
    out.push('沒有打卡鐘：'+(f=>f?`最快 ${f} 回合`:'算不完')(fastest(l.map.map(r=>r.replace(/[0-3]/,'#')),l.papers)));
    if(G.BOSS)out.push('撞鐘：'+latest(l,t=>ringing('s.t>='+t)));
  }
  if(has(l,GATE))out.push('單向門換成牆：'+say(win(swap(l,GATE,'#'))),'單向門換成路：'+say(win(swap(l,GATE,'.'))));
  return out;
}
// 找一種走法。先試不從同事身上擠過去的，比較看得懂；找不到再放寬
function solve(l,easy=true,ms=15000){
  const G=makeGame(l),stop=Date.now()+ms,dead=new Set(),inTurn=s=>[s.e,s.c,s.m,+s.rung,s.ring,s.mess,s.bag,+s.nap,s.used].join('|'),key=s=>[s.t,s.p,s.face,+s.seen,s.rest,s.why,inTurn(s)].join('|');
  const late=s=>s.e.some((x,i)=>x!==G.OUT&&Math.ceil(G.home(s,i)/G.SPEED[i])>=G.left(s));
  const clear=(s,i,path)=>{let u=s.e[i];return path.every(d=>{const v=d<4?G.pass(i,u,d):-1;if(v<0)return true;u=v;return!s.e.some((x,j)=>j!==i&&x===u)})};
  const go=s0=>{
    if(Date.now()>stop)return null;const k0=key(s0);if(dead.has(k0))return null;const q=[[s0,[]]],seen=new Set([inTurn(s0)]),next=new Map();
    for(const [s,mv] of q){
      if(s.over)return[mv];
      if(!late(s)){const r=G.endTurn(s).s,k=key(r);if(!r.over&&!next.has(k))next.set(k,[r.e.reduce((a,x,i)=>a+(x===G.OUT?0:G.home(r,i)*(i?1:3)),0),r,mv])}
      for(let i=0;i<3;i++)for(const {s:n,path} of G.moves(s,i)){if(easy&&!clear(s,i,path))continue;const k=inTurn(n);if(!seen.has(k)){seen.add(k);q.push([n,[...mv,...path.map(d=>[i,d])]])}}
    }
    for(const [,n,mv] of [...next.values()].sort((a,b)=>a[0]-b[0])){const w=go(n);if(w)return[mv,...w]}dead.add(k0);return null};
  return go(G.start())??(easy?solve(l,false,ms):null);
}
// 一回合一行：誰怎麼走，結束後大家在哪裡
function tell(l,demo){
  const G=makeGame(l),names=['石像',CAST[G.ROLE].name,'小鬼'],aims={chest:'寶箱',boss:'魔王',meet:'電腦',food:'便當'},foe=G.CHIEF?'公會長':'冒險者',spot=c=>c===G.OUT?'車上':xy(G,c),home=c=>c<0?'下班了':xy(G,c),out=[];let s=G.start();
  demo.forEach((turn,n)=>{
    const t=s.t-1;let line='',who=-1;for(const [i,d] of turn){const n=G.step(s,i,d);if(!n)throw new Error(`第 ${t+1} 回合的走法不合法`);line+=(i!==who?' '+names[i]:'')+(d===G.DROP?'放':d>=G.CALL?'打'+(d-G.CALL+1):(G.GHOST&&n.bag<s.bag?'穿':n.push>s.push?'推':n.rung&&!s.rung?'按':'')+'上右下左'[d]);who=i;s=n}
    if(s.over)return out.push(`${t+1}.${line}　過關`);const r=G.endTurn(s);s=r.s;
    out.push(`${t+1}.${line||' 不動'}　→ 員工 ${s.e.map(spot).join(' ')}｜${foe} ${s.p.map((c,k)=>`${home(c)}${s.rest[k]?` 停${s.rest[k]}`:''}${['wall','home'].includes(r.each[k].aim)?'':` 找${names[r.each[k].aim]??aims[r.each[k].aim]??'不到人'}`}`).join('、')}${s.c>=0?`｜${G.BOSS?'魔王':'寶箱'} ${spot(s.c)}`:''}${s.hand>=0?`｜光 ${G.beam(s).map(c=>xy(G,c)).join(' ')||'照不到地方'}`:''}${r.punch?.length?'｜被照到，跳到第 '+s.t+' 回合':''}`);
  });return out;
}
function check(){
  const exe=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'search-')),'search');execFileSync('g++',['-O2','-std=c++17','-o',exe,path.join(__dirname,'search.cpp')],{stdio:'inherit'});
  const all=[...LEVELS.map((l,k)=>[`第 ${k+1} 關`,l]),...loadMaps().map((l,k)=>[`maps.txt 第 ${k+1} 張`,l])],input=all.map(([,l])=>[l.last,makeGame(l).PAPERS,...l.map].join(' ')).join('\n')+'\n';
  const got=execFileSync(exe,['check'],{input,encoding:'utf8'}).trim().split('\n').map(Number),bad=all.filter(([,l],k)=>l.fast!==got[k]);fs.rmSync(path.dirname(exe),{recursive:true});
  for(const [name,l] of bad)console.log(`✗ ${name}：遊戲 ${l.fast} 回合，找地圖的程式算成 ${got[all.findIndex(x=>x[1]===l)]}`);console.log(bad.length?`${bad.length} 張對不起來，tools/search.cpp 的規則要改`:`${all.length} 張的最快回合都一樣`);process.exitCode=bad.length?1:0;
}
if(values.check)check();
else for(const arg of positionals){
  let l=/^\d+$/.test(arg)?LEVELS[+arg-1]:{map:arg.trim().split(/[ /]+/),papers:+(values.papers??(/[ZVSFY]/.test(arg)?0:1))};if(!l||l.map.length!==7||l.map.some(r=>r.length!==9)){console.log(`${arg}：地圖要七列，一列九格`);process.exitCode=1;continue}
  const fast=l.fast??fastest(l.map,l.papers);if(!fast){console.log(l.map.join('\n')+'\n14 回合內過不了，或算不完');continue}
  l={...l,fast,last:+(values.last??l.last??fast+4)};console.log([/^\d+$/.test(arg)?`第 ${arg} 關`:'新地圖',...l.map,`最快 ${l.fast} 回合，期限 ${l.last} 回合`,...facts(l)].join('\n'));
  const demo=l.demo??solve({...l,last:l.fast});if(!demo)console.log('走法：算不完');else{console.log((l.demo?'示範':'其中一種最快的走法')+'：\n'+tell(l,demo).join('\n'));if(values.demo)console.log('demo:'+JSON.stringify(demo))}console.log();
}
