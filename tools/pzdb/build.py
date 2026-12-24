#!/usr/bin/env python3
"""Build the puzzle library (pz/v1) from the CC0 puzzle CSV read on stdin.

usage: zstd -dc puzzles.csv.zst | python3 -I build.py OUTDIR          (8x8, writes OUTDIR/pz/v1)
       python3 -I build.py --half OUTDIR puzzles.jsonl...             (4x8 from gen-half.js, writes OUTDIR/pz/h1)
Each holds catalog.json, t/<theme>/<band>/<000>.json.gz and o/<opening>/<band>/<000>.json.gz
"""
import csv, gzip, hashlib, io, json, os, re, sys
from array import array
from concurrent.futures import ThreadPoolExecutor

CHUNK = int(os.environ.get('PZ_CHUNK', '2000'))
OPEN_MIN = int(os.environ.get('PZ_OPEN_MIN', '500'))
BANDS = list(range(300, 3301, 100))

NAMES = {
    'opening': 'الافتتاحية', 'middlegame': 'وسط الدور', 'endgame': 'النهايات',
    'rookEndgame': 'نهايات القلاع', 'bishopEndgame': 'نهايات الأفيال', 'pawnEndgame': 'نهايات العساكر',
    'knightEndgame': 'نهايات الأحصنة', 'queenEndgame': 'نهايات الوزير', 'queenRookEndgame': 'نهايات الوزير والقلعة',
    'advancedPawn': 'العسكري المتقدم', 'attackingF2F7': 'الهجوم على f2 أو f7', 'capturingDefender': 'أكل المدافع',
    'discoveredAttack': 'الهجوم المكشوف', 'doubleCheck': 'الكش المزدوج', 'exposedKing': 'الملك المكشوف',
    'fork': 'الشوكة', 'hangingPiece': 'قطعة من غير حماية', 'kingsideAttack': 'الهجوم على جناح الملك',
    'pin': 'التسمير', 'queensideAttack': 'الهجوم على جناح الوزير', 'sacrifice': 'التضحية',
    'skewer': 'السيخ', 'trappedPiece': 'القطعة المحبوسة',
    'attraction': 'الاستدراج', 'clearance': 'إخلاء الطريق', 'discoveredCheck': 'الكش المكشوف',
    'defensiveMove': 'النقلة الدفاعية', 'deflection': 'إبعاد المدافع', 'interference': 'قطع الخط',
    'intermezzo': 'النقلة البينية', 'quietMove': 'النقلة الهادية', 'xRayAttack': 'الهجوم من ورا قطعة',
    'zugzwang': 'الإجبار على النقل', 'collinearMove': 'النقلة على نفس الخط',
    'mate': 'كش مات', 'mateIn1': 'مات في نقلة', 'mateIn2': 'مات في نقلتين', 'mateIn3': 'مات في 3 نقلات',
    'mateIn4': 'مات في 4 نقلات', 'mateIn5': 'مات في 5 نقلات أو أكتر',
    'anastasiaMate': 'مات أناستازيا', 'arabianMate': 'المات العربي', 'backRankMate': 'مات الصف الأخير',
    'balestraMate': 'مات باليسترا', 'blindSwineMate': 'مات القلعتين العميا', 'bodenMate': 'مات بودن',
    'cornerMate': 'مات الركن', 'doubleBishopMate': 'مات الفيلين', 'dovetailMate': 'مات ديل الحمامة',
    'epauletteMate': 'مات الكتافات', 'hookMate': 'مات الخطاف', 'killBoxMate': 'مات الصندوق',
    'morphysMate': 'مات مورفي', 'operaMate': 'مات الأوبرا', 'pillsburysMate': 'مات بيلسبوري',
    'smotheredMate': 'المات المخنوق', 'swallowstailMate': 'مات ديل السنونو', 'triangleMate': 'مات المثلث',
    'vukovicMate': 'مات فوكوفيتش',
    'castling': 'التبييت', 'enPassant': 'الأكل بالتجاوز', 'promotion': 'الترقية',
    'underPromotion': 'الترقية لغير الوزير',
    'equality': 'تعادل', 'advantage': 'أفضلية', 'crushing': 'أفضلية ساحقة',
    'oneMove': 'نقلة واحدة', 'short': 'قصير', 'long': 'طويل', 'veryLong': 'طويل جدًا',
    'master': 'من مباريات الأساتذة', 'masterVsMaster': 'أستاذ ضد أستاذ', 'superGM': 'من مباريات الكبار',
}

ADVANCED = 'الأفكار المتقدمة'
SECTIONS = [
    ('من الافتتاحيات', []),
    ('المراحل', ['opening', 'middlegame', 'endgame', 'rookEndgame', 'bishopEndgame', 'pawnEndgame',
                 'knightEndgame', 'queenEndgame', 'queenRookEndgame']),
    ('الأفكار الرئيسية', ['advancedPawn', 'attackingF2F7', 'capturingDefender', 'discoveredAttack',
                          'doubleCheck', 'exposedKing', 'fork', 'hangingPiece', 'kingsideAttack', 'pin',
                          'queensideAttack', 'sacrifice', 'skewer', 'trappedPiece']),
    (ADVANCED, ['attraction', 'clearance', 'discoveredCheck', 'defensiveMove', 'deflection',
                'interference', 'intermezzo', 'quietMove', 'xRayAttack', 'zugzwang', 'collinearMove']),
    ('كش مات', ['mate', 'mateIn1', 'mateIn2', 'mateIn3', 'mateIn4', 'mateIn5']),
    ('أشكال الكش', ['anastasiaMate', 'arabianMate', 'backRankMate', 'balestraMate', 'blindSwineMate',
                    'bodenMate', 'cornerMate', 'doubleBishopMate', 'dovetailMate', 'epauletteMate',
                    'hookMate', 'killBoxMate', 'morphysMate', 'operaMate', 'pillsburysMate',
                    'smotheredMate', 'swallowstailMate', 'triangleMate', 'vukovicMate']),
    ('نقلات مميزة', ['castling', 'enPassant', 'promotion', 'underPromotion']),
    ('الغايات', ['equality', 'advantage', 'crushing', 'mate']),
    ('الأطوال', ['oneMove', 'short', 'long', 'veryLong']),
    ('المصدر', ['master', 'masterVsMaster', 'superGM']),
]

SAFE = re.compile(r'^[A-Za-z0-9_\-\']+$')


def band_of(r):
    return min(BANDS[-1], max(BANDS[0], r // 100 * 100))


def num(s, d=0):
    try:
        return int(float(s))
    except ValueError:
        return d


class Library:
    """Puzzles collected from a source, then written out by theme, opening and rating band."""

    def __init__(self):
        self.recs = []                 # JSON bytes of each puzzle
        self.keys = array('q')         # sort key inside a file
        self.bands = array('H')
        self.combo_of = array('I')
        self.open_of = array('i')
        self.combos, self.combo_list = {}, []
        self.opens, self.open_list = {}, []

    def add(self, rec, key):
        self.recs.append(json.dumps(rec, separators=(',', ':')).encode())
        self.keys.append(key)
        self.bands.append(band_of(rec['r']))
        k = rec['t']
        c = self.combos.get(k)
        if c is None:
            c = self.combos[k] = len(self.combo_list)
            self.combo_list.append(tuple(k.split()))
        self.combo_of.append(c)
        fam = rec.get('o')
        o = -1
        if fam:
            o = self.opens.get(fam)
            if o is None:
                o = self.opens[fam] = len(self.open_list)
                self.open_list.append(fam)
        self.open_of.append(o)

    def write(self, root, open_min, open_name):
        recs, n = self.recs, len(self.recs)
        print('puzzles read: %d' % n, flush=True)
        order = sorted(range(n), key=self.keys.__getitem__)
        tb, ob = {}, {}
        for i in order:
            b = self.bands[i]
            for t in self.combo_list[self.combo_of[i]]:
                a = tb.get((t, b))
                if a is None:
                    a = tb[(t, b)] = array('I')
                a.append(i)
            o = self.open_of[i]
            if o >= 0:
                a = ob.get((o, b))
                if a is None:
                    a = ob[(o, b)] = array('I')
                a.append(i)
        del order
        os.makedirs(root, exist_ok=True)

        def put(path, idx):
            data = b'[' + b','.join([recs[i] for i in idx]) + b']'
            with open(path, 'wb') as f:
                f.write(gzip.compress(data, 9, mtime=0))
            return os.path.getsize(path)

        jobs = []

        def plan(kind, ident, b, idx, chunks):
            d = os.path.join(root, kind, ident, str(b))
            os.makedirs(d, exist_ok=True)
            parts = 0
            for s in range(0, len(idx), CHUNK):
                jobs.append((os.path.join(d, '%03d.json.gz' % parts), idx[s:s + CHUNK]))
                parts += 1
            chunks[str(b)] = parts

        themes = {}
        for (t, b) in sorted(tb):
            item = themes.setdefault(t, {'id': t, 'ar': NAMES.get(t) or re.sub(r'(?<=[a-z])(?=[A-Z0-9])', ' ', t),
                                         'count': 0, 'chunks': {}})
            item['count'] += len(tb[(t, b)])
            plan('t', t, b, tb[(t, b)], item['chunks'])

        totals = {}
        for (o, b), a in ob.items():
            totals[o] = totals.get(o, 0) + len(a)
        openings = {}
        for (o, b) in sorted(ob):
            if totals[o] < open_min:
                continue
            name = self.open_list[o]
            item = openings.setdefault(o, {'id': name, 'ar': open_name(name), 'count': totals[o], 'chunks': {}})
            plan('o', name, b, ob[(o, b)], item['chunks'])

        with ThreadPoolExecutor(os.cpu_count() or 4) as ex:
            size = sum(ex.map(lambda j: put(*j), jobs))

        unknown = sorted(t for t in themes if t not in NAMES)
        listed = {t for _, ids in SECTIONS for t in ids}
        extra = sorted(t for t in themes if t not in listed)
        sections = []
        for title, ids in SECTIONS:
            have = [t for t in ids if t in themes]
            if title == ADVANCED:
                have += extra
            sections.append({'ar': title, 'themes': have})
        cat = {
            'total': n,
            'bands': BANDS,
            'sections': sections,
            'themes': sorted(themes.values(), key=lambda x: -x['count']),
            'openings': sorted(openings.values(), key=lambda x: -x['count']),
        }
        with open(os.path.join(root, 'catalog.json'), 'w', encoding='utf-8') as f:
            json.dump(cat, f, ensure_ascii=False, separators=(',', ':'))
        print('themes: %d, openings: %d, files: %d, bytes: %d' % (len(themes), len(openings), len(jobs) + 1, size))
        print('themes without an Arabic name: %s' % (unknown or 'none'))
        print('per section: %s' % ', '.join('%d' % (len(openings) if not i else len(s['themes'])) for i, s in enumerate(sections)))
        for s_ in sections[1:]:
            print('  ' + ', '.join('%s %d' % (t, themes[t]['count']) for t in s_['themes']))


def from_csv(out):
    rd = csv.reader(io.TextIOWrapper(sys.stdin.buffer, encoding='utf-8', newline=''))
    head = next(rd)
    col = {n: i for i, n in enumerate(head)}
    need = ['PuzzleId', 'FEN', 'Moves', 'Rating', 'Popularity', 'NbPlays', 'Themes', 'OpeningTags']
    missing = [n for n in need if n not in col]
    if missing:
        sys.exit('missing columns: %s' % missing)
    cI, cF, cM, cR, cP, cN, cT, cO = [col[n] for n in need]
    lib = Library()
    for row in rd:
        if len(row) <= cO:
            continue
        fen, moves = row[cF].strip(), row[cM].strip()
        if not fen or len(moves.split()) < 2:
            continue
        ts = [t for t in row[cT].split() if SAFE.match(t)]
        fam = row[cO].split()[0] if row[cO].strip() else ''
        rec = {'i': row[cI], 'f': fen, 'm': moves, 'r': num(row[cR], 1500), 't': ' '.join(ts)}
        if fam and SAFE.match(fam):
            rec['o'] = fam
        # most liked first, then most played
        lib.add(rec, ((100 - num(row[cP])) << 40) + ((1 << 39) - num(row[cN])))
    lib.write(os.path.join(out, 'pz', 'v1'), OPEN_MIN, lambda name: name.replace('_', ' '))


def from_jsonl(out, paths):
    lib, seen = Library(), set()
    for path in sorted(paths):
        with open(path, encoding='utf-8') as f:
            for line in f:
                try:
                    rec = json.loads(line)
                except ValueError:
                    continue           # a line cut off when the time ran out
                key = ' '.join(rec['f'].split()[:4]) + ' ' + ' '.join(rec['m'].split()[:2])
                if key in seen:
                    continue
                seen.add(key)
                lib.add(rec, int(hashlib.md5(rec['i'].encode()).hexdigest()[:12], 16))
    lib.write(os.path.join(out, 'pz', 'h1'), int(os.environ.get('PZ_HALF_OPEN_MIN', '100')), lambda name: '1. ' + name.replace('_', ' '))


if __name__ == '__main__':
    if sys.argv[1] == '--half':
        from_jsonl(sys.argv[2], sys.argv[3:])
    else:
        from_csv(sys.argv[1])
