// 規則與關卡檢查。執行：node --test
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const mod={exports:{}};new Function('module',html.match(/<script id="engine">([\s\S]*?)<\/script>/)[1])(mod);
const G=mod.exports,DEMO=JSON.parse(html.match(/const DEMO=(\[[\s\S]*?\]);\n/)[1]);
const FASTEST=8;
const at=(r,c)=>r*G.W+c;
// 只剩 turns 回合時，從開局能不能過關
const solvable=turns=>{const s=G.start();s.t=G.LAST-turns+1;return G.canWin(s,Date.now()+60000)};

test('示範走法合法，而且是最快的',()=>{
  let s=G.start();
  for(const turn of DEMO){for(const [i,d] of turn){s=G.step(s,i,d);assert.ok(s,'示範裡有不合法的動作')}if(!s.over)s=G.endTurn(s).s}
  assert.equal(s.over?.type,'win');assert.equal(s.t,FASTEST);
});
test(`最快 ${FASTEST} 回合過關`,()=>{assert.equal(solvable(FASTEST),true);assert.equal(solvable(FASTEST-1),false)});
test('頁面文字的最快回合數一致',()=>{assert.ok(html.includes(`s.t===${FASTEST}?'${FASTEST} 回合，這一關最快就是這樣。'`))});
test('完全不推寶箱就過不了',()=>{
  const id=s=>[s.e,s.c,s.p,+s.seen,s.rest].join('|');let cur=[G.start()];
  for(let t=1;t<=G.LAST;t++){const next=new Map();
    for(const root of cur){const q=[root],seen=new Set([root.e+'|'+root.m]);
      for(const s of q){
        assert.notEqual(s.over?.type,'win','不推寶箱也過關了');
        const r=G.endTurn(s).s;if(!r.over)next.set(id(r),r);
        for(let i=0;i<3;i++)for(const {s:n} of G.moves(s,i)){if(n.push>s.push)continue;const k=n.e+'|'+n.m;if(!seen.has(k)){seen.add(k);q.push(n)}}
      }}
    cur=[...next.values()].filter(s=>s.e.every((x,i)=>x===G.OUT||Math.ceil(G.D[x][G.EXIT]/G.SPEED[i])<=G.LAST-t))}
});
test('石像沒動不會被抓，動了就會',()=>{
  const s={...G.start(),e:[at(0,4),G.OUT,at(5,0)],p:at(0,3)};
  assert.equal(G.heroes(s).caught,-1);assert.equal(G.heroes(G.step(s,0,1)).caught,0);
});
test('可以擠過同事，但不能停在同一格',()=>{
  const s=G.start(),r=G.reach(s,1);assert.ok(r.has(at(0,4)),'哥布林應該能擠到石像前面');assert.ok(!r.has(s.e[0]));
});
test('推寶箱會用掉剩下的步數',()=>{
  const s={...G.start(),e:[at(0,3),at(0,2),at(3,4)]},n=G.step(s,2,2);assert.equal(n.c,at(5,4));assert.equal(n.m[2],0);assert.equal(n.push,1);
});
test('期限到了還有人沒上車就算超時',()=>{
  const s={...G.start(),t:G.LAST,e:[at(6,8),G.OUT,G.OUT]};assert.equal(G.endTurn(s).s.over?.type,'late');
});
