// 模擬隨手玩：看過關率，以及失敗是不是集中在同一個角色。
// 執行：node tools/simulate.js [其他版本的 index.html] [--level 2] [--games 1000] [--seed 1]
// 加上 --maps 就改看 tools/maps.txt 裡還沒放進遊戲的地圖，一張一列，用亂走一成的結果
// 這是程式亂玩，不等於真人的難度。
const fs=require('node:fs'),path=require('node:path'),{parseArgs}=require('node:util');
const SLIPS=[0,.1,.2,.3];

const GAME=path.join(__dirname,'..','index.html');
function loadRules(file=GAME){
  const code=fs.readFileSync(file,'utf8').match(/<script id="engine">([\s\S]*?)<\/script>/);
  if(!code)throw new Error(`${file} 裡找不到 <script id="engine">`);
  const mod={exports:{}};new Function('module',code[1])(mod);return mod.exports;
}
// 回傳每一關的規則引擎。只有一關的舊版也能讀
const loadEngines=file=>{const x=loadRules(file);return x.GAMES??[x]};
// 每位員工的名字，從網頁的人物表拿。沒有人物表的舊版就叫第二位
const loadNames=(file=GAME)=>{const name=Object.fromEntries([...fs.readFileSync(file,'utf8').matchAll(/^  (\w+):\{name:'([^']+)'/gm)].map(m=>[m[1],m[2]]));return G=>['石像',name[G.ROLE]??'第二位','小鬼']};
// 還沒放進遊戲的地圖，格式寫在 maps.txt 開頭
const loadMaps=()=>fs.readFileSync(path.join(__dirname,'maps.txt'),'utf8').split('\n').filter(l=>l&&l[0]!=='#').map(l=>{const [last,fast,papers,map,demo]=l.split(' ');return{last:+last,fast:+fast,papers:+papers,map:map.split('/'),demo:demo.split('/').map(t=>(t.match(/../g)||[]).map(x=>[+x[0],+x[1]]))}});
// 可以指定種子的亂數（mulberry32），同一個種子每次結果都一樣
const random=seed=>()=>{seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const pick=(list,rnd)=>list[Math.floor(rnd()*list.length)];
const shuffle=(list,rnd)=>{for(let i=list.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[list[i],list[j]]=[list[j],list[i]]}return list};

// 玩一回合。每人動一次或不動，順序隨機。
// 預告說誰會被抓，就先讓誰躲開；他自己躲不掉，就讓同事先動，等他們讓路。
// 輪到的人：
// 1. 先刪掉「現在結束回合就有人被抓」的動作；全都這樣的話，至少自己不要被抓；再不行就不動。
// 2. 剩下的動作裡，選離出口最近的。一樣近就隨機。
// 3. 有 slip 的機率不管遠近，隨便選一個。
// 旁邊剛好有還沒按過的電腦，有一半機率會先按下去。真人看到能按的東西多半會試。
// 旁邊就是魔王，而且推得動，也有一半機率會先推下去。
// 冒險者正在追哥布林、離他 4 步內，有一半機率會先撒文件，再繼續走。
// 愛吃的冒險者聞得到廚師腳下，又沒有停下來，有一半機率會先放便當，再繼續走。
// 冒險者離正在追的人 4 步內，總機還打得通電話，有一半機率會隨便挑一台打。
// 公會長不追人，所以只看他離得近不近。
// 有打卡鐘的話，能不站在光裡就不站。
// 清潔員還在睡時，最快走得到的同事先去叫他；他等到最後才動，醒了就能馬上走。
function playTurn(G,s,slip,rnd){
  const gap=i=>s.e[i]===G.OUT?99:Math.ceil((G.D[s.e[i]][s.e[1]]-1)/G.SPEED[i]),waker=s.nap?gap(2)<=gap(0)?2:0:-1;
  const far=(x,i)=>x.e[i]===G.OUT?0:x.nap&&i===waker?100+G.D[x.e[i]][x.e[1]]:G.home?G.home(x,i):G.HOME?G.HOME[i][x.e[i]]:G.D[x.e[i]][G.EXIT],caught=x=>x.over?-1:G.heroes(x).caught;
  const all=i=>[s,...G.moves(s,i).map(m=>m.s)],safe=i=>all(i).filter(x=>caught(x)<0);
  let wait=shuffle([0,1,2],rnd);
  while(wait.length&&!s.over){
    const who=caught(s),i=wait.includes(who)&&safe(who).length?who:wait.find(x=>x!==who&&!(x===1&&s.nap))??wait.find(x=>x!==who)??who;
    if(i===1&&G.drops?.(s,1)&&G.heroes(s).each.some((x,k)=>s.p[k]>=0&&(G.COOK?G.HEROES[k].food&&!x.rest:x.aim===1||x.aim==='wall')&&G.D[s.p[k]][s.e[1]]<=4)&&rnd()<.5)s=G.step(s,1,G.DROP);
    wait=wait.filter(x=>x!==i);
    if(i===1&&G.calls?.(s).size){const near=G.heroes(s).each.some((x,k)=>x.aim==='wall'?s.e.some(c=>c!==G.OUT&&G.D[s.p[k]][c]<=4):x.aim>=0&&G.D[s.p[k]][s.e[x.aim]]<=4);if(near&&rnd()<.5){const x=G.step(s,1,pick([...G.calls(s).values()],rnd));if(caught(x)<0){s=x;continue}}}
    let ok=safe(i);if(!ok.length)ok=all(i).filter(x=>caught(x)!==i);if(!ok.length)continue;
    if(G.CLOCK>=0){const dim=ok.filter(x=>x.over||!G.endTurn(x).punch?.includes(i));if(dim.length)ok=dim}
    const tap=ok.filter(x=>x.rung&&!s.rung||G.BOSS&&x.push>s.push);if(tap.length&&rnd()<.5){s=pick(tap,rnd);continue}
    if(rnd()>=slip){const near=Math.min(...ok.map(x=>far(x,i)));ok=ok.filter(x=>far(x,i)===near)}
    s=pick(ok,rnd);
  }
  return s;
}
// 玩一局，回傳結束時的局面
function playGame(G,slip,rnd){let s=G.start();while(!s.over){s=playTurn(G,s,slip,rnd);if(!s.over)s=G.endTurn(s).s}return s}

function simulate(G,{games=1000,seed=1,slip=0}={}){
  const r={games,win:0,caught:[0,0,0],late:0,turns:0};
  for(let g=0;g<games;g++){const s=playGame(G,slip,random(seed+g)),o=s.over;if(o.type==='win'){r.win++;r.turns+=s.t}else if(o.type==='caught')r.caught[o.who]++;else r.late++}
  return r;
}

if(require.main===module){
  const {values:v,positionals:[file]}=parseArgs({allowPositionals:true,options:{level:{type:'string'},maps:{type:'boolean'},games:{type:'string',default:'1000'},seed:{type:'string',default:'1'}}});
  const games=+v.games,seed=+v.seed;
  if(!Number.isInteger(games)||games<1||!Number.isInteger(seed)){console.error('--games 要是正整數，--seed 要是整數');process.exit(1)}
  const engines=loadEngines(file),names=loadNames(file),only=v.level===undefined?0:+v.level,pct=n=>(n/games*100).toFixed(1)+'%';
  if(only&&!engines[only-1]||Number.isNaN(only)){console.error(`--level 要是 1 到 ${engines.length}`);process.exit(1)}
  // 中文字在終端機佔兩格，補空白時要算進去
  const cell=t=>' '.repeat(Math.max(1,12-[...t].reduce((n,c)=>n+(c>'\u2e7f'?2:1),0)))+t,row=a=>console.log(a.map(cell).join(''));
  console.log(`每列 ${games} 局，種子 ${seed}。程式亂玩，不等於真人的難度。`);
  if(v.maps){
    const {makeGame}=loadRules(file);row(['地圖','最快／期限','過關',...['石像','第二位','小鬼'].map(n=>n+'被抓'),'超時']);
    loadMaps().forEach((o,n)=>{const r=simulate(makeGame(o),{games,seed,slip:.1});row([`第 ${n+1} 張`,`${o.fast}/${o.last}`,pct(r.win),...r.caught.map(pct),pct(r.late)])});return;
  }
  engines.forEach((G,k)=>{
    if(only&&k!==only-1)return;
    console.log(`\n第 ${k+1} 關，期限 ${G.LAST} 回合`);
    row(['亂走機率','過關',...names(G).map(n=>n+'被抓'),'超時','過關回合']);
    for(const slip of SLIPS){const r=simulate(G,{games,seed,slip});row([slip*100+'%',pct(r.win),...r.caught.map(pct),pct(r.late),r.win?(r.turns/r.win).toFixed(1):'—'])}
  });
}
module.exports={loadRules,loadNames,loadMaps,loadEngines,random,playTurn,playGame,simulate,SLIPS};
