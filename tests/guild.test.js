// 第五章「冒險者公會」（第 49 到 60 關）：公會長右手摸著牆走的規則，還有每一關需要什麼、提示寫的「最晚第幾回合」是不是真的。執行：node --test
const test=require('node:test'),assert=require('node:assert/strict');
const {LEVELS,INFO,makeGame,at,wins,swap,GATE,ban,waking,ghosting,CALLED,PRESSED,DROPPED}=require('./helper.js');

// 規則用的小地圖：中間一條橫的走道，往上、往下各有岔路，最外面繞一圈
const HALL=['R.......X','.###.###.','.........','.#.###.#.','.#.....#.','.#######.','G...B...I'];
const UP=0,RIGHT=1,DOWN=2,LEFT=3;
const game=(map=HALL,o={})=>makeGame({last:12,map,...o}),put=(G,o)=>({...G.start(),...o}),cell=(r,c,ch,map=HALL)=>map.map((x,k)=>k===r?x.slice(0,c)+ch+x.slice(c+1):x),as=ch=>HALL.map(r=>r.replace('B',ch));
const SAFE=[at(6,0),at(6,4),at(6,8)],walk=(G,p,face,o)=>{const r=G.heroes(put(G,{e:SAFE,p:[p],face,...o}));return{...r,path:r.each[0].path,aim:r.each[0].aim}};
test('公會長一個人代替一整隊冒險者，地圖上用 R，一次走 3 格',()=>{
  const G=game();assert.equal(G.CHIEF,true);assert.equal(G.SPLIT,false);assert.equal(G.HEROES.length,1);assert.equal(G.HEROES[0].step,3);assert.deepEqual(G.start().p,[at(0,0)]);
  const P=game(HALL.map(r=>r.replace('R','P')));assert.equal(P.CHIEF,false);assert.equal(P.HEROES[0].step,2);
});
test('右手摸著牆走：右邊有路就右轉，沒有才往前，再來左轉，都不行就回頭',()=>{
  const G=game();
  assert.deepEqual(walk(G,at(2,2),RIGHT).path,[at(3,2),at(4,2),at(4,3)],'右邊是往下的岔路，先右轉；走到底再左轉');
  assert.deepEqual(walk(G,at(2,2),LEFT).path,[at(2,1),at(2,0),at(1,0)],'反方向走，右邊是牆就一直往前，到底右轉');
  const D=game(cell(3,6,'#'));assert.deepEqual(walk(D,at(4,5),RIGHT).path,[at(4,6),at(4,5),at(4,4)],'死路就回頭');
});
test('他不追人：員工站在哪裡，走法都一樣',()=>{
  const G=game(),a=walk(G,at(2,2),RIGHT),b=walk(G,at(2,2),RIGHT,{e:[at(6,0),at(2,3),at(2,1)]});
  assert.equal(a.aim,'wall');assert.equal(b.aim,'wall');assert.deepEqual(a.path,b.path);assert.equal(b.caught,-1);
});
test('路上碰到誰就抓誰；石像沒動就沒事，動了會被抓',()=>{
  const G=game();assert.equal(walk(G,at(2,2),RIGHT,{e:[at(6,0),at(4,2),at(6,8)]}).caught,1);assert.equal(walk(G,at(2,2),RIGHT,{e:[at(6,0),at(6,4),at(4,3)]}).caught,2);
  const s=put(G,{e:[at(4,2),at(6,4),at(6,8)],p:[at(2,2)],face:RIGHT});assert.equal(G.heroes(s).caught,-1);assert.equal(G.heroes(G.step(s,0,UP)).caught,0);
});
test('一開始面向右手邊有牆的方向；每回合接著上次的方向走',()=>{
  const G=game();assert.equal(G.start().face,DOWN,'左上角：往下走時右手邊是外牆');
  const n=G.endTurn(put(G,{e:SAFE,p:[at(2,2)],face:RIGHT})).s;assert.equal(n.face,RIGHT);assert.deepEqual(n.p,[at(4,3)]);assert.deepEqual(G.heroes(n).each[0].path,[at(4,4),at(4,5),at(4,6)]);
});
test('看到寶箱會離開牆邊去開，開完從那裡繼續摸著牆走',()=>{
  const G=game(cell(2,4,'C')),r=walk(G,at(2,2),RIGHT);assert.equal(r.aim,'chest');assert.deepEqual(r.path,[at(2,3),at(2,4)]);assert.equal(r.s.why[0],'cash');assert.equal(r.s.face,RIGHT);
  const n=G.endTurn(r.s);assert.equal(n.each[0].rest,true);assert.deepEqual(G.heroes(n.s).each[0].path,[at(2,5),at(2,6),at(3,6)]);
});
test('文件、便當、開會和魔王，一樣會讓他停下來',()=>{
  const why=(G,o,face=RIGHT)=>{const r=walk(G,at(2,2),face,o);return[r.s.why[0],r.s.p[0]]};
  assert.deepEqual(why(game(HALL,{papers:1}),{mess:at(4,2),bag:0}),['pick',at(4,2)]);
  assert.deepEqual(why(game(as('F')),{mess:at(2,5),bag:0}),['eat',at(2,5)]);
  assert.deepEqual(why(game(cell(1,5,'M',as('V'))),{ring:at(1,5)}),['meet',at(2,5)]);
  assert.deepEqual(why(game(cell(2,5,'D'))),['boss',at(2,4)]);
});
test('反方向的單向門對他來說就是牆',()=>{assert.deepEqual(walk(game(cell(3,2,'^')),at(2,2),RIGHT).path,[at(2,3),at(2,4),at(2,5)]);assert.deepEqual(walk(game(cell(3,2,'v')),at(2,2),RIGHT).path,[at(3,2),at(4,2),at(4,3)])});


// go 是提示寫的最晚出發回合（第幾位員工、第幾回合），press、wake 是最晚第幾回合要按電腦、叫醒
const FACTS=[
  {n:49,go:[[0,7]]},{n:50,go:[[1,8],[2,7]]},{n:51,go:[[0,6]],press:7},{n:52,go:[[0,8],[1,9],[2,8]]},{n:53,go:[[0,7]]},{n:54,go:[[0,10]],wake:9},
  {n:55,go:[[0,8]]},{n:56,go:[[0,6],[2,6]]},{n:57,go:[[0,7],[1,6]]},{n:58,go:[[0,8],[2,9]]},{n:59,go:[[2,7]]},{n:60,go:[[0,10],[1,8]]},
];
for(const {n,go,press,wake} of FACTS){
  const l=LEVELS[n-1],G=makeGame(l),said=INFO[n-1].hint.join(''),last=(what,make,t)=>test(`第 ${n} 關：最晚第 ${t} 回合要${what}`,()=>{assert.equal(wins(l,make(t)),true);assert.equal(wins(l,make(t+1)),false);assert.ok(said.includes(`第 ${t} 回合`),'提示沒寫')});
  test(`第 ${n} 關：提示寫的最晚出發回合是真的`,()=>{for(const [i,t] of go){assert.equal(G.LAST-G.need(G.start(),i)+1,t,`第 ${i+1} 位`);assert.ok(said.includes(`第 ${t} 回合`),`提示沒寫第 ${t} 回合`)}});
  if(press)last('按電腦',t=>ban(PRESSED,`s.t<${t}`),press);
  if(wake)last('叫醒清潔員',t=>waking(`s.t>=${t}`),wake);
}
test('第 51、54、57 關是平常的冒險者，其他關是公會長',()=>{for(let n=49;n<=60;n++)assert.equal(makeGame(LEVELS[n-1]).CHIEF,![51,54,57].includes(n),`第 ${n} 關`)});
test('第 51 關：要按中間那台電腦，另一台沒有用',()=>{const l=LEVELS[50];assert.equal(wins(l,ban(PRESSED,'pc!==0')),true);assert.equal(wins(l,ban(PRESSED,'pc===0')),false)});
test('第 52、54、60 關：單向門關死就過不了',()=>{for(const n of [52,54,60])assert.equal(wins(swap(LEVELS[n-1],GATE,'#')),false,`第 ${n} 關`)});
test('第 57、60 關：沒有魔王就過不了',()=>{for(const n of [57,60])assert.equal(wins(swap(LEVELS[n-1],/D/,'.')),false,`第 ${n} 關`)});
test('第 53、55、56、58、59 關：不用本事也過得了，只是比較慢',()=>{
  // 每列：第幾關、不准做什麼、這樣最快幾回合
  for(const [n,no,t] of [[53,ghosting('false'),11],[55,ban(CALLED,'true'),9],[56,ban(DROPPED,'true'),10],[58,ban(PRESSED,'true'),11],[59,ban(DROPPED,'true'),9]]){
    const l=LEVELS[n-1];assert.ok(t-l.fast>=2,`第 ${n} 關`);assert.equal(wins({...l,last:t},no),true,`第 ${n} 關`);assert.equal(wins({...l,last:t-1},no),false,`第 ${n} 關`)}
});
// 每關一串，每回合用 / 隔開：石、二（第二位員工）、鬼是誰，後面是往哪裡走，放是放東西，打1 是打給第 1 台電腦，- 是大家都不動
const PLAN={
  49:'二右右 鬼上右右/二右右 鬼右右右/二右右 鬼右右右/-/石上/石右/石右/石上/石上',
  50:'石上 二右右 鬼左上上/石上 二右右 鬼上上右/石上 二右上 鬼右右右/二上 鬼右右右/-/鬼右下/鬼上上上',
  51:'石上 鬼下下右/石上 二上左 鬼右上/石右 二左上/石右 二上右 鬼上上/鬼上上/石上 二右 鬼右/石上 二上上 鬼右上上',
  52:'二上上 鬼右下下/鬼右右右/鬼右/石右/石右 二上上/石右 二上右 鬼左左上/石右 二右 鬼上右右/石右 鬼上上右/鬼右',
  53:'二上右 鬼右右右/二右上 鬼右右/二上上/二右右/二右右/石右/石上/石上/石上/石上',
  55:'石右 二左左 鬼右右下/石右 二上上 鬼下右右/石上 二上打1 鬼右右/石上 二上右 鬼上上/二右右/二右上/二上',
  56:'石上 二上右 鬼下下下/石上 二放右 鬼下右右/石上 二右右 鬼上上上/石上 鬼上上上/石右/石右 鬼右右右/鬼右',
  58:'石下 二上右 鬼下下右/石右 二右右 鬼右右右/二右 鬼上上上/二右 鬼上上上/二下下/石右 二右/石上 二右/石上 二上上',
  59:'石右 二右右 鬼右下下/二右右 鬼下下右/石右 鬼右右右/鬼右右上/石右 鬼上上上/-/-/石上/石上',
  60:'石上 二上 鬼上右右/石上 二上 鬼右右右/石上 二左左 鬼右右右/二上上/二上上/二右右/二右右/二右右',
};
for(const [n,plan] of Object.entries(PLAN))test(`第 ${n} 關：照提示一步一步走就過關`,()=>{
  const G=makeGame(LEVELS[n-1]);let s=G.start();
  plan.split('/').forEach((turn,k)=>{
    assert.ok(!s.over,`第 ${k} 回合就結束了：${s.over?.type}`);
    for(const w of turn.split(' ').filter(w=>w!=='-'))for(const x of w.slice(1).match(/打\d|./g)){const d=x[0]==='打'?G.CALL+ +x[1]-1:'上右下左放'.indexOf(x);s=G.step(s,'石二鬼'.indexOf(w[0]),d);assert.ok(s,`第 ${k+1} 回合走不了：${w}`)}
    if(!s.over)s=G.endTurn(s).s;
  });
  assert.equal(s.over?.type,'win');assert.equal(s.t,plan.split('/').length);
});
test('第 49、53 關：公會長第 5 回合才繞到最上面那排，跟提示寫的一樣',()=>{
  for(const n of [49,53]){const G=makeGame(LEVELS[n-1]);let s={...G.start(),e:[G.OUT,G.OUT,G.OUT]};const rows=[];for(let t=1;t<=5;t++){const r=G.heroes(s);rows.push(r.s.p[0]<8);s=r.s}assert.deepEqual(rows,[false,false,false,false,true],`第 ${n} 關`);assert.ok(INFO[n-1].hint[1].includes('第 5 回合'))}
});
test('第 59 關：公會長一直在出口前面那八格繞圈',()=>{const G=makeGame(LEVELS[58]),ring=[6,7,8,17,26,25,24,15];let s={...G.start(),e:[G.OUT,G.OUT,G.OUT]};for(let t=0;t<12;t++){const r=G.heroes(s);for(const c of r.each[0].path)assert.ok(ring.includes(c));s=r.s}});
