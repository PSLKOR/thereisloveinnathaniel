import type {
  CustomSlideItem,
  DailyMassDay,
  HymnSlotKey,
  MassConfigState,
  MassSectionKey,
  OrdinaryAssetKey,
  ParsedAcclamation,
  ParsedPsalm,
  SlideModel,
  SongEntry,
  StoredImageAsset,
} from '../types/mass';
import {
  CREED_SLIDES,
  PRAYER_PRESETS,
  SEQUENCE_SLIDES,
} from './prayersData';
import {
  formatKoreanDate,
  parseGospelAcclamation,
  parseResponsorialPsalm,
} from './liturgyEngine';

export interface SplitScoreCacheEntry {
  chunks: string[];
  sliceMeta: Array<{ systemStart: number; systemEnd: number }>;
}

export interface DeckBuildInputs {
  day: DailyMassDay | null;
  config: MassConfigState;
  songMap: Map<number, SongEntry>;
  pdfPageCache: Record<number, string>; // 1-based PDF page -> dataURL
  splitScoreCache: Record<string, SplitScoreCacheEntry>; // 'p:123' or 'custom:entrance' -> split chunks
  customSongImages: Record<string, string>; // slotKey -> dataURL
  ordinaryAssets: Record<string, StoredImageAsset>; // OrdinaryAssetKey -> StoredImageAsset
  jejuJuboArtUrl?: string | null; // Resolved Jeju Diocese weekly bulletin page-1 artwork URL/dataURL
  jejuJuboLabel?: string | null;
  customSlides?: CustomSlideItem[];
}

export const ORDINARY_ASSET_META: Record<
  OrdinaryAssetKey,
  { label: string; section: string; hint: string; defaultComposerNo?: string }
> = {
  cover_art: {
    label: '미사 시작 대기 성화',
    section: '시작 예식',
    hint: '기본: 제주교구 주보 1면 그림 (직접 업로드 시 덮어쓰기)',
  },
  sign_of_cross: {
    label: '성호송 악보 (362 삼위일체 등)',
    section: '시작 예식',
    hint: '기본: 나타나엘 청년회 PPT 362번 악보 2장 자동 적용 (직접 업로드 시 덮어쓰기)',
  },
  kyrie: {
    label: '자비송 악보',
    section: '시작 예식',
    hint: '기본: 나타나엘 청년회 PPT 미사곡 2장 자동 적용 (직접 업로드 시 덮어쓰기)',
  },
  gloria: {
    label: '대영광송 악보',
    section: '시작 예식',
    hint: '기본: 나타나엘 청년회 PPT 미사곡 6장 자동 적용 (대림·사순 자동 생략)',
  },
  alleluia_strip: {
    label: '알렐루야 악보 띠',
    section: '말씀 전례',
    hint: '기본: 나타나엘 청년회 PPT 알렐루야 띠 자동 적용 (복음 환호송 상단)',
  },
  gospel_art: {
    label: '복음·강론 대기 성화',
    section: '말씀 전례',
    hint: '기본: 제주교구 주보 1면 그림 (직접 업로드 시 덮어쓰기)',
  },
  intercession: {
    label: '보편 지향 기도 응답 악보',
    section: '말씀 전례',
    hint: '기본: 나타나엘 청년회 PPT 응답 악보 자동 적용 (직접 업로드 시 덮어쓰기)',
  },
  sanctus: {
    label: '거룩하시도다 악보',
    section: '성찬 전례',
    hint: '기본: 나타나엘 청년회 PPT 미사곡 2장 자동 적용 (직접 업로드 시 덮어쓰기)',
  },
  memorial_acclamation: {
    label: '신앙의 신비여 악보',
    section: '성찬 전례',
    hint: '기본: 나타나엘 청년회 PPT 미사곡 자동 적용 (직접 업로드 시 덮어쓰기)',
  },
  doxology_amen: {
    label: '마침 영광송 · 아멘 악보',
    section: '성찬 전례',
    hint: '기본: 나타나엘 청년회 PPT 마침 영광송·아멘 자동 적용 (직접 업로드 시 덮어쓰기)',
  },
  lords_prayer: {
    label: '주님의 기도 악보',
    section: '성찬 전례',
    hint: '기본: 나타나엘 청년회 PPT 주님의 기도 4장 자동 적용 (직접 업로드 시 덮어쓰기)',
  },
  deliver_us: {
    label: '주님께 나라와 권능과 악보',
    section: '성찬 전례',
    hint: '기본: 나타나엘 청년회 PPT 응답 악보 자동 적용 (직접 업로드 시 덮어쓰기)',
  },
  agnus_dei: {
    label: '하느님의 어린양 악보',
    section: '성찬 전례',
    hint: '기본: 나타나엘 청년회 PPT 미사곡 2장 자동 적용 (직접 업로드 시 덮어쓰기)',
  },
  communion_art: {
    label: '영성체 후 묵상 성화',
    section: '성찬 전례',
    hint: '기본: 제주교구 주보 1면 그림 (직접 업로드 시 덮어쓰기)',
  },
};

const HYMN_SLOT_META: Record<
  HymnSlotKey,
  { label: string; section: 'introductory' | 'eucharist' | 'concluding'; sectionLabel: string }
> = {
  entrance: { label: '입당성가', section: 'introductory', sectionLabel: '시작 예식' },
  offertory: { label: '봉헌성가', section: 'eucharist', sectionLabel: '성찬 전례' },
  communion1: { label: '성체성가', section: 'eucharist', sectionLabel: '성찬 전례' },
  communion2: { label: '성체성가 (2곡)', section: 'eucharist', sectionLabel: '성찬 전례' },
  recessional: { label: '파견성가', section: 'concluding', sectionLabel: '마침 예식' },
};

function buildNoticeSlide(
  id: string,
  section: 'before' | 'concluding',
  sectionLabel: string,
  config: MassConfigState,
): SlideModel {
  const { notice } = config;
  return {
    id,
    section,
    sectionLabel,
    label: section === 'before' ? '청년회 모집 안내' : '마무리 청년회 안내',
    kind: 'notice',
    headerBadge: '동광성당 나타나엘 청년회',
    title: notice.groupBanner,
    subtitle: notice.targetAge,
    lines: [
      ...notice.headline.split('\n').filter(Boolean),
      '---',
      notice.massTime,
      notice.practiceTime,
      notice.contact,
    ],
  };
}

function buildSongSlides(
  slotKey: HymnSlotKey,
  songNo: number | null,
  inputs: DeckBuildInputs,
): SlideModel[] {
  if (!songNo) return [];
  const meta = HYMN_SLOT_META[slotKey];
  const song = inputs.songMap.get(songNo);
  const customImg = inputs.customSongImages[slotKey];
  const offset = inputs.config.pdfPageOffset;
  const splitEnabled = inputs.config.scoreLinesPerSlide > 0;

  if (customImg) {
    const split = splitEnabled ? inputs.splitScoreCache[`custom:${slotKey}`] : undefined;
    const chunks = split && split.chunks.length > 0 ? split.chunks : [customImg];
    return chunks.map((chunkUrl, idx) => ({
      id:
        chunks.length > 1
          ? `hymn-${slotKey}-custom-s${idx + 1}`
          : `hymn-${slotKey}-custom`,
      section: meta.section,
      sectionLabel: meta.sectionLabel,
      label:
        chunks.length > 1
          ? `${meta.label} · ${songNo} ${song?.title ?? ''} (${idx + 1}/${chunks.length})`.trim()
          : `${meta.label} · ${songNo} ${song?.title ?? ''}`.trim(),
      kind: 'score',
      headerBadge: meta.label,
      songNo,
      songTitle: song?.title ?? `${songNo}번 성가`,
      slotKey,
      imageUrl: chunkUrl,
    }));
  }

  const start = song?.pdfPageStart ? song.pdfPageStart + offset : undefined;
  const end = song?.pdfPageEnd ? song.pdfPageEnd + offset : start;

  if (start && end && end >= start) {
    const items: Array<{
      pdfPage: number;
      chunkIdx: number;
      isSplitChunk: boolean;
      imageUrl?: string;
    }> = [];

    for (let p = start; p <= end; p++) {
      const split = splitEnabled ? inputs.splitScoreCache[`p:${p}`] : undefined;
      if (split && split.chunks.length > 1) {
        split.chunks.forEach((chunkUrl, chunkIdx) => {
          items.push({
            pdfPage: p,
            chunkIdx,
            isSplitChunk: true,
            imageUrl: chunkUrl,
          });
        });
      } else {
        items.push({
          pdfPage: p,
          chunkIdx: 0,
          isSplitChunk: false,
          imageUrl: split?.chunks[0] ?? inputs.pdfPageCache[p],
        });
      }
    }

    const totalSlides = items.length;
    return items.map((item, idx) => ({
      id: item.isSplitChunk
        ? `hymn-${slotKey}-p${item.pdfPage}-s${item.chunkIdx + 1}`
        : `hymn-${slotKey}-p${item.pdfPage}`,
      section: meta.section,
      sectionLabel: meta.sectionLabel,
      label:
        totalSlides > 1
          ? `${meta.label} · ${songNo} ${song?.title ?? ''} (${idx + 1}/${totalSlides})`
          : `${meta.label} · ${songNo} ${song?.title ?? ''}`,
      kind: 'score',
      headerBadge: meta.label,
      songNo,
      songTitle: song?.title ?? `${songNo}번 성가`,
      subtitle: song?.semanticSummary,
      pdfPage: item.pdfPage,
      slotKey,
      imageUrl: item.imageUrl,
    }));
  }

  return [
    {
      id: `hymn-${slotKey}-placeholder`,
      section: meta.section,
      sectionLabel: meta.sectionLabel,
      label: `${meta.label} · ${songNo} ${song?.title ?? ''}`,
      kind: 'score',
      headerBadge: meta.label,
      songNo,
      songTitle: song?.title ?? `${songNo}번 성가`,
      subtitle: song?.semanticSummary,
      slotKey,
    },
  ];
}

const DEFAULT_CANVA_ART: Partial<Record<OrdinaryAssetKey, string>> = {
  cover_art: './brand/slide-cover.jpg',
  gospel_art: './brand/slide-gospel.jpg',
  communion_art: './brand/slide-communion.jpg',
};

/**
 * Built-in Mass Ordinary score slides extracted directly from the parish PPT
 * in Google Drive (Chant/TalkFile_2026.12.06 (나타나엘청년회).pptx).
 */
export const BUILT_IN_ORDINARY_SLIDES: Partial<Record<OrdinaryAssetKey, string[]>> = {
  sign_of_cross: [
    './data/ordinary/sign_of_cross_1.jpg',
    './data/ordinary/sign_of_cross_2.jpg',
  ],
  kyrie: [
    './data/ordinary/kyrie_1.jpg',
    './data/ordinary/kyrie_2.jpg',
  ],
  gloria: [
    './data/ordinary/gloria_1.jpg',
    './data/ordinary/gloria_2.jpg',
    './data/ordinary/gloria_3.jpg',
    './data/ordinary/gloria_4.jpg',
    './data/ordinary/gloria_5.jpg',
    './data/ordinary/gloria_6.jpg',
  ],
  alleluia_strip: ['./data/ordinary/alleluia_strip.jpg'],
  intercession: ['./data/ordinary/intercession.jpg'],
  sanctus: [
    './data/ordinary/sanctus_1.jpg',
    './data/ordinary/sanctus_2.jpg',
  ],
  memorial_acclamation: ['./data/ordinary/memorial_acclamation.jpg'],
  doxology_amen: ['./data/ordinary/doxology_amen.jpg'],
  lords_prayer: [
    './data/ordinary/lords_prayer_1.jpg',
    './data/ordinary/lords_prayer_2.jpg',
    './data/ordinary/lords_prayer_3.jpg',
    './data/ordinary/lords_prayer_4.jpg',
  ],
  deliver_us: ['./data/ordinary/deliver_us.jpg'],
  agnus_dei: [
    './data/ordinary/agnus_dei_1.jpg',
    './data/ordinary/agnus_dei_2.jpg',
  ],
};

/**
 * Fallback PDF page ranges in 『나는 주님께 노래하리라』 for 신상옥 미사곡 (#16~#25).
 */
export const DEFAULT_ORDINARY_PAGES: Partial<Record<OrdinaryAssetKey, number[]>> = {
  kyrie: [38],
  gloria: [39, 40, 41],
  intercession: [44],
  sanctus: [45],
  memorial_acclamation: [46],
  doxology_amen: [47],
  lords_prayer: [48, 49, 50],
  deliver_us: [51],
  agnus_dei: [52],
};

function buildOrdinarySlides(
  assetKey: OrdinaryAssetKey,
  section: SlideModel['section'],
  sectionLabel: string,
  title: string,
  inputs: DeckBuildInputs,
  extra?: Partial<SlideModel>,
): SlideModel[] {
  const customAsset = inputs.ordinaryAssets[assetKey];
  if (customAsset) {
    return [
      {
        id: `ordinary-${assetKey}`,
        section,
        sectionLabel,
        label: title,
        kind: assetKey.endsWith('_art') ? 'image_full' : 'score',
        headerBadge: `${inputs.config.ordinaryComposer} 미사곡`,
        title,
        songTitle: title,
        assetKey,
        imageUrl: customAsset.dataUrl,
        ...extra,
      },
    ];
  }

  // For sacred art slots, default to Jeju Diocese weekly bulletin (<가톨릭제주>) page-1 artwork
  if (assetKey.endsWith('_art') && inputs.config.useJejuJuboArt && inputs.jejuJuboArtUrl) {
    return [
      {
        id: `ordinary-${assetKey}`,
        section,
        sectionLabel,
        label: title,
        kind: 'image_full',
        headerBadge: inputs.jejuJuboLabel || '제주교구 주보 1면',
        title,
        songTitle: title,
        assetKey,
        imageUrl: inputs.jejuJuboArtUrl,
        ...extra,
      },
    ];
  }

  const fallbackArt = DEFAULT_CANVA_ART[assetKey];
  if (fallbackArt) {
    return [
      {
        id: `ordinary-${assetKey}`,
        section,
        sectionLabel,
        label: title,
        kind: 'image_full',
        headerBadge: `${inputs.config.ordinaryComposer} 미사곡`,
        title,
        songTitle: title,
        assetKey,
        imageUrl: fallbackArt,
        ...extra,
      },
    ];
  }

  // Use parish PPT Mass Ordinary score slides by default
  const builtInOrdinary = BUILT_IN_ORDINARY_SLIDES[assetKey];
  if (builtInOrdinary && builtInOrdinary.length > 0) {
    return builtInOrdinary.map((imgPath, idx) => ({
      id:
        builtInOrdinary.length > 1
          ? `ordinary-${assetKey}-p${idx + 1}`
          : `ordinary-${assetKey}`,
      section,
      sectionLabel,
      label:
        builtInOrdinary.length > 1
          ? `${title} (${idx + 1}/${builtInOrdinary.length})`
          : title,
      kind: 'score' as const,
      headerBadge: `${inputs.config.ordinaryComposer} 미사곡`,
      title,
      songTitle: title,
      assetKey,
      imageUrl: imgPath,
      ...extra,
    }));
  }

  const ordinaryPages = DEFAULT_ORDINARY_PAGES[assetKey];
  if (ordinaryPages && ordinaryPages.length > 0) {
    const offset = inputs.config.pdfPageOffset;
    return ordinaryPages.map((rawPage, idx) => {
      const p = rawPage + offset;
      return {
        id:
          ordinaryPages.length > 1
            ? `ordinary-${assetKey}-p${idx + 1}`
            : `ordinary-${assetKey}`,
        section,
        sectionLabel,
        label:
          ordinaryPages.length > 1
            ? `${title} (${idx + 1}/${ordinaryPages.length})`
            : title,
        kind: 'score' as const,
        headerBadge: `${inputs.config.ordinaryComposer} 미사곡`,
        title,
        songTitle: title,
        pdfPage: p,
        assetKey,
        imageUrl: inputs.pdfPageCache[p],
        ...extra,
      };
    });
  }

  return [
    {
      id: `ordinary-${assetKey}`,
      section,
      sectionLabel,
      label: title,
      kind: assetKey.endsWith('_art') ? 'image_full' : 'score',
      headerBadge: `${inputs.config.ordinaryComposer} 미사곡`,
      title,
      songTitle: title,
      assetKey,
      ...extra,
    },
  ];
}

export function buildSlideDeck(inputs: DeckBuildInputs): {
  slides: SlideModel[];
  psalm: ParsedPsalm;
  acclamation: ParsedAcclamation;
} {
  const { day, config } = inputs;
  const slides: SlideModel[] = [];
  const liturgicalBanner = day
    ? `${formatKoreanDate(day.date)} · ${day.liturgicalTitle}`
    : formatKoreanDate(config.date);

  // ==================== 1. 미사 전 기도 & 공지 ====================
  const beforePresets = PRAYER_PRESETS.filter(
    (p) => p.category === 'before' && config.enabledPrayersBefore.includes(p.id),
  );

  for (const preset of beforePresets) {
    preset.slides.forEach((s, idx) => {
      slides.push({
        id: `prayer-before-${preset.id}-${idx}`,
        section: 'before',
        sectionLabel: '미사 전',
        label:
          preset.slides.length > 1
            ? `${preset.name} (${idx + 1}/${preset.slides.length})`
            : preset.name,
        kind: 'prayer',
        contentGroup: `prayer-before:${preset.id}`,
        headerBadge: s.title,
        title: s.title,
        subtitle: s.subtitle,
        lines: s.lines,
        footerNote: s.footerNote,
      });
    });

    // Right after youth prayer, insert recruitment notice (matches original PPT)
    if (preset.id === 'youth_prayer') {
      slides.push(buildNoticeSlide('notice-before', 'before', '미사 전', config));
    }
  }

  if (!config.enabledPrayersBefore.includes('youth_prayer')) {
    slides.push(buildNoticeSlide('notice-before', 'before', '미사 전', config));
  }

  // ==================== 2. 시작 예식 ====================
  slides.push(
    ...buildOrdinarySlides('cover_art', 'introductory', '시작 예식', '미사 시작 대기 화면', inputs, {
      headerBadge: liturgicalBanner,
      subtitle: day?.subtitle || '동광성당 나타나엘 청년미사',
    }),
  );

  // 입당성가
  slides.push(...buildSongSlides('entrance', config.selectedSongs.entrance, inputs));

  // 성호송 (본당 PPT 362 삼위일체 기본 / 다른 번호 선택 시 PDF·보관함 / 개별 업로드 시 덮어쓰기)
  const signSong = config.signOfCrossSongNo
    ? inputs.songMap.get(config.signOfCrossSongNo)
    : undefined;
  const customSignImg = inputs.ordinaryAssets.sign_of_cross?.dataUrl;
  const builtInSign = BUILT_IN_ORDINARY_SLIDES.sign_of_cross;

  if (customSignImg) {
    slides.push({
      id: 'ordinary-sign-of-cross',
      section: 'introductory',
      sectionLabel: '시작 예식',
      label: signSong ? `성호송 · ${signSong.songNo} ${signSong.title}` : '성호송',
      kind: 'score',
      headerBadge: '성호송',
      songNo: signSong?.songNo,
      songTitle: signSong?.title ?? '성호송 (362 삼위일체)',
      assetKey: 'sign_of_cross',
      imageUrl: customSignImg,
    });
  } else if (
    (!config.signOfCrossSongNo || config.signOfCrossSongNo === 362) &&
    builtInSign &&
    builtInSign.length > 0
  ) {
    builtInSign.forEach((imgPath, idx) => {
      slides.push({
        id:
          builtInSign.length > 1
            ? `ordinary-sign-of-cross-p${idx + 1}`
            : 'ordinary-sign-of-cross',
        section: 'introductory',
        sectionLabel: '시작 예식',
        label:
          builtInSign.length > 1
            ? `성호송 · 362 삼위일체 (${idx + 1}/${builtInSign.length})`
            : '성호송 · 362 삼위일체',
        kind: 'score',
        headerBadge: '성호송',
        songNo: 362,
        songTitle: '삼위일체',
        assetKey: 'sign_of_cross',
        imageUrl: imgPath,
      });
    });
  } else {
    const signPage = signSong?.pdfPageStart
      ? signSong.pdfPageStart + config.pdfPageOffset
      : undefined;
    slides.push({
      id: 'ordinary-sign-of-cross',
      section: 'introductory',
      sectionLabel: '시작 예식',
      label: signSong ? `성호송 · ${signSong.songNo} ${signSong.title}` : '성호송',
      kind: 'score',
      headerBadge: '성호송',
      songNo: signSong?.songNo,
      songTitle: signSong?.title ?? '성호송 (362 삼위일체)',
      pdfPage: signPage,
      assetKey: 'sign_of_cross',
      imageUrl: signPage ? inputs.pdfPageCache[signPage] : undefined,
    });
  }

  // 자비송
  slides.push(
    ...buildOrdinarySlides('kyrie', 'introductory', '시작 예식', '자비송', inputs),
  );

  // 대영광송 (전례 시기 규칙에 따라 자동 숨김 또는 표시)
  if (config.includeGloria) {
    slides.push(
      ...buildOrdinarySlides('gloria', 'introductory', '시작 예식', '대영광송', inputs),
    );
  }

  // ==================== 3. 말씀 전례 ====================
  const psalm =
    config.psalmOverride ?? parseResponsorialPsalm(day?.responsorialPsalm);

  psalm.stanzas.forEach((stanzaLines, idx) => {
    slides.push({
      id: `psalm-${idx}`,
      section: 'word',
      sectionLabel: '말씀 전례',
      label: `화답송 (${idx + 1}/${psalm.stanzas.length})`,
      kind: 'psalm',
      headerBadge: '<화답송>',
      citation: psalm.citation,
      refrain: psalm.refrain,
      lines: stanzaLines,
    });
  });

  // 부속가 (부활/성령강림/성체성혈 대축일 자동 표시)
  if (config.sequence !== 'none') {
    const seqSlides = SEQUENCE_SLIDES[config.sequence];
    seqSlides.forEach((s, idx) => {
      slides.push({
        id: `sequence-${config.sequence}-${idx}`,
        section: 'word',
        sectionLabel: '말씀 전례',
        label: `부속가 (${idx + 1}/${seqSlides.length})`,
        kind: 'sequence',
        headerBadge: s.title,
        title: s.title,
        subtitle: s.subtitle,
        lines: s.lines,
      });
    });
  }

  // 복음 환호송
  const acclamation =
    config.acclamationOverride ??
    parseGospelAcclamation(day?.gospelAcclamation, config.isLentAcclamation);

  slides.push({
    id: 'gospel-acclamation',
    section: 'word',
    sectionLabel: '말씀 전례',
    label: acclamation.isLentMode ? '복음 환호송 (사순)' : '복음 환호송 (알렐루야)',
    kind: 'acclamation',
    headerBadge: '<복음 환호송>',
    citation: acclamation.citation,
    refrain: acclamation.refrain,
    lines: acclamation.verseLines,
    stripImageUrl: acclamation.isLentMode
      ? undefined
      : inputs.ordinaryAssets.alleluia_strip?.dataUrl ||
        BUILT_IN_ORDINARY_SLIDES.alleluia_strip?.[0],
    isLentMode: acclamation.isLentMode,
    assetKey: 'alleluia_strip',
  });

  // 복음·강론 대기 성화
  slides.push(
    ...buildOrdinarySlides('gospel_art', 'word', '말씀 전례', '복음 · 강론 대기 성화', inputs, {
      headerBadge: day?.gospel?.citation || '복음 말씀',
      subtitle: day?.gospel?.heading || liturgicalBanner,
    }),
  );

  // 신경 (사도신경 / 니케아-콘스탄티노폴리스 신경)
  const creedSlides = CREED_SLIDES[config.creed];
  creedSlides.forEach((s, idx) => {
    slides.push({
      id: `creed-${config.creed}-${idx}`,
      section: 'word',
      sectionLabel: '말씀 전례',
      label: `${config.creed === 'apostles' ? '사도 신경' : '니케아 신경'} (${idx + 1}/${creedSlides.length})`,
      kind: 'creed',
      headerBadge: s.title,
      title: s.title,
      lines: s.lines,
      footerNote: s.footerNote,
    });
  });

  // 보편 지향 기도 응답
  slides.push(
    ...buildOrdinarySlides('intercession', 'word', '말씀 전례', '보편 지향 기도 응답', inputs),
  );

  // ==================== 4. 성찬 전례 ====================
  slides.push(...buildSongSlides('offertory', config.selectedSongs.offertory, inputs));

  slides.push(
    ...buildOrdinarySlides('sanctus', 'eucharist', '성찬 전례', '거룩하시도다', inputs),
  );
  slides.push(
    ...buildOrdinarySlides(
      'memorial_acclamation',
      'eucharist',
      '성찬 전례',
      '신앙의 신비여',
      inputs,
    ),
  );
  slides.push(
    ...buildOrdinarySlides(
      'doxology_amen',
      'eucharist',
      '성찬 전례',
      '마침 영광송 · 아멘',
      inputs,
    ),
  );
  slides.push(
    ...buildOrdinarySlides('lords_prayer', 'eucharist', '성찬 전례', '주님의 기도', inputs),
  );
  slides.push(
    ...buildOrdinarySlides(
      'deliver_us',
      'eucharist',
      '성찬 전례',
      '주님께 나라와 권능과',
      inputs,
    ),
  );
  slides.push(
    ...buildOrdinarySlides('agnus_dei', 'eucharist', '성찬 전례', '하느님의 어린양', inputs),
  );

  // 성체성가 1, 2
  slides.push(...buildSongSlides('communion1', config.selectedSongs.communion1, inputs));
  slides.push(...buildSongSlides('communion2', config.selectedSongs.communion2, inputs));

  // 영성체 후 묵상 성화
  slides.push(
    ...buildOrdinarySlides('communion_art', 'eucharist', '성찬 전례', '영성체 후 묵상 성화', inputs, {
      headerBadge: '영성체 후 묵상',
      subtitle: day?.communionAntiphon?.body,
    }),
  );

  // ==================== 5. 마침 예식 & 미사 후 기도 ====================
  const afterPresets = PRAYER_PRESETS.filter(
    (p) => p.category === 'after' && config.enabledPrayersAfter.includes(p.id),
  );

  for (const preset of afterPresets) {
    preset.slides.forEach((s, idx) => {
      slides.push({
        id: `prayer-after-${preset.id}-${idx}`,
        section: 'concluding',
        sectionLabel: '마침 예식',
        label:
          preset.slides.length > 1
            ? `${preset.name} (${idx + 1}/${preset.slides.length})`
            : preset.name,
        kind: 'prayer',
        contentGroup: `prayer-after:${preset.id}`,
        headerBadge: s.title,
        title: s.title,
        subtitle: s.subtitle,
        lines: s.lines,
        footerNote: s.footerNote,
      });
    });
  }

  // 파견성가
  slides.push(...buildSongSlides('recessional', config.selectedSongs.recessional, inputs));

  // 마무리 청년회 안내
  if (config.includeEndingNotice) {
    slides.push(buildNoticeSlide('notice-after', 'concluding', '마침 예식', config));
  }

  const withCustom =
    inputs.customSlides && inputs.customSlides.length > 0
      ? insertCustomSlides(slides, inputs.customSlides)
      : slides;

  const finalSlides = config.insertBlankBetweenContents
    ? insertBlankSeparatorSlides(withCustom, config.blankSlideColor)
    : withCustom;

  return { slides: finalSlides, psalm, acclamation };
}

function getSlideContentGroup(slide: SlideModel): string {
  if (slide.contentGroup) return slide.contentGroup;
  if (slide.slotKey) return `hymn:${slide.slotKey}`;
  if (slide.assetKey) return `ordinary:${slide.assetKey}`;
  if (slide.kind === 'psalm') return 'psalm';
  if (slide.kind === 'sequence') return 'sequence';
  if (slide.kind === 'acclamation') return 'acclamation';
  if (slide.kind === 'creed') return 'creed';
  return slide.id;
}

function insertBlankSeparatorSlides(
  slides: SlideModel[],
  blankColor: 'black' | 'white',
): SlideModel[] {
  if (slides.length <= 1) return slides;
  const out: SlideModel[] = [];

  for (let i = 0; i < slides.length; i++) {
    const cur = slides[i];
    out.push(cur);
    if (i < slides.length - 1) {
      const next = slides[i + 1];
      if (cur.kind !== 'blank' && next.kind !== 'blank') {
        const curGroup = getSlideContentGroup(cur);
        const nextGroup = getSlideContentGroup(next);
        if (curGroup !== nextGroup) {
          out.push({
            id: `blank-after-${cur.id}`,
            section: cur.section,
            sectionLabel: cur.sectionLabel,
            label: '공백 페이지',
            kind: 'blank',
            blankColor,
            contentGroup: `blank:${cur.id}`,
          });
        }
      }
    }
  }
  return out;
}

export const SECTION_LABELS: Record<MassSectionKey, string> = {
  before: '미사 전',
  introductory: '시작 예식',
  word: '말씀 전례',
  eucharist: '성찬 전례',
  concluding: '마침 예식',
};

export function customItemToSlideModel(
  item: CustomSlideItem,
  sectionOverride?: { section: MassSectionKey; sectionLabel: string },
): SlideModel {
  const section = sectionOverride?.section ?? item.section;
  const sectionLabel = sectionOverride?.sectionLabel ?? item.sectionLabel;
  const contentGroup = `custom:${item.groupId ?? item.id}`;

  if (item.mode === 'image_full') {
    return {
      id: item.id,
      section,
      sectionLabel,
      label: item.label || item.title || '임의 이미지 슬라이드',
      kind: 'image_full',
      contentGroup,
      headerBadge: item.title || '임의 추가 슬라이드',
      title: item.title || item.label || '임의 추가 슬라이드',
      subtitle: item.subtitle,
      imageUrl: item.imageUrl,
      isCustom: true,
    };
  }

  if (item.mode === 'image_score') {
    return {
      id: item.id,
      section,
      sectionLabel,
      label: item.label || item.title || '임의 악보·문서 슬라이드',
      kind: 'score',
      contentGroup,
      headerBadge: item.subtitle || '임의 추가 악보',
      title: item.title || item.label,
      songTitle: item.title || item.label || '임의 추가 슬라이드',
      imageUrl: item.imageUrl,
      isCustom: true,
    };
  }

  return {
    id: item.id,
    section,
    sectionLabel,
    label: item.label || item.title || '임의 텍스트 슬라이드',
    kind: 'prayer',
    contentGroup,
    headerBadge: item.title || '안내',
    title: item.title || item.label || '안내',
    subtitle: item.subtitle,
    lines: item.lines && item.lines.length > 0 ? item.lines : [''],
    footerNote: item.footerNote,
    isCustom: true,
  };
}

function insertCustomSlides(
  baseSlides: SlideModel[],
  customSlides: CustomSlideItem[],
): SlideModel[] {
  const result = [...baseSlides];
  // Track last inserted slide ID for each placement anchor so multiple slides
  // sharing the same placement preserve their creation/list order.
  const lastInsertedForPlacement = new Map<string, string>();

  for (const item of customSlides) {
    const { placement } = item;
    const prevAtSameAnchor = lastInsertedForPlacement.get(placement);

    if (prevAtSameAnchor) {
      const prevIdx = result.findIndex((s) => s.id === prevAtSameAnchor);
      if (prevIdx >= 0) {
        const anchor = result[prevIdx];
        result.splice(
          prevIdx + 1,
          0,
          customItemToSlideModel(item, {
            section: anchor.section,
            sectionLabel: anchor.sectionLabel,
          }),
        );
        lastInsertedForPlacement.set(placement, item.id);
        continue;
      }
    }

    if (placement === 'start') {
      const firstSection: MassSectionKey = result[0]?.section ?? 'before';
      const firstLabel = result[0]?.sectionLabel ?? SECTION_LABELS[firstSection];
      result.unshift(
        customItemToSlideModel(item, {
          section: firstSection,
          sectionLabel: firstLabel,
        }),
      );
      lastInsertedForPlacement.set(placement, item.id);
      continue;
    }

    if (placement.startsWith('after:')) {
      const targetId = placement.slice('after:'.length);
      const targetIdx = result.findIndex((s) => s.id === targetId);
      if (targetIdx >= 0) {
        const anchor = result[targetIdx];
        result.splice(
          targetIdx + 1,
          0,
          customItemToSlideModel(item, {
            section: anchor.section,
            sectionLabel: anchor.sectionLabel,
          }),
        );
        lastInsertedForPlacement.set(placement, item.id);
        continue;
      }
    }

    if (placement.startsWith('section:')) {
      const secKey = placement.slice('section:'.length) as MassSectionKey;
      let lastSecIdx = -1;
      for (let i = result.length - 1; i >= 0; i--) {
        if (result[i].section === secKey) {
          lastSecIdx = i;
          break;
        }
      }
      if (lastSecIdx >= 0) {
        const secLabel = result[lastSecIdx].sectionLabel;
        result.splice(
          lastSecIdx + 1,
          0,
          customItemToSlideModel(item, {
            section: secKey,
            sectionLabel: secLabel,
          }),
        );
        lastInsertedForPlacement.set(placement, item.id);
        continue;
      }
    }

    // Fallback ('end' or missing anchor): append to end of matching section or deck end
    result.push(
      customItemToSlideModel(item, {
        section: item.section || 'concluding',
        sectionLabel: item.sectionLabel || SECTION_LABELS[item.section || 'concluding'],
      }),
    );
    lastInsertedForPlacement.set(placement, item.id);
  }

  return result;
}
