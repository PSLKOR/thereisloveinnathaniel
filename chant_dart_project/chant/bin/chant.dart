import 'dart:convert';
import 'dart:io';

import 'package:args/args.dart';
import 'package:chant/chant.dart';
import 'package:path/path.dart' as p;

Future<void> main(List<String> arguments) async {
  final parser = ArgParser()
    ..addFlag('help', abbr: 'h', negatable: false, help: '도움말 표시')
    ..addOption(
      'data-dir',
      defaultsTo: _defaultDataDir(),
      help: '카탈로그 JSON 디렉터리 경로',
    )
    ..addOption(
      'history-file',
      defaultsTo: p.join(_defaultDataDir(), 'selection_history.json'),
      help: '본당 선곡 이력 JSON 경로',
    )
    ..addOption(
      'cache-dir',
      defaultsTo: p.join(Directory.systemTemp.path, 'chant_missa_cache'),
      help: '매일미사 HTML 캐시 디렉터리',
    );

  final recommendCmd = ArgParser()
    ..addOption('date', abbr: 'd', help: '주일 날짜 (YYYY-MM-DD, 미지정 시 다가오는 주일)')
    ..addOption('count', abbr: 'n', defaultsTo: '4', help: '순서별 후보군 개수 (기본 4)')
    ..addOption(
      'books',
      abbr: 'b',
      defaultsTo: 'najuno',
      allowed: ['najuno', 'catholic', 'both'],
      help: '사용 성가집: najuno(나주노), catholic(가톨릭성가), both(교차선곡)',
    )
    ..addOption(
      'slot-books',
      help: '순서별 교차 선곡 지정 (예: entrance=catholic,offertory=najuno,communion=catholic,recessional=najuno)',
    )
    ..addOption(
      'format',
      abbr: 'f',
      defaultsTo: 'text',
      allowed: ['text', 'kakao', 'bulletin', 'json'],
      help: '출력 형식',
    )
    ..addOption('exclude-weeks', defaultsTo: '6', help: '최근 N주 중복 방지 기간')
    ..addFlag('parish-archive', defaultsTo: true, help: '본당 12년 이력 및 3년 전례 주기 반영')
    ..addFlag('offline-sample', negatable: false, help: '오프라인 샘플(대림/부활/사순) 사용')
    ..addOption('season', help: '오프라인 수동 모드 전례 시기 (advent/christmas/lent/easter/ordinary)')
    ..addOption('title', help: '오프라인 수동 모드 전례일명')
    ..addOption('gospel', help: '오프라인 수동 모드 복음 구절 (예: "요한 10,7-18")')
    ..addOption('psalm', help: '오프라인 수동 모드 화답송 시편 (예: "시편 23")');

  final searchCmd = ArgParser()
    ..addOption('books', abbr: 'b', defaultsTo: 'both', allowed: ['najuno', 'catholic', 'both'])
    ..addOption('limit', abbr: 'l', defaultsTo: '15');

  final ordinaryCmd = ArgParser()
    ..addOption('season', abbr: 's', defaultsTo: 'ordinary', allowed: ['advent', 'christmas', 'lent', 'easter', 'ordinary'])
    ..addOption('books', abbr: 'b', defaultsTo: 'najuno', allowed: ['najuno', 'catholic', 'both']);

  final validateCmd = ArgParser()
    ..addOption('date', abbr: 'd', help: '날짜 (YYYY-MM-DD)')
    ..addOption('season', abbr: 's', help: '전례 시기 (네트워크 없이 검증 시)')
    ..addOption('book', abbr: 'b', defaultsTo: 'najuno', allowed: ['najuno', 'catholic'])
    ..addOption('song', help: '검증할 성가 번호', mandatory: true)
    ..addOption('slot', allowed: ['entrance', 'offertory', 'communion', 'recessional']);

  final confirmCmd = ArgParser()
    ..addOption('date', abbr: 'd', mandatory: true, help: '확정 날짜 (YYYY-MM-DD)')
    ..addOption('title', abbr: 't', defaultsTo: '주일 미사', help: '전례일명')
    ..addOption('entrance', mandatory: true, help: '입당 곡 UID 또는 번호 (예: 99 또는 catholic_hymnal:89)')
    ..addOption('offertory', mandatory: true, help: '봉헌 곡 UID 또는 번호')
    ..addOption('communion', mandatory: true, help: '성체 곡 UID 또는 번호')
    ..addOption('recessional', mandatory: true, help: '파견 곡 UID 또는 번호')
    ..addOption('ordinary', help: '확정 장미사곡 작곡가명 (예: 황영삼)');

  parser
    ..addCommand('recommend', recommendCmd)
    ..addCommand('search', searchCmd)
    ..addCommand('ordinary', ordinaryCmd)
    ..addCommand('validate', validateCmd)
    ..addCommand('confirm', confirmCmd)
    ..addCommand('history');

  late final ArgResults top;
  try {
    top = parser.parse(arguments);
  } on FormatException catch (e) {
    stderr.writeln('인자 오류: ${e.message}');
    _printUsage(parser);
    exitCode = 64;
    return;
  }

  if (top['help'] as bool || top.command == null) {
    _printUsage(parser);
    return;
  }

  final dataDir = top['data-dir'] as String;
  final repo = await SongRepository.fromJsonFiles([
    p.join(dataDir, 'najuno_catalog.json'),
    p.join(dataDir, 'catholic_hymnal_sample.json'),
  ]);
  final historyStore = SelectionHistoryStore(top['history-file'] as String);

  final cmd = top.command!;
  switch (cmd.name) {
    case 'recommend':
      await _handleRecommend(
        cmd,
        repo,
        historyStore,
        dataDir,
        top['cache-dir'] as String,
      );
    case 'search':
      _handleSearch(cmd, repo);
    case 'ordinary':
      _handleOrdinary(cmd, repo);
    case 'validate':
      await _handleValidate(cmd, repo, historyStore, top['cache-dir'] as String);
    case 'confirm':
      await _handleConfirm(cmd, historyStore);
    case 'history':
      await _handleHistory(historyStore);
  }
}

Future<void> _handleRecommend(
  ArgResults cmd,
  SongRepository repo,
  SelectionHistoryStore historyStore,
  String dataDir,
  String cacheDir,
) async {
  final dateStr = cmd['date'] as String?;
  final targetDate = dateStr != null
      ? DateTime.parse(dateStr)
      : DailyMassClient.nextSunday();
  final count = int.tryParse(cmd['count'] as String) ?? 4;
  final excludeWeeks = int.tryParse(cmd['exclude-weeks'] as String) ?? 6;
  final policy = _buildPolicy(
    cmd['books'] as String,
    cmd['slot-books'] as String?,
  );

  DailyMass mass;
  final manualSeason = cmd['season'] as String?;
  if ((cmd['offline-sample'] as bool) || manualSeason != null) {
    final season = LiturgicalSeason.fromCode(manualSeason ?? 'advent');
    mass = DailyMassClient.fromManualInput(
      date: targetDate,
      liturgicalTitle: (cmd['title'] as String?) ?? '${season.koreanName} 주일',
      season: season,
      gospelCitation: cmd['gospel'] as String?,
      psalmCitation: cmd['psalm'] as String?,
    );
  } else {
    final bundle = await DailyMassBundle.fromJsonFile(
      p.join(dataDir, 'daily_mass_bundle.json'),
    );
    final bundled = bundle.findByDate(targetDate);
    if (bundled != null) {
      mass = bundled;
    } else {
      final client = DailyMassClient(cacheDir: cacheDir);
      try {
        mass = await client.fetchByDate(targetDate);
      } finally {
        client.close();
      }
    }
  }

  final recentUids = await historyStore.recentSongUids(
    targetDate,
    excludeWeeks: excludeWeeks,
  );

  final parishArchive = await ParishArchive.fromJsonFile(
    p.join(dataDir, 'parish_archive.json'),
  );
  final useParishArchive = cmd['parish-archive'] as bool;

  final recommender = HymnRecommender(repo, parishArchive: parishArchive);
  final rec = recommender.recommend(
    mass,
    candidatesPerSlot: count,
    crossBookPolicy: policy,
    excludedSongUids: recentUids,
    useParishArchive: useParishArchive,
  );

  switch (cmd['format'] as String) {
    case 'json':
      stdout.writeln(const JsonEncoder.withIndent('  ').convert(rec.toJson()));
    case 'kakao':
      stdout.writeln(ExportFormatter.formatKakaoShare(rec));
    case 'bulletin':
      stdout.writeln(ExportFormatter.formatBulletinTable(rec));
    default:
      stdout.writeln(ExportFormatter.formatDetailedReport(rec));
  }
}

void _handleSearch(ArgResults cmd, SongRepository repo) {
  final query = cmd.rest.join(' ').trim();
  if (query.isEmpty) {
    stderr.writeln('검색어를 입력하세요. 예: dart run bin/chant.dart search "시편 23"');
    exitCode = 64;
    return;
  }
  final books = _booksFromFlag(cmd['books'] as String);
  final limit = int.tryParse(cmd['limit'] as String) ?? 15;
  final hits = repo.search(query, books: books, limit: limit);
  if (hits.isEmpty) {
    stdout.writeln('"$query" 검색 결과가 없습니다.');
    return;
  }
  stdout.writeln('검색 결과 (${hits.length}건):');
  for (final s in hits) {
    final refs = s.scriptureRefs.isEmpty
        ? ''
        : ' | 성경: ${s.scriptureRefs.map((r) => r.display).join(', ')}';
    stdout.writeln('  • ${s.displayLabel} [${s.themes.join(', ')}]$refs');
  }
}

void _handleOrdinary(ArgResults cmd, SongRepository repo) {
  final season = LiturgicalSeason.fromCode(cmd['season'] as String);
  final books = _booksFromFlag(cmd['books'] as String);
  final mass = DailyMassClient.fromManualInput(
    date: DateTime.now(),
    liturgicalTitle: '${season.koreanName} 주일',
    season: season,
  );
  final recs = MassOrdinaryRecommender(repo).recommend(mass, books: books, limit: 10);
  stdout.writeln('[${season.koreanName} 장미사곡 추천 목록]');
  for (final r in recs) {
    stdout.writeln('• [${r.set.bookId.shortName} ${r.set.startNo}~${r.set.endNo}] ${r.set.composer}');
    stdout.writeln('   안내: ${r.liturgicalNote}');
    stdout.writeln('   사용: ${r.activeItems.map((e) => '${e.songNo}.${e.title}').join(', ')}');
    if (r.omittedParts.isNotEmpty) {
      stdout.writeln('   생략: ${r.omittedParts.join(', ')}');
    }
  }
}

Future<void> _handleValidate(
  ArgResults cmd,
  SongRepository repo,
  SelectionHistoryStore historyStore,
  String cacheDir,
) async {
  final bookId = cmd['book'] == 'catholic'
      ? HymnBookId.catholicHymnal
      : HymnBookId.najuno;
  final songNo = int.parse(cmd['song'] as String);
  final song = repo.findByNumber(songNo, bookId: bookId);
  if (song == null) {
    stderr.writeln('곡을 찾을 수 없습니다: ${bookId.shortName} $songNo번');
    exitCode = 1;
    return;
  }

  final dateStr = cmd['date'] as String?;
  final date = dateStr != null ? DateTime.parse(dateStr) : DailyMassClient.nextSunday();
  late final DailyMass mass;
  if (cmd['season'] != null) {
    final season = LiturgicalSeason.fromCode(cmd['season'] as String);
    mass = DailyMassClient.fromManualInput(
      date: date,
      liturgicalTitle: '${season.koreanName} 주일',
      season: season,
    );
  } else {
    final client = DailyMassClient(cacheDir: cacheDir);
    try {
      mass = await client.fetchByDate(date);
    } finally {
      client.close();
    }
  }

  final slotRaw = cmd['slot'] as String?;
  final slot = slotRaw != null ? MassSlot.fromCode(slotRaw) : null;
  final recent = await historyStore.recentSongUids(date);
  final warnings = HymnRecommender(repo).validateManualPick(
    song,
    mass,
    slot: slot,
    recentUids: recent,
  );

  stdout.writeln('검증 대상: ${song.displayLabel} / ${mass.liturgicalTitle}');
  if (warnings.isEmpty) {
    stdout.writeln('✅ 전례 규칙 위반 사항 없음');
  } else {
    for (final w in warnings) {
      final icon = w.severity == 'error' ? '❌' : '⚠️';
      stdout.writeln('$icon [${w.code}] ${w.message}');
    }
  }
}

Future<void> _handleConfirm(
  ArgResults cmd,
  SelectionHistoryStore historyStore,
) async {
  String normUid(String raw) => raw.contains(':') ? raw : 'najuno:$raw';
  final rec = ConfirmedMassRecord(
    date: DateTime.parse(cmd['date'] as String),
    liturgicalTitle: cmd['title'] as String,
    selectedSongUids: {
      MassSlot.entrance: normUid(cmd['entrance'] as String),
      MassSlot.offertory: normUid(cmd['offertory'] as String),
      MassSlot.communion: normUid(cmd['communion'] as String),
      MassSlot.recessional: normUid(cmd['recessional'] as String),
    },
    massOrdinaryComposer: cmd['ordinary'] as String?,
  );
  await historyStore.saveRecord(rec);
  stdout.writeln('✅ 선곡 이력 저장 완료: ${rec.formattedDate} (${rec.liturgicalTitle})');
}

Future<void> _handleHistory(SelectionHistoryStore historyStore) async {
  final all = await historyStore.loadAll();
  if (all.isEmpty) {
    stdout.writeln('저장된 선곡 이력이 없습니다.');
    return;
  }
  for (final r in all) {
    final slots = MassSlot.values
        .map((s) => '${s.shortLabel}:${r.selectedSongUids[s] ?? '-'}')
        .join(' | ');
    stdout.writeln('• ${r.formattedDate} ${r.liturgicalTitle} — $slots');
  }
}

Set<HymnBookId> _booksFromFlag(String flag) => switch (flag) {
      'catholic' => {HymnBookId.catholicHymnal},
      'both' => {HymnBookId.najuno, HymnBookId.catholicHymnal},
      _ => {HymnBookId.najuno},
    };

CrossBookPolicy _buildPolicy(String booksFlag, String? slotBooksRaw) {
  final defaults = _booksFromFlag(booksFlag);
  if (slotBooksRaw == null || slotBooksRaw.trim().isEmpty) {
    return CrossBookPolicy(defaultBooks: defaults);
  }
  final overrides = <MassSlot, Set<HymnBookId>>{};
  for (final pair in slotBooksRaw.split(',')) {
    final kv = pair.split('=');
    if (kv.length != 2) continue;
    final slot = MassSlot.fromCode(kv[0].trim());
    overrides[slot] = _booksFromFlag(kv[1].trim());
  }
  return CrossBookPolicy(defaultBooks: defaults, slotOverrides: overrides);
}

String _defaultDataDir() {
  final cwdData = Directory(p.join(Directory.current.path, 'data'));
  if (cwdData.existsSync()) return cwdData.path;
  final scriptDir = File.fromUri(Platform.script).parent.parent.path;
  return p.join(scriptDir, 'data');
}

void _printUsage(ArgParser parser) {
  stdout.writeln('Chant — 『나는 주님께 노래하리라』 & 매일미사 기반 주일미사 성가 선곡 CLI');
  stdout.writeln('');
  stdout.writeln('사용법: dart run bin/chant.dart <command> [options]');
  stdout.writeln('');
  stdout.writeln('명령어:');
  stdout.writeln('  recommend   매일미사 기준 입당·봉헌·성체·파견 각 4곡 + 장미사곡 추천');
  stdout.writeln('  search      성가 번호/제목/성경구절/주제어 검색');
  stdout.writeln('  ordinary    전례 시기별 장미사곡(1~79번) 세트 추천 조회');
  stdout.writeln('  validate    수동 선곡 번호의 전례 규칙 위반 여부 검증');
  stdout.writeln('  confirm     확정 성가표를 본당 이력에 저장 (최근 N주 중복 방지)');
  stdout.writeln('  history     저장된 본당 선곡 이력 조회');
  stdout.writeln('');
  stdout.writeln('공통 옵션:');
  stdout.writeln(parser.usage);
}
