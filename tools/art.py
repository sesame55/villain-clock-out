"""把 art/ 的原圖去背、裁切、縮小，寫進 index.html。

執行：python3 tools/art.py
需要 Pillow 和 NumPy：pip install pillow numpy

檔名和規格見 docs/美術交接.md。同一張圖有 goblin.png 和 goblin-2.png 時，用數字最大的。
art/ 裡沒有的圖，遊戲會繼續用程式畫的暫用圖，所以可以一張一張換。
anim- 開頭的是 2×2 的動作分解圖，會切成 4 格、對齊腳底，排成一列。
家具不會照原本的顏色放進去，會換成那一章的材質，見 STUFF。art/ 裡的原圖不會動。
"""
import base64, io, json, re, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter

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
# 塞滿整格的家具：種類，和檔名後面加什麼字（同一種有好幾款，'' 是沒加字的那一款）。旁邊不能露出地板，所以拉到剛好一格；水晶球要圓的，不拉。
BLOCK = {
    'lamp': ('-a', '', '-c'), 'papers': ('-a', '-b', ''), 'plant': ('-a', '-b', ''), 'cabinet': ('-a', '-b', ''),
    'box': ('',), 'shelf': ('',), 'scale': ('',), 'mail': ('',),
    **{k: ('', '-b', '-c') for k in ('pot', 'fruit', 'tea', 'dish', 'car', 'cone', 'hose', 'meter', 'board', 'sword', 'flag', 'cup', 'orb', 'portrait', 'scroll', 'seal')},
}
CUTOUT.update({f'block-{k}{v}': (100, 100, 2.56, (1, 0, 99, 99), k != 'orb') for k, styles in BLOCK.items() for v in styles})
# 每種家具是什麼材質，一章一種。鮮豔的顏色留給人物、電腦和可以走的格子，畫面才不會亂
STUFF = {
    'felt':    ('lamp', 'papers', 'plant', 'cabinet'),
    'kraft':   ('box', 'shelf', 'scale', 'mail'),
    'steel':   ('pot', 'fruit', 'tea', 'dish'),
    'asphalt': ('car', 'cone', 'hose', 'meter'),
    'wood':    ('board', 'sword', 'flag', 'cup'),
    'marble':  ('orb', 'portrait', 'scroll', 'seal'),
}
# 點綴色，由暗到亮。避開亮黃、正紅和單向門的綠色。plant 是葉子，brass 是公會的獎盃和星星。
# 牆的點綴色在 index.html 的 TRIM，兩邊的主色要一樣
ACCENT = {
    'felt':  ((0, '#5a3a1c'), (.45, '#b98a55'), (1, '#ecd0a4')),
    'plant': ((0, '#1d3f22'), (.45, '#4b8a47'), (1, '#a5cf8c')),
    'kraft': ((0, '#2f6f9f'), (1, '#5b9cc9')),
    'steel': ((0, '#6b2a12'), (.45, '#cc6a2c'), (1, '#ffc48e')),
    'wood':  ((0, '#16244a'), (.45, '#34549a'), (1, '#8fa9dd')),
    'brass': ((0, '#5c3f10'), (.5, '#c1923a'), (1, '#f5dc9c')),
}
# 描線以後會認不出來的家具，把關鍵的零件塗上自己的顏色。零件在原圖的哪裡，寫在 spots
PAINT = {
    'scale': (('tray', (0, '#8fa0aa'), (1, '#d5dee2')), ('dial', (0, '#e9e0cc'), (1, '#fffdf6'))),
    'mail':  (('mail', (0, '#e2d5bb'), (.5, '#fffaf0')),),
    'cone':  (('orange', (0, '#e07a2e')), ('stripe', (0, '#f3f1e6'))),
    'meter': (('coin', (0, '#e3b23a')), ('ticket', (0, '#f3f1e6'))),
    'car':   (('headlight', (0, '#ffe9b4')), ('bumper', (0, '#e3b23a'))),
    'hose':  (('glass', (0, '#c23a30')),),
}
# 餐桌上的小東西也要是不鏽鋼。原本彩色的那張故事場景還會用，所以另外存一張 table- 開頭的
TABLE = STUFF['steel']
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


def ramp(tone, *stops):
    """照明暗上色。stops 是（明暗 0 到 1，顏色）。"""
    at, colors = zip(*stops)
    rgb = [[int(c[i:i + 2], 16) for i in (1, 3, 5)] for c in colors]
    return np.stack([np.interp(tone, at, [c[k] for c in rgb]) for k in range(3)], -1)


def blur(tone, radius):
    return np.asarray(Image.fromarray(np.uint8(np.clip(tone, 0, 1) * 255)).filter(ImageFilter.GaussianBlur(radius))) / 255


def spots(im, kind):
    """整件家具都是同一種顏色太單調，所以留幾個零件上點綴色。回傳每一點要上多少，0 到 1。"""
    hue, sat, val = (np.asarray(c).astype(float) for c in im.convert('RGB').filter(ImageFilter.MedianFilter(5)).convert('HSV').split())
    hue = hue * 360 / 255
    y, x = np.mgrid[:im.height, :im.width] / np.array([im.height, im.width]).reshape(2, 1, 1)
    warm = (hue < 55) | (hue > 335)
    if kind == 'plant':
        mask = (hue > 60) & (hue < 170) & (sat > 60)
    elif kind == 'lamp':
        mask = (hue > 28) & (hue < 60) & (sat > 90) & (val > 110)
    elif kind == 'cabinet':
        mask = (hue > 165) & (hue < 215) & (sat > 110) & (y < .6)
    elif kind == 'papers':
        mask = warm & (sat > 150) & (val > 125) & (x > .55) & (y < .6)
    elif kind == 'fruit':
        mask = (sat > 110) & (val > 70) & (abs(x - .5) < .39) & (y > .07) & (y < .62)
    elif kind == 'pot':
        mask = (hue < 170) & (sat > 110) & (val > 70)
    elif kind == 'box':
        mask = (sat < 110) & (val > 175) & (y < .45)
    elif kind == 'shelf':
        mask = (sat < 115) & (val > 165) & warm
    elif kind == 'scale':
        mask = (hue > 25) & (hue < 55) & (sat > 130) & (y > .5)
    elif kind == 'tray':
        mask = (hue > 190) & (hue < 270) & (y < .6)
    elif kind == 'dial':
        mask = (sat < 90) & (val > 170) & (y > .5) & (abs(x - .5) < .25)
    elif kind == 'orange':
        mask = (hue > 12) & (hue < 40) & (sat > 150) & (val > 120)
    elif kind == 'stripe':
        mask = (sat < 70) & (val > 200) & (y < .45)
    elif kind == 'coin':
        mask = (hue > 30) & (hue < 60) & (sat > 120) & (val > 120)
    elif kind == 'ticket':
        mask = (sat < 90) & (val > 200) & (y > .6)
    elif kind == 'headlight':
        mask = (hue > 20) & (hue < 60) & (sat < 95) & (val > 200) & (y > .5)
    elif kind == 'bumper':
        mask = (hue > 25) & (hue < 55) & (sat > 130) & (y > .9)
    elif kind == 'glass':
        mask = (hue > 150) & (hue < 200) & (sat > 50) & (y > .68)
    elif kind == 'mail':
        mask = (hue < 60) & (val > 120) & (y < .62)
    elif kind == 'board':
        mask = ((hue < 9) | (hue > 340)) & (sat > 170) & (val > 110) & (abs(x - .5) < .4) & (y > .05) & (y < .62)
    elif kind == 'sword':
        mask = (hue > 190) & (hue < 310) & (sat > 60) & (y < .65)
    elif kind == 'flag':
        mask = ((hue < 14) | (hue > 330)) & (sat > 110)
    elif kind == 'cup':
        mask = (hue > 60) & (hue < 330) & (y < .62)
    elif kind == 'brass':
        mask = (hue > 27) & (hue < 60) & (sat > 150) & (val > 110)
    elif kind == 'tea':
        mask = warm & (sat > 120) & (y > .5)
    else:
        mask = warm & (sat > 110) & (val > 90)
    return blur(np.asarray(Image.fromarray(np.uint8(mask) * 255).filter(ImageFilter.MedianFilter(7))) / 255, 1)[..., None]


def label(im, kind):
    """只塗顏色還是認不出來的，在上面補畫：信桶插三封大信封，秤盤放一個包裹，消防箱放一支直立的滅火器。"""
    # 先畫大一點再縮小，邊才會平滑。座標是一格 100 等分
    unit, ink = 12, '#2a2e3b' if kind == 'hose' else '#54331a'
    art = Image.new('RGBA', (100 * unit, 100 * unit))

    def paper(w, h, parts, x, y, turn=0):
        one = Image.new('RGBA', (w * unit, h * unit))
        draw = ImageDraw.Draw(one)
        for shape, points, color, width in parts:
            points = [(a * unit, b * unit) for a, b in points]
            if shape == 'line':
                draw.line(points, fill=color, width=round(width * unit), joint='curve')
            elif shape == 'dot':
                draw.ellipse(points, fill=color, outline=ink, width=round(width * unit))
            else:
                draw.rounded_rectangle(points, unit * (6 if shape == 'round' else 1), fill=color, outline=ink if width else None, width=round(width * unit))
        one = one.rotate(turn, Image.BICUBIC, expand=True)
        art.alpha_composite(one, (round(x * unit - one.width / 2), round(y * unit - one.height / 2)))

    if kind == 'mail':
        envelope = lambda w, h: (w, h, [('box', [(0, 0), (w, h)], '#fffaf0', 2.4), ('line', [(1.5, 1.5), (w / 2, h * .62), (w - 1.5, 1.5)], ink, 2.2),
                                        ('dot', [(w / 2 - 4.5, h * .62 - 4.5), (w / 2 + 4.5, h * .62 + 4.5)], '#2f6f9f', 1.5)])
        paper(*envelope(46, 31), 29, 23, 14)
        paper(*envelope(46, 31), 71, 23, -13)
        paper(*envelope(54, 36), 50, 30, 3)
        # 桶口前緣以下的信封插在桶子裡，看不到
        inside = Image.new('L', art.size)
        draw = ImageDraw.Draw(inside)
        draw.rectangle([0, 0, art.width, 27 * unit], fill=255)
        draw.ellipse([5 * unit, 7 * unit, 95 * unit, 47 * unit], fill=255)
        art.putalpha(ImageChops.multiply(art.getchannel('A'), inside))
    elif kind == 'hose':
        # 原圖的滅火器是躺著的，縮小以後看不出來
        paper(100, 100, [('round', [(7, 7), (93, 66)], '#f3f1e6', 0), ('round', [(9.5, 9.5), (90.5, 63.5)], '#d9dfe6', 0),
                         ('line', [(52, 20), (37, 20), (31, 26), (31, 48)], ink, 4.5), ('line', [(31, 45), (31, 57)], ink, 8),
                         ('line', [(43, 15), (68, 11)], ink, 4.5), ('line', [(50, 19), (70, 19)], ink, 4.5), ('box', [(51, 14), (61, 28)], ink, 0),
                         ('round', [(41, 25), (71, 62)], '#d13c31', 2.4), ('box', [(47, 37), (65, 51)], '#fffaf0', 0), ('dot', [(61, 15), (69, 23)], '#e3b23a', 1.6)], 50, 50)
    else:
        paper(44, 44, [('box', [(0, 0), (44, 44)], '#e0bb86', 0), ('box', [(0, 29), (44, 44)], '#bd8c53', 0), ('box', [(17, 0), (27, 44)], '#2f6f9f', 0),
                       ('line', [(0, 29), (44, 29)], ink, 2), ('box', [(0, 0), (44, 44)], None, 2.4)], 50, 25)
    out = im.copy()
    out.alpha_composite(art.resize(im.size, Image.LANCZOS))
    return out


def dress(im, stuff, kind):
    """把家具圖換成那一章的材質。形狀和明暗照原圖，顏色和紋路重畫。"""
    alpha = im.getchannel('A')
    solid_part = np.asarray(alpha)
    drawn = stuff in ('kraft', 'asphalt')
    tone = np.asarray(im.convert('RGB').filter(ImageFilter.MedianFilter(7 if drawn else 3))) @ [.299, .587, .114]
    low, high = np.percentile(tone[solid_part > 200], (2, 98))
    tone = np.clip((tone - low) / max(1, high - low), 0, 1)
    y, x = np.mgrid[:im.height, :im.width]
    if drawn:
        # 找出輪廓，像拿麥克筆或白漆描一遍。底色只留三種深淺
        thin, wide, edge = (1.6, 2.7, 9) if stuff == 'kraft' else (2.4, 4.2, 11)
        lines = np.clip((blur(tone, wide) - blur(tone, thin) - .011) * 60, 0, 1)
        border = (solid_part - np.asarray(alpha.filter(ImageFilter.MinFilter(edge))).astype(float)) / 255
        lines = blur(np.maximum(lines, border), .6)[..., None]
        flat = np.round(blur(tone, 2) * 2) / 2
        base, ink = (ramp(flat, (0, '#bd8c53'), (1, '#e0bb86')), '#54331a') if stuff == 'kraft' else (ramp(flat, (0, '#3a3f4e'), (1, '#4f5567')), '#f3f1e6')
        if stuff in ACCENT:
            some = spots(im, kind)
            base = base * (1 - some) + ramp(flat, *ACCENT[stuff]) * some
        painted = [(spots(im, part), ramp(tone, *colors)) for part, *colors in PAINT.get(kind, ())]
        # 三角錐的條紋很細，要蓋在線上面；其他的先塗顏色再描線
        for some, paint in painted:
            base = base * (1 - some) + paint * some
        rgb = base * (1 - lines) + ramp(np.zeros(tone.shape), (0, ink)) * lines
        if kind == 'cone':
            for some, paint in painted:
                rgb = rgb * (1 - some) + paint * some
    elif stuff == 'felt':
        # 一上一下的布紋
        size = 8
        weave = np.where((x // size + y // size) % 2, np.sin(y % size / size * np.pi), np.sin(x % size / size * np.pi))
        rgb = ramp(np.clip(.08 + tone * .72 + (weave - .6) * .12, 0, 1), (0, '#33353d'), (.5, '#83868f'), (1, '#eceef2'))
    elif stuff == 'steel':
        # 明暗來回跳，才像會反光的金屬；再加一點橫的拉絲
        shine = np.clip(blur(tone, 1.2) + .05 * np.sin((x + y) / im.width * 5), 0, 1)
        rgb = ramp(shine, (0, '#1f272e'), (.16, '#4d5a64'), (.3, '#9dabb5'), (.4, '#dfe7eb'), (.48, '#a5b2bb'), (.6, '#6f7f8b'), (.72, '#b7c4cc'), (.85, '#f6fafc'), (1, '#ffffff'))
        rgb = rgb + np.random.default_rng(3).normal(0, 4, (im.height, 1, 1))
    elif stuff == 'wood':
        # 彎彎的木紋
        grain = .05 * np.sin((y + 7 * np.sin(x / 38)) * .42) + .03 * np.sin((y + 5 * np.sin(x / 21)) * .9)
        rgb = ramp(np.clip(tone * .9 + .05 + grain, 0, 1), (0, '#38190f'), (.4, '#7a4027'), (.72, '#b06d46'), (1, '#e6b98c'))
    else:
        rgb = ramp(tone, (0, '#17141f'), (.4, '#322c3b'), (.6, '#6d5434'), (.8, '#c59a4a'), (1, '#ffe9b4'))
    if stuff in ACCENT and not drawn:
        some = spots(im, kind)
        # 食物和筷子保留原圖的顏色，才像廚房
        paint = np.asarray(im.convert('RGB')).astype(float) if kind in ('pot', 'fruit', 'dish') else ramp(tone, *ACCENT.get(kind, ACCENT[stuff]))
        rgb = rgb * (1 - some) + paint * some
    if stuff == 'wood':
        some = spots(im, 'brass')
        rgb = rgb * (1 - some) + ramp(tone, *ACCENT['brass']) * some
    out = Image.fromarray(np.uint8(np.clip(rgb, 0, 255)))
    out.putalpha(alpha)
    return label(out, kind) if kind in ('mail', 'scale', 'hose') else out


# 打卡鐘的機身是深紫色，跟它照出來的光同一個色系。外面的金框由外到內三圈：黑線、金框、黑線
CLOCK = ((0, '#1f0f38'), (.6, '#3f2270'), (1, '#53318c'))
FRAME = ((.052, '#17141f', '#17141f', '#17141f'), (.04, '#f8e3a8', '#d9a94e', '#9a6c22'), (.008, '#17141f', '#17141f', '#17141f'))


def coat(im):
    """打卡鐘原本是深藍色，掛在黑色大理石上看不出來。機身換成深紫色，外面包一圈金框，跟這一章的畫框是同一套。"""
    alpha = im.getchannel('A')
    hue, sat, val = (np.asarray(c).astype(float) for c in im.convert('RGB').convert('HSV').split())
    hue = hue * 360 / 255
    navy = Image.fromarray(np.uint8((hue > 200) & (hue < 260) & (sat > 90) & (val > 22)) * 255)
    some = blur(np.asarray(navy.filter(ImageFilter.MedianFilter(5))) / 255, .7)
    rgb = np.asarray(im.convert('RGB')).astype(float)
    tone = blur(rgb @ [.299, .587, .114], 1)
    dark, light = np.percentile(tone[some > .9], (2, 98))
    tone = np.clip((tone - dark) / (light - dark), 0, 1)
    some = some[..., None]
    body = Image.fromarray(np.uint8(np.clip(rgb * (1 - some) + ramp(tone, *CLOCK) * some, 0, 255)))
    body.putalpha(alpha)
    out = Image.new('RGBA', im.size)
    down = np.tile(np.linspace(0, 1, im.height)[:, None], (1, im.width))
    for wide, top, middle, bottom in FRAME:
        ring = Image.fromarray(np.uint8(ramp(down, (0, top), (.45, middle), (1, bottom))))
        ring.putalpha(alpha.filter(ImageFilter.MaxFilter(round(im.width * wide) * 2 + 1)).filter(ImageFilter.GaussianBlur(.8)))
        out.alpha_composite(ring)
    out.alpha_composite(body)
    return out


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


def pack(im):
    data = io.BytesIO()
    im.save(data, 'WEBP', quality=86)
    return 'data:image/webp;base64,' + base64.b64encode(data.getvalue()).decode()


def main(folder=ROOT / 'art', page=ROOT / 'index.html'):
    folder, page = Path(folder), Path(page)
    if not folder.is_dir():
        sys.exit(f'找不到 {folder}')
    files, unknown = find(folder)
    art, stills, bad = {}, {}, [f'{n}：檔名不在清單裡' for n in unknown]
    for name in [*CUTOUT, *COVER, *ANIM, *sorted(FLY)]:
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
        kind = name.split('-')[1] if '-' in name else ''
        if name.startswith('block-'):
            out = dress(out, next(s for s, kinds in STUFF.items() if kind in kinds), kind)
        elif name in ('clock', 'clock-off'):
            out = coat(out)
        art[name] = pack(out)
        if name.startswith('prop-') and kind in TABLE:
            art['table-' + kind] = pack(dress(out, 'steel', kind))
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
    print(f'放進 {len(art)} 張，共 {len(text) / 1024:.0f} KB。還缺 {len(CUTOUT) + len(COVER) + len(ANIM) + len(FLY) + len(TABLE) - len(art)} 張。')
    for line in bad:
        print('沒放進去 ' + line)
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main(*sys.argv[1:]))
