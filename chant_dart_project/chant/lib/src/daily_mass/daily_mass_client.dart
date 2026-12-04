import 'package:http/http.dart' as http;
import 'package:path/path.dart' as p;

import '../data/file_io.dart';
import '../models/daily_mass.dart';
import '../models/hymnal.dart';
import 'daily_mass_parser.dart';
import 'scripture_parser.dart';

/// Fetches CBCK Daily Mass (`missa.cbck.or.kr`) with local disk HTML caching
/// and built-in offline liturgical fixtures for testing/fallback.
class DailyMassClient {
  DailyMassClient({
    http.Client? httpClient,
    String? cacheDir,
    String baseUrl = 'https://missa.cbck.or.kr/DailyMissa',
  })  : _http = httpClient ?? http.Client(),
        _cacheDir = cacheDir,
        _baseUrl = baseUrl.endsWith('/')
            ? baseUrl.substring(0, baseUrl.length - 1)
            : baseUrl;

  final http.Client _http;
  final String? _cacheDir;
  final String _baseUrl;

  static const bool _isWeb = identical(0, 0.0);

  /// Fetches and parses [DailyMass] for [date] from `missa.cbck.or.kr/DailyMissa/YYYYMMDD`
  /// (or a configured [baseUrl] proxy on Web).
  /// Uses local HTML cache if [cacheDir] is configured.
  Future<DailyMass> fetchByDate(DateTime date, {bool forceRefresh = false}) async {
    final yyyymmdd =
        '${date.year.toString().padLeft(4, '0')}'
        '${date.month.toString().padLeft(2, '0')}'
        '${date.day.toString().padLeft(2, '0')}';

    String? cachePath;
    if (_cacheDir != null) {
      cachePath = p.join(_cacheDir, 'missa_$yyyymmdd.html');
      if (!forceRefresh) {
        final cachedHtml = await readTextFile(cachePath);
        if (cachedHtml != null) {
          return DailyMassParser.parseCbckHtml(cachedHtml, fallbackDate: date);
        }
      }
    }

    final uri = Uri.parse(
      _isWeb && forceRefresh
          ? '$_baseUrl/$yyyymmdd?refresh=1'
          : '$_baseUrl/$yyyymmdd',
    );
    final resp = await _http.get(
      uri,
      headers: _isWeb
          ? const {'Accept': 'text/html'}
          : const {
              'User-Agent': 'ChantHymnAssistant/0.1 (+KoreanCatholicLiturgy)',
              'Accept-Language': 'ko-KR,ko;q=0.9',
            },
    );

    if (resp.statusCode != 200) {
      throw http.ClientException(
        '매일미사 조회 실패 (HTTP ${resp.statusCode}): $uri',
        uri,
      );
    }

    if (cachePath != null) {
      await writeTextFile(cachePath, resp.body);
    }

    return DailyMassParser.parseCbckHtml(resp.body, fallbackDate: date);
  }

  /// Creates a manual [DailyMass] when offline or celebrating a special Mass
  /// (e.g. 청년성서모임 연수 미사, 본당 주보 축일).
  static DailyMass fromManualInput({
    required DateTime date,
    required String liturgicalTitle,
    required LiturgicalSeason season,
    LiturgicalColor? color,
    String? gospelCitation,
    String? firstReadingCitation,
    String? psalmCitation,
    String summaryText = '',
  }) {
    final resolvedColor = color ??
        switch (season) {
          LiturgicalSeason.advent || LiturgicalSeason.lent =>
            LiturgicalColor.violet,
          LiturgicalSeason.christmas || LiturgicalSeason.easter =>
            LiturgicalColor.white,
          LiturgicalSeason.ordinary => LiturgicalColor.green,
        };

    final gospelRefs = gospelCitation != null
        ? ScriptureParser.parseInline(gospelCitation)
        : const <ScriptureRef>[];
    final firstRefs = firstReadingCitation != null
        ? ScriptureParser.parseInline(firstReadingCitation)
        : const <ScriptureRef>[];
    final psalmRefs = psalmCitation != null
        ? ScriptureParser.parseInline(psalmCitation)
        : const <ScriptureRef>[];

    final themes = DailyMassParser.extractThemes(
      '$liturgicalTitle $summaryText',
      season: season,
    );

    final rank = DailyMassParser.inferRank(liturgicalTitle);
    return DailyMass(
      date: date,
      liturgicalTitle: liturgicalTitle,
      season: season,
      color: resolvedColor,
      rank: rank,
      isSolemnity: rank == LiturgicalRank.solemnity,
      firstReading: ReadingSection(
        slotName: '제1독서',
        citation: firstReadingCitation ?? '',
        scriptureRefs: firstRefs,
      ),
      responsorialPsalm: ReadingSection(
        slotName: '화답송',
        citation: psalmCitation ?? '',
        scriptureRefs: psalmRefs,
      ),
      gospel: ReadingSection(
        slotName: '복음',
        citation: gospelCitation ?? '',
        scriptureRefs: gospelRefs,
        body: summaryText,
      ),
      extractedThemes: themes,
    );
  }

  /// Finds the upcoming Sunday on or after [from].
  static DateTime nextSunday([DateTime? from]) {
    final base = from ?? DateTime.now();
    final daysUntilSunday = (DateTime.sunday - base.weekday) % 7;
    return DateTime(base.year, base.month, base.day + daysUntilSunday);
  }

  void close() => _http.close();
}
