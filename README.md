# SWISS ARMY KNIFE — ATHLETE TRAINING

개인용 운동 관리 웹앱 1차 프로토타입. 설치할 패키지나 빌드 과정이 없다.

## 실행
- `npm start` 후 http://localhost:5173 접속 (Node.js 필요)
- 테스트: `npm test`

## 폰에서 쓰기
HTTPS 정적 호스팅에 이 폴더를 올리고 갤럭시 Chrome에서 연 뒤 메뉴 → 홈 화면에 추가.
필요한 항목: `index.html`, `manifest.webmanifest`, `sw.js`, `icon-*.png`, `css/`, `js/`
앱 파일을 고쳐 다시 올릴 때는 `sw.js`의 `VERSION`을 바꿔야 폰에 반영된다.
주소(도메인)가 바뀌면 저장소도 달라지므로, 먼저 백업하고 새 주소에서 불러온다.

## 구조
- `js/data.js` 기본 프로그램 데이터
- `js/logic.js` 순환·세션·타이머·백업 검증 (화면과 무관, 테스트 대상)
- `js/store.js` IndexedDB 저장
- `js/ui/` 화면

## 계산 기준
- 본운동 시간 = 데드행 + 메인 + 코어·복근. 워밍업, 워밍업 세트(와 그 휴식), 일시정지는 제외.
- 예상시간 = 세트당 40초(편측 70초, 시간 종목은 목표시간) + 세트 간 휴식 + 종목 사이 휴식(기본 120초).
- 볼륨 = 중량 × 횟수. 덤벨은 사용 개수, 편측은 좌우를 합산. 맨몸·시간 종목은 제외.

## 안드로이드 앱 (APK)
웹 코드(`js/`, `css/`)를 Capacitor로 감싼 개인용 앱. 패키지명 `com.swissarmyknife.training`, 인터넷 권한 없음.

- **빌드:** `main` 또는 `feat/android-apk`에 푸시하면 GitHub Actions가 서명된 APK를 만들고 안드로이드 13~16 에뮬레이터에서 검증한다. 실행 결과의 `apk` 아티팩트에서 `army-knife.apk`를 받는다.
- **업데이트:** 앱을 삭제하지 말고 새 APK를 덮어 설치한다. 패키지명과 서명키가 같아야 기록이 유지된다.
- **서명키:** 저장소에 넣지 않는다. GitHub Secrets의 `KEYSTORE_B64`, `KEYSTORE_PASSWORD`를 쓰며 원본은 따로 보관한다.
- **잠금 중 알림:** `TimerPlugin`이 다음 알림을 시스템 알람시계로 예약하고 `AlarmReceiver`가 소리와 진동을 낸다. 예약 목록은 `js/logic.js`의 `upcoming()`이 계산한다.

## 프리시즌 훈련
- **훈련 단계** (`js/plans.js`의 `PHASES`): 날짜에 맞춰 권장만 하고, 적용은 사용자가 누른다. 쓰던 8일 프로그램은 `program.shelf`에 보관되어 되돌릴 수 있다.
- **TEAM TRAINING**: 요일 기반이며 8일 순환 위치(`cycle`)를 읽거나 바꾸지 않는다.
- **독립 루틴**: MORNING / AM CORE / SPRINT / NIGHT. `kind: 'routine'`으로 저장하고 순환 정보는 비워 둔다.
- 음성 안내는 화면이 켜져 있을 때 폰에 설치된 한국어 음성(TTS)을 쓴다. 잠금 중에는 알림음이 대신한다.
