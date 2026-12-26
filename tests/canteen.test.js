// 第三章「員工餐廳」（第 25 到 36 關）：便當的規則，還有每一關需要什麼、提示寫的「最晚第幾回合」是不是真的。執行：node --test
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const code=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8').match(/<script id="engine">([\s\S]*?)<\/script>/)[1];
const load=c=>{const mod={exports:{}};new Function('module',c)(mod);return mod.exports},{LEVELS,makeGame}=load(code),at=(r,c)=>r*9+c;

// 規則用的小地圖：一條長走廊，冒險者在左邊
const HALL={last:12,map:['....G...X','.########','P.......F','.########','.........','.########','I........']};
const put=(G,o)=>({...G.start(),...o}),drop=(G,s,c)=>{const n=G.step({...s,e:[s.e[0],c,s.e[2]]},1,G.DROP);assert.ok(n,'放不下去');return n};
const turn=(G,s)=>{const r=G.endTurn(s);assert.equal(r.s.over,null);return r.s};
test('廚師放便當用掉一步，還能再走一步，一關只有一個',()=>{
  const G=makeGame(HALL),s=G.start();assert.equal(G.COOK,true);assert.equal(s.bag,1);
  const n=G.step(s,1,G.DROP);assert.equal(n.mess,at(2,8));assert.equal(n.m[1],1);assert.equal(n.bag,0);
  assert.ok(G.step(n,1,3));assert.equal(G.step(n,1,G.DROP),null);assert.equal(G.step(s,0,G.DROP),null,'只有廚師能放');
});
test('便當在 4 步內就會先去吃，5 步就聞不到',()=>{
  const G=makeGame(HALL),s=G.start(),aim=c=>G.heroes({...drop(G,s,c),e:[at(0,4),at(4,4),at(6,0)]}).each[0].aim;
  assert.equal(aim(at(2,4)),'food');assert.notEqual(aim(at(2,5)),'food');
});
test('走到便當就停兩回合，吃完再去追人',()=>{
  const G=makeGame(HALL),O=G.OUT;let s={...drop(G,G.start(),at(2,2)),e:[at(0,4),at(2,8),O]};
  const r=G.endTurn(s);s=r.s;assert.equal(r.each[0].ate,true);assert.equal(s.p[0],at(2,2));assert.equal(s.mess,-1);assert.deepEqual([s.rest[0],s.why[0]],[2,'eat']);
  s=turn(G,s);assert.equal(s.p[0],at(2,2));s=turn(G,s);assert.equal(s.p[0],at(2,2));s=turn(G,s);assert.notEqual(s.p[0],at(2,2));
});
test('便當比寶箱、魔王和人都優先，開會又比便當優先',()=>{
  for(const c of ['C','D']){const G=makeGame({...HALL,map:['....G...X','.########','P.......F','.########',`${c}........`,'.########','I........']}),s={...G.start(),seen:true};
    assert.notEqual(G.heroes(s).each[0].aim,'food');assert.equal(G.heroes(drop(G,s,at(2,3))).each[0].aim,'food',c)}
  const G=makeGame({...HALL,map:['....G...X','.###M####','P.......F','.########','.........','.######M#','I........']}),s=drop(G,G.start(),at(2,3));
  assert.equal(G.heroes({...s,rung:true,ring:G.PCS[1]}).each[0].aim,'meet');assert.equal(G.heroes(s).each[0].aim,'food');
});
test('去吃便當的路上被魔王擋住，就先打王',()=>{
  const G=makeGame({...HALL,map:['....G...X','.########','P.D.....F','.########','.........','.########','I........']}),r=G.heroes(drop(G,G.start(),at(2,4)));
  assert.equal(r.each[0].fight,true);assert.equal(r.s.why[0],'boss');
});
test('分頭行動時只有弓箭手會去吃，騎士和法師踩過去也沒事',()=>{
  const G=makeGame({...HALL,map:['....G...X','.########','KWA.....F','.########','.........','.########','I........']}),s=drop(G,G.start(),at(2,4)),r=G.heroes(s);
  assert.deepEqual(r.each.map(x=>x.aim==='food'),[false,false,true]);
  const O=G.OUT,w=G.heroes({...s,mess:at(2,3),p:[at(2,2),at(6,8),at(4,8)],e:[O,at(2,8),O]});assert.equal(w.s.p[0],at(2,3));assert.equal(w.s.mess,at(2,3),'騎士踩過便當還在');
});
test('沒有廚師的關卡，文件還是照舊：踩到才停，停一回合',()=>{
  const G=makeGame({...HALL,papers:1,map:HALL.map.map(r=>r.replace('F','B'))}),s=drop(G,G.start(),at(2,1));assert.equal(G.COOK,false);
  const r=G.endTurn({...s,e:[G.OUT,at(2,8),G.OUT]});assert.equal(r.each[0].slip,true);assert.deepEqual([r.s.rest[0],r.s.why[0]],[1,'pick']);
});

const wins=(l,make=makeGame)=>{const G=make(l),w=G.canWin(G.start(),Date.now()+90000);assert.notEqual(w,null,'來不及算完');return w};
const swap=(l,re,to)=>({...l,map:l.map.map(r=>r.replace(re,to))}),GATE=/[\^>v<]/g;
// 改一行規則：x 成立時不准做這件事
const ban=(line,x)=>{const c=code.replace(line,`if(${x})return null;`+line);assert.notEqual(c,code);return load(c).makeGame};
const CALLED='const n=copy(s);n.m[1]=0;n.used|=1<<k;',PRESSED='const n=copy(s);n.m[i]=0;n.rung=true;',SERVED='const n=copy(s);n.m[i]--;n.bag--;n.mess=n.e[i];return n';
const waking=x=>{const a='if(n.nap&&beside(v,n.e[1]))',c=code.replace(a,`if(${x}&&n.nap&&beside(v,n.e[1]))`);assert.notEqual(c,code);return load(c).makeGame};

// go 是提示寫的最晚出發回合（第幾位員工、第幾回合），serve、press、call、wake 是最晚第幾回合要放便當、按電腦、打電話、叫醒
const FACTS=[
  {n:25,go:[[0,7]],serve:7},{n:26,go:[[1,6],[2,6]],wake:6},{n:27,go:[[0,7]],serve:10},{n:28,go:[[0,5]],call:6},{n:29,go:[[1,9]],serve:10},{n:30,go:[[0,5]],wake:8},
  {n:31,go:[[0,7],[1,7]],serve:8},{n:32,go:[[0,6],[1,7]]},{n:33,go:[[1,7],[2,7]],serve:7},{n:34,go:[[0,6]],press:8},{n:35,go:[[2,5]],serve:4,press:2},{n:36,go:[[0,8],[1,9],[2,8]]},
];
for(const {n,go,serve,press,call,wake} of FACTS){
  const l=LEVELS[n-1],m=l.map.join(''),G=makeGame(l),last=(what,line,t)=>test(`第 ${n} 關：最晚第 ${t} 回合要${what}`,()=>{assert.equal(wins(l,ban(line,`s.t<${t}`)),true);assert.equal(wins(l,ban(line,`s.t<=${t}`)),false)});
  test(`第 ${n} 關：提示寫的最晚出發回合是真的`,()=>{for(const [i,t] of go)assert.equal(G.LAST-G.need(G.start(),i)+1,t,`第 ${i+1} 位`)});
  assert.equal(Boolean(serve)||n===36,/F/.test(m));
  if(serve){test(`第 ${n} 關：不放便當就過不了`,()=>assert.equal(wins(l,ban(SERVED,'true')),false));last('放便當',SERVED,serve)}
  if(call)last('打電話',CALLED,call);
  if(press)last('按電腦',PRESSED,press);
  if(wake)test(`第 ${n} 關：清潔員最晚第 ${wake} 回合要醒`,()=>{assert.equal(wins(l,waking(`s.t>=${wake}`)),true);assert.equal(wins(l,waking(`s.t>${wake}`)),false)});
}
test('第 27 關：單向門關死就過不了',()=>{const l=LEVELS[26];assert.equal(wins(swap(l,GATE,'#')),false);assert.equal(wins(swap(l,GATE,'.')),true)});
test('第 30、32、34 關：沒有寶箱或魔王就過不了',()=>{for(const n of [30,32,34])assert.equal(wins(swap(LEVELS[n-1],/[CD]/,'.')),false,`第 ${n} 關`)});
test('第 36 關：不放便當要走到最後一回合才過得了',()=>{const l=LEVELS[35],no=ban(SERVED,'true');assert.equal(wins(l,no),true);assert.equal(wins({...l,last:l.last-1},no),false)});
test('第 29、36 關：照提示一步一步走，過得了',()=>{
  // 每回合一串：石、廚、鬼是誰，後面是往哪裡走，放是放便當
  const D={上:0,右:1,下:2,左:3,放:4},PLAN={29:['廚下放','廚上 石上 鬼下下右','石右 鬼右','石右 鬼右右','石右 鬼右右右','石右 廚下右 鬼右上上','石上 廚右上','石上 廚右右'],
    36:['廚右下 鬼下左左','鬼左左上','廚放上','石右 鬼上上','石右 鬼上右右','石上 鬼右右右','石上 鬼右','石右 廚下下 鬼上上','石右 廚右右','廚上上','廚右右']};
  for(const [n,turns] of Object.entries(PLAN)){const G=makeGame(LEVELS[n-1]);let s=G.start();
    turns.forEach((t,k)=>{for(const [who,...way] of t.split(' '))for(const w of way){s=G.step(s,'石廚鬼'.indexOf(who),D[w]);assert.ok(s,`第 ${n} 關第 ${k+1} 回合走不了：${t}`)}if(!s.over)s=G.endTurn(s).s});
    assert.equal(s.over?.type,'win',`第 ${n} 關`)}
});
test('第 34、35 關：要按對電腦',()=>{assert.equal(wins(LEVELS[33],ban(PRESSED,'pc!==0')),true);assert.equal(wins(LEVELS[33],ban(PRESSED,'pc===0')),false);assert.equal(wins(LEVELS[34],ban(PRESSED,'pc!==1')),true);assert.equal(wins(LEVELS[34],ban(PRESSED,'pc===1')),false);assert.equal(wins(LEVELS[34],ban(PRESSED,'i!==2')),true)});
test('照提示，石像先站著別動也來得及：第 31、36 關',()=>{const WALK='const out=new Map();if(s.e[i]===OUT||';for(const [n,t] of [[31,4],[36,4]]){const c=code.replace(WALK,`${WALK}i===0&&s.t<${t}||`);assert.notEqual(c,code);assert.equal(wins(LEVELS[n-1],load(c).makeGame),true,`第 ${n} 關`)}});
