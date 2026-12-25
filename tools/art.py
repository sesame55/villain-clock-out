"""把 art/ 的原圖去背、裁切、縮小，寫進 index.html。

執行：python3 tools/art.py
需要 Pillow：pip install pillow

檔名和規格見 docs/美術交接.md。同一張圖有 goblin.png 和 goblin-2.png 時，用數字最大的。
art/ 裡沒有的圖，遊戲會繼續用程式畫的暫用圖，所以可以一張一張換。
"""
import base64, io, json, re, sys
from pathlib import Path
from PIL import Image, ImageChops, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
# 背景透明的圖。畫布寬、高，輸出倍率，主體可以佔的範圍（左、上、右、下）。
# 主體會等比例縮放到範圍內，左右置中，腳對齊下緣。位置或大小不對時改這裡。
CUTOUT = {
    'golem-statue':  (100, 100, 2.56, (8, 11, 92, 91)),
    'golem-walk':    (100, 100, 2.56, (8, 11, 92, 91)),
    'goblin':        (100, 100, 2.56, (4, 15, 96, 91)),
    'imp':           (100, 100, 2.56, (10, 14, 90, 91)),
    'heroes':        (100, 100, 2.56, (2, 8, 98, 91)),
    'heroes-count':  (100, 100, 2.56, (2, 8, 98, 91)),
    'chest':         (100, 100, 2.56, (12, 24, 88, 84)),
    'chest-open':    (100, 100, 2.56, (12, 24, 88, 84)),
    'prop-monitor':  (100, 100, 2.56, (18, 12, 82, 78)),
    'prop-papers':   (100, 100, 2.56, (18, 12, 82, 78)),
    'prop-plant':    (100, 100, 2.56, (18, 6, 82, 78)),
    'prop-cabinet':  (100, 100, 2.56, (18, 10, 82, 78)),
    'prop-lamp':     (100, 100, 2.56, (18, 6, 82, 78)),
    'bus':           (338, 136, 2, (0, 0, 338, 136)),
}
# 鋪滿的圖：輸出的寬、高。從正中間裁出需要的比例。
COVER = {'skyline': (1500, 283), **{'end-' + k: (840, 560) for k in ('win', 'late', 'golem', 'goblin', 'imp')}}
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


def cutout(im, width, height, zoom, box):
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
    im = im.resize((max(1, round(im.width * scale)), max(1, round(im.height * scale))), Image.LANCZOS)
    out = Image.new('RGBA', (round(width * zoom), round(height * zoom)))
    out.paste(im, (round((left + right - im.width) / 2), round(bottom - im.height)))
    return out, notes


def cover(im, width, height):
    im = im.convert('RGB')
    notes = ['原圖太小，放大後會糊'] if im.width < width * .9 or im.height < height * .9 else []
    scale = max(width / im.width, height / im.height)
    w, h = width / scale, height / scale
    left, top = (im.width - w) / 2, (im.height - h) / 2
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
        if name not in CUTOUT and name not in COVER:
            unknown.append(path.name)
        elif version >= best.get(name, (0,))[0]:
            best[name] = (version, path)
    return {n: p for n, (_, p) in best.items()}, unknown


def main(folder=ROOT / 'art', page=ROOT / 'index.html'):
    folder, page = Path(folder), Path(page)
    if not folder.is_dir():
        sys.exit(f'找不到 {folder}')
    files, unknown = find(folder)
    art, bad = {}, [f'{n}：檔名不在清單裡' for n in unknown]
    for name in [*CUTOUT, *COVER]:
        if name not in files:
            continue
        try:
            with Image.open(files[name]) as im:
                out, notes = cutout(im, *CUTOUT[name]) if name in CUTOUT else cover(im, *COVER[name])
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
    print(f'放進 {len(art)} 張，共 {len(text) / 1024:.0f} KB。還缺 {len(CUTOUT) + len(COVER) - len(art)} 張，用暫用圖。')
    for line in bad:
        print('沒放進去 ' + line)
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main(*sys.argv[1:]))
