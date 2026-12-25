// 模擬程式的檢查。執行：node --test
const test=require('node:test'),assert=require('node:assert/strict');
const {loadEngines,random,playTurn,simulate}=require('../tools/simulate.js');
const [G]=loadEngines(),at=(r,c)=>r*G.W+c;

test('同一個種子結果一樣，而且每局都有結果',()=>{
  const a=simulate(G,{games:50,seed:7,slip:.2});
  assert.deepEqual(simulate(G,{games:50,seed:7,slip:.2}),a);
  assert.equal(a.win+a.late+a.caught.reduce((x,y)=>x+y),50);
});
test('不亂走時，哥布林會等石像讓路再躲開',()=>{
  const s={...G.start(),t:3,e:[at(0,5),at(0,3),at(3,2)],p:[at(0,2)]};
  assert.equal(G.heroes(s).caught,1,'這個局面要先有危險');
  for(let seed=1;seed<=50;seed++)assert.equal(G.heroes(playTurn(G,s,0,random(seed))).caught,-1,`種子 ${seed} 沒躲開`);
});
