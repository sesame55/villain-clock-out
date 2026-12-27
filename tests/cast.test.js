// 人物資料的檢查：加了新角色、新的停下來的原因或新的目標，漏寫哪一樣會在這裡說出來。執行：node --test
const test=require('node:test'),assert=require('node:assert/strict');
const {html,code,GAMES,CAST,table}=require('./helper.js'),{loadNames}=require('../tools/simulate.js');
const has=art=>html.includes(`<symbol id="art-${art}"`),STOPS=table('STOPS'),AIMS=table('AIMS'),EVENTS=table('EVENTS');
// 規則裡的第二位員工：地圖字母 → 代號
const ROLES=new Function('return '+code.match(/\[MARK,ROLE\]=Object\.entries\((\{.*?\})\)/)[1])(),how=html.match(/<dialog id="how"[\s\S]*?<\/dialog>/)[0];
const found=re=>new Set([...code.matchAll(re)].map(m=>m[1]));

for(const id of ['golem','imp',...Object.values(ROLES)])test(`${CAST[id]?.name??id}：人物表的資料和圖都齊全`,()=>{
  const x=CAST[id];assert.ok(x,`人物表沒有 ${id}`);
  assert.equal(x.lines?.length,3,'口頭禪要三句');assert.ok(x.bye.startsWith(x.name),'上車的旁白要用他的名字開頭');assert.ok(x.films.includes(id+'-walk'),'films 要有走路');
  assert.ok(has(x.art),`沒有 ${x.art} 的暫用圖`);assert.ok(has('end-'+id),`沒有 end-${id} 的位置`);assert.equal(x.box.length,3);assert.ok(x.pace>0);
  for(const line of [x.asleep,x.squeeze,x.ghost,x.call,x.drop?.said])if(line)assert.ok(line.startsWith(x.name),line);
});
test('每位第二位員工的本事，「怎麼玩」裡都有說明',()=>{
  const needs=[...how.matchAll(/data-need="([^"]*)"/g)].map(m=>m[1]);
  for(const [mark,id] of Object.entries(ROLES))assert.ok(needs.some(x=>x.includes(mark==='B'?'*':mark)),`沒有 ${CAST[id].name} 的說明`);
});
// 照網頁的規則，算出這一關的「怎麼玩」會顯示哪幾條
const shown=G=>{
  const has=[...G.MAP.join('')+(G.PAPERS&&G.ROLE==='goblin'?'*':'')+(G.PCS.length&&!G.CALLS?'m':'')],any=x=>!!x&&[...x.replaceAll('&gt;','>').replaceAll('&lt;','<')].some(c=>has.includes(c));
  const lines=[],off=[];
  for(const [,end,tag,attr,words] of how.match(/<ul>([\s\S]*?)<\/ul>/)[1].matchAll(/<(\/?)(li|span)([^>]*)>|([^<]+)/g)){
    if(words!==undefined){if(off.length&&!off.includes(true))lines[lines.length-1]+=words;continue}
    if(end){off.pop();continue}
    const get=k=>attr.match(new RegExp(`data-${k}="([^"]*)"`))?.[1],need=get('need');off.push(need!==undefined&&(!any(need)||any(get('not'))));if(tag==='li'&&!off[0])lines.push('');
  }
  return lines};
test('「怎麼玩」每一條都看得懂：不會是空的，也不會沒說是誰就要停',()=>{
  GAMES.forEach((G,k)=>{const lines=shown(G),at=`第 ${k+1} 關`;assert.ok(lines.length>=5,at);
    for(const line of lines){assert.ok(line.trim(),at+'有一條是空的');assert.doesNotMatch(line,/(^|。)(要|會)?停/,at+'：'+line)}
    if(G.SPLIT)assert.equal(lines.filter(x=>x.includes('弓箭手')).length,1,at+'弓箭手要剛好說明一次')});
  assert.ok(shown(GAMES[20]).some(x=>x.includes('停三回合')),'第 21 關有魔王，要說明打王');
});
test('有本事的人，要說的話也寫了',()=>{
  const say={bat:'call',slime:'squeeze',guard:'ghost',cleaner:'asleep',chef:'drop',goblin:'drop'};
  for(const id of Object.values(ROLES))assert.ok(CAST[id][say[id]],`${id} 少了 ${say[id]??'說明（先在這個測試加一列）'}`);
});
test('分頭行動的冒險者點得到介紹，圖也有',()=>{for(const id of ['heroes','knight','mage','archer']){assert.ok(has(CAST[id].art));assert.equal(typeof CAST[id].about,id==='heroes'?'undefined':'function')}});
test('冒險者停下來的原因、目標、遇到的事，畫面都知道怎麼說',()=>{
  const why=found(/halt\('(\w+)'/g),aim=found(/r\.aim='(\w+)'/g);assert.ok(why.size>=5&&aim.size>=2);
  for(const w of why)assert.ok(STOPS[w]?.tag&&STOPS[w].wait,`STOPS 沒有 ${w}`);
  // home 是冒險者下班了，人不在棋盤上，另外有自己的說法
  for(const w of [...aim,'chest','boss'])if(w!=='home')assert.ok(AIMS[w]&&has(AIMS[w].art)&&AIMS[w].next&&AIMS[w].cry,`AIMS 沒有 ${w}`);
  // done 是打完王，另外有自己的說法
  for(const [,w] of code.matchAll(/r\.(\w+)=true/g))if(!['rest','done'].includes(w))assert.ok(EVENTS[w],`EVENTS 沒有 ${w}`);
});
test('模擬程式的表頭會寫對名字',()=>{const names=loadNames();for(const G of GAMES)assert.equal(names(G)[1],CAST[G.ROLE].name)});
