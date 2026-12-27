// 找地圖：隨機產生地圖，一點一點改，留下「少了這位員工的本事就過不了，亂玩又不會太難」的。
// 這裡的規則是另外抄一份的，為了快。改了 index.html 的規則，這裡也要跟著改，再用 node tools/level.js --check 對一次。
// 找到的地圖要用 node tools/level.js 以遊戲的規則重算，那邊的數字才算數。
//
// 編譯：g++ -O2 -std=c++17 -o /tmp/search tools/search.cpp
// 執行：/tmp/search 組合 種子 秒 [起點地圖檔]，例如 /tmp/search YP-0-- 1 60
//      /tmp/search hang 種子 秒 < 地圖檔，替現成的地圖掛上打卡鐘。地圖檔一行一張：能撒幾次文件，再接地圖
//   組合是六個字，有打卡鐘的話後面再加 t，例如 YP-0--t：員工（B Z V S F Y，b 是沒有文件的哥布林）、P 一起走或 K 分頭或 R 公會長、C 寶箱或 D 魔王或 -、電腦台數、g 單向門或 -、h 牆比較少或 -
//   起點地圖檔一行一張，七列中間用空格隔開
//   不一定找得到，東西越多越難找。通常要換幾個種子，各跑一百秒以上
// 每行印出：組合 少了各樣東西要幾回合（99 是過不了） 最快 期限 分數 第1～4回合還有救的比例和亂玩過關率 地圖
// 用環境變數調整：FM 最快最多幾回合（8）、GAP 少了本事至少要慢幾回合（3）、DELAY 公會長至少要耽誤幾回合（1）、WIN 亂玩過關率至少多少（.66）、CLOCK 打卡鐘至少要耽誤幾回合（1）、SHUF 掛鐘時順便把人和魔王重新站過（有設就算）、
//   LATE 警衛前幾回合就穿牆的話不算數（0）、LIM 一回合最多看幾種局面（6000，越大越準越慢）
#include <bits/stdc++.h>
using namespace std;
typedef unsigned long long u64;
const int W = 9, H = 7, N = 63, OUT = 63, EX = 8, NO = 63;
int SPARE = 4, PCN = 0, BAG = 1;
mt19937_64 rng;
int ri(int n) { return rng() % n; }
char WHO = 'Y'; /* 第二位員工的字母 */
bool CHIEF; /* 對手是右手摸著牆走的公會長 */
const int PACE = getenv("PACE") ? atoi(getenv("PACE")) : 3; /* 公會長一次走幾格，試別的步數用環境變數 */
bool SPLIT, BOSS, NAP, CALLS, PRESS, PAPER, GATE, CHEST;
struct Map {
  char g[N];
  int e[3], p[3], c, np, npc, pc[3], clk = 63, h0 = 0; /* clk 是打卡鐘在哪一格，h0 是指針一開始指向哪裡 */
  int D[N][N];
  int ray[4][8], rn[4];
  int nb[N][4], near[N][4], side[N][4], nb1[N][4], X1[N], tr[N][4], X2[N];
};
bool SLIME = false, COOK = false, GHOST = false, HALL = false;
const int MEAL = 2, JUMP = getenv("JUMP") ? atoi(getenv("JUMP")) : 2; /* 被打卡鐘照到，時間往前跳幾回合 */
bool CLOCK = false, MUTE = false; /* MUTE：試試看魔王撞不響鐘會怎樣 */
const int DR[4] = {-1, 0, 1, 0}, DC[4] = {0, 1, 0, -1}, SP[3] = {1, 2, 3};
int gd(char c) { return c == '^' ? 0 : c == '>' ? 1 : c == 'v' ? 2 : c == '<' ? 3 : -1; }
bool wall(char c) { return c == '#' || c == 'M' || c == 'T'; }
void prep(Map &m) {
  for(int i = 0; i < N; i++)
    for(int d = 0; d < 4; d++) {
      m.nb[i][d] = m.side[i][d] = m.near[i][d] = -1;
      int r = i / W + DR[d], c = i % W + DC[d];
      if(r < 0 || c < 0 || r >= H || c >= W) continue;
      int v = r * W + c;
      m.side[i][d] = v;
      if(wall(m.g[v])) continue;
      m.near[i][d] = v;
      int a = gd(m.g[i]), b = gd(m.g[v]);
      if((a < 0 || a == d) && (b < 0 || b == d)) m.nb[i][d] = v;
    }
  if(CLOCK)
    for(int d = 0; d < 4; d++) {
      m.rn[d] = 0;
      for(int v = m.near[m.clk][d]; v >= 0; v = m.near[v][d]) m.ray[d][m.rn[d]++] = v;
    }
  for(int a = 0; a < N; a++) {
    fill(m.D[a], m.D[a] + N, 99);
    if(wall(m.g[a])) continue;
    int q[N], h = 0, t = 0;
    q[t++] = a;
    m.D[a][a] = 0;
    while(h < t) {
      int u = q[h++];
      for(int d = 0; d < 4; d++) {
        int v = m.nb[u][d];
        if(v >= 0 && m.D[a][v] == 99) {
          m.D[a][v] = m.D[a][u] + 1;
          q[t++] = v;
        }
      }
    }
  }
  for(int i = 0; i < N; i++)
    for(int d = 0; d < 4; d++) m.nb1[i][d] = m.nb[i][d];
  for(int i = 0; i < N; i++) m.X1[i] = m.D[i][8];
  for(int i = 0; i < N; i++) {
    m.X2[i] = m.X1[i];
    for(int d = 0; d < 4; d++) {
      m.tr[i][d] = -1;
      int w = m.side[i][d];
      if(wall(m.g[i]) || w < 0 || m.g[w] != '#') continue;
      int a = gd(m.g[i]);
      if(a >= 0 && a != d) continue;
      int v = m.near[w][d];
      if(v < 0 || (gd(m.g[v]) >= 0 && gd(m.g[v]) != d)) continue;
      m.tr[i][d] = v;
    }
  }
  for(bool more = true; more;) {
    more = false;
    for(int a = 0; a < N; a++)
      if(!wall(m.g[a]) && a != 8)
        for(int d = 0; d < 4; d++) {
          int v = m.nb[a][d], w = m.tr[a][d], n = 1 + min(v < 0 ? 99 : m.X2[v], w < 0 ? 99 : m.D[w][8]);
          if(n < m.X2[a]) {
            m.X2[a] = n;
            more = true;
          }
        }
  }
  if(SLIME) {
    for(int i = 0; i < N; i++) {
      m.X1[i] = 99;
      for(int d = 0; d < 4; d++) m.nb1[i][d] = wall(m.g[i]) ? -1 : m.near[i][d];
    }
    int q[N], h = 0, t = 0;
    q[t++] = 8;
    m.X1[8] = 0;
    while(h < t) {
      int u = q[h++];
      for(int d = 0; d < 4; d++) {
        int v = m.near[u][d];
        if(v >= 0 && m.X1[v] == 99) {
          m.X1[v] = m.X1[u] + 1;
          q[t++] = v;
        }
      }
    }
  }
}
struct St {
  uint8_t e[3], p[3], rest[3], c, fight, seen, ring, rung, bag, mess, nap, used, face, hand, pen; /* hand 是指針的方向，4 是沒有鐘或鐘停了；pen 是這回合時間多跳了幾回合，用完就歸零 */
};
u64 key(const St &s) {
  u64 a = 0, b = 0;
  memcpy(&a, &s, 8);
  memcpy(&b, (const char *)&s + 8, 8);
  u64 c = 0;
  memcpy(&c, (const char *)&s + 16, 4);
  u64 h = a * 0x9E3779B97F4A7C15ull;
  h ^= h >> 29;
  h = (h + b) * 0xBF58476D1CE4E5B9ull;
  h ^= h >> 32;
  h = (h + c) * 0x94D049BB133111EBull;
  return h ^ h >> 31;
}
// 右手摸著牆，下一步往哪裡走
int grope(const Map &m, int p, int f) {
  for(int k : {1, 0, 3, 2})
    if(m.nb[p][(f + k) % 4] >= 0) return (f + k) % 4;
  return -1;
}
int facing(const Map &m, int p) {
  int any = -1;
  for(int d = 0; d < 4; d++)
    if(m.nb[p][d] >= 0) {
      if(m.nb[p][(d + 1) % 4] < 0) return d;
      if(any < 0) any = d;
    }
  return any < 0 ? 0 : any;
}
bool hunt(const Map &m, St &s, int k, bool h0, bool h1) {
  if(s.p[k] == NO) return true; /* 下班了 */
  bool chest = !SPLIT || k == 0, meet = !SPLIT || k == 1, food = COOK && (!SPLIT || k == 2);
  int step = SPLIT ? 1 : CHIEF ? PACE : 2;
  auto look = [&] {
    if(!chest) return;
    int d = s.c == NO ? 99 : m.D[s.p[k]][s.c];
    s.seen = d < 99 && (s.seen || d <= 4);
  };
  if(s.rest[k]) {
    if(!--s.rest[k] && chest && s.fight) {
      s.c = NO;
      s.seen = 0;
      s.fight = 0;
    }
    return true;
  }
  auto hungry = [&] { return food && s.mess != NO && m.D[s.p[k]][s.mess] <= 4; };
  auto duel = [&] { return BOSS && chest && !hungry() && s.seen && m.D[s.p[k]][s.c] == 1; };
  int seat[4], ns = 0;
  if(meet && s.ring < 3) {
    for(int d = 0; d < 4; d++) {
      int v = m.near[m.pc[s.ring]][d];
      if(v >= 0 && m.D[s.p[k]][v] < 99) seat[ns++] = v;
    }
    if(ns) {
      for(int i = 0; i < ns; i++)
        if(seat[i] == s.p[k]) {
          s.ring = 7;
          s.rest[k] = 1;
          return true;
        }
    } else s.ring = 7;
  }
  for(int n = 0; n < step; n++) {
    look();
    if(!ns && duel()) {
      s.rest[k] = 3;
      s.fight = 1;
      return true;
    }
    int p = s.p[k];
    int g = -1, way = -1;
    if(ns) {
      g = seat[0];
      for(int i = 1; i < ns; i++)
        if(m.D[p][seat[i]] < m.D[p][g]) g = seat[i];
    } else if(hungry()) g = s.mess;
    else if(chest && s.seen && s.c != NO) g = s.c;
    else if(CHIEF) way = grope(m, p, s.face);
    else {
      int b = 99;
      for(int i = 0; i < 3; i++) {
        int x = s.e[i];
        if(x == OUT || (i == 0 && h0) || (i == 1 && h1)) continue;
        if(m.D[p][x] < b) {
          b = m.D[p][x];
          g = x;
        }
      }
    }
    if(g >= 0) {
      for(int d = 0; d < 4 && way < 0; d++) {
        int v = m.nb[p][d];
        if(v >= 0 && m.D[v][g] < m.D[p][g]) way = d;
      }
    } else if(!CHIEF) break;
    if(CHIEF && way >= 0) s.face = way;
    if(way >= 0) {
      int v = m.nb[p][way];
      if(BOSS && chest && v == s.c) {
        s.rest[k] = 3;
        s.fight = 1;
        return true;
      }
      s.p[k] = v;
    }
    int q = s.p[k];
    for(int i = 0; i < 3; i++)
      if(s.e[i] == q) {
        if(!((i == 0 && h0) || (i == 1 && h1))) return false;
        break;
      }
    for(int i = 0; i < ns; i++)
      if(seat[i] == q) {
        s.ring = 7;
        s.rest[k] = 1;
        return true;
      }
    if(chest && q == s.c) {
      s.c = NO;
      s.seen = 0;
      s.rest[k] = 1;
      return true;
    }
    if(q == s.mess && (!COOK || food)) {
      s.mess = NO;
      s.rest[k] = COOK ? MEAL : 1;
      return true;
    }
  }
  look();
  if(!ns && duel()) {
    s.rest[k] = 3;
    s.fight = 1;
  }
  return true;
}
bool heroes(const Map &m, St &s, bool h0) {
  bool h1 = s.nap;
  for(int k = 0; k < m.np; k++)
    if(!hunt(m, s, k, h0, h1)) return false;
  // 打卡鐘最後才照：員工被照到，時間往前跳；冒險者停一回合
  if(CLOCK && s.hand < 4) {
    for(int j = 0; j < m.rn[s.hand]; j++) {
      int v = m.ray[s.hand][j];
      if(v == s.c) break;
      if((v == s.e[0] && !h0) || (v == s.e[1] && !h1) || v == s.e[2]) s.pen = JUMP;
      for(int k = 0; k < m.np; k++)
        if(s.p[k] == v && !s.rest[k]) s.rest[k] = 1;
    }
    s.hand = (s.hand + 1) % 4;
  }
  return true;
}
// 魔王撞上打卡鐘：指針停了，冒險者也下班
void ring(const Map &m, St &s) {
  if(MUTE) return;
  s.hand = 4;
  s.ring = 7;
  s.seen = 0;
  for(int k = 0; k < m.np; k++) s.p[k] = NO, s.rest[k] = 0;
}
int ONLY = 0, TURN = 1;
static const int LATE = getenv("LATE") ? atoi(getenv("LATE")) : 0; /* ONLY=k：只准前 k 回合穿牆 */
int hd(const Map &m, const St &s, int x) { return GHOST && s.bag ? m.X2[x] : m.X1[x]; }
struct Fl {
  bool push = true, pc = true;
};
struct Sc {
  St a;
  bool fix[3] = {}, act0 = false;
  u64 O[3] = {};
  bool out[3] = {};
  u64 way = 0;
  int who = -1;
};
bool isP(const Map &m, const St &a, int v) {
  for(int k = 0; k < m.np; k++)
    if(a.p[k] == v) return true;
  return false;
}
// 從 from 走 n 步內到得了的格子，dd 是步數；avoid 是不能踩的格子
u64 walk(const Map &m, const St &a, int from, int n, u64 avoid, int *dd, int *q, int &tt, int who = 0) {
  u64 seen = 1ull << from;
  int h = 0;
  tt = 0;
  q[tt] = from;
  dd[tt++] = 0;
  while(h < tt) {
    int u = q[h], w = dd[h++];
    if(w >= n || u == EX) continue;
    for(int d = 0; d < 4; d++) {
      int v = (who == 1 ? m.nb1 : m.nb)[u][d];
      if(v < 0 || (seen >> v & 1) || v == a.c || (avoid >> v & 1) || isP(m, a, v)) continue;
      seen |= 1ull << v;
      q[tt] = v;
      dd[tt++] = w + 1;
    }
  }
  return seen;
}
u64 bed(const Map &m, const St &a) {
  if(!a.nap) return 0;
  u64 b = 0;
  for(int d = 0; d < 4; d++) {
    int v = m.near[a.e[1]][d];
    if(v >= 0) b |= 1ull << v;
  }
  return b;
}
struct Gen {
  const Map &m;
  const St &s0;
  int left;
  Fl f;
  vector<St> &out;
  bool &win;
  bool prune;
  int far(int x, int i, const St &a) { return ((i == 1 ? hd(m, a, x) : m.D[x][EX]) + SP[i] - 1) / SP[i]; }
  void reach(Sc &s, int i) {
    if(s.fix[i] || s0.e[i] == OUT) return;
    if(i == 1 && s.a.nap) {
      s.O[1] = 1ull << s0.e[1];
      return;
    }
    int dd[N], q[N], t;
    s.O[i] |= walk(m, s.a, s0.e[i], SP[i], i == 1 ? 0 : bed(m, s.a), dd, q, t, i);
  }
  void mix(Sc &s) {
    int L[3][N], n[3];
    for(int i = 0; i < 3; i++) {
      n[i] = 0;
      if(s0.e[i] == OUT) {
        L[i][n[i]++] = OUT;
        continue;
      }
      u64 o = s.O[i];
      if(i != s.who) o &= ~s.way;
      if(s.a.c != NO) o &= ~(1ull << s.a.c);
      while(o) {
        int x = __builtin_ctzll(o);
        o &= o - 1;
        if(prune && x != EX && far(x, i, s.a) > left - 1) continue;
        L[i][n[i]++] = x == EX ? OUT : x;
      }
      if(!n[i]) return;
    }
    for(int a = 0; a < n[0]; a++)
      for(int b = 0; b < n[1]; b++) {
        int x = L[0][a], y = L[1][b];
        if(x == y && x != OUT) continue;
        for(int c = 0; c < n[2]; c++) {
          int z = L[2][c];
          if(z != OUT && (z == x || z == y)) continue;
          if(x == OUT && y == OUT && z == OUT) {
            win = true;
            return;
          }
          if(left <= 1) continue;
          St r = s.a;
          r.e[0] = x;
          r.e[1] = y;
          r.e[2] = z;
          if(heroes(m, r, x == s0.e[0] && !s.act0) && left - 1 - r.pen >= 1) out.push_back(r);
        }
      }
  }
  void done(Sc &n, int i, int at, int depth) {
    n.fix[i] = true;
    n.O[i] = 1ull << at;
    if(i == 0) n.act0 = true;
    run(n, depth + 1);
  }
  // 第 i 位員工站在 u，還有步數：推隔壁的寶箱或魔王，或按隔壁的電腦
  void act(const Sc &s, int i, int u, u64 B, int depth) {
    for(int d = 0; d < 4; d++) {
      int v = (i == 1 ? m.nb1 : m.nb)[u][d];
      if(f.push && v >= 0 && v == s.a.c && !s.a.fight && s.who < 0 && !(B >> v & 1) && !isP(m, s.a, v)) {
        int last = -1;
        for(int k = 0; k < 2; k++) {
          u64 way = 0;
          int c = v;
          while(true) {
            int x = m.nb[c][d];
            if(x < 0 || x == EX || isP(m, s.a, x) || x == s.a.mess) break;
            if(!k) {
              bool on = false;
              for(int j = 0; j < 3; j++)
                if(j != i && s0.e[j] == x) on = true;
              if(on) break;
            }
            c = x;
            way |= 1ull << c;
            if(!BOSS) break;
          }
          if(c != v && c != last) {
            last = c;
            Sc n = s;
            n.a.c = c;
            // 滑到打卡鐘前面撞上去：鐘停了，冒險者也下班
            if(BOSS && CLOCK && s.a.hand < 4 && m.side[c][d] == m.clk) ring(m, n.a);
            n.way = way;
            n.who = i;
            done(n, i, v, depth);
            if(win) return;
          }
        }
      }
      if(PRESS && f.pc && !s.a.rung) {
        int x = m.side[u][d];
        for(int k = 0; k < m.npc; k++)
          if(x == m.pc[k]) {
            Sc n = s;
            n.a.rung = 1;
            n.a.ring = 1 - k;
            done(n, i, u, depth);
            if(win) return;
          }
      }
    }
  }
  void run(Sc s, int depth) {
    for(int i = 0; i < 3; i++) reach(s, i);
    mix(s);
    if(win || depth >= 3) return;
    for(int i = 0; i < 3; i++) {
      if(s.fix[i] || s0.e[i] == OUT || (i == 1 && s.a.nap)) continue;
      int dd[N], q[N], t;
      u64 B = i == 1 ? 0 : bed(m, s.a);
      walk(m, s.a, s0.e[i], SP[i], B, dd, q, t, i);
      for(int j = 0; j < t; j++) {
        int u = q[j], w = dd[j];
        if(u == EX) continue;
        if(w <= SP[i] - 1) {
          act(s, i, u, B, depth);
          if(win) return;
        }
        if(i == 1 && w <= 1) {
          if(CALLS && f.pc && s.a.ring >= 3)
            for(int k = 0; k < m.npc; k++)
              if(!(s.a.used >> k & 1)) {
                Sc n = s;
                n.a.used |= 1 << k;
                n.a.ring = k;
                done(n, i, u, depth);
                if(win) return;
              }
          if(!GHOST && s.a.bag && s.a.mess == NO) {
            Sc n = s;
            n.a.bag--;
            n.a.mess = u;
            n.fix[1] = true;
            n.O[1] = 1ull << u;
            if(!w)
              for(int d = 0; d < 4; d++) {
                int v = m.nb[u][d];
                if(v >= 0 && v != s.a.c && !isP(m, s.a, v)) n.O[1] |= 1ull << v;
              }
            run(n, depth + 1);
            if(win) return;
          }
        }
      }
      if(GHOST && i == 1 && s.a.bag && (!ONLY || TURN <= ONLY)) {
        u64 had = 0, o = 0;
        for(int j = 0; j < t; j++) had |= 1ull << q[j];
        vector<int> via, from;
        u64 s2 = 0;
        auto add = [&](int v) {
          if(v < 0 || (s2 >> v & 1) || v == s.a.c || isP(m, s.a, v)) return;
          s2 |= 1ull << v;
          if(!(had >> v & 1)) o |= 1ull << v;
          via.push_back(v);
        };
        for(int n = 0; n < SP[1]; n++) {
          from = via;
          via.clear();
          for(int j = 0; j < t; j++)
            if(dd[j] == n && q[j] != EX)
              for(int d = 0; d < 4; d++) add(m.tr[q[j]][d]);
          for(int u : from)
            if(u != EX)
              for(int d = 0; d < 4; d++) add(m.nb[u][d]);
          if(n < SP[1] - 1) {
            Sc g = s;
            g.a.bag = 0;
            for(int u : via)
              if(u != EX) {
                act(g, 1, u, 0, depth);
                if(win) return;
              }
          }
        }
        if(o) {
          Sc n = s;
          n.a.bag = 0;
          n.fix[1] = true;
          n.O[1] = o;
          run(n, depth + 1);
          if(win) return;
        }
      }
      if(s.a.nap && i != 1) {
        int d2[N], q2[N], t2;
        walk(m, s.a, s0.e[i], SP[i], 0, d2, q2, t2);
        u64 o = 0;
        for(int j = 0; j < t2; j++)
          if(j && (B >> q2[j] & 1)) {
            int d3[N], q3[N], t3;
            o |= walk(m, s.a, q2[j], SP[i] - d2[j], 0, d3, q3, t3);
          }
        if(o) {
          Sc n = s;
          n.a.nap = 0;
          n.fix[i] = true;
          n.O[i] = o;
          if(i == 0) n.act0 = true;
          n.O[1] = 0;
          for(int j = 0; j < 3; j++)
            if(j != i && j != 1 && !n.fix[j]) n.O[j] = 0;
          run(n, depth + 1);
          if(win) return;
        }
      }
    }
  }
};
void ends(const Map &m, const St &a, int left, Fl f, vector<St> &out, bool &win, bool prune = true) {
  win = false;
  Gen g{m, a, left, f, out, win, prune};
  Sc s;
  s.a = a;
  g.run(s, 0);
}
struct HS {
  static const int BITS = 20;
  vector<u64> k;
  vector<int> e;
  int ep = 0;
  HS() : k(1 << BITS), e(1 << BITS, 0) {}
  void reset() { ep++; }
  bool add(u64 x) {
    u64 h = (x * 0x9E3779B97F4A7C15ull) >> (64 - BITS);
    while(e[h] == ep) {
      if(k[h] == x) return false;
      h = (h + 1) & ((1 << BITS) - 1);
    }
    e[h] = ep;
    k[h] = x;
    return true;
  }
} hs[6];
St first(const Map &m) {
  St s;
  memset(&s, 0, sizeof s);
  for(int i = 0; i < 3; i++) {
    s.e[i] = m.e[i];
    s.p[i] = i < m.np ? m.p[i] : 0;
  }
  s.c = m.c;
  s.ring = 7;
  s.bag = PAPER ? BAG : 0;
  s.mess = NO;
  s.nap = NAP;
  s.face = CHIEF ? facing(m, m.p[0]) : 0;
  s.hand = CLOCK ? m.h0 : 4;
  return s;
}
int fastest(const Map &m, St s, int cap, Fl f, int LIM) {
  // at[t] 是第 t 回合會碰到的局面。被打卡鐘照到會多跳幾回合，所以要分開放，各用一張表記看過的
  const int K = JUMP + 2;
  vector<vector<St>> at(cap + 1);
  vector<St> tmp;
  for(int k = 0; k < K; k++) hs[k].reset();
  at[1].push_back(s);
  for(int t = 1; t <= cap; t++) {
    TURN = t;
    for(auto &a : at[t]) {
      tmp.clear();
      bool w;
      ends(m, a, cap - t + 1, f, tmp, w);
      if(w) return t;
      for(auto &n : tmp) {
        int u = t + 1 + n.pen;
        n.pen = 0;
        if(u > cap || !hs[u % K].add(key(n))) continue;
        at[u].push_back(n);
        if((int)at[u].size() > LIM) return -1;
      }
    }
    vector<St>().swap(at[t]);
    hs[t % K].reset();
  }
  return 99;
}
unordered_map<u64, int> memo[20];
long work;
const long CAP = 60000;
bool canWin(const Map &m, const St &s, int left) {
  if(left < 1) return false;
  for(int i = 0; i < 3; i++)
    if(s.e[i] != OUT && ((i == 1 ? hd(m, s, s.e[i]) : m.D[s.e[i]][EX]) + SP[i] - 1) / SP[i] > left) return false;
  u64 k = key(s);
  auto it = memo[left].find(k);
  if(it != memo[left].end()) return it->second;
  work++;
  vector<St> o;
  bool w;
  ends(m, s, left, Fl(), o, w);
  if(!w) {
    auto f = [&](const St &x) {
      int r = 0;
      for(int i = 0; i < 3; i++)
        if(x.e[i] != OUT) r += m.D[x.e[i]][EX] * (i ? 1 : 3);
      return r;
    };
    vector<pair<int, int>> ord;
    for(int i = 0; i < (int)o.size(); i++) ord.push_back({f(o[i]), i});
    sort(ord.begin(), ord.end());
    for(auto &q : ord) {
      if(work > CAP) break;
      St z = o[q.second];
      int cost = 1 + z.pen;
      z.pen = 0;
      if(canWin(m, z, left - cost)) {
        w = true;
        break;
      }
    }
  }
  memo[left][k] = w;
  return w;
}
void opening(const Map &m, int last, double *pct) {
  for(auto &x : memo) x.clear();
  work = 0;
  vector<pair<St, int>> cur{{first(m), last}}; /* 局面、還剩幾回合 */
  for(int t = 0; t < 4; t++) {
    double sum = 0;
    int n = 0;
    vector<pair<St, int>> nxt;
    for(auto &[a, left] : cur) {
      vector<St> o;
      bool w;
      ends(m, a, left, Fl(), o, w, false);
      if(w) continue;
      set<u64> S;
      vector<St> u;
      for(auto &x : o)
        if(S.insert(key(x) + x.pen).second) u.push_back(x);
      if(u.empty()) continue;
      shuffle(u.begin(), u.end(), rng);
      if(u.size() > 40) u.resize(40);
      int ok = 0;
      for(auto &x : u) {
        int l = left - 1 - x.pen;
        x.pen = 0;
        if(canWin(m, x, l)) {
          ok++;
          nxt.push_back({x, l});
        }
      }
      sum += ok / (double)u.size();
      n++;
      if(work > CAP) return;
    }
    pct[t] = n ? sum / n : 0;
    shuffle(nxt.begin(), nxt.end(), rng);
    if(nxt.size() > 5) nxt.resize(5);
    cur = nxt;
    if(cur.empty()) {
      for(int k = t + 1; k < 4; k++) pct[k] = 0;
      return;
    }
  }
}
bool okay(Map &m) {
  prep(m);
  int fl = 0, gates = 0;
  for(int i = 0; i < N; i++)
    if(!wall(m.g[i])) {
      fl++;
      gates += gd(m.g[i]) >= 0;
      if(m.D[i][EX] == 99) return false;
    }
  if(HALL ? fl > 54 || fl < 44 : fl > 47 || fl < 32) return false;
  if(GATE && (gates < 1 || gates > 3)) return false;
  auto fr = [&](int x) { return x != EX && m.g[x] == '.'; };
  set<int> S;
  for(int i = 0; i < 3; i++) {
    if(!fr(m.e[i]) || !S.insert(m.e[i]).second) return false;
  }
  for(int k = 0; k < m.np; k++)
    if(!fr(m.p[k]) || !S.insert(m.p[k]).second) return false;
  if(m.c != NO && (!fr(m.c) || !S.insert(m.c).second)) return false;
  // 門要是直的通道：前後是路，左右是牆，看起來才像一扇門
  for(int i = 0; i < N; i++) {
    int d = gd(m.g[i]);
    if(d < 0) continue;
    if(m.near[i][d] < 0 || m.near[i][(d + 2) % 4] < 0 || m.near[i][(d + 1) % 4] >= 0 || m.near[i][(d + 3) % 4] >= 0) return false;
  }
  // 打卡鐘至少要照得到兩個方向，加起來五格以上。給魔王撞的鐘可以在走道盡頭，只照得到一個方向
  if(CLOCK) {
    if(m.g[m.clk] != 'T') return false;
    int ways = 0, sum = 0;
    for(int d = 0; d < 4; d++) {
      ways += m.rn[d] > 0;
      sum += m.rn[d];
    }
    if(ways < (BOSS ? 1 : 2) || sum < (BOSS ? 3 : 5)) return false;
  }
  for(int k = 0; k < m.npc; k++) {
    if(m.g[m.pc[k]] != 'M') return false;
    int n = 0;
    for(int d = 0; d < 4; d++) n += m.near[m.pc[k]][d] >= 0;
    if(!n) return false;
    for(int j = 0; j < k; j++)
      if(abs(m.pc[k] / W - m.pc[j] / W) + abs(m.pc[k] % W - m.pc[j] % W) < 4) return false;
  }
  int d0 = m.D[m.e[0]][8], d1 = m.X1[m.e[1]], d2 = m.D[m.e[2]][8];
  if(d0 < 3 || d0 > 7 || d1 < 4 || d1 > 12 || d2 < 5 || d2 > 17) return false;
  for(int i = 0; i < 3; i++) {
    for(int k = 0; k < m.np; k++)
      if(m.D[m.p[k]][m.e[i]] < 3) return false;
    for(int j = 0; j < i; j++)
      if(m.D[m.e[i]][m.e[j]] < 2) return false;
  }
  if(m.c != NO)
    for(int k = 0; k < m.np; k++)
      if(m.D[m.p[k]][m.c] < (k ? 1 : 3)) return false;
  for(int i = 1; i < 3; i++) {
    int u = m.e[i];
    for(int s = 0; s < 2; s++) {
      for(int d = 0; d < 4; d++) {
        int v = (i == 1 ? m.nb1 : m.nb)[u][d];
        if(v >= 0 && (i == 1 ? m.X1[v] < m.X1[u] : m.D[v][8] < m.D[u][8])) {
          u = v;
          break;
        }
      }
      if(u == m.e[0]) return false;
    }
  }
  if(NAP && (m.D[m.e[0]][m.e[1]] < 3 || m.D[m.e[2]][m.e[1]] < 4)) return false;
  if(BOSS) {
    int run = 0;
    for(int d = 0; d < 4; d++)
      if(m.nb[m.c][(d + 2) % 4] >= 0) {
        int w = m.c, k = 0;
        while(m.nb[w][d] >= 0 && m.nb[w][d] != EX) {
          w = m.nb[w][d];
          k++;
        }
        run = max(run, k);
      }
    if(run < 3) return false;
  }
  return true;
}
// 打卡鐘可以掛在哪些牆上。有魔王的話，只挑他推兩次以內撞得到的
vector<int> spots(const Map &m) {
  vector<int> w;
  if(!BOSS) {
    for(int i = 0; i < N; i++)
      if(m.g[i] == '#') w.push_back(i);
    return w;
  }
  vector<int> q{m.c};
  for(size_t i = 0; i < q.size() && i < 5; i++)
    for(int d = 0; d < 4; d++) {
      int x = q[i], y, b = m.side[x][d ^ 2];
      if(b < 0 || wall(m.g[b])) continue;
      while((y = m.side[x][d]) >= 0 && !wall(m.g[y])) x = y;
      if(x == q[i]) continue;
      if(y >= 0 && m.g[y] == '#') w.push_back(y);
      if(!i) q.push_back(x);
    }
  return w;
}
bool gen(Map &m) {
  char g[H][W];
  for(int r = 0; r < H; r++)
    for(int c = 0; c < W; c++) g[r][c] = (r % 2 || c % 2) ? '#' : '.';
  struct E {
    int r, c, a, b;
  };
  vector<E> es;
  for(int r = 0; r < H; r += 2)
    for(int c = 0; c < W; c += 2) {
      if(c < 8) es.push_back({r, c + 1, r * 9 + c, r * 9 + c + 2});
      if(r < 6) es.push_back({r + 1, c, r * 9 + c, (r + 2) * 9 + c});
    }
  shuffle(es.begin(), es.end(), rng);
  int p[N];
  iota(p, p + N, 0);
  function<int(int)> f = [&](int x) { return p[x] == x ? x : p[x] = f(p[x]); };
  vector<E> rest;
  for(auto &e : es) {
    int a = f(e.a), b = f(e.b);
    if(a != b) {
      p[a] = b;
      g[e.r][e.c] = '.';
    } else rest.push_back(e);
  }
  int n = (HALL ? 6 : 2) + ri(HALL ? 7 : 5);
  for(int k = 0; k < n && k < (int)rest.size(); k++) {
    char ch = '.';
    if(GATE && k < 1 + ri(2)) ch = rest[k].r % 2 ? "^v"[ri(2)] : "><"[ri(2)];
    g[rest[k].r][rest[k].c] = ch;
  }
  if(HALL) {
    int z = 2 + ri(4);
    while(z--) {
      int r = 1 + 2 * ri(3), c = 1 + 2 * ri(4);
      g[r][c] = '.';
    }
  }
  m.np = SPLIT ? 3 : 1;
  m.npc = PCN;
  vector<int> fr, wl;
  for(int i = 0; i < N; i++) {
    m.g[i] = g[i / W][i % W];
    if(m.g[i] == '.' && i != EX) fr.push_back(i);
    if(m.g[i] == '#') wl.push_back(i);
  }
  shuffle(wl.begin(), wl.end(), rng);
  for(int k = 0; k < m.npc; k++) {
    m.pc[k] = wl[k];
    m.g[wl[k]] = 'M';
  }
  if(CLOCK) {
    m.clk = wl[m.npc];
    m.g[m.clk] = 'T';
    m.h0 = ri(4);
  }
  for(int tr = 0; tr < 60; tr++) {
    shuffle(fr.begin(), fr.end(), rng);
    for(int i = 0; i < 3; i++) m.e[i] = fr[i];
    for(int k = 0; k < m.np; k++) m.p[k] = fr[3 + k];
    m.c = CHEST || BOSS ? fr[6] : NO;
    if(okay(m)) return true;
  }
  return false;
}
bool tweak(Map &m) {
  int n = 1 + (ri(3) == 0);
  while(n--) {
    if(CLOCK && ri(6) == 0) {
      if(ri(2)) {
        m.h0 = ri(4);
        continue;
      }
      m.g[m.clk] = '#';
      prep(m);
      auto w = spots(m);
      if(w.empty()) return false;
      m.g[m.clk = w[ri(w.size())]] = 'T';
      continue;
    }
    auto mv = [&](int &x) {
      if(ri(3)) {
        int d = ri(4), v = m.side[x][d];
        if(v >= 0) x = v;
        v = m.side[x][d];
        if(ri(2) && v >= 0) x = v;
      } else x = ri(N);
    };
    int k = ri(9 + (m.npc ? 2 : 0) + (GATE ? 2 : 0));
    if(k < 3) mv(m.e[k]);
    else if(k == 3) mv(m.p[ri(m.np)]);
    else if(k == 4 && m.c != NO) mv(m.c);
    else if(k >= 9 && m.npc) {
      int j = ri(m.npc), x = m.pc[j];
      mv(x);
      if(m.g[x] != '#') return false;
      m.g[m.pc[j]] = '#';
      m.pc[j] = x;
      m.g[x] = 'M';
    } else if(k >= 9) {
      int i;
      do i = ri(N);
      while((i / 9 % 2) == (i % 9 % 2));
      if(m.g[i] == 'T') return false;
      m.g[i] = i / 9 % 2 ? "^v"[ri(2)] : "><"[ri(2)];
    } else {
      int i;
      do i = ri(N);
      while(HALL && ri(3) == 0 ? !(i / 9 % 2 && i % 9 % 2) : (i / 9 % 2) == (i % 9 % 2));
      if(m.g[i] == 'M' || m.g[i] == 'T') return false;
      m.g[i] = m.g[i] == '#' ? '.' : '#';
    }
  }
  return okay(m);
}
// 亂玩一局：每人往出口走到最近又安全的格子，一成機率亂走；聞得到就有一半機率放便當，旁邊有電腦也有一半機率按
bool romp(const Map &m, int last) {
  St a = first(m);
  auto R = [] { return (rng() >> 11) * (1.0 / (1ull << 53)); };
  for(int t = 1; t <= last; t++) {
    St best = a;
    bool okk = false;
    for(int tr = 0; tr < 2 && !okk; tr++) {
      St s = a;
      int od[3] = {0, 1, 2};
      shuffle(od, od + 3, rng);
      bool pressed = false;
      for(int j = 0; j < 3; j++) {
        int i = od[j];
        if(s.e[i] == OUT || (i == 1 && s.nap)) continue;
        int st = SP[i];
        if(!GHOST && i == 1 && s.bag && s.mess == NO) {
          bool n = false;
          for(int k = 0; k < m.np; k++)
            if((!SPLIT || k == 2) && s.p[k] != NO && m.D[s.p[k]][s.e[1]] <= 4 && !s.rest[k]) n = true;
          if(n && R() < .5) {
            s.bag = 0;
            s.mess = s.e[1];
            st--;
          }
        }
        if(i == 1 && CALLS && s.ring >= 3 && R() < .5) {
          int k = ri(m.npc);
          if(!(s.used >> k & 1)) {
            s.used |= 1 << k;
            s.ring = k;
            continue;
          }
        }
        if(PRESS && !s.rung && R() < .5) {
          bool hit = false;
          for(int d = 0; d < 4; d++)
            for(int k = 0; k < m.npc; k++)
              if(m.side[s.e[i]][d] == m.pc[k] && !hit) {
                s.rung = 1;
                s.ring = 1 - k;
                hit = true;
                if(i == 0) pressed = true;
              }
          if(hit) continue;
        }
        if(BOSS && s.c != NO && !s.fight && R() < .5) {
          bool hit = false;
          for(int d = 0; d < 4 && !hit; d++)
            if(m.nb[s.e[i]][d] == s.c) {
              int c = s.c;
              while(true) {
                int x = m.nb[c][d];
                if(x < 0 || x == EX || isP(m, s, x) || x == s.mess || x == s.e[0] || x == s.e[1] || x == s.e[2]) break;
                c = x;
              }
              if(c != s.c) {
                int v = s.c;
                s.c = c;
                s.e[i] = v;
                hit = true;
                if(CLOCK && s.hand < 4 && m.side[c][d] == m.clk) ring(m, s);
              }
            }
          if(hit) continue;
        }
        int dd[2 * N], q[2 * N], tt;
        walk(m, s, s.e[i], st, 0, dd, q, tt, i);
        int t0 = tt;
        if(GHOST && i == 1 && s.bag) {
          u64 s2 = 0;
          vector<int> via, from;
          auto add = [&](int v) {
            if(v < 0 || (s2 >> v & 1) || v == s.c || isP(m, s, v)) return;
            s2 |= 1ull << v;
            via.push_back(v);
            q[tt++] = v;
          };
          for(int n = 0; n < st; n++) {
            from = via;
            via.clear();
            for(int j = 0; j < t0; j++)
              if(dd[j] == n && q[j] != EX)
                for(int d = 0; d < 4; d++) add(m.tr[q[j]][d]);
            for(int u : from)
              if(u != EX)
                for(int d = 0; d < 4; d++) add(m.nb[u][d]);
          }
        }
        int good[2 * N], ng = 0, lit[2 * N], nl = 0, all[2 * N], na = 0; /* lit 是會被打卡鐘照到的，沒別的選擇才走 */
        for(int x = 0; x < tt; x++) {
          int v = q[x];
          if(v != EX && v != s.e[i] && (v == s.e[0] || v == s.e[1] || v == s.e[2])) continue;
          St z = s;
          z.e[i] = v == EX ? OUT : v;
          if(x >= t0) z.bag = 0;
          all[na++] = x;
          bool h0 = z.e[0] == a.e[0] && !pressed;
          if(z.e[0] == OUT && z.e[1] == OUT && z.e[2] == OUT) { return true; }
          if(heroes(m, z, h0)) (z.pen ? lit[nl++] : good[ng++]) = x;
        }
        int *L = ng ? good : nl ? lit : all, n = ng ? ng : nl ? nl : na;
        int pickv = L[ri(n)];
        if(R() >= .1) {
          int bd = 999;
          for(int x = 0; x < n; x++) {
            int d = i == 1 ? (L[x] >= t0 ? m.X1[q[L[x]]] : hd(m, s, q[L[x]])) : m.D[q[L[x]]][EX];
            if(d < bd || (d == bd && ri(2))) {
              bd = d;
              pickv = L[x];
            }
          }
        }
        if(pickv >= t0) s.bag = 0;
        s.e[i] = q[pickv] == EX ? OUT : q[pickv];
      }
      St z = s;
      if(heroes(m, z, z.e[0] == a.e[0] && !pressed)) {
        okk = true;
        best = z;
      }
    }
    if(!okk) return false;
    a = best;
    t += a.pen;
    a.pen = 0;
  }
  return false;
}
double fun(const Map &m, int last, int n = 80) {
  int w = 0;
  for(int k = 0; k < n; k++) w += romp(m, last);
  return double(w) / n;
}
struct Res {
  double sc = -99, win = 0;
  int f = 0, last = 0, b[6] = {}, nb = 0;
  double q[4] = {};
};
int gap(int b, int f) { return b == 99 ? 4 : max(0, b - f); }
static const int FM = getenv("FM") ? atoi(getenv("FM")) : 8, GAP = getenv("GAP") ? atoi(getenv("GAP")) : 3, DELAY = getenv("DELAY") ? atoi(getenv("DELAY")) : 1;
static const double WIN = getenv("WIN") ? atof(getenv("WIN")) : .66;
Res rate(const Map &m, double floor) {
  Res r{};
  r.sc = -2;
  int low = max({m.D[m.e[0]][8], (m.X2[m.e[1]] + 1) / 2, (m.D[m.e[2]][8] + 2) / 3});
  const int LIM = getenv("LIM") ? atoi(getenv("LIM")) : 6000;
  int f = fastest(m, first(m), min(9, low + 4), Fl(), LIM);
  if(f < 0) {
    r.sc = -20;
    return r;
  }
  if(f < 6 || f > FM) {
    r.sc = f == 99 ? -15 : f - 10;
    return r;
  }
  r.f = f;
  r.last = f + SPARE;
  St s0 = first(m);
  vector<function<int()>> A;
  // 公會長不追人，要確定他真的擋得到路：沒有他的話，至少快 DELAY 回合
  if(CHIEF) {
    St s = s0;
    s.p[0] = 0;
    while(!wall(m.g[s.p[0]])) s.p[0]++;
    s.rest[0] = 200;
    if(f - fastest(m, s, f, Fl(), LIM) < DELAY) return r;
  }
  static const int CLK = getenv("CLOCK") ? atoi(getenv("CLOCK")) : 1;
  // 有魔王又有鐘的關卡，撞鐘要至少快 GAP 回合
  if(CLOCK && BOSS) {
    MUTE = true;
    int x = fastest(m, s0, f + GAP - 1, Fl(), LIM);
    MUTE = false;
    if(x - f < GAP) return r;
  } else if(CLOCK && CLK) {
    St s = s0;
    s.hand = 4;
    if(f - fastest(m, s, f, Fl(), LIM) < CLK) return r;
  }
  Fl np;
  np.pc = false;
  auto gate = [&](char to) {
    Map z = m;
    for(int i = 0; i < N; i++)
      if(gd(z.g[i]) >= 0) z.g[i] = to;
    prep(z);
    return fastest(z, s0, r.last, Fl(), LIM);
  };
  // 有魔王又有鐘的關卡，一定要撞鐘才過得了
  if(BOSS && CLOCK)
    A.push_back([&] {
      MUTE = true;
      int x = fastest(m, s0, r.last, Fl(), LIM);
      MUTE = false;
      return x;
    });
  if(PAPER)
    A.push_back([&] {
      St s = s0;
      s.bag = 0;
      return fastest(m, s, r.last, Fl(), LIM);
    });
  if(SLIME)
    A.push_back([&] {
      Map z = m;
      SLIME = false;
      prep(z);
      int x = fastest(z, s0, r.last, Fl(), LIM);
      SLIME = true;
      return x;
    });
  if(LATE && GHOST)
    A.push_back([&] {
      ONLY = LATE;
      int x = fastest(m, s0, r.last, Fl(), LIM);
      ONLY = 0;
      return x;
    });
  if(CHEST || BOSS)
    A.push_back([&] {
      St s = s0;
      s.c = NO;
      return fastest(m, s, r.last, Fl(), LIM);
    });
  if(PCN) A.push_back([&] { return fastest(m, s0, r.last, np, LIM); });
  if(GATE)
    A.push_back([&] {
      int x = gate('#');
      return x < 0 || x == 99 ? x : max(x, gate('.'));
    });
  if((NAP || CHIEF || CLOCK) && A.empty()) A.push_back([&] { return 99; });
  r.nb = A.size();
  double s = 0, U = 24. / r.nb / 4, rest = 24;
  for(int i = 0; i < r.nb; i++) {
    r.b[i] = A[i]();
    if(r.b[i] < 0) return r;
    s += gap(r.b[i], f) * U;
    rest -= 4 * U;
    if(s + rest < floor) return r;
  }
  r.sc = s;
  bool all = r.b[0] - f >= GAP;
  for(int i = 1; i < r.nb; i++) all &= r.b[i] - f >= 1;
  if(all) {
    opening(m, r.last, r.q);
    if(work > CAP) {
      r.sc = s - 2;
      return r;
    }
    r.win = fun(m, r.last);
    r.sc = 26 + s / 4 + min(r.win, .85) * 60 + r.q[0] * 10 + r.q[1] * 8 + r.q[2] * 10 + r.q[3] * 12;
  }
  return r;
}
string text(const Map &m) {
  string s;
  for(int i = 0; i < N; i++) {
    if(i && i % 9 == 0) s += ' ';
    char ch = m.g[i];
    if(i == 8) ch = 'X';
    if(ch == 'T') ch = '0' + m.h0;
    if(i == m.c) ch = BOSS ? 'D' : 'C';
    for(int k = 0; k < m.np; k++)
      if(i == m.p[k]) ch = SPLIT ? "KWA"[k] : CHIEF ? 'R' : 'P';
    for(int k = 0; k < 3; k++)
      if(i == m.e[k]) ch = k == 1 ? WHO : "GBI"[k];
    s += ch;
  }
  return s;
}
// 第二位員工有什麼本事
void hire(char who, int bag) {
  WHO = who;
  NAP = who == 'Z';
  CALLS = who == 'V';
  SLIME = who == 'S';
  COOK = who == 'F';
  GHOST = who == 'Y';
  BAG = bag;
  PAPER = bag > 0;
}
// 組合寫成六個字，例如 YK-2gh：員工、冒險者 P 一起走或 K 分頭或 R 公會長、C 寶箱或 D 魔王、電腦台數、g 單向門、h 牆比較少。沒有的寫 - 或 0
void pickSet(const string &F) {
  hire(toupper(F[0]), strchr("BFY", F[0]) ? 1 : 0);
  SPLIT = F[1] == 'K';
  CHIEF = F[1] == 'R';
  CHEST = F[2] == 'C';
  BOSS = F[2] == 'D';
  PCN = F[3] - '0';
  PRESS = PCN && !CALLS;
  GATE = F[4] == 'g';
  HALL = F[5] == 'h';
  CLOCK = F.size() > 6;
}
// 從地圖看有哪些東西
void readSet(const string &map, int bag) {
  auto has = [&](char c) { return map.find(c) != string::npos; };
  char who = 'B';
  for(char c : string("ZVSFY"))
    if(has(c)) who = c;
  hire(who, bag);
  SPLIT = has('K');
  CHIEF = has('R');
  CHEST = has('C');
  BOSS = has('D');
  PCN = count(map.begin(), map.end(), 'M');
  PRESS = PCN && !CALLS;
  GATE = map.find_first_of("^>v<") != string::npos;
  CLOCK = map.find_first_of("0123") != string::npos;
}
bool parse(const char *t, Map &m) {
  m.np = SPLIT ? 3 : 1;
  m.npc = 0;
  m.c = NO;
  for(int i = 0; i < N; i++) {
    char c = t[i + i / 9];
    m.g[i] = c == 'M' || c == '#' || gd(c) >= 0 ? c : '.';
    if(c >= '0' && c <= '3') {
      m.g[i] = CLOCK ? 'T' : '#';
      m.clk = i;
      m.h0 = c - '0';
    }
    if(c == 'M') m.pc[m.npc++] = i;
    if(c == 'G') m.e[0] = i;
    if(strchr("BZVSFY", c)) m.e[1] = i;
    if(c == 'I') m.e[2] = i;
    if(c == 'P' || c == 'K' || c == 'R') m.p[0] = i;
    if(c == 'W') m.p[1] = i;
    if(c == 'A') m.p[2] = i;
    if(c == 'C' || c == 'D') m.c = i;
  }
  prep(m);
  return true;
}
// 一行一張地圖：期限 幾次本事 地圖。印出這支程式算的最快回合，拿去跟遊戲的規則對
int check() {
  int last, bag;
  string map;
  while(cin >> last >> bag && getline(cin >> ws, map)) {
    readSet(map, bag);
    Map m;
    parse(map.c_str(), m);
    cout << fastest(m, first(m), last, Fl(), 1 << 19) << "\n";
  }
  return 0;
}
// 合格的地圖：每樣東西都用得到，開頭幾回合不容易走死，小心亂走也常常過得了
bool fit(const Res &b) {
  bool all = b.nb > 0 && b.b[0] - b.f >= GAP;
  for(int i = 0; i < b.nb; i++) all &= b.b[i] - b.f >= 1;
  return all && b.win >= WIN && b.q[0] >= .85 && b.q[1] >= .6 && b.q[2] >= .7 && b.q[3] >= .5;
}
string report(const string &set, const Res &b, const Map &m) {
  char h[200];
  snprintf(h, 200, "%s %d/%d %d %d %.1f %.2f/%.2f/%.2f/%.2f/%.2f ", set.c_str(), b.b[0], b.b[1], b.f, b.last, b.sc, b.q[0], b.q[1], b.q[2], b.q[3], b.win);
  return h + text(m);
}
// 給現成的地圖掛鐘：一行一張（幾次本事 地圖），隨機挑一張，試幾面牆和指針的方向，合格的就印出來
// 有魔王的地圖，只試他兩次以內滑得到的牆
int hang(int seed, double sec) {
  rng.seed(seed * 7000003ull + 77);
  auto t0 = chrono::steady_clock::now();
  auto now = [&] { return chrono::duration<double>(chrono::steady_clock::now() - t0).count(); };
  vector<pair<int, string>> l;
  int bag;
  string map;
  while(cin >> bag && getline(cin >> ws, map)) l.push_back({bag, map});
  long n = 0, hit = 0;
  while(l.size() && now() < sec) {
    auto &[bag, map] = l[ri(l.size())];
    readSet(map, bag);
    Map m;
    parse(map.c_str(), m);
    static const bool SHUF = getenv("SHUF") != 0;
    if(SHUF) {
      vector<int> f;
      for(int i = 0; i < N; i++)
        if(m.g[i] == '.' && i != EX) f.push_back(i);
      shuffle(f.begin(), f.end(), rng);
      for(int k = 0; k < 3; k++) m.e[k] = f[k];
      for(int k = 0; k < m.np; k++) m.p[k] = f[3 + k];
      if(m.c != NO) m.c = f[6];
    }
    vector<int> w = spots(m);
    if(w.empty()) continue;
    double best = 0;
    string line;
    CLOCK = true;
    for(int k = BOSS ? 24 : 16; k-- && now() < sec;) {
      Map x = m;
      x.clk = w[ri(w.size())];
      x.g[x.clk] = 'T';
      x.h0 = ri(4);
      if(!okay(x)) continue;
      Res b = rate(x, -1);
      n++;
      if(fit(b) && b.sc > best) {
        best = b.sc;
        line = report(string(1, WHO) + (SPLIT ? 'K' : CHIEF ? 'R' : 'P') + (CHEST ? 'C' : BOSS ? 'D' : '-') + char('0' + PCN) + (GATE ? "g-t" : "--t"), b, x);
      }
    }
    if(line.size()) {
      hit++;
      puts(line.c_str());
      fflush(stdout);
    }
  }
  fprintf(stderr, "試了 %ld 種掛法，找到 %ld 張\n", n, hit);
  return 0;
}
int main(int c, char **v) {
  if(c == 2 && string(v[1]) == "check") return check();
  if(c == 4 && string(v[1]) == "hang") return hang(atoi(v[2]), atof(v[3]));
  if(c < 4) {
    puts("用法：search 組合 種子 秒 [起點地圖檔]，或 search hang 種子 秒，或 search check");
    return 1;
  }
  const string set = v[1];
  if(!(set.size() == 6 || (set.size() == 7 && set[6] == 't')) || !strchr("BbZVSFY", set[0])) {
    puts("組合要六個字，例如 YP-0--，有打卡鐘就在後面加 t");
    return 1;
  }
  pickSet(set);
  rng.seed(atoi(v[2]) * 7000003ull + 77);
  double sec = atof(v[3]);
  auto t0 = chrono::steady_clock::now();
  auto now = [&] { return chrono::duration<double>(chrono::steady_clock::now() - t0).count(); };
  long n = 0, runs = 0, hit = 0;
  vector<string> seeds;
  if(c > 4) {
    ifstream f(v[4]);
    string l;
    while(getline(f, l))
      if(l.size() == 69) seeds.push_back(l);
  }
  while(now() < sec) {
    Map m;
    bool got = false;
    Res a;
    for(int k = 0; k < 12 && now() < sec; k++) {
      Map x;
      if(seeds.size() && ri(12)) {
        const string &sd = seeds[ri(seeds.size())];
        bool g = false;
        for(int z = 0; z < 200 && !g; z++) {
          parse(sd.c_str(), x);
          x.np = SPLIT ? 3 : 1;
          auto fr = [&] {
            int i;
            do i = ri(N);
            while(x.g[i] != '.' || i == EX);
            return i;
          };
          if(!GATE)
            for(int i = 0; i < N; i++)
              if(gd(x.g[i]) >= 0) x.g[i] = '.';
          if(SPLIT)
            for(int k = 1; k < 3; k++) x.p[k] = fr();
          if(CHEST || BOSS) {
            if(x.c == NO || ri(2)) x.c = fr();
          } else x.c = NO;
          if(PCN && x.npc != PCN) {
            for(int i = 0; i < N; i++)
              if(x.g[i] == 'M') x.g[i] = '#';
            x.npc = PCN;
            for(int k = 0; k < PCN; k++) {
              int i;
              do i = ri(N);
              while(x.g[i] != '#');
              x.pc[k] = i;
              x.g[i] = 'M';
            }
          }
          if(!PCN && x.npc) {
            for(int i = 0; i < N; i++)
              if(x.g[i] == 'M') x.g[i] = '#';
            x.npc = 0;
          }
          if(GATE) {
            bool any = false;
            for(int i = 0; i < N; i++) any |= gd(x.g[i]) >= 0;
            if(!any)
              for(int k = 1 + ri(2); k--;) {
                int i;
                do i = ri(N);
                while((i / 9 % 2) == (i % 9 % 2) || x.g[i] == 'M');
                x.g[i] = i / 9 % 2 ? "^v"[ri(2)] : "><"[ri(2)];
              }
          }
          if(HALL)
            for(int k = ri(6); k--;) {
              int i = ri(N);
              if(x.g[i] == '#') x.g[i] = '.';
            }
          // 起點地圖沒有鐘的話，隨便找一面牆掛上去
          int hung = 0;
          for(int i = 0; i < N; i++) hung += x.g[i] == 'T';
          if(CLOCK && !hung) {
            prep(x);
            auto w = spots(x);
            if(w.empty()) continue;
            x.clk = w[ri(w.size())];
            x.g[x.clk] = 'T';
            x.h0 = ri(4);
          }
          g = okay(x);
        }
        if(!g) continue;
        if(ri(2)) {
          Map y = x;
          if(tweak(y)) x = y;
        }
      } else if(!gen(x)) continue;
      Res b = rate(x, -1);
      n++;
      if(b.sc <= -15) continue;
      if(!got || b.sc > a.sc) {
        m = x;
        a = b;
        got = true;
      }
    }
    if(!got) continue;
    runs++;
    int stale = 0;
    double t1 = now(), t2 = 0, best = 0;
    string line;
    while(now() < sec && stale < (a.sc < 4 ? 90 : 500) && now() - t1 < (a.sc < 4 ? 3 : a.sc < 26 ? 16 : 26) && (!t2 || now() - t2 < 5)) {
      Map x = m;
      if(!tweak(x)) continue;
      Res b = rate(x, min(a.sc - 3.01, 16.));
      n++;
      if(fit(b) && b.sc > best) {
        best = b.sc;
        if(!t2) t2 = now();
        line = report(set, b, x);
      }
      if(b.sc >= a.sc - (ri(4) == 0 ? 3 : 0) && b.sc >= (a.sc >= 26 ? min(90., a.sc) : a.sc - 3)) {
        if(b.sc > a.sc + .01) stale = 0;
        else stale++;
        m = x;
        a = b;
      } else stale++;
    }
    if(line.size()) {
      hit++;
      puts(line.c_str());
      fflush(stdout);
    }
  }
  fprintf(stderr, "看過 %ld 張，起點 %ld 個，找到 %ld 張\n", n, runs, hit);
}
