import '../daily_mass/daily_mass_parser.dart';
import '../data/parish_archive.dart';
import '../data/song_repository.dart';
import '../models/daily_mass.dart';
import '../models/hymnal.dart';
import '../models/recommendation.dart';
import '../models/song.dart';
import 'liturgical_rules.dart';
import 'mass_ordinary_recommender.dart';
import 'weekly_liturgical_profile.dart';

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

    // Step 3: Extract dedicated keyword sets per liturgical section
    // (입당송, 영성체송, 제1독서, 제2독서, 복음) and weekly liturgical nuance.
    final sectionKeywords = _SectionKeywords.fromMass(mass);
    final weeklyProfile = WeeklyLiturgicalProfile.forMass(mass);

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
              weeklyProfile,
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
    WeeklyLiturgicalProfile weekly,
    ParishArchive archive,
  ) {
    final isOrdinary = mass.season == LiturgicalSeason.ordinary;
    // Combine explicit themes with themes extracted directly from lyric semanticSummary.
    final songThemes = <String>{
      ...song.themes,
      if (song.semanticSummary.isNotEmpty)
        ...DailyMassParser.extractThemesFromText(song.semanticSummary),
    };

    // =========================================================================
    // Signal A: Day's Word / Antiphon Match (Scripture overlap + Reading themes)
    //   - 입당 (Priority 1): 입당송 + 입당송에 가까운 복음
    //   - 봉헌 (Priority 1): 복음 -> 제1독서 -> 제2독서 순서
    //   - 성체 (Priority 2): 영성체송 · 복음 · 제1독서 · 제2독서
    //   - 파견 (Priority 2): 복음 -> 제1독서 -> 제2독서
    // =========================================================================
    var scriptureScore = 0.0;
    final matchedScriptures = <String>[];
    final matchedThemes = <String>[];
    final slotSpecificNotes = <String>[];

    final slotPriorityRefs = _priorityScripturesForSlot(slot, mass);
    final allMassRefs = mass.allScriptureRefs;
    final ordinaryWordBoost =
        (isOrdinary && (slot == MassSlot.entrance || slot == MassSlot.offertory))
            ? 1.20
            : 1.0;

    var matchedEntranceAntiphonRef = false;
    var matchedGospelRef = false;

    for (final songRef in song.scriptureRefs) {
      var bestHit = 0.0;
      String? hitLabel;

      for (final (label, massRef, weight) in slotPriorityRefs) {
        final effectiveWeight = weight * ordinaryWordBoost;
        if (songRef.overlaps(massRef)) {
          final pts = 26.0 * effectiveWeight;
          if (pts > bestHit) {
            bestHit = pts;
            hitLabel = '$label(${songRef.display})';
            if (label == '입당송') matchedEntranceAntiphonRef = true;
            if (label == '복음') matchedGospelRef = true;
          }
        } else if (songRef.sameChapter(massRef)) {
          final pts = 16.0 * effectiveWeight;
          if (pts > bestHit) {
            bestHit = pts;
            hitLabel = '$label 장 일치(${songRef.book} ${songRef.chapter}장)';
            if (label == '입당송') matchedEntranceAntiphonRef = true;
            if (label == '복음') matchedGospelRef = true;
          }
        }
      }

      if (bestHit == 0.0) {
        for (final massRef in allMassRefs) {
          if (songRef.overlaps(massRef)) {
            bestHit = 14.0;
            hitLabel = '매일미사 성경 일치(${songRef.display})';
            break;
          } else if (songRef.sameChapter(massRef)) {
            bestHit = 8.0;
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
    final slotMultiplier = 0.45 + 0.55 * (slotBase / 100.0);
    final wordCap = switch (slot) {
      MassSlot.entrance => 48.0, // Priority 1
      MassSlot.offertory => 50.0, // Priority 1
      MassSlot.communion => 42.0, // Empirical Priority 1/2
      MassSlot.recessional => 28.0, // Priority 2
    };
    scriptureScore = (scriptureScore * slotMultiplier).clamp(0.0, wordCap * 0.72);

    var wordThemeScore = 0.0;
    void addWordThemeHit(String theme, double pts, {String? note}) {
      wordThemeScore += pts;
      if (!matchedThemes.contains(theme)) {
        matchedThemes.add(theme);
      }
      if (note != null && !slotSpecificNotes.contains(note)) {
        slotSpecificNotes.add(note);
      }
    }

    switch (slot) {
      case MassSlot.entrance:
        // 입당 1순위: 입당송에 가까운 복음에 해당하는 성가
        var hitEntranceTheme = matchedEntranceAntiphonRef;
        var hitGospelTheme = matchedGospelRef;
        for (final t in kw.entranceAntiphon) {
          if (songThemes.contains(t)) {
            hitEntranceTheme = true;
            addWordThemeHit(t, 12.5, note: '입당송 핵심 주제($t) 일치');
          }
        }
        for (final t in kw.gospel) {
          if (songThemes.contains(t)) {
            hitGospelTheme = true;
            addWordThemeHit(
              t,
              10.5 * ordinaryWordBoost,
              note: '입당송과 이어지는 복음 주제($t) 일치',
            );
          }
        }
        if (hitEntranceTheme && hitGospelTheme) {
          wordThemeScore += 7.0;
          if (!slotSpecificNotes.contains('입당송·복음 주제 동시 연결')) {
            slotSpecificNotes.insert(0, '입당송·복음 주제 동시 연결');
          }
        }
        for (final t in kw.firstReading) {
          if (songThemes.contains(t)) {
            addWordThemeHit(t, 4.5);
          }
        }
        for (final t in kw.secondReading) {
          if (songThemes.contains(t)) {
            addWordThemeHit(t, 2.5);
          }
        }

      case MassSlot.offertory:
        // 봉헌 1순위: 그날의 말씀 (복음 -> 제1독서 -> 제2독서 순서)
        for (final t in kw.gospel) {
          if (songThemes.contains(t)) {
            addWordThemeHit(
              t,
              13.0 * ordinaryWordBoost,
              note: '복음 말씀 주제($t) 일치',
            );
          }
        }
        for (final t in kw.firstReading) {
          if (songThemes.contains(t)) {
            addWordThemeHit(
              t,
              8.5 * ordinaryWordBoost,
              note: '제1독서 말씀 주제($t) 연결',
            );
          }
        }
        for (final t in kw.secondReading) {
          if (songThemes.contains(t)) {
            addWordThemeHit(
              t,
              5.5 * ordinaryWordBoost,
              note: '제2독서 말씀 주제($t) 연결',
            );
          }
        }

      case MassSlot.communion:
        // 성체: 영성체송 · 복음 · 제1독서 · 제2독서 (실측 1.73x 3년 주기 일치 반영)
        for (final t in kw.communionAntiphon) {
          if (songThemes.contains(t)) {
            addWordThemeHit(t, 11.0, note: '영성체송 주제($t) 일치');
          }
        }
        for (final t in kw.gospel) {
          if (songThemes.contains(t)) {
            addWordThemeHit(t, 11.0, note: '복음 말씀 묵상($t) 연결');
          }
        }
        for (final t in kw.firstReading) {
          if (songThemes.contains(t)) {
            addWordThemeHit(t, 6.0);
          }
        }
        for (final t in kw.secondReading) {
          if (songThemes.contains(t)) {
            addWordThemeHit(t, 3.0);
          }
        }

      case MassSlot.recessional:
        // 파견 2순위: 그날의 말씀 (복음 -> 제1독서 -> 제2독서)
        for (final t in kw.gospel) {
          if (songThemes.contains(t)) {
            addWordThemeHit(t, 8.0, note: '복음 실천·파견 주제($t) 연결');
          }
        }
        for (final t in kw.firstReading) {
          if (songThemes.contains(t)) {
            addWordThemeHit(t, 5.0);
          }
        }
        for (final t in kw.secondReading) {
          if (songThemes.contains(t)) {
            addWordThemeHit(t, 3.5);
          }
        }
    }

    // Lexical overlap between song title/summary and reading headings/antiphons
    if (kw.dayTokens.isNotEmpty) {
      final titleTokens = _SectionKeywords.extractTokens(song.title);
      final summaryTokens = _SectionKeywords.extractTokens(song.semanticSummary);
      var lexScore = 0.0;
      for (final tok in titleTokens) {
        if (kw.dayTokens.contains(tok)) lexScore += 5.0;
      }
      for (final tok in summaryTokens) {
        if (!titleTokens.contains(tok) && kw.dayTokens.contains(tok)) {
          lexScore += 2.0;
        }
      }
      if (lexScore > 0) {
        wordThemeScore += lexScore.clamp(0.0, 14.0);
      }
    }

    // Broad Daily Mass extracted themes fallback (helps manual-input mode)
    final fallbackThemePts =
        (slot == MassSlot.entrance || slot == MassSlot.offertory) ? 5.5 : 3.5;
    for (final theme in mass.extractedThemes) {
      if (songThemes.contains(theme) && !matchedThemes.contains(theme)) {
        addWordThemeHit(theme, fallbackThemePts);
      }
    }

    final combinedWordScore = (scriptureScore + wordThemeScore).clamp(0.0, wordCap);

    // =========================================================================
    // Signal B: Season & Week-by-Week Liturgical Fit (+ Ordinary Paschal Rule)
    //   - 성체 (Priority 1): 해당 시기·주차 (연중: 파스카 성격과 충돌 없는 개괄적 성가)
    //   - 파견 (Priority 1): 해당 시기·주차 (+ 성모 성월/축일)
    //   - 입당 (Priority 2): 해당 시기·주차 (주차별 전례 성격 반영)
    //   - 봉헌 (Priority 2): 해당 시기·주차
    // =========================================================================
    final isSeasonPriority1 =
        slot == MassSlot.communion || slot == MassSlot.recessional;
    final seasonCap = isSeasonPriority1 ? 42.0 : 28.0;
    final seasonScale = isSeasonPriority1 ? 1.25 : 0.90;

    var seasonWeeklyScore = 0.0;

    // B1. Core seasonal alignment
    if (song.seasons.contains(mass.season)) {
      final baseSeason = switch (mass.season) {
        LiturgicalSeason.ordinary => isSeasonPriority1 ? 8.0 : 4.0,
        _ => song.seasonExclusive ? 18.0 : 12.0,
      };
      seasonWeeklyScore += baseSeason * seasonScale;
    }

    if (mass.season == LiturgicalSeason.easter) {
      if (song.hasAlleluia) {
        seasonWeeklyScore += 9.0 * seasonScale;
        slotSpecificNotes.add('부활 시기 알렐루야 우선 가중치');
      }
      if (song.themes.contains('부활') || song.mood == SongMood.joyful) {
        seasonWeeklyScore += 7.0 * seasonScale;
      }
    } else if (mass.season == LiturgicalSeason.lent) {
      if (song.isLentCalmPenitential) {
        seasonWeeklyScore += 7.5 * seasonScale;
      }
    } else if (mass.season == LiturgicalSeason.advent) {
      if (song.isAdventAllowedTheme) {
        seasonWeeklyScore += 7.5 * seasonScale;
      }
    } else if (mass.season == LiturgicalSeason.christmas) {
      if (song.themes.contains('성탄') || song.mood == SongMood.joyful) {
        seasonWeeklyScore += 8.0 * seasonScale;
      }
    }

    // B2. Week-by-week liturgical nuance (대림 1~4주, 사순 1~5주, 부활 1~7주, 연중 주차)
    var weeklyHits = 0;
    for (final wt in weekly.focusThemes) {
      if (songThemes.contains(wt)) {
        weeklyHits++;
        if (!matchedThemes.contains(wt)) {
          matchedThemes.add(wt);
        }
      }
    }
    if (weeklyHits > 0) {
      seasonWeeklyScore += (weeklyHits * 4.5 * seasonScale).clamp(0.0, 14.0);
      slotSpecificNotes.add('주차 전례 성격(${weekly.shortLabel}) 부합');
    }
    if (weekly.preferredMoods.contains(song.mood)) {
      seasonWeeklyScore += 3.5 * seasonScale;
    }

    // B3. Ordinary Time Communion — Sunday Paschal character + general hymn rule
    // "연중시기에는 각 주일의 파스카 성격과 충돌하지 않는 이상 개괄적인 내용의 성가"
    if (slot == MassSlot.communion && isOrdinary) {
      final gospelCentersOnCross = kw.gospel.contains('십자가') ||
          mass.gospel.body.contains('십자가') ||
          mass.liturgicalTitle.contains('십자가');
      final clashesWithPaschal = song.mood == SongMood.penitential ||
          (song.themes.contains('십자가') && !gospelCentersOnCross);

      if (clashesWithPaschal) {
        seasonWeeklyScore -= 14.0;
      } else {
        const generalCommunionThemes = {
          '생명의 빵',
          '사랑',
          '일치',
          '감사',
          '평화',
          '믿음',
          '구원',
          '희망',
        };
        final isGeneralBroad = !song.seasonExclusive &&
            (song.isEucharisticHymn ||
                songThemes.any(generalCommunionThemes.contains));
        if (isGeneralBroad) {
          seasonWeeklyScore += 20.0;
          if (song.isEucharisticHymn || slotBase >= 75) {
            seasonWeeklyScore += 6.0;
          }
          slotSpecificNotes.insert(0, '연중 주일 파스카 성격과 조화되는 개괄적 성체·묵상 성가');
        }
      }
    }

    // B4. Solemnity/Feast, Rose Sunday, Marian feast vs May/Oct, Subject index
    if (mass.isSolemnityOrFeast &&
        (slot == MassSlot.entrance || slot == MassSlot.recessional) &&
        (song.mood == SongMood.solemn || song.mood == SongMood.joyful)) {
      seasonWeeklyScore += 6.0;
      slotSpecificNotes.add('${mass.rank.koreanName} 장엄·축일 성격 반영');
    }

    final canonicalKey = DailyMassParser.canonicalLiturgicalKey(mass.liturgicalTitle);
    if (mass.isMarianFeast && song.isMarian) {
      seasonWeeklyScore += switch (slot) {
        MassSlot.recessional => 24.0,
        MassSlot.entrance => 22.0,
        MassSlot.communion => 18.0,
        MassSlot.offertory => 8.0,
      };
      if (!matchedThemes.contains('성모')) matchedThemes.add('성모');
      slotSpecificNotes.add('성모 대축일·축일 성모성가 반영');
    } else if (slot == MassSlot.recessional && mass.isMarianContext && song.isMarian) {
      seasonWeeklyScore += 3.0;
      if (!matchedThemes.contains('성모')) matchedThemes.add('성모');
    }

    if (canonicalKey.contains('성령')) {
      final isSpirit =
          song.title.contains('성령') || song.themes.contains('성령');
      if (isSpirit) {
        seasonWeeklyScore += 24.0;
        slotSpecificNotes.add('성령 강림 대축일 핵심 성가');
      } else if (song.title.contains('빈무덤') ||
          song.title.contains('여인아') ||
          song.title.contains('부활') ||
          (song.seasonExclusive &&
              song.seasons.contains(LiturgicalSeason.easter))) {
        seasonWeeklyScore -= 20.0;
      }
    }
    if (canonicalKey.contains('삼위일체') &&
        (song.title.contains('삼위일체') || song.title.contains('성삼위'))) {
      seasonWeeklyScore += 28.0;
      slotSpecificNotes.add('삼위일체 대축일 찬가');
    }
    if (canonicalKey.contains('성체 성혈') &&
        slot == MassSlot.communion &&
        song.isEucharisticHymn) {
      seasonWeeklyScore += 24.0;
      slotSpecificNotes.add('성체 성혈 대축일 성체성가');
    }
    if (canonicalKey.contains('그리스도왕') &&
        (song.title.contains('왕') || song.semanticSummary.contains('임금'))) {
      seasonWeeklyScore += 18.0;
      slotSpecificNotes.add('그리스도왕 대축일 주제');
    }
    if (canonicalKey.contains('공현')) {
      if (song.title.contains('일어나 비추어라') ||
          song.title.contains('빛') ||
          song.themes.contains('빛')) {
        seasonWeeklyScore += 12.0;
      }
      if (song.seasons.contains(LiturgicalSeason.advent) &&
          !song.seasons.contains(LiturgicalSeason.christmas)) {
        seasonWeeklyScore -= 10.0;
      }
    }
    if (canonicalKey.contains('주님 세례') &&
        (song.title.contains('사랑하는 아들') ||
            song.title.contains('세례') ||
            song.themes.contains('성령'))) {
      seasonWeeklyScore += 18.0;
    }

    if (mass.isRoseSunday &&
        (song.themes.contains('기쁨') || song.themes.contains('희망'))) {
      seasonWeeklyScore += 6.0;
    }

    final cat = song.bookCategory ?? '';
    if (cat.isNotEmpty) {
      final matchesSeasonCat = switch (mass.season) {
        LiturgicalSeason.advent => cat.contains('대림'),
        LiturgicalSeason.christmas => cat.contains('성탄'),
        LiturgicalSeason.lent => cat.contains('사순'),
        LiturgicalSeason.easter => cat.contains('부활'),
        LiturgicalSeason.ordinary => cat.contains('연중'),
      };
      if (matchesSeasonCat) seasonWeeklyScore += 4.5 * seasonScale;
      if (slot == MassSlot.offertory && cat.contains('봉헌')) {
        seasonWeeklyScore += 5.0;
      }
      if (slot == MassSlot.communion && cat.contains('성체')) {
        seasonWeeklyScore += 5.0;
      }
    }

    seasonWeeklyScore = seasonWeeklyScore.clamp(-20.0, seasonCap);

    // =========================================================================
    // Signal C: Slot Role Fit & Mood Harmony (0 ~ 24)
    // =========================================================================
    var slotFitScore = (slotBase / 100.0) * 18.0;
    if (slot == MassSlot.offertory && slotBase < 50) {
      slotFitScore -= 8.0;
    }
    if (mass.season == LiturgicalSeason.lent &&
        (slot == MassSlot.offertory || slot == MassSlot.communion) &&
        song.mood == SongMood.joyful) {
      slotFitScore -= 14.0;
    }
    if (slot == MassSlot.communion &&
        (song.mood == SongMood.meditative || song.mood == SongMood.warm)) {
      slotFitScore += song.mood == SongMood.meditative ? 4.5 : 2.5;
    } else if (slot == MassSlot.offertory &&
        (song.mood == SongMood.solemn || song.mood == SongMood.meditative)) {
      slotFitScore += 3.0;
    } else if (slot == MassSlot.entrance &&
        mass.season == LiturgicalSeason.lent &&
        song.mood == SongMood.penitential) {
      slotFitScore += 4.0;
    } else if ((slot == MassSlot.entrance || slot == MassSlot.recessional) &&
        (mass.season == LiturgicalSeason.easter ||
            mass.season == LiturgicalSeason.christmas) &&
        song.mood == SongMood.joyful) {
      slotFitScore += 4.0;
    }
    if (song.singability == Singability.easy) {
      slotFitScore += 1.5;
    }

    // =========================================================================
    // Signal D (Priority 3 across all 4 slots): Parish 12-Year Archive & 3-Year Cycle
    // Bounded (~ -4 to +14.3) so it ALWAYS ranks after Priority 1 & Priority 2
    // while breaking ties and surfacing proven 3-year cycle twins!
    // =========================================================================
    final parishMatch = archive.isNotEmpty
        ? archive.matchForSong(song.uid, mass, slot)
        : null;
    final parishScore =
        ((parishMatch?.computeScore() ?? 0.0) * 0.65).clamp(-4.0, 14.3);
    final parishHistoryNote = parishMatch?.describeReason(mass.cycle);

    final totalScore =
        combinedWordScore + seasonWeeklyScore + slotFitScore + parishScore;
    return _ScoredSong(
      song: song,
      slot: slot,
      totalScore: totalScore,
      scriptureScore: combinedWordScore,
      themeScore: seasonWeeklyScore,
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
        // 입당 1순위: 입당송에 가까운 복음
        addSection(mass.entranceAntiphon, 1.45);
        addSection(mass.gospel, 1.35);
        addSection(mass.responsorialPsalm, 0.85);
        addSection(mass.firstReading, 0.70);
        addSection(mass.secondReading, 0.45);
      case MassSlot.offertory:
        // 봉헌 1순위: 그날의 말씀 (복음 -> 제1독서 -> 제2독서 순서)
        addSection(mass.gospel, 1.50);
        addSection(mass.firstReading, 1.10);
        addSection(mass.secondReading, 0.75);
      case MassSlot.communion:
        // 성체: 영성체송 · 복음 -> 제1독서 -> 제2독서 (실측 1.73x 3년 주기 일치)
        addSection(mass.communionAntiphon, 1.50);
        addSection(mass.gospel, 1.40);
        addSection(mass.firstReading, 0.85);
        addSection(mass.secondReading, 0.65);
        addSection(mass.responsorialPsalm, 0.65);
      case MassSlot.recessional:
        // 파견: 화답송 시편 · 복음 -> 제1독서 -> 제2독서
        addSection(mass.responsorialPsalm, 1.25);
        addSection(mass.gospel, 1.10);
        addSection(mass.firstReading, 0.80);
        addSection(mass.secondReading, 0.60);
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

    // 1. Role 1: 각 예식별 1순위 최상위 추천
    final core = (slot == MassSlot.entrance || slot == MassSlot.offertory)
        ? (pickBestWhere(
              CandidateRole.scriptureOrLiturgicalCore,
              (s) => s.scriptureScore >= 18.0,
              minScoreRatio: 0.78,
            ) ??
            pickBestWhere(
              CandidateRole.scriptureOrLiturgicalCore,
              (_) => true,
              minScoreRatio: 0.0,
            ))
        : pickBestWhere(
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
    required this.secondReading,
    required this.gospel,
    required this.dayTokens,
  });

  final List<String> entranceAntiphon;
  final List<String> communionAntiphon;
  final List<String> firstReading;
  final List<String> secondReading;
  final List<String> gospel;
  final Set<String> dayTokens;

  static const Set<String> _stopWords = {
    '주님',
    '하느님',
    '예수님',
    '그리스도',
    '우리',
    '당신',
    '사랑',
    '마음',
    '세상',
    '말씀',
    '사람',
    '모든',
    '하는',
    '있는',
    '없는',
    '그대',
    '나의',
    '내가',
    '너희',
    '영원',
    '함께',
    '노래',
    '찬양',
    '찬미',
    '기도',
    '오늘',
    '하루',
    '삶을',
    '주님의',
    '하느님의',
    '예수',
    '그분',
    '위하여',
    '가운데',
    '이르시되',
    '말씀하셨다',
    '이르셨다',
    '그때',
    '그날',
    '그들의',
    '자신',
    '당신의',
    '저희',
    '주여',
    '아멘',
    '복음',
    '독서',
    '말씀입니다',
    '전한',
    '거룩한',
  };

  static final RegExp _koreanTokenRe = RegExp(r'[가-힣]{2,}');

  static Set<String> extractTokens(String text) {
    if (text.isEmpty) return const {};
    final out = <String>{};
    for (final m in _koreanTokenRe.allMatches(text)) {
      final tok = m.group(0)!;
      if (!_stopWords.contains(tok)) out.add(tok);
    }
    return out;
  }

  factory _SectionKeywords.fromMass(DailyMass mass) {
    final canonicalKey =
        DailyMassParser.canonicalLiturgicalKey(mass.liturgicalTitle);
    final combinedHeadText = [
      mass.entranceAntiphon.body,
      mass.firstReading.heading,
      mass.secondReading?.heading ?? '',
      mass.gospel.heading,
      mass.communionAntiphon.body,
      canonicalKey,
    ].join(' ');
    return _SectionKeywords(
      entranceAntiphon:
          DailyMassParser.extractThemesFromText(mass.entranceAntiphon.body),
      communionAntiphon:
          DailyMassParser.extractThemesFromText(mass.communionAntiphon.body),
      firstReading: DailyMassParser.extractThemesFromText(
        '${mass.firstReading.heading} ${mass.firstReading.body}',
      ),
      secondReading: mass.secondReading == null
          ? const []
          : DailyMassParser.extractThemesFromText(
              '${mass.secondReading!.heading} ${mass.secondReading!.body}',
            ),
      gospel: DailyMassParser.extractThemesFromText(
        '${mass.gospel.heading} ${mass.gospel.body}',
      ),
      dayTokens: extractTokens(combinedHeadText),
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
