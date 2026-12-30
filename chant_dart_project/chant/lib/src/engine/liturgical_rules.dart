import '../models/daily_mass.dart';
import '../models/hymnal.dart';
import '../models/recommendation.dart';
import '../models/song.dart';
import 'weekly_liturgical_profile.dart';

/// Deterministic Stage 1 liturgical guardrails and manual selection validator
/// implementing the 4-step liturgical selection workflow:
/// - Step 1: Liturgical season & rank (대축일/축일/주일) check
/// - Step 2: Forbidden words & seasonal mandatory theme filtering
///   (Lent: no 알렐루야/대영광송, calm penitential/Passion/Cross only;
///    Advent: no Christmas carols, waiting/repentance/hope only;
///    Easter: prioritize Resurrection joy & 알렐루야)
/// - Step 4: Slot-level prohibition (no Eucharistic hymns in Offertory)
class LiturgicalRuleEngine {
  const LiturgicalRuleEngine();

  /// Returns true if [song] passes all hard liturgical prohibitions for [mass].
  ///
  /// When [strictSeasonalThemes] is true (default), Lent strictly requires
  /// calm penitential/Passion/Cross hymns and Advent strictly requires
  /// waiting/repentance/hope hymns.
  bool isEligible(
    Song song,
    DailyMass mass, {
    MassSlot? slot,
    Set<String> excludedUids = const {},
    bool strictSeasonalThemes = true,
  }) {
    if (excludedUids.contains(song.uid)) return false;

    // Step 4 slot prohibition: never assign a Eucharistic hymn to Offertory.
    if (slot == MassSlot.offertory && song.isEucharisticHymn) {
      return false;
    }

    // Step 2 — Lent: forbid '알렐루야' & '대영광송', Christmas carols, and
    // Easter-exclusive hymns across all slots. Keep stricter joyful/theme
    // filtering for outer slots (입당/파견) while keeping 봉헌/성체 open to
    // Gospel/meditative hymns (empirical 12-year parish rule).
    final isOuterSlot = slot == null ||
        slot == MassSlot.entrance ||
        slot == MassSlot.recessional;

    if (mass.season == LiturgicalSeason.lent) {
      if (song.hasForbiddenLentWord) return false;
      if (song.seasonExclusive && !song.seasons.contains(LiturgicalSeason.lent)) {
        return false;
      }
      if (song.isChristmasCarol ||
          (song.seasonExclusive && song.seasons.contains(LiturgicalSeason.easter))) {
        return false;
      }
      if (isOuterSlot) {
        if (song.mood == SongMood.joyful) return false;
        if (strictSeasonalThemes && !song.isLentCalmPenitential) {
          return false;
        }
      }
    }

    // Step 2 — Advent: forbid Christmas carols (e.g. 101/102 고요한 밤) &
    // non-Advent exclusive hymns; apply strict waiting/repentance/hope theme
    // filtering to outer slots (입당/파견) only.
    if (mass.season == LiturgicalSeason.advent) {
      if (song.isChristmasCarol) return false;
      if (song.seasonExclusive &&
          !song.seasons.contains(LiturgicalSeason.advent)) {
        return false;
      }
      if (strictSeasonalThemes && isOuterSlot) {
        final allowedForRose =
            mass.isRoseSunday && song.themes.contains('기쁨');
        if (!song.isAdventAllowedTheme && !allowedForRose) {
          return false;
        }
      }
    }

    // Step 2 — Christmas & Easter: forbid Lent-exclusive / Passion hymns.
    if (mass.season == LiturgicalSeason.christmas ||
        mass.season == LiturgicalSeason.easter) {
      if (song.seasonExclusive && !song.seasons.contains(mass.season)) {
        return false;
      }
      if (song.mood == SongMood.penitential &&
          !song.seasons.contains(mass.season)) {
        return false;
      }
    }

    // Ordinary Time: forbid season-exclusive hymns of major seasons.
    if (mass.season == LiturgicalSeason.ordinary && song.seasonExclusive) {
      return false;
    }

    return true;
  }

  /// Validates a user's manual hymn selection and returns any liturgical warnings.
  List<LiturgicalWarning> validateManualSelection(
    Song song,
    DailyMass mass, {
    MassSlot? slot,
    Set<String> recentUids = const {},
  }) {
    final warnings = <LiturgicalWarning>[];

    // Lent forbidden words: 알렐루야 & 대영광송
    if (mass.forbidsAlleluia &&
        (song.hasAlleluia || song.title.contains('알렐루야'))) {
      warnings.add(LiturgicalWarning(
        severity: 'error',
        code: 'LENT_ALLELUIA_FORBIDDEN',
        message:
            '사순 시기에는 알렐루야가 포함된 성가(${song.displayLabel})를 부르지 않습니다.',
      ));
    }

    if (mass.season == LiturgicalSeason.lent && song.hasGloria) {
      warnings.add(LiturgicalWarning(
        severity: 'error',
        code: 'LENT_GLORIA_FORBIDDEN',
        message:
            '사순 시기에는 대영광송이 포함된 성가(${song.displayLabel})를 부르지 않습니다.',
      ));
    }

    if (mass.season == LiturgicalSeason.lent && song.mood == SongMood.joyful) {
      warnings.add(LiturgicalWarning(
        severity: 'warning',
        code: 'LENT_JOYFUL_MOOD',
        message:
            '사순 시기에는 참회·수난·십자가 주제의 차분한 성가가 권장됩니다(${song.displayLabel}은 기쁨·환호 분위기).',
      ));
    }

    // Advent Christmas carol prohibition
    if (mass.season == LiturgicalSeason.advent && song.isChristmasCarol) {
      warnings.add(LiturgicalWarning(
        severity: 'error',
        code: 'ADVENT_CHRISTMAS_CONFLICT',
        message:
            '대림 시기에는 성탄 캐럴(${song.displayLabel})을 제외하고 기다림·회개·희망 주제의 성가를 선곡합니다.',
      ));
    }

    // Season-exclusive mismatch
    if (song.seasonExclusive && !song.seasons.contains(mass.season)) {
      final allowed = song.seasons.map((s) => s.koreanName).join(', ');
      warnings.add(LiturgicalWarning(
        severity: 'error',
        code: 'SEASON_MISMATCH',
        message:
            '${song.displayLabel}은(는) $allowed 전용 성가이므로 ${mass.season.koreanName}에 부적합합니다.',
      ));
    }

    // Offertory Eucharistic hymn prohibition (Step 4)
    if (slot == MassSlot.offertory && song.isEucharisticHymn) {
      warnings.add(LiturgicalWarning(
        severity: 'error',
        code: 'OFFERTORY_EUCHARIST_FORBIDDEN',
        message:
            '봉헌 성가에는 성체 성가(${song.displayLabel})를 배정하지 않습니다. 해당 시기·복음과 어울리는 곡을 선택하세요.',
      ));
    }

    if ((mass.season == LiturgicalSeason.easter ||
            mass.season == LiturgicalSeason.christmas) &&
        song.mood == SongMood.penitential) {
      warnings.add(LiturgicalWarning(
        severity: 'warning',
        code: 'FESTIVE_PENITENTIAL_CONFLICT',
        message:
            '${mass.season.koreanName}의 기쁜 전례 분위기와 참회·수난 분위기의 곡이 다소 어긋날 수 있습니다.',
      ));
    }

    if (slot != null && song.scoreForSlot(slot) < 40) {
      warnings.add(LiturgicalWarning(
        severity: 'warning',
        code: 'SLOT_ROLE_ADVISORY',
        message:
            '${song.displayLabel}은(는) 일반적으로 ${slot.fullLabel}보다는 다른 순서에 더 자주 쓰이는 곡입니다.',
      ));
    }

    if (recentUids.contains(song.uid)) {
      warnings.add(LiturgicalWarning(
        severity: 'warning',
        code: 'RECENT_DUPLICATE',
        message: '${song.displayLabel}은(는) 최근 몇 주 이내에 이미 선곡된 이력이 있습니다.',
      ));
    }

    return warnings;
  }

  /// Human-readable summary of active 4-step rules for the Mass briefing card.
  List<String> describeActiveRules(
    DailyMass mass, {
    int excludedRecentCount = 0,
  }) {
    final weekly = WeeklyLiturgicalProfile.forMass(mass);
    final rules = <String>[
      '[Step 1] 전례 판별: ${mass.season.koreanName} · ${mass.cycle.koreanName} · ${mass.rank.koreanName} (${mass.color.koreanName})',
      '[주차 전례] ${weekly.shortLabel}',
    ];

    switch (mass.season) {
      case LiturgicalSeason.lent:
        rules.add(
          '[Step 2] 사순 필터: 알렐루야·대영광송·환호곡 제외, 참회·수난·십자가 주제의 차분한 곡만 필터링',
        );
      case LiturgicalSeason.advent:
        rules.add(
          mass.isRoseSunday
              ? '[Step 2] 대림 필터(장미 주일): 성탄 캐럴 제외, 기다림·회개·희망(+기쁨) 주제만 허용'
              : '[Step 2] 대림 필터: 성탄 캐럴(고요한 밤 등) 제외, 기다림·회개·희망 주제의 곡만 허용',
        );
      case LiturgicalSeason.christmas:
        rules.add('[Step 2] 성탄 필터: 성탄 전용 성가 최우선, 참회·수난곡 제외');
      case LiturgicalSeason.easter:
        rules.add('[Step 2] 부활 가중치: 부활 환희 및 알렐루야 포함 성가 최우선 부여, 참회곡 제외');
      case LiturgicalSeason.ordinary:
        rules.add('[Step 3] 연중 주일: 말씀(복음→1독서→2독서) 밀착 및 성체 시 파스카 성격과 조화되는 개괄적 성가 우선');
    }

    rules.add(
      '[예식별 우선순위] 입당(입당송·복음→시기·주차→이력) · 봉헌(복음→1독서→2독서→시기→이력, 성체금지) · 성체(시기·파스카→말씀→이력) · 파견(시기→말씀→이력)',
    );

    if (mass.omitsGloria) {
      rules.add('장미사곡 규칙: ${mass.season.koreanName} 주일이므로 대영광송 생략');
    } else if (mass.isSolemnityOrFeast) {
      rules.add('장미사곡 규칙: ${mass.rank.koreanName}이므로 대영광송 포함');
    }

    if (mass.isMarianContext) {
      rules.add('성모 성월/축일: 파견 성가 후보군에 성모 찬미곡 옵션 반영');
    }

    if (excludedRecentCount > 0) {
      rules.add('최근 선곡 이력 $excludedRecentCount곡 중복 방지 적용');
    }

    return rules;
  }
}
