import '../models/hymnal.dart';
import '../models/recommendation.dart';
import '../models/song.dart';

/// Formats [MassRecommendation] or confirmed Sunday selections into
/// terminal reports, KakaoTalk/Band share messages, and bulletin tables.
class ExportFormatter {
  ExportFormatter._();

  /// Detailed terminal report showing Daily Mass briefing, 4x4 candidates,
  /// and recommended Mass Ordinary (장미사곡) sets.
  static String formatDetailedReport(MassRecommendation rec) {
    final m = rec.dailyMass;
    final buf = StringBuffer();

    buf.writeln('====================================================================');
    buf.writeln(' [Chant] 주일미사 성가 추천 결과');
    buf.writeln('====================================================================');
    buf.writeln(' 날짜   : ${m.formattedDate}');
    buf.writeln(' 전례일 : [${m.color.shortKorean}] ${m.liturgicalTitle} (${m.season.koreanName} · ${m.cycle.koreanName} · ${m.rank.koreanName})');
    if (m.subtitle.isNotEmpty) {
      buf.writeln(' 부제   : ${m.subtitle}');
    }
    if (m.firstReading.citation.isNotEmpty) {
      buf.writeln(' 제1독서: ${m.firstReading.citation}');
    }
    if (m.responsorialPsalm.citation.isNotEmpty) {
      buf.writeln(' 화답송 : ${m.responsorialPsalm.citation}');
    }
    if (m.secondReading != null && m.secondReading!.citation.isNotEmpty) {
      buf.writeln(' 제2독서: ${m.secondReading!.citation}');
    }
    if (m.gospel.citation.isNotEmpty) {
      buf.writeln(' 복음   : ${m.gospel.citation}');
    }
    if (m.extractedThemes.isNotEmpty) {
      buf.writeln(' 주제어 : ${m.extractedThemes.map((t) => '#$t').join('  ')}');
    }
    buf.writeln(' 적용규칙:');
    for (final rule in rec.appliedRules) {
      buf.writeln('   • $rule');
    }
    buf.writeln('--------------------------------------------------------------------');

    for (final slot in MassSlot.values) {
      final list = rec.forSlot(slot);
      buf.writeln('');
      buf.writeln('■ ${slot.fullLabel} (후보 ${list.length}곡)');
      for (var i = 0; i < list.length; i++) {
        final c = list[i];
        final s = c.song;
        final meta = <String>[
          c.role.koreanLabel,
          s.singability.koreanName,
          if (s.pdfPageStart != null) 'p.${s.pdfPageStart}',
        ].join(' · ');
        buf.writeln(
          '  ${i + 1}. ${s.displayLabel}  [$meta] (점수 ${c.totalScore.toStringAsFixed(1)})',
        );
        buf.writeln('     └ 사유: ${c.rationale}');
      }
    }

    if (rec.massOrdinaryRecommendations.isNotEmpty) {
      buf.writeln('');
      buf.writeln('--------------------------------------------------------------------');
      buf.writeln('■ 추천 장미사곡 (통상문)');
      for (final ord in rec.massOrdinaryRecommendations) {
        final bookTag = ord.set.bookId.shortName;
        buf.writeln(
          '  • [$bookTag ${ord.set.startNo}~${ord.set.endNo}] ${ord.set.composer} 미사곡 — ${ord.liturgicalNote}',
        );
        final partsSummary = ord.activeItems
            .map((e) => '${e.songNo}.${e.title}')
            .join(', ');
        buf.writeln('     사용곡: $partsSummary');
        if (ord.omittedParts.isNotEmpty) {
          buf.writeln('     생략곡: ${ord.omittedParts.join(', ')}');
        }
      }
    }

    buf.writeln('====================================================================');
    return buf.toString();
  }

  /// KakaoTalk / choir group chat share format for confirmed selections
  /// (defaults to the #1 candidate per slot if [chosen] is omitted).
  static String formatKakaoShare(
    MassRecommendation rec, {
    Map<MassSlot, Song>? chosen,
  }) {
    final m = rec.dailyMass;
    final buf = StringBuffer();
    buf.writeln('✝️ ${m.formattedDate} ${m.liturgicalTitle} 성가표');
    buf.writeln('(${m.season.koreanName} · ${m.cycle.koreanName} · ${m.color.koreanName})');
    buf.writeln('');

    for (final slot in MassSlot.values) {
      final song = chosen?[slot] ??
          (rec.forSlot(slot).isNotEmpty ? rec.forSlot(slot).first.song : null);
      if (song == null) continue;
      final extra = [
        if (song.pdfPageStart != null) 'p.${song.pdfPageStart}',
      ];
      final suffix = extra.isEmpty ? '' : ' (${extra.join(', ')})';
      buf.writeln('• ${slot.shortLabel}: ${song.displayLabel}$suffix');
    }

    if (rec.massOrdinaryRecommendations.isNotEmpty) {
      final topOrd = rec.massOrdinaryRecommendations.first;
      buf.writeln('');
      buf.writeln(
        '🎵 장미사곡: ${topOrd.set.composer} (${topOrd.set.bookId.shortName} ${topOrd.set.startNo}~${topOrd.set.endNo})',
      );
      if (topOrd.omittedParts.isNotEmpty) {
        buf.writeln('   ※ ${topOrd.liturgicalNote}');
      }
    }

    return buf.toString().trimRight();
  }

  /// Compact bulletin (주보/번호판) format.
  static String formatBulletinTable(
    MassRecommendation rec, {
    Map<MassSlot, Song>? chosen,
  }) {
    final m = rec.dailyMass;
    final buf = StringBuffer();
    buf.writeln('[${m.formattedDate} ${m.liturgicalTitle}]');
    buf.writeln('| 순서 | 성가집 | 번호 | 곡명 |');
    buf.writeln('| :--- | :--- | ---: | :--- |');
    for (final slot in MassSlot.values) {
      final song = chosen?[slot] ??
          (rec.forSlot(slot).isNotEmpty ? rec.forSlot(slot).first.song : null);
      if (song == null) continue;
      buf.writeln(
        '| ${slot.shortLabel} | ${song.bookId.shortName} | ${song.songNo} | ${song.title} |',
      );
    }
    return buf.toString().trimRight();
  }
}
