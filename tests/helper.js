// 測試共用的小工具：讀遊戲、改規則、算過不過得了。檔名沒有 .test，所以 node --test 不會把它當成測試。
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8'),html=read('index.html');
const code=html.match(/<script id="engine">([\s\S]*?)<\/script>/)[1];
const load=c=>{const mod={exports:{}};new Function('module',c)(mod);return mod.exports};
const {LEVELS,GAMES,makeGame}=load(code),at=(r,c)=>r*9+c;
// 網頁裡的表格，例如 INFO（每一關的文字）
const table=name=>new Function('return '+html.match(new RegExp(`^const ${name}=([\\[{][\\s\\S]*?^[\\]}]);`,'m'))[1])(),INFO=table('INFO');
// 人物表
const CAST=new Function(html.match(/^const BODY=[\s\S]*?^};$/m)[0]+'return CAST')();

// 這張地圖過不過得了。make 可以換成改過規則的版本，from 可以改開局
const wins=(level,make=makeGame,from=s=>s)=>{const G=make(level),w=G.canWin(from(G.start()),Date.now()+90000);assert.notEqual(w,null,'來不及算完');return w};
// 把地圖上的某種格子換掉
const swap=(level,what,to)=>({...level,map:level.map.map(r=>r.replace(what,to))}),GATE=/[\^>v<]/g;

// 改規則：把規則裡的一段原文換成別的，再重新載入。規則改寫過、找不到原文時會直接失敗，這時把下面的原文更新就好
const alter=(...pairs)=>{let c=code;for(const [a,b] of pairs){assert.equal(c.split(a).length,2,'規則裡找不到這一段：'+a);c=c.replace(a,()=>b)}return load(c).makeGame};
// 每個動作在規則裡的原文：打電話、按電腦、放文件或便當、推寶箱或魔王
const CALLED='const n=copy(s);n.m[1]=0;n.used|=1<<k;',PRESSED='const n=copy(s);n.m[i]=0;n.rung=true;',DROPPED='const n=copy(s);n.m[i]--;n.bag--;n.mess=n.e[i];return n',PUSHED='const w=roll(s,d);if(w===v)return null;n.c=w;';
// when 成立時不准做這個動作，例如 ban(PRESSED,'s.t<5') 是第 5 回合以前不准按電腦
const ban=(line,when)=>alter([line,`if(${when})return null;`+line]);
// when 成立時，同事走到旁邊才叫得醒清潔員
const waking=when=>alter(['if(n.nap&&beside(v,n.e[1]))',`if(${when}&&n.nap&&beside(v,n.e[1]))`]);
// when 成立時警衛才能穿牆；walls 有給的話，只准穿那幾格
const GO='if(v<0&&ghostly(s,i)){',SEE='if(ghostly(s,i)){const near1',WALL='if(w<0||!wall(w)||PCS.includes(w)||w===CLOCK||shut(i,d))return -1;';
const ghosting=(when,walls)=>alter([GO,`if(v<0&&ghostly(s,i)&&(${when})){`],[SEE,`if(ghostly(s,i)&&(${when})){const near1`],...(walls?[[WALL,`if(![${walls}].includes(w))return -1;`+WALL]]:[]));
// when 成立時，魔王撞上打卡鐘才會敲下班
const RUNG='side(w,d)===CLOCK)bell(n)',ringing=when=>alter([RUNG,RUNG.replace(')bell',`&&(${when}))bell`)]);

module.exports={read,html,code,load,LEVELS,GAMES,makeGame,at,table,INFO,CAST,wins,swap,GATE,alter,ban,waking,ghosting,ringing,CALLED,PRESSED,DROPPED,PUSHED};
