// 「只看下一步」用的計算。每一關都要算，所以自己一個檔案，會跟其他檔案同時跑。執行：node --test
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const mod={exports:{}};new Function('module',fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8').match(/<script id="engine">([\s\S]*?)<\/script>/)[1])(mod);
const {LEVELS,GAMES,makeGame}=mod.exports,{random}=require('../tools/simulate.js');
// 照「下一步」做一次
const follow=(G,s,a)=>{if(a.end)return G.endTurn(s).s;for(const d of a.path){s=G.step(s,a.i,d);assert.ok(s,'下一步不合法')}return s};
const finish=(G,s)=>{for(let n=0;!s.over;n++){assert.ok(n<100,'一直走不完');const a=G.advise(s,8000);assert.ok(a,`第 ${s.t} 回合沒有答案`);s=follow(G,s,a)}return s};
LEVELS.forEach((level,k)=>{
  test(`第 ${k+1} 關：從開局一直看下一步，用最快的回合數過關`,()=>{const s=finish(GAMES[k],GAMES[k].start());assert.equal(s.over.type,'win');assert.equal(s.t,level.fast)});
  test(`第 ${k+1} 關：自己亂走幾回合以後，還有救就一定帶得到過關，沒救就說沒救`,()=>{
    const G=GAMES[k];let saved=0,lost=0;
    for(let g=0;g<12;g++){const r=random(g*31+k);let s=G.start();
      // 會直接輸掉的那一步就不走，才留得下能問的局面
      for(let j=0;j<2+g;j++){const list=G.moves(s,r()*3|0),n=r()<.35||!list.length?G.endTurn(s).s:list[r()*list.length|0].s;if(!n.over)s=n}
      const safe=G.canWin(s,Date.now()+8000),a=G.advise(s,8000);
      if(safe){assert.equal(finish(G,s).over.type,'win');saved++}else{assert.equal(safe,false);assert.equal(a,null);lost++}}
    assert.equal(saved+lost,12);assert.ok(saved>0);
  });
});
test('不在示範路線上時，也挑動作最少的：不用動就說結束回合',()=>{
  const {demo,...level}=LEVELS[1],G=makeGame(level),s=finish(G,G.start());assert.equal(s.t,LEVELS[1].fast);
  const o=G.OUT,w=makeGame({last:5,map:['........X','.#######.','.........','.#######.','G...P...I','.#######.','B........']});
  assert.deepEqual(w.advise({...w.start(),e:[o,o,2]},3000),{i:2,path:[1,1,1]});assert.deepEqual(w.advise({...w.start(),e:[o,o,2],m:[0,2,0],p:[54]},3000),{end:true});
});
test('下一步不會改到目前的局面，過關以後就沒有下一步',()=>{
  const G=GAMES[0],s=G.start(),before=JSON.stringify(s);G.advise(s,3000);assert.equal(JSON.stringify(s),before);
  assert.equal(G.advise(finish(G,s),3000),null);
});
