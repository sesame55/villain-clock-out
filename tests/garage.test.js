// 第四章「地下停車場」（第 37 到 48 關）：穿牆的規則，還有每一關需要什麼、提示寫的「最晚第幾回合」是不是真的。執行：node --test
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8'),code=html.match(/<script id="engine">([\s\S]*?)<\/script>/)[1];
const INFO=new Function('return '+html.match(/^const INFO=(\[[\s\S]*?^\]);/m)[1])();
const load=c=>{const mod={exports:{}};new Function('module',c)(mod);return mod.exports},{LEVELS,makeGame}=load(code),at=(r,c)=>r*9+c;

// 規則用的小地圖：四條長走廊，中間都隔一道牆，只有最左邊相通
const HALL={last:12,map:['....G...X','.########','P.......Y','.########','.........','.########','I........']};
const put=(G,o)=>({...G.start(),...o}),guard=(G,c,o)=>put(G,{e:[at(0,4),c,at(6,0)],...o});
test('警衛穿過一道牆算走一步，還能接著走，一關只有一次',()=>{
  const G=makeGame(HALL),s=guard(G,at(2,5));assert.equal(G.GHOST,true);assert.equal(s.bag,1);
  const n=G.step(s,1,2);assert.equal(n.e[1],at(4,5));assert.equal(n.m[1],1);assert.equal(n.bag,0);
  assert.equal(G.step(n,1,1).e[1],at(4,6));assert.equal(G.step(n,1,0),null,'第二次就穿不過去');
  assert.equal(G.step(s,1,G.DROP),null,'他沒有東西可以放');assert.equal(G.drops(s,1),false);
});
test('只有警衛能穿牆，換成別人就不行',()=>{
  const G=makeGame(HALL),s=G.start();assert.equal(G.step(s,0,2),null);assert.equal(G.step(s,2,0).e[2],at(5,0));assert.equal(G.step({...s,e:[at(0,4),at(2,8),at(6,3)]},2,0),null);
  const B=makeGame({...HALL,map:HALL.map.map(r=>r.replace('Y','B'))});assert.equal(B.GHOST,false);assert.equal(B.step(guard(B,at(2,5)),1,2),null);
});
test('太厚的牆、棋盤外面、有電腦的牆都穿不過去',()=>{
  const G=makeGame({...HALL,map:['....G...X','.########','P.......Y','.########','.########','.########','I........']});assert.equal(G.step(guard(G,at(2,5)),1,2),null,'兩格以上的牆');
  assert.equal(G.step(guard(G,at(2,8)),1,1),null,'棋盤外面');
  const M=makeGame({...HALL,map:['....G...X','.########','P.......Y','.####M###','.........','.##M#####','I........']}),s=guard(M,at(2,5));
  assert.equal(M.step(s,1,2).rung,true,'電腦是用按的');assert.equal(M.step({...s,rung:true},1,2),null,'按過了也穿不過去');assert.ok(M.step(guard(M,at(2,6)),1,2));
});
test('牆後面有冒險者或寶箱就穿不過去；有同事可以穿，但不能停在那一格',()=>{
  const G=makeGame({...HALL,map:HALL.map.map((r,k)=>k===4?'.......C.':r)});
  assert.equal(G.step(guard(G,at(2,5),{p:[at(4,5)]}),1,2),null);assert.equal(G.step(guard(G,at(2,7)),1,2),null,'寶箱');assert.equal(G.pushDir(guard(G,at(2,7)),1),-1);
  const s=put(G,{e:[at(4,5),at(2,5),at(6,0)]});assert.ok(G.step(s,1,2));assert.equal(G.reach(s,1).has(at(4,5)),false);assert.deepEqual(G.reach(s,1).get(at(4,4)),[3,2]);
});
test('單向門不是牆：不能反方向走，也不能從門的兩邊穿過去',()=>{
  const G=makeGame({...HALL,map:['....G...X','.########','P...>...Y','.########','....>....','.########','I........']});
  assert.equal(G.step(guard(G,at(2,5)),1,3),null);assert.equal(G.step(guard(G,at(2,4)),1,2),null);assert.equal(G.through(at(2,4),2),-1);assert.ok(G.step(guard(G,at(2,5)),1,2));
});
test('走得到的格子就用走的，不會浪費穿牆',()=>{
  const G=makeGame({...HALL,map:['....G...X','.########','P.......Y','.####.###','.........','.########','I........']}),s=guard(G,at(2,5)),r=G.reach(s,1);
  assert.deepEqual(r.get(at(4,5)),[2,2]);assert.equal(r.get(at(4,5)).reduce((x,d)=>G.step(x,1,d),s).bag,1);
});
test('穿到牆的另一邊，冒險者要照路繞過去，會改追別人',()=>{
  const G=makeGame(HALL),O=G.OUT,s=put(G,{e:[O,at(2,4),at(6,5)],p:[at(2,1)]});assert.equal(G.heroes(s).each[0].aim,1);
  const n=G.step(s,1,2);assert.equal(n.e[1],at(4,4));assert.equal(G.heroes({...n,e:[O,at(4,8),at(6,3)]}).each[0].aim,2);assert.equal(G.heroes(n).each[0].aim,1,'還是最近的話，就繞路追');assert.equal(G.heroes(n).s.p[0],at(3,0),'往左繞');
});
test('「最快再幾回合」會把穿牆算進去，用掉以後就照走的算',()=>{
  const G=makeGame(HALL),s=guard(G,at(2,6));assert.equal(G.home(s,1),3);assert.equal(G.need(s,1),2);
  const u={...s,bag:0};assert.equal(G.home(u,1),G.D[at(2,6)][G.EXIT]);assert.equal(G.need(u,1),8);assert.equal(G.home({...s,e:[at(0,4),G.OUT,at(6,0)]},1),0);
});

const wins=(l,make=makeGame)=>{const G=make(l),w=G.canWin(G.start(),Date.now()+90000);assert.notEqual(w,null,'來不及算完');return w};
const swap=(l,re,to)=>({...l,map:l.map.map(r=>r.replace(re,to))}),GATE=/[\^>v<]/g;
// 改幾行規則：每一行要剛好有一處
const alter=(...pairs)=>{let c=code;for(const [a,b] of pairs){assert.equal(c.split(a).length,2,a);c=c.replace(a,()=>b)}return load(c).makeGame};
const ban=(line,x)=>alter([line,`if(${x})return null;`+line]);
const CALLED='const n=copy(s);n.m[1]=0;n.used|=1<<k;',PRESSED='const n=copy(s);n.m[i]=0;n.rung=true;',GO='if(v<0&&ghostly(s,i)){',SEE='if(ghostly(s,i)){const near1',WALL='if(w<0||!wall(w)||PCS.includes(w)||shut(i,d))return -1;';
// 只有 x 成立時才准穿牆；walls 有給的話，只准穿那幾格
const pass=(x,walls)=>alter([GO,`if(v<0&&ghostly(s,i)&&(${x})){`],[SEE,`if(ghostly(s,i)&&(${x})){const near1`],...(walls?[[WALL,`if(![${walls}].includes(w))return -1;`+WALL]]:[]));
const waking=x=>alter(['if(n.nap&&beside(v,n.e[1]))',`if(${x}&&n.nap&&beside(v,n.e[1]))`]);

// go 是提示寫的最晚出發回合（第幾位員工、第幾回合），pass 是最晚第幾回合要穿牆，call、press、wake 是最晚第幾回合要打電話、按電腦、叫醒
const FACTS=[
  {n:37,go:[[0,6],[2,6]],pass:5},{n:38,go:[[0,5]],call:6},{n:39,go:[[0,7]],pass:6},{n:40,go:[[0,6]],press:8,wake:7},{n:41,go:[[0,5]],pass:5},{n:42,go:[[2,7]]},
  {n:43,go:[[0,3],[2,6]]},{n:44,go:[[0,6],[2,5]],pass:3},{n:45,go:[[0,5]],pass:2,press:3},{n:46,go:[[0,4],[2,4]]},{n:47,go:[[0,7]],pass:3},{n:48,go:[[0,5]],pass:6},
];
for(const {n,go,pass:through,press,call,wake} of FACTS){
  const l=LEVELS[n-1],m=l.map.join(''),G=makeGame(l),said=INFO[n-1].hint.join(''),last=(what,make,t)=>test(`第 ${n} 關：最晚第 ${t} 回合要${what}`,()=>{assert.equal(wins(l,make(t)),true);assert.equal(wins(l,make(t+1)),false);if(n!==37)assert.ok(said.includes(`第 ${t} 回合`),'提示沒寫')});
  test(`第 ${n} 關：提示寫的最晚出發回合是真的`,()=>{for(const [i,t] of go){assert.equal(G.LAST-G.need(G.start(),i)+1,t,`第 ${i+1} 位`);assert.ok(said.includes(`第 ${t} 回合`))}});
  if(through){assert.match(m,/Y/);test(`第 ${n} 關：不穿牆就過不了`,()=>assert.equal(wins(l,pass('false')),false));last('穿牆',t=>pass(`s.t>=${t}`),through)}
  if(call)last('打電話',t=>ban(CALLED,`s.t<${t}`),call);
  if(press)last('按電腦',t=>ban(PRESSED,`s.t<${t}`),press);
  if(wake)last('叫醒清潔員',t=>waking(`s.t>=${t}`),wake);
}
test('第 37 關：往右穿牆只有第 3、4 回合來得及，就像提示寫的',()=>{for(let t=1;t<=9;t++)assert.equal(wins(LEVELS[36],pass(`s.t===${t}`,[at(0,1)])),t===3||t===4,`第 ${t} 回合`);assert.ok(INFO[36].hint[2].includes('第 3 或第 4 回合'))});
test('第 39、41、44、45、47、48 關：提示說的那面牆真的可以',()=>{for(const [n,...w] of [[39,at(1,0)],[41,at(5,2)],[44,at(0,1)],[45,at(5,8)],[47,at(1,0),at(1,1),at(1,2)],[48,at(3,8)]])assert.equal(wins(LEVELS[n-1],pass('true',w)),true,`第 ${n} 關`)});
test('第 42 關：不穿牆也過得了，只是最快要 9 回合',()=>{const l=LEVELS[41],no=pass('false');assert.equal(wins({...l,last:9},no),true);assert.equal(wins({...l,last:8},no),false)});
test('第 38、45 關：沒有電腦就過不了；第 40、45 關要按對電腦',()=>{for(const n of [38,45])assert.equal(wins(swap(LEVELS[n-1],/M/,'#')),false,`第 ${n} 關`);for(const n of [40,45]){assert.equal(wins(LEVELS[n-1],ban(PRESSED,'pc!==0')),true,`第 ${n} 關`);assert.equal(wins(LEVELS[n-1],ban(PRESSED,'pc===0')),false,`第 ${n} 關`)}});
test('第 43、46、48 關：沒有寶箱或魔王就過不了',()=>{for(const n of [43,46,48])assert.equal(wins(swap(LEVELS[n-1],/[CD]/,'.')),false,`第 ${n} 關`)});
test('第 42、43、46、48 關：單向門關死就過不了',()=>{for(const n of [42,43,46,48])assert.equal(wins(swap(LEVELS[n-1],GATE,'#')),false,`第 ${n} 關`)});
