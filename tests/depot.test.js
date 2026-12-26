// 第二章「收發倉庫」（第 13 到 24 關）：史萊姆的規則，還有每一關需要什麼、提示寫的「最晚第幾回合」是不是真的。執行：node --test
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const code=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8').match(/<script id="engine">([\s\S]*?)<\/script>/)[1];
const load=c=>{const mod={exports:{}};new Function('module',c)(mod);return mod.exports},{LEVELS,makeGame}=load(code),at=(r,c)=>r*9+c;
const wins=(l,make=makeGame)=>{const G=make(l),w=G.canWin(G.start(),Date.now()+90000);assert.notEqual(w,null,'來不及算完');return w};
const swap=(l,re,to)=>({...l,map:l.map.map(r=>r.replace(re,to))}),GATE=/[\^>v<]/g;
// 改一行規則：x 成立時不准做這件事
const ban=(line,x)=>{const c=code.replace(line,`if(${x})return null;`+line);assert.notEqual(c,code);return load(c).makeGame};
const CALLED='const n=copy(s);n.m[1]=0;n.used|=1<<k;',PRESSED='const n=copy(s);n.m[i]=0;n.rung=true;',PUSHED='const w=roll(s,d);if(w===v)return null;n.c=w;';
const waking=x=>{const a='if(n.nap&&beside(v,n.e[1]))',c=code.replace(a,`if(${x}&&n.nap&&beside(v,n.e[1]))`);assert.notEqual(c,code);return load(c).makeGame};

const YARD={last:12,map:['....G...X','.#######.','...<...S.','.#######.','I........','.#######.','P........']};
test('史萊姆能逆著單向門走，石像和小鬼不行',()=>{
  const G=makeGame(YARD),s=G.start(),stand=(i,c)=>({...s,e:s.e.map((x,k)=>k===i?c:x)});assert.equal(G.SLIME,true);
  assert.equal(G.step(stand(1,at(2,2)),1,1).e[1],at(2,3));assert.equal(G.step(stand(1,at(2,3)),1,1).e[1],at(2,4));
  assert.equal(G.step(stand(0,at(2,2)),0,1),null);assert.equal(G.step(stand(2,at(2,2)),2,1),null);
  assert.ok(G.reach(stand(1,at(2,2)),1).has(at(2,4)));assert.equal(G.HOME[1][at(2,2)],8);assert.equal(G.HOME[2][at(2,2)],G.D[at(2,2)][G.EXIT]);assert.ok(G.HOME[2][at(2,2)]>8);
});
test('冒險者擠不過去，會繞別的路追',()=>{
  const G=makeGame(YARD),O=G.OUT,r=G.heroes({...G.start(),m:[1,0,3],e:[O,at(2,4),O],p:[at(2,2)]});assert.notEqual(r.s.p[0],at(2,3));
});
test('史萊姆推的寶箱還是過不了單向門',()=>{
  const G=makeGame({...YARD,map:['....G...X','.#######.','...<....S','.#######.','I.......C','.#######.','P........']}),s={...G.start(),e:[at(0,4),at(2,1),at(4,0)],c:at(2,2)};
  assert.equal(G.step(s,1,1),null);
});
test('沒有史萊姆的關卡，第 2 位員工照樣被單向門擋住',()=>{const G=makeGame(swap(YARD,/S/,'B')),s=G.start();assert.equal(G.step({...s,e:[s.e[0],at(2,2),s.e[2]]},1,1),null)});

// go 是提示寫的最晚出發回合：第幾位員工、第幾回合
const FACTS=[
  {n:13,go:[[0,5],[1,4]]},{n:14,go:[],wake:8},{n:15,go:[[1,4]]},{n:16,go:[[0,6]],call:4},{n:17,go:[[0,5],[1,4],[2,5]]},{n:18,go:[[1,4],[2,6]]},
  {n:19,go:[[1,5],[2,5]]},{n:20,go:[[0,7]]},{n:21,go:[[2,7]]},{n:22,go:[[0,5]],press:6},{n:23,go:[],wake:5},{n:24,go:[[0,5]],push:5},
];
for(const {n,go,wake,call,press,push} of FACTS){
  const l=LEVELS[n-1],m=l.map.join(''),G=makeGame(l);
  test(`第 ${n} 關：提示寫的最晚出發回合是真的`,()=>{for(const [i,t] of go)assert.equal(G.LAST-G.need(G.start(),i)+1,t,`第 ${i+1} 位`)});
  if(/S/.test(m))test(`第 ${n} 關：換成別人就過不了，一定要靠史萊姆擠過去`,()=>assert.equal(wins(swap(l,/S/,'B')),false));
  if(n!==23)test(`第 ${n} 關：單向門關死就過不了，打開還是過得了`,()=>{assert.equal(wins(swap(l,GATE,'#')),false);assert.equal(wins(swap(l,GATE,'.')),true)});
  if(wake)test(`第 ${n} 關：清潔員最晚第 ${wake} 回合要醒，只有小鬼趕得去叫`,()=>{assert.equal(wins(l,waking(`s.t>=${wake}`)),true);assert.equal(wins(l,waking(`s.t>${wake}`)),false);assert.equal(wins(l,waking('i===0')),false)});
  if(call)test(`第 ${n} 關：最晚第 ${call} 回合要打電話`,()=>{assert.equal(wins(l,ban(CALLED,`s.t<${call}`)),true);assert.equal(wins(l,ban(CALLED,`s.t<=${call}`)),false)});
  if(press)test(`第 ${n} 關：最晚第 ${press} 回合要按電腦，兩台都可以`,()=>{assert.equal(wins(l,ban(PRESSED,`s.t<${press}`)),true);assert.equal(wins(l,ban(PRESSED,`s.t<=${press}`)),false);for(const k of [0,1])assert.equal(wins(l,ban(PRESSED,`pc!==${k}`)),true)});
  if(push)test(`第 ${n} 關：最晚第 ${push} 回合要推魔王，小鬼或石像推都可以`,()=>{assert.equal(wins(l,ban(PUSHED,`s.t<${push}`)),true);assert.equal(wins(l,ban(PUSHED,`s.t<=${push}`)),false);for(const k of [0,2])assert.equal(wins(l,ban(PUSHED,`i!==${k}`)),true)});
}
test('第 17、18 關沒有寶箱就過不了，第 21 關沒有魔王就過不了，但是都不用推',()=>{for(const n of [17,18,21]){assert.equal(wins(swap(LEVELS[n-1],/[CD]/,'.')),false);assert.equal(wins(LEVELS[n-1],ban(PUSHED,'true')),true)}});
test('第 19 關：沒有電腦就過不了，而且要按小鬼旁邊那台',()=>{const l=LEVELS[18],G=makeGame(l);assert.equal(wins(swap(l,/M/g,'#')),false);assert.equal(wins(l,ban(PRESSED,'pc===0')),false);assert.equal(wins(l,ban(PRESSED,'pc===1')),true);assert.ok(G.presses(G.start(),2).has(G.PCS[0]))});
test('第 20 關：不撒文件也過得了，只是會慢一點',()=>{const l=LEVELS[19];assert.equal(wins({...l,papers:0}),true);assert.equal(wins({...l,papers:0,last:l.fast}),false)});
test('第 23 關：單向門打開就過不了，沒有魔王也過不了',()=>{const l=LEVELS[22];assert.equal(wins(swap(l,GATE,'.')),false);assert.equal(wins(swap(l,/D/,'.')),false)});
