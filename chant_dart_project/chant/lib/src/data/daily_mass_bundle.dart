import 'dart:convert';

import '../models/daily_mass.dart';
import 'file_io.dart';

/// Pre-extracted local JSON repository of CBCK Daily Mass (`매일미사`) entries
/// indexed by `YYYY-MM-DD` for instant, CORS-free, offline-first lookup across
/// Web, Windows, iOS, and Android.
class DailyMassBundle {
  DailyMassBundle({
    required Map<String, DailyMass> entriesByDate,
    this.fromDate = '',
    this.toDate = '',
    this.generatedAt = '',
  }) : _entries = Map.unmodifiable(entriesByDate);

  final Map<String, DailyMass> _entries;
  final String fromDate;
  final String toDate;
  final String generatedAt;

  static final DailyMassBundle empty = DailyMassBundle(entriesByDate: const {});

  factory DailyMassBundle.fromJsonString(String rawJson) {
    if (rawJson.trim().isEmpty) return DailyMassBundle.empty;
    final decoded = jsonDecode(rawJson) as Map<String, dynamic>;
    final rawDays = (decoded['days'] as Map<String, dynamic>?) ?? const {};
    final map = <String, DailyMass>{};
    for (final entry in rawDays.entries) {
      map[entry.key] =
          DailyMass.fromJson(entry.value as Map<String, dynamic>);
    }
    return DailyMassBundle(
      entriesByDate: map,
      fromDate: (decoded['fromDate'] as String?) ?? '',
      toDate: (decoded['toDate'] as String?) ?? '',
      generatedAt: (decoded['generatedAt'] as String?) ?? '',
    );
  }

  static Future<DailyMassBundle> fromJsonFile(String filePath) async {
    final raw = await readTextFile(filePath);
    if (raw == null) return DailyMassBundle.empty;
    return DailyMassBundle.fromJsonString(raw);
  }

  int get length => _entries.length;
  bool get isEmpty => _entries.isEmpty;
  bool get isNotEmpty => _entries.isNotEmpty;

  /// Looks up a pre-extracted [DailyMass] by [date] (`YYYY-MM-DD`).
  DailyMass? findByDate(DateTime date) {
    final key =
        '${date.year.toString().padLeft(4, '0')}-'
        '${date.month.toString().padLeft(2, '0')}-'
        '${date.day.toString().padLeft(2, '0')}';
    return _entries[key];
  }

  Map<String, dynamic> toJson({bool includeReflection = false}) {
    final sortedKeys = _entries.keys.toList()..sort();
    return {
      'source': 'https://missa.cbck.or.kr/DailyMissa',
      'fromDate': fromDate.isNotEmpty
          ? fromDate
          : (sortedKeys.isNotEmpty ? sortedKeys.first : ''),
      'toDate': toDate.isNotEmpty
          ? toDate
          : (sortedKeys.isNotEmpty ? sortedKeys.last : ''),
      'count': sortedKeys.length,
      'generatedAt': generatedAt,
      'days': {
        for (final key in sortedKeys)
          key: _entries[key]!.toJson(includeReflection: includeReflection),
      },
    };
  }
}
