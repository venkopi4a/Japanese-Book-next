#!/usr/bin/env python3
"""Builds src/data/kanji.json: meaning and readings for every kanji used by the starter words and the offline dictionary.

Source: KANJIDIC2 (EDRDG, CC BY-SA 4.0, credited in Settings), via the `jamdict-data` package on PyPI (same file as make-dictionary.py):
  pip download jamdict-data --no-deps -d /tmp/jd && tar -xzf /tmp/jd/jamdict_data-*.tar.gz -C /tmp/jd
  xz -dk -c /tmp/jd/jamdict_data-*/jamdict_data/jamdict.db.xz > /tmp/jamdict.db
  python3 scripts/make-kanji.py /tmp/jamdict.db

Output: { "学": [strokes, schoolGrade|0, jlpt|0, ["study", "learning", "science"], ["ガク"], ["まな(ぶ)"]] }
(jlpt is the old 4-level number, 4 = easiest. English meanings only, at most 4. Names-only readings (nanori) are left out.)"""
import json, os, re, sqlite3, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
db = sqlite3.connect(sys.argv[1] if len(sys.argv) > 1 else '/tmp/jamdict.db')
KANJI = re.compile(r'[一-鿿㐀-䶿々]')

used = set()
for w in json.load(open(os.path.join(ROOT, 'src/data/library.json'), encoding='utf-8')): used.update(KANJI.findall(w['text']))
for e in json.load(open(os.path.join(ROOT, 'src/data/dictionary.json'), encoding='utf-8')): used.update(KANJI.findall(e[0]))

out = {}
for cid, lit, strokes, grade, jlpt in db.execute('select ID, literal, stroke_count, grade, jlpt from character'):
    if lit not in used: continue
    gids = [g for (g,) in db.execute('select ID from rm_group where cid=?', (cid,))]
    mean, on, kun = [], [], []
    for g in gids:
        mean += [v for v, lang in db.execute('select value, m_lang from meaning where gid=?', (g,)) if lang in ('', 'en')]
        for t, v in db.execute('select r_type, value from reading where gid=?', (g,)):
            if t == 'ja_on': on.append(v)
            elif t == 'ja_kun': kun.append(re.sub(r'\.(.+)$', r'(\1)', v).replace('-', ''))
    out[lit] = [strokes or 0, int(grade) if grade and grade.isdigit() else 0, int(jlpt) if jlpt and jlpt.isdigit() else 0, mean[:4], on[:4], kun[:4]]
json.dump(out, open(os.path.join(ROOT, 'src/data/kanji.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(len(used), 'kanji used,', len(out), 'found,', os.path.getsize(os.path.join(ROOT, 'src/data/kanji.json')) // 1024, 'KB')
missing = sorted(used - set(out)); print('missing:', ''.join(missing[:60]))
