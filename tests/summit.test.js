// 第六章「總公司頂樓」（第 61 到 72 關）：打卡鐘照光、跳時間、敲下班的規則，還有每一關需要什麼、提示寫的「最晚第幾回合」是不是真的。執行：node --test
const test=require('node:test'),assert=require('node:assert/strict');
const {LEVELS,INFO,makeGame,at,wins,swap,GATE,ban,waking,ghosting,ringing,CALLED,PRESSED,DROPPED,PUSHED}=require('./helper.js');

// 規則用的小地圖：鐘掛在正中間，四邊都照得到
const ROOM=['P.......X','.###.###.','.........','.##.1.##.','.........','.###.###.','G...B...I'];
const UP=0,RIGHT=1,DOWN=2,LEFT=3,far=[at(6,0),at(6,4),at(6,8)];
const room=(ch='B')=>ROOM.map(r=>r.replace('B',ch)),game=(map=ROOM,o={})=>makeGame({last:12,map,...o}),put=(G,o)=>({...G.start(),...o}),cell=(r,c,ch,map=ROOM)=>map.map((x,k)=>k===r?x.slice(0,c)+ch+x.slice(c+1):x);
test('打卡鐘是牆：走不過去、警衛穿不過去，也不是電腦',()=>{
  const G=game(room('Y'),{papers:1}),c=at(3,4);assert.equal(G.CLOCK,c);assert.equal(G.wall(c),true);assert.deepEqual(G.PCS,[]);assert.equal(G.through(at(2,4),DOWN),-1);
  assert.ok(game(cell(3,4,'#',room('Y')),{papers:1}).through(at(2,4),DOWN)>=0,'換成普通的牆就穿得過去');assert.equal(game(cell(3,4,'#')).CLOCK,-1);
});
test('指針從地圖上寫的方向開始，每回合順時針轉一格，照到牆為止',()=>{
  const G=game();let s=put(G,{e:far.map(()=>G.OUT)});const rows=[];for(let t=0;t<5;t++){rows.push(G.beam(s));s=G.endTurn(s).s}
  assert.deepEqual(rows[0],[at(3,5)],'右邊隔一格就是牆');assert.deepEqual(rows[1],[at(4,4),at(5,4),at(6,4)]);assert.deepEqual(rows[2],[at(3,3)]);assert.deepEqual(rows[3],[at(2,4),at(1,4),at(0,4)]);assert.deepEqual(rows[4],rows[0]);
});
test('結束回合時站在光裡，時間多跳兩回合；照到兩個人也只跳一次',()=>{
  const G=game(),t=e=>{const r=G.endTurn(put(G,{e,p:[at(0,0)]}));return[r.s.t,r.punch]};
  assert.deepEqual(t(far),[2,[]]);assert.deepEqual(t([at(6,0),at(3,5),at(6,8)]),[4,[1]]);
  const W=game(cell(3,6,'.')),r=W.endTurn(put(W,{e:[at(6,0),at(3,5),at(3,6)]}));assert.deepEqual(r.punch,[1,2]);assert.equal(r.s.t,4);
});
test('路過光沒關係，只看結束回合時站在哪裡',()=>{
  const G=game(),s=put(G,{e:[at(6,0),at(2,5),at(6,8)]});let n=G.step(s,1,DOWN);assert.equal(n.e[1],at(3,5));n=G.step(n,1,DOWN);assert.equal(G.endTurn(n).s.t,2);
});
test('跳過末班車就來不及了',()=>{
  const G=game(),on=[at(6,0),at(3,5),at(6,8)];assert.equal(G.endTurn(put(G,{e:on,t:9})).s.over,null);assert.equal(G.endTurn(put(G,{e:on,t:10})).s.over.type,'late');assert.equal(G.endTurn(put(G,{e:far,t:10})).s.over,null);
});
test('沒動的石像不用打卡，動了就要；睡著的清潔員也不用',()=>{
  const G=game(),s=put(G,{e:[at(3,5),at(6,4),at(6,8)]});assert.deepEqual(G.endTurn(s).punch,[]);
  assert.deepEqual(G.endTurn(G.step(put(G,{e:[at(2,5),at(6,4),at(6,8)]}),0,DOWN)).punch,[0]);
  const Z=game(room('Z')),z=put(Z,{e:[at(6,0),at(3,5),at(6,8)]});assert.deepEqual(Z.endTurn(z).punch,[]);assert.deepEqual(Z.endTurn({...z,nap:false}).punch,[1]);
});
test('寶箱和魔王擋得住光，人擋不住',()=>{
  const map=cell(3,6,'.',cell(3,4,'1',ROOM)),G=game(map),C=game(cell(3,5,'C',map)),D=game(cell(3,6,'D',map));
  assert.deepEqual(G.beam(G.start()),[at(3,5),at(3,6)]);assert.deepEqual(C.beam(C.start()),[]);assert.deepEqual(D.beam(D.start()),[at(3,5)]);
  assert.deepEqual(G.endTurn(put(G,{e:[at(6,0),at(3,6),at(3,5)]})).punch,[1,2],'前面有同事也照得到');
});
test('冒險者走完才照，被照到要停一回合；已經停下來的不會再多停',()=>{
  const G=game(),e=[at(6,0),at(4,5),at(6,8)],r=G.endTurn(put(G,{e:[at(6,0),at(4,8),at(6,8)],p:[at(2,3)]}));assert.deepEqual(r.s.p,[at(2,5)]);assert.deepEqual(r.stamp,[]);
  const h=G.endTurn(put(G,{e,p:[at(2,6)],hand:RIGHT}));assert.deepEqual(h.s.p,[at(3,5)]);assert.deepEqual(h.stamp,[0]);assert.equal(h.s.rest[0],1);assert.equal(h.s.why[0],'punch');assert.equal(h.s.t,2,'冒險者打卡不會跳時間');
  const n=G.heroes(h.s);assert.deepEqual(n.s.p,[at(3,5)]);assert.equal(n.each[0].rest,true);assert.equal(n.s.why[0],'');
});
test('魔王滑過去撞上打卡鐘，鐘就敲下班：光停了，冒險者全部回家',()=>{
  const map=['P.......X','.##...##.','..D.....3','.##.#.##.','.........','.###.###.','G...B...I'],G=game(map),n=G.step(put(G,{e:[at(6,0),at(6,4),at(2,1)]}),2,RIGHT);
  assert.equal(n.c,at(2,7));assert.equal(n.hand,-1);assert.deepEqual(n.p,[-1]);assert.deepEqual(G.beam(n),[]);assert.equal(G.start().hand,3);
  const r=G.endTurn({...n,e:[at(6,0),at(6,4),at(0,1)]});assert.equal(r.caught,-1);assert.deepEqual(r.punch,[]);assert.equal(r.each[0].aim,'home');assert.equal(r.s.t,2);assert.equal(r.s.hand,-1);
});
test('推寶箱去碰鐘沒有用；魔王沒有撞到鐘也不會敲',()=>{
  const map=ROOM.map((r,k)=>k===2?'........3':r.replace(/\d/,'#')),C=game(cell(2,6,'C',map)),c=C.step(put(C,{e:[at(6,0),at(6,4),at(2,5)]}),2,RIGHT);assert.equal(c.c,at(2,7));assert.equal(c.hand,3);
  const D=game(cell(2,6,'D',map)),d=D.step(put(D,{e:[at(6,0),at(6,4),at(2,7)]}),2,LEFT);assert.equal(d.c,at(2,0));assert.equal(d.hand,3);
});
test('三個人分頭來的時候，鐘一敲全部下班',()=>{
  const map=['K.W.A...X','.##...##.','..D.....3','.##.#.##.','.........','.###.###.','G...B...I'],G=game(map),n=G.step(put(G,{e:[at(6,0),at(6,4),at(2,1)]}),2,RIGHT);assert.deepEqual(n.p,[-1,-1,-1]);assert.equal(G.endTurn(n).caught,-1);
});


// go 是提示寫的最晚出發回合（第幾位員工、第幾回合），其他是最晚第幾回合要做那件事
const FACTS=[
  {n:61,go:[[1,6],[2,7]]},{n:62,go:[[0,6]],call:8},{n:63,go:[[0,7]],wake:5},{n:64,go:[[0,8],[2,7]]},{n:65,go:[[0,6],[1,8],[2,8]]},{n:66,go:[[0,8]]},
  {n:67,go:[[0,7],[2,6]],drop:4},{n:68,go:[[2,8]],call:6},{n:69,go:[[0,8],[1,7],[2,7]]},{n:70,go:[[1,8]],push:3,press:3},{n:71,go:[[1,9],[2,9]],ghost:2},{n:72,go:[[0,6],[1,6],[2,6]],push:5,ring:5},
];
const DOING={call:['打電話',t=>ban(CALLED,`s.t<${t}`)],press:['按電腦',t=>ban(PRESSED,`s.t<${t}`)],drop:['放便當',t=>ban(DROPPED,`s.t<${t}`)],push:['推魔王',t=>ban(PUSHED,`s.t<${t}`)],wake:['叫醒清潔員',t=>waking(`s.t>=${t}`)],ghost:['穿牆',t=>ghosting(`s.t>=${t}`)],ring:['撞鐘',t=>ringing(`s.t>=${t}`)]};
for(const {n,go,...by} of FACTS){
  const l=LEVELS[n-1],G=makeGame(l),said=INFO[n-1].hint.join('');
  test(`第 ${n} 關：提示寫的最晚出發回合是真的`,()=>{for(const [i,t] of go){assert.equal(G.LAST-G.need(G.start(),i)+1,t,`第 ${i+1} 位`);assert.ok(said.includes(`第 ${t} 回合`),`提示沒寫第 ${t} 回合`)}});
  for(const [k,t] of Object.entries(by))test(`第 ${n} 關：最晚第 ${t} 回合要${DOING[k][0]}`,()=>{const make=DOING[k][1];assert.equal(wins(l,make(t)),true);assert.equal(wins(l,make(t+1)),false);assert.ok(said.includes(`最晚第 ${t} 回合`),'提示沒寫')});
}
// 提示寫的「第幾回合會照到哪裡」。每列：第幾關、哪一格、哪幾回合
for(const [n,c,turns] of [[61,at(0,6),[4,8]],[62,at(0,4),[2,6,10]],[64,at(5,2),[2,6,10]],[64,at(1,2),[4,8]],[65,at(0,6),[4,8]],[67,at(0,6),[5,9]],[68,at(5,2),[1,5,9]],[69,at(5,4),[2,6,10]],[71,at(2,4),[1,5,9]]])test(`第 ${n} 關：第 ${turns.join('、')} 回合的光跟提示寫的一樣`,()=>{
  const l=LEVELS[n-1],G=makeGame(l),s={...G.start(),c:-1,p:[]};assert.ok(INFO[n-1].hint.join('').includes(`第 ${turns.join('、')} 回合`),'提示沒寫');
  for(let t=turns[0]===5?2:1;t<l.last;t++)assert.equal(G.beam({...s,hand:(s.hand+t-1)%4}).includes(c),turns.includes(t),`第 ${t} 回合`);
});
test('這一章九關有打卡鐘；鐘不會變成必經的路障，不被照到也走得出最快的走法',()=>{
  assert.deepEqual(LEVELS.slice(60).flatMap((l,k)=>/[0-3]/.test(l.map.join(''))?[]:[61+k]),[63,66,70]);
  for(let n=61;n<=72;n++){const l=LEVELS[n-1],G=makeGame(l);let s=G.start();for(const turn of l.demo){for(const [i,d] of turn)s=G.step(s,i,d);if(!s.over){const r=G.endTurn(s);assert.deepEqual(r.punch,[],`第 ${n} 關的示範被照到`);s=r.s}}}
});
test('只有第 68 關是公會長；第 70、72 關三個人分頭來',()=>{for(let n=61;n<=72;n++){const G=makeGame(LEVELS[n-1]);assert.equal(G.CHIEF,n===68,`第 ${n} 關`);assert.equal(G.SPLIT,n===70||n===72,`第 ${n} 關`)}});
test('第 63、70、72 關：沒有魔王就過不了；第 66、69 關：沒有寶箱就過不了',()=>{for(const n of [63,66,69,70,72])assert.equal(wins(swap(LEVELS[n-1],/[CD]/,'.')),false,`第 ${n} 關`)});
test('第 64、65、69、71 關：單向門關死就過不了',()=>{for(const n of [64,65,69,71])assert.equal(wins(swap(LEVELS[n-1],GATE,'#')),false,`第 ${n} 關`)});
test('第 65、69 關：不會擠門的人代替史萊姆就過不了',()=>{for(const n of [65,69])assert.equal(wins({...swap(LEVELS[n-1],'S','B'),papers:0}),false,`第 ${n} 關`)});
test('第 64 關：不穿牆也過得了，只是多花三回合',()=>{const l=LEVELS[63],no=ghosting('false');assert.equal(l.fast,7);assert.equal(wins({...l,last:10},no),true);assert.equal(wins({...l,last:9},no),false)});
test('第 70 關：要按上面那台電腦，右邊那台沒有用',()=>{const l=LEVELS[69];assert.equal(wins(l,ban(PRESSED,'pc!==0')),true);assert.equal(wins(l,ban(PRESSED,'pc===0')),false)});
test('第 72 關：照提示走，第 3 回合撞鐘，三位冒險者一起下班',()=>{
  const l=LEVELS[71],G=makeGame(l);let s=G.start();
  l.demo.forEach((turn,k)=>{for(const [i,d] of turn)s=G.step(s,i,d);assert.equal(s.hand<0,k>=2,`第 ${k+1} 回合`);if(!s.over)s=G.endTurn(s).s;if(k===2)assert.deepEqual(s.p,[-1,-1,-1])});assert.equal(s.over.type,'win');
});
