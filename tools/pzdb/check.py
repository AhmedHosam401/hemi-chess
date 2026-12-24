#!/usr/bin/env python3
"""Check the published library: catalog, one theme part, one opening part (status, CORS, JSON)."""
import gzip, json, sys, time, urllib.parse, urllib.request

BASE = sys.argv[1]


def get(path, tries=6):
    last = None
    for k in range(tries):
        try:
            rq = urllib.request.Request(BASE + path, headers={'Accept-Encoding': 'gzip', 'Origin': 'https://example.org'})
            with urllib.request.urlopen(rq, timeout=60) as r:
                head = {a.lower(): b for a, b in r.headers.items()}
                body = r.read()
            for _ in range(1 if head.get('content-encoding') == 'gzip' else 0):
                body = gzip.decompress(body)
            if body[:2] == b'\x1f\x8b':
                body = gzip.decompress(body)
            assert head.get('access-control-allow-origin') == '*', 'no CORS header'
            print('%s -> 200, encoding=%s, %d bytes of JSON' % (path, head.get('content-encoding'), len(body)))
            return json.loads(body)
        except Exception as e:
            last = e
            time.sleep(10 * (k + 1))
    sys.exit('%s failed: %s' % (path, last))


cat = get('catalog.json')
print('total=%d themes=%d openings=%d' % (cat['total'], len(cat['themes']), len(cat['openings'])))
for kind, items in (('t', cat['themes']), ('o', cat['openings'])):
    if not items:
        continue
    it = items[0]
    band = sorted(it['chunks'], key=lambda b: abs(int(b) - 1500))[0]
    part = get('%s/%s/%s/000.json.gz' % (kind, urllib.parse.quote(it['id']), band))
    assert part and part[0]['f'] and part[0]['m'], 'bad record'
    print(json.dumps(part[0])[:200])
