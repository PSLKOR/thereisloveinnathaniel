final Map<String, String> _memoryStore = {};

Future<String?> readTextFile(String path) async => _memoryStore[path];

Future<void> writeTextFile(String path, String content) async {
  _memoryStore[path] = content;
}
