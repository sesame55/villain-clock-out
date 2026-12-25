// 美術圖片的檢查。執行：node --test
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8'),html=read('index.html');
const slots=[...html.matchAll(/<symbol id="art-([^"]+)"/g)].map(m=>m[1]).sort();
const art=JSON.parse(html.match(/<script id="art" type="application\/json">([\s\S]*?)<\/script>/)[1]);

test('遊戲、交接文件和換圖工具的圖片清單一致',()=>{
  const names=text=>[...new Set(text)].sort();
  const doc=names([...read('docs/美術交接.md').matchAll(/^\| `([a-z-]+)\.png` \|/gm)].map(m=>m[1]).filter(n=>!n.startsWith('anim-')));// 動作分解圖還沒有播放的程式
  const py=read('tools/art.py'),tool=names([...[...py.matchAll(/^ {4}'([a-z-]+)': /gm)].map(m=>m[1]),'skyline',...['win','late','golem','goblin','imp'].map(k=>'end-'+k)]);
  assert.deepEqual(doc,slots);assert.deepEqual(tool,slots);
});
test('放進遊戲的圖都有位置，而且是 WebP',()=>{
  for(const [name,src] of Object.entries(art)){assert.ok(slots.includes(name),`沒有 ${name} 的位置`);assert.match(src,/^data:image\/webp;base64,/)}
});
test('遊戲用到的圖都存在',()=>{
  for(const [,name] of html.matchAll(/href="#art-([a-z-]+)"/g))assert.ok(slots.includes(name),`找不到 ${name}`);
});
