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
- 본운동 시간 = 데드행 + 메인 + 코어·복근. 워밍업, 준비 세트, 일시정지는 제외.
- 예상시간 = 세트당 40초(편측 70초, 시간 종목은 목표시간) + 세트 간 휴식 + 종목당 2분.
- 볼륨 = 중량 × 횟수. 덤벨은 사용 개수, 편측은 좌우를 합산. 맨몸·시간 종목은 제외.
