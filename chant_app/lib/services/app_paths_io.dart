import 'dart:io';

import 'package:path/path.dart' as p;

/// Native IO directory resolver for Windows, iOS, and Android.
class AppPaths {
  AppPaths._();

  static Directory resolveDataDirectory() {
    final candidates = <String>[];

    if (Platform.isWindows) {
      final localAppData = Platform.environment['LOCALAPPDATA'];
      if (localAppData != null && localAppData.isNotEmpty) {
        candidates.add(p.join(localAppData, 'Chant'));
      }
      final appData = Platform.environment['APPDATA'];
      if (appData != null && appData.isNotEmpty) {
        candidates.add(p.join(appData, 'Chant'));
      }
    } else if (Platform.isIOS || Platform.isMacOS) {
      final home = Platform.environment['HOME'];
      if (home != null && home.isNotEmpty) {
        candidates.add(p.join(home, 'Documents', 'Chant'));
      }
    } else if (Platform.isAndroid) {
      final appRoot = Directory.systemTemp.parent.path;
      candidates.add(p.join(appRoot, 'files', 'chant'));
    } else {
      final home = Platform.environment['HOME'];
      if (home != null && home.isNotEmpty) {
        candidates.add(p.join(home, '.local', 'share', 'chant'));
      }
    }

    candidates.add(p.join(Directory.systemTemp.path, 'chant_app_data'));

    for (final path in candidates) {
      try {
        final dir = Directory(path);
        if (!dir.existsSync()) {
          dir.createSync(recursive: true);
        }
        return dir;
      } catch (_) {
        continue;
      }
    }

    return Directory.systemTemp;
  }

  static String historyFilePath() =>
      p.join(resolveDataDirectory().path, 'selection_history.json');

  static String? missaCacheDirPath() {
    final dir = Directory(p.join(Directory.systemTemp.path, 'chant_missa_cache'));
    try {
      if (!dir.existsSync()) {
        dir.createSync(recursive: true);
      }
      return dir.path;
    } catch (_) {
      return Directory.systemTemp.path;
    }
  }
}
