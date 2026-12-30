import 'hymnal.dart';

/// Unified song entity supporting multiple hymn books (『나는 주님께 노래하리라』,
/// 『가톨릭 성가』, etc.) for seamless cross-hymnal selection.
class Song {
  const Song({
    required this.bookId,
    required this.songNo,
    required this.title,
    this.subtitle,
    this.composer,
    this.bookCategory,
    this.pdfPageStart,
    this.pdfPageEnd,
    this.keySignature,
    this.scriptureRefs = const [],
    this.seasons = const [LiturgicalSeason.ordinary],
    this.seasonExclusive = false,
    this.hasAlleluia = false,
    this.isMarian = false,
    this.slotScores = const {
      MassSlot.entrance: 50,
      MassSlot.offertory: 40,
      MassSlot.communion: 45,
      MassSlot.recessional: 50,
    },
    this.themes = const [],
    this.mood = SongMood.warm,
    this.singability = Singability.medium,
    this.semanticSummary = '',
  });

  final HymnBookId bookId;
  final int songNo;
  final String title;
  final String? subtitle;
  final String? composer;

  /// Original book category (e.g., '연중', '성체', '봉헌' for 가톨릭 성가;
  /// '일반성가' for 나주노).
  final String? bookCategory;

  final int? pdfPageStart;
  final int? pdfPageEnd;
  final String? keySignature;
  final List<ScriptureRef> scriptureRefs;
  final List<LiturgicalSeason> seasons;

  /// True for hymns tied strictly to a season (e.g. Christmas carols, Easter).
  final bool seasonExclusive;

  /// True if title or lyrics contain '알렐루야' (strictly forbidden in Lent).
  final bool hasAlleluia;

  /// True for Marian hymns (prioritized on Marian feasts & May/October).
  final bool isMarian;

  /// Base liturgical suitability score (0~100) for each Mass slot.
  final Map<MassSlot, int> slotScores;

  final List<String> themes;
  final SongMood mood;
  final Singability singability;
  final String semanticSummary;

  /// Globally unique identifier across hymn books (e.g. 'najuno:82', 'catholic_hymnal:90').
  String get uid => '${bookId.code}:$songNo';

  /// Short human-readable label (e.g. '[나주노 82] 가서 내 형제들에게 전하여라').
  String get displayLabel => '[${bookId.shortName} $songNo] $title';

  int scoreForSlot(MassSlot slot) => slotScores[slot] ?? 40;

  /// True if title or summary contains '대영광송' (forbidden in Lent/Advent Sundays).
  bool get hasGloria =>
      title.contains('대영광송') || semanticSummary.contains('대영광송');

  /// True if song contains Lent-forbidden words ('알렐루야' or '대영광송').
  bool get hasForbiddenLentWord =>
      hasAlleluia || title.contains('알렐루야') || hasGloria;

  /// True for Christmas carols / Nativity hymns forbidden during Advent.
  bool get isChristmasCarol =>
      (seasonExclusive && seasons.contains(LiturgicalSeason.christmas)) ||
      title.contains('고요한 밤') ||
      title.contains('기쁘다 구주') ||
      title.contains('첫 성탄') ||
      title.contains('구유') ||
      title.contains('성탄') ||
      title.contains('글로리아 높으신 이의 탄생') ||
      title.contains('작은 아기 예수님');

  /// True for calm penitential/Passion/Cross hymns allowed under strict Lent rules.
  bool get isLentCalmPenitential =>
      !hasForbiddenLentWord &&
      mood != SongMood.joyful &&
      (mood == SongMood.penitential ||
          themes.any(
            (t) => const {'회개', '십자가', '수난', '참회'}.contains(t),
          ) ||
          (seasonExclusive && seasons.contains(LiturgicalSeason.lent)));

  /// True for waiting/repentance/hope hymns allowed under strict Advent rules.
  bool get isAdventAllowedTheme =>
      !isChristmasCarol &&
      (themes.any(
            (t) => const {'기다림', '회개', '희망'}.contains(t),
          ) ||
          (seasonExclusive && seasons.contains(LiturgicalSeason.advent)));

  /// True for Eucharistic / Communion-specific hymns (must NOT be placed in Offertory).
  bool get isEucharisticHymn =>
      bookCategory == '성체' ||
      themes.contains('생명의 빵') ||
      themes.contains('성체') ||
      title.contains('성체') ||
      title.contains('생명의 빵') ||
      title.contains('생명의 양식') ||
      title.contains('이는 나의 몸') ||
      title.contains('거룩하신 성사');

  factory Song.fromJson(Map<String, dynamic> json) {
    final rawSlots = (json['slotScores'] as Map<String, dynamic>?) ?? const {};
    final slotMap = <MassSlot, int>{};
    for (final slot in MassSlot.values) {
      slotMap[slot] = (rawSlots[slot.code] as num?)?.toInt() ?? 45;
    }

    final rawSeasons = (json['seasons'] as List<dynamic>?) ?? const ['ordinary'];
    final seasons = rawSeasons
        .map((e) => LiturgicalSeason.fromCode(e.toString()))
        .toList(growable: false);

    final rawRefs = (json['scriptureRefs'] as List<dynamic>?) ?? const [];
    final refs = rawRefs
        .map((e) => ScriptureRef.fromJson(e as Map<String, dynamic>))
        .toList(growable: false);

    return Song(
      bookId: HymnBookId.fromCode((json['bookId'] as String?) ?? 'najuno'),
      songNo: (json['songNo'] as num).toInt(),
      title: json['title'] as String,
      subtitle: json['subtitle'] as String?,
      composer: json['composer'] as String?,
      bookCategory: json['bookCategory'] as String?,
      pdfPageStart: (json['pdfPageStart'] as num?)?.toInt(),
      pdfPageEnd: (json['pdfPageEnd'] as num?)?.toInt(),
      keySignature: json['keySignature'] as String?,
      scriptureRefs: refs,
      seasons: seasons.isEmpty ? const [LiturgicalSeason.ordinary] : seasons,
      seasonExclusive: (json['seasonExclusive'] as bool?) ?? false,
      hasAlleluia: (json['hasAlleluia'] as bool?) ?? false,
      isMarian: (json['isMarian'] as bool?) ?? false,
      slotScores: slotMap,
      themes: ((json['themes'] as List<dynamic>?) ?? const [])
          .map((e) => e.toString())
          .toList(growable: false),
      mood: SongMood.fromCode((json['mood'] as String?) ?? 'warm'),
      singability:
          Singability.fromCode((json['singability'] as String?) ?? 'medium'),
      semanticSummary: (json['semanticSummary'] as String?) ?? '',
    );
  }

  Map<String, dynamic> toJson() => {
        'bookId': bookId.code,
        'songNo': songNo,
        'title': title,
        if (subtitle != null) 'subtitle': subtitle,
        if (composer != null) 'composer': composer,
        if (bookCategory != null) 'bookCategory': bookCategory,
        if (pdfPageStart != null) 'pdfPageStart': pdfPageStart,
        if (pdfPageEnd != null) 'pdfPageEnd': pdfPageEnd,
        if (keySignature != null) 'keySignature': keySignature,
        'scriptureRefs': scriptureRefs.map((e) => e.toJson()).toList(),
        'seasons': seasons.map((e) => e.code).toList(),
        'seasonExclusive': seasonExclusive,
        'hasAlleluia': hasAlleluia,
        'isMarian': isMarian,
        'slotScores': {
          for (final entry in slotScores.entries) entry.key.code: entry.value,
        },
        'themes': themes,
        'mood': mood.code,
        'singability': singability.code,
        if (semanticSummary.isNotEmpty) 'semanticSummary': semanticSummary,
      };
}

/// Individual Mass Ordinary (장미사곡, 1~79 in 나주노 or 미사곡 in 가톨릭 성가) piece.
class MassOrdinaryItem {
  const MassOrdinaryItem({
    required this.bookId,
    required this.songNo,
    required this.composer,
    required this.title,
    required this.partType,
    this.seasonVariant,
  });

  final HymnBookId bookId;
  final int songNo;
  final String composer;
  final String title;

  /// Normalized part type: 'kyrie', 'gloria', 'gospel_acclamation',
  /// 'intercession', 'sanctus', 'memorial_acclamation', 'amen',
  /// 'lords_prayer', 'doxology', 'peace', 'agnus_dei', 'other'.
  final String partType;

  /// Optional season variant (e.g. 'lent', 'easter', 'ordinary' for 황영삼).
  final LiturgicalSeason? seasonVariant;

  factory MassOrdinaryItem.fromJson(Map<String, dynamic> json) {
    final variantRaw = json['seasonVariant'] as String?;
    return MassOrdinaryItem(
      bookId: HymnBookId.fromCode((json['bookId'] as String?) ?? 'najuno'),
      songNo: (json['songNo'] as num).toInt(),
      composer: json['composer'] as String,
      title: json['title'] as String,
      partType: (json['partType'] as String?) ?? 'other',
      seasonVariant:
          variantRaw != null ? LiturgicalSeason.fromCode(variantRaw) : null,
    );
  }

  Map<String, dynamic> toJson() => {
        'bookId': bookId.code,
        'songNo': songNo,
        'composer': composer,
        'title': title,
        'partType': partType,
        if (seasonVariant != null) 'seasonVariant': seasonVariant!.code,
      };
}

/// Grouped Mass Ordinary set by composer (e.g. 황영삼 장미사곡 48~63).
class MassOrdinarySet {
  const MassOrdinarySet({
    required this.bookId,
    required this.composer,
    required this.items,
  });

  final HymnBookId bookId;
  final String composer;
  final List<MassOrdinaryItem> items;

  int get startNo =>
      items.map((e) => e.songNo).reduce((a, b) => a < b ? a : b);
  int get endNo =>
      items.map((e) => e.songNo).reduce((a, b) => a > b ? a : b);

  bool get hasLentAcclamation => items.any(
        (e) =>
            e.partType == 'gospel_acclamation' &&
            e.seasonVariant == LiturgicalSeason.lent,
      );

  bool get hasSeasonalMemorial => items.any(
        (e) => e.partType == 'memorial_acclamation' && e.seasonVariant != null,
      );
}
