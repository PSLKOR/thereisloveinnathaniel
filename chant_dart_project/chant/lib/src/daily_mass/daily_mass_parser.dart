import 'package:html/parser.dart' as html_parser;

import '../models/daily_mass.dart';
import '../models/hymnal.dart';
import 'scripture_parser.dart';

/// Parses CBCK Daily Mass (`https://missa.cbck.or.kr/DailyMissa/YYYYMMDD`) HTML
/// into a structured [DailyMass] object, and extracts liturgical themes.
class DailyMassParser {
  DailyMassParser._();

  /// Keyword dictionary for extracting liturgical themes from Daily Mass texts.
  static const Map<String, List<String>> themeKeywords = {
    '기다림': ['기다리', '오신다', '오시어', '오시는', '대림', '길을 닦', '길을 마련', '깨어'],
    '회개': ['회개', '죄', '용서', '돌아오', '참회', '사순', '광야', '재의'],
    '구원': ['구원', '구세주', '해방', '자유', '속량', '건져'],
    '빛': ['빛', '어둠', '비추', '별빛', '별을', '별이', '별처럼', '새벽', '동트'],
    '평화': ['평화', '샬롬', '화해', '안식', '위로'],
    '기쁨': ['기쁨', '기뻐', '즐거', '환호', '찬미', '찬양', '알렐루야', '축제'],
    '사랑': ['사랑', '자비', '자애', '은총', '긍휼', '계명'],
    '목자': ['목자', '양 떼', '양떼', '양들', '양을', '양은', '양의', '어린양', '풀밭', '이끄시'],
    '생명의 빵': ['생명의 빵', '성체', '양식', '살과 피', '하늘에서 내린 빵', '만나를', '포도나무', '먹을 것'],
    '부활': ['부활', '빈 무덤', '살아나', '영원한 생명', '승리', '파스카'],
    '십자가': ['십자가', '수난', '고난', '죽음', '가시관', '골고타', '어린양'],
    '성령': ['성령', '바람', '불꽃', '위로자', '새롭게', '세례'],
    '파견': ['세상', '전하여', '전하리', '전하고', '전하는', '복음을 전', '가서', '증언', '제자', '선교', '소금', '복음'],
    '봉헌': ['봉헌', '제물', '예물', '바치', '바쳐', '헌신', '순명', '뜻대로'],
    '믿음': ['믿음', '신뢰', '반석', '두려워하지', '의지', '따르라'],
    '성모': ['마리아', '성모', '어머니', '마니피캇', '아베'],
    '성탄': ['탄생', '아기 예수', '베들레헴', '구유', '임마누엘', '성탄'],
    '감사': ['감사', '찬송', '은혜', '축복'],
    '일치': ['하나 되', '하나되', '한 몸', '일치', '머물', '함께', '공동체', '형제'],
    '희망': ['희망', '소망', '약속', '새 하늘', '새 땅'],
  };

  /// Parses raw HTML from `missa.cbck.or.kr/DailyMissa/YYYYMMDD`.
  static DailyMass parseCbckHtml(String htmlContent, {DateTime? fallbackDate}) {
    final doc = html_parser.parse(htmlContent);

    // 1. Parse date from meta or #missa-date
    final date = _parseDate(
          doc.querySelector('meta[name="title"]')?.attributes['content'] ?? '',
          doc.querySelector('#missa-date')?.text ?? '',
        ) ??
        fallbackDate ??
        DateTime.now();

    // 2. Parse title, color, subtitle
    final titleEl = doc.querySelector('#missa_title');
    final rawTitleText = _clean(titleEl?.text ?? '');
    final metaTitle =
        doc.querySelector('meta[name="title"]')?.attributes['content'] ?? '';

    final colorMatch = RegExp(r'\[(백|홍|적|녹|자|보라|장미)\]').firstMatch(
      rawTitleText.isNotEmpty ? rawTitleText : metaTitle,
    );
    final color = colorMatch != null
        ? LiturgicalColor.fromKoreanTag(colorMatch.group(1)!)
        : LiturgicalColor.green;

    final subtitle = _clean(titleEl?.querySelector('sub')?.text ?? '');
    var liturgicalTitle = rawTitleText
        .replaceAll(RegExp(r'\[(백|홍|적|녹|자|보라|장미)\]'), '')
        .replaceAll(subtitle, '')
        .trim();
    if (liturgicalTitle.isEmpty && metaTitle.isNotEmpty) {
      liturgicalTitle = metaTitle
          .replaceFirst(RegExp(r'^\d{4}\.\d{2}\.\d{2}\s*'), '')
          .replaceAll(RegExp(r'\[(백|홍|적|녹|자|보라|장미)\]'), '')
          .trim();
    }

    final season = inferSeason(liturgicalTitle, color, date: date);
    final rank = inferRank(liturgicalTitle);
    final isSolemnity = rank == LiturgicalRank.solemnity;

    // 3. Parse each .bottompadding-sm liturgical section
    ReadingSection entranceAntiphon = const ReadingSection(slotName: '입당송');
    var collectPrayer = '';
    ReadingSection firstReading = const ReadingSection(slotName: '제1독서');
    ReadingSection responsorialPsalm = const ReadingSection(slotName: '화답송');
    ReadingSection? secondReading;
    ReadingSection gospelAcclamation = const ReadingSection(slotName: '복음 환호송');
    ReadingSection gospel = const ReadingSection(slotName: '복음');
    var prayerOverOfferings = '';
    ReadingSection communionAntiphon = const ReadingSection(slotName: '영성체송');
    var prayerAfterCommunion = '';
    var reflection = '';

    final blocks = doc.querySelectorAll('#missa-print > div .bottompadding-sm, #missa-print .bottompadding-sm');
    final seenSections = <String>{};

    for (final block in blocks) {
      final titleBlock = block.querySelector('.title-block');
      if (titleBlock == null) continue;
      final h4 = titleBlock.querySelector('h4');
      if (h4 == null) continue;

      final floatRight = _clean(h4.querySelector('.float-right')?.text ?? '');
      final fullH4 = _clean(h4.text);
      final sectionName = floatRight.isNotEmpty
          ? fullH4.replaceFirst(floatRight, '').trim()
          : fullH4;

      if (sectionName.isEmpty || seenSections.contains(sectionName)) continue;
      seenSections.add(sectionName);

      // Optional <subtitle> right under h4
      final headingSpan = titleBlock
          .children
          .where((el) => el.localName == 'span')
          .map((el) => _clean(el.text))
          .join(' ')
          .replaceAll('<', '')
          .replaceAll('>', '')
          .trim();

      // Reading book/citation row (e.g. "▥ 이사야서의 말씀입니다. 40,1-5.9-11")
      var bookIntro = '';
      var chapterVerse = floatRight;
      final h5 = block.querySelector('h5');
      if (h5 != null) {
        final h5Text = _clean(h5.text);
        if (h5Text.isNotEmpty) {
          chapterVerse = h5Text;
          final parentText = _clean(h5.parent?.text ?? '');
          bookIntro = parentText.replaceFirst(h5Text, '').trim();
        }
      }

      final bodyEl = block.querySelector('.tjustify');
      final body = _clean(bodyEl?.text ?? '');

      final refs = <ScriptureRef>[];
      if (bookIntro.isNotEmpty && chapterVerse.isNotEmpty) {
        refs.addAll(ScriptureParser.parseWithBook(bookIntro, chapterVerse));
      } else if (chapterVerse.isNotEmpty) {
        refs.addAll(ScriptureParser.parseInline(chapterVerse));
      }

      final citationDisplay = bookIntro.isNotEmpty
          ? '$bookIntro $chapterVerse'.trim()
          : chapterVerse;

      final section = ReadingSection(
        slotName: sectionName,
        heading: headingSpan,
        citation: citationDisplay,
        scriptureRefs: refs,
        body: body,
      );

      switch (sectionName) {
        case '입당송':
          entranceAntiphon = section;
        case '본기도':
          collectPrayer = body;
        case '제1독서':
          firstReading = section;
        case '화답송':
          responsorialPsalm = section;
        case '제2독서':
          secondReading = section;
        case '복음 환호송':
          gospelAcclamation = section;
        case '복음':
          gospel = section;
        case '예물 기도':
          prayerOverOfferings = body;
        case '영성체송':
          communionAntiphon = section;
        case '영성체 후 기도':
          prayerAfterCommunion = body;
        case '오늘의 묵상':
          reflection = body;
      }
    }

    final draft = DailyMass(
      date: date,
      liturgicalTitle:
          liturgicalTitle.isEmpty ? '주일 미사' : liturgicalTitle,
      season: season,
      color: color,
      rank: rank,
      subtitle: subtitle,
      isSolemnity: isSolemnity,
      entranceAntiphon: entranceAntiphon,
      collectPrayer: collectPrayer,
      firstReading: firstReading,
      responsorialPsalm: responsorialPsalm,
      secondReading: secondReading,
      gospelAcclamation: gospelAcclamation,
      gospel: gospel,
      prayerOverOfferings: prayerOverOfferings,
      communionAntiphon: communionAntiphon,
      prayerAfterCommunion: prayerAfterCommunion,
      reflection: reflection,
    );

    final themes = extractThemes(draft.combinedText, season: season);
    return DailyMass(
      date: draft.date,
      liturgicalTitle: draft.liturgicalTitle,
      season: draft.season,
      color: draft.color,
      rank: draft.rank,
      subtitle: draft.subtitle,
      isSolemnity: draft.isSolemnity,
      entranceAntiphon: draft.entranceAntiphon,
      collectPrayer: draft.collectPrayer,
      firstReading: draft.firstReading,
      responsorialPsalm: draft.responsorialPsalm,
      secondReading: draft.secondReading,
      gospelAcclamation: draft.gospelAcclamation,
      gospel: draft.gospel,
      prayerOverOfferings: draft.prayerOverOfferings,
      communionAntiphon: draft.communionAntiphon,
      prayerAfterCommunion: draft.prayerAfterCommunion,
      reflection: draft.reflection,
      extractedThemes: themes,
    );
  }

  /// Infers liturgical rank (대축일 / 축일 / 주일 / 기념일 / 평일) from title.
  static LiturgicalRank inferRank(String liturgicalTitle) {
    if (RegExp(r'(월|화|수|목|금|토)요일').hasMatch(liturgicalTitle)) {
      return LiturgicalRank.weekday;
    }
    if (liturgicalTitle.contains('대축일')) return LiturgicalRank.solemnity;
    if (liturgicalTitle.contains('축일')) return LiturgicalRank.feast;
    if (liturgicalTitle.contains('기념일')) return LiturgicalRank.memorial;
    if (liturgicalTitle.contains('주일')) return LiturgicalRank.sunday;
    return LiturgicalRank.weekday;
  }

  /// Normalizes a Korean liturgical day title to a canonical key matching
  /// parish archive records across years (e.g. '대림 제2주일', '부활 제4주일',
  /// '연중 제18주일', '그리스도왕 대축일').
  static String canonicalLiturgicalKey(String rawTitle) {
    final t = rawTitle.replaceAll(RegExp(r'\s+'), ' ').trim();
    if (t.isEmpty) return '';
    if (t.contains('대림')) {
      final m = RegExp(r'대림\s*제?\s*(\d)\s*주일').firstMatch(t);
      if (m != null) return '대림 제${m.group(1)}주일';
    }
    if (t.contains('성탄')) return '주님 성탄 대축일';
    if (t.contains('성가정')) return '성가정 축일';
    if (t.contains('천주의 성모')) return '천주의 성모 마리아 대축일';
    if (t.contains('공현')) return '주님 공현 대축일';
    if (t.contains('주님 세례') || (t.contains('세례') && !t.contains('요한'))) {
      return '주님 세례 축일';
    }
    if (t.contains('성지') || t.contains('주님 수난')) return '주님 수난 성지 주일';
    if (t.contains('사순')) {
      final m = RegExp(r'사순\s*제?\s*(\d)\s*주일').firstMatch(t);
      if (m != null) return '사순 제${m.group(1)}주일';
    }
    if (t.contains('부활 대축일') ||
        t.contains('예수 부활') ||
        t.contains('주님 부활')) {
      return '주님 부활 대축일';
    }
    if (t.contains('자비 주일') || t.contains('부활 제2주일')) {
      return '부활 제2주일';
    }
    if (t.contains('부활')) {
      final m = RegExp(r'부활\s*제?\s*(\d)\s*주일').firstMatch(t);
      if (m != null) return '부활 제${m.group(1)}주일';
    }
    if (t.contains('승천') && t.contains('성모')) return '성모 승천 대축일';
    if (t.contains('승천')) return '주님 승천 대축일';
    if (t.contains('성령')) return '성령 강림 대축일';
    if (t.contains('삼위일체')) return '지극히 거룩하신 삼위일체 대축일';
    if (t.contains('성체 성혈') || t.contains('성체성혈')) {
      return '그리스도의 성체 성혈 대축일';
    }
    if (t.contains('그리스도왕') || t.contains('그리스도 왕')) {
      return '그리스도왕 대축일';
    }
    if (t.contains('김대건') && t.contains('정하상')) {
      return '성 김대건 안드레아와 동료 순교자들 대축일';
    }
    if (t.contains('김대건')) return '성 김대건 안드레아 사제 순교자 대축일';
    if (t.contains('베드로') && t.contains('바오로')) {
      return '성 베드로와 성 바오로 사도 대축일';
    }
    if (t.contains('모든 성인')) return '모든 성인 대축일';
    if (t.contains('위령')) return '위령의 날';
    if (t.contains('봉헌 축일')) return '주님 봉헌 축일';
    if (t.contains('십자가 현양')) return '성 십자가 현양 축일';
    if (t.contains('변모')) return '주님의 거룩한 변모 축일';
    if (t.contains('라테라노') || t.contains('라테리노')) {
      return '라테라노 대성전 봉헌 축일';
    }
    if (t.contains('민족의 화해')) return '민족의 화해와 일치를 위한 기도의 날';
    if (t.contains('전교') && !t.contains('연중')) return '전교 주일';
    if (t.contains('하느님의 말씀') && !t.contains('연중')) return '연중 제3주일';
    final ord = RegExp(r'연중\s*제?\s*(\d{1,2})\s*주일').firstMatch(t);
    if (ord != null) return '연중 제${ord.group(1)}주일';
    return t.replaceAll(RegExp(r'\([^)]*\)'), '').trim();
  }

  /// Extracts keyword themes strictly from [text] (without seasonal baselines),
  /// used for matching 입당송, 영성체송, 제1독서, and 복음 independently.
  static List<String> extractThemesFromText(String text, {int maxThemes = 6}) {
    if (text.trim().isEmpty) return const [];
    final scores = <String, int>{};
    for (final entry in themeKeywords.entries) {
      var hits = 0;
      for (final kw in entry.value) {
        hits += RegExp(RegExp.escape(kw)).allMatches(text).length;
      }
      if (hits > 0) {
        scores[entry.key] = hits;
      }
    }
    final sorted = scores.entries.toList()
      ..sort((a, b) => b.value.compareTo(a.value));
    return sorted.take(maxThemes).map((e) => e.key).toList(growable: false);
  }

  /// Infers liturgical season from Korean liturgical title, color, and optional date.
  static LiturgicalSeason inferSeason(
    String liturgicalTitle,
    LiturgicalColor color, {
    DateTime? date,
  }) {
    if (liturgicalTitle.contains('대림')) return LiturgicalSeason.advent;
    if (liturgicalTitle.contains('성탄') ||
        liturgicalTitle.contains('주님 공현') ||
        liturgicalTitle.contains('성가정') ||
        liturgicalTitle.contains('천주의 성모') ||
        liturgicalTitle.contains('주님 세례')) {
      return LiturgicalSeason.christmas;
    }
    if (liturgicalTitle.contains('사순') ||
        liturgicalTitle.contains('재의 수요일') ||
        liturgicalTitle.contains('성지 주일') ||
        liturgicalTitle.contains('성주간') ||
        liturgicalTitle.contains('주님 수난')) {
      return LiturgicalSeason.lent;
    }
    if (liturgicalTitle.contains('성모 승천')) {
      return LiturgicalSeason.ordinary;
    }
    if (liturgicalTitle.contains('부활') ||
        liturgicalTitle.contains('승천') ||
        liturgicalTitle.contains('성령 강림')) {
      return LiturgicalSeason.easter;
    }
    if (liturgicalTitle.contains('원죄 없이 잉태')) {
      return LiturgicalSeason.advent;
    }
    if (date != null) {
      if ((date.month == 12 && date.day >= 17 && date.day <= 24) ||
          (date.month == 12 && date.day < 25 && color == LiturgicalColor.violet)) {
        return LiturgicalSeason.advent;
      }
      if ((date.month == 12 && date.day >= 25) ||
          (date.month == 1 && date.day <= 9)) {
        return LiturgicalSeason.christmas;
      }
    }
    return LiturgicalSeason.ordinary;
  }

  /// Extracts ranked liturgical themes from Daily Mass text.
  static List<String> extractThemes(
    String text, {
    required LiturgicalSeason season,
    int maxThemes = 6,
  }) {
    final scores = <String, int>{};

    // Season baseline themes.
    switch (season) {
      case LiturgicalSeason.advent:
        scores['기다림'] = 3;
        scores['희망'] = 2;
      case LiturgicalSeason.christmas:
        scores['성탄'] = 4;
        scores['기쁨'] = 2;
        scores['빛'] = 2;
      case LiturgicalSeason.lent:
        scores['회개'] = 3;
        scores['십자가'] = 2;
      case LiturgicalSeason.easter:
        scores['부활'] = 4;
        scores['기쁨'] = 2;
      case LiturgicalSeason.ordinary:
        break;
    }

    for (final entry in themeKeywords.entries) {
      var hits = 0;
      for (final kw in entry.value) {
        hits += RegExp(RegExp.escape(kw)).allMatches(text).length;
      }
      if (hits > 0) {
        scores[entry.key] = (scores[entry.key] ?? 0) + hits;
      }
    }

    final sorted = scores.entries.toList()
      ..sort((a, b) => b.value.compareTo(a.value));
    return sorted.take(maxThemes).map((e) => e.key).toList(growable: false);
  }

  static DateTime? _parseDate(String metaTitle, String dateHeader) {
    final metaMatch = RegExp(r'(\d{4})\.(\d{2})\.(\d{2})').firstMatch(metaTitle);
    if (metaMatch != null) {
      return DateTime(
        int.parse(metaMatch.group(1)!),
        int.parse(metaMatch.group(2)!),
        int.parse(metaMatch.group(3)!),
      );
    }
    final headerMatch =
        RegExp(r'(\d{4})년\s*(\d{1,2})월\s*(\d{1,2})일').firstMatch(dateHeader);
    if (headerMatch != null) {
      return DateTime(
        int.parse(headerMatch.group(1)!),
        int.parse(headerMatch.group(2)!),
        int.parse(headerMatch.group(3)!),
      );
    }
    return null;
  }

  static String _clean(String s) =>
      s.replaceAll('\u00A0', ' ').replaceAll(RegExp(r'\s+'), ' ').trim();
}
