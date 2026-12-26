// 開頭會不會太容易走死。算得比較久，所以跟規則檢查分開，兩個檔案會同時跑。執行：node --test
const test=require('node:test'),assert=require('node:assert/strict');
const GAMES=require('../tools/simulate.js').loadEngines();
// 第 4、5 關原本第 1 回合有八、九成的走法直接沒救，畫面又看不出來，試玩時只能看示範才過得了
GAMES.forEach((g,k)=>test(`第 ${k+1} 關：第 1 回合隨便走，至少八成還有救`,()=>{
  const key=s=>[s.e,s.m,s.c,s.rung,s.mess,s.nap].join('|'),q=[g.start()],seen=new Set([key(q[0])]),ends=new Map(),stop=Date.now()+60000;
  for(const s of q){const r=g.endTurn(s).s;if(!r.over)ends.set([r.e,r.c,r.p,r.seen,r.rest,r.ring,r.rung,r.mess,r.why,r.nap,r.face].join('|'),r);
    for(let i=0;i<3;i++)for(const {s:n} of g.moves(s,i))if(!seen.has(key(n))){seen.add(key(n));q.push(n)}}
  // 夠八成就不用再算下去
  const all=[...ends.values()],goal=Math.ceil(all.length*.8);let ok=0;for(const s of all){if(ok<goal&&g.canWin(s,stop))ok++}
  assert.ok(ok>=goal,`${all.length} 種只有 ${ok} 種還有救`);
}));
