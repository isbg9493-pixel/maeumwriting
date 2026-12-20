# 마음 쑥쑥 글쓰기 (독립판) — 프로젝트 규칙집

초등 학급용 감정 기록·글쓰기·어휘·독해 앱. **GAS 없이 GitHub Pages + Firebase만으로 돈다.**
다른 선생님도 `setup.html` 만 따라 하면 자기 반을 만들 수 있게 하는 것이 목표.

- 원본: `isbg9493-pixel/mindwriting` (GAS + Firebase, 2026학년도 사용). 화면(`src/views`, `src/components`, `src/lib` 대부분)은 원본을 그대로 가져온다.
- **바뀌는 것은 "GAS가 하던 일"뿐**: 로그인, AI, 오늘의 어휘·독해 만들기, 채점, 계정 관리, 학년도 지우기.
- 2027학년도부터 이 앱을 쓴다. 2026학년도 기록은 JSON으로 옮겨 와 '지난 학년도'로 본다(10장).

> 상태: 설계 확정(2026-12-13), 만드는 중.

---

## 1. 역할 분담 (GAS가 하던 일 → 어디로)

| GAS가 하던 일 | 독립판 | 비밀은 어떻게 지키나 |
|---|---|---|
| 로그인 입장권(커스텀 토큰) | **익명 로그인 + 기기 묶기(bind)** (2장) | 비밀번호 해시는 *경로 이름*으로만 저장 → 아무도 못 읽고, 규칙이 "그 경로가 있나"만 확인 |
| Gemini (피드백·어휘·독해·주제) | **Firebase AI Logic** (`firebase/ai`, Gemini Developer API) | API 키는 Firebase 안에만. **App Check(reCAPTCHA)** 로 우리 페이지에서 온 요청만 통과 |
| 오늘의 어휘·독해 만들기 + 잠금 | 처음 연 기기(학생 또는 선생님)가 만든다. RTDB **트랜잭션 잠금** `daily/{d}/lv/{lv}/_lock/{kind}` | – |
| 퀴즈 채점 (정답 숨김) | **답을 먼저 내야** 정답 원본을 읽을 수 있게 규칙으로 막고 기기에서 채점 (5장) | 제출 전엔 정답을 못 읽음 |
| 비밀번호 변경·초기화 | 학생: 자기 해시 경로 교체 / 선생님: 아무 학생 해시 교체 + `mustChange` | 규칙 |
| 계정 삭제·학년도 지우기 | 선생님 화면에서 바로 지움 | 규칙(선생님만) |
| 글똥누기 주제 DB(구글 시트) | `shared/topicDb/{번호}` 로 한 번 옮김 (선생님 설정 → 붙여넣기) | – |
| 수준 다시 계산 | 채점한 기기가 `lib/level.js` 로 계산해 저장 | 규칙: 학생은 자기 `levels/{sid}/auto·pct·n·at` 만 |
| 시트 이사(migrateFromSheet) | 없음 (2026 기록은 JSON 가져오기) | – |
| 💰 체크보드 비밀번호로 로그인(loginHub) | **두 번째 열쇠**: MKL 연결할 때 체크보드 번호+4자리로 열쇠를 하나 더 만들어 둔다 (2-6) | 4자리 해시도 경로 이름으로만 |

## 2. 로그인 설계 (서버 없는 문지기)

비유: 도어락 비밀번호를 **아무도 볼 수 없는 서랍에 이름표로만** 붙여 둔다. 문 앞에서 비밀번호를 누르면
그 이름표가 서랍에 있는지만 규칙이 확인한다. 서랍 속은 아무도 못 연다.

### 2-1. 해시
`h = SHA-256(salt + 비밀번호)` (원본 GAS `hashPassword` 와 **같은 식** → 2026 계정 비밀번호 그대로 됨).
salt 는 계정마다 다르고 공개(`pub/salt/...`), h 는 경로 이름으로만 존재(`keys/...`, 읽기 금지).

### 2-2. 선생님
```
pub/teacherSalt                 salt (누구나 읽기)
keys/teacher/{h} = true         선생님 비밀번호 해시 (읽기 금지)
teachers/{uid} = h              이 기기는 선생님. 쓰기 규칙: keys/teacher/{newData} 가 있어야
```
- **처음 설정**(setup.html): `keys/teacher` 가 비어 있을 때만 첫 비밀번호를 만들 수 있다(규칙: `!root.child('keys/teacher').exists()`).
- 다른 기기: 비밀번호 입력 → h 계산 → `teachers/{uid}=h` 쓰기 성공하면 선생님.
- 비밀번호 바꾸기: 선생님 기기가 `keys/teacher` 를 새 h 하나로 바꾸고 `pub/teacherSalt` 교체. **다른 선생님 기기들은 다음에 다시 로그인**(`teachers/*` 의 h 가 옛것이면 규칙상 선생님 아님 — `isTeacher` 가 `keys/teacher/{teachers/uid}` 존재까지 확인).

### 2-3. 학생
```
pub/salt/{y}/{sid}               학생 salt (누구나 읽기) + 가입 여부 확인용
keys/s/{y}/{sid}/{h} = true      학생 비밀번호 해시 (읽기 금지, 하나만)
years/{y}/bind/{uid} = {sid, h}  이 기기에 묶인 학생. 쓰기 규칙: keys/s/{y}/{sid}/{h} 존재 + y == meta/currentYear
```
- **가입**: `pub/salt/{y}/{sid}` 가 없을 때만 → salt·해시·`students/{sid}`·`roster/{sid}`·bind 를 한 번에(multi-path update). 학생 로그인 학년도(`meta/currentYear`)와 `config/joinOpen`(선생님이 가입 열기/닫기, 기본 열림) 확인.
- **로그인**: salt 읽기 → h → bind 쓰기. 실패 = 비밀번호 틀림.
- **로그아웃**: 자기 bind 지우고 signOut.
- **비밀번호 바꾸기**: 묶인 학생이 `keys/s/{y}/{sid}` 를 새 h 하나로 + 자기 bind 의 h 교체.
- **선생님 초기화**: `keys/s/{y}/{sid}` = 새 h(임시 비번), `students/{sid}/mustChange=true`. 그 학생의 다른 bind 는 h 가 안 맞아 자동으로 무효(`isMe` 가 h 까지 확인).

### 2-4. 규칙에서 쓰는 판단 (database.rules.json)
```
isTeacher  = auth != null && root.child('teachers/'+auth.uid).exists()
             && root.child('keys/teacher/'+root.child('teachers/'+auth.uid).val()).exists()
meSid($y)  = root.child('years/'+$y+'/bind/'+auth.uid+'/sid').val()
isMe($y,$sid) = meSid($y) === $sid
             && root.child('keys/s/'+$y+'/'+$sid+'/'+root.child('years/'+$y+'/bind/'+auth.uid+'/h').val()).exists()
```
- RTDB 규칙에는 함수가 없으므로 위 식을 각 자리에 풀어 쓴다(`tools/rules.src.json` → `tools/build-rules.mjs` 가 `database.rules.json` 을 만든다. 손으로 고치지 말 것).
- 원본 규칙의 `auth.token.role/y/sid` 판단을 전부 위 식으로 바꾼다. 나머지 판단(자기 것만·선생님 전체·담벼락 원본 일치·설문 한 번만…)은 원본 그대로.

### 2-5. 알려진 한계 (정직하게)
- 비밀번호 맞히기 시도에 **속도 제한이 없다**(서버가 없어서). 해시가 안 보여서 오프라인 대입은 불가능하지만 온라인으로 한 번씩 써 보는 건 막지 못함 → 선생님 비밀번호는 8자 이상 강제, 학생은 4자 이상(원본과 같음).
- 같은 아이패드를 여러 학생이 쓰면 로그아웃 때 bind 를 지워야 한다 → 자동 로그아웃(원본 4-8)도 bind 를 지운다.

### 2-6. 🔢 체크보드 4자리 로그인 (2026-12-13)
체크보드 쪽 입장권을 서버 없이 확인할 수 없어서, **이 앱 안에 4자리용 열쇠를 하나 더** 둔다.
```
pub/pinSalt/{y}/{sid}           salt (누구나 읽기)
keys/pin/{y}/{sid}/{h} = true   h = SHA-256(salt + 체크보드번호 + ':' + 4자리)  (읽기 금지)
hubmap/{y}/{hub}/{sid} = true   체크보드 번호 → 학생 (규칙: 그 학생의 mkl/{sid}/hub 와 같아야)
```
- 만드는 때: 학생이 💰 MKL 연결을 할 때(`lib/mkl.js linkHub` → `server.savePinKey`). 그때 이미 로그인 상태라 규칙이 허락.
- 로그인: 체크보드가 4자리를 먼저 확인(기기 안, `hubLoginProof`) → 같은 4자리로 `keys/pin` 열쇠를 써서 bind(`server.hubLogin`). 규칙의 '열쇠'는 `keys/s` 또는 `keys/pin`.
- 열쇠가 없거나(옮겨 온 2026 학생·아직 MKL 연결 안 한 학생) 체크보드 비번을 바꿨으면: 그 4자리를 이 탭에 잠깐 기억(`ms_pin_pending`, 15분) → 아이디로 한 번 들어오면 열쇠를 새로 만든다(`applyPendingPin`). MKL 연결이 아직 없으면 그 체크보드 번호로 연결까지 해 준다(4자리를 체크보드가 확인 + 아이디·비번도 맞음 = 같은 사람). 다른 번호와 이미 연결돼 있으면 건드리지 않음.
- 선생님 비번 초기화·MKL [풀기]·계정 삭제 → 4자리 열쇠도 지운다.
- 한계: 4자리라 경우의 수가 1만 개. 속도 제한이 없어서 마음먹고 프로그램을 돌리면 뚫릴 수 있다(원본 체크보드도 같은 4자리). 수업용 수준으로 받아들임.

## 3. AI (Firebase AI Logic)
- `src/lib/ai.js` 하나만 `firebase/ai` 를 부른다. `callGemini(prompt, {json:true})` → 원본 GAS `callGemini` 와 같은 결과 모양.
- 모델: `gemini-3.5-flash-lite` → 안 되면 `gemini-3.6-flash` → `gemini-3.1-flash-lite` (config 의 `aiModels` 배열로 바꿀 수 있음). 2.5 계열은 새 프로젝트에서 404(2026-12).
- 프롬프트는 원본 `gas/Code.gs` 의 것을 **글자 그대로** `src/lib/prompts.js` 로 옮긴다(피드백·어휘·독해·주제·복습).
- **App Check**: reCAPTCHA Enterprise 키 ID 를 config 의 recaptchaKey 에 넣으면 켠다(옛 v3 키는 recaptchaType:"v3"). 없으면 AI 단추에 "선생님 설정이 아직 안 끝났어요" 안내. (2026-07부터 AI Logic 은 App Check 를 기본으로 요구)
- 개인정보: AI 로 가는 것은 원본과 같다 — 학생이 쓴 글(피드백), 학년·수준. **설문 응답은 절대 보내지 않는다.**

## 4. 오늘의 어휘·독해 (만들기·잠금)
- 학생이 열었는데 `daily/{d}/lv/{lv}/{kind}` 가 없으면: `_lock/{kind}` 에 트랜잭션으로 `{uid, at}` 를 쓴 기기만 만든다. 나머지 기기는 2초마다 다시 읽기(최대 90초). 잠금이 90초 넘게 남아 있으면 죽은 잠금으로 보고 다시 잡는다.
- 만든 자료: 학생용(`daily/...`, 정답 없음) + 원본(`tdaily/{y}/{d}/{lv}/{kind}`, 선생님 + 이미 답을 낸 학생만 읽기).
- 어휘 기록장·독해 기록장(겹치지 않게, 복습 고르기)은 `logs/{y}/vocab|reading/...` — 낱말·제목만 들어 있어 학생 읽기 허용.

## 5. 채점 (먼저 내고, 그다음 정답 보기)
비유: 시험지를 먼저 걷고 나서 답안지를 나눠 준다.
1. 학생이 [제출] → `quizAns/{sid}/{d}/{kind}` = 고른 번호들 (**한 번만 쓰기**, 고칠 수 없음)
2. 그 칸이 생긴 학생만 `tdaily/{y}/{d}/{lv}/{kind}`(정답·해설 든 원본)를 읽을 수 있다(규칙)
3. 학생 기기가 원본으로 채점 → `quiz/{sid}/{d}/{kind}` · `quizSummary/...` (한 번만, quizAns 가 있어야) → `levels/{sid}` 갱신
- 제출 전에는 정답이 어디서도 안 보인다(해시도 없음). 제출 뒤 친구에게 답을 알려 주는 건 종이 시험과 같은 수준.
- 한계: 앱을 뜯어 고친 기기는 점수를 다르게 적을 수 있다(서버가 없어서). 고른 번호(`quizAns`)는 그대로 남으니 선생님 화면은 원본으로 다시 셀 수 있다.
- 처음 만든 기기는 정답을 잠깐 메모리에 갖고 있지만 화면에는 안 보인다.

## 6. 데이터 구조
원본 CLAUDE.md 3장 그대로 + 아래만 바뀜.
```
+ pub/teacherSalt · pub/salt/{y}/{sid}
+ keys/teacher/{h} · keys/s/{y}/{sid}/{h}           읽기 금지
+ teachers/{uid} = h · years/{y}/bind/{uid} = {sid, h}
+ years/{y}/daily/{d}/lv/{lv}/_lock/{kind}          만들기 잠금
+ tdaily/{y}/{d}/{lv}/{kind}                         정답 든 원본 (선생님 + 답을 낸 학생)
+ years/{y}/quizAns/{sid}/{d}/{kind} = [고른 번호]    제출(한 번만)
+ logs/{y}/vocab/{lv}/{d} · logs/{y}/reading/{d}/{lv}
+ shared/topicDb/{번호} = 주제 글                    (구글 시트에서 옮김)
+ years/{y}/config/joinOpen
- private/*                                          (GAS 전용이던 곳, 없앰)
```
`sid` = 원본 `fbKey(아이디)` 그대로.

## 7. 다른 선생님용 설치 (`docs/setup.html`)
1. Firebase 프로젝트 만들기 → Realtime Database(싱가포르, 잠금 모드) → 규칙 붙여넣기(페이지에 복사 단추)
2. Authentication → **익명** 켜기
3. AI Logic → Gemini Developer API 시작하기 → App Check(reCAPTCHA Enterprise 키 — 클래식 v3 는 새로 못 만듦) 만들기
4. 웹 앱 등록 → `firebaseConfig` 를 setup 칸에 붙여넣기 + reCAPTCHA 사이트 키
5. 첫 선생님 비밀번호 만들기 → **우리 반 주소**가 나온다: `…/maeumwriting/?c={설정을 줄인 글자}`
   - 앱은 `?c=` 를 읽어 기기에 저장(`ms_cfg`)하고 주소창에서 지운다. 그 뒤엔 그냥 `…/maeumwriting/` 로 들어와도 됨.
   - 광호 반은 `docs/config.js` 에 기본값으로 박아 둔다(주소 없이 바로).
6. 주소 QR 코드도 같이 보여 줌(학생 아이패드 첫 접속용).

## 8. 상태 흐름
- 학생: 원본 4장과 같다. 로그인 화면도 같음(아이디+비밀번호 또는 체크보드 4자리 → bind).
- 선생님: 첫 화면 '선생님' → 비밀번호 → `teachers/{uid}`. 이후 원본과 같다.
- 열람 링크의 [🔒 이름 보기]: GAS 로그인 대신 선생님 비밀번호로 그 기기를 잠깐 선생님으로 묶었다가 닫을 때 지운다.

## 9. 엣지케이스 점검표 (원본 8장 + 아래)
- [ ] 반 전체가 동시에 어휘 열기 → 한 기기만 AI 호출, 나머지는 기다렸다가 같은 자료
- [ ] 만들던 기기가 꺼짐 → 90초 뒤 다른 기기가 잠금 넘겨받음
- [ ] 비밀번호 틀림 → bind 쓰기 거절 → "비밀번호가 틀렸어요"
- [ ] 선생님이 학생 비번 초기화 → 그 학생이 로그인해 있던 다른 기기도 바로 권한 잃음
- [ ] 선생님 비번 바꿈 → 다른 선생님 기기 권한 잃음, 다시 로그인
- [ ] 같은 퀴즈 두 번 채점 시도 → 두 번째 저장 거절
- [ ] App Check 미설정 → AI 단추가 안내만 하고 앱은 나머지 정상
- [ ] `?c=` 없는 새 기기 + config.js 기본값 없음 → setup 안내 화면
- [ ] 2026 JSON 가져오기 후 2026 학생이 원래 비밀번호로 로그인(학년도를 2026으로 돌렸을 때)

## 10. 2026학년도 기록 옮기기 (손실 없이)
1. 원본 Firebase 콘솔 → Realtime Database → ⋮ → **JSON 내보내기** (전체)
2. 독립판 선생님 설정 → 학년도 관리 → **[2026 기록 가져오기]** 에 그 파일 올림
3. 화면이 변환: `years/2026/*` 그대로 · `shared/*` 그대로 · `private/users/2026/{sid}` → `pub/salt` + `keys/s` (비밀번호 유지) · `private/daily` → `tdaily` · share 링크는 옮기지 않음(새로 만들기)
4. 가져온 뒤 학생 수·글 수·감정 수를 원본과 나란히 보여 주고 같은지 확인. 원본 Firebase 는 **지우지 않는다.**
5. **다시 가져오기**: 예전 앱을 더 쓴 뒤 새로 받은 파일로 다시 옮기면, 이 앱의 그 학년도를 비우고 파일 내용으로 바꾼다(확인 창). 그 학년도가 학생 로그인 학년도이면 거절.

## 11. 빌드·배포·시험
```
npm install
./build.sh            # 규칙 만들기(tools/build-rules.mjs → database.rules.json, docs/ 에도 복사) + src → docs/assets
sh test/flow-test.sh  # 가입·로그인·묶기·자기 것만·어휘 한 번 만들기·답 먼저 내기·채점·비번 초기화·선생님 비번·가입 닫기·담벼락·계정 삭제 (92개 — 4자리 로그인·2026 옮기기·규칙 버전 포함)
```
- `test/rulesim.mjs` = 작은 규칙 흉내기(이 작업 환경에서 Firebase 에뮬레이터를 받을 수 없어서). 진짜 `database.rules.json` 을 그대로 읽어 판단한다.
- `test/legacy/` = 원본 GAS판 화면 시험(가짜 GAS 전제, 아직 독립판으로 안 옮김).
- GitHub Pages: Settings → Pages → Branch `main`, 폴더 `/docs`.

## 12. 고친 뒤 선생님이 할 일 (Claude가 못 하는 것)
- `database.rules.json` 이 바뀌면: Firebase 콘솔 → Realtime Database → 규칙 탭에 붙여 넣고 게시 (setup.html [규칙 복사] 써도 됨)
- 그 밖엔 없음 (GAS 배포 없음)

## 13. 화면에서 바뀐 곳
- 선생님 설정 맨 위 '🧩 우리 반 연결'(`views/standalone.jsx`): 🤖 AI 연결 상태 · 🚪 가입 열기/닫기 · 📚 주제 DB 넣기 · 📥 예전 기록 가져오기
- 선생님 로그인: 새 반(선생님 비밀번호 없음)이면 넣은 비밀번호로 만들지 묻는다(App.jsx `handleAuth`)
- 체크보드 4자리 로그인: 원본 화면 그대로. `hubCode` 는 `years/{y}/config/mklHub`(로그인 전에도 읽기 허용)

## 14. 🛡️ 보안 규칙 도우미 (2026-12-13, `src/lib/rules-card.js` — 자체개발앱 공용)
- 선생님 설정 맨 위 카드: 게시된 규칙이 최신인지(`_rv/{버전}` 읽기) · [📋 규칙 복사] · [🔥 Firebase 규칙 열기](이 프로젝트 규칙 화면으로 바로) · 다시 확인. 옛 규칙이면 선생님 화면 위에 띠(`rulesBand`).
- **규칙을 바꿀 때**: `tools/build-rules.mjs` 의 `RULES_VER` 와 `views/standalone.jsx` 의 `RULES_VER` 를 **같이** 올린다 → 선생님 화면이 ⚠️ 를 띄움.

## 15. 🔁 내가 틀렸던 낱말 다시 만나기 (2026-12-16, `src/lib/vocabReview.js` · `views/study.jsx` `MyWordReview`)
- 오늘의 어휘에 붙는 복습 문제는 수준별 공용이라 '내가 틀린 낱말'이 다시 나온다는 보장이 없었다 → 어휘 결과 화면 위에 **내 지난 퀴즈 기록(`quiz/{sid}`, 내 것)에서 틀린 낱말**을 간격을 두고 다시 묻는 칸.
- 문제 = 뜻을 보고 낱말 고르기(보기 4개, 틀린 보기는 내가 배운 다른 낱말). **AI 를 부르지 않는다**(뜻·예문은 그날 결과에 이미 있음).
- 간격: 틀린 날 +3일 → 맞히면 +7일 뒤 한 번 더 → 또 맞히면 졸업, 틀리면 내일 다시. 하루 3개(`VREV`). 뒤에 공용 복습 문제로 맞힌 낱말은 뺀다.
- **연습이다**: 점수·수준·MKL 에 안 들어가고 선생님 화면에도 안 나온다. 어디까지 했는지는 이 기기에만(`ms_vrev_{y}_{sid}`) — 새 경로·규칙 없음. 기기를 바꾸면 처음부터 다시 묻는다.
- 시험: `npx esbuild test/vocabReview.test.mjs --bundle --platform=node --format=esm --log-level=error | node --input-type=module` (11개). 화면(React)은 자동 시험이 없다 — 어휘를 마친 화면에서 손으로 확인.

## 디자인 기준 (2026-12-20 Apple 디자인 검토)
- 흰 글씨 버튼·배지는 배경 대비 4.5:1 이상. 밝은 초록·민트·주황·분홍 바탕에는 진한 글씨를 쓰거나 바탕을 어둡게 한다.
- 학생 화면에서 확대 막기(user-scalable=no, maximum-scale=1) 금지. 꼭 막아야 하면 이유를 이 파일에 적는다.
- 본문 글씨 16px 이상, 보조 글씨도 12px 이상(가능하면 13px).
- 교실 TV 화면 글씨는 clamp()로 화면 크기에 맞춰 키운다.

## 16. 📌 요일별 의무 제출 (2026-12-20, `lib/constants.js` weeklyType · `views/student.jsx` · `views/studyAdmin.jsx` FlowSetting)
- `config/weekly` = {mon|tue|wed|thu|fri: 글 종류 id 또는 ''} — **없으면 기본값 월 '나의 일기' · 금 '독서 감상문'**(`WEEKLY_DEFAULT`). 키를 요일 글자로 둔 까닭: 숫자 키는 Firebase 가 배열로 돌려준다. 정한 뒤에는 기본값을 섞지 않는다(정한 요일만). [기본값으로] = weekly 지움.
- 학생 메뉴: 그 요일에는 의무 글이 선생님의 '오늘의 글'보다 먼저 맨 위 큰 칸('📌 월요일은 꼭 내는 날', 안 냈으면 빨간 글씨) + 오늘 할 일 화분의 글 칸(📌).
- `config/weeklyForce`(없으면 켜짐): 그날 아직 안 냈으면 메뉴에 들어올 때 **하루 한 번(기기마다, `ms_must_{sid}_{날짜}`)** 그 글쓰기를 바로 연다 — 가두지 않음(뒤로 가면 메뉴). 내 글 목록을 다 받은 뒤에만 판단.
- 설정: 선생님 설정 → 📋 오늘 할 일 카드 아래 '📌 요일별 의무 제출'(월~금 고르기·바로 열기 켜고 끄기·기본값으로). config 는 원래 선생님 전체 쓰기라 규칙 변경 없음.
- 한계: 쉬는 날(공휴일 월·금)도 그 요일로 친다 — 학생이 안 들어오니 문제는 없지만 다음 날로 미루지는 않는다. 안 낸 학생 확인은 선생님 '📝 글 모아보기'에서 그 종류 + '안 낸 학생'.
- 시험: `npx esbuild test/weekly.test.mjs --bundle --platform=node --format=esm --log-level=error | node --input-type=module` (7개)
