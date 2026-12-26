// 混搭的關卡（第 9 到 12 關）：每一樣都用得到，提示寫的「最晚第幾回合」也是真的。證明「過不了」算得比較久，所以自己一個檔案。執行：node --test
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const code=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8').match(/<script id="engine">([\s\S]*?)<\/script>/)[1];
const load=c=>{const mod={exports:{}};new Function('module',c)(mod);return mod.exports},{LEVELS:ALL,makeGame}=load(code),LEVELS=ALL.slice(0,12),at=(r,c)=>r*9+c;
const level=name=>{const k=LEVELS.findLastIndex(l=>l.map.join('').match(name));assert.ok(k>=8,'找不到關卡');return LEVELS[k]};
const wins=(l,make=makeGame,from=s=>s)=>{const G=make(l),w=G.canWin(from(G.start()),Date.now()+90000);assert.notEqual(w,null,'來不及算完');return w};
const swap=(l,re,to)=>({...l,map:l.map.map(r=>r.replace(re,to))});
// 改一行規則：第 t 回合以前不准做這件事
const ban=(line,t)=>{const c=code.replace(line,`if(s.t<${t})return null;`+line);assert.notEqual(c,code);return load(c).makeGame};
const WAKE='if(n.nap&&beside(v,n.e[1]))n.nap=false;',CALLED='const n=copy(s);n.m[1]=0;n.used|=1<<k;',PRESSED='const n=copy(s);n.m[i]=0;n.rung=true;',DROPPED='const n=copy(s);n.m[i]--;n.bag--;n.mess=n.e[i];return n';

const gate=level(/>\.>/),delay=LEVELS.find((l,k)=>k>=8&&l.papers),phone=level(/V/),last=level(/K/);
test('有去無回：不能走單向門、門改成雙向，或清潔員一開始就醒著，都過不了',()=>{
  assert.equal(wins(swap(gate,/>/g,'#')),false);assert.equal(wins(swap(gate,/>/g,'.')),false);assert.equal(wins(gate,makeGame,s=>({...s,nap:false})),false);
});
test('有去無回：清潔員最晚第 6 回合要醒，而且只有小鬼趕得去叫',()=>{
  // x 成立時叫不醒
  const wake=x=>{const c=code.replace(WAKE,`if(!(${x})&&n.nap&&beside(v,n.e[1]))n.nap=false;`);assert.notEqual(c,code);return wins(gate,load(c).makeGame)};
  assert.equal(wake('s.t<6'),true);assert.equal(wake('s.t<7'),false);assert.equal(wake('i===2'),false);
});
test('有去無回：冒險者過了右邊那扇門就回不來',()=>{const G=makeGame(gate);assert.ok(G.D[at(4,4)][at(4,6)]<99);assert.equal(G.D[at(4,6)][at(4,4)],99);assert.equal(G.D[at(4,4)][at(4,2)],99)});
test('拖到開會：沒有文件或沒有電腦，都過不了',()=>{assert.equal(wins({...delay,papers:0}),false);assert.equal(wins(swap(delay,/M/g,'#')),false)});
test('拖到開會：最晚第 3 回合要撒文件，第 5 回合要按電腦',()=>{
  assert.equal(wins(delay,ban(DROPPED,3)),true);assert.equal(wins(delay,ban(DROPPED,4)),false);assert.equal(wins(delay,ban(PRESSED,5)),true);assert.equal(wins(delay,ban(PRESSED,6)),false);
});
test('拖到開會：石像和小鬼都能去按，按左下角那台沒有用，石像最晚第 9 回合要出發',()=>{
  const only=x=>{const c=code.replace(PRESSED,`if(!(${x}))return null;`+PRESSED);assert.notEqual(c,code);return wins(delay,load(c).makeGame)};
  assert.equal(only('i===0'),true);assert.equal(only('i===2'),true);assert.equal(only('pc===0'),true);assert.equal(only('pc===1'),false);
  const G=makeGame(delay);assert.deepEqual(G.PCS,[at(1,7),at(5,3)]);assert.equal(G.LAST-G.need(G.start(),0)+1,9);
});
test('魔王專線：沒有魔王就過不了',()=>assert.equal(wins(swap(phone,/D/,'.')),false));
test('魔王專線：不推魔王也過不了',()=>{const c=code.replace('if(v===s.c){','if(v===s.c){return null;');assert.notEqual(c,code);assert.equal(wins(phone,load(c).makeGame),false)});
test('魔王專線：最晚第 2 回合要打電話，石像最晚第 8 回合要出發',()=>{
  assert.equal(wins(phone,ban(CALLED,2)),true);assert.equal(wins(phone,ban(CALLED,3)),false);const G=makeGame(phone);assert.equal(G.PCS.length,1);assert.equal(G.LAST-G.need(G.start(),0)+1,8);
});
test('全員下班：沒有魔王就過不了',()=>assert.equal(wins(swap(last,/D/,'.')),false));
test('全員下班：最晚第 4 回合要按電腦',()=>{assert.equal(wins(last,ban(PRESSED,4)),true);assert.equal(wins(last,ban(PRESSED,5)),false)});
test('趕去開會的路上被魔王擋住，就先打王，打完再去開會',()=>{
  const G=makeGame({last:12,map:['V.......X','.#######.','M..D.P...','.#######.','I........','.#######.','G........']}),O=G.OUT;
  let r=G.heroes({...G.start(),e:[at(6,0),O,O],ring:at(2,0)});assert.equal(r.s.p[0],at(2,4));assert.equal(r.each[0].aim,'boss');assert.ok(r.each[0].fight);assert.equal(r.s.c,at(2,3),'不會把魔王當寶箱打開');
  for(let k=0;k<3;k++)r=G.heroes(r.s);assert.ok(r.each[0].done);assert.equal(r.s.ring,at(2,0));
  r=G.heroes(r.s);assert.equal(r.each[0].aim,'meet');assert.equal(r.s.p[0],at(2,2));
});
test('分頭行動時，法師和弓箭手不理魔王，直接走過去',()=>{
  const G=makeGame({last:12,map:['B.......X','.#######.','...D.W..A','.#######.','I....K...','.#######.','G........']}),O=G.OUT,r=G.heroes({...G.start(),e:[O,at(2,0),O]});
  assert.equal(r.s.p[1],at(2,4));assert.equal(G.heroes(r.s).s.p[1],at(2,3));assert.equal(G.heroes(r.s).each[1].fight,false);
});
