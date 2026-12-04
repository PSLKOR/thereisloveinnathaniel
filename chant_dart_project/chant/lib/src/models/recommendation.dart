import 'daily_mass.dart';
import 'hymnal.dart';
import 'song.dart';

/// Portfolio role for each of the 4 recommended candidates per slot.
enum CandidateRole {
  scriptureOrLiturgicalCore('성경·전례 직결'),
  themeMatch('말씀 주제 밀착'),
  congregationFriendly('회중 친숙'),
  freshAlternative('신선한 대안');

  const CandidateRole(this.koreanLabel);
  final String koreanLabel;
}

/// Policy controlling which hymn books are allowed globally or per Mass slot.
/// Enables seamless future cross-selection between 『나는 주님께 노래하리라』
/// and standard 『가톨릭 성가』.
class CrossBookPolicy {
  const CrossBookPolicy({
    this.defaultBooks = const {HymnBookId.najuno},
    this.slotOverrides = const {},
  });

  /// Default set of hymn books enabled across all slots.
  final Set<HymnBookId> defaultBooks;

  /// Optional per-slot overrides (e.g., 입당/성체: catholicHymnal, 봉헌/파견: najuno).
  final Map<MassSlot, Set<HymnBookId>> slotOverrides;

  /// Convenience factory: 나주노 단독.
  static const CrossBookPolicy najunoOnly = CrossBookPolicy(
    defaultBooks: {HymnBookId.najuno},
  );

  /// Convenience factory: 나주노 + 가톨릭 성가 교차 선곡.
  static const CrossBookPolicy crossBoth = CrossBookPolicy(
    defaultBooks: {HymnBookId.najuno, HymnBookId.catholicHymnal},
  );

  /// Convenience factory: 가톨릭 성가 단독.
  static const CrossBookPolicy catholicOnly = CrossBookPolicy(
    defaultBooks: {HymnBookId.catholicHymnal},
  );

  Set<HymnBookId> booksForSlot(MassSlot slot) =>
      slotOverrides[slot] ?? defaultBooks;
}

/// Warning emitted when a manually selected hymn violates a liturgical rule.
class LiturgicalWarning {
  const LiturgicalWarning({
    required this.severity,
    required this.code,
    required this.message,
  });

  /// 'error' (hard liturgical prohibition) or 'warning' (advisory).
  final String severity;
  final String code;
  final String message;

  Map<String, dynamic> toJson() => {
        'severity': severity,
        'code': code,
        'message': message,
      };
}

/// Single recommended hymn candidate with transparent score breakdown & rationale.
class HymnCandidate {
  const HymnCandidate({
    required this.song,
    required this.slot,
    required this.role,
    required this.totalScore,
    required this.scriptureScore,
    required this.themeScore,
    required this.slotFitScore,
    this.parishScore = 0.0,
    required this.rationale,
    this.parishHistoryNote,
    this.matchedScriptures = const [],
    this.matchedThemes = const [],
  });

  final Song song;
  final MassSlot slot;
  final CandidateRole role;
  final double totalScore;
  final double scriptureScore;
  final double themeScore;
  final double slotFitScore;
  final double parishScore;
  final String rationale;
  final String? parishHistoryNote;
  final List<String> matchedScriptures;
  final List<String> matchedThemes;

  Map<String, dynamic> toJson() => {
        'bookId': song.bookId.code,
        'bookName': song.bookId.shortName,
        'songNo': song.songNo,
        'title': song.title,
        'slot': slot.code,
        'role': role.koreanLabel,
        'totalScore': double.parse(totalScore.toStringAsFixed(1)),
        if (parishScore != 0.0)
          'parishScore': double.parse(parishScore.toStringAsFixed(1)),
        'rationale': rationale,
        if (parishHistoryNote != null) 'parishHistoryNote': parishHistoryNote,
        if (matchedScriptures.isNotEmpty)
          'matchedScriptures': matchedScriptures,
        if (matchedThemes.isNotEmpty) 'matchedThemes': matchedThemes,
        if (song.pdfPageStart != null) 'pdfPageStart': song.pdfPageStart,
      };
}

/// Recommended Mass Ordinary (장미사곡) set tailored to the day's liturgical rules.
class MassOrdinaryRecommendation {
  const MassOrdinaryRecommendation({
    required this.set,
    required this.activeItems,
    required this.liturgicalNote,
    required this.omittedParts,
  });

  final MassOrdinarySet set;

  /// Season-filtered items to actually sing on this Sunday (e.g., Gloria omitted in Lent/Advent,
  /// Lenten Gospel Acclamation selected for 황영삼).
  final List<MassOrdinaryItem> activeItems;

  final String liturgicalNote;
  final List<String> omittedParts;

  Map<String, dynamic> toJson() => {
        'bookId': set.bookId.code,
        'composer': set.composer,
        'range': '${set.startNo}~${set.endNo}',
        'liturgicalNote': liturgicalNote,
        'omittedParts': omittedParts,
        'activeItems': activeItems.map((e) => e.toJson()).toList(),
      };
}

/// Complete Sunday recommendation output: 4 slots × N candidates (default 4) + Mass Ordinary.
class MassRecommendation {
  const MassRecommendation({
    required this.dailyMass,
    required this.candidatesBySlot,
    required this.massOrdinaryRecommendations,
    required this.appliedRules,
  });

  final DailyMass dailyMass;
  final Map<MassSlot, List<HymnCandidate>> candidatesBySlot;
  final List<MassOrdinaryRecommendation> massOrdinaryRecommendations;
  final List<String> appliedRules;

  List<HymnCandidate> forSlot(MassSlot slot) =>
      candidatesBySlot[slot] ?? const [];

  Map<String, dynamic> toJson() => {
        'date': dailyMass.formattedDate,
        'liturgicalTitle': dailyMass.liturgicalTitle,
        'season': dailyMass.season.koreanName,
        'cycle': dailyMass.cycle.koreanName,
        'color': dailyMass.color.koreanName,
        'themes': dailyMass.extractedThemes,
        'appliedRules': appliedRules,
        'slots': {
          for (final slot in MassSlot.values)
            slot.code: forSlot(slot).map((c) => c.toJson()).toList(),
        },
        'massOrdinary':
            massOrdinaryRecommendations.map((r) => r.toJson()).toList(),
      };
}
