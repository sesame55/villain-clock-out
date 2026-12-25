// 分頭行動（第 7 關）的規則。證明「過不了」算得比較久，所以自己一個檔案，會跟其他檔案同時跑。執行：node --test
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const mod={exports:{}};new Function('module',fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8').match(/<script id="engine">([\s\S]*?)<\/script>/)[1])(mod);
const {LEVELS,GAMES,makeGame}=mod.exports,at=(r,c)=>r*9+c;
// 小地圖：騎士、法師、弓箭手各在一邊，寶箱在中間，兩台電腦在下面
const S=makeGame({last:9,map:['G.......X','.#######.','K...C...W','.#######.','A...B....','##M#.##M#','........I']}),O=S.OUT;
const only=(i,c)=>[0,1,2].map(k=>k===i?c:O),aims=r=>r.each.map(x=>x.aim);

test('分頭行動：三個人各走一格，騎士看到寶箱就去開，其他人追最近的人',()=>{
  const r=S.heroes({...S.start(),e:only(1,at(4,4))});
  assert.deepEqual(aims(r),['chest',1,1]);assert.deepEqual(r.s.p,[at(2,1),at(3,8),at(4,1)]);assert.ok(r.each.every(x=>x.path.length===1));
});
test('分頭行動：騎士離寶箱太遠就看不到，照樣追人；走近看到了才改去開',()=>{
  let r=S.heroes({...S.start(),e:only(1,at(4,4)),p:[at(3,0),at(2,8),at(6,8)]});assert.equal(r.each[0].aim,1);
  r=S.heroes({...S.start(),e:only(1,at(2,3)),p:[at(3,0),at(2,8),at(6,8)]});assert.equal(r.each[0].aim,1);assert.equal(r.s.p[0],at(2,0));assert.ok(r.s.seen);
  assert.equal(S.heroes(r.s).each[0].aim,'chest');
});
test('分頭行動：電腦響了只有法師去開會，到了停一回合',()=>{
  let r=S.heroes({...S.start(),e:only(1,at(4,4)),ring:at(5,2),rung:true});assert.deepEqual(aims(r),['chest','meet',1]);
  r=S.heroes({...S.start(),e:only(0,at(0,0)),p:[at(2,0),at(4,3),at(4,8)],ring:at(5,2),rung:true});
  assert.ok(r.each[1].met);assert.equal(r.s.ring,-1);assert.deepEqual(r.s.rest,[0,1,0]);assert.deepEqual(r.s.why,['','meet','']);
  r=S.heroes(r.s);assert.ok(r.each[1].rest);assert.equal(r.each[1].path.length,0);assert.deepEqual(r.s.why,['','','']);assert.equal(r.each[0].path.length,1,'其他人照常走');
});
test('分頭行動：法師和弓箭手會直接跨過寶箱，騎士走到才會打開',()=>{
  let r=S.heroes({...S.start(),e:only(1,at(2,2)),p:[at(6,0),at(2,5),at(2,5)]});assert.deepEqual(r.s.p.slice(1),[at(2,4),at(2,4)],'可以擠在同一格');assert.equal(r.s.c,at(2,4));assert.ok(!r.each.some(x=>x.opened));
  r=S.heroes({...S.start(),e:only(1,at(4,8)),p:[at(2,3),at(2,8),at(6,0)],seen:true});
  assert.ok(r.each[0].opened);assert.equal(r.s.c,-1);assert.deepEqual(r.s.rest,[1,0,0]);assert.equal(r.s.why[0],'cash');
});
test('分頭行動：會說是誰抓到的，三個人的動向都看得到；雕像誰都不抓',()=>{
  const s={...S.start(),e:only(1,at(4,4)),p:[at(6,0),at(4,5),at(4,3)]},r=S.heroes(s);assert.equal(r.caught,1);assert.equal(r.by,1);assert.equal(r.each.length,3);
  assert.equal(S.heroes({...S.start(),e:only(0,at(2,2)),c:-1,p:[at(2,1),at(2,3),at(2,3)]}).caught,-1);
});
test('分頭行動：員工和寶箱都不能走進任何一位冒險者站的格子',()=>{
  const s={...S.start(),e:only(2,at(4,4)),p:[at(4,3),at(4,6),at(2,0)]};assert.equal(S.step(s,2,3),null);assert.ok(!S.reach(s,2).has(at(4,7)));
  assert.equal(S.step({...S.start(),e:only(1,at(2,3)),p:[at(6,0),at(2,5),at(6,1)]},1,1),null);
});
const {map,last}=LEVELS[6],stuck=f=>{const G=makeGame({last,map:map.map(f)});return G.canWin(G.start(),Date.now()+90000)};
test('第 7 關：沒有寶箱引開騎士就過不了',()=>assert.equal(stuck(r=>r.replace('C','.')),false));
test('第 7 關：沒有電腦引開法師就過不了',()=>assert.equal(stuck(r=>r.replace(/M/g,'#')),false));
test('第 7 關：提示和示範說的一樣，石像第 1 回合按電腦，最晚第 6 回合要出發',()=>{
  const G=GAMES[6];assert.equal(G.LAST-G.need(G.start(),0)+1,6);assert.ok(G.step(G.start(),...LEVELS[6].demo[0][0]).rung);
});
