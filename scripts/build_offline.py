"""public/ (웹 빌드 결과) → 인터넷 없이 열리는 HTML 한 파일.

- app.js, theme.js, theme.css, 글꼴, 아이콘을 모두 파일 안에 넣는다.
- data/*.json 은 gzip+base64로 넣고, 페이지의 getJSON 이 내장 데이터를 먼저 읽게 한다.
- 경쟁률은 빌드 시점 값(실시간 갱신은 웹 사이트에서).
- 특기별 페이지·순위 페이지 링크는 공개 사이트 주소로 바꾼다.

사용: python scripts/build_offline.py <출력 파일 경로>   (또는 build_site.py 실행 시 OFFLINE_OUT 환경변수)
인증키는 다루지 않는다. 결과물은 check_secrets.py 패턴으로 다시 검사한다.
"""
import base64, gzip, json, mimetypes, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PUB = ROOT / 'public'
SITE_URL = 'https://armycutline.github.io/'


def b64(path):
    return base64.b64encode(path.read_bytes()).decode()


def data_uri(path):
    mime = {'.woff': 'font/woff', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.png': 'image/png'}.get(path.suffix) \
        or mimetypes.guess_type(path.name)[0] or 'application/octet-stream'
    return f'data:{mime};base64,{b64(path)}'


def inline_css(css, base):
    def sub(m):
        ref = m.group(2).split('?')[0]
        p = (base / ref).resolve()
        return f'url("{data_uri(p)}")' if p.is_file() and PUB in p.parents else m.group(0)
    return re.sub(r'url\((["\']?)([^)"\']+)\1\)', sub, css)


def build(out):
    html = (PUB / 'index.html').read_text(encoding='utf-8')
    # 오프라인 파일은 인라인 스크립트가 필요하므로 웹용 보안 정책(meta CSP)을 뺀다. 외부 요청은 원래 없음.
    html = re.sub(r'<meta http-equiv="Content-Security-Policy"[^>]*>', '', html)
    html = re.sub(r'<link rel="preload"[^>]*>', '', html)
    # 아이콘
    html = re.sub(r'(<link rel="(?:icon|apple-touch-icon)"[^>]*href=")([^"]+)(")',
                  lambda m: m.group(1) + data_uri(PUB / m.group(2).split('?')[0]) + m.group(3) if (PUB / m.group(2).split('?')[0]).is_file() else m.group(0), html)
    # 스타일시트
    def css_link(m):
        p = PUB / m.group(1).split('?')[0]
        return '<style>' + inline_css(p.read_text(encoding='utf-8'), p.parent) + '</style>' if p.is_file() else m.group(0)
    html = re.sub(r'<link rel="stylesheet" href="([^"]+)">', css_link, html)
    html = re.sub(r'<style>(.*?)</style>', lambda m: '<style>' + inline_css(m.group(1), PUB) + '</style>', html, flags=re.S)
    # 데이터: gzip+base64 내장 + getJSON 가로채기
    blobs = ''
    for name in ['cutoffs.json', 'profile.json', 'status_live.json']:
        raw = (PUB / 'data' / name).read_bytes()
        blobs += f'<script type="text/plain" id="embed-{name}">{base64.b64encode(gzip.compress(raw, 9)).decode()}</script>\n'
    shim = r'''<script>
/* 오프라인 단일 파일: data/*.json 요청을 파일 안에 넣어 둔 데이터로 대신한다 */
window.__offline=true;
const __nativeFetch=window.fetch.bind(window);
window.fetch=async(url,opt)=>{const m=String(url).match(/data\/([\w.-]+\.json)/);const el=m&&document.getElementById('embed-'+m[1]);
  if(!el)return __nativeFetch(url,opt);
  const bin=Uint8Array.from(atob(el.textContent.trim()),c=>c.charCodeAt(0));
  const text=await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  return new Response(text,{status:200,headers:{'Content-Type':'application/json'}})};
</script>'''
    # 스크립트(theme.js는 head에서 바로, app.js는 끝에서)
    def js_tag(m):
        p = PUB / m.group(1).split('?')[0]
        return '<script>' + p.read_text(encoding='utf-8').replace('</script', '<\\/script') + '</script>' if p.is_file() else m.group(0)
    html = re.sub(r'<script src="(theme\.js[^"]*)"></script>', js_tag, html)
    html = re.sub(r'<script src="(app\.js[^"]*)" defer></script>', lambda m: blobs + shim + js_tag(m), html)
    # 특기별·순위 페이지 링크는 공개 사이트로
    html = re.sub(r'href="(rank/|t/[\w.]+/)"', lambda m: f'href="{SITE_URL}{m.group(1)}" target="_blank" rel="noopener"', html)
    html = html.replace('href="fonts/OFL-PoorStory.txt"', f'href="{SITE_URL}fonts/OFL-PoorStory.txt" target="_blank" rel="noopener"')
    left = [x for x in re.findall(r'(?:src|href)="(?!https?:|data:|#|mailto:)([^"]+)"', html) if not x.startswith('javascript')]
    out = Path(out)
    out.write_text(html, encoding='utf-8')
    print(f'오프라인 파일: {out.name} · {out.stat().st_size / 1e6:.1f} MB' + (f' · 남은 상대경로 {sorted(set(left))[:8]}' if left else ''))


if __name__ == '__main__':
    if len(sys.argv) < 2:
        sys.exit('사용: python scripts/build_offline.py <출력 파일 경로>')
    build(sys.argv[1])
