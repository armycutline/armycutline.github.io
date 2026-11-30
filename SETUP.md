# 공개 절차 (운영자용 · 30분이면 됨)

**정해진 주소: https://armycutline.github.io/**
- GitHub 조직(Organization) `armycutline` 안에 저장소 `armycutline.github.io` 를 둡니다.
- 개인 계정 `coco1716` 은 그대로이고, 조직 관리자(Owner)가 됩니다. 커밋은 `coco1716` 이름으로 기록됩니다.
- 주소 맨 앞(루트)에 사이트가 있어서 구글 검색 결과에 철모 아이콘이 제대로 뜹니다.

> 이 파일은 운영자용 안내입니다. 공개 저장소에 올라가도 비밀 정보는 없습니다.

## 0. 인증키 원칙 (가장 중요)
- 인증키는 **GitHub Secrets 한 곳에만** 넣습니다. 파일·코드·이슈·커밋 메시지·채팅 어디에도 붙여 넣지 않습니다.
- 이 폴더(`cutline-site`)에는 키 파일이 없습니다. 로컬 키 파일은 이 폴더 **바깥**에 두고, `.gitignore`도 `*.local.txt`·`.env`·`api_key*`를 막습니다.
- 커밋할 때마다(`.githooks/pre-commit`), 배포할 때마다(Actions) `scripts/check_secrets.py`가 키처럼 보이는 문자열을 찾으면 멈춥니다.
- 혹시 키가 노출됐다면: 공공데이터포털 → 마이페이지 → 인증키 **재발급**(기존 키 즉시 무효) → GitHub Secret 값 교체. 커밋에서 지우는 것만으로는 부족합니다.

## 1. GitHub 계정·조직 준비
1. `coco1716` 계정으로 로그인.
2. **이메일 숨기기**: Settings → Emails → `Keep my email addresses private` 와 `Block command line pushes that expose my email` 켜기.
   (noreply 주소 `209990338+coco1716@users.noreply.github.com` 은 이미 이 저장소 커밋 설정에 넣어 둠)
3. **조직 만들기**: 오른쪽 위 `+` → `New organization` → **Free** 선택
   - Organization name: `armycutline`
   - Contact email: 아무 이메일(공개되지 않음)
   - "This organization belongs to: My personal account" 선택 → Next → 초대 단계는 Skip
4. 조직 Settings → **Authentication security** → `Require two-factor authentication` 켜기(권장. 개인 계정 2단계 인증을 먼저 켜야 함)

## 2. 이 컴퓨터에서 커밋 준비 (PowerShell)
```powershell
# cutline-site 폴더 안에서 실행 (이름·이메일·검사 훅은 이미 설정돼 있음)
git config --get user.name    # coco1716
git config --get user.email   # 209990338+coco1716@users.noreply.github.com
git add .
git status
```
`git status` 목록에 `public/`, `*.local.txt`, `api_key` 가 **없는지** 눈으로 한 번 확인한 뒤:
```powershell
git commit -m "꿀보직 커트라인 첫 공개"
```

## 3. 저장소 만들고 올리기
1. GitHub → New repository → **Owner: `armycutline`** (드롭다운에서 조직 선택) → 이름: **`armycutline.github.io`** (정확히 이대로)
   → **Public** → README·.gitignore·라이선스는 추가하지 않고 Create.
2. 화면에 나오는 명령으로 push:
```powershell
git branch -M main
git remote add origin https://github.com/armycutline/armycutline.github.io.git
git push -u origin main
```

## 4. 보안 설정 켜기 (저장소 Settings)
- **Code security** → `Secret scanning` 과 `Push protection` 켜기 (키가 실수로 push되면 GitHub가 막음).
- **Code security** → `Private vulnerability reporting` 켜기 (선택).
- **Actions → General** → Workflow permissions: `Read repository contents` 선택 (워크플로가 필요한 권한만 따로 받음),
  `Allow GitHub Actions to create and approve pull requests` 는 끔.
- **Branches** → main 보호 규칙(선택): force push 금지.

## 5. 인증키 넣기
Settings → Secrets and variables → Actions → **New repository secret**
- Name: `MMA_SERVICE_KEY`
- Secret: 공공데이터포털 인증키(일반 인증키, Encoding·Decoding 아무거나)

## 6. 사이트 켜기
1. Settings → Pages → Source: **GitHub Actions**.
2. Actions 탭 → `경쟁률 갱신·배포` → **Run workflow** 로 첫 실행.
3. 초록 체크가 뜨면 **https://armycutline.github.io/** 에서 확인. 이후 15분마다 자동 갱신.
4. (조직 Settings → Actions → General 에서 Actions가 막혀 있지 않은지 확인. 기본은 허용)

## 7. 운영 메모
- 공공데이터포털 개발계정 트래픽은 하루 10,000건. 이 워크플로는 하루 약 96건만 씀.
  공개 서비스로 쓰려면 포털에서 **운영계정 신청**(활용사례 등록)을 해 두면 좋습니다.
- GitHub 예약 실행은 붐빌 때 5~20분 늦어질 수 있습니다. 60일간 저장소 활동이 없으면 예약 실행이 멈추는데,
  값이 바뀔 때마다 이력 커밋이 생기므로 모집 기간 중에는 문제없고, 멈추면 Actions 탭에서 다시 켜면 됩니다.
- 새 회차 합격선이 발표되면 `data/cutoffs.json`을 갱신해야 합니다(아직 자동화 안 됨).
- 도메인 연결: Settings → Pages → Custom domain.

## 8. 검색에 잘 뜨게 하기 (구글·네이버)
이 사이트는 검색용으로 이렇게 준비돼 있습니다.
- 특기마다 따로 된 페이지 `t/<특기코드>/` (예: “전장이동통제 커트라인·경쟁률”) 138개. 숫자가 HTML에 직접 들어 있어 검색엔진이 바로 읽음
- `rank/` “기행병 꿀보직 찾기: 커트라인·경쟁률 낮은 특기 순위” 페이지
- 제목·설명·구조화 데이터·`sitemap.xml`·`robots.txt` 자동 생성 (15분마다 숫자도 갱신)

공개 후 해야 할 일:
1. **구글 서치 콘솔** (search.google.com/search-console) → 속성 추가 → `URL 접두어`에 사이트 주소 입력
   → 확인 방법 **HTML 태그** 선택 → `content="..."` 안의 값만 복사
   → 저장소 Settings → Secrets and variables → Actions → **Variables** 탭 → `GOOGLE_SITE_VERIFICATION` 에 붙여넣기
   → Actions에서 `Run workflow` 한 번 → 서치 콘솔에서 `확인` → **Sitemaps** 메뉴에 `sitemap.xml` 제출
2. **네이버 서치어드바이저** (searchadvisor.naver.com)도 같은 방식(사이트맵 제출). 한국 사용자는 네이버 비중이 큼.
   네이버 확인용 메타 태그가 필요하면 말해 주세요(지금은 구글만 자동 지원).
3. 저장소 첫 화면 오른쪽 ⚙(About) → Description:
   `육군 기술행정병(기행병) 커트라인·실시간 경쟁률·점수 계산 · 꿀보직 찾기` / Website: 사이트 주소 /
   Topics: `기행병` `기술행정병` `커트라인` `병무청` `육군` `military` `korea` `open-data`
4. 실제로 검색에 뜨기까지 보통 며칠~몇 주. 커뮤니티(디시 기행병 갤러리 등)·블로그에 링크가 걸리면 훨씬 빨라짐.
   메타 키워드 태그는 구글이 무시하므로 넣지 않았고, 대신 사람들이 검색하는 말(커트라인, 경쟁률, 꿀보직, 꿀특기)이 실제 화면 문장에 들어가 있음.

## 9. 조회수 · “이 특기를 본 사람” 표시 (선택)
쿠키 없이 개인 식별 없이 세는 **GoatCounter**(비상업 무료)를 씁니다. 켜면 특기 화면마다 “이 특기를 본 사람 N명”이 뜹니다.
1. goatcounter.com 가입 → 코드 정하기(예: `gihaeng-cutline` → 주소가 `gihaeng-cutline.goatcounter.com`)
2. GoatCounter 대시보드 → Settings → **Allow adding visitor counts on your website** 켜기 (숫자 공개 표시용)
3. 저장소 Variables에 `GOATCOUNTER_CODE` = 정한 코드 → Run workflow
비워 두면 통계 스크립트가 아예 들어가지 않습니다(보안 정책도 외부 주소를 허용하지 않음).
