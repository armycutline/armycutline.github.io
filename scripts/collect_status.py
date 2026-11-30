"""병무청 군지원 접수현황 API → 육군 기술행정병 지원현황 수집기 (GitHub Actions에서 15분마다 실행).

인증키 보호 원칙
- 키는 환경변수 MMA_SERVICE_KEY 에서만 읽는다. 파일·로그·출력 어디에도 쓰지 않는다.
- 예외 메시지·트레이스백에 요청 URL(키 포함)이 섞일 수 있으므로, 모든 오류는 '종류'만 출력한다.
- 결과 JSON에는 API 응답에서 고른 공개 값(숫자·날짜·특기명·부대명)만 들어간다.

데이터 원칙
- 한 번 받은 회차 이력은 지우지 않는다 (API는 당해년도 위주라 지난 회차가 빠질 수 있음).
- 응답이 이상하면(오류 코드, 행 수 급감) 기존 데이터를 그대로 두고 실패로 끝낸다.

사용
  MMA_SERVICE_KEY=... python scripts/collect_status.py
    → data/status_live.json      (저장소에 커밋되는 이력. 값이 바뀔 때만 내용이 달라짐)
    → public/data/status_live.json (사이트용. 마지막 확인 시각 checkedAt 포함)
"""
import json, os, re, sys, time, urllib.error, urllib.parse, urllib.request, xml.etree.ElementTree as ET
from datetime import datetime, timezone, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
HISTORY = ROOT / 'data' / 'status_live.json'
SEED = ROOT / 'data' / 'status_seed.json'
SITE_OUT = ROOT / 'public' / 'data' / 'status_live.json'
API = 'https://apis.data.go.kr/1300000/MJBGJWJeopSuHH4/list'
KST = timezone(timedelta(hours=9))
MIN_TOTAL, MIN_ARMY, MAX_DROP = 1000, 300, 0.5


def _quiet_excepthook(exc_type, exc, tb):  # 트레이스백에 URL(키)이 찍히지 않게
    print(f'수집 실패: 예상하지 못한 오류 ({exc_type.__name__})', file=sys.stderr)
    sys.exit(1)
sys.excepthook = _quiet_excepthook


def die(msg):
    print('수집 중단:', msg, file=sys.stderr)
    sys.exit(1)


# ---------- 값 정리: 화면에 들어가는 문자열이므로 형식을 엄격히 제한 ----------
def code(s):
    s = (s or '').strip().rstrip('.')
    if re.fullmatch(r'\d{6}', s):
        s = s[:3] + '.' + s[3:]
    return s if re.fullmatch(r'M?\d{3}\.\d{3}', s) else None

def text(s, n=40):
    return re.sub(r'[<>&"\'`\\\x00-\x1f]', '', (s or '').strip())[:n]

def ymd(s):
    s = (s or '').strip()
    return f'{s[:4]}-{s[4:6]}-{s[6:8]}' if re.fullmatch(r'20\d{6}', s) else None

def num(s):
    s = (s or '').strip()
    return int(s) if re.fullmatch(r'\d{1,6}', s) else None


def fetch_api(key):
    rows, page = [], 1
    while True:
        url = API + '?' + urllib.parse.urlencode({'serviceKey': key, 'pageNo': page, 'numOfRows': 20000})
        body = None
        for attempt in range(3):
            try:
                req = urllib.request.Request(url, headers={'User-Agent': 'cutline-collector/1.0'})
                with urllib.request.urlopen(req, timeout=90) as r:
                    body = r.read()
                break
            except urllib.error.HTTPError as e:
                print(f'API HTTP {e.code}, 재시도 {attempt + 1}/3', file=sys.stderr)
            except Exception as e:
                print(f'API 연결 오류({type(e).__name__}), 재시도 {attempt + 1}/3', file=sys.stderr)
            time.sleep(10 * (attempt + 1))
        del url
        if body is None:
            die('API 요청이 3번 모두 실패')
        try:
            tree = ET.fromstring(body)
        except ET.ParseError:
            die('XML이 아닌 응답 (인증키 승인 상태·서비스 점검 확인)')
        rc = tree.findtext('.//resultCode')
        if rc not in ('00', '0', '0000'):
            die(f'API 결과코드 {text(rc, 10)}')
        total = int(tree.findtext('.//totalCount') or 0)
        items = [{c.tag: (c.text or '') for c in it} for it in tree.iter('item')]
        rows += items
        if len(rows) >= total or not items:
            break
        page += 1
    if len(rows) < MIN_TOTAL:
        die(f'전체 행 수가 너무 적음 ({len(rows)})')
    return rows


def to_entries(api_rows, today):
    out = {}
    for r in api_rows:
        if r.get('gunGbnm') != '육군' or r.get('mojipGbnm') != '기술행정병':
            continue
        ym, end = r.get('iyyjsijakYm', ''), r.get('iyyjjongryoYm', '')
        if not re.fullmatch(r'20\d{4}', ym) or end != ym:   # 연단위·기간 모집 제외
            continue
        c, plan, app = code(r.get('gsteukgiCd')), num(r.get('seonbalPcnt')), num(r.get('jeopsuPcnt'))
        s, e, yy, tms = ymd(r.get('jeopsuSjdtm')), ymd(r.get('jeopsuJrdtm')), r.get('mojipYy', ''), num(r.get('mojipTms'))
        unit, name = text(r.get('iybudaeCdm')), text(r.get('gsteukgiNm'))
        if not (c and unit and name and s and e and plan is not None and app is not None and tms and re.fullmatch(r'20\d{2}', yy)):
            continue
        rate = (r.get('rate') or '').strip()
        row = dict(m=f'{ym[:4]}-{ym[4:]}', c=c, u=unit, n=name, p=plan, a=app,
                   r=rate + ':1' if re.fullmatch(r'\d{1,4}(\.\d{1,2})?', rate) else '',
                   cy=f'{yy[2:]}-{tms}', s=s, e=e, pr=3, f=today)
        k = (row['m'], row['c'], row['u'])
        if k not in out or row['s'] >= out[k]['s']:   # 같은 입영월·특기·부대면 접수 시작이 가장 최근인 모집
            out[k] = row
    if len(out) < MIN_ARMY:
        die(f'육군 기술행정병 행이 너무 적음 ({len(out)})')
    return out


def load_history():
    if HISTORY.is_file():
        return json.loads(HISTORY.read_text(encoding='utf-8'))
    seed = json.loads(SEED.read_text(encoding='utf-8'))   # 첫 실행만: 2026-11-29 검증본
    rows = [dict(m=s['month'], c=s['code'], u=s['unit'], n=s['name'], p=s['plan'], a=s['applicants'], r=s.get('displayRate') or '',
                 cy=s['cycle'], s=s['applyStart'], e=s['applyEnd'], pr=3, f='2026-11-29') for s in seed if s['priority'] == 3]
    return dict(updatedAt='2026-11-29T12:00+09:00', rows=rows)


def main():
    key = os.environ.get('MMA_SERVICE_KEY', '').strip()
    if not key:
        die('MMA_SERVICE_KEY 환경변수가 없음 (GitHub 저장소 Settings → Secrets에 등록)')
    key = urllib.parse.unquote(key)

    prev = load_history()
    now = datetime.now(KST)
    fresh = to_entries(fetch_api(key), now.strftime('%Y-%m-%d'))
    del key

    # 지난번보다 공식 행이 절반 이하로 줄면 응답 이상으로 보고 중단 (이력 보호)
    recent_prev = sum(1 for r in prev['rows'] if r['m'] >= now.strftime('%Y-%m'))
    recent_new = sum(1 for k in fresh if k[0] >= now.strftime('%Y-%m'))
    if recent_prev >= 50 and recent_new < recent_prev * MAX_DROP:
        die(f'최근 회차 행이 급감 ({recent_prev} → {recent_new})')

    merged = {(r['m'], r['c'], r['u']): r for r in prev['rows']}
    for k, r in fresh.items():
        old = merged.get(k)
        if old is None or r['s'] > old['s'] or (r['s'] == old['s'] and (r['p'], r['a'], r['r']) != (old['p'], old['a'], old['r'])):
            merged[k] = r
        elif r['s'] == old['s']:
            merged[k] = {**old, 'f': r['f']}
    rows = sorted(merged.values(), key=lambda r: (r['m'], r['c'], r['u']))

    sig = lambda rs: [(r['m'], r['c'], r['u'], r['p'], r['a'], r['s']) for r in rs]
    changed = sig(rows) != sig(prev['rows'])
    history = dict(updatedAt=now.isoformat(timespec='minutes') if changed else prev['updatedAt'],
                   source='병무청_모집병 군지원 접수현황 (data.go.kr 15031295)', rows=rows)
    HISTORY.write_text(json.dumps(history, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    SITE_OUT.parent.mkdir(parents=True, exist_ok=True)
    SITE_OUT.write_text(json.dumps({**history, 'checkedAt': now.isoformat(timespec='minutes'), 'apiRows': len(fresh)},
                                   ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print(f'완료: API {len(fresh)}행 · 이력 {len(rows)}행 · 변경 {"있음" if changed else "없음"}')


if __name__ == '__main__':
    main()
