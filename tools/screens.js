// 版面檢查：20 種手機、平板和電腦螢幕，看有沒有出現捲軸、文字放不下、東西疊在一起。
// 執行：node tools/screens.js [--chapter 3 | --chapter all | --level 37] [--shots 資料夾]，沒寫就是最後一章。需要 Playwright，也要連得到網路字型。
// 每一關都看：剛開始、三個提示、怎麼玩、過關的打卡單（沒有插圖和有插圖都看）；每一章再看：開場、選關、出勤表、輸了、兩種結局、領獎。
const path=require('node:path'),fs=require('node:fs'),{parseArgs}=require('node:util'),B=require('./browser.js'),{SIZE,LEVELS,GAMES,save,open,text,pickLevel}=B;
const {values}=parseArgs({options:{chapter:{type:'string'},level:{type:'string'},shots:{type:'string'}}}),want=B.wanted(values),chapters=[...new Set(want.map(k=>k/SIZE|0))],fast=LEVELS.map(l=>l.fast);
const SCREENS=[['小手機',320,568],['iPhone SE',375,553],['Android',360,640],['iPhone 13',390,664],['大手機',430,740],['長手機',390,844],['橫手機',664,340],['橫手機大',844,390],['平板直',768,954],['平板橫',1024,698],['筆電小',1280,640],
  ['筆電',1366,650],['桌機',1440,780],['桌機大',1920,950],['半個視窗',700,900],['方視窗',900,860],['中手機',390,700],['中手機2',412,732],['中手機3',360,720],['中手機4',375,667]];
// 電腦版容易擠到的寬度，只看關卡按鈕和捲軸
const WIDTHS=[[901,640],[940,680],[980,640],[1000,700],[1024,600],[1024,562],[1280,570],[1366,610],[1366,628],[1024,768],[1060,660],[1100,650],[1140,700],[1180,680],[1181,680],[1200,640],[1280,600],[1366,768],[1536,730],[1600,800]];

// 在頁面裡找版面問題，回傳一串說明
function faults(){
  const page=document.scrollingElement,out=[],$=q=>document.querySelector(q),name=e=>e.id||e.className||e.textContent.slice(0,6);
  if(page.scrollHeight>innerHeight)out.push('直捲'+(page.scrollHeight-innerHeight));if(page.scrollWidth>innerWidth)out.push('橫捲'+(page.scrollWidth-innerWidth));
  // 內容比框框大
  for(const e of document.querySelectorAll('dialog[open],#over:not([hidden]),#say,#crew,#crew button,#acts button,#head button,h1,#next,.levels button,#finT,#goal,.pair button,#oa button,#ot,#ob,#talk,#os')){
    if(!e.offsetWidth)continue;const tall=e.scrollHeight-e.clientHeight,wide=e.scrollWidth-e.clientWidth;
    if(tall>1&&e.id!=='next')out.push(`${name(e)} 高出${tall}`);if(wide>(e.querySelector('.star')?5:1))out.push(`${name(e)} 寬出${wide}`);
  }
  if($('#line').getBoundingClientRect().height>$('#say').getBoundingClientRect().height-2)out.push('說明放不下');
  // 幾個大區塊要在畫面裡，也不能互相疊到
  const box=e=>e.getBoundingClientRect(),parts=['stage','say','crew','acts','head'].map(id=>[id,box($('#'+id))]);
  for(const [id,r] of [...parts,['end',box($('#end'))]])if(r.bottom>innerHeight+.5||r.right>innerWidth+.5||r.left<-.5||r.top<-.5)out.push(id+' 超出畫面');
  parts.forEach(([a,x],i)=>parts.slice(i+1).forEach(([b,y])=>{if(x.left<y.right-1&&y.left<x.right-1&&x.top<y.bottom-1&&y.top<x.bottom-1)out.push(`${a} 和 ${b} 重疊`)}));
  const pic=$('#finPic');if($('#fin').open){const p=box(pic),d=box($('#fin'));if(p.bottom>d.bottom||p.right>d.right)out.push('插圖超出視窗')}
  return out;
}
// 每一關只差最後一步就過關的局面。多推幾次，才會出現最長的挑戰文字
const nearly=k=>{const G=GAMES[k],{demo}=LEVELS[k];let s=G.start();demo.forEach((turn,n)=>{const end=n===demo.length-1;for(const [i,d] of end?turn.slice(0,-1):turn)s=G.step(s,i,d);if(!end)s=G.endTurn(s).s});return{...s,push:s.push+3}};
const finish=async(p,k)=>{const [i,d]=LEVELS[k].demo.at(-1).at(-1);for(let n=0;n<12&&await p.locator('#over').isHidden();n++){await p.keyboard.press(String(i+1));await p.waitForTimeout(60);await p.keyboard.press(B.ARROWS[d]);await p.waitForSelector('#over:not([hidden])',{timeout:900}).catch(()=>0)}};

async function screen(browser,[name,width,height]){
  const found=[],problems=[],phone=width<800,size={viewport:{width,height},hasTouch:phone,isMobile:phone,deviceScaleFactor:values.shots?2:1};
  const start=o=>open(browser,{problems,screen:size,...o}),look=async(p,what)=>{const f=await p.evaluate(faults);if(f.length)found.push(`${what}：${f.join('、')}`);if(values.shots)await p.screenshot({path:path.join(values.shots,`${name}-${what}.png`)})};
  let p=await start({store:save({at:want[0]})}),least=Infinity;if(!await p.evaluate(()=>document.fonts.check('16px Huninn')))found.push('網路字型沒有載入，結果不準');
  for(const k of want){
    const at=`第 ${k+1} 關`;await pickLevel(p,k);await look(p,at);await p.click('#helpBtn');await look(p,at+'怎麼玩');await p.click('#how .close');
    for(let n=1;n<=3;n++){await p.click('#hint');await look(p,at+'提示'+n)}
  }
  const board=await p.evaluate(()=>Math.round(document.querySelector('#board').getBoundingClientRect().width/9));
  for(let n=0;n<16&&await p.locator('#over').isHidden();n++){await p.evaluate(()=>document.querySelector('#end').click());await p.waitForTimeout(500)}await look(p,'輸了');await p.context().close();
  // 過關的打卡單。插圖還沒畫，先用一塊顏色代替
  for(const k of want){
    const s=nearly(k);p=await start({store:save({at:k}),hot:{v:4,level:k,s,past:[s]}});await finish(p,k);const at=`第 ${k+1} 關打卡單`;
    if(await p.locator('#over').isHidden())found.push(at+'：沒有過關');else{await look(p,at);await p.evaluate(()=>document.querySelector('#pic').innerHTML='<svg viewBox="0 0 300 200"><rect width="300" height="200" fill="#7ac"/></svg>');await look(p,at+'有插圖');least=Math.min(least,await p.evaluate(()=>document.querySelector('#pic svg').getBoundingClientRect().height||Infinity))}
    await p.context().close();
  }
  for(const c of chapters){
    const first=c*SIZE,at=`第 ${c+1} 章`,ending=async what=>{for(let n=1;n<=4;n++){await look(p,at+what+n);if(n<4)await p.click('#finGo')}};
    p=await start({store:save({seen:c,at:first})});if(await p.locator('#fin').isHidden())found.push(at+'沒有開場');else await look(p,at+'開場');await p.context().close();
    // 一種只拿到幾顆 ★，一種差最後一顆就全勤
    for(const all of [false,true]){
      const s=nearly(first);p=await start({store:save({best:fast.map((f,k)=>all?k===first?f+1:f:f+k%3),at:first}),hot:{v:4,level:first,s,past:[s]}});
      const menu=await p.locator('#menuBtn').isVisible()?'#menuBtn':'#starBtn';await p.click(menu);await look(p,at+'出勤表');
      if(!all){await p.click('#finBtn');await ending('結局');await p.context().close();continue}
      await p.click('#menu > .pair .close');await finish(p,first);await look(p,at+'最後一顆');
      if(await p.locator('#oe').count()){await p.click('#oe');await ending('全勤')}else found.push(at+'：沒有領獎的按鈕');await p.context().close();
    }
  }
  found.push(...new Set(problems));console.log(found.length?'✗':'✓',name,`${width}×${height}`,`一格 ${board}`,least<Infinity?`插圖最矮 ${Math.round(least)}`:"不放插圖",found.slice(0,6).join(' ｜ '));return found.length;
}
async function desktop(browser,[width,height]){
  const p=await open(browser,{store:save({best:fast.map(f=>f+1),at:want[0]}),screen:{viewport:{width,height}}}),f=[];for(const k of [want[0],0]){await pickLevel(p,k);f.push(...await p.evaluate(faults))}
  await p.context().close();if(f.length)console.log('✗',`${width}×${height}`,f.join('、'));return f.length;
}
(async()=>{
  if(values.shots)fs.mkdirSync(values.shots,{recursive:true});
  const browser=await B.chromium.launch();let bad=0;
  const add=n=>{bad+=n};// 不要寫 bad+=await：同時跑的時候會互相蓋掉，少算問題
  await B.pool([...SCREENS],6,async s=>add(await screen(browser,s)));await B.pool([...WIDTHS],6,async s=>add(await desktop(browser,s)));
  console.log(`第 ${want[0]+1}～${want.at(-1)+1} 關：`+(bad?`有 ${bad} 個版面問題`:`${SCREENS.length} 種螢幕和 ${WIDTHS.length} 種電腦寬度都沒問題`));await browser.close();process.exitCode=bad?1:0;
})();
