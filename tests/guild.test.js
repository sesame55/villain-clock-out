// 第五章「冒險者公會」（第 49 到 60 關）：主管穿輪鞋的規則，還有每一關需要什麼、提示寫的「最晚第幾回合」是不是真的。執行：node --test
const test=require('node:test'),assert=require('node:assert/strict');
const {LEVELS,INFO,makeGame,at,wins,swap,GATE,ban,waking,ghosting,CALLED,PRESSED,DROPPED}=require('./helper.js');

// 規則用的小地圖：中間一條長走廊，往下有一條岔路
const HALL=['R.......X','.#######.','.........','####.####','.........','.#######.','G...B...I'];
const game=(map=HALL,o={})=>makeGame({last:12,map,...o}),put=(G,o)=>({...G.start(),...o}),FAR=at(6,8);
const line=(r,a,b)=>Array.from({length:Math.abs(b-a)+1},(_,i)=>at(r,a+Math.sign(b-a)*i)),cell=(r,c,ch,map=HALL)=>map.map((x,k)=>k===r?x.slice(0,c)+ch+x.slice(c+1):x);
test('主管一個人代替一整隊冒險者，地圖上用 R',()=>{
  const G=game();assert.equal(G.SKATE,true);assert.equal(G.SPLIT,false);assert.equal(G.HEROES.length,1);assert.deepEqual(G.start().p,[at(0,0)]);
  const P=game(HALL.map(r=>r.replace('R','P')));assert.equal(P.SKATE,false);assert.equal(P.HEROES[0].step,2);
});
test('選一個方向就一路滑到牆邊，要找的人在岔路裡就會滑過頭',()=>{
  const G=game(),s=put(G,{e:[at(6,0),at(3,4),FAR],p:[at(2,0)]}),r=G.heroes(s);
  assert.equal(r.each[0].aim,1);assert.deepEqual(r.each[0].path,line(2,1,8));assert.equal(r.caught,-1);
  // 換成平常的冒險者，走兩格就停
  const P=game(HALL.map(x=>x.replace('R','P')));assert.deepEqual(P.heroes(put(P,{e:s.e,p:s.p})).each[0].path,line(2,1,2));
});
test('停下來以後不會再轉彎，下一回合才重新選方向',()=>{
  const G=game(),s=put(G,{e:[at(6,0),at(3,4),FAR],p:[at(2,0)]}),n=G.endTurn(s).s;assert.deepEqual(n.p,[at(2,8)]);
  assert.deepEqual(G.heroes(n).each[0].path,line(2,7,0));
});
test('滑行的路上碰到誰就抓誰，不一定是他要找的人',()=>{
  const G=game(),r=G.heroes(put(G,{e:[at(6,0),at(4,4),at(2,7)],p:[at(2,2)]}));assert.equal(r.each[0].aim,1);assert.equal(r.caught,2);assert.deepEqual(r.s.p,[at(2,7)]);
});
test('石像沒動，主管會從他身邊滑過去；動了就會被抓',()=>{
  const G=game(),s=put(G,{e:[at(2,6),at(3,4),FAR],p:[at(2,0)]});assert.equal(G.heroes(s).caught,-1);assert.deepEqual(G.heroes(s).s.p,[at(2,8)]);
  assert.equal(G.heroes(G.step(s,0,1)).caught,0);
});
test('路上的寶箱、文件、便當和要開會的電腦，都會讓他停下來',()=>{
  const e=[at(6,0),at(3,4),FAR],p=[at(2,0)],stop=(G,o,c,why)=>{const r=G.heroes(put(G,{e,p,...o}));assert.equal(r.s.why[0],why);assert.deepEqual(r.s.p,[at(2,c)],why)};
  stop(game(cell(2,3,'C')),{},3,'cash');stop(game(HALL,{papers:1}),{mess:at(2,5),bag:0},5,'pick');stop(game(HALL.map(r=>r.replace('B','F'))),{mess:at(2,4),bag:0},4,'eat');
  const M=game(cell(1,8,'.',cell(1,5,'M',HALL.map(r=>r.replace('B','V')))));stop(M,{ring:at(1,5)},5,'meet');
});
test('看到魔王就停在他前面打王',()=>{const G=game(cell(2,6,'D')),n=G.endTurn(put(G,{e:[at(6,0),at(6,4),FAR],p:[at(2,2)]})).s;assert.deepEqual(n.p,[at(2,5)]);assert.equal(n.why[0],'boss');assert.equal(n.rest[0],3)});
test('反方向的單向門也會擋住他；順著箭頭就滑過去',()=>{
  const e=[at(6,0),at(2,4),FAR],run=ch=>{const G=game(cell(2,6,ch));return G.heroes(put(G,{e:[at(6,0),at(3,4),FAR],p:[at(2,0)]})).s.p};assert.deepEqual(run('<'),[at(2,5)]);assert.deepEqual(run('>'),[at(2,8)]);
});
