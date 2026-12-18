# 한글잇 2.1 실험판 · 내 글씨 학습

**개인 필기를 저장하고, 같은 평가 필기로 개인화 전후를 비교하는 개발 브랜치입니다.** 배포 중인 2.0과 저장 공간이 다릅니다. 기존 웹 주소나 `Hangeulit_Offline.html`을 열면 이전 버전이 실행됩니다.

[실험판 HTML](./Hangeulit_Personal_Lab.html) · [휴대폰 사용법](./PHONE_KO.txt) · [기존 2.0 코드와 사전 출처](https://github.com/harok7054-gif/Hangeulit/tree/2846ec1108c07b0e2f88135cd1e578e8363ef8e0)

## 1. 처음 한 단어 등록하기

PC에서 실험판 HTML 원본을 저장해 브라우저로 엽니다. iPhone은 같은 집 Wi-Fi에서 [시작 프로그램](./start_phone.py)을 통해 Safari로 열 수 있습니다. ‘하늘’은 예시이며 저장 대상에서 제외됩니다.

1. 필기판 아래 **내 글씨 학습 → 5회 연습 시작**을 누릅니다. 기본 연습어는 ‘기립’이며 바꿀 수 있습니다.
2. 평소 글씨로 한 줄에 쓰고 **정답 확인**을 누릅니다. ‘기’ 칸과 ‘립’ 칸에 각 글자의 획이 모두 들어 있어야 합니다. 잘못 나뉘면 **글자 경계 조정**에서 앞 글자 획 수를 한 획씩 조절합니다. 두 글자를 펜을 떼지 않고 연결했다면 다시 쓰는 편이 좋습니다.
3. 첫 세 번은 **학습에 저장**, 뒤 두 번은 **평가에만 저장**을 누릅니다. 매번 새로 쓰세요. 마지막에 현재 저장된 평가 필기 전체에서 두 모델이 첫 후보를 맞힌 개수와 오인식 단어가 나옵니다. 화면의 ‘기본’은 2.1 개인화 전 모델입니다.
4. 평소에 틀린 단어는 필기 직후 **정답 등록**에서 정답을 직접 넣습니다. 필기판 오른쪽의 **학습 · 평가** 숫자를 눌러 개인화 적용 여부, 개별 삭제, 비교, 백업을 관리합니다. ‘직접 수정’이나 후보 선택만으로는 학습되지 않습니다.

‘기립’만 반복하면 ‘기입’을 잘못 읽는 부작용을 놓치기 쉽습니다. **기립·기입·기린·독립·깽**, **황제·화제**, **고착·교착**을 함께 확인해 보세요. ‘새로 쓴 같은 단어’, ‘학습하지 않은 다른 단어’, ‘다음 날 새로 쓴 단어’로 따로 평가하는 것이 좋습니다. 특히 2회 평가는 동작 확인용입니다. 실제 사용성 판단에는 표본을 늘리고 학습에 사용한 필기와 분리한 별도 시험이 필요합니다.

## 2. 어떤 모델인가요?

AI Hub 손글씨 원본, AI Hub로 사전학습한 가중치 또는 외부 OCR API를 사용하지 않았습니다. [초기 CNN](./ml/train.py)은 [합성기](./ml/gen.cpp)가 만든 획과 생성 시 확정된 초성·중성·종성으로 지도학습했습니다. [v1](./ml/fine.py)과 [v2](./ml/refine.py)는 이전 가중치를 불러와 변형 범위를 확장했습니다.

실험판은 두 단계를 따로 평가합니다.

- **공통 모델**은 v2를 시작점으로 2,200스텝 × 256개를 추가 학습했습니다. 기존 변형 40%와 좁은 글씨·흘린 ㄹ·둥근 ㅂ 등을 포함하는 합성기 60%를 섞었습니다. 새 합성기 조건은 [diverse.cpp](./ml/diverse.cpp)의 `COMPACT_INK` 부분에 있습니다. 입력 음절의 폭/높이가 0.613 이하면 좁은 글씨 모델, 0.763 이상이면 기존 모델을 사용하고 중간에서는 두 출력을 선형 결합합니다. 길이가 다른 분할안의 점수가 가까우면 대체 후보도 노출합니다. ‘기립’에 대한 고정 보정은 없습니다.
- **개인 모델**은 [브라우저 학습 코드](./web/adapt.js)에서 CNN 특징 추출기를 고정하고, 256차원 특징으로 초성 19개·중성 21개·종성 28개의 출력에 더할 선형 분류층을 훈련합니다. 기존 가중치는 유지됩니다. 입력별 두 가지 래스터 표현을 만들고 세 교차 엔트로피에 마진과 가중치 감쇠를 적용해 SGD로 10회 반복합니다. 새 입력이 학습한 글씨와 멀수록 보정량을 줄입니다. 이 단계는 기존 CNN을 이용한 전이학습에 해당합니다. 개인화가 전체 CNN이나 단어 분할기를 다시 학습하지는 않습니다.

기록 한 건을 지우면 남겨 둔 학습용 필기에서 분류층을 다시 만듭니다. 잘못 붙인 정답이나 경계는 해당 기록을 삭제하고 다시 등록하세요. 기본 단어장의 표제어는 한글 1~8글자이며 사전에 없는 단어는 ‘직접 수정 → 내 단어 추가’에서 번역도 등록해야 합니다.

## 3. 개선점과 남은 문제

2.0 사전에 ‘기립’은 이미 `standing up`으로 들어 있었습니다. 첨부 화면에 보이는 모양을 작업 중 임시로 따라 그린 결과, 한 글자 ‘깽’이 두 글자 분할보다 우선했고, 두 글자로 나눠 보아도 ‘립’의 ㄹ을 ㄱ으로 읽었습니다. 화면만으로 실제 획순을 알 수 없어 이 결과는 원인 추정입니다. 스크린샷과 개인 필기 원본은 이 개발 브랜치에 추가하지 않았습니다.

| 회귀 시험 첫 후보 정답 | 2.0 | 2.1 개인화 전 |
| --- | ---: | ---: |
| 기립 형태의 격자 변형 | 5 / 64 | 64 / 64 |
| 기입 형태의 격자 변형 | 61 / 64 | 64 / 64 |
| 깽 형태의 격자 변형 | 64 / 64 | 64 / 64 |
| 기존 21개 단어 변형 | 368 / 378 | 370 / 378 |
| 황제·화제·고착·교착 변형 | 236 / 256 | 235 / 256 |

[격자 좌표](./tests/compact-ink.cjs)와 [결과](./docs/narrow-words.json)는 진단용 합성 입력입니다. 원래 화면을 따라 그린 임시 필기의 변형 시험과는 별개입니다. 조건에 따라 성능이 하락하는 경우가 있습니다. 특히 기존 네 혼동어 중 ‘화제’가 한 건 줄었습니다. 실제 사용자의 정확도로 일반화할 수 없습니다.

[별도 생성한 8,192개씩의 FP32 음절 시험](./docs/compact-eval.json)에서 일반형은 8,019 → 7,964개, 큰 변형은 7,834 → 7,832개, 좁은 글씨 등을 섞은 새 자료는 6,673 → 7,810개였습니다. 두 개별 체크포인트의 비교입니다. 이 균형을 고려해 앱에서는 폭에 따라 모델을 선택합니다.

[개인화 검사](./tests/personal.cjs)는 일부가 열린 ㅇ을 쓴 ‘기입’의 합성 사례에서 입력이 다른 평가 필기의 오인식을 교정하는지 확인합니다. 또한 평가 라벨을 바꿔도 학습 결과가 동일한지, 학습을 끄면 기본 결과가 유지되는지, 중복 필기를 거부하는지 확인합니다. 모바일 너비 Chromium에서 ‘기립’ 5회 연습, 결과 비교, 새로고침 후 보존, 전체 삭제를 확인했습니다. iPhone 실기기에서의 입력과 개인 일반화 성능은 미확인입니다.

## 4. 개인정보와 백업

- 손으로 직접 등록한 항목만 브라우저 로컬 저장소에 남습니다. 최초 실행 시 개인 데이터는 0건입니다. 필기 이미지나 획, 정답을 서버로 보내지 않습니다.
- `Hangeulit_MyInk.json`은 한글 정답, 획순에 따른 정규화 좌표, 글자별 경계, 학습·평가 구분을 담습니다. 최대 200건이며 브라우저 저장 한도에 따라 더 적을 수 있습니다. JSON은 암호화되지 않습니다. 개인 백업은 저장소에 커밋하지 마세요.
- ‘불러오기’는 기존 기록에 새 필기만 합칩니다. 새 탭이나 다른 기기에서는 자동 동기화되지 않습니다. 개인별로 다른 브라우저 프로필을 쓰세요.
- 웹 주소, 포트 또는 파일 경로가 바뀌거나 사이트 데이터를 지우면 이전 기록을 바로 읽을 수 없을 수 있습니다. 사용 후 백업을 권합니다. 일반 단어장과 사용자가 추가한 단어는 필기 백업 범위에 포함되지 않습니다.

## 5. 재현 방법

Python 3.10 이상으로 빌드합니다. Node.js 18 이상에서 아래 검사를 실행할 수 있습니다. 빌드 시 개인 필기 파일은 포함되지 않습니다.

```bash
python3 build.py
node tests/offline.cjs
node tests/offline.cjs dist/index.html
node tests/gestures.cjs
node tests/personal.cjs
node tests/compact.cjs
node tests/bench.cjs compact
python3 tests/phone.py
```

`dist/Hangeulit_Offline.html`이 새로 빌드한 실험판입니다. 이 파일을 복사해 저장소 루트의 `Hangeulit_Personal_Lab.html`로 보관합니다. 루트의 `Hangeulit_Offline.html`은 2.0 원본입니다. `node tests/bench.cjs old`와 `new`는 기존 1.0과 2.0을 재실행합니다.

### 합성 데이터 추가 학습

Linux 또는 WSL에서 Python 3.12, g++, OpenMP와 PyTorch CPU를 사용했습니다. 일반 사용에는 설치하지 않아도 됩니다.

```bash
python3 -m venv .venv
source .venv/bin/activate
python3 -m pip install torch==2.6.0 --index-url https://download.pytorch.org/whl/cpu
python3 -m pip install -r requirements.txt
cd ml
bash prepare.sh
python3 -u compact.py v2.pt
python3 test_compact.py
python3 export.py compact.pt compact.bin
cd ..
python3 build.py
```

[학습 로그](./docs/compact.tsv)와 [실험 기록](./docs/bench-compact.json)을 함께 보관합니다. 배치 순서와 연산 환경에 따라 수치가 달라질 수 있습니다. `ml/model.bin`은 v2, `ml/compact.bin`은 좁은 글씨용입니다. 인식 실험용 파일에 개인 필기와 학습 결과가 하드코딩되어 있지 않습니다.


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
