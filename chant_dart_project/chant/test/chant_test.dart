import 'dart:io';

import 'package:chant/chant.dart';
import 'package:path/path.dart' as p;
import 'package:test/test.dart';

void main() {
  late SongRepository repo;
  late HymnRecommender recommender;

  setUpAll(() async {
    final dataDir = p.join(Directory.current.path, 'data');
    repo = await SongRepository.fromJsonFiles([
      p.join(dataDir, 'najuno_catalog.json'),
      p.join(dataDir, 'catholic_hymnal_sample.json'),
    ]);
    recommender = HymnRecommender(repo);
  });

  group('Catalog Integrity (나는 주님께 노래하리라 697곡 + 가톨릭성가 확장)', () {
    test('loads all 618 general songs (80~697) and 79 Mass Ordinary items (1~79) from 나주노', () {
      final najunoSongs = repo.songsInBooks({HymnBookId.najuno});
      expect(najunoSongs.length, equals(618));
      expect(najunoSongs.first.songNo, equals(80));
      expect(najunoSongs.last.songNo, equals(697));

      final najunoOrdinary = repo.allMassOrdinaryItems
          .where((e) => e.bookId == HymnBookId.najuno)
          .toList();
      expect(najunoOrdinary.length, equals(79));
      expect(najunoOrdinary.first.songNo, equals(1));
      expect(najunoOrdinary.last.songNo, equals(79));
    });

    test('groups 7 composer Mass Ordinary sets in 나주노', () {
      final sets = repo.massOrdinarySets(books: {HymnBookId.najuno});
      expect(sets.length, equals(7));
      expect(
        sets.map((s) => s.composer),
        containsAll(['서정호', '성기영', '신상옥', '한덕훈', '황영삼', '황영준']),
      );
      final hwang = sets.firstWhere((s) => s.composer == '황영삼');
      expect(hwang.hasLentAcclamation, isTrue);
      expect(hwang.hasSeasonalMemorial, isTrue);
    });

    test('scripture index maps famous songs accurately', () {
      final s82 = repo.findByNumber(82);
      expect(s82, isNotNull);
      expect(s82!.title, equals('가서 내 형제들에게 전하여라'));
      expect(
        s82.scriptureRefs.any((r) => r.book == '마태오복음' && r.chapter == 28),
        isTrue,
      );

      final s690 = repo.findByNumber(690);
      expect(s690, isNotNull);
      expect(s690!.title, equals('행복'));
      expect(
        s690.scriptureRefs.any((r) => r.book == '시편' && r.chapter == 1),
        isTrue,
      );
    });

    test('supports searching by Bible reference', () {
      final hits = repo.search('요한 10,7-18', books: {HymnBookId.najuno});
      expect(hits.any((s) => s.songNo == 160), isTrue); // 나는 착한 목자다
    });
  });

  group('ScriptureParser & DailyMassParser', () {
    test('parses dual Psalm numbers and CBCK reading introductions', () {
      final refs = ScriptureParser.parseWithBook(
        '시편',
        '85(84),9ㄱㄴㄷ과 10.11-12.13-14(◎ 8 참조)',
      );
      expect(refs.single.chapter, equals(85));

      final isa = ScriptureParser.parseWithBook(
        '▥ 이사야서의 말씀입니다.',
        '40,1-5.9-11',
      );
      expect(isa.single.book, equals('이사야서'));
      expect(isa.single.chapter, equals(40));
      expect(isa.single.verseStart, equals(1));
      expect(isa.single.verseEnd, equals(11));
    });

    test('parses sample CBCK HTML snippet accurately', () {
      const sampleHtml = '''
      <html><head>
        <meta name="title" content="2026.12.06 [자] 대림 제2주일" />
      </head><body>
        <div id="missa-date"><h2>2026년 12월 06일 일요일</h2></div>
        <div id="missa-print">
          <h3 id="missa_title"><span>[자]</span> 대림 제2주일 <sub>(인권 주일)</sub></h3>
          <div class="bottompadding-sm">
            <div class="title-block"><h4>제1독서</h4><span>&lt;주님의 길을 닦아라.&gt;</span></div>
            <div>▥ 이사야서의 말씀입니다.<h5 class="float-right"><span>40,1-5.9-11</span></h5></div>
            <div class="tjustify">위로하여라, 광야에 주님의 길을 닦아라.</div>
          </div>
          <div class="bottompadding-sm">
            <div class="title-block"><h4>화답송<span class="float-right">시편 85(84),9-14</span></h4></div>
            <div class="tjustify">주님, 저희에게 자비와 구원을 베풀어 주소서.</div>
          </div>
          <div class="bottompadding-sm">
            <div class="title-block"><h4>복음</h4><span>&lt;너희는 주님의 길을 곧게 내어라.&gt;</span></div>
            <div>✠ 마르코가 전한 거룩한 복음입니다.<h5 class="float-right"><span>1,1-8</span></h5></div>
            <div class="tjustify">광야에서 외치는 이의 소리, 주님의 길을 마련하여라.</div>
          </div>
        </div>
      </body></html>
      ''';

      final mass = DailyMassParser.parseCbckHtml(sampleHtml);
      expect(mass.formattedDate, equals('2026-12-06'));
      expect(mass.season, equals(LiturgicalSeason.advent));
      expect(mass.color, equals(LiturgicalColor.violet));
      expect(mass.omitsGloria, isTrue);
      expect(mass.firstReading.scriptureRefs.first.book, equals('이사야서'));
      expect(mass.gospel.scriptureRefs.first.book, equals('마르코복음'));
    });
  });

  group('Recommendation Engine & Liturgical Guardrails', () {
    test('produces 4 unique candidates per slot (16 unique total) with zero duplicates', () {
      final mass = DailyMassClient.fromManualInput(
        date: DateTime(2026, 4, 26),
        liturgicalTitle: '부활 제4주일 (성소 주일)',
        season: LiturgicalSeason.easter,
        gospelCitation: '요한 10,1-10',
        psalmCitation: '시편 23',
        summaryText: '나는 착한 목자다. 양들은 내 목소리를 알아듣는다.',
      );

      final rec = recommender.recommend(mass);
      final allUids = <String>{};
      for (final slot in MassSlot.values) {
        final list = rec.forSlot(slot);
        expect(list.length, equals(4), reason: '${slot.shortLabel} must have 4 candidates');
        for (final c in list) {
          expect(allUids.add(c.song.uid), isTrue, reason: 'Duplicate song ${c.song.uid} across slots');
          expect(c.rationale, isNotEmpty);
        }
      }
      expect(allUids.length, equals(16));

      // Verify scripture match surfaced #160 (나는 착한 목자다) or #550 (주님 나의 목자)
      final recommendedNos = MassSlot.values
          .expand((s) => rec.forSlot(s))
          .map((c) => c.song.songNo)
          .toSet();
      expect(
        recommendedNos.contains(160) || recommendedNos.contains(550),
        isTrue,
        reason: 'Good Shepherd Sunday should match 요한 10 / 시편 23 songs',
      );
    });

    test('Lent strictly blocks Alleluia and Easter/Christmas songs and recommends 황영삼 Lent Mass Ordinary', () {
      final lentMass = DailyMassClient.fromManualInput(
        date: DateTime(2026, 3, 1),
        liturgicalTitle: '사순 제2주일',
        season: LiturgicalSeason.lent,
        gospelCitation: '마태 17,1-9',
        psalmCitation: '시편 51',
        summaryText: '회개와 자비, 십자가의 길',
      );

      final rec = recommender.recommend(lentMass);
      for (final slot in MassSlot.values) {
        for (final c in rec.forSlot(slot)) {
          expect(c.song.hasAlleluia, isFalse, reason: 'Alleluia forbidden in Lent: ${c.song.displayLabel}');
          expect(c.song.isChristmasCarol, isFalse);
          expect(
            c.song.seasonExclusive && c.song.seasons.contains(LiturgicalSeason.easter),
            isFalse,
          );
        }
      }

      // Mass Ordinary in Lent must prioritize 황영삼 with #53 and omit 대영광송 (#51)
      expect(rec.massOrdinaryRecommendations, isNotEmpty);
      final topOrdinary = rec.massOrdinaryRecommendations.first;
      expect(topOrdinary.set.composer, equals('황영삼'));
      expect(topOrdinary.activeItems.any((e) => e.songNo == 53), isTrue); // 복음환호송(사순시기)
      expect(topOrdinary.activeItems.any((e) => e.songNo == 59), isTrue); // 신앙의 신비여(사순시기)
      expect(topOrdinary.activeItems.any((e) => e.partType == 'gloria'), isFalse);
    });

    test('Advent excludes Christmas-birth songs and omits Gloria', () {
      final adventMass = DailyMassClient.fromManualInput(
        date: DateTime(2026, 12, 6),
        liturgicalTitle: '대림 제2주일',
        season: LiturgicalSeason.advent,
        firstReadingCitation: '이사 40,1-5.9-11',
        gospelCitation: '마르 1,1-8',
        summaryText: '주님의 길을 마련하여라. 기다림과 회개.',
      );

      final rec = recommender.recommend(adventMass);
      for (final slot in MassSlot.values) {
        for (final c in rec.forSlot(slot)) {
          expect(
            c.song.seasonExclusive && c.song.seasons.contains(LiturgicalSeason.christmas),
            isFalse,
          );
        }
      }
      expect(
        rec.massOrdinaryRecommendations.first.activeItems
            .any((e) => e.partType == 'gloria'),
        isFalse,
      );
    });

    test('manual validation flags Alleluia song during Lent', () {
      final lentMass = DailyMassClient.fromManualInput(
        date: DateTime(2026, 3, 1),
        liturgicalTitle: '사순 제2주일',
        season: LiturgicalSeason.lent,
      );
      final alleluiaSong = repo.findByNumber(426)!; // 알렐루야 시편
      final warnings = recommender.validateManualPick(alleluiaSong, lentMass);
      expect(
        warnings.any((w) => w.code == 'LENT_ALLELUIA_FORBIDDEN'),
        isTrue,
      );
    });

    test('supports cross-hymnal selection (나주노 + 가톨릭 성가) globally and per-slot', () {
      final adventMass = DailyMassClient.fromManualInput(
        date: DateTime(2026, 12, 6),
        liturgicalTitle: '대림 제2주일',
        season: LiturgicalSeason.advent,
        firstReadingCitation: '이사 40,1-5',
        summaryText: '구원의 기다림과 봉헌',
      );

      // Global cross-selection
      final bothRec = recommender.recommend(
        adventMass,
        crossBookPolicy: CrossBookPolicy.crossBoth,
      );
      final booksUsed = MassSlot.values
          .expand((s) => bothRec.forSlot(s))
          .map((c) => c.song.bookId)
          .toSet();
      expect(booksUsed, containsAll([HymnBookId.najuno, HymnBookId.catholicHymnal]));

      // Per-slot override: 입당/성체 = 가톨릭 성가, 봉헌/파견 = 나주노
      const customPolicy = CrossBookPolicy(
        defaultBooks: {HymnBookId.najuno},
        slotOverrides: {
          MassSlot.entrance: {HymnBookId.catholicHymnal},
          MassSlot.communion: {HymnBookId.catholicHymnal},
        },
      );
      final mixRec = recommender.recommend(
        adventMass,
        crossBookPolicy: customPolicy,
      );
      expect(
        mixRec.forSlot(MassSlot.entrance).every((c) => c.song.bookId == HymnBookId.catholicHymnal),
        isTrue,
      );
      expect(
        mixRec.forSlot(MassSlot.offertory).every((c) => c.song.bookId == HymnBookId.najuno),
        isTrue,
      );
    });

    test('excludes recently used hymns from recommendations', () {
      final mass = DailyMassClient.fromManualInput(
        date: DateTime(2026, 7, 12),
        liturgicalTitle: '연중 제15주일',
        season: LiturgicalSeason.ordinary,
      );
      final firstRec = recommender.recommend(mass);
      final topEntranceUid = firstRec.forSlot(MassSlot.entrance).first.song.uid;

      final secondRec = recommender.recommend(
        mass,
        excludedSongUids: {topEntranceUid},
      );
      final allSecondUids = MassSlot.values
          .expand((s) => secondRec.forSlot(s))
          .map((c) => c.song.uid)
          .toSet();
      expect(allSecondUids.contains(topEntranceUid), isFalse);
    });

    test('Step 1-4: strictly enforces Lent calm penitential, Advent waiting/repentance/hope, and no Eucharistic hymns in Offertory', () {
      // Step 1: Rank detection
      expect(
        DailyMassParser.inferRank('성 요셉 대축일'),
        equals(LiturgicalRank.solemnity),
      );
      expect(
        DailyMassParser.inferRank('주님 봉헌 축일'),
        equals(LiturgicalRank.feast),
      );
      expect(
        DailyMassParser.inferRank('대림 제2주일'),
        equals(LiturgicalRank.sunday),
      );

      // Step 2: Lent strict calm penitential/Passion/Cross only
      final lentMass = DailyMassClient.fromManualInput(
        date: DateTime(2026, 3, 8),
        liturgicalTitle: '사순 제3주일',
        season: LiturgicalSeason.lent,
        summaryText: '회개와 십자가의 길',
      );
      final lentRec = recommender.recommend(lentMass);
      for (final slot in MassSlot.values) {
        final isOuter = slot == MassSlot.entrance || slot == MassSlot.recessional;
        for (final c in lentRec.forSlot(slot)) {
          expect(c.song.hasForbiddenLentWord, isFalse);
          expect(c.song.isChristmasCarol, isFalse);
          expect(
            c.song.seasonExclusive && c.song.seasons.contains(LiturgicalSeason.easter),
            isFalse,
          );
          if (isOuter) {
            expect(c.song.mood, isNot(SongMood.joyful));
            expect(c.song.isLentCalmPenitential, isTrue,
                reason: 'Lent outer-slot candidate must be calm penitential/Passion/Cross: ${c.song.displayLabel}');
          }
        }
      }

      // Step 2: Advent blocks Christmas carol #101 & enforces waiting/repentance/hope on outer slots
      final adventMass = DailyMassClient.fromManualInput(
        date: DateTime(2026, 12, 6),
        liturgicalTitle: '대림 제2주일',
        season: LiturgicalSeason.advent,
        summaryText: '주님 오심을 기다리며 회개와 희망을 품으라.',
      );
      final carol101 = repo.findByNumber(101, bookId: HymnBookId.catholicHymnal)!;
      final carolWarnings = recommender.validateManualPick(carol101, adventMass);
      expect(
        carolWarnings.any((w) => w.code == 'ADVENT_CHRISTMAS_CONFLICT'),
        isTrue,
      );
      final adventRec = recommender.recommend(adventMass);
      for (final slot in MassSlot.values) {
        final isOuter = slot == MassSlot.entrance || slot == MassSlot.recessional;
        for (final c in adventRec.forSlot(slot)) {
          expect(c.song.isChristmasCarol, isFalse);
          if (isOuter) {
            expect(c.song.isAdventAllowedTheme, isTrue,
                reason: 'Advent outer-slot candidate must match waiting/repentance/hope: ${c.song.displayLabel}');
          }
        }
      }

      // Step 4: Offertory strictly prohibits Eucharistic hymns
      final ordinaryBreadMass = DailyMassClient.fromManualInput(
        date: DateTime(2026, 8, 9),
        liturgicalTitle: '연중 제19주일',
        season: LiturgicalSeason.ordinary,
        gospelCitation: '요한 6,41-51',
        summaryText: '나는 하늘에서 내려온 생명의 빵이다.',
      );
      final breadRec = recommender.recommend(
        ordinaryBreadMass,
        crossBookPolicy: CrossBookPolicy.crossBoth,
      );
      for (final c in breadRec.forSlot(MassSlot.offertory)) {
        expect(c.song.isEucharisticHymn, isFalse,
            reason: 'Offertory must never assign Eucharistic hymn: ${c.song.displayLabel}');
      }
      final eucharistSong = repo.findByNumber(371)!; // 생명의 양식
      final offWarnings = recommender.validateManualPick(
        eucharistSong,
        ordinaryBreadMass,
        slot: MassSlot.offertory,
      );
      expect(
        offWarnings.any((w) => w.code == 'OFFERTORY_EUCHARIST_FORBIDDEN'),
        isTrue,
      );
    });

    test('DailyMassBundle loads pre-extracted 1-year JSON (398 days) instantly offline', () async {
      final bundlePath = p.join(
        Directory.current.path,
        'data',
        'daily_mass_bundle.json',
      );
      final bundle = await DailyMassBundle.fromJsonFile(bundlePath);
      expect(bundle.length, greaterThanOrEqualTo(365));

      final advent2 = bundle.findByDate(DateTime(2026, 12, 6));
      expect(advent2, isNotNull);
      expect(advent2!.liturgicalTitle, contains('대림 제2주일'));
      expect(advent2.season, equals(LiturgicalSeason.advent));
      expect(advent2.firstReading.scriptureRefs, isNotEmpty);

      final easter2027 = bundle.findByDate(DateTime(2027, 3, 28));
      expect(easter2027, isNotNull);
      expect(easter2027!.season, equals(LiturgicalSeason.easter));
      expect(easter2027.rank, equals(LiturgicalRank.solemnity));
    });
  });

  group('3-Year Lectionary Cycle & 12-Year Parish Archive', () {
    test('calculates A/B/C lectionary cycle accurately across Advent boundary', () {
      // 2026 liturgical year (가해): ends Nov 22, 2026 (Christ the King)
      expect(LectionaryCycle.liturgicalYearForDate(DateTime(2026, 4, 5)), equals(2026));
      expect(LectionaryCycle.forDate(DateTime(2026, 4, 5)), equals(LectionaryCycle.yearA));
      expect(LectionaryCycle.forDate(DateTime(2026, 11, 22)), equals(LectionaryCycle.yearA));

      // 2027 liturgical year (나해): begins 1st Sunday of Advent (Nov 29, 2026)
      expect(LectionaryCycle.liturgicalYearForDate(DateTime(2026, 11, 29)), equals(2027));
      expect(LectionaryCycle.forDate(DateTime(2026, 11, 29)), equals(LectionaryCycle.yearB));
      expect(LectionaryCycle.forDate(DateTime(2026, 12, 6)), equals(LectionaryCycle.yearB));
      expect(LectionaryCycle.forDate(DateTime(2027, 3, 28)), equals(LectionaryCycle.yearB));

      // 2028 liturgical year (다해): begins Nov 28, 2027
      expect(LectionaryCycle.liturgicalYearForDate(DateTime(2027, 11, 28)), equals(2028));
      expect(LectionaryCycle.forDate(DateTime(2027, 11, 28)), equals(LectionaryCycle.yearC));
    });

    test('loads 12-year parish archive JSON and matches 3-year cycle twins first', () async {
      final archivePath = p.join(
        Directory.current.path,
        'data',
        'parish_archive.json',
      );
      final archive = await ParishArchive.fromJsonFile(archivePath);
      expect(archive.length, greaterThanOrEqualTo(600));

      final cycles = archive.records.map((r) => r.cycle).toSet();
      expect(cycles, containsAll([LectionaryCycle.yearA, LectionaryCycle.yearB, LectionaryCycle.yearC]));

      // 2026-12-06 is 2027 liturgical year (나해) 대림 제2주일 -> must sort 나해 twins first
      final advent2B = DailyMassClient.fromManualInput(
        date: DateTime(2026, 12, 6),
        liturgicalTitle: '대림 제2주일 (인권 주일)',
        season: LiturgicalSeason.advent,
        firstReadingCitation: '이사 40,1-5.9-11',
        gospelCitation: '마르 1,1-8',
        summaryText: '주님의 길을 마련하여라. 기다림과 회개.',
      );
      final matches = archive.matchingRecordsForMass(advent2B);
      expect(matches, isNotEmpty);
      expect(matches.first.cycle, equals(LectionaryCycle.yearB));

      // Recommender with archive should elevate 3-year cycle matches and attach parishHistoryNote
      final recWithArchive = HymnRecommender(repo, parishArchive: archive)
          .recommend(advent2B, useParishArchive: true);
      expect(
        recWithArchive.appliedRules.any((r) => r.contains('3년 전례 주기(나해)')),
        isTrue,
      );
      final allCandidates = MassSlot.values.expand((s) => recWithArchive.forSlot(s)).toList();
      expect(
        allCandidates.any((c) => c.parishHistoryNote != null && c.parishHistoryNote!.contains('나해')),
        isTrue,
        reason: 'At least one candidate should highlight 3-year cycle (나해) parish match',
      );
    });

    test('parish archive NEVER overrides Lent Alleluia or Offertory Eucharist guardrails', () {
      // Synthetic historical record that violates Lent Alleluia & Offertory Eucharist bans
      final naughtyArchive = ParishArchive(
        records: [
          ParishSundayRecord(
            date: '2024-03-03',
            liturgicalYear: 2024,
            cycle: LectionaryCycle.yearB,
            liturgicalKey: '사순 제3주일',
            rawTitle: '사순 제3주일',
            slots: {
              MassSlot.entrance: const [
                ParishSongEntry(
                  uid: 'najuno:426',
                  songNo: 426,
                  title: '알렐루야 시편',
                  bookId: 'najuno',
                  raw: '426 알렐루야 시편',
                ),
              ],
              MassSlot.offertory: const [
                ParishSongEntry(
                  uid: 'najuno:371',
                  songNo: 371,
                  title: '생명의 양식',
                  bookId: 'najuno',
                  raw: '371 생명의 양식',
                ),
              ],
            },
          ),
        ],
      );

      final lent3B = DailyMassClient.fromManualInput(
        date: DateTime(2027, 2, 28),
        liturgicalTitle: '사순 제3주일',
        season: LiturgicalSeason.lent,
        summaryText: '회개와 십자가의 길',
      );

      final rec = HymnRecommender(repo, parishArchive: naughtyArchive)
          .recommend(lent3B, useParishArchive: true);
      for (final slot in MassSlot.values) {
        for (final c in rec.forSlot(slot)) {
          expect(c.song.hasAlleluia, isFalse);
          expect(c.song.songNo, isNot(426));
        }
      }
      for (final c in rec.forSlot(MassSlot.offertory)) {
        expect(c.song.isEucharisticHymn, isFalse);
        expect(c.song.songNo, isNot(371));
      }
    });
  });

  group('Weekly Liturgical Profiles & 4-Slot Priority Hierarchy', () {
    test('distinguishes weekly liturgical theology within Advent, Lent, Easter, and Ordinary Time', () {
      final adv1 = WeeklyLiturgicalProfile.forMass(DailyMassClient.fromManualInput(
        date: DateTime(2026, 11, 29),
        liturgicalTitle: '대림 제1주일',
        season: LiturgicalSeason.advent,
      ));
      final adv2 = WeeklyLiturgicalProfile.forMass(DailyMassClient.fromManualInput(
        date: DateTime(2026, 12, 6),
        liturgicalTitle: '대림 제2주일',
        season: LiturgicalSeason.advent,
      ));
      final adv4 = WeeklyLiturgicalProfile.forMass(DailyMassClient.fromManualInput(
        date: DateTime(2026, 12, 20),
        liturgicalTitle: '대림 제4주일',
        season: LiturgicalSeason.advent,
      ));
      expect(adv1.focusThemes, contains('기다림'));
      expect(adv2.focusThemes, contains('회개'));
      expect(adv4.focusThemes, contains('성모'));
      expect(adv1.shortLabel, isNot(equals(adv2.shortLabel)));

      final easter4 = WeeklyLiturgicalProfile.forMass(DailyMassClient.fromManualInput(
        date: DateTime(2027, 4, 18),
        liturgicalTitle: '부활 제4주일 (성소 주일)',
        season: LiturgicalSeason.easter,
      ));
      expect(easter4.focusThemes, contains('목자'));

      final ord15 = WeeklyLiturgicalProfile.forMass(DailyMassClient.fromManualInput(
        date: DateTime(2027, 7, 11),
        liturgicalTitle: '연중 제15주일',
        season: LiturgicalSeason.ordinary,
      ));
      expect(ord15.paschalSundayContext, isTrue);
    });

    test('Offertory ranks Gospel > 1st Reading > 2nd Reading > Season > History', () {
      final mass = DailyMass(
        date: DateTime(2027, 7, 18),
        liturgicalTitle: '연중 제16주일',
        season: LiturgicalSeason.ordinary,
        color: LiturgicalColor.green,
        firstReading: ReadingSection(
          slotName: '제1독서',
          citation: '시편 23',
          scriptureRefs: ScriptureParser.parseInline('시편 23'),
          body: '주님은 나의 목자',
        ),
        secondReading: ReadingSection(
          slotName: '제2독서',
          citation: '코린토 1서 13,1-13',
          scriptureRefs: ScriptureParser.parseInline('코린토 1서 13,1-13'),
          body: '사랑은 언제나 오래 참고 온유합니다.',
        ),
        gospel: ReadingSection(
          slotName: '복음',
          citation: '요한 15,1-8',
          scriptureRefs: ScriptureParser.parseInline('요한 15,1-8'),
          body: '나는 참포도나무요 너희는 가지다.',
        ),
      );

      final rec = recommender.recommend(mass);
      final off = rec.forSlot(MassSlot.offertory);
      expect(off, isNotEmpty);
      expect(off.every((c) => !c.song.isEucharisticHymn), isTrue);
      // Applied rules should advertise the 4-slot priority hierarchy
      expect(
        rec.appliedRules.any((r) => r.contains('복음→1독서→2독서')),
        isTrue,
      );
    });

    test('Ordinary Time Communion avoids Paschal-clashing penitential hymns and favors broad general hymns', () {
      final mass = DailyMass(
        date: DateTime(2027, 8, 1),
        liturgicalTitle: '연중 제18주일',
        season: LiturgicalSeason.ordinary,
        color: LiturgicalColor.green,
        gospel: const ReadingSection(
          slotName: '복음',
          body: '하느님 안에서 부유한 사람이 되어라. 감사와 기쁨으로 나누어라.',
        ),
        communionAntiphon: const ReadingSection(
          slotName: '영성체송',
          body: '주님, 하늘에서 내리는 생명의 빵을 저희에게 주셨나이다.',
        ),
      );

      final rec = recommender.recommend(mass);
      final comm = rec.forSlot(MassSlot.communion);
      expect(comm, isNotEmpty);
      // Top Ordinary Time Communion recommendation must not be a penitential mourning hymn
      expect(comm.first.song.mood, isNot(SongMood.penitential));
      expect(
        comm.any((c) => c.rationale.contains('파스카')),
        isTrue,
        reason: 'Ordinary Time Communion should highlight Paschal-harmonious general hymn rationale',
      );
    });
  });

  group('Regression Tests (Audit Fixes)', () {
    test('DailyMassParser classifies Assumption, Baptism, Epiphany weekdays, and avoids substring false positives', () {
      expect(
        DailyMassParser.inferSeason('성모 승천 대축일', LiturgicalColor.white),
        equals(LiturgicalSeason.ordinary),
      );
      expect(
        DailyMassParser.inferSeason('주님 세례 축일', LiturgicalColor.white),
        equals(LiturgicalSeason.christmas),
      );
      expect(
        DailyMassParser.inferRank('주님 공현 대축일 후 월요일'),
        equals(LiturgicalRank.weekday),
      );
      expect(
        DailyMassParser.canonicalLiturgicalKey('성 요한 세례자 탄생 대축일'),
        isNot(equals('주님 세례 축일')),
      );
      expect(
        DailyMassParser.extractThemesFromText(
          '피신하나이다 분별하여 차별하고 완전하게 안전하게 만나고 물러가라 말씀드리자',
        ),
        isEmpty,
      );
      final legitCheck = DailyMassParser.extractThemesFromText(
        '찬송하나이다 양식을 분별하여 완전하게 만나고 물러가라',
      );
      expect(legitCheck, isNot(contains('일치')));
      expect(legitCheck, isNot(contains('목자')));
      expect(legitCheck, isNot(contains('빛')));
      expect(legitCheck, isNot(contains('파견')));
    });

    test('repaired daily_mass_bundle.json fixes season, rank, and Easter Day Mass default', () async {
      final bundlePath = p.join(
        Directory.current.path,
        'data',
        'daily_mass_bundle.json',
      );
      final bundle = await DailyMassBundle.fromJsonFile(bundlePath);

      final aug15 = bundle.findByDate(DateTime(2027, 8, 15))!;
      expect(aug15.season, equals(LiturgicalSeason.ordinary));

      final jan10 = bundle.findByDate(DateTime(2027, 1, 10))!;
      expect(jan10.season, equals(LiturgicalSeason.christmas));

      final jan04 = bundle.findByDate(DateTime(2027, 1, 4))!;
      expect(jan04.rank, equals(LiturgicalRank.weekday));

      final easter2027 = bundle.findByDate(DateTime(2027, 3, 28))!;
      expect(easter2027.liturgicalTitle, contains('낮 미사'));
      expect(easter2027.gospel.citation, contains('20,1-9'));
    });

    test('calibrated catalog & rules allow #455 in Advent and #414/#507 in Lent Communion', () {
      const ruleEngine = LiturgicalRuleEngine();
      final s455 = repo.findByNumber(455)!;
      expect(s455.isChristmasCarol, isFalse);

      final advent1 = DailyMassClient.fromManualInput(
        date: DateTime(2026, 11, 29),
        liturgicalTitle: '대림 제1주일',
        season: LiturgicalSeason.advent,
      );
      expect(
        ruleEngine.isEligible(s455, advent1, slot: MassSlot.entrance),
        isTrue,
      );

      final lent2 = DailyMassClient.fromManualInput(
        date: DateTime(2027, 2, 21),
        liturgicalTitle: '사순 제2주일',
        season: LiturgicalSeason.lent,
      );
      final s414 = repo.findByNumber(414)!;
      final s507 = repo.findByNumber(507)!;
      expect(
        ruleEngine.isEligible(s414, lent2, slot: MassSlot.communion),
        isTrue,
      );
      expect(
        ruleEngine.isEligible(s507, lent2, slot: MassSlot.communion),
        isTrue,
      );
    });

    test('Pentecost (2027-05-16) prioritizes Holy Spirit hymns over #340 빈무덤', () async {
      final bundle = await DailyMassBundle.fromJsonFile(
        p.join(Directory.current.path, 'data', 'daily_mass_bundle.json'),
      );
      final archive = await ParishArchive.fromJsonFile(
        p.join(Directory.current.path, 'data', 'parish_archive.json'),
      );
      final pentecost = bundle.findByDate(DateTime(2027, 5, 16))!;
      final rec = HymnRecommender(repo, parishArchive: archive).recommend(pentecost);

      expect(rec.forSlot(MassSlot.entrance).first.song.songNo, isNot(340));
      expect(rec.forSlot(MassSlot.communion).first.song.songNo, isNot(340));
      final pickedNos = MassSlot.values
          .expand((s) => rec.forSlot(s))
          .map((c) => c.song.songNo)
          .toSet();
      expect(
        pickedNos.contains(377) || pickedNos.contains(279),
        isTrue,
        reason: 'Pentecost should surface #377 성령송가 or #279 따뜻한 성령님',
      );
    });
  });
}
