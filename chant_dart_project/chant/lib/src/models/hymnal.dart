/// Core liturgical enums and value objects shared across all hymn books.
library;

/// Supported hymn books. Designed from the start for multi-hymnal cross-selection.
enum HymnBookId {
  /// 『나는 주님께 노래하리라』 (가톨릭 청년성서모임 찬양책, 1~697)
  najuno('najuno', '나는 주님께 노래하리라', '나주노'),

  /// 『가톨릭 성가』 (한국천주교주교회의 수정 보완판, 1~529)
  catholicHymnal('catholic_hymnal', '가톨릭 성가', '가톨릭성가');

  const HymnBookId(this.code, this.displayName, this.shortName);

  final String code;
  final String displayName;
  final String shortName;

  static HymnBookId fromCode(String code) {
    return HymnBookId.values.firstWhere(
      (e) => e.code == code || e.name == code,
      orElse: () => HymnBookId.najuno,
    );
  }
}

/// Four primary liturgical hymn positions in a Sunday Mass.
enum MassSlot {
  entrance('entrance', '입당', '입당 성가'),
  offertory('offertory', '봉헌', '봉헌 성가'),
  communion('communion', '성체', '성체 성가'),
  recessional('recessional', '파견', '파견 성가');

  const MassSlot(this.code, this.shortLabel, this.fullLabel);

  final String code;
  final String shortLabel;
  final String fullLabel;

  static MassSlot fromCode(String code) {
    return MassSlot.values.firstWhere(
      (e) => e.code == code || e.name == code || e.shortLabel == code,
      orElse: () => throw ArgumentError('Unknown MassSlot: $code'),
    );
  }
}

/// Roman Catholic liturgical seasons.
enum LiturgicalSeason {
  advent('advent', '대림 시기'),
  christmas('christmas', '성탄 시기'),
  lent('lent', '사순 시기'),
  easter('easter', '부활 시기'),
  ordinary('ordinary', '연중 시기');

  const LiturgicalSeason(this.code, this.koreanName);

  final String code;
  final String koreanName;

  static LiturgicalSeason fromCode(String code) {
    return LiturgicalSeason.values.firstWhere(
      (e) => e.code == code || e.name == code,
      orElse: () => LiturgicalSeason.ordinary,
    );
  }
}

/// 3-year Roman Catholic Sunday Lectionary cycle (가해 · 나해 · 다해).
enum LectionaryCycle {
  yearA('A', '가해'),
  yearB('B', '나해'),
  yearC('C', '다해');

  const LectionaryCycle(this.code, this.koreanName);

  final String code;
  final String koreanName;

  static LectionaryCycle fromCode(String code) {
    return LectionaryCycle.values.firstWhere(
      (e) =>
          e.code.toUpperCase() == code.toUpperCase() ||
          e.koreanName == code ||
          e.name == code,
      orElse: () => LectionaryCycle.yearA,
    );
  }

  /// Liturgical year begins on the 1st Sunday of Advent (Sunday on or after Nov 27).
  static int liturgicalYearForDate(DateTime date) {
    final nov27 = DateTime(date.year, 11, 27);
    final offsetToSun = (DateTime.sunday - nov27.weekday) % 7;
    final advent1 = DateTime(date.year, 11, 27 + offsetToSun);
    final dayOnly = DateTime(date.year, date.month, date.day);
    return !dayOnly.isBefore(advent1) ? date.year + 1 : date.year;
  }

  /// Computes the 3-year Sunday Lectionary cycle for [date].
  /// - liturgicalYear % 3 == 1 -> 가해 (Year A, e.g. 2023, 2026)
  /// - liturgicalYear % 3 == 2 -> 나해 (Year B, e.g. 2024, 2027)
  /// - liturgicalYear % 3 == 0 -> 다해 (Year C, e.g. 2025, 2028)
  static LectionaryCycle forDate(DateTime date) {
    return switch (liturgicalYearForDate(date) % 3) {
      1 => LectionaryCycle.yearA,
      2 => LectionaryCycle.yearB,
      _ => LectionaryCycle.yearC,
    };
  }
}

/// Liturgical celebration rank (전례 등급: 대축일 · 축일 · 주일 · 기념일 · 평일).
enum LiturgicalRank {
  solemnity('solemnity', '대축일'),
  feast('feast', '축일'),
  sunday('sunday', '주일'),
  memorial('memorial', '기념일'),
  weekday('weekday', '평일');

  const LiturgicalRank(this.code, this.koreanName);

  final String code;
  final String koreanName;

  static LiturgicalRank fromCode(String code) {
    return LiturgicalRank.values.firstWhere(
      (e) => e.code == code || e.name == code || e.koreanName == code,
      orElse: () => LiturgicalRank.sunday,
    );
  }
}

/// Liturgical vestment colors.
enum LiturgicalColor {
  white('white', '백', '백색'),
  red('red', '홍', '홍색'),
  green('green', '녹', '녹색'),
  violet('violet', '자', '자색'),
  rose('rose', '장미', '장미색');

  const LiturgicalColor(this.code, this.shortKorean, this.koreanName);

  final String code;
  final String shortKorean;
  final String koreanName;

  static LiturgicalColor fromKoreanTag(String raw) {
    final cleaned = raw.replaceAll('[', '').replaceAll(']', '').trim();
    return switch (cleaned) {
      '백' || '백색' => LiturgicalColor.white,
      '홍' || '적' || '홍색' => LiturgicalColor.red,
      '녹' || '녹색' => LiturgicalColor.green,
      '자' || '보라' || '자색' => LiturgicalColor.violet,
      '장미' || '장미색' => LiturgicalColor.rose,
      _ => LiturgicalColor.green,
    };
  }
}

/// Musical/liturgical mood of a hymn.
enum SongMood {
  joyful('joyful', '기쁨·환호'),
  solemn('solemn', '장엄·다짐'),
  meditative('meditative', '묵상·평화'),
  penitential('penitential', '참회·애절'),
  warm('warm', '위로·친교');

  const SongMood(this.code, this.koreanName);

  final String code;
  final String koreanName;

  static SongMood fromCode(String code) {
    return SongMood.values.firstWhere(
      (e) => e.code == code || e.name == code,
      orElse: () => SongMood.warm,
    );
  }
}

/// Congregation singability level.
enum Singability {
  easy('easy', '쉬움'),
  medium('medium', '보통'),
  hard('hard', '성가대 권장');

  const Singability(this.code, this.koreanName);

  final String code;
  final String koreanName;

  static Singability fromCode(String code) {
    return Singability.values.firstWhere(
      (e) => e.code == code || e.name == code,
      orElse: () => Singability.medium,
    );
  }
}

/// Normalized Korean Catholic Bible reference (e.g., 마태 28,16-20 or 시편 23).
class ScriptureRef {
  const ScriptureRef({
    required this.book,
    required this.chapter,
    this.verseStart,
    this.verseEnd,
    this.raw = '',
  });

  /// Canonical Korean book name (e.g., '마태오복음', '시편', '이사야서').
  final String book;
  final int chapter;
  final int? verseStart;
  final int? verseEnd;
  final String raw;

  /// Returns true if two references refer to the same book and chapter.
  bool sameChapter(ScriptureRef other) =>
      book == other.book && chapter == other.chapter;

  /// Returns true if verse ranges overlap (or either side is chapter-wide).
  bool overlaps(ScriptureRef other) {
    if (!sameChapter(other)) return false;
    if (verseStart == null || other.verseStart == null) return true;
    final aStart = verseStart!;
    final aEnd = verseEnd ?? aStart;
    final bStart = other.verseStart!;
    final bEnd = other.verseEnd ?? bStart;
    return aStart <= bEnd && bStart <= aEnd;
  }

  String get display {
    if (raw.isNotEmpty) return raw;
    if (verseStart == null) return '$book $chapter';
    if (verseEnd == null || verseEnd == verseStart) {
      return '$book $chapter,$verseStart';
    }
    return '$book $chapter,$verseStart-$verseEnd';
  }

  factory ScriptureRef.fromJson(Map<String, dynamic> json) {
    return ScriptureRef(
      book: json['book'] as String,
      chapter: json['chapter'] as int,
      verseStart: json['verseStart'] as int?,
      verseEnd: json['verseEnd'] as int?,
      raw: (json['raw'] as String?) ?? '',
    );
  }

  Map<String, dynamic> toJson() => {
        'book': book,
        'chapter': chapter,
        if (verseStart != null) 'verseStart': verseStart,
        if (verseEnd != null) 'verseEnd': verseEnd,
        if (raw.isNotEmpty) 'raw': raw,
      };

  @override
  String toString() => display;
}
