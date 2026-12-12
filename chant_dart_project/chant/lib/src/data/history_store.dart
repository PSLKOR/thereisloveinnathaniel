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
    final rawDate = json['date'];
    final date = rawDate is String ? DateTime.tryParse(rawDate) : null;
    if (date == null) {
      // Caller (loadAll) skips this record instead of failing the app.
      throw FormatException('Invalid history record date: $rawDate');
    }
    final rawSlots = json['selectedSongUids'];
    final slots = <MassSlot, String>{};
    if (rawSlots is Map) {
      for (final entry in rawSlots.entries) {
        final value = entry.value;
        if (value is! String || value.isEmpty) continue;
        try {
          slots[MassSlot.fromCode(entry.key.toString())] = value;
        } on ArgumentError {
          // Unknown slot code (e.g. from a newer app version): skip only
          // that entry, keep the rest of the record.
          continue;
        }
      }
    }
    final title = json['liturgicalTitle'];
    final composer = json['massOrdinaryComposer'];
    final note = json['note'];
    return ConfirmedMassRecord(
      date: date,
      liturgicalTitle: title is String ? title : '',
      selectedSongUids: slots,
      massOrdinaryComposer: composer is String ? composer : null,
      note: note is String ? note : '',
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

  /// Records skipped as corrupted during the most recent [loadAll].
  int lastSkippedCount = 0;

  /// Whether the most recent [loadAll] recovered from the `.bak` backup.
  bool lastLoadRecoveredFromBackup = false;

  String get _backupPath => '$filePath.bak';

  /// Parses [raw] record-by-record, skipping corrupted entries.
  /// Returns null when [raw] is not a JSON list at all.
  List<ConfirmedMassRecord>? _tryParse(String? raw) {
    if (raw == null || raw.trim().isEmpty) return const [];
    Object? decoded;
    try {
      decoded = jsonDecode(raw);
    } catch (_) {
      return null;
    }
    if (decoded is! List) return null;
    final records = <ConfirmedMassRecord>[];
    var skipped = 0;
    for (final entry in decoded) {
      try {
        if (entry is! Map) {
          skipped++;
          continue;
        }
        records.add(
          ConfirmedMassRecord.fromJson(Map<String, dynamic>.from(entry)),
        );
      } catch (_) {
        skipped++;
      }
    }
    lastSkippedCount = skipped;
    records.sort((a, b) => b.date.compareTo(a.date));
    return records;
  }

  Future<List<ConfirmedMassRecord>> loadAll() async {
    lastSkippedCount = 0;
    lastLoadRecoveredFromBackup = false;
    String? raw;
    try {
      raw = await readTextFile(filePath);
    } catch (_) {
      raw = null;
    }
    final parsed = _tryParse(raw);
    if (parsed != null) return parsed;
    // Main file is corrupted as a whole: try the backup, else start empty
    // rather than failing app initialization.
    try {
      final backupRaw = await readTextFile(_backupPath);
      final recovered = _tryParse(backupRaw);
      if (recovered != null && backupRaw != null && backupRaw.trim().isNotEmpty) {
        lastLoadRecoveredFromBackup = true;
        return recovered;
      }
    } catch (_) {
      // Fall through to empty history.
    }
    return const [];
  }

  Future<void> _writeAll(List<ConfirmedMassRecord> records) async {
    // Keep the previous parseable contents as a backup for recovery.
    // A corrupted current file must not overwrite a good backup.
    try {
      final currentRaw = await readTextFile(filePath);
      if (currentRaw != null &&
          currentRaw.trim().isNotEmpty &&
          _tryParse(currentRaw) != null) {
        await writeTextFile(_backupPath, currentRaw);
      }
    } catch (_) {
      // Backup is best-effort; still write the new history below.
    }
    const encoder = JsonEncoder.withIndent('  ');
    await writeTextFile(
      filePath,
      encoder.convert(records.map((e) => e.toJson()).toList()),
    );
  }

  Future<void> saveRecord(ConfirmedMassRecord record) async {
    final existing = (await loadAll())
        .where((r) => r.formattedDate != record.formattedDate)
        .toList();
    existing.add(record);
    existing.sort((a, b) => b.date.compareTo(a.date));
    await _writeAll(existing);
  }

  /// Deletes the saved selection record for [formattedDate] (`YYYY-MM-DD`).
  Future<void> deleteRecord(String formattedDate) async {
    final remaining = (await loadAll())
        .where((r) => r.formattedDate != formattedDate)
        .toList();
    await _writeAll(remaining);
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
