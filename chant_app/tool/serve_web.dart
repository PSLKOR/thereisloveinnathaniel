import 'dart:convert';
import 'dart:io';

/// Zero-dependency local web server for `chant_app/build/web` with a built-in
/// `/api/missa/YYYYMMDD` proxy to `https://missa.cbck.or.kr/DailyMissa/YYYYMMDD`
/// so Flutter Web can fetch live CBCK Daily Mass without browser CORS blocks.
///
/// Usage:
///   dart run tool/serve_web.dart [port]
Future<void> main(List<String> args) async {
  final port = args.isNotEmpty ? (int.tryParse(args.first) ?? 8080) : 8080;
  final webRoot = Directory('build/web');
  if (!webRoot.existsSync()) {
    stderr.writeln('build/web 디렉터리가 없습니다. 먼저 "flutter build web"을 실행하세요.');
    exitCode = 1;
    return;
  }

  final cacheDir = Directory('${Directory.systemTemp.path}${Platform.pathSeparator}chant_web_missa_cache');
  if (!cacheDir.existsSync()) {
    cacheDir.createSync(recursive: true);
  }

  final httpClient = HttpClient()
    ..connectionTimeout = const Duration(seconds: 12);
  final server = await HttpServer.bind(InternetAddress.loopbackIPv4, port);

  stdout.writeln('============================================================');
  stdout.writeln(' Chant Web Server 실행 중 (매일미사 실시간 프록시 포함)');
  stdout.writeln(' 주소: http://localhost:$port');
  stdout.writeln(' 종료: Ctrl+C');
  stdout.writeln('============================================================');

  await for (final req in server) {
    // Allow CORS so `flutter run -d chrome --dart-define=MISSA_PROXY_URL=http://localhost:8080/api/missa` also works.
    req.response.headers
      ..set('Access-Control-Allow-Origin', '*')
      ..set('Access-Control-Allow-Methods', 'GET, OPTIONS')
      ..set('Access-Control-Allow-Headers', 'Accept, Content-Type');

    if (req.method == 'OPTIONS') {
      req.response.statusCode = HttpStatus.noContent;
      await req.response.close();
      continue;
    }

    final path = req.uri.path;
    if (path.startsWith('/api/missa/')) {
      await _handleMissaProxy(req, httpClient, cacheDir);
      continue;
    }

    await _serveStatic(req, webRoot);
  }
}

Future<void> _handleMissaProxy(
  HttpRequest req,
  HttpClient client,
  Directory cacheDir,
) async {
  final rawDate = req.uri.path.substring('/api/missa/'.length).trim();
  if (!RegExp(r'^\d{8}$').hasMatch(rawDate)) {
    req.response
      ..statusCode = HttpStatus.badRequest
      ..write('Invalid date format. Expected YYYYMMDD.');
    await req.response.close();
    return;
  }

  final cacheFile = File('${cacheDir.path}${Platform.pathSeparator}missa_$rawDate.html');
  final forceRefresh = req.uri.queryParameters['refresh'] == '1';

  if (!forceRefresh && cacheFile.existsSync()) {
    final cached = await cacheFile.readAsString();
    req.response
      ..statusCode = HttpStatus.ok
      ..headers.contentType = ContentType('text', 'html', charset: 'utf-8')
      ..write(cached);
    await req.response.close();
    return;
  }

  try {
    final targetUri = Uri.parse('https://missa.cbck.or.kr/DailyMissa/$rawDate');
    final upstreamReq = await client.getUrl(targetUri);
    upstreamReq.headers.set('User-Agent', 'ChantHymnAssistant/0.1 (+KoreanCatholicLiturgy)');
    upstreamReq.headers.set('Accept-Language', 'ko-KR,ko;q=0.9');
    final upstreamResp = await upstreamReq.close();
    final body = await utf8.decodeStream(upstreamResp);

    if (upstreamResp.statusCode == HttpStatus.ok) {
      await cacheFile.writeAsString(body);
    }

    req.response
      ..statusCode = upstreamResp.statusCode
      ..headers.contentType = ContentType('text', 'html', charset: 'utf-8')
      ..write(body);
  } catch (e) {
    req.response
      ..statusCode = HttpStatus.badGateway
      ..headers.contentType = ContentType('text', 'plain', charset: 'utf-8')
      ..write('매일미사 프록시 조회 실패: $e');
  } finally {
    await req.response.close();
  }
}

Future<void> _serveStatic(HttpRequest req, Directory webRoot) async {
  var relPath = req.uri.path;
  if (relPath == '/' || relPath.isEmpty) {
    relPath = '/index.html';
  }

  // Prevent path traversal.
  final normalized = Uri(path: relPath).normalizePath().path;
  final candidatePath =
      '${webRoot.path}${normalized.replaceAll('/', Platform.pathSeparator)}';
  var file = File(candidatePath);
  if (!file.existsSync()) {
    file = File('${webRoot.path}${Platform.pathSeparator}index.html');
  }

  final ext = file.path.split('.').last.toLowerCase();
  final mime = switch (ext) {
    'html' => 'text/html; charset=utf-8',
    'js' || 'mjs' => 'application/javascript; charset=utf-8',
    'css' => 'text/css; charset=utf-8',
    'json' => 'application/json; charset=utf-8',
    'wasm' => 'application/wasm',
    'png' => 'image/png',
    'ico' => 'image/x-icon',
    'svg' => 'image/svg+xml',
    'ttf' => 'font/ttf',
    'otf' => 'font/otf',
    'woff2' => 'font/woff2',
    _ => 'application/octet-stream',
  };

  req.response.headers.set(HttpHeaders.contentTypeHeader, mime);
  await req.response.addStream(file.openRead());
  await req.response.close();
}
