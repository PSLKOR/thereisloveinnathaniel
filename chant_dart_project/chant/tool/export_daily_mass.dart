import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:args/args.dart';
import 'package:chant/chant.dart';

/// Extracts a full year (or custom date range) of CBCK Daily Mass (`매일미사`)
/// into a compact, offline-first JSON bundle (`daily_mass_bundle.json`).
///
/// Usage:
///   dart run tool/export_daily_mass.dart --from 2026-11-29 --to 2027-12-31 --out data/daily_mass_bundle.json
Future<void> main(List<String> args) async {
  final parser = ArgParser()
    ..addOption('from', defaultsTo: '2026-11-29', help: '시작 날짜 (YYYY-MM-DD)')
    ..addOption('to', defaultsTo: '2027-12-31', help: '종료 날짜 (YYYY-MM-DD)')
    ..addOption(
      'out',
      defaultsTo: 'data/daily_mass_bundle.json',
      help: '출력 JSON 파일 경로',
    )
    ..addOption('concurrency', defaultsTo: '4', help: '동시 요청 수 (기본 4)')
    ..addFlag('sundays-only', negatable: false, help: '주일만 추출')
    ..addFlag('compact-body', defaultsTo: true, help: '긴 묵상문 제외 & 본문 경량화');

  final parsed = parser.parse(args);
  final from = DateTime.parse(parsed['from'] as String);
  final to = DateTime.parse(parsed['to'] as String);
  final outPath = parsed['out'] as String;
  final concurrency = (int.tryParse(parsed['concurrency'] as String) ?? 4).clamp(1, 8);
  final sundaysOnly = parsed['sundays-only'] as bool;
  final compactBody = parsed['compact-body'] as bool;

  final dates = <DateTime>[];
  for (var d = from; !d.isAfter(to); d = d.add(const Duration(days: 1))) {
    if (sundaysOnly && d.weekday != DateTime.sunday) continue;
    dates.add(d);
  }

  stdout.writeln(
    '매일미사 JSON 추출 시작: ${parsed['from']} ~ ${parsed['to']} (총 ${dates.length}일, 동시성 $concurrency)',
  );

  final client = DailyMassClient();
  final results = <String, DailyMass>{};
  final failures = <String>[];
  var completed = 0;

  try {
    var cursor = 0;
    Future<void> worker() async {
      while (true) {
        final idx = cursor++;
        if (idx >= dates.length) return;
        final date = dates[idx];
        final key =
            '${date.year.toString().padLeft(4, '0')}-'
            '${date.month.toString().padLeft(2, '0')}-'
            '${date.day.toString().padLeft(2, '0')}';

        DailyMass? fetched;
        for (var attempt = 1; attempt <= 3; attempt++) {
          try {
            fetched = await client
                .fetchByDate(date)
                .timeout(const Duration(seconds: 15));
            break;
          } catch (e) {
            if (attempt == 3) {
              failures.add('$key ($e)');
            } else {
              await Future<void>.delayed(Duration(milliseconds: 400 * attempt));
            }
          }
        }

        if (fetched != null) {
          results[key] = compactBody ? _compactMass(fetched) : fetched;
        }

        completed++;
        if (completed % 40 == 0 || completed == dates.length) {
          stdout.writeln('  진행률: $completed / ${dates.length} (성공 ${results.length}, 실패 ${failures.length})');
        }
        // Polite pacing so we don't overload missa.cbck.or.kr.
        await Future<void>.delayed(const Duration(milliseconds: 60));
      }
    }

    await Future.wait([for (var i = 0; i < concurrency; i++) worker()]);
  } finally {
    client.close();
  }

  final bundle = DailyMassBundle(
    entriesByDate: results,
    fromDate: parsed['from'] as String,
    toDate: parsed['to'] as String,
    generatedAt: DateTime.now().toUtc().toIso8601String(),
  );

  final outFile = File(outPath);
  if (!outFile.parent.existsSync()) {
    outFile.parent.createSync(recursive: true);
  }
  final encoded = jsonEncode(bundle.toJson(includeReflection: false));
  await outFile.writeAsString(encoded);

  final kb = (outFile.lengthSync() / 1024).toStringAsFixed(1);
  stdout.writeln('✅ 추출 완료: $outPath (${results.length}일, ${kb} KB)');
  if (failures.isNotEmpty) {
    stderr.writeln('⚠️ 실패한 날짜 (${failures.length}건): ${failures.take(10).join(', ')}');
  }
}

/// Keeps all liturgical metadata, scripture references, citations, antiphons,
/// headings, and concise reading bodies while keeping bundle size lean.
DailyMass _compactMass(DailyMass m) {
  String clip(String s, int maxLen) =>
      s.length <= maxLen ? s : '${s.substring(0, maxLen)}…';

  ReadingSection compactSection(ReadingSection sec, int maxBody) =>
      ReadingSection(
        slotName: sec.slotName,
        heading: sec.heading,
        citation: sec.citation,
        scriptureRefs: sec.scriptureRefs,
        body: clip(sec.body, maxBody),
      );

  return DailyMass(
    date: m.date,
    liturgicalTitle: m.liturgicalTitle,
    season: m.season,
    color: m.color,
    rank: m.rank,
    subtitle: m.subtitle,
    isSolemnity: m.isSolemnity,
    entranceAntiphon: compactSection(m.entranceAntiphon, 280),
    collectPrayer: clip(m.collectPrayer, 320),
    firstReading: compactSection(m.firstReading, 450),
    responsorialPsalm: compactSection(m.responsorialPsalm, 280),
    secondReading: m.secondReading != null
        ? compactSection(m.secondReading!, 400)
        : null,
    gospelAcclamation: compactSection(m.gospelAcclamation, 220),
    gospel: compactSection(m.gospel, 650),
    prayerOverOfferings: clip(m.prayerOverOfferings, 260),
    communionAntiphon: compactSection(m.communionAntiphon, 280),
    prayerAfterCommunion: clip(m.prayerAfterCommunion, 260),
    reflection: '',
    extractedThemes: m.extractedThemes,
  );
}
