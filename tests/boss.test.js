// 魔王（第 8 關）的規則。證明「過不了」算得比較久，所以自己一個檔案，會跟其他檔案同時跑。執行：node --test
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const code=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8').match(/<script id="engine">([\s\S]*?)<\/script>/)[1];
const load=c=>{const mod={exports:{}};new Function('module',c)(mod);return mod.exports},{LEVELS,GAMES,makeGame}=load(code),at=(r,c)=>r*9+c;
// 小地圖：中間一條長走廊，魔王在中間
const B=makeGame({last:12,map:['G...#...X','.##.#.#..','...D.....','.##.#.#..','B...#...P','.########','I........']}),O=B.OUT;
const put=x=>({...B.start(),...x}),only=(i,c)=>[0,1,2].map(k=>k===i?c:O);

test('魔王的椅子有輪子：推一下會滑到撞牆，推的人走到他原本的位子，用掉剩下的步數',()=>{
  const s=put({e:[at(0,0),at(2,2),at(6,0)]}),n=B.step(s,1,1);assert.equal(n.c,at(2,8));assert.equal(n.e[1],at(2,3));assert.equal(n.m[1],0);assert.equal(n.push,1);
  assert.equal(B.step(put({e:[at(0,0),at(1,3),at(6,0)]}),1,2).c,at(4,3),'往下推，滑兩格');
});
test('魔王滑到一半，前面有員工、冒險者或文件就停下來；一格都滑不動就推不了',()=>{
  const s=put({e:[at(2,6),at(2,2),at(6,0)]});assert.equal(B.step(s,1,1).c,at(2,5));
  assert.equal(B.step(put({e:only(1,at(2,2)),p:[at(2,7)]}),1,1).c,at(2,6));
  assert.equal(B.step(put({e:only(1,at(2,2)),mess:at(2,8)}),1,1).c,at(2,7));
  const stuck=put({e:[at(2,4),at(2,2),at(6,0)]});assert.equal(B.step(stuck,1,1),null);assert.equal(B.pushDir(stuck,1),-1);
});
test('魔王不會滑進出口，也不能逆著單向門滑',()=>{
  const X=makeGame({last:9,map:['BD......X','.#######.','.........','.#######.','....P....','.########','G.......I']});assert.equal(X.step(X.start(),1,1).c,at(0,7));
  const V=makeGame({last:9,map:['BD..<...X','.#######.','.........','.#######.','....P....','.########','G.......I']});assert.equal(V.step(V.start(),1,1).c,at(0,3));
});
test('寶箱還是一次只走一格',()=>{const C=GAMES[0],s={...C.start(),e:[at(0,3),at(3,4),at(6,0)]};assert.equal(C.BOSS,false);assert.equal(C.step(s,1,2).c,at(5,4))});
test('冒險者 4 步內看到魔王就過去，走到旁邊停 3 回合打王，打完魔王就回家',()=>{
  let r=B.heroes(put({e:only(0,at(0,0)),c:at(2,3),p:[at(2,7)]}));assert.equal(r.each[0].aim,'boss');assert.equal(r.s.p[0],at(2,5));assert.deepEqual(r.s.rest,[0]);
  r=B.heroes(r.s);assert.ok(r.each[0].fight);assert.equal(r.s.p[0],at(2,4),'停在旁邊，不會站到魔王那一格');assert.deepEqual(r.s.rest,[3]);assert.equal(r.s.why[0],'boss');
  for(const left of [2,1]){r=B.heroes(r.s);assert.ok(r.each[0].rest);assert.deepEqual(r.s.rest,[left]);assert.equal(r.s.c,at(2,3))}
  r=B.heroes(r.s);assert.ok(r.each[0].done);assert.equal(r.s.c,-1);assert.deepEqual(r.s.why,['']);
  assert.equal(B.heroes({...r.s,m:[0,2,3]}).each[0].aim,0,'打完又會追人');
});
test('離魔王超過 4 步就看不到，照樣追人；看到以後推走了也會跟過去',()=>{
  const r=B.heroes(put({e:only(1,at(4,5)),c:at(2,0),p:[at(4,8)]}));assert.equal(r.each[0].aim,1);assert.ok(!r.s.seen);
  assert.equal(B.heroes(put({e:only(1,at(4,5)),c:at(2,0),p:[at(4,8)],seen:true})).each[0].aim,'boss');
});
test('魔王直接滑到冒險者旁邊，他們不用走就開打；過去的路上有人一樣會被抓',()=>{
  let r=B.heroes(put({e:only(1,at(2,3)),c:at(2,6),p:[at(2,7)]}));assert.ok(r.each[0].fight);assert.equal(r.each[0].path.length,0);assert.equal(r.caught,-1);
  r=B.heroes(put({e:only(1,at(2,5)),c:at(2,3),p:[at(2,6)]}));assert.equal(r.caught,1);
});
test('打王時誰都推不動魔王，也不會抓旁邊的人',()=>{
  const s=put({e:[at(0,0),at(2,2),at(3,3)],c:at(2,3),p:[at(2,4)],rest:[2],why:['boss'],seen:true});assert.ok(B.fighting(s));
  for(let i=0;i<3;i++)assert.equal(B.pushDir(s,i),-1);assert.equal(B.step(s,1,1),null);assert.equal(B.endTurn(s).caught,-1);
});
const {map,last}=LEVELS[7],win=(make,m=map)=>{const G=make({map:m,last});return G.canWin(G.start(),Date.now()+90000)};
test('第 8 關：沒有魔王就過不了',()=>assert.equal(win(makeGame,map.map(r=>r.replace('D','.'))),false));
test('第 8 關：椅子沒有輪子，一次只能推一格的話就過不了',()=>{const c=code.replace('while(BOSS)','while(false)');assert.notEqual(c,code);assert.equal(win(load(c).makeGame),false)});
test('第 8 關：石像最晚第 8 回合出發，跟提示寫的一樣',()=>{const G=GAMES[7];assert.equal(G.LAST-G.need(G.start(),0)+1,8)});
test('第 8 關：最晚第 6 回合要推魔王，跟提示寫的一樣',()=>{
  const after=t=>{const c=code.replace('n.c=w;n.m[i]=0;n.push++',`if(s.t<${t})return null;n.c=w;n.m[i]=0;n.push++`);assert.notEqual(c,code);return win(load(c).makeGame)};
  assert.equal(after(6),true);assert.equal(after(7),false);
});
