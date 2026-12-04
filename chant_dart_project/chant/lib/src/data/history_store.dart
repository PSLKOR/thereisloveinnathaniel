import 'dart:convert';

import '../models/hymnal.dart';
import 'file_io.dart';

/// A confirmed Sunday Mass selection record persisted for N-week deduplication.
class ConfirmedMassRecord {
  const ConfirmedMassRecord({
    required this.date,
    required this.liturgicalTitle,
    required this.selectedSongUids,
    this.massOrdinaryComposer,
    this.note = '',
  });

  final DateTime date;
  final String liturgicalTitle;

  /// Map of MassSlot -> Song UID (e.g. 'najuno:82', 'catholic_hymnal:214').
  final Map<MassSlot, String> selectedSongUids;
  final String? massOrdinaryComposer;
  final String note;

  String get formattedDate {
    final y = date.year.toString().padLeft(4, '0');
    final m = date.month.toString().padLeft(2, '0');
    final d = date.day.toString().padLeft(2, '0');
    return '$y-$m-$d';
  }

  factory ConfirmedMassRecord.fromJson(Map<String, dynamic> json) {
    final rawSlots =
        (json['selectedSongUids'] as Map<String, dynamic>?) ?? const {};
    final slots = <MassSlot, String>{};
    for (final entry in rawSlots.entries) {
      slots[MassSlot.fromCode(entry.key)] = entry.value.toString();
    }
    return ConfirmedMassRecord(
      date: DateTime.parse(json['date'] as String),
      liturgicalTitle: (json['liturgicalTitle'] as String?) ?? '',
      selectedSongUids: slots,
      massOrdinaryComposer: json['massOrdinaryComposer'] as String?,
      note: (json['note'] as String?) ?? '',
    );
  }

  Map<String, dynamic> toJson() => {
        'date': formattedDate,
        'liturgicalTitle': liturgicalTitle,
        'selectedSongUids': {
          for (final entry in selectedSongUids.entries)
            entry.key.code: entry.value,
        },
        if (massOrdinaryComposer != null)
          'massOrdinaryComposer': massOrdinaryComposer,
        if (note.isNotEmpty) 'note': note,
      };
}

/// JSON-backed store for confirmed parish Sunday selections.
class SelectionHistoryStore {
  SelectionHistoryStore(this.filePath);

  final String filePath;

  Future<List<ConfirmedMassRecord>> loadAll() async {
    final raw = await readTextFile(filePath);
    if (raw == null || raw.trim().isEmpty) return const [];
    final decoded = jsonDecode(raw) as List<dynamic>;
    final records = decoded
        .map((e) => ConfirmedMassRecord.fromJson(e as Map<String, dynamic>))
        .toList()
      ..sort((a, b) => b.date.compareTo(a.date));
    return records;
  }

  Future<void> saveRecord(ConfirmedMassRecord record) async {
    final existing = (await loadAll())
        .where((r) => r.formattedDate != record.formattedDate)
        .toList();
    existing.add(record);
    existing.sort((a, b) => b.date.compareTo(a.date));

    const encoder = JsonEncoder.withIndent('  ');
    await writeTextFile(
      filePath,
      encoder.convert(existing.map((e) => e.toJson()).toList()),
    );
  }

  /// Deletes the saved selection record for [formattedDate] (`YYYY-MM-DD`).
  Future<void> deleteRecord(String formattedDate) async {
    final remaining = (await loadAll())
        .where((r) => r.formattedDate != formattedDate)
        .toList();

    const encoder = JsonEncoder.withIndent('  ');
    await writeTextFile(
      filePath,
      encoder.convert(remaining.map((e) => e.toJson()).toList()),
    );
  }

  /// Returns song UIDs used within [excludeWeeks] weeks prior to [targetDate].
  Future<Set<String>> recentSongUids(
    DateTime targetDate, {
    int excludeWeeks = 6,
  }) async {
    final all = await loadAll();
    final cutoff = targetDate.subtract(Duration(days: excludeWeeks * 7));
    final uids = <String>{};
    for (final rec in all) {
      if (rec.date.isBefore(targetDate) && !rec.date.isBefore(cutoff)) {
        uids.addAll(rec.selectedSongUids.values);
      }
    }
    return uids;
  }
}
