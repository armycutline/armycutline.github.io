"""site/ + data/ → public/ (GitHub Pages에 그대로 올라가는 정적 파일).

인증키는 이 단계에서 전혀 쓰지 않는다. 빌드가 끝나면 scripts/check_secrets.py 로 결과물을 다시 검사한다.

선택 환경변수 (GitHub 저장소 Settings → Variables 에 넣음, 비밀값 아님)
  SITE_URL                  공개 주소 (없으면 GITHUB_REPOSITORY로 https://아이디.github.io/저장소/ 를 만듦)
  GOATCOUNTER_CODE          조회수 통계(GoatCounter) 코드. 비우면 통계 스크립트를 전혀 넣지 않음
  GOOGLE_SITE_VERIFICATION  구글 서치 콘솔 소유 확인 값(HTML 태그 방식의 content 값)
"""
import hashlib, html, json, os, re, shutil, sys
from datetime import datetime, timezone, timedelta
from pathlib import Path
from urllib.parse import urlencode

sys.path.insert(0, str(Path(__file__).resolve().parent))
import seo_pages as seo

ROOT = Path(__file__).resolve().parent.parent
SITE, DATA, OUT = ROOT / 'site', ROOT / 'data', ROOT / 'public'
KST = timezone(timedelta(hours=9))
e = html.escape


def site_url():
    u = os.environ.get('SITE_URL', '').strip()
    if not u and os.environ.get('GITHUB_REPOSITORY'):
        owner, repo = os.environ['GITHUB_REPOSITORY'].split('/', 1)
        u = f'https://{owner.lower()}.github.io/' if repo.lower() == f'{owner.lower()}.github.io' else f'https://{owner.lower()}.github.io/{repo}/'
    return (u.rstrip('/') + '/') if u else ''


def context(ver, updated):
    site = site_url()
    base = re.sub(r'^https?://[^/]+', '', site) or '/'
    repository = os.environ.get('GITHUB_REPOSITORY', '')
    repo = f'https://github.com/{repository}' if repository else 'https://github.com/'
    review_issue = urlencode({'title': '복무 후기 인용 삭제 요청', 'body': '인용된 원문 링크:\n특기명 또는 특기코드:\n'})
    gc = re.sub(r'[^a-z0-9-]', '', os.environ.get('GOATCOUNTER_CODE', '').strip().lower())
    gc_origin = f'https://{gc}.goatcounter.com' if gc else ''
    csp = ("default-src 'none'; script-src 'self'" + (' https://gc.zgo.at' if gc else '') +
           "; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:" + (f' {gc_origin}' if gc else '') +
           "; connect-src 'self'" + (f' {gc_origin}' if gc else '') + "; manifest-src 'self'; base-uri 'none'; form-action 'none'")
    gv = re.sub(r'[^A-Za-z0-9_-]', '', os.environ.get('GOOGLE_SITE_VERIFICATION', '').strip())
    return dict(
        site=site, base=base, repo=repo, ver=ver, updated=updated, gc=gc,
        review_issues=f'{repo}/issues/new?{review_issue}' if repository else '',
        csp=f'<meta http-equiv="Content-Security-Policy" content="{csp}"><meta name="referrer" content="strict-origin-when-cross-origin">',
        verify=f'<meta name="google-site-verification" content="{gv}">' if gv else '',
        analytics=(f'<meta name="gc-endpoint" content="{gc_origin}">'
                   f'<script data-goatcounter="{gc_origin}/count" async src="https://gc.zgo.at/count.js"></script>') if gc else '',
        analytics_note='방문 통계는 쿠키 없이 GoatCounter로 집계해요(개인 식별 정보 없음).' if gc else '',
    )


VIEWS_JS = """(async()=>{const el=document.getElementById('views'),gc=document.querySelector('meta[name="gc-endpoint"]');if(!el||!gc)return;
try{const r=await fetch(gc.content+'/counter/'+encodeURIComponent(el.dataset.path)+'.json');if(!r.ok)return;const v=await r.json();
el.innerHTML=v.count_unique?'이 특기를 본 사람 <b></b>명':'이 특기 조회 <b></b>회';el.querySelector('b').textContent=v.count_unique||v.count;el.hidden=false}catch(e){}})();
"""


def load_status():
    hist = DATA / 'status_live.json'
    if hist.is_file():
        live = json.loads(hist.read_text(encoding='utf-8'))
    else:
        seed = json.loads((DATA / 'status_seed.json').read_text(encoding='utf-8'))
        rows = [dict(m=s['month'], c=s['code'], u=s['unit'], n=s['name'], p=s['plan'], a=s['applicants'], r=s.get('displayRate') or '',
                     cy=s['cycle'], s=s['applyStart'], e=s['applyEnd'], pr=3, f='2026-11-29') for s in seed if s['priority'] == 3]
        live = dict(updatedAt='2026-11-29T12:00+09:00', rows=rows)

    live_site = OUT / 'data' / 'status_live.json'
    if live_site.is_file():
        collected = json.loads(live_site.read_text(encoding='utf-8'))
        if collected.get('updatedAt') == live['updatedAt'] and 'checkedAt' in collected:
            live.update(checkedAt=collected['checkedAt'], apiRows=collected['apiRows'])

    rows = {(r['m'], r['c'], r['u']): r for r in live['rows']}
    for row in json.loads((DATA / 'status_backfill.json').read_text(encoding='utf-8')):
        key = (row['m'], row['c'], row['u'])
        official = rows.get(key)
        # 병무청 공식 API 값이 항상 우선. 과거 공개 집계(블로그·아카이브)는 공식 값이 없는 칸만 채운다.
        if official is None:
            rows[key] = row
    live['rows'] = [rows[key] for key in sorted(rows)]
    live['source'] = '병무청 접수현황 API 및 과거 공개 집계 자료. 행별 출처는 ref 참조.'
    return live


def main():
    live = load_status()
    if OUT.exists():
        shutil.rmtree(OUT)
    (OUT / 'data').mkdir(parents=True)
    shutil.copytree(SITE / 'fonts', OUT / 'fonts')

    cut = json.loads((DATA / 'cutoffs.json').read_text(encoding='utf-8'))
    A = json.loads((DATA / 'profile.json').read_text(encoding='utf-8'))
    verify = json.loads((DATA / 'verify.json').read_text(encoding='utf-8'))
    reviews = json.loads((DATA / 'reviews.json').read_text(encoding='utf-8'))
    duties = json.loads((DATA / 'duties.json').read_text(encoding='utf-8'))
    (OUT / 'data' / 'status_live.json').write_text(json.dumps(live, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    for f in ['cutoffs.json', 'profile.json']:
        shutil.copyfile(DATA / f, OUT / 'data' / f)

    app = (SITE / 'app.js').read_text(encoding='utf-8')
    css = (SITE / 'static.css').read_text(encoding='utf-8')
    review_css = (SITE / 'reviews.css').read_text(encoding='utf-8')
    duty_css = (SITE / 'duties.css').read_text(encoding='utf-8')
    theme_css = (SITE / 'theme.css').read_text(encoding='utf-8')
    theme_js = (SITE / 'theme.js').read_text(encoding='utf-8')
    css += '\n' + review_css + '\n' + duty_css
    ver = hashlib.sha256((app + css + theme_css + theme_js + (DATA / 'cutoffs.json').read_text(encoding='utf-8')).encode()).hexdigest()[:10]
    (OUT / 'app.js').write_text(app.replace('__VER__', ver), encoding='utf-8')
    (OUT / 'static.css').write_text(css, encoding='utf-8')
    (OUT / 'theme.css').write_text(theme_css, encoding='utf-8')
    (OUT / 'theme.js').write_text(theme_js, encoding='utf-8')
    (OUT / 'views.js').write_text(VIEWS_JS, encoding='utf-8')

    today = datetime.now(KST).strftime('%Y-%m-%d')
    updated = datetime.fromisoformat(live.get('checkedAt') or live['updatedAt']).astimezone(KST).strftime('%Y-%m-%d %H:%M')
    ctx = context(ver, updated)
    summ = seo.summarize(cut, live, today)
    by_cut = seo.cutoff_rank(summ, A['scoring'])
    if reviews.keys() - summ.keys():
        raise ValueError(f'알 수 없는 후기 특기 코드: {sorted(reviews.keys() - summ.keys())}')
    med6 = sorted(s['avg6'] for s in summ.values() if s['avg6'] is not None)
    median6 = round(med6[len(med6) // 2], 1) if med6 else None

    # ---- 메인 화면 ----
    desc = '육군 기술행정병(기행병)의 특기별 합격선 순위와 경쟁률을 보고 내 자격증·전공으로 지원 점수를 계산하세요.'
    app_ld = {'@context': 'https://schema.org', '@type': 'WebApplication', 'name': '기행병 꿀보직 커트라인', 'applicationCategory': 'EducationalApplication',
              'operatingSystem': 'Any', 'inLanguage': 'ko', 'description': desc, 'offers': {'@type': 'Offer', 'price': '0', 'priceCurrency': 'KRW'}}
    if ctx['site']:
        app_ld['url'] = ctx['site']
    seohead = (f'<meta name="description" content="{e(desc)}">'
               + (f'<link rel="canonical" href="{e(ctx["site"])}"><meta property="og:url" content="{e(ctx["site"])}">' if ctx['site'] else '')
               + '<meta property="og:type" content="website"><meta property="og:locale" content="ko_KR">'
               + '<meta property="og:title" content="기행병 커트라인·실시간 경쟁률 | 육군 기술행정병 꿀보직 찾기">'
               + f'<meta property="og:description" content="{e(desc)}">' + ctx['verify'] + ctx['analytics'] + seo.jsonld(app_ld))
    specs = len(summ)
    items = ''.join(f'<li>{v}</li>' for v in verify['items'])
    page = (SITE / 'index.template.html').read_text(encoding='utf-8')
    page = (page.replace('__CSP__', ctx['csp']).replace('__SEOHEAD__', seohead).replace('__INTRO__', seo.intro_html(summ, ctx))
                .replace('__RANK_PREVIEW__', seo.rank_preview(by_cut))
                .replace('__REVIEW_CSS__', review_css)
                .replace('__REVIEWS__', seo.review_templates(reviews, ctx['review_issues']))
                .replace('__DUTY_CSS__', duty_css).replace('__DUTIES__', seo.duty_templates(duties))
                .replace('__ANALYTICS_NOTE__', ctx['analytics_note'] + (' ' if ctx['analytics_note'] else ''))
                .replace('__VERIFY__', items).replace('__VDATE__', verify['date']).replace('__SPECS__', str(specs))
                .replace('__ROWS__', f"{len(cut['rows']):,}").replace('__VER__', ver).replace('__REPO__', ctx['repo']))
    page = page.replace('</style>', '.seo-intro{max-width:760px;margin:26px auto 0;padding:0 20px;font-size:13px;color:var(--muted);text-align:left}'
                        '.seo-intro h2{font-size:15px;color:var(--accent);margin-bottom:4px}.seo-links{display:flex;flex-wrap:wrap;gap:4px 10px;margin-top:8px;max-height:96px;overflow:hidden}'
                        '.seo-links a{font-size:12px;color:var(--muted)}</style>', 1)
    assert '__' not in page.replace('__proto__', ''), '치환되지 않은 자리표시자'
    (OUT / 'index.html').write_text(page, encoding='utf-8')

    # ---- 특기별 페이지 · 순위 · 사이트맵 ----
    views_tag = '<script src="../../views.js" defer></script>' if ctx['gc'] else ''
    for c, s in summ.items():
        d = OUT / 't' / c
        d.mkdir(parents=True)
        html_s = seo.spec_page(s, ctx, median6, seo.top_certs_for(A, c), reviews.get(c, []), duties.get(c, {}))
        (d / 'index.html').write_text(html_s.replace('</head>', views_tag + '</head>', 1), encoding='utf-8')
    (OUT / 'rank').mkdir()
    (OUT / 'rank' / 'index.html').write_text(seo.rank_page(summ, ctx, by_cut), encoding='utf-8')
    sm = seo.sitemap(sorted(summ), ctx['site'], today)
    if sm:
        (OUT / 'sitemap.xml').write_text(sm, encoding='utf-8')
    (OUT / 'robots.txt').write_text('User-agent: *\nAllow: /\n' + (f'Sitemap: {ctx["site"]}sitemap.xml\n' if ctx['site'] else ''), encoding='utf-8')

    (OUT / '404.html').write_text('<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=./"><title>이동 중</title><a href="./">처음으로</a>', encoding='utf-8')
    for icon in (SITE / 'icons').iterdir():   # 철모 아이콘 (scripts/make_icons.py로 생성)
        shutil.copyfile(icon, OUT / icon.name)
    (OUT / '.nojekyll').write_text('', encoding='utf-8')
    total = sum(p.stat().st_size for p in OUT.rglob('*') if p.is_file())
    print(f'빌드 완료: {OUT} · {total / 1e6:.1f} MB · 특기 페이지 {len(summ)}개 · 경쟁률 {len(live["rows"])}행 ({updated})'
          f' · 주소 {ctx["site"] or "(미정: 로컬)"} · 통계 {"GoatCounter " + ctx["gc"] if ctx["gc"] else "꺼짐"}')


if __name__ == '__main__':
    main()
    if os.environ.get('OFFLINE_OUT'):   # 로컬에서만: 인터넷 없이 여는 단일 HTML도 함께 갱신
        import build_offline
        build_offline.build(os.environ['OFFLINE_OUT'])
