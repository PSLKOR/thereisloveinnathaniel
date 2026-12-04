import '../daily_mass/daily_mass_parser.dart';
import '../data/parish_archive.dart';
import '../data/song_repository.dart';
import '../models/daily_mass.dart';
import '../models/hymnal.dart';
import '../models/recommendation.dart';
import '../models/song.dart';
import 'liturgical_rules.dart';
import 'mass_ordinary_recommender.dart';

/// 4-Step liturgical Sunday Mass hymn recommender:
/// - Step 1: Liturgical season & solemnity/feast rank recognition
/// - Step 2: Forbidden words & seasonal theme filtering (Lent/Advent/Easter)
/// - Step 3: Entrance/Communion antiphon + 1st Reading/Gospel keyword &
///   scripture/subject-index matching (maximizing Gospel weight in Ordinary Time)
/// - Step 4: Rite-specific slot assignment (Entrance: season/feast & entrance
///   antiphon; Offertory: season & Gospel, strictly NO Eucharistic hymns;
///   Communion: Gospel meditation & communion antiphon; Recessional: mission)
class HymnRecommender {
  HymnRecommender(
    this.repository, {
    LiturgicalRuleEngine? ruleEngine,
    MassOrdinaryRecommender? ordinaryRecommender,
    ParishArchive? parishArchive,
  })  : _rules = ruleEngine ?? const LiturgicalRuleEngine(),
        _ordinaryRecommender =
            ordinaryRecommender ?? MassOrdinaryRecommender(repository),
        _parishArchive = parishArchive ?? ParishArchive.empty;

  final SongRepository repository;
  final LiturgicalRuleEngine _rules;
  final MassOrdinaryRecommender _ordinaryRecommender;
  final ParishArchive _parishArchive;

  /// Generates a complete [MassRecommendation] for [mass].
  MassRecommendation recommend(
    DailyMass mass, {
    int candidatesPerSlot = 4,
    CrossBookPolicy crossBookPolicy = CrossBookPolicy.najunoOnly,
    Set<String> excludedSongUids = const {},
    int ordinaryLimit = 2,
    bool useParishArchive = true,
  }) {
    final activeArchive = useParishArchive ? _parishArchive : ParishArchive.empty;
    final usedAcrossSlots = <String>{};
    final candidatesBySlot = <MassSlot, List<HymnCandidate>>{};

    // Step 3: Extract dedicated keyword sets per liturgical section.
    final sectionKeywords = _SectionKeywords.fromMass(mass);

    // Order slots from most constrained to most general so specialized hymns
    // (봉헌/성체) aren't consumed by Entrance/Recessional first.
    const allocationOrder = [
      MassSlot.offertory,
      MassSlot.communion,
      MassSlot.entrance,
      MassSlot.recessional,
    ];

    for (final slot in allocationOrder) {
      final allowedBooks = crossBookPolicy.booksForSlot(slot);
      final baseSongs = repository.songsInBooks(allowedBooks);

      // Step 2: Apply strict seasonal theme filtering first.
      var pool = baseSongs
          .where(
            (s) =>
                !usedAcrossSlots.contains(s.uid) &&
                _rules.isEligible(
                  s,
                  mass,
                  slot: slot,
                  excludedUids: excludedSongUids,
                  strictSeasonalThemes: true,
                ),
          )
          .toList();

      // Graceful fallback ONLY if a tiny catalog (e.g. sample book) has fewer
      // songs than requested; hard bans (알렐루야/대영광송/캐럴/봉헌 성체금지)
      // remain strictly enforced even in fallback.
      if (pool.length < candidatesPerSlot) {
        final existing = pool.map((e) => e.uid).toSet();
        final fallback = baseSongs.where(
          (s) =>
              !existing.contains(s.uid) &&
              !usedAcrossSlots.contains(s.uid) &&
              _rules.isEligible(
                s,
                mass,
                slot: slot,
                excludedUids: excludedSongUids,
                strictSeasonalThemes: false,
              ),
        );
        pool = [...pool, ...fallback];
      }

      final scored = pool
          .map(
            (song) => _scoreSong(
              song,
              slot,
              mass,
              sectionKeywords,
              activeArchive,
            ),
          )
          .toList()
        ..sort((a, b) {
          final cmp = b.totalScore.compareTo(a.totalScore);
          return cmp != 0 ? cmp : a.song.songNo.compareTo(b.song.songNo);
        });

      final picked = _selectDiversePortfolio(
        scored,
        slot: slot,
        mass: mass,
        count: candidatesPerSlot,
        allowedBooks: allowedBooks,
        archive: activeArchive,
      );

      for (final c in picked) {
        usedAcrossSlots.add(c.song.uid);
      }
      candidatesBySlot[slot] = picked;
    }

    // Reorder map in canonical Mass order (입당 -> 봉헌 -> 성체 -> 파견).
    final orderedSlots = <MassSlot, List<HymnCandidate>>{
      for (final slot in MassSlot.values) slot: candidatesBySlot[slot] ?? const [],
    };

    final allEnabledBooks = <HymnBookId>{
      ...crossBookPolicy.defaultBooks,
      for (final set in crossBookPolicy.slotOverrides.values) ...set,
    };

    final ordinaryRecs = _ordinaryRecommender.recommend(
      mass,
      books: allEnabledBooks,
      limit: ordinaryLimit,
    );

    final activeRules = _rules.describeActiveRules(
      mass,
      excludedRecentCount: excludedSongUids.length,
    );
    if (activeArchive.isNotEmpty) {
      final matchedDays = activeArchive.matchingRecordsForMass(mass);
      final sameCycleCount =
          matchedDays.where((r) => r.cycle == mass.cycle).length;
      final detail = sameCycleCount > 0
          ? ' (동일 주일·${mass.cycle.koreanName} $sameCycleCount건)'
          : (matchedDays.isNotEmpty
              ? ' (동일 주일 역대 ${matchedDays.length}건)'
              : '');
      activeRules.add(
        '본당 역대 이력(${activeArchive.length}주) · 3년 전례 주기(${mass.cycle.koreanName}) 매칭 반영$detail',
      );
    }

    return MassRecommendation(
      dailyMass: mass,
      candidatesBySlot: orderedSlots,
      massOrdinaryRecommendations: ordinaryRecs,
      appliedRules: activeRules,
    );
  }

  /// Validates a manual hymn pick against liturgical rules and history.
  List<LiturgicalWarning> validateManualPick(
    Song song,
    DailyMass mass, {
    MassSlot? slot,
    Set<String> recentUids = const {},
  }) =>
      _rules.validateManualSelection(
        song,
        mass,
        slot: slot,
        recentUids: recentUids,
      );

  _ScoredSong _scoreSong(
    Song song,
    MassSlot slot,
    DailyMass mass,
    _SectionKeywords kw,
    ParishArchive archive,
  ) {
    final isOrdinary = mass.season == LiturgicalSeason.ordinary;
    // Step 3: Maximize Gospel/Reading matching weight during Ordinary Time.
    final ordinaryGospelBoost = isOrdinary ? 1.45 : 1.0;

    // --- Signal 1: Scripture Overlap (0 ~ 42) ---
    var scriptureScore = 0.0;
    final matchedScriptures = <String>[];

    final slotPriorityRefs = _priorityScripturesForSlot(slot, mass);
    final allMassRefs = mass.allScriptureRefs;

    for (final songRef in song.scriptureRefs) {
      var bestHit = 0.0;
      String? hitLabel;

      for (final (label, massRef, weight) in slotPriorityRefs) {
        final effectiveWeight = (label == '복음' || label == '제1독서')
            ? weight * ordinaryGospelBoost
            : weight;
        if (songRef.overlaps(massRef)) {
          final pts = 32.0 * effectiveWeight;
          if (pts > bestHit) {
            bestHit = pts;
            hitLabel = '$label(${songRef.display})';
          }
        } else if (songRef.sameChapter(massRef)) {
          final pts = 19.0 * effectiveWeight;
          if (pts > bestHit) {
            bestHit = pts;
            hitLabel = '$label 장 일치(${songRef.book} ${songRef.chapter}장)';
          }
        }
      }

      if (bestHit == 0.0) {
        for (final massRef in allMassRefs) {
          if (songRef.overlaps(massRef)) {
            bestHit = 20.0;
            hitLabel = '매일미사 성경 일치(${songRef.display})';
            break;
          } else if (songRef.sameChapter(massRef)) {
            bestHit = 11.0;
            hitLabel = '성경 장 일치(${songRef.book} ${songRef.chapter}장)';
          }
        }
      }

      if (bestHit > 0 && hitLabel != null) {
        scriptureScore += bestHit;
        if (!matchedScriptures.contains(hitLabel)) {
          matchedScriptures.add(hitLabel);
        }
      }
    }

    final slotBase = song.scoreForSlot(slot);
    final slotMultiplier = 0.40 + 0.60 * (slotBase / 100.0);
    scriptureScore = (scriptureScore * slotMultiplier).clamp(0.0, 42.0);

    // --- Signal 2: Step 1-4 Liturgical Season, Antiphons, Gospel & Subject Index (0 ~ 45) ---
    var themeScore = 0.0;
    final matchedThemes = <String>[];
    final slotSpecificNotes = <String>[];

    void addThemeHit(String theme, double pts, {String? note}) {
      themeScore += pts;
      if (!matchedThemes.contains(theme)) {
        matchedThemes.add(theme);
      }
      if (note != null && !slotSpecificNotes.contains(note)) {
        slotSpecificNotes.add(note);
      }
    }

    // 2a. Season alignment & Step 2 Easter Alleluia / Resurrection joy priority
    if (song.seasons.contains(mass.season)) {
      themeScore += switch (mass.season) {
        LiturgicalSeason.ordinary => 4.0,
        _ => song.seasonExclusive ? 18.0 : 12.0,
      };
    }

    if (mass.season == LiturgicalSeason.easter) {
      if (song.hasAlleluia) {
        themeScore += 10.0;
        slotSpecificNotes.add('부활 시기 알렐루야 우선 가중치');
      }
      if (song.themes.contains('부활') || song.mood == SongMood.joyful) {
        themeScore += 8.0;
      }
    } else if (mass.season == LiturgicalSeason.lent) {
      if (song.isLentCalmPenitential) {
        themeScore += 8.0;
      }
    } else if (mass.season == LiturgicalSeason.advent) {
      if (song.isAdventAllowedTheme) {
        themeScore += 8.0;
      }
    }

    // Step 1: Solemnity / Feast boost on Entrance & Recessional
    if (mass.isSolemnityOrFeast &&
        (slot == MassSlot.entrance || slot == MassSlot.recessional) &&
        (song.mood == SongMood.solemn || song.mood == SongMood.joyful)) {
      themeScore += 6.0;
      slotSpecificNotes.add('${mass.rank.koreanName} 장엄·축일 성격 반영');
    }

    // Combine explicit themes with themes extracted directly from lyric semanticSummary.
    final songThemes = <String>{
      ...song.themes,
      if (song.semanticSummary.isNotEmpty)
        ...DailyMassParser.extractThemesFromText(song.semanticSummary),
    };

    // 2b. Step 3 & Step 4 — Rite-specific antiphon & Gospel/Reading keyword matching
    switch (slot) {
      case MassSlot.entrance:
        // Entrance: prioritize season/feast character + entrance antiphon match
        if (song.seasons.contains(mass.season) && !isOrdinary) {
          themeScore += 6.0;
        }
        for (final t in kw.entranceAntiphon) {
          if (songThemes.contains(t)) {
            addThemeHit(t, 11.0, note: '입당송 핵심 주제($t) 일치');
          }
        }
        for (final t in kw.firstReading) {
          if (songThemes.contains(t)) {
            addThemeHit(t, 6.5 * ordinaryGospelBoost);
          }
        }
        for (final t in kw.gospel) {
          if (songThemes.contains(t)) {
            addThemeHit(t, 7.5 * ordinaryGospelBoost);
          }
        }

      case MassSlot.offertory:
        // Offertory: season harmony + day's Gospel match (no Eucharistic hymns!)
        if (song.seasons.contains(mass.season) && !isOrdinary) {
          themeScore += 7.0;
        }
        for (final t in kw.gospel) {
          if (songThemes.contains(t)) {
            addThemeHit(
              t,
              10.5 * ordinaryGospelBoost,
              note: '당일 복음 주제($t)와 조화',
            );
          }
        }
        for (final t in kw.firstReading) {
          if (songThemes.contains(t)) {
            addThemeHit(t, 6.5 * ordinaryGospelBoost);
          }
        }

      case MassSlot.communion:
        // Communion: day's Gospel meditation + communion antiphon match
        for (final t in kw.gospel) {
          if (songThemes.contains(t)) {
            addThemeHit(
              t,
              11.5 * ordinaryGospelBoost,
              note: '당일 복음 묵상 주제($t) 일치',
            );
          }
        }
        for (final t in kw.communionAntiphon) {
          if (songThemes.contains(t)) {
            addThemeHit(t, 10.5, note: '영성체송 주제($t) 일치');
          }
        }
        for (final t in kw.firstReading) {
          if (songThemes.contains(t)) {
            addThemeHit(t, 5.5 * ordinaryGospelBoost);
          }
        }

      case MassSlot.recessional:
        // Recessional: Gospel mission/practice + season/Marian close
        for (final t in kw.gospel) {
          if (songThemes.contains(t)) {
            addThemeHit(
              t,
              10.0 * ordinaryGospelBoost,
              note: '복음 실천·파견 주제($t) 연결',
            );
          }
        }
        for (final t in kw.firstReading) {
          if (songThemes.contains(t)) {
            addThemeHit(t, 5.5 * ordinaryGospelBoost);
          }
        }
    }

    // General Daily Mass themes fallback (for manual inputs or broad text)
    for (final theme in mass.extractedThemes) {
      if (songThemes.contains(theme) && !matchedThemes.contains(theme)) {
        addThemeHit(theme, isOrdinary ? 8.5 : 5.5);
      }
    }

    // Step 3: Subject-category (사항별 색인) alignment bonus for Catholic Hymnal
    final cat = song.bookCategory ?? '';
    if (cat.isNotEmpty) {
      final matchesSeasonCat = switch (mass.season) {
        LiturgicalSeason.advent => cat.contains('대림'),
        LiturgicalSeason.christmas => cat.contains('성탄'),
        LiturgicalSeason.lent => cat.contains('사순'),
        LiturgicalSeason.easter => cat.contains('부활'),
        LiturgicalSeason.ordinary => cat.contains('연중'),
      };
      if (matchesSeasonCat) themeScore += 5.0;
      if (slot == MassSlot.offertory && cat.contains('봉헌')) themeScore += 6.0;
      if (slot == MassSlot.communion && cat.contains('성체')) themeScore += 4.0;
    }

    // Special seasonal contextual boosts
    if (slot == MassSlot.recessional && mass.isMarianContext && song.isMarian) {
      themeScore += 14.0;
      if (!matchedThemes.contains('성모')) matchedThemes.add('성모');
    }
    if (mass.isRoseSunday &&
        (song.themes.contains('기쁨') || song.themes.contains('희망'))) {
      themeScore += 6.0;
    }
    if (themeScore > 46.0) themeScore = 46.0;

    // --- Signal 3: Slot Role Fit & Mood Harmony (0 ~ 36) ---
    var slotFitScore = (slotBase / 100.0) * 30.0;
    if (slot == MassSlot.offertory && slotBase < 50) {
      slotFitScore -= 10.0;
    }

    // Mood harmony with slot & season (Step 4)
    if (slot == MassSlot.communion &&
        (song.mood == SongMood.meditative || song.mood == SongMood.warm)) {
      slotFitScore += song.mood == SongMood.meditative ? 7.0 : 3.0;
    } else if (slot == MassSlot.offertory &&
        (song.mood == SongMood.solemn || song.mood == SongMood.meditative)) {
      slotFitScore += 4.0;
    } else if (slot == MassSlot.entrance &&
        mass.season == LiturgicalSeason.lent &&
        song.mood == SongMood.penitential) {
      slotFitScore += 6.0;
    } else if ((slot == MassSlot.entrance || slot == MassSlot.recessional) &&
        (mass.season == LiturgicalSeason.easter ||
            mass.season == LiturgicalSeason.christmas) &&
        song.mood == SongMood.joyful) {
      slotFitScore += 6.0;
    }

    if (song.singability == Singability.easy) {
      slotFitScore += 2.0;
    }

    // --- Signal 4: 3-Year Lectionary Cycle & Parish Archive Match (-6 ~ +22) ---
    // Note: Hard liturgical guardrails (Step 1-4) already ran in Stage 1, so
    // historical parish records can NEVER override Lent/Advent/Offertory bans.
    final parishMatch = archive.isNotEmpty
        ? archive.matchForSong(song.uid, mass, slot)
        : null;
    final parishScore = parishMatch?.computeScore() ?? 0.0;
    final parishHistoryNote = parishMatch?.describeReason(mass.cycle);

    final totalScore = scriptureScore + themeScore + slotFitScore + parishScore;
    return _ScoredSong(
      song: song,
      slot: slot,
      totalScore: totalScore,
      scriptureScore: scriptureScore,
      themeScore: themeScore,
      slotFitScore: slotFitScore,
      parishScore: parishScore,
      parishMatch: parishMatch,
      parishHistoryNote: parishHistoryNote,
      matchedScriptures: matchedScriptures,
      matchedThemes: matchedThemes,
      slotSpecificNotes: slotSpecificNotes,
    );
  }

  List<(String, ScriptureRef, double)> _priorityScripturesForSlot(
    MassSlot slot,
    DailyMass mass,
  ) {
    final list = <(String, ScriptureRef, double)>[];

    void addSection(ReadingSection? sec, double weight) {
      if (sec == null) return;
      for (final ref in sec.scriptureRefs) {
        list.add((sec.slotName, ref, weight));
      }
    }

    switch (slot) {
      case MassSlot.entrance:
        // Step 4: Entrance antiphon & seasonal opening readings first
        addSection(mass.entranceAntiphon, 1.3);
        addSection(mass.responsorialPsalm, 1.1);
        addSection(mass.firstReading, 1.0);
        addSection(mass.gospel, 0.9);
      case MassSlot.offertory:
        // Step 4: Day's Gospel & readings first (season + Gospel aligned)
        addSection(mass.gospel, 1.25);
        addSection(mass.firstReading, 1.05);
        addSection(mass.secondReading, 0.95);
      case MassSlot.communion:
        // Step 4: Day's Gospel meditation & Communion antiphon first
        addSection(mass.gospel, 1.3);
        addSection(mass.communionAntiphon, 1.25);
        addSection(mass.responsorialPsalm, 0.9);
      case MassSlot.recessional:
        addSection(mass.gospel, 1.25);
        addSection(mass.secondReading, 0.95);
        addSection(mass.firstReading, 0.85);
    }
    return list;
  }

  List<HymnCandidate> _selectDiversePortfolio(
    List<_ScoredSong> ranked, {
    required MassSlot slot,
    required DailyMass mass,
    required int count,
    required Set<HymnBookId> allowedBooks,
    required ParishArchive archive,
  }) {
    if (ranked.isEmpty || count <= 0) return const [];

    final selected = <HymnCandidate>[];
    final pickedUids = <String>{};

    HymnCandidate? pickBestWhere(
      CandidateRole role,
      bool Function(_ScoredSong s) predicate, {
      double minScoreRatio = 0.65,
    }) {
      if (ranked.isEmpty) return null;
      final topScore = ranked.first.totalScore;
      final floor = topScore * minScoreRatio;

      for (final item in ranked) {
        if (pickedUids.contains(item.song.uid)) continue;
        if (item.totalScore < floor) continue;
        if (predicate(item)) {
          pickedUids.add(item.song.uid);
          return _toCandidate(item, role, mass);
        }
      }
      return null;
    }

    // 1. Role 1: 성경·전례 직결
    final core = pickBestWhere(
          CandidateRole.scriptureOrLiturgicalCore,
          (s) => s.scriptureScore >= 18.0,
          minScoreRatio: 0.72,
        ) ??
        pickBestWhere(
          CandidateRole.scriptureOrLiturgicalCore,
          (_) => true,
          minScoreRatio: 0.0,
        );
    if (core != null) selected.add(core);

    // 2. Role 2: 말씀 주제 밀착
    if (selected.length < count) {
      final firstBook = selected.isNotEmpty ? selected.first.song.bookId : null;
      final second = (allowedBooks.length > 1 && firstBook != null
              ? pickBestWhere(
                  CandidateRole.themeMatch,
                  (s) => s.song.bookId != firstBook,
                  minScoreRatio: 0.60,
                )
              : null) ??
          pickBestWhere(
            CandidateRole.themeMatch,
            (s) => s.matchedThemes.isNotEmpty || s.themeScore >= 12.0,
            minScoreRatio: 0.65,
          );
      if (second != null) selected.add(second);
    }

    // 3. Role 3: 회중 친숙 (본당 애창곡 우선, 없으면 회중 부르기 쉬운 곡)
    if (selected.length < count) {
      final friendly = (archive.isNotEmpty
              ? pickBestWhere(
                  CandidateRole.congregationFriendly,
                  (s) => (s.parishMatch?.totalPlayCount ?? 0) >= 3,
                  minScoreRatio: 0.58,
                )
              : null) ??
          pickBestWhere(
            CandidateRole.congregationFriendly,
            (s) => s.song.singability == Singability.easy,
            minScoreRatio: 0.60,
          );
      if (friendly != null) selected.add(friendly);
    }

    // 4. Role 4: 신선한 대안 (본당 12년 이력에서 거의 안 불린 숨은 명곡 우선)
    if (selected.length < count) {
      HymnCandidate? alt;
      if (slot == MassSlot.recessional && mass.isMarianContext) {
        alt = pickBestWhere(
          CandidateRole.freshAlternative,
          (s) => s.song.isMarian,
          minScoreRatio: 0.50,
        );
      }
      if (alt == null && archive.isNotEmpty) {
        alt = pickBestWhere(
          CandidateRole.freshAlternative,
          (s) => (s.parishMatch?.totalPlayCount ?? 0) <= 1,
          minScoreRatio: 0.56,
        );
      }
      alt ??= pickBestWhere(
        CandidateRole.freshAlternative,
        (s) => s.song.singability != Singability.easy,
        minScoreRatio: 0.58,
      );
      if (alt != null) selected.add(alt);
    }

    for (final item in ranked) {
      if (selected.length >= count) break;
      if (pickedUids.contains(item.song.uid)) continue;
      pickedUids.add(item.song.uid);
      final role =
          CandidateRole.values[selected.length % CandidateRole.values.length];
      selected.add(_toCandidate(item, role, mass));
    }

    return selected;
  }

  HymnCandidate _toCandidate(
    _ScoredSong item,
    CandidateRole role,
    DailyMass mass,
  ) {
    final reasons = <String>[];
    if (item.matchedScriptures.isNotEmpty) {
      reasons.add('${item.matchedScriptures.first} 직접 연결');
    }
    if (item.parishHistoryNote != null) {
      reasons.add(item.parishHistoryNote!);
    }
    if (item.slotSpecificNotes.isNotEmpty) {
      reasons.add(item.slotSpecificNotes.first);
    }
    if (item.matchedThemes.isNotEmpty) {
      reasons.add('핵심 주제(${item.matchedThemes.take(3).join('·')}) 부합');
    }
    if (item.song.seasonExclusive && item.song.seasons.contains(mass.season)) {
      reasons.add('${mass.season.koreanName} 전용 성가');
    } else if (item.song.isMarian &&
        item.slot == MassSlot.recessional &&
        mass.isMarianContext) {
      reasons.add('성모 성월·축일 파견 찬미 대안');
    }
    if (reasons.isEmpty) {
      reasons.add('${item.slot.fullLabel} 전례 역할 및 ${mass.season.koreanName} 분위기 조화');
    }

    return HymnCandidate(
      song: item.song,
      slot: item.slot,
      role: role,
      totalScore: item.totalScore,
      scriptureScore: item.scriptureScore,
      themeScore: item.themeScore,
      slotFitScore: item.slotFitScore,
      parishScore: item.parishScore,
      rationale: reasons.join(' / '),
      parishHistoryNote: item.parishHistoryNote,
      matchedScriptures: item.matchedScriptures,
      matchedThemes: item.matchedThemes,
    );
  }
}

class _SectionKeywords {
  const _SectionKeywords({
    required this.entranceAntiphon,
    required this.communionAntiphon,
    required this.firstReading,
    required this.gospel,
  });

  final List<String> entranceAntiphon;
  final List<String> communionAntiphon;
  final List<String> firstReading;
  final List<String> gospel;

  factory _SectionKeywords.fromMass(DailyMass mass) {
    return _SectionKeywords(
      entranceAntiphon:
          DailyMassParser.extractThemesFromText(mass.entranceAntiphon.body),
      communionAntiphon:
          DailyMassParser.extractThemesFromText(mass.communionAntiphon.body),
      firstReading: DailyMassParser.extractThemesFromText(
        '${mass.firstReading.heading} ${mass.firstReading.body}',
      ),
      gospel: DailyMassParser.extractThemesFromText(
        '${mass.gospel.heading} ${mass.gospel.body}',
      ),
    );
  }
}

class _ScoredSong {
  const _ScoredSong({
    required this.song,
    required this.slot,
    required this.totalScore,
    required this.scriptureScore,
    required this.themeScore,
    required this.slotFitScore,
    required this.parishScore,
    required this.parishMatch,
    required this.parishHistoryNote,
    required this.matchedScriptures,
    required this.matchedThemes,
    required this.slotSpecificNotes,
  });

  final Song song;
  final MassSlot slot;
  final double totalScore;
  final double scriptureScore;
  final double themeScore;
  final double slotFitScore;
  final double parishScore;
  final ParishCycleMatch? parishMatch;
  final String? parishHistoryNote;
  final List<String> matchedScriptures;
  final List<String> matchedThemes;
  final List<String> slotSpecificNotes;
}
