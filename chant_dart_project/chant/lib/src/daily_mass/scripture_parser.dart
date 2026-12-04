import '../models/hymnal.dart';

/// Parses and normalizes Korean Catholic Bible citations from both
/// 『매일미사』(missa.cbck.or.kr) and 『나는 주님께 노래하리라』 성경색인.
class ScriptureParser {
  ScriptureParser._();

  /// Maps Korean Bible book names and CBCK abbreviations to canonical names.
  static const Map<String, String> _bookAliases = {
    '창세': '창세기',
    '창세기': '창세기',
    '탈출': '탈출기',
    '탈출기': '탈출기',
    '레위': '레위기',
    '레위기': '레위기',
    '민수': '민수기',
    '민수기': '민수기',
    '신명': '신명기',
    '신명기': '신명기',
    '여호': '여호수아기',
    '여호수아': '여호수아기',
    '판관': '판관기',
    '룻': '룻기',
    '1사무': '사무엘기 상권',
    '사무엘 상': '사무엘기 상권',
    '사무엘기 상권': '사무엘기 상권',
    '사무엘상': '사무엘기 상권',
    '2사무': '사무엘기 하권',
    '사무엘 하': '사무엘기 하권',
    '사무엘기 하권': '사무엘기 하권',
    '사무엘하': '사무엘기 하권',
    '1열왕': '열왕기 상권',
    '열왕기 상권': '열왕기 상권',
    '2열왕': '열왕기 하권',
    '열왕기 하권': '열왕기 하권',
    '시편': '시편',
    '잠언': '잠언',
    '코헬': '코헬렛',
    '아가': '아가',
    '지혜': '지혜서',
    '지혜서': '지혜서',
    '집회': '집회서',
    '집회서': '집회서',
    '이사': '이사야서',
    '이사야': '이사야서',
    '이사야서': '이사야서',
    '예레': '예레미야서',
    '예레미야': '예레미야서',
    '예레미야서': '예레미야서',
    '바룩': '바룩서',
    '바룩서': '바룩서',
    '에제': '에제키엘서',
    '에제키엘': '에제키엘서',
    '에제키엘서': '에제키엘서',
    '다니': '다니엘서',
    '다니엘': '다니엘서',
    '다니엘서': '다니엘서',
    '호세': '호세아서',
    '요엘': '요엘서',
    '아모': '아모스서',
    '요나': '요나서',
    '미카': '미카서',
    '하바': '하바쿡서',
    '하바쿡': '하바쿡서',
    '하바쿡서': '하바쿡서',
    '스바': '스바니야서',
    '즈카': '즈카르야서',
    '말라': '말라키서',
    '마태': '마태오복음',
    '마태오': '마태오복음',
    '마태오복음': '마태오복음',
    '마르': '마르코복음',
    '마르코': '마르코복음',
    '마르코복음': '마르코복음',
    '루카': '루카복음',
    '루카복음': '루카복음',
    '요한': '요한복음',
    '요한복음': '요한복음',
    '사도': '사도행전',
    '사도행전': '사도행전',
    '로마': '로마서',
    '로마서': '로마서',
    '1코린': '1코린토서',
    '코린토 1서': '1코린토서',
    '1코린토서': '1코린토서',
    '1 코린토서': '1코린토서',
    '2코린': '2코린토서',
    '코린토 2서': '2코린토서',
    '2코린토서': '2코린토서',
    '2 코린토서': '2코린토서',
    '갈라': '갈라티아서',
    '갈라티아': '갈라티아서',
    '갈라티아서': '갈라티아서',
    '에페': '에페소서',
    '에페소': '에페소서',
    '에페소서': '에페소서',
    '필리': '필리피서',
    '필리피': '필리피서',
    '필리피서': '필리피서',
    '콜로': '콜로새서',
    '콜로새': '콜로새서',
    '콜로새서': '콜로새서',
    '1테살': '테살로니카서',
    '2테살': '테살로니카서',
    '테살로니카 1서': '테살로니카서',
    '테살로니카 2서': '테살로니카서',
    '테살로니카서': '테살로니카서',
    '1티모': '1티모테오서',
    '2티모': '2티모테오서',
    '히브': '히브리서',
    '히브리서': '히브리서',
    '야고': '야고보서',
    '야고보서': '야고보서',
    '1베드': '1베드로',
    '베드로 1서': '1베드로',
    '1베드로서': '1베드로',
    '베드로 2서': '2베드로',
    '2베드': '2베드로',
    '2베드로서': '2베드로',
    '1요한': '1요한',
    '요한 1서': '1요한',
    '요한1서': '1요한',
    '2요한': '2요한',
    '3요한': '3요한',
    '묵시': '요한묵시록',
    '요한 묵시록': '요한묵시록',
    '요한묵시록': '요한묵시록',
  };

  /// Normalizes any Korean Bible book label or CBCK reading intro line
  /// (e.g., "▥ 이사야서의 말씀입니다.", "✠ 마르코가 전한 거룩한 복음입니다.")
  /// to a canonical book name.
  static String? normalizeBook(String raw) {
    final cleaned = raw
        .replaceAll('▥', '')
        .replaceAll('✠', '')
        .replaceAll('사도 바오로의', '')
        .replaceAll('사도 요한의', '')
        .replaceAll('사도 베드로의', '')
        .replaceAll('거룩한 복음입니다.', '')
        .replaceAll('가 전한', '')
        .replaceAll('의 말씀입니다.', '')
        .replaceAll('말씀입니다.', '')
        .replaceAll(RegExp(r'\s+'), ' ')
        .trim();

    if (_bookAliases.containsKey(cleaned)) {
      return _bookAliases[cleaned];
    }

    // Match longest alias prefix/substring.
    final sortedKeys = _bookAliases.keys.toList()
      ..sort((a, b) => b.length.compareTo(a.length));
    for (final key in sortedKeys) {
      if (cleaned.contains(key)) {
        return _bookAliases[key];
      }
    }
    return null;
  }

  /// Parses a book name + chapter/verse expression into one or more [ScriptureRef]s.
  /// Handles Hebrew/Septuagint dual Psalm numbers like `85(84),9-14` or `117(118)`,
  /// cross-chapter spans like `1,1-2,25`, and multi-segment verses like `40,1-5.9-11`.
  static List<ScriptureRef> parseWithBook(String bookRaw, String refExpr) {
    final book = normalizeBook(bookRaw);
    if (book == null) return const [];

    final cleaned = refExpr
        .replaceAll('\u00A0', ' ')
        .replaceAll('참조', '')
        .replaceAll(RegExp(r'\(◎[^)]*\)'), '')
        .replaceAll(RegExp(r'[ㄱ-ㅎ]'), '')
        .trim();
    if (cleaned.isEmpty) return const [];

    final results = <ScriptureRef>[];

    // Special case for Psalms with dual numbering: e.g., "85(84),9-14" or "117(118)"
    final dualPsalm = RegExp(r'^(\d+)\((\d+)[상하]?\)(?:[,\s]+(.*))?$')
        .firstMatch(cleaned);
    if (book == '시편' && dualPsalm != null) {
      final ch1 = int.parse(dualPsalm.group(1)!);
      final ch2 = int.parse(dualPsalm.group(2)!);
      final versesPart = dualPsalm.group(3) ?? '';
      final range = _parseVerseRange(versesPart);
      // In CBCK Daily Mass, the first number (e.g. 85 in 85(84)) is the
      // standard Hebrew Psalm number. Use ch1 as primary (except 117(118)
      // where Korean hymn indexes sometimes list Septuagint first).
      final primaryCh = (ch1 == 117 && ch2 == 118) ? ch2 : ch1;
      results.add(ScriptureRef(
        book: book,
        chapter: primaryCh,
        verseStart: range.$1,
        verseEnd: range.$2,
        raw: '$book $cleaned',
      ));
      return results;
    }

    // Semicolon-separated clauses in the same book: e.g. "5,5; 4,36"
    for (final clause in cleaned.split(';')) {
      final part = clause.trim();
      if (part.isEmpty) continue;

      // Cross-chapter range: "1,1-2,25" or "42,1-45,28"
      final crossChapter =
          RegExp(r'^(\d+),(\d+)\s*[-~]\s*(\d+),(\d+)$').firstMatch(part);
      if (crossChapter != null) {
        final startCh = int.parse(crossChapter.group(1)!);
        final startV = int.parse(crossChapter.group(2)!);
        final endCh = int.parse(crossChapter.group(3)!);
        final endV = int.parse(crossChapter.group(4)!);
        for (var ch = startCh; ch <= endCh; ch++) {
          results.add(ScriptureRef(
            book: book,
            chapter: ch,
            verseStart: ch == startCh ? startV : 1,
            verseEnd: ch == endCh ? endV : 99,
            raw: '$book $part',
          ));
        }
        continue;
      }

      // Standard "chapter,verses" e.g. "40,1-5.9-11" or "28,16-20"
      final chVerse = RegExp(r'^(\d+)[,:](.+)$').firstMatch(part);
      if (chVerse != null) {
        final ch = int.parse(chVerse.group(1)!);
        final range = _parseVerseRange(chVerse.group(2)!);
        results.add(ScriptureRef(
          book: book,
          chapter: ch,
          verseStart: range.$1,
          verseEnd: range.$2,
          raw: '$book $part',
        ));
        continue;
      }

      // Chapter only or chapter range: "23" or "62,63" or "42-43"
      final chRange = RegExp(r'^(\d+)\s*[-~]\s*(\d+)$').firstMatch(part);
      if (chRange != null) {
        final c1 = int.parse(chRange.group(1)!);
        final c2 = int.parse(chRange.group(2)!);
        for (var ch = c1; ch <= c2 && ch - c1 <= 10; ch++) {
          results.add(ScriptureRef(
            book: book,
            chapter: ch,
            raw: '$book $part',
          ));
        }
        continue;
      }

      final singleCh = RegExp(r'^(\d+)').firstMatch(part);
      if (singleCh != null) {
        results.add(ScriptureRef(
          book: book,
          chapter: int.parse(singleCh.group(1)!),
          raw: '$book $part',
        ));
      }
    }

    return results;
  }

  /// Parses an inline citation containing both book and numbers,
  /// e.g. `"시편 85(84),9-14"`, `"루카 3,4.6"`, `"바룩 5,5; 4,36"`.
  static List<ScriptureRef> parseInline(String rawCitation) {
    final cleaned = rawCitation.replaceAll('\u00A0', ' ').trim();
    if (cleaned.isEmpty) return const [];

    // Find first digit that isn't part of a book prefix like "1요한", "2코린", "1베드".
    final match = RegExp(
      r'^((?:[1-3]\s*)?[가-힣]+(?:\s+[1-3]?[가-힣]+)?)\s+(\d.*)$',
    ).firstMatch(cleaned);
    if (match == null) return const [];

    return parseWithBook(match.group(1)!, match.group(2)!);
  }

  static (int?, int?) _parseVerseRange(String raw) {
    final nums = RegExp(r'\d+')
        .allMatches(raw)
        .map((m) => int.parse(m.group(0)!))
        .toList();
    if (nums.isEmpty) return (null, null);
    final minV = nums.reduce((a, b) => a < b ? a : b);
    final maxV = nums.reduce((a, b) => a > b ? a : b);
    return (minV, maxV);
  }
}
