// 每日一關的題庫：每一張都過得了、最快回合數是真的、開局不會太容易走死。執行：node --test
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const code=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8').match(/<script id="engine">([\s\S]*?)<\/script>/)[1];
const mod={exports:{}};new Function('module',code)(mod);const {DAILY,LEVELS,daily,makeGame}=mod.exports,ALL=DAILY.map((_,n)=>daily(n));
const each=f=>ALL.forEach((o,n)=>f(o,`題庫第 ${n+1} 張`));

test('題庫夠玩一個月以上，沒有重複，也沒有跟正式關卡一樣的',()=>{
  assert.ok(DAILY.length>30);const maps=[...ALL,...LEVELS].map(o=>o.map.join('/'));assert.equal(new Set(maps).size,maps.length);
});
test('輪完會從頭開始',()=>{assert.deepEqual(daily(DAILY.length*3+5),daily(5));assert.notDeepEqual(daily(5),daily(6))});
test('地圖大小、出口和角色都對',()=>each((o,n)=>{
  const m=o.map.join('');assert.equal(o.map.length,7,n);assert.ok(o.map.every(r=>/^[.#MXGBZVIPKWACD^>v<]{9}$/.test(r)),n);assert.equal(o.map[0][8],'X',n);
  const count=x=>[...m].filter(c=>x.includes(c)).length;assert.equal(count('G'),1,n);assert.equal(count('BZV'),1,n);assert.equal(count('I'),1,n);assert.ok(count('P')===1&&!count('KWA')||!count('P')&&count('K')===1&&count('W')===1&&count('A')===1,n);assert.ok(count('CD')<2,n);
  assert.ok(!o.papers||count('B'),`${n}：有文件就要有哥布林`);assert.ok(!count('V')||count('M'),`${n}：有總機就要有電腦`);
}));
test('照示範走，剛好用最快的回合數過關',()=>each((o,n)=>{
  const G=makeGame(o);let s=G.start();assert.equal(o.demo.length,o.fast,n);
  for(const turn of o.demo){for(const [i,d] of turn){s=G.step(s,i,d);assert.ok(s,`${n}：有一步走不了`)}if(!s.over)s=G.endTurn(s).s}
  assert.equal(s.over?.type,'win',n);assert.equal(s.t,o.fast,n);
}));
test('少一回合就過不了，期限比最快多 2 到 3 回合',()=>each((o,n)=>{
  assert.ok(o.last-o.fast>=2&&o.last-o.fast<=3,n);const G=makeGame({...o,last:o.fast-1});assert.equal(G.canWin(G.start(),Date.now()+60000),false,n);
}));
test('一開始沒有人緊貼著冒險者，也沒有人馬上就趕不上',()=>each((o,n)=>{
  const G=makeGame(o),s=G.start();for(let i=0;i<3;i++){assert.ok(G.need(s,i)<G.left(s),n);for(const p of s.p)assert.ok(G.D[p][s.e[i]]>=3,n)}
}));
// 跟 tests/opening.test.js 對正式關卡的檢查一樣，夠八成就不用再算下去
test('第 1 回合隨便走，至少八成還有救',()=>each((o,n)=>{
  const g=makeGame(o),key=s=>[s.e,s.m,s.c,s.rung,s.mess,s.nap,s.used].join('|'),q=[g.start()],seen=new Set([key(q[0])]),ends=new Map(),stop=Date.now()+60000;
  for(const s of q){const r=g.endTurn(s).s;if(!r.over)ends.set([r.e,r.c,r.p,r.seen,r.rest,r.ring,r.rung,r.mess,r.why,r.nap,r.used].join('|'),r);
    for(let i=0;i<3;i++)for(const {s:x} of g.moves(s,i))if(!seen.has(key(x))){seen.add(key(x));q.push(x)}}
  const all=[...ends.values()],goal=Math.ceil(all.length*.8);let ok=0;for(const s of all){if(ok>=goal)break;if(g.canWin(s,stop))ok++}
  assert.ok(ok>=goal,`${n}：${all.length} 種只有 ${ok} 種還有救`);
}));
