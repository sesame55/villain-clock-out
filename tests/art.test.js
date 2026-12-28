// 美術圖片的檢查。執行：node --test
const test=require('node:test'),assert=require('node:assert/strict');
const {read,html,GAMES,INFO,CAST}=require('./helper.js'),people=Object.values(CAST);
const slots=[...html.matchAll(/<symbol id="art-([^"]+)"/g)].map(m=>m[1]);
// 動作分解圖沒有暫用圖，名單在人物表的 films；總機飛行的只有結局用
const films=people.flatMap(x=>x.films).map(n=>'anim-'+n),flights=[...html.matchAll(/pic\('(anim-[a-z-]+)'/g)].map(m=>m[1]),all=[...slots,...films,...flights].sort();
// 整格的家具，同一種有好幾款。檔名後面加的字由程式的 LOOK 決定
const {looks,dress}=new Function('part','level','SIZE',html.match(/^const LOOK=.*$/m)[0]+html.match(/^const dress=[\s\S]*?^\};$/m)[0]+'return{looks,dress}')(()=>0,0,12),kinds=slots.filter(n=>n.startsWith('block-')).map(n=>n.slice(6)).sort(),onTable=['pot','fruit','tea','dish'],extra=[...kinds.flatMap(k=>looks(k).filter(Boolean).map(v=>'block-'+k+v)),...onTable.map(k=>'table-'+k)];// 餐桌上的是 prop- 那張換成不鏽鋼
const art=JSON.parse(html.match(/<script id="art" type="application\/json">([\s\S]*?)<\/script>/)[1]);

test('遊戲、交接文件和換圖工具的圖片清單一致',()=>{
  const names=text=>[...new Set(text)].sort();
  const doc=names([...read('docs/美術交接.md').matchAll(/^\| `([a-z-]+?)(?:-\d+)?\.png` \|/gm)].map(m=>m[1]));// 改版的檔名後面有數字
  const py=read('tools/art.py'),tool=names([...[...py.replace(/^(?:BLOCK|STUFF|ACCENT|PAINT) = \{[\s\S]*?^\}/gm,'').matchAll(/^ {4}'([a-z-]+)': +\(/gm)].map(m=>m[1]),'skyline','depot','canteen','garage','guild','summit','portrait',...[...py.match(/^FLY = \{(.*?)\}/m)[1].matchAll(/'([a-z-]+)'/g)].map(m=>m[1]),...[...py.match(/'end-' \+ k: .*? for k in \((.*?)\)/)[1].matchAll(/'([a-z-]+)'/g)].map(m=>'end-'+m[1])]);
  const block=py.match(/^BLOCK = \{([\s\S]*?)^\}/m)[1],styles=text=>[...text.matchAll(/'([a-z-]*)'/g)].map(m=>m[1]),group=block.match(/k: \((.*?)\) for k in \((.*?)\)/);
  const furniture=[...[...block.matchAll(/'([a-z]+)': \((.*?)\)/g)].flatMap(([,k,v])=>styles(v).map(x=>'block-'+k+x)),...styles(group[2]).flatMap(k=>styles(group[1]).map(x=>'block-'+k+x)),...onTable.map(k=>'table-'+k)];
  // 文件的表格一種家具寫一行，其他款寫在表格上面
  assert.deepEqual(doc,all);assert.deepEqual(names([...tool,...furniture]),names([...all,...extra]));
});
test('牆和家具的點綴色一樣',()=>{
  const trim=new Function(html.match(/^const TRIM=.*$/m)[0]+'return TRIM')(),accent=read('tools/art.py').match(/^ACCENT = \{([\s\S]*?)^\}/m)[1];
  for(const [stuff,[main]] of Object.entries(trim))assert.match(accent,new RegExp(`'${stuff}': .*'${main}'`),stuff);
});
test('打卡鐘的機身跟它的光同一個色系',()=>{
  const hue=c=>{const [r,g,b]=[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)),hi=Math.max(r,g,b),d=hi-Math.min(r,g,b);return 60*(hi===r?(g-b)/d+6:hi===g?(b-r)/d+2:(r-g)/d+4)%360};
  const light=html.match(/^const POINTER='.*? fill="(#[0-9a-f]{6})"/m)[1],body=read('tools/art.py').match(/^CLOCK = .*$/m)[0].match(/#[0-9a-f]{6}/g);assert.equal(body.length,3);for(const c of body)assert.ok(Math.abs(hue(c)-hue(light))<12,c);
});
test('放進遊戲的圖都有位置，而且是 WebP',()=>{
  for(const [name,src] of Object.entries(art)){assert.ok(all.includes(name)||extra.includes(name),`沒有 ${name} 的位置`);assert.match(src,/^data:image\/webp;base64,/)}
});
test('遊戲用到的圖都存在',()=>{
  for(const [,name] of html.matchAll(/href="#art-([a-z-]+)"/g))assert.ok(slots.includes(name),`找不到 ${name}`);
  // 結局是用現有的圖拼的
  const ending=[...html.matchAll(/pic\('([a-z-]+)'/g),...html.match(/^const STAFF=(.*);$/m)[1].matchAll(/'([a-z-]+)'/g)].map(m=>m[1]);assert.ok(ending.length>8);
  for(const name of ending)assert.ok(slots.includes(name)||flights.includes(name)&&art[name],`結局找不到 ${name}`);
  const windows=[...html.match(/^  const face=(\[\[.*?\]\]);/m)[1].matchAll(/'([a-z-]+)'/g)].map(m=>m[1]);assert.ok(windows.length>=6);
  for(const name of windows)assert.ok(slots.includes(name),`開場找不到 ${name}`);
});
test('老闆的畫像不是警衛本人，公文和新規定的條文靠左對齊',()=>{
  const unveil=html.match(/^const unveil=[\s\S]*?^const /m)[0];assert.match(unveil,/pic\('portrait'/);assert.equal(unveil.split("pic('guard'").length,2,'警衛只站在旁邊');
  assert.equal((html.match(/row\('[一二三四]、/g)||[]).length,7);assert.ok(!/word\('[一二三四五]、/.test(html),'條列的字不要置中');
});
test('過關圖中間坐的是那一關上場的人，哥布林用 end-win',()=>{
  for(const role of new Set(GAMES.map(G=>G.ROLE)))assert.ok(slots.includes(role==='goblin'?'end-win':'end-win-'+role),`${role} 沒有過關圖的位置`);
  for(const name of slots.filter(n=>n.startsWith('end-win')))assert.ok(art[name],`沒有 ${name} 的圖`);
});
test('警衛用飄的，影子留在地上',()=>{
  assert.deepEqual(people.filter(x=>x.hover).map(x=>x.name),['警衛']);
  const symbol=id=>html.match(new RegExp(`<symbol id="${id}"[\\s\\S]*?</symbol>`))[0];
  assert.match(symbol('shade-guard'),/class="shade"/);assert.doesNotMatch(symbol('art-guard'),/class="shade"/,'影子畫在身上就會跟著飄');
  assert.match(html,/@media\(prefers-reduced-motion:reduce\)\{[^\n]*\.hover\{animation:none\}/);
});
test('每一關過關後都有一句對白，說話的人有圖，也不會太長',()=>{
  INFO.forEach(({name,talk},k)=>{assert.equal(talk?.length,2,`第 ${k+1} 關沒有對白`);const [who,line]=talk;assert.ok(slots.includes(people.find(x=>x.name===who)?.art),`第 ${k+1} 關 ${name}：${who} 沒有圖`);assert.doesNotMatch(line,/[「」]/,`第 ${k+1} 關的對白外面已經有「」，裡面要用『』`);assert.ok(line.length<=22,`第 ${k+1} 關的對白 ${line.length} 個字，太長`)});
  assert.equal(new Set(INFO.map(x=>x.talk[1])).size,INFO.length);
});
test('六章的擺設都是塞滿整格的家具，一種都不漏；餐廳還留著流理台和餐桌',()=>{
  const used=k=>new Set(INFO.slice(k*12,k*12+12).flatMap(x=>Object.values(x.props)).filter(x=>x!=='monitor'));
  for(let k=0;k<6;k++)assert.equal(used(k).size,4,`第 ${k+1} 章有四種擺設`);
  assert.deepEqual(kinds,[0,1,2,3,4,5].flatMap(k=>[...used(k)]).sort());
  // 員工餐廳：單獨一格的牆是餐桌，桌上有小擺設；連在一起的牆至少三成是流理台，四種家具每一關都看得到
  for(let k=24;k<36;k++){const G=GAMES[k],{props}=INFO[k],kind=i=>props[(i/G.W|0)+','+i%G.W],walls=[...Array(G.W*G.H).keys()].filter(i=>G.wall(i)&&!G.PCS.includes(i)),joined=i=>[0,1,2,3].some(d=>{const v=G.side(i,d);return v>=0&&G.wall(v)});
    const row=walls.filter(joined);assert.ok(row.filter(i=>!kind(i)).length>=row.length*.3,`第 ${k+1} 關流理台太少`);assert.equal(new Set(row.map(kind).filter(Boolean)).size,4,`第 ${k+1} 關少了一種家具`);
    for(const i of walls.filter(i=>!joined(i)))assert.ok(kind(i),`第 ${k+1} 關有空的餐桌`)}
});
test('同一種家具有三款，進關時抽；公會越後面越華麗',()=>{
  assert.equal(kinds.length,24);assert.equal(extra.length,44);
  for(const name of [...kinds.map(k=>'block-'+k),...extra])assert.ok(art[name],`沒有 ${name} 的圖`);
  // 只有進關會重畫場景，按重來和退一步都不會換款式
  assert.equal(html.match(/\bscene\(\)/g).length,2);assert.match(html,/^function load\(k\)\{[\s\S]*?scene\(\);[\s\S]*?^\}/m);
  const code=html.match(/^const LOOK=.*$/m)[0]+html.match(/^const dress=[\s\S]*?^\};$/m)[0],at=level=>new Function('part','level','SIZE',code+'return dress()')(k=>k/12|0,level,12);
  // 同一關有三件以上，三款都看得到
  INFO.forEach(({props},k)=>{if((k/12|0)===4)return;const pick=at(k),seen={};for(const n of Object.values(props))if(n!=='monitor')(seen[n]??=[]).push(pick(n));
    for(const [n,list] of Object.entries(seen)){for(const v of list)assert.ok(looks(n).includes(v));if(list.length>=3)assert.equal(new Set(list).size,looks(n).length,`第 ${k+1} 關的 ${n}`)}});
  const plain=k=>{const pick=at(k);return Array.from({length:3000},()=>pick('cup')).filter(v=>v==='').length/3000},share=[48,53,59].map(plain);
  assert.ok(share[0]>.6&&share[0]>share[1]+.1&&share[1]>share[2]+.1&&share[2]<.2,share.join(' '));
});
test('一章一種材質，家具跟牆一樣；家具最多佔牆的六成，才不會亂',()=>{
  const stuff=[...html.match(/^const SIZE=12,CHAPTERS=\[[\s\S]*?^\];/m)[0].matchAll(/stuff:'(\w+)'/g)].map(m=>m[1]),drawn=[...html.match(/^const STUFF=\{[\s\S]*?^\};/m)[0].matchAll(/^  (\w+):\[/gm)].map(m=>m[1]);
  assert.equal(new Set(stuff).size,6);assert.deepEqual([...stuff].sort(),[...drawn].sort());
  // 換圖工具把每種家具換成哪種材質，要跟那一章的牆一樣
  const tool=Object.fromEntries([...read('tools/art.py').match(/^STUFF = \{([\s\S]*?)^\}/m)[1].matchAll(/'(\w+)': +\((.*?)\)/g)].map(m=>[m[1],[...m[2].matchAll(/'(\w+)'/g)].map(x=>x[1]).sort()]));
  stuff.forEach((name,c)=>assert.deepEqual([...new Set(INFO.slice(c*12,c*12+12).flatMap(x=>Object.values(x.props)).filter(x=>x!=='monitor'))].sort(),tool[name],`第 ${c+1} 章`));
  INFO.forEach(({props},k)=>{const G=GAMES[k],walls=[...Array(G.W*G.H).keys()].filter(i=>G.wall(i)&&!G.PCS.includes(i)).length,n=Object.values(props).filter(x=>x!=='monitor').length;assert.ok(n>=4&&n<=walls*.6,`第 ${k+1} 關有 ${walls} 格牆，放了 ${n} 件`)});
});
test('桌面擺設都在牆上；電腦只放在能按、能打的位置，不當擺設',()=>{
  assert.equal(INFO.length,GAMES.length);
  INFO.forEach(({props},k)=>{const G=GAMES[k],pcs=[];
    for(const [at,what] of Object.entries(props)){const [r,c]=at.split(',').map(Number),i=r*G.W+c;assert.ok(G.wall(i),`第 ${k+1} 關 ${at} 不是牆`);if(what==='monitor')pcs.push(i)}
    assert.deepEqual(pcs.sort((a,b)=>a-b),[...G.PCS],`第 ${k+1} 關有不能用的電腦`)});
});
