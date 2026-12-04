import 'dart:io';

Future<String?> readTextFile(String path) async {
  final file = File(path);
  if (!file.existsSync()) return null;
  return file.readAsString();
}

Future<void> writeTextFile(String path, String content) async {
  final file = File(path);
  if (!file.parent.existsSync()) {
    file.parent.createSync(recursive: true);
  }
  await file.writeAsString(content);
}
