// 整理程式時用：確認改寫前後，畫面上的每一步都一模一樣。
// 執行：git show HEAD:index.html > /tmp/old.html，再 node tools/compare.js /tmp/old.html [新的.html] [--level 3] [--seeds 2] [--cover]
// 需要 Playwright。
//
// 作法：兩個版本各開一頁，換上假的時鐘和假的背景運算，讓每次結果都固定。
// 每一關先照示範玩完，再用固定的亂數亂點、亂按；畫面一有變化就把整頁內容記成一個數字。
// 兩邊的紀錄要完全相同。最後再比開場、結局、出勤表，還有截圖。
// 加上 --cover 會列出整個過程都沒跑到的畫面程式，那些地方等於沒有檢查。
const path=require('node:path'),fs=require('node:fs'),os=require('node:os'),{parseArgs}=require('node:util'),{chromium,GAME,CHAPTERS,save}=require('./browser.js'),{loadRules}=require('./simulate.js');
const {values:v,positionals}=parseArgs({allowPositionals:true,options:{level:{type:'string'},seeds:{type:'string',default:'2'},cover:{type:'boolean'}}});
const [OLD,NEW=GAME]=positionals;
if(!OLD){console.error('要給舊的 index.html，例如：git show HEAD:index.html > /tmp/old.html');process.exit(1)}

// 在遊戲載入前放進頁面：假時鐘、假的背景運算、記錄畫面的工具
function rig(){
  const channel=new MessageChannel(),waiting=[];channel.port1.onmessage=()=>waiting.shift()();
  const flush=()=>new Promise(r=>{waiting.push(r);channel.port2.postMessage(0)});
  let now=0,last=0,calls=0;const timers=new Map();
  const add=(fn,ms=0,every)=>{timers.set(++last,{at:now+Math.max(1,ms),fn,every:every?Math.max(1,ms):0});return last};
  window.setTimeout=(fn,ms)=>add(fn,ms);window.setInterval=(fn,ms)=>add(fn,ms,true);window.clearTimeout=window.clearInterval=id=>timers.delete(id);
  Date.now=()=>1e12+now+calls++*6;// 求解的時限改成看算了幾次，才不會受電腦快慢影響
  if(location.hash==='#nowork')window.Worker=class{constructor(){throw new Error('不給用')}};
  else{
    window.Blob=class{constructor(parts){this.code=parts.join('')}};URL.createObjectURL=b=>b.code;
    window.Worker=class{constructor(code){const run=new Function('postMessage','let onmessage;'+code+';return data=>onmessage({data})')(data=>add(()=>this.onmessage({data}),90));this.postMessage=d=>{const x=structuredClone(d);add(()=>run(x),10)}}};
  }
  // 整頁內容（不含程式和圖片定義）加上焦點在哪裡
  // 藏起來的東西什麼時候失去焦點，要看瀏覽器何時重畫，所以只記看得到的
  const focus=()=>{const e=document.activeElement;return e&&e!==document.body&&e.getClientRects().length?e.id||e.className:''};
  const page=()=>[...document.body.children].filter(e=>!['SCRIPT','STYLE'].includes(e.tagName)&&!e.querySelector('symbol')).map(e=>e.outerHTML).join('\n')+'\n焦點 '+focus();
  const hash=t=>{let a=5381,b=52711;for(let i=0;i<t.length;i++){const c=t.charCodeAt(i);a=Math.imul(a,33)^c;b=Math.imul(b,31)+c|0}return(a>>>0).toString(36)+(b>>>0).toString(36)};
  const T=window.T={log:[],keep:-1,kept:'',flush};const changed=new Set();
  // 每做一件事就記整頁；中間的動作只記變動的那幾塊，比較快
  T.snap=(what,whole)=>{if(!whole&&!changed.size)return;const t=whole?page():[...changed].map(e=>e.outerHTML??e.data).join('\n');changed.clear();if(T.log.length===T.keep)T.kept=t;T.log.push([what,hash(t)])};
  T.ready=()=>{new MutationObserver(l=>l.forEach(m=>changed.add(m.target))).observe(document.body,{subtree:true,childList:true,attributes:true,characterData:true})};
  T.tick=async(ms,what)=>{const end=now+ms;for(;;){let id=0,t;for(const [k,x] of timers)if(x.at<=end&&(!t||x.at<t.at)){id=k;t=x}if(!t)break;now=t.at;if(t.every)t.at+=t.every;else timers.delete(id);calls=0;t.fn();await flush();T.snap(what)}now=end};
  T.key=k=>document.dispatchEvent(new KeyboardEvent('keydown',{key:k,bubbles:true,cancelable:true}));
  T.tap=e=>e?.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true}));
  T.do=async(what,ms,f)=>{f();await flush();T.snap(what,true);await T.tick(ms,what)};
}
// 照示範玩一關
async function follow(k){
  const T=window.T,K=['ArrowUp','ArrowRight','ArrowDown','ArrowLeft'],{demo}=LEVELS[k],G=GAMES[k];let s=G.start();
  for(const turn of demo){for(const [i,d] of turn){const n=G.step(s,i,d),wall=G.GHOST&&n.bag<s.bag;s=n;await T.do('選人',0,()=>T.key(String(i+1)));
      if(d===4)await T.do('放東西',1500,()=>T.key('2'));else if(d>4)await T.do('打電話',1500,()=>T.key(String(d-1)));else for(let j=0;j<(wall?2:1);j++)await T.do('走路',1500,()=>T.key(K[d]))}
    if(!s.over){s=G.endTurn(s).s;await T.do('結束回合',3000,()=>T.key('e'))}}
  await T.tick(3000,'結算');
}
// 全程按「只看下一步」玩到過關，再到下一關或看結局
async function guided(k){
  const T=window.T,$=q=>document.querySelector(q);let n=0;for(let j=0;j<3;j++)await T.do('提示',100,()=>$('#hint').click());
  while($('#over').hidden&&n++<60){await T.do('問下一步',400,()=>$('#hint').click());if(!$('#help').open||$('#one').hidden||$('#one').disabled)break;await T.do('只看下一步',3500,()=>$('#one').click());if(/按「結束回合」/.test($('#line').textContent))await T.do('結束回合',3000,()=>T.key('e'))}
  await T.tick(3000,'結算');const b=$('#on')||$('#oe');if(b){await T.do('結算 '+b.textContent,500,()=>b.click());for(let j=0;j<6&&$('#fin').open;j++)await T.do('翻頁',500,()=>$('#finGo').click())}
}
// 亂點亂按。同一個種子每次都一樣
async function mess([seed,count]){
  const T=window.T;let a=seed;const rnd=()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296},pick=l=>l[rnd()*l.length|0],$=q=>[...document.querySelectorAll(q)];
  const shown=e=>e&&!e.closest('[hidden]')&&e.getClientRects().length>0;
  for(let n=0;n<count;n++){
    const wait=pick([0,60,250,2500,2500,2500]),x=rnd(),open=document.querySelector('dialog[open]'),over=!document.querySelector('#over').hidden;let what,f;
    if(open){const b=pick($('dialog[open] button').filter(e=>shown(e)&&!e.closest('.levels')&&!e.disabled));what='視窗 '+b?.textContent.slice(0,8);f=()=>b.click()}
    else if(over){const b=pick($('#oa button').filter(e=>!['on','oe'].includes(e.id)));what='結算 '+b.textContent;f=()=>b.click()}
    else if(x<.36){const e=pick($('#hits rect.tap'));what='點格子';f=()=>T.tap(e)}
    else if(x<.44){const e=pick($('#hits rect'));what='亂點';f=()=>T.tap(e)}
    else if(x<.54){const e=pick($('#crew button'));what='點員工';f=()=>e.click()}
    else if(x<.72){const k=pick(['ArrowUp','ArrowRight','ArrowDown','ArrowLeft']);what='按 '+k;f=()=>T.key(k)}
    else if(x<.77){const k=pick(['4','5','6']);what='按 '+k;f=()=>T.key(k)}
    else if(x<.89){what='結束回合';f=()=>document.querySelector('#end').click()}
    else if(x<.94){what='退一步';f=()=>T.key('z')}
    else if(x<.985){what='提示';f=()=>document.querySelector('#hint').click()}
    else if(x<.99){what='重來';f=()=>document.querySelector('#again').click()}
    else{const b=pick(['#helpBtn','#starBtn','#menuBtn']);what='開 '+b;f=()=>document.querySelector(b).click()}
    await T.do(what,wait,f);
  }
  document.querySelectorAll('dialog[open]').forEach(d=>d.close());await T.tick(60000,'收尾');
}
// seen 是看過前幾章的開場，沒寫就是全部看過
async function open(ctx,file,{hash='',...saved}={}){
  const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.addInitScript(rig);
  await p.addInitScript(store=>{if(sessionStorage.go)return;sessionStorage.go=1;localStorage.clear();for(const k in store)localStorage.setItem(k,store[k])},save(saved));
  await p.goto('file://'+path.resolve(file)+hash);await p.evaluate(async()=>{T.ready();await T.flush();T.snap('載入',true)});p.errors=errors;return p;
}
async function run(p,jobs){for(const [f,x] of jobs)await p.evaluate(f,x);return{log:await p.evaluate(()=>T.log),kept:await p.evaluate(()=>T.kept),store:await p.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort())),errors:p.errors}}
// 開場、結局、出勤表，還有翻章節
async function tour(){
  const T=window.T,$=q=>document.querySelector(q),click=(q,ms=300)=>T.do(q,ms,()=>$(q).click());
  for(let k=0;k<9&&$('#fin').open;k++)await click('#finGo');
  await click('#starBtn');for(let c=0;c<6;c++){const prev=$('#menu .chap [data-d="-1"]');if(prev.disabled)break;await click('#menu .chap [data-d="-1"]')}
  const total=LEVELS.length/12;for(let c=0;c<total;c++){
    if(c)await click('#menu .chap [data-d="1"]');await click('#finBtn');let turn=0;while($('#finGo').textContent==='繼續'&&turn++<9)await click('#finGo');
    if($('#finNo').hidden){await click('#finGo');await click('#starBtn');for(let j=0;j<c;j++)if($('#menu .chap b').textContent&&!$('#menu .chap [data-d="1"]').disabled)await click('#menu .chap [data-d="1"]')}else await click('#finNo')}
  $('#menu').close();
}
// 兩張截圖差最多的那個點差多少，還有不同的地方在哪一塊
async function gap(list){
  const [a,b]=await Promise.all(list.map(async x=>{const i=new Image();i.src='data:image/png;base64,'+x;await i.decode();const c=document.createElement('canvas');c.width=i.width;c.height=i.height;const g=c.getContext('2d');g.drawImage(i,0,0);return g.getImageData(0,0,i.width,i.height).data}));
  let most=0;const xs=[],ys=[];for(let i=0;i<a.length;i++){const d=Math.abs(a[i]-b[i]);most=Math.max(most,d);if(d>40){xs.push((i>>2)%innerWidth);ys.push((i>>2)/innerWidth|0)}}
  const ends=l=>[l.reduce((x,y)=>Math.min(x,y),1e9),l.reduce((x,y)=>Math.max(x,y),0)];return{most,where:`左右 ${ends(xs).join('～')}、上下 ${ends(ys).join('～')}`};
}
(async()=>{
  // 不連網：網路字型載入的快慢會影響截圖，也比較慢
  const b=await chromium.launch({args:['--host-resolver-rules=MAP * ~NOTFOUND']}),F=loadRules(NEW).LEVELS.map(l=>l.fast),only=v.level?[+v.level-1]:F.map((_,k)=>k),jobs=[],cover=new Map();let bad=0,steps=0;
  for(const k of only){
    jobs.push([`第 ${k+1} 關照示範玩`,{at:k,best:F.map((f,j)=>j<k?f+(j%3?2:0):0)},[[follow,k]]]);
    if(k===0||k%12===11)jobs.push([`第 ${k+1} 關領獎`,{at:k,best:F.map((f,j)=>j===k?f+1:f)},[[follow,k]]]);
    jobs.push([`第 ${k+1} 關只看下一步`,{at:k,seen:k%12===11?(k+1)/12:CHAPTERS},[[guided,k]]]);
    for(let n=1;n<=+v.seeds;n++)jobs.push([`第 ${k+1} 關亂玩 ${n}`,{at:k,best:n%2?[]:F,hash:n%2?'':'#nowork'},[[mess,[k*100+n,170]]]]);
  }
  if(!v.level){
    jobs.push(['沒看過開場',{at:0,seen:0},[[tour]]],['過關但沒全勤',{at:14,best:F.map((f,k)=>k%5?f:f+2)},[[tour]]],['全勤',{at:47,best:F},[[tour]]],['看過下一步才過',{at:3,best:F.map((_,k)=>k%2?99:0)},[[tour]]]);
  }
  const one=async([name,opt,list])=>{
    const got=[];for(const file of [OLD,NEW]){const ctx=await b.newContext({viewport:{width:1280,height:700},deviceScaleFactor:.1}),p=await open(ctx,file,opt);const c=v.cover&&file===NEW;if(c)await p.coverage.startJSCoverage({reportAnonymousScripts:false});
      if(v.cover)await p.reload().then(()=>p.evaluate(async()=>{T.ready();await T.flush();T.snap('載入',true)}));
      got.push(await run(p,list));if(c)for(const e of await p.coverage.stopJSCoverage())cover.set(name+e.url+e.functions[0]?.ranges[0].endOffset,e);await ctx.close()}
    const [x,y]=got,at=x.log.findIndex((r,i)=>r+''!==y.log[i]+'');steps+=x.log.length;
    for(const e of new Set([...x.errors.map(e=>'舊 '+e),...y.errors.map(e=>'新 '+e)])){bad++;console.log('✗',name,'程式出錯：',e)}
    if(at<0&&x.log.length===y.log.length&&x.store===y.store)return;bad++;
    if(at<0)return console.log('✗',name,x.store===y.store?`多了 ${y.log.length-x.log.length} 步`:'存檔不同');
    // 重跑一次，把不一樣的那一步整頁留下來，印出第一個不同的地方
    const text=[];for(const file of [OLD,NEW]){const ctx=await b.newContext({viewport:{width:1280,height:700},deviceScaleFactor:.1}),p=await open(ctx,file,opt);await p.evaluate(n=>T.keep=n,at);text.push((await run(p,list)).kept);await ctx.close()}
    let i=0;while(i<text[0].length&&text[0][i]===text[1][i])i++;console.log('✗',name,`第 ${at} 步（${x.log[at][0]}／${y.log[at]?.[0]}）`,'\n  舊',text[0].slice(Math.max(0,i-90),i+130),'\n  新',text[1].slice(Math.max(0,i-90),i+130));
  };
  await Promise.all([0,1,2,3].map(async()=>{while(jobs.length&&bad<6)await one(jobs.shift())}));
  console.log(bad?`有 ${bad} 處不同`:`全部一樣，比了 ${steps} 個畫面`);
  // 截圖：每一關剛打開的樣子，手機和電腦各一張。同一頁重畫，字的邊緣也會差一點點，所以顏色差 40 以內算一樣。
  // 冒險者頭上的「！」要 1.3 秒才消失，先等它自己播完。截圖時硬把動畫跳到最後，偶爾會不重畫，「！」就留在圖上
  if(!bad){let same=0;const list=only.flatMap(k=>[[k,390,664],[k,1280,700]]);
    const show=async(k,width,height,file)=>{const ctx=await b.newContext({viewport:{width,height},reducedMotion:'reduce'}),p=await ctx.newPage();
      await p.addInitScript(store=>{for(const k in store)localStorage.setItem(k,store[k])},save({best:F.map((f,j)=>f+j%2),at:k}));
      await p.goto('file://'+path.resolve(file));await p.waitForFunction(()=>document.getAnimations().every(a=>a.playState!=='running'||a.effect.getTiming().iterations===Infinity));return p};
    await Promise.all([0,1,2,3].map(async()=>{while(list.length){const [k,width,height]=list.shift(),pages=await Promise.all([OLD,NEW].map(f=>show(k,width,height,f)));let ok=false,shots,diff;
        for(let n=0;n<4&&!ok;n++){if(n)await pages[0].waitForTimeout(200);shots=await Promise.all(pages.map(p=>p.screenshot({animations:'disabled'})));ok=shots[0].equals(shots[1]);if(!ok){diff=await pages[0].evaluate(gap,shots.map(s=>s.toString('base64')));ok=diff.most<=40}}
        if(ok)same++;else{bad++;const files=['舊','新'].map((n,j)=>{const f=path.join(os.tmpdir(),`第${k+1}關-${width}-${n}.png`);fs.writeFileSync(f,shots[j]);return f});console.log(`✗ 截圖不同，第 ${k+1} 關，寬 ${width}，${diff.where}：${files.join(' ')}`)}await Promise.all(pages.map(p=>p.context().close()))}}));
    console.log(`截圖 ${same} 張一樣`)}
  if(v.cover){const html=fs.readFileSync(NEW,'utf8'),head=html.slice(0,html.indexOf('<script>\n')).split('\n').length;let src='',hit=null;
    for(const e of cover.values()){if(!e.source?.includes('const {W,H,OUT,EXIT}'))continue;src=e.source;hit??=new Uint8Array(src.length);const mark=new Uint8Array(src.length).fill(1);for(const f of e.functions)for(const r of f.ranges)mark.fill(r.count?1:0,r.startOffset,r.endOffset);mark.forEach((m,i)=>{if(m)hit[i]=1})}
    if(hit){let i=0;while(i<src.length){if(hit[i]){i++;continue}let j=i;while(j<src.length&&!hit[j])j++;const t=src.slice(i,j).trim();if(t.length>3)console.log(`沒跑到 ${src.slice(0,i).split('\n').length}：${t.slice(0,150).replace(/\n/g,' ')}`);i=j}}}
  await b.close();process.exitCode=bad?1:0;
})();
