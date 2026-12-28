// 瀏覽器檢查共用的工具：開遊戲、換關、照示範玩一關。給 screens.js、playthrough.js 和 compare.js 用。
// 需要 Playwright（npm i playwright）。遊戲本身和 node --test 都不需要。
const path=require('node:path'),{chromium}=require('playwright'),{loadRules}=require('./simulate.js');
const GAME=path.join(__dirname,'..','index.html'),SIZE=12;
const {LEVELS,GAMES}=loadRules(),CHAPTERS=LEVELS.length/SIZE;
// 存檔的名字，要跟 index.html 的 bestKey、introKey 一樣
const bestKey=k=>'g38best2'+(k?'-'+(k+1):''),introKey=c=>'g38intro'+(c?'-'+(c+1):'');
const ARROWS=['ArrowUp','ArrowRight','ArrowDown','ArrowLeft'];

// 存檔內容：best 是每一關的最佳回合（0 是還沒過關），seen 是看過前幾章的開場，at 是上次玩到第幾關（從 0 算）
const save=({best=[],seen=CHAPTERS,at=0}={})=>Object.fromEntries([...best.map((v,k)=>[bestKey(k),v]).filter(x=>x[1]),...Array.from({length:seen},(_,c)=>[introKey(c),1]),['g38at',at]]);
// 網路字型只下載一次，之後每一頁都用同一份，開頁才快
const fonts=new Map();
async function cached(route){
  const url=route.request().url();if(!fonts.has(url))fonts.set(url,route.fetch().then(async r=>({status:r.status(),headers:r.headers(),body:await r.body()})));
  try{await route.fulfill(await fonts.get(url))}catch{fonts.delete(url);await route.abort().catch(()=>0)}
}
// 開一頁遊戲。screen 是 Playwright 的視窗設定，hot 是直接從某個局面開始。problems 會收集程式錯誤
async function open(browser,{store={},screen={},hot,file=GAME,problems=[]}={}){
  const context=await browser.newContext({viewport:{width:1280,height:640},reducedMotion:'reduce',...screen}),p=await context.newPage();
  p.setDefaultTimeout(10000);await context.route(/fonts\.(googleapis|gstatic)\.com/,cached);p.on('pageerror',e=>problems.push('程式出錯：'+e.message));
  // 先開一個同樣是 file:// 的檔案放存檔，再開遊戲。不能用 addInitScript 放：它太早執行，偶爾會看不到已經有的存檔，重新整理時又放一次
  await p.goto('file://'+__filename);await p.evaluate(store=>{for(const k in store)localStorage.setItem(k,store[k])},store);
  if(hot)await p.addInitScript(hot=>{window.claude={hot:{data:hot}}},hot);
  await p.goto('file://'+path.resolve(file));await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(150);return p;
}
// 照手機或電腦的版面選關。第一次進新章節會播開場，除非 keep，不然就跳過
async function pickLevel(p,k,keep){
  const phone=await p.locator('#menuBtn').isVisible(),box=phone?'#menu':'#side';if(phone&&!await p.locator('#menu').isVisible())await p.click('#menuBtn');
  for(let n=0;n<CHAPTERS&&!await p.locator(`${box} .levels [data-k="${k}"]`).count();n++){const c=await p.evaluate(b=>+document.querySelector(b+' .levels [data-k]').dataset.k,box);await p.click(`${box} .chap [data-d="${k>c?1:-1}"]`)}
  await p.click(`${box} .levels [data-k="${k}"]`);if(!keep&&await p.locator('#fin').isVisible())await p.click('#finGo');
}
const text=(p,q)=>p.textContent(q);
// 等這一步動完再按下一個鍵。只等固定的時間不夠：電腦忙的時候動得慢，太早按，遊戲不會理
const still=async(p,ms=80)=>{await p.waitForTimeout(ms);await p.waitForFunction(()=>!document.querySelector('#end').disabled||!document.querySelector('#over').hidden)};
const cell=(p,i)=>p.locator(`#hits [data-c="${i}"]`).dispatchEvent('click');
// 照示範玩一關，keys 用鍵盤，不然就用點的。玩完會停在打卡單
async function follow(p,k,keys=true){
  const G=GAMES[k];let s=G.start();
  for(const turn of LEVELS[k].demo){
    for(const [i,d] of turn){
      const from=s.e[i],n=G.step(s,i,d),ghost=G.GHOST&&n.bag<s.bag;
      if(keys){
        await p.keyboard.press(String(i+1));
        if(d===G.DROP)await p.keyboard.press('2');else if(d>=G.CALL)await p.keyboard.press(String(4+d-G.CALL));else{await p.keyboard.press(ARROWS[d]);if(ghost){await still(p);await p.keyboard.press(ARROWS[d])}}
      }else{
        await p.locator('#w'+i).click();
        if(d===G.DROP)await p.locator('#w1').click();else await cell(p,d>=G.CALL?G.PCS[d-G.CALL]:ghost?G.through(from,d):G.pass(i,from,d)<0?G.side(from,d):G.pass(i,from,d));
      }
      s=n;await still(p);
    }
    if(!s.over){s=G.endTurn(s).s;if(keys)await p.keyboard.press('e');else await p.click('#end');await still(p,130)}
  }
  await p.waitForSelector('#over:not([hidden])');
}
// 同時跑 n 個工作，一個做完接下一個
const pool=(list,n,f)=>Promise.all(Array.from({length:n},async()=>{while(list.length)await f(list.shift())}));
// --chapter 3、--chapter all、--level 37：要檢查哪幾關。沒寫就是最後一章
function wanted({chapter,level}){
  if(level)return[+level-1];const all=LEVELS.map((_,k)=>k);if(chapter==='all')return all;
  const c=(chapter?+chapter:CHAPTERS)-1;return all.slice(c*SIZE,c*SIZE+SIZE);
}
module.exports={still,chromium,GAME,SIZE,LEVELS,GAMES,CHAPTERS,bestKey,introKey,ARROWS,save,open,pickLevel,text,cell,follow,pool,wanted};
