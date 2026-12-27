"""
Makes the voice pack: public/voice/*.m4a, a natural voice for the learner's OWN words (docs/AUDIO.md).
Run by Claude, never by the app. The app downloads a clip only when a word in the notebook needs it.

Voice: Style-Bert-VITS2 JP-Extra model "Lux" by Lami (CC BY 4.0). It follows Open JTalk's readings and pitch accent, so
雨 and 飴 differ, and it never adds stray sounds. Every clip is transcribed by Whisper (small, then medium when in doubt); a clip
that is not heard as the right word is made again, and one that is far off is left out (the phone voice is used instead).

  python make-voice.py pick  <items.json> <work dir>          one or two checked example sentences per word (Tatoeba)
  python make-voice.py say   <work dir> <workers>             records what is missing (the workers share one loaded voice)
  python make-voice.py check <work dir> <part> <parts>        listens to every clip
  python make-voice.py fix   <work dir>                       records again what was not heard right (repeat while it exits with 3)
  python make-voice.py extra <work dir>                       everyday words that would borrow the melody of a sound-alike (紙 from 神)
  python make-voice.py spare <work dir> [part parts]          what this voice does not say clearly, by Kokoro (needs kokoro-onnx, misaki[ja])
  python make-voice.py pack  <work dir>                       writes public/voice, src/data/voice.json, src/data/word-sentences.json
VOICE_KIT = folder with sbv.py, m/lux, bert, w-small, w-medium. Each step can be stopped and started again.
"""
import hashlib, json, os, re, subprocess, sys, unicodedata
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KIT = os.environ.get('VOICE_KIT', '.')
SR = 44100
LENGTH = {'word': 1.35, 'form': 1.3, 'sentence': 1.2}   # slower than normal speech

def key_of(text):   # same as src/app/audioKey.ts
    t = unicodedata.normalize('NFKC', text)
    t = ''.join(chr(ord(c) - 0x60) if 'ァ' <= c <= 'ヶ' else c for c in t)
    return re.sub(r'[\s。、！？!?.,]+', '', t)

def name_of(key):   # same as src/app/voicePack.ts: 40 bits from two FNV-1a hashes
    a, b = 2166136261, 3141592653
    for c in key.encode():
        a = ((a ^ c) * 16777619) & 0xffffffff
        b = ((b ^ c) * 16777619) & 0xffffffff
    return f'{a:08x}{b & 255:02x}'

_kks = None
def romaji(text):
    """Comparable romaji: no punctuation, long vowels collapsed."""
    global _kks
    if _kks is None:
        import pykakasi; _kks = pykakasi.kakasi()
    t = re.sub(r'\d{1,2}', lambda m: ('' if int(m[0]) < 10 else '十' if int(m[0]) < 20 else '一二三四五六七八九'[int(m[0]) // 10 - 1] + '十') + ('〇一二三四五六七八九'[int(m[0]) % 10] if int(m[0]) % 10 or int(m[0]) == 0 else ''), unicodedata.normalize('NFKC', text))   # the listener writes 6時 for ろくじ
    r = re.sub(r'[^a-z]', '', ''.join(x['hepburn'] for x in _kks.convert(t)).lower())
    return re.sub(r'([aeiou])\1+', r'\1', r.replace('ou', 'o').replace('ei', 'e').replace('wo', 'o').replace('dzu', 'zu').replace('dji', 'ji'))

def hira(s): return ''.join(chr(ord(c) - 0x60) if 'ァ' <= c <= 'ヶ' else c for c in s)

def dist(a, b):
    d = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        p, d[0] = d[0], i
        for j, y in enumerate(b, 1): p, d[j] = d[j], min(d[j] + 1, d[j - 1] + 1, p + (x != y))
    return d[-1]

# ---- sentences -------------------------------------------------------------------------------------------------------
BAD_JA = re.compile('殺|死|血|銃|犯|裸|性|妊娠|避妊|麻薬|薬物|暴|殴|戦|爆|撃|胸|乳|尻|キス|馬鹿|バカ|ばか|黙|地獄|刺|盗|脅|憎|嫌い|酔|酒|葬|墓|病死|泣|怒|くそ|糞|ブス|デブ|奴|やつ|愛人|恋人|離婚|浮気|結婚|抱|寝た|処女|童貞|神|宗教|テロ|核|首|骨|癌|ガン|障害|ヤる|変態|エッチ|売春|逮捕|刑|捕虜')
BAD_EN = re.compile(r'\b(kill|die[ds]?|dead|death|dying|murder|sex\w*|rape|naked|nude|blood\w*|gun|shot|shoot|drug|drunk|suicid\w*|shit|damn|hell|ass|breast|penis|vagin\w*|bomb|war|stab\w*|slap\w*|beat|idiot|stupid|fool\w*|shut up|prostitut\w*|virgin|condom|pregnan\w*|abort\w*|hate\w*|thief|steal|stole|crim\w*|prison|jail|corpse|kiss\w*|affair|cancer|bastard|bitch|crap|ugly|fat|god|jesus|bible|israel|hitler|nazi|muslim|jew\w*|trump|tom)\b', re.I)

def pick(items_file, work):
    import fugashi, pyopenjtalk
    items = json.load(open(items_file)); os.makedirs(work, exist_ok=True)
    pack = json.load(open(os.path.join(ROOT, 'src/data/tatoeba.json')))
    tag = fugashi.Tagger(); rank = {}
    for it in items:
        if it['kind'] == 'word': rank.setdefault(it['text'], it['rank'])
    dic = json.load(open(os.path.join(ROOT, 'src/data/dictionary.json')))
    for e in dic: rank.setdefault(e[0], e[3]); rank.setdefault(e[1], e[3])
    ok = []; dropped = {'words': 0, 'reading': 0, 'shape': 0}
    for i, (ja, en) in enumerate(pack):
        if BAD_JA.search(ja) or BAD_EN.search(en): dropped['words'] += 1; continue
        n = len(re.sub(r'[。、？！]', '', ja))
        if n < 5 or n > 20 or not re.search('[ぁ-ん]', ja): dropped['shape'] += 1; continue
        toks = tag(ja)
        # two independent readers must agree on how the sentence is read, or a wrong reading could be recorded
        uni = ''.join((t.feature.pron or t.feature.kana or t.surface) for t in toks if t.feature.pos1 not in ('補助記号', '空白'))
        ojt = re.sub('[、。？！?!’\' ]', '', pyopenjtalk.g2p(ja, kana=True))
        if romaji(hira(uni)) != romaji(hira(ojt)): dropped['reading'] += 1; continue
        words = [(t.surface, t.feature.orthBase or t.surface, hira(t.feature.kanaBase or t.feature.kana or ''), t.feature.pos1) for t in toks]
        hard = sum(max(0.0, np.log(rank.get(b, rank.get(s, 20000)) / 1500)) for s, b, _, p in words if p not in ('助詞', '助動詞', '補助記号'))
        polite = bool(re.search('(です|ます|ません|ました|でした|ください|ましょう)(か|ね|よ)?[。？]?$', ja))
        ok.append((hard + abs(n - 10) * .12 + (0 if polite else 1.5), i, ja, en, words))
    ok.sort(key=lambda x: x[0]); print('usable sentences', len(ok), 'of', len(pack), dropped)
    by = {}
    for s in ok:
        for surf, base, kana, pos in s[4]:
            for k in {(base, kana), (surf, kana)}: by.setdefault(k, []).append(s)
    chosen, links = {}, []
    words = sorted([x for x in items if x['kind'] == 'word'], key=lambda x: x['rank'])
    for it in words:
        t, r = it['text'], hira(it['reading'])
        c = by.get((t, r)) or by.get((t[:-2], r[:-2])) if t.endswith('する') and len(t) > 2 else by.get((t, r))
        if not c: continue
        used = [s for s in c if s[1] in chosen][:1]
        take = (used + [s for s in c if s not in used])[:2 if it['rank'] < 1200 else 1]
        for s in take: chosen[s[1]] = s
        links.append([t, it['reading'], [s[1] for s in take]])
    todo = [{**x, 'say': x['text'], 'want': x['reading']} for x in items] + [{'kind': 'sentence', 'text': s[2], 'reading': s[2], 'say': s[2], 'want': s[2], 'rank': 0, 'i': i} for i, s in sorted(chosen.items())]
    for f in ('sentences.ts', 'grammar.ts'):   # the app's own sentences, so they get the same natural voice
        for ja in dict.fromkeys(re.findall(r"ja: '([^']+)'", open(os.path.join(ROOT, 'src/domain', f), encoding='utf-8').read())):
            todo.append({'kind': 'sentence', 'text': ja, 'reading': ja, 'say': ja, 'want': ja, 'rank': 0, 'app': True})
    json.dump(plan(todo), open(os.path.join(work, 'todo.json'), 'w'), ensure_ascii=False)
    json.dump(links, open(os.path.join(work, 'links.json'), 'w'), ensure_ascii=False)
    print('words with a sentence', len(links), 'of', len(words), '| sentences', len(chosen))
    for l in links[60:400:17]: print(' ', l[0], '→', *[chosen[i][2] + ' ' + chosen[i][3] for i in l[2]])

def tones(text):
    from style_bert_vits2.nlp.japanese.g2p import g2p
    from style_bert_vits2.nlp.japanese.normalizer import normalize_text
    ph, tn, _ = g2p(normalize_text(text), use_jp_extra=True, raise_yomi_error=False)
    return tuple(ph), tuple(tn)

def plan(todo):
    """Decides the key of every clip and drops duplicates: one clip per sound, a second one when the pitch accent differs."""
    sys.path.insert(0, KIT); import sbv, pyopenjtalk
    from style_bert_vits2.constants import Languages
    sbv.bert_models.load_tokenizer(Languages.JP, os.path.join(KIT, 'bert'))
    have = json.load(open(os.path.join(ROOT, 'src/data/audio.json')))
    lib = {key_of(w['reading']): w['text'] for w in json.load(open(os.path.join(ROOT, 'src/data/library.json')))}
    said, out, skipped = {}, [], []
    for x in sorted(todo, key=lambda x: (x['kind'] != 'word', x['rank'])):
        if x['kind'] != 'sentence':
            want = romaji(x['reading'])
            for cand in (x['text'], x['reading'], ''.join(chr(ord(c) + 0x60) if 'ぁ' <= c <= 'ゖ' else c for c in x['reading'])):
                if romaji(hira(pyopenjtalk.g2p(cand, kana=True))) == want: x['say'] = cand; break
            else: skipped.append(x['text']); continue
            k, t = key_of(x['reading']), tones(x['say'])
            first = said.get(k) or (tones(lib[k]) if k in lib else None)
            if first is None and k not in have: said[k] = t; x['key'] = k
            elif first is not None and first == t: continue
            else: x['key'] = f"{unicodedata.normalize('NFKC', x['text'])}|{k}"; said.setdefault(k, t)
        else: x['key'] = key_of(x['text'])
        x['name'] = name_of(x['key']); out.append(x)
    assert len({x['name'] for x in out}) == len({x['key'] for x in out}), 'two sounds got the same file name'
    seen = set(); out = [x for x in out if not (x['name'] in seen or seen.add(x['name']))]
    print('clips', len(out), 'reading not certain, left out:', len(skipped), skipped[:40])
    return out

# ---- recording -------------------------------------------------------------------------------------------------------
def load_wav(p):
    import soundfile as sf
    return sf.read(p, dtype='float32')[0]

def shape(a):
    """Trims, evens the loudness, adds a short lead-in (phones clip the first milliseconds) and a soft end."""
    e = np.abs(a); i = np.where(e > .02 * e.max())[0]
    a = a[max(0, i[0] - int(.03 * SR)): i[-1] + int(.12 * SR)].copy()
    a[-int(.05 * SR):] *= np.linspace(1, 0, int(.05 * SR))
    loud = np.sqrt((a[np.abs(a) > .05 * np.abs(a).max()] ** 2).mean())
    a = a * min(.12 / loud, .92 / np.abs(a).max())
    return np.concatenate([np.zeros(int(.12 * SR), np.float32), a, np.zeros(int(.15 * SR), np.float32)]).astype(np.float32)

def take(voice, x, seed=0):
    a, sr = voice.say(x['say'].rstrip('。') + ('' if re.search('[？?！!]$', x['say']) else '。'), 'lux', length=LENGTH[x['kind']] + .05 * seed, noise=.3 + .1 * (seed % 3), noise_w=.4, seed=seed)
    assert sr == SR
    return shape(a)

def few_lengths(voice, step=48, warm=range(96, 385, 48)):
    """PyTorch prepares itself again for every new clip length, which takes longer than speaking (and keeps about 100 MB each).
    So the last stage gets its input padded with silence to one of a few lengths, and the extra sound is cut off again."""
    import torch
    dec = voice.m['lux']._TTSModel__net_g.dec; run = dec.forward
    def forward(z, *a, **k):
        n = z.shape[2]; out = run(torch.nn.functional.pad(z, (0, -n % step)), *a, **k)
        return out[:, :, :n * (out.shape[2] // (n + -n % step))]
    dec.forward = forward
    with torch.no_grad():
        for n in warm: run(torch.zeros(1, 192, n), g=torch.zeros(1, dec.cond.in_channels, 1))

def say(work, workers, turn=40):
    """Loads the voice once and forks the workers, so they share it. A worker is replaced after a while: its memory grows."""
    sys.path.insert(0, KIT); from sbv import Sbv; import gc, soundfile as sf
    todo = json.load(open(os.path.join(work, 'todo.json'))); os.makedirs(os.path.join(work, 'wav'), exist_ok=True)
    path = lambda x: os.path.join(work, 'wav', x['name'] + '.flac')
    todo = [x for x in todo if not os.path.exists(path(x))]; jobs = [todo[i:i + turn] for i in range(0, len(todo), turn)]
    voice = Sbv(1, ('lux',)); few_lengths(voice); gc.collect(); gc.freeze(); running = failed = 0
    while jobs or running:
        while jobs and running < workers:
            job = jobs.pop(0); running += 1
            if os.fork() == 0:
                for x in job: sf.write(path(x) + '.tmp', take(voice, x), SR, format='FLAC'); os.replace(path(x) + '.tmp', path(x))
                os._exit(0)
        _, status = os.wait(); running -= 1; failed += status != 0
        print(f'{len(jobs)} batches left, {failed} failed', flush=True)

# ---- listening -------------------------------------------------------------------------------------------------------
def heard_ok(h, x): return bool(h) and (key_of(h) == key_of(x['text']) or romaji(h) == romaji(x['want']) or romaji(h) == romaji(x['text']))

def heard_so_far(work):
    import glob; return {d['name'] for f in glob.glob(os.path.join(work, 'heard-*.jsonl')) for d in map(json.loads, open(f))}

def listener(size, threads):
    import scipy.signal as ss; from math import gcd; from faster_whisper import WhisperModel
    g = gcd(SR, 16000); to16 = lambda a: ss.resample_poly(a, 16000 // g, SR // g).astype(np.float32)
    W = WhisperModel(os.path.join(KIT, 'w-' + size), device='cpu', compute_type='int8', cpu_threads=threads)
    def listen(clips, gap=.9):
        q = np.zeros(int(gap * 16000), np.float32); a = [q[:6400]]
        for c in clips: a += [to16(c), q]
        segs, _ = W.transcribe(np.concatenate(a), language='ja', beam_size=5 if size == 'medium' else 2, without_timestamps=True, max_new_tokens=220, condition_on_previous_text=False, temperature=0)
        return ''.join(s.text for s in segs).strip()
    return listen

def off(h, x): return dist(romaji(h), romaji(x['want'] if x['kind'] != 'sentence' else x['text'])) if h else 99
def close(h, x): return off(h, x) <= max(1, len(romaji(x['want'])) * .34)
def note(log, x, ok, h, tries):
    with open(log, 'a') as f: f.write(json.dumps({'name': x['name'], 'key': x['key'], 'ok': ok, 'heard': h, 'tries': tries}, ensure_ascii=False) + '\n')

def check(work, part, parts):
    """Two rounds of listening in groups, so the slow listener only gets what is in doubt: the small model first, then the medium one.
    What is still off is left for fix(). Can run in parts, side by side."""
    todo = json.load(open(os.path.join(work, 'todo.json')))[part::parts]; threads = int(os.environ.get('THREADS', 2))
    log = os.path.join(work, f'heard-{part}-{parts}.jsonl'); done = heard_so_far(work)
    path = lambda x: os.path.join(work, 'wav', x['name'] + '.flac'); write = lambda *v: note(log, *v)
    def groups(items):
        batch, secs = [], 0.0
        for x in items:
            a = load_wav(path(x)); d = len(a) / SR + .9
            if batch and (secs + d > 26 or len(batch) >= 10): yield batch; batch, secs = [], 0.0
            batch.append((x, a)); secs += d
        if batch: yield batch
    left = [x for x in todo if x['name'] not in done and os.path.exists(path(x))]
    for size in ('small', 'medium'):
        listen, rest, n = listener(size, threads), [], 0
        for batch in groups(left):
            pieces = [p for p in re.split(r'[\s。、,.！？!?]+', listen([a for _, a in batch])) if p]
            same = len(pieces) == len(batch)
            for i, (x, _) in enumerate(batch):
                # with a different number of pieces it is not clear which is which: then a clip counts only if it is heard exactly
                p = pieces[i] if same else next((p for p in pieces if heard_ok(p, x)), None)
                if p and heard_ok(p, x): write(x, True, p, 1)
                elif p and size == 'medium' and close(p, x): write(x, 'near', p, 1)
                else: rest.append(x)
            n += len(batch)
            if n % 300 < len(batch): print(f'part {part}: {size} heard {n} of {len(left)}, {len(rest)} in doubt', flush=True)
        left = rest
    print(f'part {part}: done, {len(left)} for the second look', flush=True)

def fix(work, part=0, parts=1, most=30):
    """What was not heard right in a group: heard alone, and recorded again up to three times. Stops after a while, because
    PyTorch never gives memory back; exit code 3 = more to do, start it again."""
    import soundfile as sf
    threads = int(os.environ.get('THREADS', 4)); done = heard_so_far(work); path = lambda x: os.path.join(work, 'wav', x['name'] + '.flac')
    left = [x for x in json.load(open(os.path.join(work, 'todo.json')))[part::parts] if x['name'] not in done and os.path.exists(path(x))]
    left.sort(key=lambda x: not x.get('app'))   # the app's own sentences first: every one must have a recording
    listen, voice, lost, takes = listener('medium', threads), None, [], 0
    for i, x in enumerate(left):
        if takes >= most: print(f'{len(left) - i} left, left out {lost}', flush=True); sys.exit(3)
        a = load_wav(path(x)); h = listen([a]); tries, best = 1, (off(h, x), h, a)
        while not heard_ok(best[1], x) and not (tries > 1 and close(best[1], x)) and tries < 4:
            if voice is None: sys.path.insert(0, KIT); from sbv import Sbv; voice = Sbv(threads, ('lux',))
            b = take(voice, x, tries); h = listen([b]); tries += 1; takes += 1
            if off(h, x) < best[0] or heard_ok(h, x): best = (off(h, x), h, b)
        good = heard_ok(best[1], x); near = close(best[1], x)
        if best[2] is not a: sf.write(path(x), best[2], SR, format='FLAC')
        note(os.path.join(work, f'heard-fix{part}.jsonl'), x, True if good else 'near' if near else False, best[1], tries)
        if not good and not near: lost.append(x['text'] + ' heard as ' + best[1])
    print('all heard, left out', lost, flush=True)

EXTRA = '箸|はし 飴|あめ 鼻|はな 髪|かみ 紙|かみ 歯|は 葉|は 火|ひ 変える|かえる 飼う|かう 奥|おく 糸|いと 振る|ふる 空き|あき 鮭|さけ 柿|かき 牡蠣|かき 酢|す 咳|せき 端|はし'
def extra(work):
    import soundfile as sf
    f = os.path.join(work, 'todo.json'); todo = json.load(open(f)); have = {x['key'] for x in todo}
    for k in EXTRA.split():
        if k not in have: text, reading = k.split('|'); todo.append({'kind': 'word', 'text': text, 'reading': reading, 'say': text, 'want': reading, 'key': k, 'name': name_of(k)})
    json.dump(todo, open(f, 'w'), ensure_ascii=False)
    sys.path.insert(0, KIT); from sbv import Sbv
    threads = int(os.environ.get('THREADS', 4)); voice, listen, done = Sbv(threads, ('lux',)), listener('medium', threads), heard_so_far(work)
    for x in todo:
        if x['key'] not in EXTRA.split() or x['name'] in done: continue
        for t in range(4):
            a = take(voice, x, t); h = listen([a]); ok = heard_ok(h, x)
            if ok: break
        sf.write(os.path.join(work, 'wav', x['name'] + '.flac'), a, SR, format='FLAC'); note(os.path.join(work, 'heard-extra.jsonl'), x, bool(ok), h, t + 1); print(x['key'], bool(ok), h, flush=True)

def sound(d, x):
    """Good enough to teach with? A word or a form has to be heard exactly: this voice slurs the first sound of some words (へた came out
    as "peta", 円 as "den"), so "almost" may teach a wrong consonant. A sentence may be written down differently, but has to begin right."""
    if d['ok'] is True or heard_ok(d['heard'], x): return True
    return d['ok'] == 'near' and x['kind'] == 'sentence' and romaji(d['heard'])[:3] == romaji(x['text'])[:3]

def latest(work):
    import glob; heard = {}
    for f in sorted(glob.glob(os.path.join(work, 'heard-*.jsonl'))):   # a later look counts more: check, extra, fix, spare
        for l in open(f): d = json.loads(l); heard[d['name']] = d
    return heard

def spare(work, part=0, parts=1):
    """What Lux does not say clearly, by Kokoro: a round per voice, heard in groups first, then alone. Only what is heard exactly is kept.
    The judge was tested on 24 known-good recordings: the medium model hears 22 of them right."""
    import soundfile as sf, scipy.signal as ss; from kokoro_onnx import Kokoro; from misaki import ja
    log = os.path.join(work, f'heard-spare{part}.jsonl'); done = {json.loads(l)['name'] for l in open(log)} if os.path.exists(log) else set()
    heard = latest(work); listen, g2p = listener('medium', int(os.environ.get('THREADS', 4))), ja.JAG2P()
    kokoro = Kokoro(os.path.join(KIT, 'kokoro', 'model.onnx'), os.path.join(KIT, 'kokoro', 'voices.npz'))
    left = [x for x in json.load(open(os.path.join(work, 'todo.json')))[part::parts] if x['name'] in heard and x['name'] not in done and not sound(heard[x['name']], x) and (x['kind'] != 'sentence' or x.get('app'))]
    def phones(text): r = g2p(text); return r if isinstance(r, str) else r[0]   # misaki gives text or (text, tokens), depending on its version
    def take2(x, voice):
        a, sr = kokoro.create(phones(x['say'].rstrip('。')) + '.', voice=voice, speed=.9, lang='ja', is_phonemes=True)
        return shape(ss.resample_poly(a, 147, 80).astype(np.float32))
    left.sort(key=lambda x: (not x.get('app'), x['kind'] == 'form', x.get('rank', 0)))   # what is needed most first: it can be stopped at any time
    kept = 0
    for n in range(0, len(left), 10):
        group = left[n:n + 10]; said = {}
        for voice in ('jf_alpha', 'jf_tebukuro'):
            takes = [(x, take2(x, voice)) for x in group]; group = []
            pieces = [p for p in re.split(r'[\s。、,.！？!?]+', listen([a for _, a in takes])) if p]
            for i, (x, a) in enumerate(takes):
                h = pieces[i] if len(pieces) == len(takes) else next((p for p in pieces if heard_ok(p, x)), '')
                if not heard_ok(h, x): h = listen([a])
                if heard_ok(h, x): sf.write(os.path.join(work, 'wav', x['name'] + '.flac'), a, SR, format='FLAC'); note(log, x, True, h, 1); kept += 1
                else: group.append(x); said[x['name']] = h
            if not group: break
        for x in group: note(log, x, False, said[x['name']], 2)
        print(f'{min(n + 10, len(left))} of {len(left)}, {kept} kept, not', [(x['text'], said[x['name']][:12]) for x in group], flush=True)

# ---- packing ---------------------------------------------------------------------------------------------------------
def pack(work, version=1):
    from concurrent.futures import ThreadPoolExecutor
    todo = json.load(open(os.path.join(work, 'todo.json'))); heard = latest(work)
    for x in todo:
        if x['name'] in heard: heard[x['name']]['ok'] = sound(heard[x['name']], x)
    dest = os.path.join(ROOT, 'public', 'voice'); os.makedirs(dest, exist_ok=True)
    good = [x for x in todo if heard.get(x['name'], {}).get('ok') and not x.get('app')]
    def encode(x, out): subprocess.run(['ffmpeg', '-v', 'quiet', '-y', '-i', os.path.join(work, 'wav', x['name'] + '.flac'), '-ac', '1', '-ar', '24000', '-c:a', 'aac', '-b:a', '36k', '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact', '-movflags', '+faststart', out], check=True)
    def enc(x):
        out = os.path.join(dest, x['name'] + '.m4a')
        if not os.path.exists(out) or os.path.getmtime(out) < os.path.getmtime(os.path.join(work, 'wav', x['name'] + '.flac')): encode(x, out)
        return os.path.getsize(out)
    with ThreadPoolExecutor(4) as ex: size = sum(ex.map(enc, good))
    keep = {x['name'] + '.m4a' for x in good}
    for f in os.listdir(dest):
        if f not in keep: os.remove(os.path.join(dest, f))
    # v: raise it when clips that phones already have were recorded again (their names stay the same)
    json.dump({'v': version, 'names': ''.join(sorted(x['name'] for x in good))}, open(os.path.join(ROOT, 'src/data/voice.json'), 'w'), separators=(',', ':'))
    ok = {x['i'] for x in good if x['kind'] == 'sentence' and 'i' in x}
    links = [[t, r, [i for i in ii if i in ok]] for t, r, ii in json.load(open(os.path.join(work, 'links.json')))]
    json.dump([l for l in links if l[2]], open(os.path.join(ROOT, 'src/data/word-sentences.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
    # the app's own sentences are part of the app (public/audio, on every phone): this voice replaces the synthetic one
    own = [x for x in todo if x.get('app') and heard.get(x['name'], {}).get('ok')]; listed = os.path.join(ROOT, 'src/data/audio.json'); audio = json.load(open(listed))
    for x in own:
        f = hashlib.sha1(x['key'].encode()).hexdigest()[:10] + '.m4a'; audio[x['key']] = f
        encode(x, os.path.join(ROOT, 'public', 'audio', f))
    json.dump(dict(sorted(audio.items())), open(listed, 'w'), ensure_ascii=False, indent=0)
    print('clips', len(good), f'{size / 1e6:.1f} MB', 'own sentences', len(own), {k: sum(x['kind'] == k for x in good) for k in ('word', 'form', 'sentence')}, 'left out', [x['text'] for x in todo if x['name'] in heard and not heard[x['name']]['ok']][:60])

if __name__ == '__main__':
    cmd, a = sys.argv[1], sys.argv[2:]
    if cmd == 'pick': pick(a[0], a[1])
    elif cmd == 'say': say(a[0], int(a[1]))
    elif cmd == 'check': check(a[0], int(a[1]), int(a[2]))
    elif cmd == 'fix': fix(a[0], *map(int, a[1:]))
    elif cmd == 'extra': extra(a[0])
    elif cmd == 'spare': spare(a[0], *map(int, a[1:]))
    elif cmd == 'pack': pack(a[0], int(a[1]) if len(a) > 1 else 1)
