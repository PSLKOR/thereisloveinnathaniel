import '../daily_mass/daily_mass_parser.dart';
import '../models/daily_mass.dart';
import '../models/hymnal.dart';

/// Captures the week-by-week liturgical nuance within a season
/// (e.g., Advent Week 1 watchfulness vs Week 2 John the Baptist repentance vs
/// Week 3 Gaudete joy vs Week 4 Mary's Fiat; Lent 1-5 & Palm Sunday;
/// Easter 1-7, Ascension, Pentecost; Ordinary Time Paschal Sunday flow).
class WeeklyLiturgicalProfile {
  const WeeklyLiturgicalProfile({
    required this.key,
    required this.shortLabel,
    required this.focusThemes,
    this.preferredMoods = const [],
    this.paschalSundayContext = false,
  });

  /// Canonical liturgical key (e.g. '대림 제2주일', '사순 제4주일').
  final String key;

  /// Human-readable summary of this specific week's liturgical theology.
  final String shortLabel;

  /// Core themes characteristic of this specific week/feast.
  final List<String> focusThemes;

  /// Preferred musical moods for this week.
  final List<SongMood> preferredMoods;

  /// True for Ordinary Time Sundays where Communion should preserve the
  /// Sunday Paschal character (joyful/meditative/general rather than dark penitential).
  final bool paschalSundayContext;

  /// Resolves the week-by-week liturgical profile for [mass].
  static WeeklyLiturgicalProfile forMass(DailyMass mass) {
    final key = DailyMassParser.canonicalLiturgicalKey(mass.liturgicalTitle);

    // --- Advent (대림 1~4주) ---
    if (key == '대림 제1주일') {
      return const WeeklyLiturgicalProfile(
        key: '대림 제1주일',
        shortLabel: '대림 1주: 깨어 기다림·주님 재림 준비',
        focusThemes: ['기다림', '희망', '빛', '믿음'],
        preferredMoods: [SongMood.solemn, SongMood.meditative],
      );
    }
    if (key == '대림 제2주일') {
      return const WeeklyLiturgicalProfile(
        key: '대림 제2주일',
        shortLabel: '대림 2주: 회개·광야에서 주님의 길을 마련함',
        focusThemes: ['회개', '기다림', '구원', '평화'],
        preferredMoods: [SongMood.solemn, SongMood.meditative],
      );
    }
    if (key == '대림 제3주일') {
      return const WeeklyLiturgicalProfile(
        key: '대림 제3주일',
        shortLabel: '대림 3주(장미 주일): 임박한 구원의 기쁨·희망',
        focusThemes: ['기쁨', '희망', '기다림', '구원'],
        preferredMoods: [SongMood.warm, SongMood.solemn],
      );
    }
    if (key == '대림 제4주일') {
      return const WeeklyLiturgicalProfile(
        key: '대림 제4주일',
        shortLabel: '대림 4주: 성모 순명·임마누엘 강생 임박',
        focusThemes: ['성모', '기다림', '구원', '봉헌', '사랑'],
        preferredMoods: [SongMood.meditative, SongMood.warm],
      );
    }

    // --- Christmas Season (성탄 시기) ---
    if (key == '주님 성탄 대축일') {
      return const WeeklyLiturgicalProfile(
        key: '주님 성탄 대축일',
        shortLabel: '성탄 대축일: 구세주 탄생·빛과 평화',
        focusThemes: ['성탄', '기쁨', '빛', '평화'],
        preferredMoods: [SongMood.joyful, SongMood.solemn],
      );
    }
    if (key == '성가정 축일') {
      return const WeeklyLiturgicalProfile(
        key: '성가정 축일',
        shortLabel: '성가정 축일: 가정의 사랑·일치·감사',
        focusThemes: ['사랑', '일치', '감사', '성탄'],
        preferredMoods: [SongMood.warm, SongMood.joyful],
      );
    }
    if (key == '천주의 성모 마리아 대축일') {
      return const WeeklyLiturgicalProfile(
        key: '천주의 성모 마리아 대축일',
        shortLabel: '천주의 성모 대축일: 성모 공경·세계 평화',
        focusThemes: ['성모', '평화', '감사', '성탄'],
        preferredMoods: [SongMood.solemn, SongMood.warm],
      );
    }
    if (key == '주님 공현 대축일') {
      return const WeeklyLiturgicalProfile(
        key: '주님 공현 대축일',
        shortLabel: '주님 공현: 만민을 비추는 빛·구원 드러남',
        focusThemes: ['빛', '성탄', '구원', '파견', '기쁨'],
        preferredMoods: [SongMood.joyful, SongMood.solemn],
      );
    }
    if (key == '주님 세례 축일') {
      return const WeeklyLiturgicalProfile(
        key: '주님 세례 축일',
        shortLabel: '주님 세례: 성령 강림·공생활 시작',
        focusThemes: ['성령', '구원', '사랑', '파견'],
        preferredMoods: [SongMood.solemn, SongMood.warm],
      );
    }

    // --- Lent (사순 1~5주 + 성지 주일) ---
    if (key == '사순 제1주일') {
      return const WeeklyLiturgicalProfile(
        key: '사순 제1주일',
        shortLabel: '사순 1주: 광야의 유혹·회개와 말씀 신뢰',
        focusThemes: ['회개', '믿음', '구원'],
        preferredMoods: [SongMood.penitential, SongMood.meditative],
      );
    }
    if (key == '사순 제2주일') {
      return const WeeklyLiturgicalProfile(
        key: '사순 제2주일',
        shortLabel: '사순 2주: 거룩한 변모·경청과 신뢰',
        focusThemes: ['빛', '믿음', '회개', '구원'],
        preferredMoods: [SongMood.meditative, SongMood.solemn],
      );
    }
    if (key == '사순 제3주일') {
      return const WeeklyLiturgicalProfile(
        key: '사순 제3주일',
        shortLabel: '사순 3주: 생명의 물·회개와 자비',
        focusThemes: ['회개', '구원', '사랑', '믿음'],
        preferredMoods: [SongMood.penitential, SongMood.meditative],
      );
    }
    if (key == '사순 제4주일') {
      return const WeeklyLiturgicalProfile(
        key: '사순 제4주일',
        shortLabel: '사순 4주(장미 주일): 자비의 아버지·빛·화해와 희망',
        focusThemes: ['사랑', '빛', '평화', '회개', '희망'],
        preferredMoods: [SongMood.meditative, SongMood.warm],
      );
    }
    if (key == '사순 제5주일') {
      return const WeeklyLiturgicalProfile(
        key: '사순 제5주일',
        shortLabel: '사순 5주: 수난 임박·한 알의 밀·십자가 봉헌',
        focusThemes: ['십자가', '봉헌', '회개', '희망'],
        preferredMoods: [SongMood.penitential, SongMood.solemn],
      );
    }
    if (key == '주님 수난 성지 주일') {
      return const WeeklyLiturgicalProfile(
        key: '주님 수난 성지 주일',
        shortLabel: '성지 주일: 주님 수난·십자가의 길과 순명',
        focusThemes: ['십자가', '회개', '봉헌', '사랑'],
        preferredMoods: [SongMood.penitential, SongMood.solemn],
      );
    }

    // --- Easter (부활 1~7주 + 승천 + 성령 강림) ---
    if (key == '주님 부활 대축일') {
      return const WeeklyLiturgicalProfile(
        key: '주님 부활 대축일',
        shortLabel: '부활 대축일: 부활 승리·알렐루야 환희',
        focusThemes: ['부활', '기쁨', '빛', '구원'],
        preferredMoods: [SongMood.joyful, SongMood.solemn],
      );
    }
    if (key == '부활 제2주일') {
      return const WeeklyLiturgicalProfile(
        key: '부활 제2주일',
        shortLabel: '부활 2주(자비 주일): 평화·하느님 자비와 믿음',
        focusThemes: ['평화', '사랑', '믿음', '부활', '기쁨'],
        preferredMoods: [SongMood.joyful, SongMood.warm],
      );
    }
    if (key == '부활 제3주일') {
      return const WeeklyLiturgicalProfile(
        key: '부활 제3주일',
        shortLabel: '부활 3주: 엠마오·빵을 떼심·부활 증인',
        focusThemes: ['부활', '생명의 빵', '파견', '기쁨'],
        preferredMoods: [SongMood.joyful, SongMood.warm],
      );
    }
    if (key == '부활 제4주일') {
      return const WeeklyLiturgicalProfile(
        key: '부활 제4주일',
        shortLabel: '부활 4주(성소 주일): 착한 목자·부르심',
        focusThemes: ['목자', '부활', '사랑', '믿음'],
        preferredMoods: [SongMood.warm, SongMood.joyful],
      );
    }
    if (key == '부활 제5주일') {
      return const WeeklyLiturgicalProfile(
        key: '부활 제5주일',
        shortLabel: '부활 5주: 참포도나무·일치와 사랑의 계명',
        focusThemes: ['사랑', '일치', '부활', '기쁨'],
        preferredMoods: [SongMood.warm, SongMood.joyful],
      );
    }
    if (key == '부활 제6주일') {
      return const WeeklyLiturgicalProfile(
        key: '부활 제6주일',
        shortLabel: '부활 6주: 사랑의 계명·성령 약속과 평화',
        focusThemes: ['사랑', '성령', '평화', '부활'],
        preferredMoods: [SongMood.warm, SongMood.joyful],
      );
    }
    if (key == '주님 승천 대축일' || key == '부활 제7주일') {
      return WeeklyLiturgicalProfile(
        key: key,
        shortLabel: '승천·부활 7주: 세상 끝까지 증언·파견과 일치',
        focusThemes: const ['파견', '부활', '성령', '일치', '희망'],
        preferredMoods: const [SongMood.joyful, SongMood.solemn],
      );
    }
    if (key == '성령 강림 대축일') {
      return const WeeklyLiturgicalProfile(
        key: '성령 강림 대축일',
        shortLabel: '성령 강림: 성령의 바람과 불·일치·파견',
        focusThemes: ['성령', '일치', '평화', '파견', '기쁨'],
        preferredMoods: [SongMood.joyful, SongMood.solemn],
      );
    }

    // --- Ordinary Time Major Solemnities ---
    if (key == '지극히 거룩하신 삼위일체 대축일') {
      return const WeeklyLiturgicalProfile(
        key: '지극히 거룩하신 삼위일체 대축일',
        shortLabel: '삼위일체 대축일: 삼위일체 찬미·일치와 사랑',
        focusThemes: ['일치', '사랑', '기쁨', '감사'],
        preferredMoods: [SongMood.solemn, SongMood.joyful],
        paschalSundayContext: true,
      );
    }
    if (key == '그리스도의 성체 성혈 대축일') {
      return const WeeklyLiturgicalProfile(
        key: '그리스도의 성체 성혈 대축일',
        shortLabel: '성체 성혈 대축일: 생명의 빵·성체 감사와 일치',
        focusThemes: ['생명의 빵', '감사', '일치', '사랑'],
        preferredMoods: [SongMood.solemn, SongMood.meditative],
        paschalSundayContext: true,
      );
    }
    if (key == '그리스도왕 대축일') {
      return const WeeklyLiturgicalProfile(
        key: '그리스도왕 대축일',
        shortLabel: '그리스도왕 대축일: 온 누리의 왕·구원과 평화',
        focusThemes: ['구원', '기쁨', '평화', '희망', '사랑'],
        preferredMoods: [SongMood.solemn, SongMood.joyful],
        paschalSundayContext: true,
      );
    }
    if (key == '성모 승천 대축일') {
      return const WeeklyLiturgicalProfile(
        key: '성모 승천 대축일',
        shortLabel: '성모 승천 대축일: 성모 찬미·희망과 구원',
        focusThemes: ['성모', '기쁨', '희망', '구원'],
        preferredMoods: [SongMood.joyful, SongMood.solemn],
        paschalSundayContext: true,
      );
    }

    // --- Ordinary Time Weekly Flow (연중 1~34주) ---
    final ordMatch = RegExp(r'연중 제(\d{1,2})주일').firstMatch(key);
    if (ordMatch != null) {
      final week = int.tryParse(ordMatch.group(1)!) ?? 1;
      if (week <= 10) {
        return WeeklyLiturgicalProfile(
          key: key,
          shortLabel: '연중 초반($week주): 부르심·제자됨·빛과 소금 (파스카 주일)',
          focusThemes: const ['파견', '믿음', '빛', '사랑', '감사'],
          preferredMoods: const [SongMood.warm, SongMood.joyful],
          paschalSundayContext: true,
        );
      } else if (week <= 24) {
        return WeeklyLiturgicalProfile(
          key: key,
          shortLabel: '연중 중반($week주): 하느님 나라·사랑·생명의 빵 (파스카 주일)',
          focusThemes: const ['사랑', '믿음', '감사', '평화', '생명의 빵'],
          preferredMoods: const [SongMood.warm, SongMood.meditative],
          paschalSundayContext: true,
        );
      } else {
        return WeeklyLiturgicalProfile(
          key: key,
          shortLabel: '연중 후반($week주): 겸손·봉사·깨어 있음과 희망 (파스카 주일)',
          focusThemes: const ['희망', '믿음', '봉헌', '사랑', '감사'],
          preferredMoods: const [SongMood.solemn, SongMood.warm],
          paschalSundayContext: true,
        );
      }
    }

    // --- Generic seasonal fallback ---
    return switch (mass.season) {
      LiturgicalSeason.advent => WeeklyLiturgicalProfile(
          key: key,
          shortLabel: '대림 시기: 기다림·회개·희망',
          focusThemes: const ['기다림', '회개', '희망', '구원'],
          preferredMoods: const [SongMood.solemn, SongMood.meditative],
        ),
      LiturgicalSeason.christmas => WeeklyLiturgicalProfile(
          key: key,
          shortLabel: '성탄 시기: 구세주 탄생·빛과 기쁨',
          focusThemes: const ['성탄', '기쁨', '빛', '평화'],
          preferredMoods: const [SongMood.joyful, SongMood.warm],
        ),
      LiturgicalSeason.lent => WeeklyLiturgicalProfile(
          key: key,
          shortLabel: '사순 시기: 회개·수난·십자가',
          focusThemes: const ['회개', '십자가', '사랑', '구원'],
          preferredMoods: const [SongMood.penitential, SongMood.meditative],
        ),
      LiturgicalSeason.easter => WeeklyLiturgicalProfile(
          key: key,
          shortLabel: '부활 시기: 부활 환희·알렐루야',
          focusThemes: const ['부활', '기쁨', '평화', '파견'],
          preferredMoods: const [SongMood.joyful, SongMood.warm],
        ),
      LiturgicalSeason.ordinary => WeeklyLiturgicalProfile(
          key: key,
          shortLabel: '연중 시기: 주일 파스카 감사·말씀과 일치',
          focusThemes: const ['사랑', '감사', '믿음', '평화', '일치'],
          preferredMoods: const [SongMood.warm, SongMood.meditative],
          paschalSundayContext: true,
        ),
    };
  }
}
