"""인증키 노출 검사. 저장소 전체와 빌드 결과(public/)를 훑어서 키처럼 보이는 것이 있으면 실패한다.

- 환경변수 MMA_SERVICE_KEY 가 있으면 그 실제 값(원문·URL 인코딩·디코딩 형태)이 어디에도 없는지 확인한다.
- 키 형태(공공데이터포털 인증키: 64자리 16진수, 또는 끝이 == 인 긴 Base64)와 serviceKey= 문자열도 찾는다.
- 찾은 값 자체는 절대 출력하지 않고 파일 경로와 줄 번호만 알려 준다.
로컬에서는 커밋 전에 자동 실행된다 (.githooks/pre-commit).
"""
import os, re, sys, urllib.parse
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SKIP_DIRS = {'.git', '__pycache__', 'node_modules'}
SKIP_FILES = {'check_secrets.py'}
BAD_NAMES = re.compile(r'(^\.env(\..*)?$|\.local\.txt$|^api[_-]?key|^secrets?\b|\.pem$|\.key$)', re.I)
PATTERNS = [
    ('serviceKey 값', re.compile(r'serviceKey=[A-Za-z0-9%+/=]{20,}')),
    ('64자리 16진수 키', re.compile(r'(?<![0-9a-fA-F])[0-9a-fA-F]{64}(?![0-9a-fA-F])')),
    ('Base64 인증키', re.compile(r'(?<![A-Za-z0-9+/])[A-Za-z0-9+/]{80,}={1,2}')),
    ('키 대입문', re.compile(r'(?i)(service_?key|api_?key|DATA_GO_KR\w*)\s*[:=]\s*["\']?[A-Za-z0-9%+/]{20,}')),
]


def needles():
    k = os.environ.get('MMA_SERVICE_KEY', '').strip()
    if not k:
        return []
    forms = {k, urllib.parse.unquote(k), urllib.parse.quote(urllib.parse.unquote(k), safe='')}
    return [f for f in forms if len(f) >= 16]


def main():
    found, secret_forms = [], needles()
    for p in ROOT.rglob('*'):
        if any(part in SKIP_DIRS for part in p.parts) or not p.is_file() or p.name in SKIP_FILES:
            continue
        rel = p.relative_to(ROOT).as_posix()
        if BAD_NAMES.search(p.name):
            found.append(f'{rel}: 올리면 안 되는 이름의 파일')
            continue
        if p.stat().st_size > 30_000_000:
            continue
        try:
            text = p.read_text(encoding='utf-8')
        except (UnicodeDecodeError, OSError):
            continue   # 글꼴 등 이진 파일
        for s in secret_forms:
            if s in text:
                line = text[:text.index(s)].count('\n') + 1
                found.append(f'{rel}:{line}: 실제 인증키 값')
        for label, rx in PATTERNS:
            m = rx.search(text)
            if m:
                found.append(f'{rel}:{text[:m.start()].count(chr(10)) + 1}: {label}처럼 보이는 문자열')
    if found:
        print('인증키 노출 위험이 있어 중단합니다 (값은 표시하지 않음):', file=sys.stderr)
        for f in found:
            print('  -', f, file=sys.stderr)
        sys.exit(1)
    print(f'인증키 검사 통과 (실제 키 대조 {"함" if secret_forms else "생략: 환경변수 없음"})')


if __name__ == '__main__':
    main()
