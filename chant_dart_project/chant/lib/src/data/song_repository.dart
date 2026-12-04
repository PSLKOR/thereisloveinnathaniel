import 'dart:convert';

import '../daily_mass/scripture_parser.dart';
import '../models/hymnal.dart';
import '../models/song.dart';
import 'file_io.dart';

/// Unified multi-hymnal repository loading 『나는 주님께 노래하리라』 and
/// extensible catalogs such as standard 『가톨릭 성가』.
class SongRepository {
  SongRepository({
    required List<Song> songs,
    required List<MassOrdinaryItem> massOrdinaryItems,
  })  : _songs = List.unmodifiable(songs),
        _ordinaryItems = List.unmodifiable(massOrdinaryItems);

  final List<Song> _songs;
  final List<MassOrdinaryItem> _ordinaryItems;

  /// Loads one or more catalog JSON strings (e.g. Flutter `rootBundle` assets)
  /// into a single [SongRepository].
  factory SongRepository.fromJsonStrings(Iterable<String> jsonStrings) {
    final songs = <Song>[];
    final ordinaryItems = <MassOrdinaryItem>[];

    for (final raw in jsonStrings) {
      if (raw.trim().isEmpty) continue;
      final decoded = jsonDecode(raw) as Map<String, dynamic>;

      final rawSongs = (decoded['songs'] as List<dynamic>?) ?? const [];
      for (final item in rawSongs) {
        songs.add(Song.fromJson(item as Map<String, dynamic>));
      }

      final rawOrdinary =
          (decoded['massOrdinary'] as List<dynamic>?) ?? const [];
      for (final item in rawOrdinary) {
        ordinaryItems
            .add(MassOrdinaryItem.fromJson(item as Map<String, dynamic>));
      }
    }

    return SongRepository(songs: songs, massOrdinaryItems: ordinaryItems);
  }

  /// Loads one or more catalog JSON files into a single [SongRepository].
  static Future<SongRepository> fromJsonFiles(List<String> filePaths) async {
    final contents = <String>[];

    for (final path in filePaths) {
      final raw = await readTextFile(path);
      if (raw != null) contents.add(raw);
    }

    return SongRepository.fromJsonStrings(contents);
  }

  /// All loaded general hymns across all enabled hymn books.
  List<Song> get allSongs => _songs;

  /// All loaded Mass Ordinary (장미사곡 / 미사곡) items.
  List<MassOrdinaryItem> get allMassOrdinaryItems => _ordinaryItems;

  /// Returns hymns filtered to the given set of [books].
  List<Song> songsInBooks(Set<HymnBookId> books) =>
      _songs.where((s) => books.contains(s.bookId)).toList(growable: false);

  /// Finds a specific hymn by book and number.
  Song? findByNumber(int songNo, {HymnBookId bookId = HymnBookId.najuno}) {
    for (final s in _songs) {
      if (s.bookId == bookId && s.songNo == songNo) return s;
    }
    return null;
  }

  /// Groups Mass Ordinary items by `(bookId, composer)`, excluding '기타'.
  List<MassOrdinarySet> massOrdinarySets({
    Set<HymnBookId>? books,
    bool includeMisc = false,
  }) {
    final grouped = <(HymnBookId, String), List<MassOrdinaryItem>>{};
    for (final item in _ordinaryItems) {
      if (books != null && !books.contains(item.bookId)) continue;
      if (!includeMisc && item.composer == '기타') continue;
      grouped.putIfAbsent((item.bookId, item.composer), () => []).add(item);
    }

    final sets = grouped.entries
        .map(
          (e) => MassOrdinarySet(
            bookId: e.key.$1,
            composer: e.key.$2,
            items: List.unmodifiable(
              e.value..sort((a, b) => a.songNo.compareTo(b.songNo)),
            ),
          ),
        )
        .toList()
      ..sort((a, b) {
        final bookCmp = a.bookId.index.compareTo(b.bookId.index);
        if (bookCmp != 0) return bookCmp;
        return a.startNo.compareTo(b.startNo);
      });

    return sets;
  }

  /// Miscellaneous Mass Ordinary items (e.g. 나주노 74~79 기타).
  List<MassOrdinaryItem> miscMassOrdinaryItems({
    HymnBookId bookId = HymnBookId.najuno,
  }) =>
      _ordinaryItems
          .where((e) => e.bookId == bookId && e.composer == '기타')
          .toList(growable: false);

  /// Searches hymns by song number, title substring, theme, or Bible citation
  /// (e.g., `"82"`, `"목자"`, `"시편 23"`, `"요한 15"`).
  List<Song> search(
    String query, {
    Set<HymnBookId>? books,
    int limit = 20,
  }) {
    final q = query.trim();
    if (q.isEmpty) return const [];

    final pool = books == null ? _songs : songsInBooks(books);

    // 1. Exact numeric lookup
    final asInt = int.tryParse(q);
    if (asInt != null) {
      return pool.where((s) => s.songNo == asInt).take(limit).toList();
    }

    // 2. Try Bible reference query (e.g. "시편 23", "요한 15,4")
    final parsedRefs = ScriptureParser.parseInline(q);

    final scored = <(Song, int)>[];
    final lowerQ = q.toLowerCase();

    for (final s in pool) {
      var score = 0;
      if (s.title.toLowerCase() == lowerQ) {
        score += 100;
      } else if (s.title.toLowerCase().contains(lowerQ)) {
        score += 60;
      }
      if ((s.subtitle ?? '').toLowerCase().contains(lowerQ)) {
        score += 30;
      }
      if (s.semanticSummary.toLowerCase().contains(lowerQ)) {
        score += 45;
      }
      if (s.themes.any((t) => t.contains(q))) {
        score += 35;
      }
      if (parsedRefs.isNotEmpty) {
        for (final qr in parsedRefs) {
          if (s.scriptureRefs.any((sr) => sr.overlaps(qr))) {
            score += 90;
          } else if (s.scriptureRefs.any((sr) => sr.sameChapter(qr))) {
            score += 55;
          }
        }
      }
      if (score > 0) scored.add((s, score));
    }

    scored.sort((a, b) {
      final cmp = b.$2.compareTo(a.$2);
      return cmp != 0 ? cmp : a.$1.songNo.compareTo(b.$1.songNo);
    });
    return scored.take(limit).map((e) => e.$1).toList(growable: false);
  }
}
