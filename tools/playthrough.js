// 用真的瀏覽器把整章玩過一遍：鍵盤和點擊各一次，再看 ★、對白、結局、開場、全勤獎、示範和存檔。
// 執行：node tools/playthrough.js [--chapter 3 | --chapter all | --level 37]，沒寫就是最後一章。需要 Playwright。
const {parseArgs}=require('node:util'),B=require('./browser.js'),{SIZE,LEVELS,GAMES,CHAPTERS,save,open,text,follow,pickLevel}=B;
const {values}=parseArgs({options:{chapter:{type:'string'},level:{type:'string'}}}),want=B.wanted(values),fast=LEVELS.map(l=>l.fast);
let bad=0,good=0;const ok=(x,what)=>{if(x)good++;else{bad++;console.log('✗',what)}};
const hidden=(p,q)=>p.locator(q).isHidden(),nth=c=>`第${'一二三四五六'[c]}章`;
const next=async(p,n)=>{const seen=[];for(let j=0;j<n;j++){seen.push(await text(p,'#finT'));if(j<n-1)await p.click('#finGo')}return seen};// 翻完結局的 n 張
// 按住不放：瀏覽器會一直送 repeat 的按鍵
const held=async(p,key)=>{await p.evaluate(key=>document.dispatchEvent(new KeyboardEvent('keydown',{key,repeat:true,bubbles:true})),key);await p.waitForTimeout(90)};
// 問一次「下一步」，等算好再按；已經過關就回傳 false。背景運算用真的
const askStep=async p=>{
  for(;;){if(!await hidden(p,'#over'))return false;await p.evaluate(()=>document.querySelector('#hint').click());if(await p.locator('#help').isVisible())break;await p.waitForTimeout(100)}
  await p.waitForFunction(()=>!document.querySelector('#one').disabled,null,{timeout:20000});await p.click('#one');await p.waitForTimeout(80);return true};

(async()=>{
  const browser=await B.chromium.launch(),jobs=[],problems=[],start=o=>open(browser,{problems,...o}),chapters=[...new Set(want.map(k=>k/SIZE|0))];
  // 每一關照示範玩：都要有 ★ 和對白
  for(const keys of [true,false])for(let j=0;j<want.length;j+=3)jobs.push(async()=>{
    const p=await start({store:save({at:want[j]})});
    for(const k of want.slice(j,j+3)){await pickLevel(p,k);await follow(p,k,keys);
      const what=`第 ${k+1} 關，${keys?'用鍵盤':'用點的'}`;ok(/★/.test(await text(p,'#ot')),what+'：沒有 ★');ok(/：「.+」/.test(await text(p,'#talk')),what+'：沒有對白');
      ok(await text(p,'#oa')===((k+1)%SIZE?'下一關':'看結局')+'再玩一次',what+'：按鈕是 '+await text(p,'#oa'));
      if((k+1)%SIZE){await p.click('#on');ok((await text(p,'#oh')).includes(`第 ${k+1} 關`)&&await hidden(p,'#over'),what+'：下一關沒有過去')}else await p.click('#oz')}
    await p.context().close()});
  if(!values.level)for(const c of chapters){
    const first=c*SIZE,last=first+SIZE-1,before=fast.map((f,k)=>k<last?f+1:0);
    jobs.push(async()=>{// 看完結局 → 下一章的開場 → 第一關；重新整理還在那一關，開場不再出現
      const p=await start({store:save({best:before,seen:c+1,at:last})});await follow(p,last);await p.click('#oe');await next(p,4);
      const go=await text(p,'#finGo');ok(go===(c+1<CHAPTERS?'去'+nth(c+1):'回到遊戲'),`${nth(c)}結局最後的按鈕是 ${go}`);await p.click('#finGo');
      if(c+1<CHAPTERS){ok(await p.locator('#fin').isVisible(),nth(c+1)+'沒有開場');await p.click('#finGo');await p.reload();await p.waitForTimeout(200);
        ok(await hidden(p,'#fin'),nth(c+1)+'的開場又出現一次');ok((await text(p,'#side .levels [aria-pressed=true]')).startsWith(last+2+' '),'重新整理以後換了關')}
      else ok(await hidden(p,'#fin'),'看完最後一章沒有回到遊戲');await p.context().close()});
    jobs.push(async()=>{// 差最後一顆 ★ → 領全勤獎 → 出勤表停在這一章
      const p=await start({store:save({best:fast.map((f,k)=>k===first?f+1:f),at:first}),screen:{viewport:{width:390,height:664}}});await follow(p,first);
      ok(await text(p,'#oa')==='領全勤獎再玩一次',`${nth(c)}最後一顆 ★：${await text(p,'#oa')}`);await p.click('#oe');await next(p,4);await p.click('#finNo');
      ok(/全勤獎是你的了/.test(await text(p,'#goal'))&&(await text(p,'#menu .chap b')).startsWith(nth(c)),nth(c)+'領獎後的出勤表不對');await p.context().close()});
    jobs.push(async()=>{// 全程「只看下一步」：過得了，但沒有 ★
      const p=await start({store:save({at:last})});for(let n=0;n<3;n++)await p.click('#hint');
      while(await askStep(p)){if(/按「結束回合」/.test(await text(p,'#line'))){await p.click('#end');await p.waitForTimeout(80)}}
      await p.waitForSelector('#over:not([hidden])');ok(!/★/.test(await text(p,'#ot'))&&/不算 ★/.test(await text(p,'#ob')),`第 ${last+1} 關只看下一步：${await text(p,'#ot')}${await text(p,'#ob')}`);await p.context().close()});
    jobs.push(async()=>{// 完整示範不算過關；一直結束回合會輸，也找得到還有救的那一步
      const p=await start({store:save({at:first})});for(let n=0;n<4;n++)await p.click('#hint');await p.click('#full');await p.waitForSelector('#over:not([hidden])',{timeout:30000});
      ok(/換我玩/.test(await text(p,'#oa'))&&/ 0\//.test((await text(p,'#starBtn')).replace('★','★ ').replace(/\s+/g,' ')),nth(c)+'的示範算成過關了');await p.click('#oz');
      for(let n=0;n<16&&await hidden(p,'#over');n++){await p.evaluate(()=>document.querySelector('#end').click());await p.waitForTimeout(500)}
      await p.waitForFunction(()=>{const b=document.querySelector('#or');return !b||!b.disabled},null,{timeout:15000});const back=p.locator('#or');
      if(await back.count()){await back.click();ok(await hidden(p,'#over')&&/還有救/.test(await text(p,'#line')),nth(c)+'退不回還有救的時候')}
      else{await p.click('#ou');ok(await hidden(p,'#over'),nth(c)+'輸了不能退一步')}await p.context().close()});
  }
  // 按住 E 只結束一回合
  jobs.push(async()=>{
    const p=await start({store:save({at:want[0]})});await p.keyboard.press('e');for(let n=0;n<6;n++){await p.waitForTimeout(200);await held(p,'e')}
    await p.waitForTimeout(600);await p.keyboard.press('z');await p.waitForTimeout(100);ok(await p.locator('#undo').isDisabled(),'按住 E 連續結束了好幾回合');await p.context().close()});
  // 按住方向鍵只會走路：不會推東西，也不會按電腦、打電話
  for(const [what,used] of [['推東西',(a,b)=>b.push>a.push],['按電腦',(a,b)=>b.rung&&!a.rung]]){
    let spot;for(const k of want){const G=GAMES[k];let s=G.start(),keys=[];out:for(const turn of LEVELS[k].demo){for(const [i,d] of turn){const n=G.step(s,i,d);if(d<4&&used(s,n)){spot={k,i,d,keys};break out}if(d>3||n.bag<s.bag)break out;keys.push(String(i+1),B.ARROWS[d]);s=n}s=G.endTurn(s).s;keys.push('e')}if(spot)break}
    if(spot)jobs.push(async()=>{
      const {k,i,d,keys}=spot,p=await start({store:save({at:k})}),dots=()=>p.innerHTML('#d'+i);for(const key of keys){await p.keyboard.press(key);await p.waitForTimeout(key==='e'?200:90)}
      await p.keyboard.press(String(i+1));const was=await dots();await held(p,B.ARROWS[d]);ok(await dots()===was,`第 ${k+1} 關按住方向鍵就${what}了`);
      await p.keyboard.press(B.ARROWS[d]);await p.waitForTimeout(90);ok(await dots()!==was,`第 ${k+1} 關放開再按，沒有${what}`);await p.context().close()})}
  // 警衛的方向鍵要按兩次才穿牆，中間按了別的方向就重新問；穿過就不能再穿，退一步會還給他
  const guard=want.find(k=>GAMES[k].GHOST&&LEVELS[k].demo.some(t=>t.some(([i,d])=>i===1&&d<4)));
  if(guard!==undefined)jobs.push(async()=>{
    const G=GAMES[guard],p=await start({store:save({at:guard})});let s=G.start(),wall;
    out:for(const turn of LEVELS[guard].demo){for(const [i,d] of turn){const n=G.step(s,i,d);if(n.bag<s.bag){wall=d;break out}await p.keyboard.press(String(i+1));await p.keyboard.press(B.ARROWS[d]);await p.waitForTimeout(90);s=n}s=G.endTurn(s).s;await p.keyboard.press('e');await p.waitForTimeout(150)}
    const press=async key=>{await p.keyboard.press(key);await p.waitForTimeout(90);return text(p,'#line')},other=B.ARROWS[[0,1,2,3].find(d=>d!==wall&&!G.step(s,1,d))??(wall+2)%4];
    await press('2');ok(/再按一次/.test(await press(B.ARROWS[wall])),'第一次往牆按，沒有先問');await press(other);if(await p.locator('#undo').isEnabled()&&!/再按一次/.test(await text(p,'#line'))&&G.step(s,1,B.ARROWS.indexOf(other)))await press('z');
    await press('2');ok(/再按一次/.test(await press(B.ARROWS[wall])),'按了別的方向以後，沒有重新問');ok(/從牆裡穿/.test(await press(B.ARROWS[wall])),'第二次沒有穿過去');
    await press('z');await press('2');ok(/再按一次/.test(await press(B.ARROWS[wall])),'退一步以後，沒有還給他');
    for(let n=0;n<4;n++)await held(p,B.ARROWS[wall]);ok(/再按一次/.test(await text(p,'#line')),'按住不放就穿牆了');ok(/從牆裡穿/.test(await press(B.ARROWS[wall])),'按住以後放開，再按一次沒有穿過去');await p.context().close()});
  jobs.push(async()=>{// 瀏覽器不給存檔：照樣能玩，關掉以前還記得
    const p=await start(),q=await p.context().newPage();q.on('pageerror',e=>problems.push('不給存檔時程式出錯：'+e.message));
    await q.addInitScript(()=>Object.defineProperty(window,'localStorage',{get(){throw new Error('不給存')}}));await q.goto('file://'+B.GAME);await q.waitForTimeout(300);if(await q.locator('#fin').isVisible())await q.click('#finGo');
    await follow(q,0);ok((await text(q,'#starBtn')).startsWith('★ 1/'),'不給存檔時，★ 沒有記住');await p.context().close()});
  await B.pool(jobs,4,async f=>{try{await f()}catch(e){bad++;console.log('✗ 檢查中斷：',e.message.split('\n').slice(0,3).join(' '))}});
  for(const e of new Set(problems)){bad++;console.log('✗',e)}
  console.log(`第 ${want[0]+1}～${want.at(-1)+1} 關：`+(bad?`有 ${bad} 個問題`:`${good} 項都正常`));await browser.close();process.exitCode=bad?1:0;
})();
