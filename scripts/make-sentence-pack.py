"""Example sentences for the words a learner adds: a short, beginner-friendly subset of Tatoeba (CC BY 2.0 FR).
Run by Claude, never by the app:
  python3 scripts/make-sentence-pack.py jpn_sentences.tsv.bz2 eng_sentences.tsv.bz2 links.tar.bz2
(the three files come from https://downloads.tatoeba.org/exports/: per_language/jpn, per_language/eng, links.tar.bz2).
Writes src/data/tatoeba.json: [[japanese, english], ...], polite (です/ます) sentences first, then shortest first. Kept: 4-16 characters of Japanese ending in 。 or ？,
no Latin letters or digits, every kanji outside the word itself common (school grades 1-6 or old JLPT 3-4, from src/data/kanji.json), and one English
translation of at most 60 characters. The app loads it only when a word needs an example (src/domain/examplePack.ts)."""
import bz2, io, json, os, re, sys, tarfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'src', 'data', 'tatoeba.json')
CAP = 20000
TOP = 10000      # dictionary words up to this commonness rank
PER_WORD = 2
KANJI = re.compile(r'[一-鿿㐀-䶿]')
kanji = json.load(open(os.path.join(ROOT, 'src', 'data', 'kanji.json'), encoding='utf-8'))
easy = {k for k, v in kanji.items() if 1 <= v[1] <= 6 or v[2] in (3, 4)}

def read(path):
    out = {}
    with bz2.open(path, 'rt', encoding='utf-8') as f:
        for line in f:
            p = line.rstrip('\n').split('\t')
            if len(p) >= 3: out[p[0]] = p[2]
    return out

def good_ja(s):
    body = re.sub(r'[。？、！]', '', s)
    if not (4 <= len(body) <= 16) or not re.search(r'[。？]$', s): return False
    if re.search(r'[A-Za-zＡ-Ｚａ-ｚ0-9０-９「」『』（）()・…〜~　 ]', s): return False
    return True

POLITE = re.compile(r'(です|ます|ました|ません|でした|ましょう|ください)[か]?[。？]$')
def order(p):
    """Polite sentences (です/ます, as beginners learn first) before plain ones, then shortest first."""
    return (0 if POLITE.search(p[0]) else 1, len(p[0]), p[0])

def fits(ja, i, j):
    """A word with kanji must not be part of a longer kanji word (雨 is not in 梅雨). Same rule as src/domain/examplePack.ts."""
    if not KANJI.search(ja[i:j]): return True
    return not (i > 0 and KANJI.match(ja[i - 1])) and not (j < len(ja) and KANJI.match(ja[j]))

def good_en(s):
    return 2 <= len(s) <= 60 and '"' not in s

if __name__ == '__main__':
    jpn_path, eng_path, links_path = sys.argv[1:4]
    jpn = {i: s for i, s in read(jpn_path).items() if good_ja(s)}
    eng = read(eng_path)
    print(f'{len(jpn)} short Japanese sentences, {len(eng)} English')
    first = {}
    with tarfile.open(links_path, 'r:bz2') as t:
        for m in t:
            if not m.isfile(): continue
            for raw in io.TextIOWrapper(t.extractfile(m), encoding='utf-8'):
                a, _, b = raw.rstrip('\n').partition('\t')
                if a in jpn and a not in first and b in eng and good_en(eng[b]): first[a] = eng[b]
    seen, pack = set(), []
    for i, ja in jpn.items():
        if i in first and ja not in seen:
            seen.add(ja); pack.append([ja, first[i]])
    # keep the two shortest sentences for each common dictionary word (and each starter word), so the pack covers
    # the words people actually add rather than only the shortest sentences
    pack.sort(key=order)
    dic = json.load(open(os.path.join(ROOT, 'src', 'data', 'dictionary.json'), encoding='utf-8'))
    lib = json.load(open(os.path.join(ROOT, 'src', 'data', 'library.json'), encoding='utf-8'))
    targets = {e[0] for e in dic if e[3] < TOP and len(e[0]) >= 2 or (e[3] < TOP and KANJI.search(e[0]))} | {w['text'] for w in lib}
    longest = max(map(len, targets))
    chosen, count = set(), {}
    for n, (ja, _) in enumerate(pack):
        hits = {ja[i:j] for i in range(len(ja)) for j in range(i + 1, min(len(ja), i + longest) + 1)
                if ja[i:j] in targets and fits(ja, i, j) and all(c in easy for c in KANJI.findall(ja[:i] + ja[j:]))}
        for w in hits:
            if count.get(w, 0) < PER_WORD: count[w] = count.get(w, 0) + 1; chosen.add(n)
    print(f'{len(count)} of {len(targets)} target words have an example')
    pack = [p for n, p in enumerate(pack) if n in chosen][:CAP]
    json.dump(pack, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print(f'wrote {len(pack)} sentences, {os.path.getsize(OUT) // 1024} KB')
