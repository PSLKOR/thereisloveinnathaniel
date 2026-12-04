import 'dart:convert';

import '../daily_mass/daily_mass_parser.dart';
import '../models/daily_mass.dart';
import '../models/hymnal.dart';
import 'file_io.dart';

/// A single song pick from historical parish Sunday records.
class ParishSongEntry {
  const ParishSongEntry({
    this.uid,
    this.songNo,
    required this.title,
    required this.bookId,
    required this.raw,
    this.avoidNext = false,
  });

  /// Canonical UID in catalog (`najuno:108`, `catholic_hymnal:89`), or null if external.
  final String? uid;
  final int? songNo;
  final String title;
  final String bookId;
  final String raw;
  final bool avoidNext;

  String get shortDisplay => songNo != null ? '$songNo $title' : title;

  factory ParishSongEntry.fromJson(Map<String, dynamic> json) {
    return ParishSongEntry(
      uid: json['uid'] as String?,
      songNo: (json['songNo'] as num?)?.toInt(),
      title: (json['title'] as String?) ?? '',
      bookId: (json['bookId'] as String?) ?? 'external',
      raw: (json['raw'] as String?) ?? '',
      avoidNext: (json['avoidNext'] as bool?) ?? false,
    );
  }
}

/// One historical Sunday/Solemnity Mass record from the parish archive.
class ParishSundayRecord {
  const ParishSundayRecord({
    required this.date,
    required this.liturgicalYear,
    required this.cycle,
    required this.liturgicalKey,
    required this.rawTitle,
    required this.slots,
  });

  final String date;
  final int liturgicalYear;
  final LectionaryCycle cycle;
  final String liturgicalKey;
  final String rawTitle;
  final Map<MassSlot, List<ParishSongEntry>> slots;

  List<ParishSongEntry> forSlot(MassSlot slot) => slots[slot] ?? const [];

  factory ParishSundayRecord.fromJson(Map<String, dynamic> json) {
    final rawSlots = (json['slots'] as Map<String, dynamic>?) ?? const {};
    final slotMap = <MassSlot, List<ParishSongEntry>>{};
    for (final slot in MassSlot.values) {
      final list = (rawSlots[slot.code] as List<dynamic>?) ?? const [];
      slotMap[slot] = list
          .map((e) => ParishSongEntry.fromJson(e as Map<String, dynamic>))
          .toList(growable: false);
    }
    return ParishSundayRecord(
      date: (json['date'] as String?) ?? '',
      liturgicalYear: (json['liturgicalYear'] as num?)?.toInt() ?? 0,
      cycle: LectionaryCycle.fromCode((json['cycle'] as String?) ?? 'A'),
      liturgicalKey: (json['liturgicalKey'] as String?) ?? '',
      rawTitle: (json['rawTitle'] as String?) ?? '',
      slots: slotMap,
    );
  }
}

/// Multi-year parish hymn archive (e.g. 12 years across 4 full 3-year cycles)
/// providing fast 3-year Lectionary cycle matching and parish familiarity stats.
class ParishArchive {
  ParishArchive({
    required List<ParishSundayRecord> records,
    this.parishName = '',
    this.fromDate = '',
    this.toDate = '',
  }) : _records = List.unmodifiable(records) {
    for (final rec in _records) {
      _byKey.putIfAbsent(rec.liturgicalKey, () => []).add(rec);
      for (final slot in MassSlot.values) {
        for (final entry in rec.forSlot(slot)) {
          final uid = entry.uid;
          if (uid == null) continue;
          if (entry.avoidNext) {
            _avoidedUids.add(uid);
            continue;
          }
          _totalPlayCounts[uid] = (_totalPlayCounts[uid] ?? 0) + 1;
          final slotMap = _slotPlayCounts.putIfAbsent(uid, () => {});
          slotMap[slot] = (slotMap[slot] ?? 0) + 1;
        }
      }
    }
  }

  final List<ParishSundayRecord> _records;
  final String parishName;
  final String fromDate;
  final String toDate;

  final Map<String, List<ParishSundayRecord>> _byKey = {};
  final Map<String, int> _totalPlayCounts = {};
  final Map<String, Map<MassSlot, int>> _slotPlayCounts = {};
  final Set<String> _avoidedUids = {};

  static final ParishArchive empty = ParishArchive(records: const []);

  factory ParishArchive.fromJsonString(String rawJson) {
    if (rawJson.trim().isEmpty) return ParishArchive.empty;
    final decoded = jsonDecode(rawJson) as Map<String, dynamic>;
    final rawRecords = (decoded['records'] as List<dynamic>?) ?? const [];
    final dateRange = (decoded['dateRange'] as Map<String, dynamic>?) ?? const {};
    return ParishArchive(
      records: rawRecords
          .map((e) => ParishSundayRecord.fromJson(e as Map<String, dynamic>))
          .toList(growable: false),
      parishName: (decoded['parishName'] as String?) ?? '',
      fromDate: (dateRange['from'] as String?) ?? '',
      toDate: (dateRange['to'] as String?) ?? '',
    );
  }

  static Future<ParishArchive> fromJsonFile(String filePath) async {
    final raw = await readTextFile(filePath);
    if (raw == null) return ParishArchive.empty;
    return ParishArchive.fromJsonString(raw);
  }

  List<ParishSundayRecord> get records => _records;
  int get length => _records.length;
  bool get isEmpty => _records.isEmpty;
  bool get isNotEmpty => _records.isNotEmpty;

  /// Total times [uid] was sung in the parish archive.
  int playCount(String uid) => _totalPlayCounts[uid] ?? 0;

  /// Times [uid] was sung in a specific [slot] in the parish archive.
  int slotPlayCount(String uid, MassSlot slot) =>
      _slotPlayCounts[uid]?[slot] ?? 0;

  /// Returns all historical parish Sundays matching [mass]'s liturgical day,
  /// sorted with same 3-year cycle records first, then newest first.
  List<ParishSundayRecord> matchingRecordsForMass(DailyMass mass) {
    final key = DailyMassParser.canonicalLiturgicalKey(mass.liturgicalTitle);
    if (key.isEmpty) return const [];
    final list = _byKey[key];
    if (list == null || list.isEmpty) return const [];

    final targetDateStr = mass.formattedDate;
    final filtered = list.where((r) => r.date != targetDateStr).toList();
    filtered.sort((a, b) {
      final aSame = a.cycle == mass.cycle ? 1 : 0;
      final bSame = b.cycle == mass.cycle ? 1 : 0;
      if (aSame != bSame) return bSame.compareTo(aSame);
      return b.date.compareTo(a.date);
    });
    return filtered;
  }

  /// Returns parish match signal for a candidate [songUid] on [mass] and [slot].
  ParishCycleMatch matchForSong(
    String songUid,
    DailyMass mass,
    MassSlot slot,
  ) {
    final matching = matchingRecordsForMass(mass);
    final sameCycleSameSlotYears = <int>[];
    final sameCycleOtherSlotYears = <int>[];
    final otherCycleSameSlotYears = <int>[];
    final otherCycleOtherSlotYears = <int>[];

    for (final rec in matching) {
      final inSameSlot = rec.forSlot(slot).any((e) => e.uid == songUid && !e.avoidNext);
      final inAnySlot = inSameSlot ||
          MassSlot.values.any(
            (s) => s != slot && rec.forSlot(s).any((e) => e.uid == songUid && !e.avoidNext),
          );
      if (!inAnySlot) continue;

      if (rec.cycle == mass.cycle) {
        if (inSameSlot) {
          sameCycleSameSlotYears.add(rec.liturgicalYear);
        } else {
          sameCycleOtherSlotYears.add(rec.liturgicalYear);
        }
      } else {
        if (inSameSlot) {
          otherCycleSameSlotYears.add(rec.liturgicalYear);
        } else {
          otherCycleOtherSlotYears.add(rec.liturgicalYear);
        }
      }
    }

    return ParishCycleMatch(
      sameCycleSameSlotYears: sameCycleSameSlotYears,
      sameCycleOtherSlotYears: sameCycleOtherSlotYears,
      otherCycleSameSlotYears: otherCycleSameSlotYears,
      otherCycleOtherSlotYears: otherCycleOtherSlotYears,
      totalPlayCount: playCount(songUid),
      slotPlayCount: slotPlayCount(songUid, slot),
      avoidedPreviously: _avoidedUids.contains(songUid),
    );
  }
}

/// Breakdown of how a song matches the parish's 3-year Lectionary cycle archive.
class ParishCycleMatch {
  const ParishCycleMatch({
    required this.sameCycleSameSlotYears,
    required this.sameCycleOtherSlotYears,
    required this.otherCycleSameSlotYears,
    required this.otherCycleOtherSlotYears,
    required this.totalPlayCount,
    required this.slotPlayCount,
    required this.avoidedPreviously,
  });

  final List<int> sameCycleSameSlotYears;
  final List<int> sameCycleOtherSlotYears;
  final List<int> otherCycleSameSlotYears;
  final List<int> otherCycleOtherSlotYears;
  final int totalPlayCount;
  final int slotPlayCount;
  final bool avoidedPreviously;

  bool get hasSameCycleMatch =>
      sameCycleSameSlotYears.isNotEmpty || sameCycleOtherSlotYears.isNotEmpty;

  bool get hasAnyKeyMatch =>
      hasSameCycleMatch ||
      otherCycleSameSlotYears.isNotEmpty ||
      otherCycleOtherSlotYears.isNotEmpty;

  /// Computes a bounded parish/cycle score (0 ~ 22) without overriding hard rules.
  double computeScore() {
    var score = 0.0;
    if (sameCycleSameSlotYears.isNotEmpty) {
      // Exact 3-year cycle twin in the exact same Mass slot!
      score += 14.0 + ((sameCycleSameSlotYears.length - 1) * 2.5).clamp(0.0, 5.0);
    } else if (sameCycleOtherSlotYears.isNotEmpty) {
      score += 9.5 + ((sameCycleOtherSlotYears.length - 1) * 1.5).clamp(0.0, 3.0);
    } else if (otherCycleSameSlotYears.isNotEmpty) {
      score += 7.5 + ((otherCycleSameSlotYears.length - 1) * 1.5).clamp(0.0, 3.0);
    } else if (otherCycleOtherSlotYears.isNotEmpty) {
      score += 4.0;
    }

    // Gentle familiarity bonus for well-known parish hymns (capped so fresh songs can still win).
    if (totalPlayCount >= 8) {
      score += 3.5;
    } else if (totalPlayCount >= 3) {
      score += 2.0;
    } else if (totalPlayCount >= 1) {
      score += 1.0;
    }

    if (avoidedPreviously) {
      score -= 6.0;
    }

    return score.clamp(-6.0, 22.0);
  }

  /// Human-readable rationale fragment if this song matched the parish archive.
  String? describeReason(LectionaryCycle cycle) {
    if (sameCycleSameSlotYears.isNotEmpty) {
      final yrs = sameCycleSameSlotYears.take(3).join('·');
      return '3년 주기(${cycle.koreanName}) 본당 동일 순서 이력($yrs년)';
    }
    if (sameCycleOtherSlotYears.isNotEmpty) {
      final yrs = sameCycleOtherSlotYears.take(3).join('·');
      return '3년 주기(${cycle.koreanName}) 본당 같은 주일 이력($yrs년)';
    }
    if (otherCycleSameSlotYears.isNotEmpty) {
      final yrs = otherCycleSameSlotYears.take(3).join('·');
      return '역대 본당 동일 주일·순서 이력($yrs년)';
    }
    if (totalPlayCount >= 5) {
      return '본당 애창곡(역대 $totalPlayCount회)';
    }
    return null;
  }
}
