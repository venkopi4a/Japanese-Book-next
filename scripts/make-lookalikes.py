#!/usr/bin/env python3
"""Builds src/data/kanji-lookalikes.json: for every common kanji, the common kanji that are easiest to mix up with it.

Three things are compared: the parts a kanji is made of (KRADFILE), its four corners and outline (KANJIDIC2), and how much the drawn
shapes overlap (a Japanese font). KRADFILE and KANJIDIC2: EDRDG, CC BY-SA 4.0, credited in Settings.
  python3 scripts/make-lookalikes.py /tmp/jamdict.db /tmp/kradfile-u.gz /path/to/japanese-font.ttc

Output: { "待": "持特侍時詩" } (closest first; kanji of about the same school year are preferred, since those are the ones a learner meets)."""
import gzip, json, os, sqlite3, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
db = sqlite3.connect(sys.argv[1]); font = ImageFont.truetype(sys.argv[3], 56)
info = {}
for cid, lit, strokes, grade, freq in db.execute('select ID, literal, stroke_count, grade, freq from character'):
    info[lit] = [cid, strokes or 0, int(grade) if grade and grade.isdigit() else 0, int(freq) if freq and freq.isdigit() else 9999]
used = json.load(open(os.path.join(ROOT, 'src/data/kanji.json'), encoding='utf-8'))
common = [k for k in used if k in info and 1 <= info[k][2] <= 8]
parts = {}
for l in gzip.open(sys.argv[2], 'rt', encoding='utf-8'):
    if not l.startswith('#') and ' : ' in l: k, p = l.strip().split(' : '); parts[k] = p.split()
weight = lambda p: max(1, info.get(p, [0, 3])[1])
codes = {}
for cid, t, v in db.execute("select cid, qc_type, value from query_code where qc_type in ('skip','four_corner')"): codes.setdefault((cid, t), v)

def draw(k):
    im = Image.new('L', (64, 64), 0); ImageDraw.Draw(im).text((32, 32), k, 255, font=font, anchor='mm')
    a = np.asarray(im.filter(ImageFilter.GaussianBlur(1.6)).resize((32, 32)), dtype=float).ravel(); a -= a.mean(); return a / np.linalg.norm(a)
shape = np.stack([draw(k) for k in common]); over = shape @ shape.T
# pairs that every textbook warns about but the numbers rank too low
HAND = ['人入八', '大犬太', '日目白', '土士', '木本末未', '千干', '牛午', '鳥島', '待持特', '右石左', '力刀九', '貝見', '間問聞', '矢失', '王玉主', '住注', '学字', '読続', '買貸', '何可', '名各', '友反', '海毎', '少小', '水氷永', '天夫', '薬楽', '東車', '来米', '電雪雲', '飲飯館', '肉内', '四西', '母毎', '今会', '体休', '弟第', '姉妹', '駅験', '新親', '遠道', '重動', '昼書', '料科', '万方', '手毛', '北比', '門問', '朝明', '夜液', '夏麦', '秋私', '後彼', '語話', '高京', '安客', '早草', '赤走']
# 見る and 観る, 製作 and 制作: two spellings of one word (same reading) are no mistake, so those two kanji are never swapped
words = {}
for e in json.load(open(os.path.join(ROOT, 'src/data/dictionary.json'), encoding='utf-8')): words.setdefault(e[1], []).append(e[0])
twins = set()
for texts in words.values():
    for a in texts:
        for b in texts:
            if a < b and len(a) == len(b):
                d = [(x, y) for x, y in zip(a, b) if x != y]
                if len(d) == 1: twins.add(d[0]); twins.add(d[0][::-1])
near = {}
for g in HAND:
    for a in g:
        for b in g:
            if a != b: near.setdefault(a, set()).add(b)
out = {}
for i, a in enumerate(common):
    ca, sa, ga, _ = info[a]; pa = set(parts.get(a, [])) | {a}; scored = []
    for j, b in enumerate(common):
        if a == b or (a, b) in twins: continue
        cb, sb, gb, fb = info[b]; pb = set(parts.get(b, [])) | {b}
        both, all_ = sum(map(weight, pa & pb)), sum(map(weight, pa | pb))
        fa, f2 = codes.get((ca, 'four_corner'), ''), codes.get((cb, 'four_corner'), '')
        corners = sum(x == y for x, y in zip(fa[:4], f2[:4])) / 4 if fa and f2 else 0
        ka, kb = codes.get((ca, 'skip'), '').split('-'), codes.get((cb, 'skip'), '').split('-')
        outline = (ka[0] == kb[0]) * .5 + (ka == kb) * .5 if len(ka) == 3 and len(kb) == 3 else 0
        s = .38 * both / all_ + .17 * corners + .1 * outline + .5 * max(0, over[i, j]) - .02 * abs(sa - sb) - .015 * max(0, gb - max(ga, 3)) - .06 * (fb > 1700) + (.5 if b in near.get(a, ()) else 0)
        scored.append((s, b))
    scored.sort(reverse=True)
    out[a] = ''.join(b for s, b in scored[:5] if s > .3)
out = {k: v for k, v in out.items() if len(v) >= 1}
json.dump(out, open(os.path.join(ROOT, 'src/data/kanji-lookalikes.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(len(common), 'kanji,', len(out), 'with look-alikes,', os.path.getsize(os.path.join(ROOT, 'src/data/kanji-lookalikes.json')) // 1024, 'KB')
for k in '食飲学生先時待持見買読書話聞行来帰車電駅新高安大小人日本友達水火木金土雨猫犬魚肉茶青赤白黒右左前後間朝昼夜週月年店町': print(k, out.get(k, '-'), end='  ')
