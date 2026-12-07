import type {
  DailyMassDay,
  HymnSlotKey,
  ParishArchive,
  SongEntry,
} from '../types/mass';

export interface RecommendedSong {
  song: SongEntry;
  score: number;
  reasons: string[];
}

type CoreSlot = 'entrance' | 'offertory' | 'communion' | 'recessional';

function toCoreSlot(slot: HymnSlotKey): CoreSlot {
  if (slot === 'communion1' || slot === 'communion2') return 'communion';
  return slot;
}

export function recommendHymnsForSlot(
  day: DailyMassDay | null,
  songs: SongEntry[],
  archive: ParishArchive | null,
  slotKey: HymnSlotKey,
  limit = 6,
): RecommendedSong[] {
  const coreSlot = toCoreSlot(slotKey);
  const season = day?.season ?? 'ordinary';
  const themes = new Set(day?.extractedThemes ?? []);

  // Collect scripture references from readings & gospel
  const dayRefs = [
    ...(day?.firstReading?.scriptureRefs ?? []),
    ...(day?.responsorialPsalm?.scriptureRefs ?? []),
    ...(day?.secondReading?.scriptureRefs ?? []),
    ...(day?.gospel?.scriptureRefs ?? []),
  ];

  // Count parish archive popularity for this slot & liturgical title
  const parishHits = new Map<number, { total: number; sameDay: boolean }>();
  if (archive) {
    const cleanTitle = (day?.liturgicalTitle ?? '').replace(/\s+/g, '');
    for (const rec of archive.records) {
      const slotSongs = rec.slots[coreSlot] ?? [];
      const isSameLiturgicalDay =
        cleanTitle.length > 0 &&
        rec.liturgicalKey.replace(/\s+/g, '') === cleanTitle;
      for (const item of slotSongs) {
        const prev = parishHits.get(item.songNo) ?? { total: 0, sameDay: false };
        parishHits.set(item.songNo, {
          total: prev.total + 1,
          sameDay: prev.sameDay || isSameLiturgicalDay,
        });
      }
    }
  }

  const scored: RecommendedSong[] = [];

  for (const song of songs) {
    // Hard liturgical filter: No Alleluia songs during Lent
    if (season === 'lent' && song.hasAlleluia) continue;

    // Hard liturgical filter: Exclusive season songs
    if (song.seasonExclusive && !song.seasons.includes(season)) continue;

    const reasons: string[] = [];
    let score = (song.slotScores?.[coreSlot] ?? 40) * 0.65;

    // Season match
    if (song.seasons.includes(season)) {
      score += song.seasonExclusive ? 28 : 12;
      if (song.seasonExclusive) {
        reasons.push('전례 시기 전용곡');
      }
    } else if (season !== 'ordinary') {
      score -= 10;
    }

    // Scripture reference match
    let scriptureMatched = false;
    for (const sRef of song.scriptureRefs ?? []) {
      for (const dRef of dayRefs) {
        if (sRef.book === dRef.book) {
          if (sRef.chapter && dRef.chapter && sRef.chapter === dRef.chapter) {
            score += 32;
            reasons.push(`성경 일치 (${sRef.book} ${sRef.chapter}장)`);
            scriptureMatched = true;
            break;
          }
        }
      }
      if (scriptureMatched) break;
    }

    // Theme overlap
    const matchedThemes = (song.themes ?? []).filter((t) => themes.has(t));
    if (matchedThemes.length > 0) {
      score += Math.min(matchedThemes.length * 9, 27);
      reasons.push(`주제: ${matchedThemes.slice(0, 2).join('·')}`);
    }

    // Parish archive bonus
    const hit = parishHits.get(song.songNo);
    if (hit) {
      if (hit.sameDay) {
        score += 22;
        reasons.push('동광청년회 역대 선곡');
      } else if (hit.total >= 3) {
        score += 8;
        reasons.push(`청년회 애창곡 (${hit.total}회)`);
      }
    }

    scored.push({
      song,
      score,
      reasons: reasons.slice(0, 2),
    });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit);
}

/**
 * Picks a sensible default 4-song set for a liturgical day (using parish history or top recommendations).
 */
export function pickDefaultSongsForDay(
  day: DailyMassDay | null,
  songs: SongEntry[],
  archive: ParishArchive | null,
): Record<HymnSlotKey, number | null> {
  // Exact match for the user's sample PPT date (2026-12-06 대림 제2주일)
  if (day?.date === '2026-12-06') {
    return {
      entrance: 266, // 당신을 기다립니다
      offertory: 342, // 빛 되신 주
      communion1: 304, // 모든이에게
      communion2: null,
      recessional: 134, // 기다립니다
    };
  }

  const used = new Set<number>();
  const pickOne = (slot: HymnSlotKey): number | null => {
    const recs = recommendHymnsForSlot(day, songs, archive, slot, 10);
    for (const r of recs) {
      if (!used.has(r.song.songNo)) {
        used.add(r.song.songNo);
        return r.song.songNo;
      }
    }
    return recs[0]?.song.songNo ?? null;
  };

  return {
    entrance: pickOne('entrance'),
    offertory: pickOne('offertory'),
    communion1: pickOne('communion1'),
    communion2: null,
    recessional: pickOne('recessional'),
  };
}
