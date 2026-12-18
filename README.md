# 한글잇 2.0

한글을 손으로 쓰고 잠시 멈추면 기기에서 글자를 읽어 영어 뜻을 찾습니다. 세로 화면에서는 필기판 아래, 가로 화면과 PC에서는 오른쪽에 결과가 나타납니다. 한 번에 **한글 한 단어 1~8글자**를 왼쪽부터 한 줄로 써 주세요.

[비공개 웹앱 열기](https://hangeul-ink.jk-park-3802.chatgpt.site/) · [PC용 Hangeulit_Offline.html](./Hangeulit_Offline.html) · [사전 통계](./docs/dictionary.json) · [인식 실험](./docs/bench-new.json)

## 바로 사용하기

- **iPhone과 iPad**에서는 Safari로 웹앱을 열고 소유자 계정으로 로그인합니다. 공유 메뉴에서 ‘홈 화면에 추가’를 선택하고 연결된 상태에서 아이콘을 한 번 실행합니다. 앱의 설정에서 ‘홈 화면에 추가’를 열어 오프라인 준비 상태를 확인하세요. 파일 앱의 HTML 미리보기에서는 스크립트나 터치 입력이 제한될 수 있습니다.
- **Android**에서는 Chrome으로 웹앱을 열고 메뉴에서 홈 화면에 추가할 수 있습니다.
- **PC**에서는 이 저장소의 `Hangeulit_Offline.html` 파일을 다운로드해 브라우저로 엽니다. GitHub 미리보기 대신 파일 페이지의 **Download raw file**을 사용하거나 저장소를 ZIP으로 내려받아 압축을 풉니다. 이 파일에는 모델, 사전, 추론 코드와 글꼴이 들어 있습니다. 설치나 API 키가 필요 없습니다.

‘하늘’은 시작 예시입니다. 직접 쓰면 예시가 지워집니다. 기본 대기 시간은 마지막 획을 뗀 뒤 0.35초이며 설정에서 0.2초, 0.35초, 0.55초, 0.8초 중 고를 수 있습니다. 새 단어를 쓸 때는 ‘전체 지우기’를 누릅니다. 입력 중 잘못 그은 획은 실행 취소나 지우개로 지울 수 있습니다.

**터치가 끊길 때**는 ‘펜 전용’을 끄고 ‘손가락 입력 방식’을 확인하세요. 자동 모드는 iOS에서 터치 이벤트를 우선합니다. 기기나 브라우저 조합에 따라 ‘포인터 우선’이나 ‘터치 우선’을 직접 선택할 수 있습니다. 글자 수가 많으면 필기판 확대나 가로 화면을 이용하세요.

## 뜻과 후보 읽기

**비슷한 손글씨**에는 획이 비슷한 한글 후보가 최대 세 개 더 나옵니다. 유사도는 형태와 빈도를 반영한 상대 점수입니다. 정답 확률로 보정하지 않았습니다. **뜻별 영어 표현**에는 선택한 한글의 영어 대응어와 유의어가 표시됩니다. 표현을 누르면 대표 영단어와 발음·복사 대상이 바뀝니다. ‘전체 복사’로 문맥별 목록을 가져올 수 있습니다.

| 한글 | 문맥 | 영어 표현 예시 |
| --- | --- | --- |
| 황제 | 제국의 통치자 | emperor |
| 황제 | 역사적 칭호와 더 넓은 개념 | imperator, tsar, czar / monarch, sovereign, ruler |
| 화제 | 대화나 토론 | topic, subject, talking point |
| 고착 | 심리적 고정 | fixation |
| 고착 | 관행이나 구조가 뿌리내림 | entrenchment, institutionalization |
| 고착 | 물질이나 구조가 굳어짐 | solidification, hardening |
| 고착된 | 상태를 나타내는 형용사 | stuck, fixed, entrenched |
| 고착 | 부품이 움직이지 않음 | seizure, sticking, binding |
| 교착 | 협상이나 의사 결정이 멈춤 | deadlock, impasse, stalemate |

사전에는 **101,333개 표제어**와 172,492개 의미·표현 묶음이 있습니다. ‘한글 표제어와 영어 표현’의 중복을 제거한 연결 수는 301,552개이며, 53,592개 표제어에 영어 표현이 둘 이상 있습니다. 영어 단어의 총개수나 모두 바꿔 쓸 수 있는 동의어 수로 해석하지 마세요. WordNet에서 별도 유의어를 찾은 표제어는 23,360개입니다. 출처와 문맥에 따라 한자, 풀이, 품사, 역번역 여부가 표시됩니다. 자동 정리한 항목에는 다른 뜻이 섞일 수 있습니다.

원하는 말이 없으면 **직접 수정 → 내 단어 추가**에서 한글과 영어 표현을 입력합니다. 영어 표현은 쉼표로 구분합니다. 등록한 단어는 다음 필기의 인식 후보에도 포함됩니다. 설정에서 수정하거나 삭제할 수 있습니다. 신조어, 고유명사, 전문용어, 활용형, 일부 복합어는 빠져 있을 수 있습니다. 동사와 형용사는 기본형으로도 검색해 보세요.

필기 좌표는 인식 중에만 기기 메모리에서 처리합니다. 단어장과 추가 어휘, 설정은 현재 브라우저의 로컬 저장소에 남습니다. 기기 간 동기화가 없으며 사이트 데이터를 지우면 사라질 수 있습니다. 다운로드한 파일과 웹앱은 저장 공간이 다릅니다. 발음에는 기기에 설치된 영어 음성이 필요합니다.

## v1과 v2 검증 결과

### 사용자가 발견한 혼동 쌍

기존 사전 31,288개에는 ‘고착’이 없었습니다. ‘황제’와 ‘화제’는 같은 빈도 등급이지만 작은 받침 ㅇ이 누락될 때 순위가 뒤집혔습니다. [재구성한 좌표](./tests/cases.cjs)는 두 화면에 보이는 획을 근사했습니다. 실제 터치 순서와 속도는 알 수 없습니다. 받침을 뺀 ‘화제’와 세로획을 하나 추가한 ‘교착’도 비교했습니다. 기본 좌표에서 v1의 첫 결과는 ‘화제’와 ‘교착’이었고 v2에서는 ‘황제’와 ‘고착’이었습니다.

각 좌표에 기울기, 폭, 획 위치, 점 흔들림을 바꾼 64가지 입력을 적용했습니다. 모든 열은 정답을 포함한 횟수입니다.

| 대상 | 입력 수 | v1 첫 후보 | v2 첫 후보 | v2 상위 4개 |
| --- | ---: | ---: | ---: | ---: |
| 황제 | 64 | 3 | 61 | 64 |
| 화제 | 64 | 56 | 60 | 64 |
| 고착 | 64 | 0 | 51 | 63 |
| 교착 | 64 | 63 | 64 | 64 |
| 네 단어 합계 | 256 | 122 | 236 | 255 |
| 기존 21개 단어 별도 시험 | 378 | 364 | 368 | 372 |

이는 개발 중 문제를 확인하고 보완한 회귀 시험입니다. 서로 다른 사람의 손글씨 256개를 수집한 시험으로 볼 수 없습니다. 사전 확장과 분할·순위 보정 효과가 모두 포함됩니다. 실제 이용자 인식률은 필기자를 분리한 기기별 수집 자료가 있어야 평가할 수 있습니다.

[기존 결과](./docs/bench-old.json)와 [개선 결과](./docs/bench-new.json)의 배열은 첫 후보 정답 수, 상위 네 후보 중 정답 포함 수, 전체 건수 순입니다. Node.js 24와 CPU WebAssembly에서 v2의 인식·검색 처리 시간 중앙값은 8.4ms, 95백분위수는 14.0ms였습니다. 기기별 차이가 있으며 초기 로드, 필기 대기 시간과 화면 그리기는 제외했습니다.

### CNN 단독 평가

v1에서 이어서 6,200스텝, 배치당 256개로 합성 음절 **1,587,200개**를 추가 학습했습니다. 간격, 기울기, 이어 쓰기, 받침의 크기와 오른쪽 치우침, 모음 획의 길이 등을 바꾸었습니다. 학습 중 확인용과 다른 난수 시드 1207129로 생성한 동일 입력을 두 체크포인트에 적용했습니다. 아래는 사전 검색 전의 FP32 출력입니다.

| 합성 자료 | 표본 | v1 | v2 |
| --- | ---: | ---: | ---: |
| 일반 변형 음절 전체 일치 | 16,384 | 97.4% | 97.8% |
| 큰 변형 음절 전체 일치 | 16,384 | 87.3% | 95.6% |
| 큰 변형 중 받침 ㅇ 분류만 일치 | 1,300 | 78.2% | 98.8% |

[학습 기록](./docs/training.tsv) · [평가 개수 원본](./docs/heldout.json) · [평가 코드](./ml/eval.py)

### 필기 인식 과정

1. `web/app.js`가 필기 영역에서 한 개의 입력 스트림만 추적합니다. 두 번째 손가락과 중복 마우스 입력을 걸러 내고, 필기 도중 창 크기가 바뀌면 획을 끝낸 후 좌표계를 조정합니다.
2. `web/engine.js`가 획을 단순화하고 글자 경계 후보를 만듭니다. 음절마다 24×24 격자에 잉크 밀도, 두 개의 방향 성분과 상대 획순을 그립니다.
3. 합성곱 다섯 층과 은닉층을 거쳐 초성 19개, 중성 21개, 종성 28개를 분류합니다. 세 교차 엔트로피의 합으로 학습합니다. 배치 정규화를 합치고 채널별 8비트로 저장한 가중치를 실행 중 복원합니다.
4. 작은 원형 종성과 그 위의 글자를 함께 확인하고 ㅗ·ㅛ, ㅜ·ㅠ의 짧은 획 개수를 비교합니다. 자모 점수, 글자 경계, 획 수와 빈도 등급으로 사전 순위를 구합니다. 특정 단어를 항상 먼저 반환하는 예외 규칙은 없습니다.
5. Web Worker와 WebAssembly를 우선 사용합니다. 지원되지 않으면 JavaScript로 추론합니다. 의미별 사전은 256개씩 압축하고 선택한 단어가 든 묶음만 해제합니다.

## 빌드 및 테스트

Python 3.10 이상 표준 라이브러리로 포함된 사전과 가중치에서 앱을 빌드합니다. Windows 환경에서는 `python3` 대신 `py -3`를 사용할 수 있습니다. 아래 명령은 저장소 루트에서 실행합니다.

```bash
python3 build.py
python3 -m http.server 8000 --directory dist
```

브라우저에서 [로컬 앱](http://localhost:8000/)을 엽니다. `dist/Hangeulit_Offline.html`은 독립 파일이며 `dist/` 전체는 웹 배포용입니다. 배포용 오프라인 캐시는 HTTPS 또는 localhost에서 작동합니다. 설치 시 오프라인 파일의 SHA-256을 확인합니다. 호스팅 주소를 바꿀 때는 `build.py`의 LIVE와 `assets/mobile-link.png`의 QR도 갱신하세요. 배포 전 최종 HTML의 SHA-256은 `569bd393d2cf023a6dea5e6115c690b0a99c1161aa37c431e5dced49c13449e0`입니다.

Node.js 18 이상에서 다음 검사를 실행할 수 있습니다. 별도 npm 패키지가 필요 없습니다. 벤치마크는 실행 시간과 함께 `docs/bench-*.json`을 갱신합니다.

```bash
node tests/gestures.cjs
node tests/offline.cjs
node tests/offline.cjs dist/index.html
node scripts/recognize.cjs tests/apple.json
node tests/bench.cjs old
node tests/bench.cjs new
```

`tests/offline.cjs`는 웹앱에 포함된 JS와 WASM으로 예시와 혼동 쌍을 인식하고, 사전 전체를 풀어 표제어와 대표 번역의 정렬을 확인합니다. `tests/gestures.cjs`는 이벤트 중복, 추가 손가락, 펜 우선 처리, 취소 및 회전 상황을 입력 처리 코드에 재생합니다. 모바일 크기의 Chromium 화면과 미리보기 서버 종료 후 오프라인 새로고침도 확인했습니다. 실제 iPhone Safari에서의 필기·홈 화면 설치·비행기 모드 재실행은 실기기 확인이 남아 있습니다.

## 모델 재현

학습 환경은 Linux x86-64, Python 3.12, g++, OpenMP, PyTorch 2.6 CPU입니다. Windows에서는 WSL을 사용할 수 있습니다. 일반 사용과 앱 빌드에는 이 설치 과정이 필요 없습니다.

```bash
python3 -m venv .venv
source .venv/bin/activate
python3 -m pip install torch==2.6.0 --index-url https://download.pytorch.org/whl/cpu
python3 -m pip install -r requirements.txt
cd ml
bash prepare.sh
python3 eval.py
python3 export.py v2.pt
node ../tests/quantization.cjs
cd ..
```

추가 학습을 다시 실행하면 `ml/v2.pt`와 `ml/model.bin`이 갱신됩니다. 학습 환경에 따라 결과가 조금 달라질 수 있습니다.

```bash
cd ml
python3 -u refine.py v1.pt
python3 export.py v2.pt
python3 eval.py
cd ..
python3 build.py
```

처음부터 시작하려면 `ml/`에서 `python3 train.py`, `STEPS=3600 python3 fine.py model.pt`, `python3 refine.py fine.pt` 순으로 실행합니다. 추론 커널을 수정한 경우 같은 폴더에서 `bash compile.sh` 실행 후 `infer.wasm`을 `../assets/`로 복사하고 다시 빌드합니다.

## 사전 갱신과 출처

`data/cards.tsv`는 한글, 품사 또는 범주, 문맥, 영어 표현을 탭으로 구분합니다. 같은 문맥의 영어 표현은 세로줄로 구분합니다. 여러 문맥은 같은 한글로 행을 추가하세요. 이 파일의 89개 표제어는 직접 정리한 뜻을 우선해 자동으로 모은 항목을 대체합니다. 편집 후 `python3 build.py`를 실행하세요. `--cached`는 사전이 바뀌지 않았을 때만 사용합니다.

원자료부터 재추출하는 경우에는 위의 가상환경에서 아래 명령을 실행합니다. 외부 자료가 바뀌면 체크섬 검사가 중단되므로 변경 사항을 검토하세요. 가공된 자료는 이미 `data/`에 있습니다.

```bash
python3 scripts/download.py raw
python3 scripts/collect.py raw
python3 build.py
```

| 구성 | 출처와 가공 내역 |
| --- | --- |
| `nikl.json.gz` | 국립국어원 [한국어기초사전](https://krdict.korean.go.kr/)의 [XML 사본](https://github.com/spellcheck-ko/korean-dict-nikl/tree/master/krdict)에서 표제어·한국어 풀이·품사·영어 뜻을 선별하고 정리했습니다. 예문과 미디어는 제외했습니다. [CC BY-SA 2.0 KR](https://creativecommons.org/licenses/by-sa/2.0/kr/) |
| `langle.json.gz`, `inverse.json.gz` | [Langle 한영](https://www.npmjs.com/package/@langle/ko-en/v/2026.1214.0)과 [영한](https://www.npmjs.com/package/@langle/en-ko/v/2026.1217.1)에서 선별하고 역색인을 만들었습니다. Wiktionary 기여자 자료 및 AI 작성 항목이 섞여 있습니다. [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| `keng.json.gz` | Joe Speigle의 [Kengdic](https://github.com/garfieldnate/kengdic)에서 한글·한자·영어 대응어를 추렸습니다. [MPL 2.0](./licenses/MPL-2.0.txt) 적용 가공본과 변환 코드가 저장소에 있습니다. |
| `synsets.json.gz` | [Princeton WordNet 3.0](https://wordnet.princeton.edu/)의 동의어 집합을 추렸습니다. 품사와 번역어의 중복 여부를 검토하여 후보를 선택합니다. [이용 조건](./licenses/WORDNET.txt) |
| `v1.txt`, `bands.json.gz` | 이전 사전과 [wordfreq](https://github.com/rspeer/wordfreq) 순위로 빈도 등급을 계산하고 한국어기초사전의 난도도 반영합니다. [기존 사전·빈도 자료 안내](./licenses/legacy-wordfreq.md) |
| 브라우저 구성 요소 | [fflate 0.8.2](./licenses/fflate.txt) 압축 해제 코드와 [Pretendard](./licenses/Pretendard.txt) 글꼴 일부를 포함합니다. |

자료별 저작자 표시와 이용 조건은 [licenses](./licenses)와 앱의 출처 안내에 수록했습니다.
