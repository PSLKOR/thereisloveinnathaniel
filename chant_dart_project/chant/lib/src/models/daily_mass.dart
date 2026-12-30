import 'hymnal.dart';

/// A single scripture/liturgical section from CBCK Daily Mass (매일미사).
class ReadingSection {
  const ReadingSection({
    required this.slotName,
    this.heading = '',
    this.citation = '',
    this.scriptureRefs = const [],
    this.body = '',
  });

  /// e.g. '입당송', '제1독서', '화답송', '제2독서', '복음', '영성체송'
  final String slotName;
  final String heading;
  final String citation;
  final List<ScriptureRef> scriptureRefs;
  final String body;

  factory ReadingSection.fromJson(Map<String, dynamic> json) {
    final rawRefs = (json['scriptureRefs'] as List<dynamic>?) ?? const [];
    return ReadingSection(
      slotName: (json['slotName'] as String?) ?? '',
      heading: (json['heading'] as String?) ?? '',
      citation: (json['citation'] as String?) ?? '',
      scriptureRefs: rawRefs
          .map((e) => ScriptureRef.fromJson(e as Map<String, dynamic>))
          .toList(growable: false),
      body: (json['body'] as String?) ?? '',
    );
  }

  Map<String, dynamic> toJson() => {
        'slotName': slotName,
        if (heading.isNotEmpty) 'heading': heading,
        if (citation.isNotEmpty) 'citation': citation,
        if (scriptureRefs.isNotEmpty)
          'scriptureRefs': scriptureRefs.map((e) => e.toJson()).toList(),
        if (body.isNotEmpty) 'body': body,
      };
}

/// Parsed CBCK Daily Mass (매일미사) for a specific liturgical day.
class DailyMass {
  const DailyMass({
    required this.date,
    required this.liturgicalTitle,
    required this.season,
    required this.color,
    this.rank = LiturgicalRank.sunday,
    this.subtitle = '',
    this.isSolemnity = false,
    this.entranceAntiphon = const ReadingSection(slotName: '입당송'),
    this.collectPrayer = '',
    this.firstReading = const ReadingSection(slotName: '제1독서'),
    this.responsorialPsalm = const ReadingSection(slotName: '화답송'),
    this.secondReading,
    this.gospelAcclamation = const ReadingSection(slotName: '복음 환호송'),
    this.gospel = const ReadingSection(slotName: '복음'),
    this.prayerOverOfferings = '',
    this.communionAntiphon = const ReadingSection(slotName: '영성체송'),
    this.prayerAfterCommunion = '',
    this.reflection = '',
    this.extractedThemes = const [],
  });

  final DateTime date;
  final String liturgicalTitle;
  final LiturgicalSeason season;
  final LiturgicalColor color;
  final LiturgicalRank rank;
  final String subtitle;
  final bool isSolemnity;

  bool get isFeast => rank == LiturgicalRank.feast;
  bool get isSolemnityOrFeast =>
      isSolemnity ||
      rank == LiturgicalRank.solemnity ||
      rank == LiturgicalRank.feast;

  /// 3-year Sunday Lectionary cycle (가해 / 나해 / 다해).
  LectionaryCycle get cycle => LectionaryCycle.forDate(date);

  /// Liturgical year number (starts on 1st Sunday of Advent).
  int get liturgicalYear => LectionaryCycle.liturgicalYearForDate(date);

  final ReadingSection entranceAntiphon;
  final String collectPrayer;
  final ReadingSection firstReading;
  final ReadingSection responsorialPsalm;
  final ReadingSection? secondReading;
  final ReadingSection gospelAcclamation;
  final ReadingSection gospel;
  final String prayerOverOfferings;
  final ReadingSection communionAntiphon;
  final String prayerAfterCommunion;
  final String reflection;
  final List<String> extractedThemes;

  /// True on Gaudete Sunday (대림 제3주일) or Laetare Sunday (사순 제4주일).
  bool get isRoseSunday =>
      color == LiturgicalColor.rose ||
      liturgicalTitle.contains('대림 제3주일') ||
      liturgicalTitle.contains('사순 제4주일');

  /// True on Marian feasts/solemnities (천주의 성모, 성모 승천, 원죄 없이 잉태 등).
  bool get isMarianFeast =>
      liturgicalTitle.contains('성모') || liturgicalTitle.contains('마리아');

  /// True during May (성모 성월), October (묵주기도 성월), or Marian feasts.
  bool get isMarianContext =>
      date.month == 5 ||
      date.month == 10 ||
      isMarianFeast;

  /// True if Gloria (대영광송) is omitted (Advent/Lent Sundays except solemnities/feasts).
  bool get omitsGloria =>
      (season == LiturgicalSeason.advent || season == LiturgicalSeason.lent) &&
      !isSolemnityOrFeast;

  /// True if Alleluia is forbidden (Lent).
  bool get forbidsAlleluia => season == LiturgicalSeason.lent;

  /// All scripture references across the entire Mass.
  List<ScriptureRef> get allScriptureRefs => [
        ...entranceAntiphon.scriptureRefs,
        ...firstReading.scriptureRefs,
        ...responsorialPsalm.scriptureRefs,
        if (secondReading != null) ...secondReading!.scriptureRefs,
        ...gospelAcclamation.scriptureRefs,
        ...gospel.scriptureRefs,
        ...communionAntiphon.scriptureRefs,
      ];

  /// Full combined liturgical text used for keyword/theme extraction.
  String get combinedText => [
        liturgicalTitle,
        subtitle,
        entranceAntiphon.body,
        collectPrayer,
        firstReading.heading,
        firstReading.body,
        responsorialPsalm.body,
        secondReading?.heading ?? '',
        secondReading?.body ?? '',
        gospel.heading,
        gospel.body,
        prayerOverOfferings,
        communionAntiphon.body,
        prayerAfterCommunion,
        reflection,
      ].where((s) => s.isNotEmpty).join('\n');

  String get formattedDate {
    final y = date.year.toString().padLeft(4, '0');
    final m = date.month.toString().padLeft(2, '0');
    final d = date.day.toString().padLeft(2, '0');
    return '$y-$m-$d';
  }

  factory DailyMass.fromJson(Map<String, dynamic> json) {
    ReadingSection parseSection(String key, String fallbackSlot) {
      final raw = json[key] as Map<String, dynamic>?;
      if (raw == null) return ReadingSection(slotName: fallbackSlot);
      return ReadingSection.fromJson(raw);
    }

    final rawSecond = json['secondReading'] as Map<String, dynamic>?;
    final rank = LiturgicalRank.fromCode(
      (json['rank'] as String?) ?? 'sunday',
    );
    return DailyMass(
      date: DateTime.parse(json['date'] as String),
      liturgicalTitle: (json['liturgicalTitle'] as String?) ?? '주일 미사',
      season: LiturgicalSeason.fromCode(
        (json['season'] as String?) ?? 'ordinary',
      ),
      color: LiturgicalColor.values.firstWhere(
        (c) => c.code == json['color'] || c.name == json['color'],
        orElse: () => LiturgicalColor.green,
      ),
      rank: rank,
      subtitle: (json['subtitle'] as String?) ?? '',
      isSolemnity:
          (json['isSolemnity'] as bool?) ?? (rank == LiturgicalRank.solemnity),
      entranceAntiphon: parseSection('entranceAntiphon', '입당송'),
      collectPrayer: (json['collectPrayer'] as String?) ?? '',
      firstReading: parseSection('firstReading', '제1독서'),
      responsorialPsalm: parseSection('responsorialPsalm', '화답송'),
      secondReading:
          rawSecond != null ? ReadingSection.fromJson(rawSecond) : null,
      gospelAcclamation: parseSection('gospelAcclamation', '복음 환호송'),
      gospel: parseSection('gospel', '복음'),
      prayerOverOfferings: (json['prayerOverOfferings'] as String?) ?? '',
      communionAntiphon: parseSection('communionAntiphon', '영성체송'),
      prayerAfterCommunion: (json['prayerAfterCommunion'] as String?) ?? '',
      reflection: (json['reflection'] as String?) ?? '',
      extractedThemes: ((json['extractedThemes'] as List<dynamic>?) ?? const [])
          .map((e) => e.toString())
          .toList(growable: false),
    );
  }

  Map<String, dynamic> toJson({bool includeReflection = false}) => {
        'date': formattedDate,
        'liturgicalTitle': liturgicalTitle,
        'season': season.code,
        'color': color.code,
        'rank': rank.code,
        if (subtitle.isNotEmpty) 'subtitle': subtitle,
        if (isSolemnity) 'isSolemnity': true,
        if (entranceAntiphon.citation.isNotEmpty ||
            entranceAntiphon.body.isNotEmpty)
          'entranceAntiphon': entranceAntiphon.toJson(),
        if (collectPrayer.isNotEmpty) 'collectPrayer': collectPrayer,
        if (firstReading.citation.isNotEmpty || firstReading.body.isNotEmpty)
          'firstReading': firstReading.toJson(),
        if (responsorialPsalm.citation.isNotEmpty ||
            responsorialPsalm.body.isNotEmpty)
          'responsorialPsalm': responsorialPsalm.toJson(),
        if (secondReading != null &&
            (secondReading!.citation.isNotEmpty ||
                secondReading!.body.isNotEmpty))
          'secondReading': secondReading!.toJson(),
        if (gospelAcclamation.citation.isNotEmpty ||
            gospelAcclamation.body.isNotEmpty)
          'gospelAcclamation': gospelAcclamation.toJson(),
        if (gospel.citation.isNotEmpty || gospel.body.isNotEmpty)
          'gospel': gospel.toJson(),
        if (prayerOverOfferings.isNotEmpty)
          'prayerOverOfferings': prayerOverOfferings,
        if (communionAntiphon.citation.isNotEmpty ||
            communionAntiphon.body.isNotEmpty)
          'communionAntiphon': communionAntiphon.toJson(),
        if (prayerAfterCommunion.isNotEmpty)
          'prayerAfterCommunion': prayerAfterCommunion,
        if (includeReflection && reflection.isNotEmpty)
          'reflection': reflection,
        if (extractedThemes.isNotEmpty) 'extractedThemes': extractedThemes,
      };
}
