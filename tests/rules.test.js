// 規則與關卡檢查。執行：node --test
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const mod={exports:{}};new Function('module',html.match(/<script id="engine">([\s\S]*?)<\/script>/)[1])(mod);
const {LEVELS,GAMES,makeGame}=mod.exports,[G]=GAMES;
const at=(r,c)=>r*G.W+c;
// 只剩 turns 回合時，從開局能不能過關
const solvable=(G,turns)=>{const s=G.start();s.t=G.LAST-turns+1;return G.canWin(s,Date.now()+60000)};
const DOOR=/[\^>v<]/g;

LEVELS.forEach((level,k)=>{
  const G=GAMES[k],n=`第 ${k+1} 關：`;
  test(n+'地圖大小對，每種角色各一個，出口在右上角，沒有總機的關卡電腦兩台一組',()=>{
    assert.equal(level.map.length,G.H);assert.ok(level.map.every(r=>r.length===G.W));
    const count=ch=>level.map.join('').split(ch).length-1;
    for(const ch of 'GIX')assert.equal(count(ch),1,ch);
    assert.ok(count('P')===1&&!/[KWA]/.test(level.map.join(''))||count('P')===0&&[...'KWA'].every(ch=>count(ch)===1),'冒險者是一整隊，或是騎士、法師、弓箭手各一個');
    assert.equal([...'BZVSFY'].reduce((n,ch)=>n+count(ch),0),1,'哥布林、清潔員、總機、史萊姆、廚師和警衛只會有一個');
    assert.ok(count('C')+count('D')<=1,'寶箱和魔王只會有一個');assert.ok(G.CALLS?count('M')>=1&&count('M')<=3:[0,2].includes(count('M')));
    for(const pc of G.PCS)assert.ok([0,1,2,3].some(d=>G.go(pc,d)>=0),'電腦旁邊要站得了人');
    assert.equal(G.EXIT,G.W-1);
  });
  test(n+'示範走法合法，而且是最快的',()=>{
    let s=G.start();
    for(const turn of level.demo){for(const [i,d] of turn){s=G.step(s,i,d);assert.ok(s,'示範裡有不合法的動作')}if(!s.over)s=G.endTurn(s).s}
    assert.equal(s.over?.type,'win');assert.equal(s.t,level.fast);
  });
  test(n+'「最快再幾回合」跟一個人實際走一遍一樣',()=>{
    // 其他人不在、沒有寶箱、冒險者不動，每一格都從頭走到出口。警衛要記得穿過牆了沒，所以狀態是哪一格加上還剩幾次
    const wall=[...Array(G.W*G.H).keys()].find(G.wall);
    for(let i=0;i<3;i++)for(const bag of i===1&&G.GHOST?[1,0]:[G.start().bag])for(let c=0;c<G.W*G.H;c++){if(G.wall(c)||c===G.EXIT||G.HOME[i][c]===99)continue;
      const e=[G.OUT,G.OUT,G.OUT];e[i]=c;const at=(x,b)=>({...G.start(),nap:false,bag:b,e:e.map((y,k)=>k===i?x:y),c:-1,p:[wall]});
      let cur=[[c,bag]],turns=0,done=false;const seen=new Set([c+'|'+bag]);
      while(!done){turns++;assert.ok(cur.length,`${i} 從 ${c} 走不到`);const next=[];for(const [x,b] of cur)for(const [v,path] of G.reach(at(x,b),i)){if(v===G.EXIT){done=true;continue}const left=G.GHOST?path.reduce((s,d)=>G.step(s,i,d),at(x,b)).bag:b;if(!seen.has(v+'|'+left)){seen.add(v+'|'+left);next.push([v,left])}}cur=next}
      assert.equal(G.need({...G.start(),bag,e},i),turns,`${i} 從 ${c}`)}
  });
  test(n+'照示範走，從頭到尾都不會寫「趕不上」',()=>{
    let s=G.start();const ok=()=>{for(let i=0;i<3;i++)assert.ok(G.need(s,i)<=level.fast-s.t+1)};ok();
    for(const turn of level.demo){for(const [i,d] of turn){s=G.step(s,i,d);ok()}if(!s.over){s=G.endTurn(s).s;ok()}}
  });
  test(n+`最快 ${level.fast} 回合過關`,()=>{assert.equal(solvable(G,level.fast),true);assert.equal(solvable(G,level.fast-1),false)});
});
test('第 1 關：完全不推寶箱就過不了',()=>{
  const id=s=>[s.e,s.c,s.p,+s.seen,s.rest].join('|');let cur=[G.start()];
  for(let t=1;t<=G.LAST;t++){const next=new Map();
    for(const root of cur){const q=[root],seen=new Set([root.e+'|'+root.m]);
      for(const s of q){
        assert.notEqual(s.over?.type,'win','不推寶箱也過關了');
        const r=G.endTurn(s).s;if(!r.over)next.set(id(r),r);
        for(let i=0;i<3;i++)for(const {s:n} of G.moves(s,i)){if(n.push>s.push)continue;const k=n.e+'|'+n.m;if(!seen.has(k)){seen.add(k);q.push(n)}}
      }}
    cur=[...next.values()].filter(s=>s.e.every((x,i)=>x===G.OUT||Math.ceil(G.D[x][G.EXIT]/G.SPEED[i])<=G.LAST-t))}
});
test('石像沒動不會被抓，動了就會',()=>{
  const s={...G.start(),e:[at(0,4),G.OUT,at(5,0)],p:[at(0,3)]};
  assert.equal(G.heroes(s).caught,-1);assert.equal(G.heroes(G.step(s,0,1)).caught,0);
});
test('可以擠過同事，但不能停在同一格',()=>{
  const s=G.start(),r=G.reach(s,1);assert.ok(r.has(at(0,4)),'哥布林應該能擠到石像前面');assert.ok(!r.has(s.e[0]));
});
test('推寶箱會用掉剩下的步數',()=>{
  const s={...G.start(),e:[at(0,3),at(0,2),at(3,4)]},n=G.step(s,2,2);assert.equal(n.c,at(5,4));assert.equal(n.m[2],0);assert.equal(n.push,1);
});
test('打卡單：記下每個人在第幾回合上車，退回去的局面不受影響',()=>{
  const s={...G.start(),t:4,e:[at(6,8),at(0,7),at(0,6)]},a=G.step(s,1,1),b=G.step(G.step(G.endTurn(a).s,2,1),2,1);
  assert.deepEqual(a.off,[0,4,0]);assert.deepEqual(b.off,[0,4,5]);assert.deepEqual(s.off,[0,0,0]);
});
test('期限到了還有人沒上車就算超時',()=>{
  const s={...G.start(),t:G.LAST,e:[at(6,8),G.OUT,G.OUT]};assert.equal(G.endTurn(s).s.over?.type,'late');
});

// 小地圖，只測單向門
const T=makeGame({last:9,map:['P..>...CX','#########','GBI......','#########','.........','#########','.........']});
test('單向門只能順著箭頭走',()=>{
  assert.equal(T.go(at(0,2),1),at(0,3));assert.equal(T.go(at(0,3),1),at(0,4));
  assert.equal(T.go(at(0,4),3),-1);assert.equal(T.go(at(0,3),3),-1);
  assert.ok(T.gated(at(0,4),3));assert.ok(!T.gated(at(0,2),1));
  assert.equal(T.D[at(0,2)][at(0,4)],2);assert.equal(T.D[at(0,4)][at(0,2)],99);
});
test('冒險者不能逆著單向門追人',()=>{
  const s={...T.start(),e:[T.OUT,at(0,2),T.OUT],p:[at(0,4)],c:-1},r=T.heroes(s);
  assert.equal(r.caught,-1);assert.equal(r.s.p[0],at(0,4));assert.equal(r.each[0].aim,null);
});
test('寶箱可以順著推過單向門，不能逆著推',()=>{
  const s={...T.start(),e:[T.OUT,T.OUT,at(0,1)],p:[at(2,8)],c:at(0,2)},n=T.step(s,2,1);assert.equal(n.c,at(0,3));
  assert.equal(T.step({...s,e:[T.OUT,T.OUT,at(0,5)],c:at(0,4)},2,3),null);
});
test('寶箱推到走不過去的地方，冒險者就放棄',()=>{
  const s={...T.start(),e:[T.OUT,at(0,6),T.OUT],p:[at(0,5)],c:at(0,2),seen:true},r=T.heroes(s);
  assert.equal(r.s.seen,false);assert.equal(r.caught,1);
});
test('第 2 關：不走單向門就過不了',()=>{
  const {map,last}=LEVELS[1];assert.ok(DOOR.test(map.join('')));
  assert.equal(solvable(makeGame({last,map:map.map(r=>r.replace(DOOR,'#'))}),last),false);
});

// 小地圖，只測電腦。上面那台在 (1,1)，右下那台在 (5,7)
const M=makeGame({last:9,map:['GB......X','#M#####.#','I...P....','#######.#','.........','#######M#','C........']});
const alone=(i,c)=>[0,1,2].map(k=>k===i?c:M.OUT);
test('按電腦會用掉剩下的步數，另一台會響，而且只能按一次',()=>{
  const s={...M.start(),e:alone(1,at(0,1))};assert.deepEqual([...M.presses(s,1)],[[at(1,1),2]]);
  const n=M.step(s,1,2);assert.equal(n.ring,at(5,7));assert.equal(n.m[1],0);assert.equal(n.e[1],at(0,1));
  assert.equal(M.step({...n,m:[1,2,3]},1,2),null);assert.equal(M.presses({...n,m:[1,2,3]},1).size,0);
  assert.equal(M.step({...s,m:[1,0,3]},1,2),null,'沒有步數就不能按');
});
test('冒險者聽到電腦響就先去開會，不追人也不理寶箱，到了停一回合',()=>{
  let s={...M.start(),e:alone(2,at(2,2)),p:[at(2,5)],c:at(2,3),seen:true,ring:at(5,7),rung:true};
  let r=M.heroes(s);assert.equal(r.each[0].aim,'meet');assert.equal(r.s.p[0],at(2,7));assert.equal(r.caught,-1);
  r=M.heroes(r.s);assert.equal(r.s.p[0],at(4,7));assert.ok(r.each[0].met&&r.s.why[0]==='meet');assert.equal(r.s.ring,-1);assert.equal(r.s.rest[0],1);
  r=M.heroes(r.s);assert.ok(r.each[0].rest);assert.equal(r.each[0].path.length,0);assert.equal(r.s.why[0],'');
});
test('去開會的路上有人擋著，還是會被抓',()=>{
  const s={...M.start(),e:alone(2,at(2,6)),p:[at(2,5)],ring:at(5,7),rung:true};assert.equal(M.heroes(s).caught,2);
});
test('已經站在響的電腦旁邊，就當場開會；走不到的電腦不理它',()=>{
  const s={...M.start(),e:alone(1,at(0,3)),p:[at(4,7)],ring:at(5,7),rung:true},r=M.heroes(s);assert.ok(r.each[0].met);assert.equal(r.each[0].path.length,0);
  const T=makeGame({last:9,map:['GBIP....X','#########','........C','##M######','.........','######M##','.........']}),x=T.heroes({...T.start(),e:[T.OUT,at(0,2),T.OUT],ring:at(3,2),rung:true});
  assert.equal(x.s.ring,-1);assert.equal(x.caught,1);
});
test('石像按了電腦就算動過，不再是雕像',()=>{
  const s={...M.start(),e:alone(0,at(0,1))};assert.ok(M.statue(s));assert.ok(!M.statue(M.step(s,0,2)));
});
test('第 3 關：不按電腦就過不了',()=>{
  const {map,last}=LEVELS[2];assert.equal(solvable(makeGame({last,map:map.map(r=>r.replace(/M/g,'#'))}),last),false);
});

// 小地圖，只測撒文件
const F=makeGame({last:9,papers:1,map:['G.......X','#########','P...B.C.I','#########','.........','#########','.........']}),DROP=F.DROP;
test('只有哥布林能撒文件，用掉一步，還能接著走，整關一次',()=>{
  const s=F.start();assert.ok(F.drops(s,1));assert.ok(!F.drops(s,0)&&!F.drops(s,2));
  const n=F.step(s,1,DROP);assert.equal(n.mess,at(2,4));assert.equal(n.m[1],1);assert.equal(n.bag,0);assert.equal(s.mess,-1);
  assert.ok(F.step(n,1,1));assert.equal(F.step(n,1,DROP),null);assert.equal(F.step({...n,mess:-1,m:[1,2,3]},1,DROP),null);
  assert.equal(F.step({...s,m:[1,0,3]},1,DROP),null,'沒有步數就不能撒');
  assert.ok(F.moves(s,1).some(x=>x.path[0]===DROP));
});
test('沒有文件的關卡不能撒',()=>{for(const g of GAMES)if(!g.PAPERS)assert.ok(!g.drops(g.start(),1))});
test('冒險者踩到文件就停下來撿，停一回合，撿完文件就沒了',()=>{
  const s={...F.start(),e:[F.OUT,at(2,3),F.OUT],c:-1,mess:at(2,1),bag:0};
  let r=F.heroes(s);assert.ok(r.each[0].slip);assert.equal(r.s.p[0],at(2,1));assert.equal(r.each[0].path.length,1);assert.equal(r.caught,-1);assert.equal(r.s.why[0],'pick');assert.equal(r.s.mess,-1);
  r=F.heroes(r.s);assert.ok(r.each[0].rest);assert.equal(r.each[0].path.length,0);assert.equal(r.s.why[0],'');
  assert.equal(F.heroes(r.s).caught,1,'撿完會繼續追');
});
test('哥布林還站在文件上，冒險者走到一樣會抓到他',()=>{
  const s={...F.start(),e:[F.OUT,at(2,2),F.OUT],c:-1,mess:at(2,2),bag:0};assert.equal(F.heroes(s).caught,1);
});
test('員工可以踩過文件，寶箱不能推到文件上',()=>{
  const s={...F.start(),e:[F.OUT,at(2,5),at(2,7)],bag:0,mess:at(2,4)};assert.ok(F.reach({...s,c:-1},1).has(at(2,3)));
  assert.equal(F.step({...s,e:[F.OUT,at(2,3),at(2,6)],c:at(2,5)},2,3),null);
});
test('第 4 關：不撒文件的話，最快要拖到最後一回合',()=>{
  const {map,last,papers,fast}=LEVELS[3];assert.equal(papers,1);assert.ok(last-fast>=3);assert.equal(solvable(makeGame({map,last}),last-1),false);
});

// 小地圖，只測睡著的清潔員
const Z=makeGame({last:9,map:['G..Z..I.X','###.#####','P........','#########','.........','#########','.........']});
test('清潔員睡著時不能動，同事走到旁邊就醒，馬上能走',()=>{
  const s=Z.start();assert.ok(s.nap&&Z.NAPS);assert.equal(Z.reach(s,1).size,0);assert.equal(Z.moves(s,1).length,0);assert.equal(Z.step(s,1,1),null);
  const far=Z.step(s,2,3);assert.ok(far.nap,'還隔一格，沒有醒');const n=Z.step(far,2,3);assert.equal(n.nap,false);assert.ok(s.nap,'原本的局面不受影響');
  assert.ok(Z.step(n,1,2));assert.equal(Z.reach(n,1).size>0,true);
});
test('隔著牆不會吵醒清潔員',()=>{
  const s={...Z.start(),e:[at(0,0),at(0,4),at(2,5)]};assert.ok(Z.step(s,2,3).nap);
});
test('冒險者不追也不抓睡著的清潔員，醒了就會追',()=>{
  const s={...Z.start(),e:[Z.OUT,at(2,2),at(2,6)]},r=Z.heroes(s);assert.equal(r.each[0].aim,2);assert.equal(r.caught,-1);assert.equal(r.s.p[0],at(2,2),'可以從他旁邊擠過去');
  assert.equal(Z.heroes({...s,nap:false}).caught,1);assert.equal(Z.heroes({...s,e:[Z.OUT,at(2,2),Z.OUT]}).each[0].aim,null);
});
test('有哥布林的關卡沒有人在睡覺',()=>{GAMES.forEach((g,k)=>assert.equal(g.start().nap,LEVELS[k].map.join('').includes('Z')))});
test('第 5 關：清潔員最晚第 7 回合要醒，跟提示寫的一樣',()=>{
  const g=GAMES[4],s=g.start();assert.ok(g.need(s,1)<=g.left({...s,t:7}));assert.ok(g.need(s,1)>g.left({...s,t:8}));
});

// 小地圖，只測總機。電腦在 (1,1)、(5,4)、(5,7)
const V=makeGame({last:9,map:['GV......X','#M#####.#','I...P....','#######.#','.........','####M##M#','.........']}),CALL=V.CALL;
test('總機在哪裡都能讓電腦響，用掉剩下的步數，每台一次',()=>{
  const s=V.start();assert.deepEqual([...V.calls(s)],[[at(1,1),CALL],[at(5,4),CALL+1],[at(5,7),CALL+2]]);
  const n=V.step(s,1,CALL+1);assert.equal(n.ring,at(5,4));assert.equal(n.m[1],0);assert.equal(n.e[1],s.e[1]);assert.equal(s.used,0,'原本的局面不受影響');
  assert.equal(V.calls({...n,m:[1,2,3]}).size,0,'還在響的時候不能再打');
  assert.deepEqual([...V.calls({...n,ring:-1,m:[1,2,3]}).keys()],[at(1,1),at(5,7)]);
  assert.equal(V.calls({...s,m:[1,0,3]}).size,0,'沒有步數就不能打');assert.equal(V.calls({...s,e:[s.e[0],V.OUT,s.e[2]]}).size,0,'下班了就不能打');
  assert.equal(V.step(s,0,CALL),null);assert.equal(V.step(s,2,CALL),null);assert.equal(V.step(s,1,CALL+3),null);
  assert.ok(V.moves(s,1).some(x=>x.path[0]===CALL+2));
});
test('有總機的關卡，站在電腦旁邊也按不響',()=>{const s=V.start();for(let i=0;i<3;i++)assert.equal(V.presses(s,i).size,0);assert.equal(V.step(s,1,2),null)});
test('總機打的電話，冒險者會過去開會，停一回合，之後還能打別台',()=>{
  let s=V.step(V.start(),1,CALL+2);let r=V.endTurn(s);assert.equal(r.each[0].aim,'meet');assert.equal(r.s.p[0],at(2,6));
  r=V.endTurn(r.s);r=V.endTurn(r.s);assert.equal(r.s.p[0],at(4,7));assert.ok(r.each[0].met);assert.equal(r.s.ring,-1);assert.equal(r.s.rest[0],1);
  assert.deepEqual([...V.calls(r.s).keys()],[at(1,1),at(5,4)]);
});
test('沒有總機的關卡不能打電話',()=>{for(const g of GAMES)if(!g.CALLS)assert.equal(g.calls(g.start()).size,0)});
test('第 6 關：不打電話，或是只打中間那台，都過不了',()=>{
  const {map,last}=LEVELS[5];let k=0;assert.equal(GAMES[5].PCS.length,2);
  assert.equal(solvable(makeGame({last,map:map.map(r=>r.replace(/M/g,'#'))}),last),false);
  assert.equal(solvable(makeGame({last,map:map.map(r=>r.replace(/M/g,m=>k++===1?'#':m))}),last),false);k=0;
  assert.equal(solvable(makeGame({last,map:map.map(r=>r.replace(/M/g,m=>k++===0?'#':m))}),last),true,'只打下面那台過得了');
});
test('第 6 關：石像最晚第 5 回合要出發，跟提示寫的一樣',()=>{
  const g=GAMES[5],s=g.start();assert.ok(g.need(s,0)<=g.left({...s,t:5}));assert.ok(g.need(s,0)>g.left({...s,t:6}));
});
test('回到還有救的時候：給的一定真的有救，時間不夠也一樣',()=>{
  const g=GAMES[4];let s=g.start();const past=[s];while(!s.over){s=g.endTurn(s).s;if(!s.over)past.push(s)}
  const k=g.lastSafe(past,20000);assert.ok(k>=0);
  past.forEach((x,i)=>assert.equal(g.canWin(x,Date.now()+20000),i<=k));
  const quick=require('../tools/simulate.js').loadEngines()[3];let z=quick.start();const long=[z];while(!z.over){z=quick.endTurn(z).s;if(!z.over)long.push(z)}
  const j=quick.lastSafe(long,40);if(j>=0)assert.equal(quick.canWin(long[j],Date.now()+20000),true);
});
