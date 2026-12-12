import 'package:chant/chant.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';

import '../services/app_paths.dart';

/// Preset hymn-book mode for quick toolbar toggling.
enum BookSelectionMode {
  najuno('나주노'),
  both('교차 선곡'),
  catholic('가톨릭 성가'),
  custom('순서별 지정');

  const BookSelectionMode(this.label);
  final String label;
}

/// Central application controller bridging the `chant` Dart domain library
/// with the Flutter UI across Windows, iOS, and Android.
class ChantController extends ChangeNotifier {
  ChantController({
    SongRepository? initialRepository,
    DailyMassBundle? initialMassBundle,
    ParishArchive? initialParishArchive,
    this._historyStore,
    this._massClient,
    this._autoFetchOnline = true,
  }) : _repo = initialRepository,
       _massBundle = initialMassBundle ?? DailyMassBundle.empty,
       _parishArchive = initialParishArchive ?? ParishArchive.empty;

  final bool _autoFetchOnline;
  SongRepository? _repo;
  DailyMassBundle _massBundle;
  ParishArchive _parishArchive;
  SelectionHistoryStore? _historyStore;
  DailyMassClient? _massClient;

  bool _isInitializing = true;
  bool _isLoadingMass = false;
  String? _initError;
  String? _statusNotice;
  bool _isOfflineFallback = false;
  bool _isFromLocalBundle = false;

  DateTime _selectedDate = DailyMassClient.nextSunday();
  DailyMass? _dailyMass;
  MassRecommendation? _recommendation;

  int _candidatesPerSlot = 4;
  int _excludeWeeks = 6;
  bool _useParishArchive = true;
  BookSelectionMode _bookMode = BookSelectionMode.najuno;
  Map<MassSlot, Set<HymnBookId>> _slotBookOverrides = {};

  final Map<MassSlot, Song> _confirmedSongs = {};
  final Map<MassSlot, Set<String>> _rerollExcludedBySlot = {
    for (final slot in MassSlot.values) slot: <String>{},
  };
  String? _selectedOrdinaryComposer;

  List<ConfirmedMassRecord> _history = const [];
  Set<String> _recentUids = const {};

  // --- Public Getters ---

  bool get isInitializing => _isInitializing;
  bool get isLoadingMass => _isLoadingMass;
  String? get initError => _initError;
  String? get statusNotice => _statusNotice;
  bool get isOfflineFallback => _isOfflineFallback;
  bool get isFromLocalBundle => _isFromLocalBundle;
  DailyMassBundle get massBundle => _massBundle;
  ParishArchive get parishArchive => _parishArchive;
  bool get useParishArchive => _useParishArchive;

  /// Historical parish Sunday records matching the currently loaded Mass,
  /// sorted with exact 3-year cycle twins first.
  List<ParishSundayRecord> get matchingParishHistory {
    final mass = _dailyMass;
    if (mass == null || _parishArchive.isEmpty) return const [];
    return _parishArchive.matchingRecordsForMass(mass);
  }

  SongRepository? get repository => _repo;
  DateTime get selectedDate => _selectedDate;
  DailyMass? get dailyMass => _dailyMass;
  MassRecommendation? get recommendation => _recommendation;

  int get candidatesPerSlot => _candidatesPerSlot;
  int get excludeWeeks => _excludeWeeks;
  BookSelectionMode get bookMode => _bookMode;
  Map<MassSlot, Set<HymnBookId>> get slotBookOverrides =>
      Map.unmodifiable(_slotBookOverrides);

  Map<MassSlot, Song> get confirmedSongs => Map.unmodifiable(_confirmedSongs);
  String? get selectedOrdinaryComposer => _selectedOrdinaryComposer;
  List<ConfirmedMassRecord> get history => _history;
  Set<String> get recentUids => _recentUids;

  LiturgicalColor get currentLiturgicalColor =>
      _dailyMass?.color ?? LiturgicalColor.violet;

  CrossBookPolicy get crossBookPolicy {
    return switch (_bookMode) {
      BookSelectionMode.najuno => CrossBookPolicy.najunoOnly,
      BookSelectionMode.both => CrossBookPolicy.crossBoth,
      BookSelectionMode.catholic => CrossBookPolicy.catholicOnly,
      BookSelectionMode.custom => CrossBookPolicy(
          defaultBooks: const {HymnBookId.najuno},
          slotOverrides: _slotBookOverrides,
        ),
    };
  }

  /// Loads bundled catalogs, parish selection history, and the upcoming Sunday.
  Future<void> initialize() async {
    _isInitializing = true;
    _initError = null;
    notifyListeners();

    try {
      if (_repo == null) {
        final najunoJson =
            await rootBundle.loadString('assets/data/najuno_catalog.json');
        final catholicJson = await rootBundle
            .loadString('assets/data/catholic_hymnal_sample.json');
        _repo = SongRepository.fromJsonStrings([najunoJson, catholicJson]);
      }

      if (_massBundle.isEmpty) {
        try {
          final bundleJson =
              await rootBundle.loadString('assets/data/daily_mass_bundle.json');
          _massBundle = DailyMassBundle.fromJsonString(bundleJson);
        } catch (_) {
          // Optional asset: fall back cleanly to online/manual if absent.
        }
      }

      if (_parishArchive.isEmpty) {
        try {
          final archiveJson =
              await rootBundle.loadString('assets/data/parish_archive.json');
          _parishArchive = ParishArchive.fromJsonString(archiveJson);
        } catch (_) {
          // Optional asset: continue cleanly without parish archive if absent.
        }
      }

      _historyStore ??= SelectionHistoryStore(AppPaths.historyFilePath());
      if (_autoFetchOnline) {
        _massClient ??= DailyMassClient(
          cacheDir: AppPaths.missaCacheDirPath(),
          baseUrl: _resolveMissaBaseUrl(),
        );
      }

      try {
        _history = await _historyStore!.loadAll();
        _recentUids = await _historyStore!.recentSongUids(
          _selectedDate,
          excludeWeeks: _excludeWeeks,
        );
      } catch (_) {
        // Corrupted/unreadable history must not block app startup.
        _history = const [];
        _recentUids = const {};
      }

      _isInitializing = false;
      notifyListeners();

      await loadDate(_selectedDate);
    } catch (e) {
      _initError = '카탈로그 초기화에 실패했습니다: $e';
      _isInitializing = false;
      notifyListeners();
    }
  }

  /// Loads Daily Mass for [date]:
  /// 1) Instant lookup from bundled 1-year CBCK JSON (`daily_mass_bundle.json`)
  /// 2) Live fetch from `missa.cbck.or.kr` (or local proxy) if outside bundle or forced refresh
  /// 3) Offline seasonal fallback if both are unavailable.
  Future<void> loadDate(DateTime date, {bool forceRefresh = false}) async {
    final normalized = DateTime(date.year, date.month, date.day);
    _selectedDate = normalized;
    _isLoadingMass = true;
    _statusNotice = null;
    _isOfflineFallback = false;
    _isFromLocalBundle = false;
    _clearRerollExclusions();
    notifyListeners();

    if (_historyStore != null) {
      _recentUids = await _historyStore!.recentSongUids(
        normalized,
        excludeWeeks: _excludeWeeks,
      );
    }

    final bundled = _massBundle.findByDate(normalized);
    DailyMass mass;

    if (!forceRefresh && bundled != null) {
      mass = bundled;
      _isFromLocalBundle = true;
      _isOfflineFallback = false;
    } else if (_autoFetchOnline && _massClient != null) {
      try {
        mass = await _massClient!
            .fetchByDate(normalized, forceRefresh: forceRefresh)
            .timeout(const Duration(seconds: 12));
        _isFromLocalBundle = false;
        _isOfflineFallback = false;
      } catch (_) {
        if (bundled != null) {
          mass = bundled;
          _isFromLocalBundle = true;
          _isOfflineFallback = false;
          _statusNotice =
              '실시간 새로고침에 실패하여 내장된 매일미사 JSON(${_massBundle.fromDate} ~ ${_massBundle.toDate}) 데이터를 사용합니다.';
        } else {
          mass = _buildOfflineFallbackMass(normalized);
          _isOfflineFallback = true;
          _statusNotice = kIsWeb
              ? '선택한 날짜는 내장 매일미사 범위(${_massBundle.fromDate} ~ ${_massBundle.toDate}) 밖이며 웹 CORS로 온라인 조회가 차단되었습니다. 상단 [직접 입력]을 사용해 주세요.'
              : '매일미사 온라인 연결이 원활하지 않아 오프라인 기본 전례로 불러왔습니다. 상단 [직접 입력]으로 독서·복음을 지정할 수 있습니다.';
        }
      }
    } else if (bundled != null) {
      mass = bundled;
      _isFromLocalBundle = true;
      _isOfflineFallback = false;
    } else {
      mass = _buildOfflineFallbackMass(normalized);
      _isOfflineFallback = true;
    }

    _dailyMass = mass;
    _recomputeRecommendation(resetConfirmed: true);
    _isLoadingMass = false;
    notifyListeners();
  }

  /// Applies a user-authored offline/special Mass (FR-01 fallback mode).
  Future<void> applyManualMass(DailyMass mass) async {
    _selectedDate = DateTime(mass.date.year, mass.date.month, mass.date.day);
    _dailyMass = mass;
    _isFromLocalBundle = false;
    _isOfflineFallback = true;
    _statusNotice = '수동 입력 모드(${mass.liturgicalTitle})로 추천 결과를 생성했습니다.';
    _clearRerollExclusions();
    if (_historyStore != null) {
      _recentUids = await _historyStore!.recentSongUids(
        _selectedDate,
        excludeWeeks: _excludeWeeks,
      );
    }
    _recomputeRecommendation(resetConfirmed: true);
    notifyListeners();
  }

  /// Jumps by [weeksDelta] Sundays (e.g. -1 or +1).
  Future<void> shiftWeeks(int weeksDelta) async {
    final target = _selectedDate.add(Duration(days: weeksDelta * 7));
    await loadDate(target);
  }

  /// Updates hymn-book mode (나주노 / 교차 선곡 / 가톨릭 성가 / 순서별 지정).
  void setBookMode(BookSelectionMode mode) {
    if (_bookMode == mode) return;
    _bookMode = mode;
    if (mode == BookSelectionMode.custom && _slotBookOverrides.isEmpty) {
      _slotBookOverrides = {
        MassSlot.entrance: {HymnBookId.catholicHymnal},
        MassSlot.offertory: {HymnBookId.najuno},
        MassSlot.communion: {HymnBookId.catholicHymnal},
        MassSlot.recessional: {HymnBookId.najuno},
      };
    }
    _clearRerollExclusions();
    _recomputeRecommendation(resetConfirmed: true);
    notifyListeners();
  }

  /// Sets per-slot hymn book overrides for cross-book selection.
  void setSlotBookOverrides(Map<MassSlot, Set<HymnBookId>> overrides) {
    _slotBookOverrides = {
      for (final e in overrides.entries) e.key: Set<HymnBookId>.from(e.value),
    };
    _bookMode = BookSelectionMode.custom;
    _clearRerollExclusions();
    _recomputeRecommendation(resetConfirmed: true);
    notifyListeners();
  }

  /// Adjusts candidate count per slot (3~6).
  void setCandidatesPerSlot(int count) {
    final clamped = count.clamp(3, 6);
    if (_candidatesPerSlot == clamped) return;
    _candidatesPerSlot = clamped;
    _recomputeRecommendation(resetConfirmed: false);
    notifyListeners();
  }

  /// Toggles whether the 12-year parish archive & 3-year cycle boost is applied.
  void setUseParishArchive(bool enabled) {
    if (_useParishArchive == enabled) return;
    _useParishArchive = enabled;
    _clearRerollExclusions();
    _recomputeRecommendation(resetConfirmed: true);
    notifyListeners();
  }

  /// Adjusts N-week history deduplication window (0~12 weeks).
  Future<void> setExcludeWeeks(int weeks) async {
    final clamped = weeks.clamp(0, 12);
    if (_excludeWeeks == clamped) return;
    _excludeWeeks = clamped;
    if (_historyStore != null) {
      _recentUids = clamped == 0
          ? const {}
          : await _historyStore!.recentSongUids(
              _selectedDate,
              excludeWeeks: clamped,
            );
    }
    _recomputeRecommendation(resetConfirmed: false);
    notifyListeners();
  }

  /// Confirms [song] for [slot].
  void selectSongForSlot(MassSlot slot, Song song) {
    _confirmedSongs[slot] = song;
    notifyListeners();
  }

  /// Selects a Mass Ordinary composer for the current Sunday.
  void selectOrdinaryComposer(String composer) {
    _selectedOrdinaryComposer = composer;
    notifyListeners();
  }

  /// Rerolls a single [slot], excluding currently shown candidates in that slot.
  void rerollSlot(MassSlot slot) {
    final rec = _recommendation;
    if (rec == null || _repo == null || _dailyMass == null) return;

    final currentUids = rec.forSlot(slot).map((c) => c.song.uid);
    _rerollExcludedBySlot[slot]!.addAll(currentUids);

    // If too many songs were excluded and we get empty results, reset this slot's exclusions.
    final nextRec = _buildRecommendationWithExclusions();
    if (nextRec.forSlot(slot).isEmpty) {
      _rerollExcludedBySlot[slot]!.clear();
      _recommendation = _buildRecommendationWithExclusions();
    } else {
      // Keep the other slots intact and update only [slot].
      final updatedMap = <MassSlot, List<HymnCandidate>>{
        for (final s in MassSlot.values)
          s: s == slot ? nextRec.forSlot(slot) : rec.forSlot(s),
      };
      _recommendation = MassRecommendation(
        dailyMass: rec.dailyMass,
        candidatesBySlot: updatedMap,
        massOrdinaryRecommendations: rec.massOrdinaryRecommendations,
        appliedRules: rec.appliedRules,
      );
    }

    final slotList = _recommendation!.forSlot(slot);
    if (slotList.isNotEmpty) {
      _confirmedSongs[slot] = slotList.first.song;
    }
    notifyListeners();
  }

  /// Rerolls all 4 slots, excluding the currently displayed 16 candidates.
  void rerollAllSlots() {
    final rec = _recommendation;
    if (rec == null || _repo == null || _dailyMass == null) return;

    for (final slot in MassSlot.values) {
      _rerollExcludedBySlot[slot]!
          .addAll(rec.forSlot(slot).map((c) => c.song.uid));
    }

    var nextRec = _buildRecommendationWithExclusions();
    final anyEmpty =
        MassSlot.values.any((s) => nextRec.forSlot(s).isEmpty);
    if (anyEmpty) {
      _clearRerollExclusions();
      nextRec = _buildRecommendationWithExclusions();
    }
    _recommendation = nextRec;
    for (final slot in MassSlot.values) {
      final list = nextRec.forSlot(slot);
      if (list.isNotEmpty) {
        _confirmedSongs[slot] = list.first.song;
      }
    }
    notifyListeners();
  }

  /// Validates a song against the current Sunday's liturgical rules.
  List<LiturgicalWarning> validateSong(Song song, {MassSlot? slot}) {
    if (_repo == null || _dailyMass == null) return const [];
    return HymnRecommender(_repo!).validateManualPick(
      song,
      _dailyMass!,
      slot: slot,
      recentUids: _recentUids,
    );
  }

  /// Returns warnings for all currently confirmed 4 songs.
  Map<MassSlot, List<LiturgicalWarning>> get confirmedWarnings {
    final map = <MassSlot, List<LiturgicalWarning>>{};
    for (final slot in MassSlot.values) {
      final song = _confirmedSongs[slot];
      if (song != null) {
        map[slot] = validateSong(song, slot: slot);
      } else {
        map[slot] = const [];
      }
    }
    return map;
  }

  /// Searches or browses the full hymn catalog.
  List<Song> searchCatalog(
    String query, {
    Set<HymnBookId>? books,
    LiturgicalSeason? seasonFilter,
    bool onlyScriptureIndexed = false,
    int limit = 80,
  }) {
    final repo = _repo;
    if (repo == null) return const [];

    List<Song> base;
    if (query.trim().isEmpty) {
      base = books == null ? repo.allSongs : repo.songsInBooks(books);
    } else {
      base = repo.search(query, books: books, limit: 200);
    }

    return base.where((s) {
      if (seasonFilter != null && !s.seasons.contains(seasonFilter)) {
        return false;
      }
      if (onlyScriptureIndexed && s.scriptureRefs.isEmpty) {
        return false;
      }
      return true;
    }).take(limit).toList(growable: false);
  }

  /// Recommends Mass Ordinary sets for a given [season] and [books].
  List<MassOrdinaryRecommendation> ordinaryForSeason(
    LiturgicalSeason season, {
    Set<HymnBookId> books = const {
      HymnBookId.najuno,
      HymnBookId.catholicHymnal,
    },
  }) {
    final repo = _repo;
    if (repo == null) return const [];
    final probeMass = (_dailyMass != null && _dailyMass!.season == season)
        ? _dailyMass!
        : DailyMassClient.fromManualInput(
            date: _selectedDate,
            liturgicalTitle: '${season.koreanName} 주일',
            season: season,
          );
    return MassOrdinaryRecommender(repo)
        .recommend(probeMass, books: books, limit: 15);
  }

  /// Resolves a song UID like `najuno:82` or `catholic_hymnal:89` to a [Song].
  Song? findSongByUid(String uid) {
    final repo = _repo;
    if (repo == null) return null;
    final parts = uid.split(':');
    if (parts.length != 2) return null;
    final book = HymnBookId.fromCode(parts[0]);
    final no = int.tryParse(parts[1]);
    if (no == null) return null;
    return repo.findByNumber(no, bookId: book);
  }

  /// Saves the currently confirmed 4 songs + Mass Ordinary to parish history.
  Future<ConfirmedMassRecord?> saveCurrentToHistory({String note = ''}) async {
    final mass = _dailyMass;
    final store = _historyStore;
    if (mass == null || store == null) return null;

    final selectedUids = <MassSlot, String>{};
    for (final slot in MassSlot.values) {
      final song = _confirmedSongs[slot];
      if (song != null) {
        selectedUids[slot] = song.uid;
      }
    }

    final record = ConfirmedMassRecord(
      date: mass.date,
      liturgicalTitle: mass.liturgicalTitle,
      selectedSongUids: selectedUids,
      massOrdinaryComposer: _selectedOrdinaryComposer,
      note: note,
    );

    await store.saveRecord(record);
    _history = await store.loadAll();
    _recentUids = _excludeWeeks == 0
        ? const {}
        : await store.recentSongUids(
            _selectedDate,
            excludeWeeks: _excludeWeeks,
          );
    notifyListeners();
    return record;
  }

  /// Deletes a saved selection record from parish history.
  Future<void> deleteHistoryRecord(String formattedDate) async {
    final store = _historyStore;
    if (store == null) return;
    await store.deleteRecord(formattedDate);
    _history = await store.loadAll();
    _recentUids = _excludeWeeks == 0
        ? const {}
        : await store.recentSongUids(
            _selectedDate,
            excludeWeeks: _excludeWeeks,
          );
    notifyListeners();
  }

  /// Formats confirmed songs for KakaoTalk / Band sharing.
  String exportKakao() {
    final rec = _recommendation;
    if (rec == null) return '';
    return _withPreferredOrdinary(
      ExportFormatter.formatKakaoShare(rec, chosen: _confirmedSongs),
    );
  }

  /// Formats confirmed songs as a compact bulletin table.
  String exportBulletin() {
    final rec = _recommendation;
    if (rec == null) return '';
    return ExportFormatter.formatBulletinTable(rec, chosen: _confirmedSongs);
  }

  /// Formats the full 4×4 detailed report.
  String exportDetailed() {
    final rec = _recommendation;
    if (rec == null) return '';
    return ExportFormatter.formatDetailedReport(rec);
  }

  /// Formats a historical record for KakaoTalk sharing.
  String formatHistoryRecordKakao(ConfirmedMassRecord record) {
    final buf = StringBuffer();
    buf.writeln('✝️ ${record.formattedDate} ${record.liturgicalTitle} 성가표');
    buf.writeln('');
    for (final slot in MassSlot.values) {
      final uid = record.selectedSongUids[slot];
      if (uid == null) continue;
      final song = findSongByUid(uid);
      final label = song != null ? song.displayLabel : uid;
      final extra = [
        if (song?.pdfPageStart != null) 'p.${song!.pdfPageStart}',
      ];
      final suffix = extra.isEmpty ? '' : ' (${extra.join(', ')})';
      buf.writeln('• ${slot.shortLabel}: $label$suffix');
    }
    if (record.massOrdinaryComposer != null &&
        record.massOrdinaryComposer!.isNotEmpty) {
      buf.writeln('');
      buf.writeln('🎵 장미사곡: ${record.massOrdinaryComposer}');
    }
    if (record.note.isNotEmpty) {
      buf.writeln('📝 메모: ${record.note}');
    }
    return buf.toString().trimRight();
  }

  // --- Internal helpers ---

  static String _resolveMissaBaseUrl() {
    const configured = String.fromEnvironment('MISSA_PROXY_URL');
    if (configured.isNotEmpty) return configured;
    if (kIsWeb) {
      return '${Uri.base.origin}/api/missa';
    }
    return 'https://missa.cbck.or.kr/DailyMissa';
  }

  void _clearRerollExclusions() {
    for (final set in _rerollExcludedBySlot.values) {
      set.clear();
    }
  }

  MassRecommendation _buildRecommendationWithExclusions() {
    final allExcluded = <String>{
      ..._recentUids,
      for (final set in _rerollExcludedBySlot.values) ...set,
    };
    return HymnRecommender(
      _repo!,
      parishArchive: _parishArchive,
    ).recommend(
      _dailyMass!,
      candidatesPerSlot: _candidatesPerSlot,
      crossBookPolicy: crossBookPolicy,
      excludedSongUids: allExcluded,
      ordinaryLimit: 3,
      useParishArchive: _useParishArchive,
    );
  }

  void _recomputeRecommendation({required bool resetConfirmed}) {
    if (_repo == null || _dailyMass == null) return;
    final rec = _buildRecommendationWithExclusions();
    _recommendation = rec;

    if (resetConfirmed) {
      _confirmedSongs.clear();
      for (final slot in MassSlot.values) {
        final candidates = rec.forSlot(slot);
        if (candidates.isNotEmpty) {
          _confirmedSongs[slot] = candidates.first.song;
        }
      }
      if (rec.massOrdinaryRecommendations.isNotEmpty) {
        _selectedOrdinaryComposer =
            rec.massOrdinaryRecommendations.first.set.composer;
      }
    } else {
      for (final slot in MassSlot.values) {
        if (!_confirmedSongs.containsKey(slot)) {
          final candidates = rec.forSlot(slot);
          if (candidates.isNotEmpty) {
            _confirmedSongs[slot] = candidates.first.song;
          }
        }
      }
    }
  }

  /// Infers a reasonable liturgical fallback when offline.
  DailyMass _buildOfflineFallbackMass(DateTime date) {
    final season = switch (date.month) {
      12 => date.day >= 25
          ? LiturgicalSeason.christmas
          : LiturgicalSeason.advent,
      1 => date.day <= 10
          ? LiturgicalSeason.christmas
          : LiturgicalSeason.ordinary,
      3 => LiturgicalSeason.lent,
      4 || 5 => LiturgicalSeason.easter,
      _ => LiturgicalSeason.ordinary,
    };

    return switch (season) {
      LiturgicalSeason.advent => DailyMassClient.fromManualInput(
          date: date,
          liturgicalTitle: '대림 시기 주일 (오프라인)',
          season: LiturgicalSeason.advent,
          firstReadingCitation: '이사 40,1-5',
          psalmCitation: '시편 85',
          gospelCitation: '마르 1,1-8',
          summaryText: '주님의 길을 닦아라. 깨어 기다리며 주님을 맞이하라.',
        ),
      LiturgicalSeason.christmas => DailyMassClient.fromManualInput(
          date: date,
          liturgicalTitle: '성탄 시기 주일 (오프라인)',
          season: LiturgicalSeason.christmas,
          firstReadingCitation: '이사 9,1-6',
          psalmCitation: '시편 96',
          gospelCitation: '루카 2,1-14',
          summaryText: '지극히 높은 곳에서는 하느님께 영광, 땅에서는 평화.',
        ),
      LiturgicalSeason.lent => DailyMassClient.fromManualInput(
          date: date,
          liturgicalTitle: '사순 시기 주일 (오프라인)',
          season: LiturgicalSeason.lent,
          firstReadingCitation: '창세 9,8-15',
          psalmCitation: '시편 51',
          gospelCitation: '마르 1,12-15',
          summaryText: '회개하고 복음을 믿어라. 십자가와 자비의 길.',
        ),
      LiturgicalSeason.easter => DailyMassClient.fromManualInput(
          date: date,
          liturgicalTitle: '부활 시기 주일 (오프라인)',
          season: LiturgicalSeason.easter,
          firstReadingCitation: '사도 4,8-12',
          psalmCitation: '시편 23',
          gospelCitation: '요한 10,7-18',
          summaryText: '나는 착한 목자다. 부활하신 주님의 생명과 평화.',
        ),
      LiturgicalSeason.ordinary => DailyMassClient.fromManualInput(
          date: date,
          liturgicalTitle: '연중 시기 주일 (오프라인)',
          season: LiturgicalSeason.ordinary,
          firstReadingCitation: '이사 55,1-3',
          psalmCitation: '시편 23',
          gospelCitation: '요한 6,35-51',
          summaryText: '나는 생명의 빵이다. 주님 안에 머물며 세상에 사랑을 전하라.',
        ),
    };
  }

  String _withPreferredOrdinary(String kakaoText) {
    final composer = _selectedOrdinaryComposer;
    final rec = _recommendation;
    if (composer == null || rec == null) return kakaoText;
    final top = rec.massOrdinaryRecommendations.isNotEmpty
        ? rec.massOrdinaryRecommendations.first
        : null;
    if (top != null && top.set.composer == composer) return kakaoText;

    final match = rec.massOrdinaryRecommendations
        .where((r) => r.set.composer == composer)
        .firstOrNull;
    if (match == null) return kakaoText;
    return kakaoText.replaceFirst(
      RegExp(r'🎵 장미사곡:.*'),
      '🎵 장미사곡: ${match.set.composer} (${match.set.bookId.shortName} ${match.set.startNo}~${match.set.endNo})',
    );
  }

  @override
  void dispose() {
    _massClient?.close();
    super.dispose();
  }
}
