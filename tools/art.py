"""把 art/ 的原圖去背、裁切、縮小，寫進 index.html。

執行：python3 tools/art.py
需要 Pillow：pip install pillow

檔名和規格見 docs/美術交接.md。同一張圖有 goblin.png 和 goblin-2.png 時，用數字最大的。
art/ 裡沒有的圖，遊戲會繼續用程式畫的暫用圖，所以可以一張一張換。
anim- 開頭的是 2×2 的動作分解圖，會切成 4 格、對齊腳底，排成一列。
"""
import base64, io, json, re, sys
from pathlib import Path
from PIL import Image, ImageChops, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
# 背景透明的圖。畫布寬、高，輸出倍率，主體可以佔的範圍（左、上、右、下）。
# 主體會等比例縮放到範圍內，左右置中，腳對齊下緣。位置或大小不對時改這裡。
# 最後多一個 True 的，會拉到剛好塞滿整個範圍。
CUTOUT = {
    'golem-statue':  (100, 100, 2.56, (8, 11, 92, 91)),
    'golem-walk':    (100, 100, 2.56, (8, 11, 92, 91)),
    'goblin':        (100, 100, 2.56, (4, 15, 96, 91)),
    'imp':           (100, 100, 2.56, (10, 14, 90, 91)),
    'cleaner':       (100, 100, 2.56, (6, 12, 94, 91)),
    'cleaner-sleep': (100, 100, 2.56, (4, 25.3, 96, 91)),  # 坐著本來就比較矮。上緣算過，讓傘蓋跟 cleaner 一樣大，醒來時才不會忽大忽小
    'bat':           (100, 100, 2.56, (8, 5, 92, 91)),
    'slime':         (100, 100, 2.56, (8, 5, 92, 91)),
    'chef':          (100, 100, 2.56, (6, 5, 94, 91)),
    'guard':         (100, 100, 2.56, (8, 5, 94, 90)),
    'chief':         (100, 100, 2.56, (3, 2, 97, 92)),
    'heroes':        (100, 100, 2.56, (2, 8, 98, 91)),
    'heroes-count':  (100, 100, 2.56, (2, 8, 98, 91)),
    'knight':        (100, 100, 2.56, (6, 8, 94, 91)),
    'mage':          (100, 100, 2.56, (6, 8, 94, 91)),
    'archer':        (100, 100, 2.56, (6, 8, 94, 91)),
    'boss':          (100, 100, 2.56, (3, 3, 97, 95)),
    'chest':         (100, 100, 2.56, (12, 24, 88, 84)),
    'chest-open':    (100, 100, 2.56, (6, 7.8, 94, 84)),  # 蓋子掀起來比較高。上緣算過，讓箱子跟關著的時候一樣大
    'prop-monitor':  (100, 100, 2.56, (10, 6, 90, 78)),
    'prop-papers':   (100, 100, 2.56, (18, 12, 82, 78)),
    'prop-plant':    (100, 100, 2.56, (18, 6, 82, 78)),
    'prop-cabinet':  (100, 100, 2.56, (18, 10, 82, 78)),
    'prop-lamp':     (100, 100, 2.56, (18, 6, 82, 78)),
    'prop-box':      (100, 100, 2.56, (18, 10, 82, 78)),
    'prop-mail':     (100, 100, 2.56, (18, 10, 82, 78)),
    'prop-cart':     (100, 100, 2.56, (16, 8, 82, 78)),
    'prop-scale':    (100, 100, 2.56, (18, 10, 82, 78)),
    'block-lamp':    (100, 100, 2.56, (1, 0, 99, 99), True),  # 整格的家具要剛好塞滿，旁邊不能露出地板
    'block-papers':  (100, 100, 2.56, (1, 0, 99, 99), True),
    'block-plant':   (100, 100, 2.56, (1, 0, 99, 99), True),
    'block-cabinet': (100, 100, 2.56, (1, 0, 99, 99), True),
    'block-box':     (100, 100, 2.56, (1, 0, 99, 99), True),
    'block-shelf':   (100, 100, 2.56, (1, 0, 99, 99), True),
    'block-scale':   (100, 100, 2.56, (1, 0, 99, 99), True),
    'block-mail':    (100, 100, 2.56, (1, 0, 99, 99), True),
    'block-pot':     (100, 100, 2.56, (1, 0, 99, 99), True),
    'block-fruit':   (100, 100, 2.56, (1, 0, 99, 99), True),
    'block-tea':     (100, 100, 2.56, (1, 0, 99, 99), True),
    'block-dish':    (100, 100, 2.56, (1, 0, 99, 99), True),
    'block-car':     (100, 100, 2.56, (1, 0, 99, 99), True),
    'block-cone':    (100, 100, 2.56, (1, 0, 99, 99), True),
    'block-hose':    (100, 100, 2.56, (1, 0, 99, 99), True),
    'block-meter':   (100, 100, 2.56, (1, 0, 99, 99), True),
    'block-board':   (100, 100, 2.56, (1, 0, 99, 99), True),
    'block-sword':   (100, 100, 2.56, (1, 0, 99, 99), True),
    'block-flag':    (100, 100, 2.56, (1, 0, 99, 99), True),
    'block-cup':     (100, 100, 2.56, (1, 0, 99, 99), True),
    'block-orb':     (100, 100, 2.56, (1, 0, 99, 99), True),
    'block-portrait': (100, 100, 2.56, (1, 0, 99, 99), True),
    'block-scroll':  (100, 100, 2.56, (1, 0, 99, 99), True),
    'block-seal':    (100, 100, 2.56, (1, 0, 99, 99), True),
    'prop-pot':      (100, 100, 2.56, (14, 8, 86, 78)),
    'prop-fruit':    (100, 100, 2.56, (18, 10, 82, 78)),
    'prop-tea':      (100, 100, 2.56, (18, 8, 84, 78)),
    'prop-dish':     (100, 100, 2.56, (18, 6, 84, 78)),
    'prop-car':      (100, 100, 2.56, (12, 14, 88, 78)),
    'prop-cone':     (100, 100, 2.56, (18, 10, 82, 78)),
    'prop-hose':     (100, 100, 2.56, (18, 8, 84, 78)),
    'prop-meter':    (100, 100, 2.56, (18, 8, 82, 78)),
    'prop-board':    (100, 100, 2.56, (12, 12, 88, 80)),
    'prop-sword':    (100, 100, 2.56, (18, 8, 84, 78)),
    'prop-flag':     (100, 100, 2.56, (18, 4, 82, 79)),
    'prop-cup':      (100, 100, 2.56, (16, 10, 84, 79)),
    'prop-portrait': (100, 100, 2.56, (9, 1, 91, 83)),   # 掛著的，比別的擺設大一點，下面的金框才看得到
    'prop-seal':     (100, 100, 2.56, (18, 8, 82, 79)),
    'prop-orb':      (100, 100, 2.56, (18, 8, 82, 79)),
    'prop-scroll':   (100, 100, 2.56, (14, 12, 86, 79)),
    'clock':         (100, 100, 4, (8, 8, 92, 92)),  # 時間和箭頭由程式畫，箭頭繞著 (50, 50) 轉，方框要置中
    'clock-off':     (100, 100, 4, (8, 8, 92, 92)),
    'bento':         (100, 100, 2.56, (12, 8, 88, 86)),
    'papers-floor':  (100, 100, 2.56, (8, 12, 92, 94)),
    'bus':           (374, 136, 2, (0, 0, 374, 136)),
}
# 鋪滿的圖：輸出的寬、高。從正中間裁出需要的比例；第三個數字是改從離上緣多少（圖高的幾分之幾）開始裁。
# 第四個數字是只用左邊多寬（圖寬的幾分之幾），中間的東西會往右移一點，才不會被時鐘的面板擋住。
COVER = {'skyline': (1500, 283), 'depot': (1500, 283, .255, .96), 'canteen': (1500, 283), 'garage': (1500, 283), 'guild': (1500, 283, .407), 'summit': (1500, 283, .32), 'portrait': (420, 420), **{'end-' + k: (840, 560) for k in ('win', 'win-cleaner', 'win-bat', 'win-slime', 'win-chef', 'win-guard', 'late', 'golem', 'goblin', 'imp', 'cleaner', 'bat', 'slime', 'chef', 'guard')}}
# 動作分解圖：對照哪張靜態圖、用哪一格來對大小（None 是用最高的一格）、再放大多少。
# 走路時會彎腰或伸直腿，最高的一格不一定跟站著一樣高。乘上最後的數字，頭和身高才會都跟靜態圖差不多，不會一走路就變小。
# 大小、腳底和左右位置都對齊那張靜態圖，開始和停止播放時才不會跳動。
ANIM = {
    'anim-goblin-walk':  ('goblin', None, 1.06),
    'anim-golem-walk':   ('golem-walk', None, 1.02),
    'anim-imp-walk':     ('imp', None, 1.06),
    'anim-cleaner-walk': ('cleaner', None, 1.03),
    'anim-bat-walk':     ('bat', None, 1.02),
    'anim-slime-walk':   ('slime', None, 1.08),
    'anim-chef-walk':    ('chef', None, 1.04),
    'anim-guard-walk':   ('guard', None, 1),
    'anim-chief-walk':   ('chief', None, 1.06),
    'anim-heroes-walk':  ('heroes', None, 1.03),
    'anim-knight-walk':  ('knight', None, 1.05),
    'anim-mage-walk':    ('mage', None, 1.08),
    'anim-archer-walk':  ('archer', None, 1.01),
    'anim-boss-fight':   ('boss', None, 1.06),
    'anim-golem-freeze': ('golem-statue', 3, 1),
    'anim-imp-push':     ('imp', 3, 1.2),
    'anim-heroes-count': ('heroes-count', None, 1.04),
    'anim-chest-open':   ('chest', 0, 1),
}
# 每一格離地多高，是身高的幾分之幾。沒寫的照原圖：差很多才算跳起來，差一點點就當成畫歪，拉回地面
LIFT = {'anim-archer-walk': (0, .1, 0, .1), 'anim-guard-walk': (0, .05, .03, 0)}
# 總機在公車上方飛，只有開場和結局用。翅膀每一格形狀都不一樣，所以位置和大小都對齊黃色的眼睛，兩張圖的身體才會一樣大
FLY = {'anim-bat-takeoff', 'anim-bat-fly'}
EYE = (64, 46, 16.5)  # 眼睛要放在每一格（120×110）的哪裡，還有多寬
PAD = 10  # 動作圖的每一格比靜態圖左、右、上各多留 10，手腳伸出去才不會被切掉
SKIP = {'00-lineup'}  # 定裝圖只給人看，不放進遊戲


def remove_background(im):
    """回傳去背後的圖。已經透明就照用；背景是單一純色就把那個顏色去掉。"""
    im = im.convert('RGBA')
    w, h = im.size
    corners = [im.getpixel(p) for p in ((0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1))]
    if all(c[3] < 16 for c in corners):
        return im
    # 沿著四邊檢查，擋掉畫出來的假透明格子
    edge = [im.getpixel((x, y)) for x in range(0, w, 7) for y in (0, h - 1)] + [im.getpixel((x, y)) for y in range(0, h, 7) for x in (0, w - 1)]
    key = corners[0][:3]
    if any(c[3] < 255 or max(abs(a - b) for a, b in zip(c, key)) > 24 for c in edge):
        raise ValueError('背景不是透明，也不是單一純色')
    rgb = im.convert('RGB')
    r, g, b = ImageChops.difference(rgb, Image.new('RGB', im.size, key)).split()
    far = ImageChops.lighter(ImageChops.lighter(r, g), b)
    alpha = far.point([max(0, min(255, (v - 24) * 4)) for v in range(256)]).filter(ImageFilter.MinFilter(5))
    rgb.putalpha(alpha)
    return rgb


def cutout(im, width, height, zoom, box, fill=False):
    im = remove_background(im)
    found = im.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox()
    if not found:
        raise ValueError('去背後整張是空的')
    notes = []
    if found[0] <= 1 or found[1] <= 1 or found[2] >= im.width - 1 or found[3] >= im.height - 1:
        notes.append('主體碰到圖的邊緣，可能被切掉')
    im = im.crop(found)
    left, top, right, bottom = (v * zoom for v in box)
    scale = min((right - left) / im.width, (bottom - top) / im.height)
    if scale > 1:
        notes.append('原圖太小，放大後會糊')
    size = (im.width * scale, im.height * scale)
    if fill:
        size = (right - left, bottom - top)
        stretch = size[0] / size[1] / (im.width / im.height)
        if not .92 < stretch < 1.08:
            notes.append(f'比例差太多，寬度會變成 {stretch:.2f} 倍')
    im = im.resize(tuple(max(1, round(v)) for v in size), Image.LANCZOS)
    out = Image.new('RGBA', (round(width * zoom), round(height * zoom)))
    out.paste(im, (round((left + right - im.width) / 2), round(bottom - im.height)))
    return out, notes


def solid(im):
    return im.getchannel('A').point(lambda v: 255 if v > 24 else 0)


def middle(im):
    """左右的重心。手腳或尾巴伸出去時，比外框的中心穩定。"""
    columns = list(im.getchannel('A').resize((im.width, 1), Image.BOX).tobytes())
    return sum(x * v for x, v in enumerate(columns)) / max(1, sum(columns))


def seam(im, across):
    """在中線附近找一條全空的線來切。across 是 True 就找直線，False 找橫線。"""
    mask = solid(im) if across else solid(im).transpose(Image.Transpose.TRANSPOSE)
    line = mask.resize((mask.width, 1), Image.BOX).tobytes()
    # 縮成一列時很小的點會被平均掉，所以再用原圖確認一次
    half, reach = mask.width // 2, mask.width // 8
    for x in sorted(range(half - reach, half + reach), key=lambda x: abs(x - half)):
        if not line[x] and not mask.crop((x, 0, x + 1, mask.height)).getbbox():
            return x
    raise ValueError('格子之間沒有留空，切不開')


def quarters(im):
    """把 2×2 的動作分解圖切成 4 格。"""
    if not .9 < im.width / im.height < 1.1:
        raise ValueError('不是正方形，要排成 2×2')
    im = remove_background(im)
    y = seam(im, False)
    cells = []
    for row in (im.crop((0, 0, im.width, y)), im.crop((0, y, im.width, im.height))):
        x = seam(row, True)
        cells += [row.crop((0, 0, x, row.height)), row.crop((x, 0, row.width, row.height))]
    boxes = [solid(c).getbbox() for c in cells]
    if None in boxes:
        raise ValueError(f'第 {boxes.index(None) + 1} 格是空的')
    return cells, boxes


def film(im, name, stills):
    """把動作分解圖對齊靜態圖，排成一列。"""
    cells, boxes = quarters(im)
    notes = []
    tall = [b[3] - b[1] for b in boxes]
    if max(tall) > min(tall) * 1.6:
        notes.append('4 格的高度差很多，確認是不是同一個大小')
    still, frame, size = ANIM[name]
    width, height, zoom, (left, top, right, bottom) = CUTOUT[still]
    if still in stills:
        found = solid(stills[still]).getbbox()
        target, center = found[3] - found[1], middle(stills[still])
    else:
        notes.append(f'還沒有 {still}，大小先用估的')
        wide = max(b[2] - b[0] for b in boxes)
        target, center = zoom * min(bottom - top, (right - left) * max(tall) / wide), (left + right) / 2 * zoom
    scale = size * target / (max(tall) if frame is None else tall[frame])
    if scale > 1:
        notes.append('原圖太小，放大後會糊')
    w, h, pad = round((width + 2 * PAD) * zoom), round((height + PAD) * zoom), PAD * zoom
    out = Image.new('RGBA', (w * 4, h))
    for k, (cell, box) in enumerate(zip(cells, boxes)):
        # 同一排的地面一樣高。差一點點當成畫歪，拉回地面；差很多就是跳起來了，照樣騰空
        ground = max(b[3] for b in boxes[k // 2 * 2:k // 2 * 2 + 2])
        lift = LIFT[name][k] * max(tall) if name in LIFT else ground - box[3] if ground - box[3] > .06 * max(tall) else 0
        body = cell.crop(box)
        body = body.resize((max(1, round(body.width * scale)), max(1, round(body.height * scale))), Image.LANCZOS)
        px, py = round(pad + center - middle(body)), round(pad + (bottom * zoom) - lift * scale - body.height)
        if px < 0 or py < 0 or px + body.width > w:
            notes.append(f'第 {k + 1} 格太寬或太高，邊緣會被切掉')
        one = Image.new('RGBA', (w, h))
        one.paste(body, (px, py))
        out.paste(one, (w * k, 0))
    return out, notes


def blob(im):
    """最大的一塊黃色，也就是眼睛。身上的反光也會偏黃，但是都很小塊。回傳左、上、右、下。"""
    left = {(n % im.width, n // im.width) for n, (r, g, b, a) in enumerate(zip(*(c.tobytes() for c in im.split()))) if a > 200 and r > 200 and g > 130 and b < 90}
    best = []
    while left:
        todo = [left.pop()]
        seen = list(todo)
        while todo:
            x, y = todo.pop()
            for q in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                if q in left:
                    left.remove(q)
                    todo.append(q)
                    seen.append(q)
        best = max(best, seen, key=len)
    return best and (min(x for x, _ in best), min(y for _, y in best), max(x for x, _ in best), max(y for _, y in best))


def fly(im):
    """飛行的動作分解圖：對齊眼睛，排成一列。"""
    cells, boxes = quarters(im)
    zoom, notes = 2.56, []
    eyes = [blob(c) for c in cells]
    if not all(eyes):
        raise ValueError(f'第 {[bool(e) for e in eyes].index(False) + 1} 格找不到黃色的眼睛')
    scale = EYE[2] * zoom / max(e[2] - e[0] for e in eyes)
    if scale > 1:
        notes.append('原圖太小，放大後會糊')
    w, h = round(120 * zoom), round(110 * zoom)
    out = Image.new('RGBA', (w * 4, h))
    for k, (cell, box, eye) in enumerate(zip(cells, boxes, eyes)):
        x, y = (eye[0] + eye[2]) / 2, (eye[1] + eye[3]) / 2
        body = cell.crop(box)
        body = body.resize((round(body.width * scale), round(body.height * scale)), Image.LANCZOS)
        px, py = round(EYE[0] * zoom - (x - box[0]) * scale), round(EYE[1] * zoom - (y - box[1]) * scale)
        if px < 0 or py < 0 or px + body.width > w or py + body.height > h:
            notes.append(f'第 {k + 1} 格太寬或太高，邊緣會被切掉')
        one = Image.new('RGBA', (w, h))
        one.paste(body, (px, py))
        out.paste(one, (w * k, 0))
    return out, notes


def cover(im, width, height, start=None, part=1):
    im = im.convert('RGB').crop((0, 0, round(im.width * part), im.height))
    notes = ['原圖太小，放大後會糊'] if im.width < width * .9 or im.height < height * .9 else []
    scale = max(width / im.width, height / im.height)
    w, h = width / scale, height / scale
    left, top = (im.width - w) / 2, (im.height - h) / 2 if start is None else min(start * im.height, im.height - h)
    return im.resize((width, height), Image.LANCZOS, box=(left, top, left + w, top + h)), notes


def find(folder):
    """每個名字挑版本最新的檔案。回傳 {名字: 路徑} 和不認得的檔名。"""
    best, unknown = {}, []
    for path in sorted(folder.glob('*.png')):
        name, version = path.stem, 1
        m = re.fullmatch(r'(.+)-(\d+)', name)
        if m:
            name, version = m[1], int(m[2])
        if name in SKIP:
            continue
        if name not in CUTOUT and name not in COVER and name not in ANIM and name not in FLY:
            unknown.append(path.name)
        elif version >= best.get(name, (0,))[0]:
            best[name] = (version, path)
    return {n: p for n, (_, p) in best.items()}, unknown


def main(folder=ROOT / 'art', page=ROOT / 'index.html'):
    folder, page = Path(folder), Path(page)
    if not folder.is_dir():
        sys.exit(f'找不到 {folder}')
    files, unknown = find(folder)
    art, stills, bad = {}, {}, [f'{n}：檔名不在清單裡' for n in unknown]
    for name in [*CUTOUT, *COVER, *ANIM, *FLY]:
        if name not in files:
            continue
        try:
            with Image.open(files[name]) as im:
                if name in CUTOUT:
                    out, notes = cutout(im, *CUTOUT[name])
                    stills[name] = out
                else:
                    out, notes = film(im, name, stills) if name in ANIM else fly(im) if name in FLY else cover(im, *COVER[name])
        except (ValueError, OSError) as e:
            bad.append(f'{files[name].name}：{e}')
            continue
        data = io.BytesIO()
        out.save(data, 'WEBP', quality=86)
        art[name] = 'data:image/webp;base64,' + base64.b64encode(data.getvalue()).decode()
        print(f'{files[name].name} → {out.width}×{out.height}，{len(art[name]) / 1024:.0f} KB' + ''.join('  注意：' + n for n in notes))
    for a, b in (('golem-statue', 'golem-walk'), ('heroes', 'heroes-count'), ('chest', 'chest-open')):
        if (a in art) != (b in art):
            print(f'注意：{a} 和 {b} 只有一張，切換時畫風會不一樣')
    html = page.read_text(encoding='utf-8')
    block = re.compile(r'(<script id="art" type="application/json">\n).*?(\n</script>)', re.S)
    if len(block.findall(html)) != 1:
        sys.exit(f'{page} 裡找不到放圖片的 <script id="art">')
    # 一張圖一行，改一張只會動到一行
    text = json.dumps(art, indent=0) if art else '{}'
    page.write_text(block.sub(lambda m: m[1] + text + m[2], html), encoding='utf-8', newline='\n')
    print(f'放進 {len(art)} 張，共 {len(text) / 1024:.0f} KB。還缺 {len(CUTOUT) + len(COVER) + len(ANIM) + len(FLY) - len(art)} 張。')
    for line in bad:
        print('沒放進去 ' + line)
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main(*sys.argv[1:]))
