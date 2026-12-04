# Chant — 가톨릭 주일미사 성가 선곡 지원 시스템 (Dart)

**『나는 주님께 노래하리라』**(가톨릭 청년성서모임 찬양책, 1~697번)와 한국천주교주교회의 **『매일미사』**(`missa.cbck.or.kr`)를 연동하여, 해당 주일에 맞는 **입당·봉헌·성체·파견 각 4곡 후보군**과 **장미사곡(1~79번)**을 추천하는 Dart 프로젝트입니다.

추후 표준 **『가톨릭 성가』(1~529번)**와의 **교차 선곡**(전역 또는 미사 순서별 성가집 지정)을 염두에 둔 멀티 성가집 아키텍처로 설계되어 있습니다.

## 주요 기능
- **전곡 데이터 수록 (`data/najuno_catalog.json`)**:
  - `1~79번` 장미사곡 (서정호·성기영·신상옥·이용현·한덕훈·황영삼·황영준·기타)
  - `80~697번` 일반성가 618곡 + `p.15~18` 성경색인 장·절 매핑(218곡)
- **매일미사 실시간 조회 & 파싱**: `missa.cbck.or.kr/DailyMissa/YYYYMMDD` 자동 조회 + 로컬 HTML 캐시 + 오프라인 수동 입력 폴백
- **3-Signal 추천 엔진**:
  1. **전례 규범 하드 필터**: 사순 시기 알렐루야·부활·성탄곡 절대 차단, 대림 시기 성탄곡 차단, 최근 N주 선곡 중복 방지
  2. **성경 장·절 매칭 + 주제어 + 순서별 적합도**: 매일미사 독서·화답송·복음과 성경색인 직접 대조
  3. **4곡 포트폴리오 다양화**: 순서별 4곡(`성경·전례 직결`, `말씀 주제 밀착`, `회중 친숙`, `신선한 대안`) & 4개 순서 간 중복 0건
- **장미사곡 전례 연동**: 대림·사순 주일 대영광송 자동 생략, 사순 시기 황영삼 전용 복음환호송(`53`)·신앙의 신비여(`59`) 자동 추천
- **교차 선곡 지원 (`data/catholic_hymnal_sample.json`)**: `--books both` 또는 `--slot-books` 옵션으로 『나주노』 + 『가톨릭 성가』 교차 선곡

## 실행 예시

```bash
# 의존성 설치 & 테스트
dart pub get
dart test

# 다가오는 주일(또는 특정 날짜) 매일미사 실시간 조회 + 4x4 추천 + 장미사곡
dart run bin/chant.dart recommend --date 2026-12-06

# 카카오톡 공유용 포맷 출력
dart run bin/chant.dart recommend --date 2026-12-06 --format kakao

# 나주노 + 가톨릭 성가 교차 선곡
dart run bin/chant.dart recommend --date 2026-12-06 --books both
dart run bin/chant.dart recommend --date 2026-12-06 --slot-books entrance=catholic,offertory=najuno,communion=catholic,recessional=najuno

# 성경 구절·제목·번호 검색
dart run bin/chant.dart search "요한 15"
dart run bin/chant.dart search "목자"

# 전례 시기별 장미사곡 추천 확인
dart run bin/chant.dart ordinary --season lent

# 수동 선곡 전례 규칙 검증 (예: 사순 시기 알렐루야 시편 426번)
dart run bin/chant.dart validate --season lent --song 426
```
