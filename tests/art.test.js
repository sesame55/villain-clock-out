// 美術圖片的檢查。執行：node --test
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8'),html=read('index.html');
const slots=[...html.matchAll(/<symbol id="art-([^"]+)"/g)].map(m=>m[1]);
// 動作分解圖沒有暫用圖，名單在 FILMS
const films=[...html.match(/^const FILMS=(.*);$/m)[1].matchAll(/'([a-z-]+)'/g)].map(m=>'anim-'+m[1]),all=[...slots,...films].sort();
const art=JSON.parse(html.match(/<script id="art" type="application\/json">([\s\S]*?)<\/script>/)[1]);

test('遊戲、交接文件和換圖工具的圖片清單一致',()=>{
  const names=text=>[...new Set(text)].sort();
  const doc=names([...read('docs/美術交接.md').matchAll(/^\| `([a-z-]+)\.png` \|/gm)].map(m=>m[1]));
  const py=read('tools/art.py'),tool=names([...[...py.matchAll(/^ {4}'([a-z-]+)': +\(/gm)].map(m=>m[1]),'skyline','garage',...['win','late','golem','goblin','imp','cleaner','bat','slime','chef','guard'].map(k=>'end-'+k)]);
  assert.deepEqual(doc,all);assert.deepEqual(tool,all);
});
test('放進遊戲的圖都有位置，而且是 WebP',()=>{
  for(const [name,src] of Object.entries(art)){assert.ok(all.includes(name),`沒有 ${name} 的位置`);assert.match(src,/^data:image\/webp;base64,/)}
});
test('遊戲用到的圖都存在',()=>{
  for(const [,name] of html.matchAll(/href="#art-([a-z-]+)"/g))assert.ok(slots.includes(name),`找不到 ${name}`);
  // 結局是用現有的圖拼的
  const ending=[...html.matchAll(/pic\('([a-z-]+)'/g),...html.match(/^const STAFF=(.*);$/m)[1].matchAll(/'([a-z-]+)'/g)].map(m=>m[1]);assert.ok(ending.length>8);
  for(const name of ending)assert.ok(slots.includes(name),`結局找不到 ${name}`);
  const windows=[...html.match(/^  const face=(\[\[.*?\]\]);/m)[1].matchAll(/'([a-z-]+)'/g)].map(m=>m[1]);assert.ok(windows.length>=6);
  for(const name of windows)assert.ok(slots.includes(name),`開場找不到 ${name}`);
});
test('每一關過關後都有一句對白，說話的人有圖，也不會太長',()=>{
  const INFO=new Function('return '+html.match(/^const INFO=(\[[\s\S]*?^\]);/m)[1])(),FACE=new Function('return '+html.match(/^const FACE=(\{.*?\});/m)[1])();
  INFO.forEach(({name,talk},k)=>{assert.equal(talk?.length,2,`第 ${k+1} 關沒有對白`);const [who,line]=talk;assert.ok(slots.includes(FACE[who]),`第 ${k+1} 關 ${name}：${who} 沒有圖`);assert.ok(line.length<=22,`第 ${k+1} 關的對白 ${line.length} 個字，太長`)});
  assert.equal(new Set(INFO.map(x=>x.talk[1])).size,INFO.length);
});
test('桌面擺設都在牆上；電腦只放在能按、能打的位置，不當擺設',()=>{
  const mod={exports:{}};new Function('module',html.match(/<script id="engine">([\s\S]*?)<\/script>/)[1])(mod);
  const INFO=new Function('return '+html.match(/^const INFO=(\[[\s\S]*?^\]);/m)[1])();assert.equal(INFO.length,mod.exports.GAMES.length);
  INFO.forEach(({props},k)=>{const G=mod.exports.GAMES[k],pcs=[];
    for(const [at,what] of Object.entries(props)){const [r,c]=at.split(',').map(Number),i=r*G.W+c;assert.ok(G.wall(i),`第 ${k+1} 關 ${at} 不是牆`);if(what==='monitor')pcs.push(i)}
    assert.deepEqual(pcs.sort((a,b)=>a-b),[...G.PCS],`第 ${k+1} 關有不能用的電腦`)});
});
