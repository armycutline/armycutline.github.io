"""검색엔진용 정적 페이지: 특기별 페이지(t/<코드>/), 꿀보직 순위(rank/), sitemap.xml.

자바스크립트 없이도 내용이 읽히도록 모든 숫자를 HTML에 직접 넣는다.
build_site.py 에서 호출한다.
"""
import html, json, statistics
from datetime import datetime, timezone, timedelta

KST = timezone(timedelta(hours=9))
e = html.escape


def num(v):
    return int(v) if float(v) == int(v) else round(v, 1)


def adjust(r):
    m = r['month']
    return num(r['score'] - (16 if m < '2026-01' else 5 if m < '2026-04' else 0))


def month_label(m):
    return f'{m[:4]}년 {int(m[5:])}월'


def summarize(cut, live, today):
    """특기별 대표 부대(육군훈련소 우선) 기준 요약."""
    by_code = {}
    for r in cut['rows']:
        by_code.setdefault(r['code'], []).append(r)
    st_by = {}
    for s in live['rows']:
        st_by.setdefault(s['c'], []).append(s)
    out = {}
    for c in sorted(set(by_code) | set(st_by)):
        rows = by_code.get(c, [])
        units = {r['unit'] for r in rows} | {s['u'] for s in st_by.get(c, [])}
        unit = '육군훈련소' if '육군훈련소' in units else (sorted(units)[0] if units else '')
        rs = sorted((r for r in rows if r['unit'] == unit), key=lambda r: r['month'])
        ss = sorted((s for s in st_by.get(c, []) if s['u'] == unit), key=lambda s: s['m'])
        done = [s for s in ss if not (s['s'] <= today <= s['e'])]
        live_now = next((s for s in ss if s['s'] <= today <= s['e']), None)
        recent = [adjust(r) for r in rs[-6:]]
        last_s = done[-1] if done else None
        out[c] = dict(code=c, name=cut['names'].get(c) or (ss[-1]['n'] if ss else c), unit=unit, rows=rs, statuses=ss,
                      last=rs[-1] if rs else None, recent=recent, avg6=round(statistics.mean(recent), 1) if recent else None,
                      last_s=last_s, ratio=round(last_s['a'] / last_s['p'], 2) if last_s and last_s['p'] else None, live=live_now)
    return out


def head(title, desc, canonical, depth, ctx, extra=''):
    up = '../' * depth
    can = f'<link rel="canonical" href="{e(canonical)}">' if canonical else ''
    og = (f'<meta property="og:type" content="website"><meta property="og:title" content="{e(title)}">'
          f'<meta property="og:description" content="{e(desc)}"><meta property="og:locale" content="ko_KR">'
          + (f'<meta property="og:url" content="{e(canonical)}">' if canonical else ''))
    return (f'<!doctype html><html lang="ko"><head><meta charset="utf-8">{ctx["csp"]}'
            f'<meta name="viewport" content="width=device-width,initial-scale=1"><title>{e(title)}</title>'
            f'<meta name="description" content="{e(desc)}">{can}{og}{ctx["verify"]}'
            f'<meta name="color-scheme" content="light dark"><script src="{up}theme.js?v={ctx["ver"]}"></script><link rel="icon" href="{up}favicon.ico" sizes="48x48"><link rel="icon" href="{up}favicon.svg" type="image/svg+xml"><link rel="icon" href="{up}icon-96.png" sizes="96x96" type="image/png"><link rel="icon" href="{up}icon-192.png" sizes="192x192" type="image/png"><link rel="apple-touch-icon" href="{up}apple-touch-icon.png">'
            f'<link rel="stylesheet" href="{up}static.css?v={ctx["ver"]}"><link rel="stylesheet" href="{up}theme.css?v={ctx["ver"]}">{ctx["analytics"]}{extra}</head><body>'
            f'<header class="bar"><a class="brand" href="{up}"><span class="dot"></span>꿀보직 커트라인</a>'
            f'<nav><button class="theme-toggle" type="button" data-theme-toggle>다크 모드</button><a href="{up}rank/">합격선 순위</a><a href="{up}">특기 검색·점수 계산</a></nav></header><main class="wrap">')


def foot(ctx, depth):
    up = '../' * depth
    return (f'</main><footer class="wrap foot"><p>병무청 공개 자료와 과거 공개 집계를 바탕으로 한 비공식 참고 도구예요. '
            f'지원 전에 <a href="https://mwpt.mma.go.kr" rel="noopener" target="_blank">병무청 누리집</a>에서 꼭 확인하세요. {ctx["analytics_note"]}</p>'
            f'<p><a href="{up}">처음으로</a> · <a href="{up}rank/">합격선 순위</a> · <a href="{e(ctx["repo"])}" rel="noopener" target="_blank">GitHub</a></p></footer></body></html>')


def jsonld(obj):
    return '<script type="application/ld+json">' + json.dumps(obj, ensure_ascii=False).replace('</', '<\\/') + '</script>'


REVIEW_GALLERIES = {
    'army': ('board', '육군 갤러리'),
    'unjeonbyeong': ('mgallery/board', '운전병 마이너 갤러리'),
    'war': ('mgallery/board', '군사 마이너 갤러리'),
}


def reviews_html(reviews, issues_url):
    latest = max((r['month'] for r in reviews), default='')
    recent = f' · 최근 {month_label(latest)}' if latest else ''
    head = (f'<div class="review-head"><h2 id="h-reviews">복무 후기</h2>'
            f'<span class="review-count">후기 {len(reviews)}개{recent}</span></div>')
    if not reviews:
        return head + '<p class="review-note">아직 이 특기에 실을 수 있는 후기가 없어요.</p>'
    items = []
    for r in sorted(reviews, key=lambda row: row['month'], reverse=True):
        gallery = r.get('gallery', 'army')
        path, name = REVIEW_GALLERIES[gallery]
        url = f'https://gall.dcinside.com/{path}/view/?id={gallery}&no={r["post"]}'
        items.append(f'<li class="review-entry"><span class="review-tag">{e(r["tag"])}</span>'
                     f'<span class="review-tone">{e(r["tone"])}</span>'
                     f'<blockquote cite="{e(url)}">“{e(r["quote"])}”</blockquote>'
                     f'<p class="review-source"><a href="{e(url)}" target="_blank" rel="noopener noreferrer">디시 {e(name)}</a>'
                     f' · <time datetime="{e(r["month"])}">{month_label(r["month"])}</time> · {e(r["part"])}</p></li>')
    issues = (f'<a href="{e(issues_url)}" target="_blank" rel="noopener noreferrer">GitHub Issues</a>'
              if issues_url else '공개 저장소의 GitHub Issues')
    return (head + '<p class="review-note"><strong>개인 경험담, 검증 안 됨</strong> · 게시글이나 댓글의 일부를 인용했어요. '
            '같은 특기라도 배치와 복무 시기에 따라 경험이 달라질 수 있어요.</p>'
            '<ul class="review-list">' + ''.join(items) + '</ul>'
            f'<p class="review-note">본인 글의 인용을 빼 달라는 요청은 {issues}로 받습니다. 해당 원문 링크를 적어 주세요.</p>')


def review_templates(reviews, issues_url):
    return ''.join(f'<template id="reviews-{e(code)}">{reviews_html(entries, issues_url)}</template>'
                   for code, entries in {'empty': [], **reviews}.items())


MMA_DUTY_LIST = ('https://www.mma.go.kr/conscription/recruit_service/procedure/army/'
                 'S_board_text.do?mc=mma0000388&gun_gbcd=1&mojip_gbcd=1')
MMA_RECRUITMENT = 'https://www.mma.go.kr/contents.do?mc=mma0000386'


def duty_overview(duty):
    heading = '<h2 id="h-duty-overview">직무 개요 및 임무</h2>'
    photo = duty.get('photo')
    photo_link = (f'<a href="https://www.mma.go.kr{e(photo)}" target="_blank" rel="noopener">병무청 관련 사진</a>'
                  if photo else '')
    description = duty.get('overview') or '이 특기의 직무 개요는 병무청 안내에서 확인해 주세요.'
    return f'<div class="duty-heading">{heading}{photo_link}</div><p>{e(description)}</p>'


def duty_details(duty):
    heading = '<h3 id="h-duty-guide">병무청 특기별 지원 안내</h3>'
    source = f'<a href="{e(MMA_DUTY_LIST)}" target="_blank" rel="noopener">병무청 군사특기 안내</a>'
    if not duty:
        return heading + f'<p class="duty-source">{source}에서 특기별 세부 요건을 확인하세요.</p>'
    direct = ' · '.join(duty['direct']) or '별도 표기 없음'
    indirect = ' · '.join(duty['indirect']) or '별도 표기 없음'
    physical = duty['physical'] or ['특기 설명에 별도 신체 조건이 표시되지 않았어요.']
    training = f' → 병과교육({e(duty["training"])})' if duty['training'] else ''
    apply = f'<a href="{MMA_RECRUITMENT}" target="_blank" rel="noopener">병무청 최신 모집안내</a>'
    def items(values):
        return '<ul>' + ''.join(f'<li>{e(v)}</li>' for v in values) + '</ul>'
    return (heading + '<dl><dt>관련 분야</dt><dd class="duty-fields">'
            f'<p><strong>직접</strong> {e(direct)}</p><p><strong>간접</strong> {e(indirect)}</p></dd>'
            f'<dt>신체사항</dt><dd>{items(physical)}</dd><dt>지원자격</dt><dd>{items(duty["eligibility"])}</dd>'
            '<dt>지원부터 배치까지</dt><dd>지원 → 1차 선발 → 해당자 서류 확인·신체검사 → 최종 선발 → 입영 '
            f'→ 기초군사훈련(5주){training} → 부대 배치</dd></dl>'
            f'<p class="duty-source">{source} · 자료 수정일 {e(duty["updated"])}<br>'
            f'일반 기술행정병의 면접 전형은 현재 미실시입니다. 전형과 교육 일정은 {apply}를 확인하세요.</p>')


def duty_templates(duties):
    return ''.join(f'<template id="duty-{e(code)}"><div>{duty_overview(duty)}</div><div>{duty_details(duty)}</div></template>'
                   for code, duty in {'empty': {}, **duties}.items())


def spec_page(s, ctx, median6, top_certs, reviews, duty):
    c, n = s['code'], s['name']
    last, live = s['last'], s['live']
    url = f'{ctx["site"]}t/{c}/' if ctx['site'] else ''
    bits = []
    if last: bits.append(f'최근 보정 합격선 {adjust(last)}점({month_label(last["month"])} 입영)')
    if len(s['recent']) > 1: bits.append(f'최근 {len(s["recent"])}회 {min(s["recent"])}–{max(s["recent"])}점')
    if s['ratio'] is not None: bits.append(f'최근 경쟁률 {s["ratio"]:.2f}:1')
    desc = f'육군 기술행정병 {n}({c}) 커트라인·경쟁률. ' + (', '.join(bits) + '. ' if bits else '') + '입영월별 합격선, 지원현황, 인정 자격증 배점, 내 점수 계산.'
    title = f'{n} 커트라인·경쟁률 ({c}) | 기행병 꿀보직 커트라인'
    crumbs = jsonld({'@context': 'https://schema.org', '@type': 'BreadcrumbList', 'itemListElement': [
        {'@type': 'ListItem', 'position': 1, 'name': '기행병 꿀보직 커트라인', 'item': ctx['site'] or None},
        {'@type': 'ListItem', 'position': 2, 'name': f'{n} 커트라인', 'item': url or None}]})
    h = [head(title, desc, url, 2, ctx, crumbs)]
    h.append(f'<p class="crumb"><a href="../../">기행병 커트라인</a> › {e(n)}</p>')
    h.append(f'<h1>{e(n)} 커트라인·경쟁률 <small>{e(c)} · {e(s["unit"])} 입영</small></h1>')
    if ctx['gc']:
        h.append(f'<p class="views" id="views" data-path="{e(ctx["base"])}t/{e(c)}/" hidden></p>')
    h.append('<section class="duty-overview" aria-labelledby="h-duty-overview">' + duty_overview(duty) + '</section>')
    h.append('<dl class="tick">')
    h.append(f'<div><dt>최근 보정 합격선</dt><dd>{adjust(last) if last else "—"}<span>점</span></dd><small>{month_label(last["month"]) + " 입영" if last else "미확보"}</small></div>')
    h.append(f'<div><dt>최근 {len(s["recent"])}회 범위</dt><dd>{(str(min(s["recent"])) + "–" + str(max(s["recent"]))) if s["recent"] else "—"}</dd><small>보정 합격선</small></div>')
    h.append(f'<div><dt>최근 경쟁률</dt><dd>{f"{s['ratio']:.2f}" if s["ratio"] is not None else "—"}<span>:1</span></dd>'
             f'<small>{("접수 " + format(s["last_s"]["a"], ",") + " / 계획 " + format(s["last_s"]["p"], ",")) if s["last_s"] else ""}</small></div>')
    h.append(f'<div><dt>접수 중</dt><dd>{(format(live["a"], ",") + "<span>/" + format(live["p"], ",") + "</span>") if live else "없음"}</dd>'
             f'<small>{(month_label(live["m"]) + " 입영 · " + live["e"][5:].replace("-", "/") + " 마감") if live else e(ctx["updated"]) + " 기준"}</small></div>')
    h.append('</dl>')
    h.append(f'<p class="cta"><a class="btn" href="../../#{e(c)}">내 자격증·전공으로 점수 계산하기 →</a></p>')
    # 쉬운 편인가 (데이터로만 답함)
    if s['avg6'] is not None and median6 is not None:
        diff = round(s['avg6'] - median6, 1)
        level = '낮은' if diff < -2 else '높은' if diff > 2 else '비슷한'
        h.append('<section><h2>합격하기 쉬운 편인가요?</h2>'
                 f'<p>{e(n)}의 최근 {len(s["recent"])}회 평균 보정 합격선은 <b>{s["avg6"]}점</b>으로, 전체 특기 평균의 중앙값({median6}점)보다 '
                 f'<b>{abs(diff)}점 {"낮아요" if diff < 0 else "높아요" if diff > 0 else "같아요"}</b>. 합격선이 {level} 편이에요'
                 + (f'. 최근 경쟁률은 {s["ratio"]:.2f}:1이에요' if s['ratio'] is not None else '') +
                 '. 복무 환경(이른바 꿀보직 여부)은 부대마다 달라 이 자료로는 알 수 없어요.</p></section>')
    # 월별 표
    months = sorted({r['month'] for r in s['rows']} | {x['m'] for x in s['statuses']})[-12:]
    rmap = {r['month']: r for r in s['rows']}; smap = {x['m']: x for x in s['statuses']}
    if months:
        h.append('<section><h2>최근 입영월별 합격선·지원현황</h2><div class="scroll"><table><thead><tr><th>입영월</th><th>회차</th>'
                 '<th class="n">원점수</th><th class="n">보정</th><th class="n">계획</th><th class="n">접수</th><th class="n">경쟁률</th></tr></thead><tbody>')
        for m in reversed(months):
            r, x = rmap.get(m), smap.get(m)
            ratio = f'{x["a"] / x["p"]:.2f}' if x and x['p'] else '—'
            if x and x.get('ref'):
                ratio += f' <a href="{e(x["ref"])}" title="과거 공개 집계 · 마감 기준 미확인">출처</a>'
            h.append(f'<tr><td>{month_label(m)}</td><td>{e((x or {}).get("cy") or (r or {}).get("cycle") or "—")}</td>'
                     f'<td class="n">{num(r["score"]) if r else "—"}</td><td class="n">{adjust(r) if r else "—"}</td>'
                     f'<td class="n">{format(x["p"], ",") if x else "—"}</td><td class="n">{format(x["a"], ",") if x else "—"}</td><td class="n">{ratio}</td></tr>')
        h.append('</tbody></table></div><p class="note">보정 점수는 과거 점수를 현재 배점(출결 폐지, 봉사·다자녀 축소)으로 옮긴 추정이에요. 합격 보장 점수가 아니에요.</p></section>')
    if top_certs:
        h.append('<section><h2>점수가 높은 인정 자격증</h2><ul class="certs">' +
                 ''.join(f'<li><span>{e(nm)}</span><em>{e(grade)} · {e(rel)}</em><b>{int(sc)}점</b></li>' for nm, grade, rel, sc in top_certs) +
                 f'</ul><p class="note">전체 인정 자격증과 내 자격증 인정 여부는 <a href="../../#{e(c)}">점수 계산 화면</a>에서 볼 수 있어요.</p></section>')
    h.append('<section class="duty-guide" aria-labelledby="h-duty-guide">' + duty_details(duty) + '</section>')
    h.append('<section class="service-reviews" aria-labelledby="h-reviews">'
             + reviews_html(reviews, ctx['review_issues']) + '</section>')
    h.append(foot(ctx, 2))
    return ''.join(h)


def cutoff_rank(summ, scoring):
    rows = []
    for s in summ.values():
        code = s['code']
        basis = scoring.get(code)
        if code.startswith('M') or not basis or any(basis.get(k) for k in ('driver', 'allFields', 'fixedMajor')):
            continue
        if s['avg6'] is not None and s['last']['month'] >= '2025-06':
            rows.append(s)
    return sorted(rows, key=lambda s: (-s['avg6'], s['code']))


def rank_preview(rows):
    if not rows:
        return '<p class="note">순위를 표시할 합격선 자료가 없어요.</p>'
    items = [
        f'<li><a href="#{e(s["code"])}"><span><span class="rank-number">{i}위</span> {e(s["name"])} <span class="spec-code">{e(s["code"])}</span></span>'
        f'<span class="rank-score">{s["avg6"]:g}점</span></a></li>'
        for i, s in enumerate(rows, 1)
    ]
    preview = '<ol class="welcome-rank">' + ''.join(items[:5]) + '</ol>'
    if len(items) > 5:
        preview += (f'<details class="rank-more"><summary>나머지 {len(items) - 5}개 보기</summary>'
                    '<ol class="welcome-rank" start="6">' + ''.join(items[5:]) + '</ol></details>')
    return preview


def rank_page(summ, ctx, by_cut):
    general = lambda s: not s['code'].startswith('M')   # 중졸 기술양성(M코드)은 지원 자격이 달라 순위에서 제외
    by_comp = sorted((s for s in summ.values() if general(s) and s['ratio'] is not None and s['last_s']['m'] >= '2025-06'), key=lambda s: (s['ratio'], s['code']))
    title = '육군 기술행정병 합격선 순위·경쟁률 | 기행병 꿀보직 커트라인'
    desc = '육군 기술행정병의 최근 평균 보정 합격선이 높은 순과 최근 경쟁률이 낮은 순을 확인하세요.'
    url = f'{ctx["site"]}rank/' if ctx['site'] else ''
    h = [head(title, desc, url, 1, ctx)]
    h.append('<h1>육군 기술행정병 합격선 순위·경쟁률</h1>')
    h.append(f'<p class="lead">특기별 대표 입영부대 기준 · 접수현황 {e(ctx["updated"])} 갱신</p>')
    def table(items):
        t = [f'<div class="scroll"><table><thead><tr><th class="n">#</th><th>특기</th><th class="n">최근 6회 평균</th><th class="n">최근 합격선</th>'
             f'<th class="n">최근 경쟁률</th><th>접수 중</th></tr></thead><tbody>']
        for i, s in enumerate(items, 1):
            t.append(f'<tr><td class="n">{i}</td><td><a href="../t/{e(s["code"])}/">{e(s["name"])}</a> <small>{e(s["code"])}</small></td>'
                     f'<td class="n">{s["avg6"] if s["avg6"] is not None else "—"}</td><td class="n">{adjust(s["last"]) if s["last"] else "—"}</td>'
                     f'<td class="n">{f"{s['ratio']:.2f}" if s["ratio"] is not None else "—"}</td>'
                     f'<td>{"● " + s["live"]["e"][5:].replace("-", "/") + " 마감" if s["live"] else ""}</td></tr>')
        t.append('</tbody></table></div>')
        return ''.join(t)
    h.append(f'<section><h2>커트라인이 높은 특기</h2><p class="note">최근 최대 6회 평균 보정 합격선이 높은 순 · {len(by_cut)}개<br>'
             '일반 배점 특기 기준이며 면허 배점·자격 또는 전공 고정 배점·중졸 기술양성 특기는 제외했어요.</p>' + table(by_cut) + '</section>')
    h.append('<section><h2>경쟁률이 낮은 특기</h2><p class="note">가장 최근에 마감된 정기모집의 1지망 경쟁률이 낮은 순 · 상위 40개</p>' + table(by_comp[:40]) + '</section>')
    h.append('<section><h2>자주 묻는 것</h2>'
             '<h3>기행병 꿀통·꿀보직은 어디인가요?</h3><p>“꿀”의 기준(근무 강도, 부대 위치, 자격증 활용 등)은 사람마다 달라요. 이 사이트는 <b>합격선과 경쟁률</b>만 객관적으로 보여 줘요. '
             '관심 특기를 눌러 월별 흐름과 인정 자격증을 확인하세요.</p>'
             '<h3>내 점수로 붙을 수 있을까요?</h3><p><a href="../">점수 계산 화면</a>에서 자격증·전공·가산점을 넣으면 특기별 최근 합격선과 달마다 비교해 줘요.</p>'
             '<h3>숫자는 얼마나 자주 바뀌나요?</h3><p>경쟁률은 병무청 접수현황 API를 15분마다 받아 갱신하고, 합격선은 회차 발표 뒤 반영해요.</p></section>')
    h.append(foot(ctx, 1))
    return ''.join(h)


def sitemap(codes, site, today):
    if not site:
        return None
    urls = [site, site + 'rank/'] + [f'{site}t/{c}/' for c in codes]
    return ('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
            ''.join(f'<url><loc>{e(u)}</loc><lastmod>{today}</lastmod></url>\n' for u in urls) + '</urlset>\n')


def top_certs_for(A, c, k=8):
    seen, out = set(), []
    for idx, score, *_ in A['links'].get(c, []):
        name, kind, grade, rel = A['terms'][idx]
        if kind == '전공' or score is None or name in seen:
            continue
        seen.add(name); out.append((name, grade, rel, score))
    return sorted(out, key=lambda x: (-x[3], x[0]))[:k]


def intro_html(summ, site_ctx):
    links = ''.join(f'<a href="t/{e(c)}/">{e(s["name"])} 커트라인</a>' for c, s in sorted(summ.items(), key=lambda kv: kv[1]['name']))
    return ('<section class="seo-intro"><h2>육군 기술행정병(기행병) 커트라인·경쟁률</h2>'
            '<p>특기별 입영월 1차 합격선, 15분마다 갱신되는 지원 경쟁률, 내 자격증·전공·가산점으로 계산한 점수를 한 화면에서 비교해요. '
            '특기별 평균 보정 합격선과 경쟁률은 <a href="rank/">합격선 순위</a>에서 비교할 수 있어요.</p>'
            f'<nav class="seo-links" aria-label="특기별 커트라인">{links}</nav></section>')
