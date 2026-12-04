# Chant App (Windows · iOS · Android)

『나는 주님께 노래하리라』(697곡) + 『가톨릭 성가』(교차 선곡 지원) + 한국천주교주교회의 『매일미사』 기반 가톨릭 주일미사 성가 선곡 지원 크로스플랫폼 Flutter 앱입니다.

기존 `../chant_dart_project/chant` Dart 코어 엔진을 그대로 의존성으로 연결해 Windows, iOS, Android에서 단일 코드베이스로 동작합니다.

## 주요 기능
- **주일 선곡 (매일미사 자동 연동 & 4×4 추천)**:
  - `missa.cbck.or.kr` 주일/대축일 매일미사 실시간 조회 + 로컬 캐시 + 오프라인/특수미사 직접 입력 폴백
  - 입당·봉헌·성체·파견 각 4곡(3~6곡 조절) 포트폴리오 추천, 개별/전체 재추천, 성경 장·절 직접 매칭 하이라이트
  - 나주노 단독 / 교차 선곡 / 가톨릭 성가 / **순서별 교차 성가집 지정**
  - 사순 알렐루야 금지·시기 전용곡·최근 N주 중복 방지 실시간 전례 규칙 검증
  - 확정 성가표 1클릭 **카카오톡/밴드 공유 복사**, **주보 표**, **상세 리포트** 내보내기
- **성가 검색**: 번호·제목·성경 구절(예: `요한 10,7-18`, `시편 23`)·주제어 검색 및 현재 주일 전례 검증 후 바로 적용
- **장미사곡 (1~79번)**: 전례 시기별 7인 작곡가 세트(대림·사순 대영광송 자동 생략, 사순 황영삼 53·59번 자동 추천)
- **본당 선곡 이력**: 확정 성가표 로컬 저장 및 최근 N주(0~12주) 자동 중복 방지

## 플랫폼별 실행 및 빌드 방법

```bash
cd chant_app
flutter pub get
```

### 1. Windows 데스크톱
> Visual Studio 2022의 **"C++를 사용한 데스크톱 개발"** 워크로드(MSVC, CMake, Windows SDK)가 필요합니다.
```bash
flutter run -d windows
flutter build windows --release
# 결과물: build/windows/x64/runner/Release/chant_app.exe
```

### 2. Android (APK / App Bundle)
> Android SDK(권장 API 36) 및 `flutter doctor --android-licenses` 동의가 필요합니다.
```bash
flutter run -d android
flutter build apk --release
# 또는 스토어 배포용:
flutter build appbundle --release
```

### 3. iOS (iPhone / iPad)
> macOS 환경의 Xcode에서 실행/빌드합니다.
```bash
flutter run -d ios
flutter build ipa --release
```

## 테스트 및 정적 분석
```bash
flutter analyze
flutter test
```
