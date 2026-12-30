export type LiturgicalSeason = 'advent' | 'christmas' | 'lent' | 'easter' | 'ordinary';
export type LiturgicalColor = 'violet' | 'white' | 'red' | 'green' | 'rose';
export type LiturgicalRank = 'solemnity' | 'feast' | 'sunday' | 'memorial' | 'weekday';

export interface ScriptureRef {
  book: string;
  chapter?: number;
  verseStart?: number;
  verseEnd?: number;
  raw?: string;
}

export interface MassReadingSlot {
  slotName: string;
  heading?: string;
  citation?: string;
  scriptureRefs?: ScriptureRef[];
  body: string;
}

export interface DailyMassVariant {
  id: string;
  label: string;
  liturgicalTitle: string;
  season: LiturgicalSeason;
  color: LiturgicalColor;
  rank: LiturgicalRank;
  isSolemnity?: boolean;
  subtitle?: string;
  entranceAntiphon?: MassReadingSlot;
  collectPrayer?: string;
  firstReading?: MassReadingSlot;
  responsorialPsalm?: MassReadingSlot;
  secondReading?: MassReadingSlot;
  gospelAcclamation?: MassReadingSlot;
  gospel?: MassReadingSlot;
  prayerOverOfferings?: string;
  communionAntiphon?: MassReadingSlot;
  prayerAfterCommunion?: string;
  extractedThemes?: string[];
}

export interface DailyMassDay {
  date: string;
  liturgicalTitle: string;
  season: LiturgicalSeason;
  color: LiturgicalColor;
  rank: LiturgicalRank;
  isSolemnity?: boolean;
  subtitle?: string;
  entranceAntiphon?: MassReadingSlot;
  collectPrayer?: string;
  firstReading?: MassReadingSlot;
  responsorialPsalm?: MassReadingSlot;
  secondReading?: MassReadingSlot;
  gospelAcclamation?: MassReadingSlot;
  gospel?: MassReadingSlot;
  prayerOverOfferings?: string;
  communionAntiphon?: MassReadingSlot;
  prayerAfterCommunion?: string;
  extractedThemes?: string[];
  massVariants?: DailyMassVariant[];
}

export interface DailyMassBundle {
  source: string;
  fromDate: string;
  toDate: string;
  count: number;
  generatedAt: string;
  days: Record<string, DailyMassDay>;
}

export interface SongEntry {
  bookId: string;
  songNo: number;
  title: string;
  bookCategory: string;
  scriptureRefs: ScriptureRef[];
  seasons: LiturgicalSeason[];
  seasonExclusive: boolean;
  hasAlleluia: boolean;
  isMarian: boolean;
  slotScores: {
    entrance: number;
    offertory: number;
    communion: number;
    recessional: number;
  };
  themes: string[];
  mood: string;
  singability: string;
  pdfPageStart?: number;
  pdfPageEnd?: number;
  semanticSummary?: string;
}

export interface MassOrdinaryItem {
  bookId: string;
  songNo: number;
  composer: string;
  title: string;
  partType: string;
}

export interface NajunoCatalog {
  bookId: string;
  bookTitle: string;
  edition: string;
  totalSongs: number;
  massOrdinary: MassOrdinaryItem[];
  songs: SongEntry[];
}

export interface ParishArchiveSongItem {
  bookId?: string;
  uid?: string | null;
  songNo: number;
  title: string;
  raw: string;
  avoidNext?: boolean;
}

export interface ParishArchiveRecord {
  date: string;
  liturgicalYear: number;
  cycle: string;
  liturgicalKey: string;
  rawTitle: string;
  slots: {
    entrance?: ParishArchiveSongItem[];
    offertory?: ParishArchiveSongItem[];
    communion?: ParishArchiveSongItem[];
    recessional?: ParishArchiveSongItem[];
  };
}

export interface ParishArchive {
  parishName: string;
  totalSundays: number;
  records: ParishArchiveRecord[];
}

export interface LiturgicalWarning {
  severity: 'error' | 'warning';
  code: string;
  message: string;
}

export type HymnSlotKey = 'entrance' | 'offertory' | 'communion1' | 'communion2' | 'recessional';

export type SequenceType = 'none' | 'easter' | 'pentecost' | 'corpus_short' | 'corpus_long';
export type CreedType = 'apostles' | 'nicene';
export type SlideTheme = 'light' | 'dark';

export interface PrayerSlideContent {
  title: string;
  subtitle?: string;
  lines: string[];
  footerNote?: string;
  isNotice?: boolean;
}

export type PrayerCategory = 'before' | 'before_recessional' | 'after';

export interface PrayerPreset {
  id: string;
  name: string;
  category: PrayerCategory;
  defaultEnabled: boolean;
  isCustom?: boolean;
  description?: string;
  slides: PrayerSlideContent[];
}

export type OrdinaryAssetKey =
  | 'cover_art'
  | 'gospel_art'
  | 'communion_art'
  | 'sign_of_cross'
  | 'kyrie'
  | 'gloria'
  | 'alleluia_strip'
  | 'intercession'
  | 'sanctus'
  | 'memorial_acclamation'
  | 'doxology_amen'
  | 'lords_prayer'
  | 'deliver_us'
  | 'agnus_dei';

export interface StoredImageAsset {
  key: string;
  name: string;
  dataUrl: string;
  width: number;
  height: number;
  updatedAt: number;
}

export interface ParsedPsalm {
  citation: string;
  refrain: string;
  stanzas: string[][];
}

export interface ParsedAcclamation {
  isLentMode: boolean;
  refrain: string;
  verseLines: string[];
  citation?: string;
}

export type MassSectionKey =
  | 'before'
  | 'introductory'
  | 'word'
  | 'eucharist'
  | 'concluding';

export type SlideLayoutKind =
  | 'prayer'
  | 'notice'
  | 'image_full'
  | 'score'
  | 'psalm'
  | 'acclamation'
  | 'sequence'
  | 'creed'
  | 'blank';

export type BlankSlideColor = 'black' | 'white';

export interface SlideModel {
  id: string;
  section: MassSectionKey;
  sectionLabel: string;
  label: string;
  kind: SlideLayoutKind;
  contentGroup?: string;
  blankColor?: BlankSlideColor;
  headerBadge?: string;
  title?: string;
  subtitle?: string;
  citation?: string;
  refrain?: string;
  lines?: string[];
  footerNote?: string;
  imageUrl?: string;
  stripImageUrl?: string;
  songNo?: number;
  songTitle?: string;
  pdfPage?: number;
  slotKey?: HymnSlotKey;
  assetKey?: OrdinaryAssetKey;
  hiddenByRule?: boolean;
  ruleReason?: string;
  isLentMode?: boolean;
  isCustom?: boolean;
}

export type CustomSlideMode = 'text' | 'image_full' | 'image_score';

export interface CustomSlideItem {
  id: string;
  groupId?: string;
  mode: CustomSlideMode;
  label: string;
  title?: string;
  subtitle?: string;
  lines?: string[];
  footerNote?: string;
  imageUrl?: string;
  placement: string; // 'start' | 'end' | 'section:<MassSectionKey>' | 'after:<slideId>'
  section: MassSectionKey;
  sectionLabel: string;
  createdAt: number;
}

export interface SavedMassDatePlan {
  date: string;
  massVariantId?: string | null;
  selectedSongs: Record<HymnSlotKey, number | null>;
  customSongImages: Record<string, string>;
  signOfCrossSongNo: number | null;
  includeGloria: boolean;
  autoGloria: boolean;
  isLentAcclamation: boolean;
  autoLentAcclamation: boolean;
  sequence: SequenceType;
  autoSequence: boolean;
  creed: CreedType;
  psalmOverride?: ParsedPsalm | null;
  acclamationOverride?: ParsedAcclamation | null;
  jejuJuboDateOverride: string | null;
  hiddenSlideIds: string[];
  customSlideOrder?: string[];
  savedAt: number;
}

export interface NoticeConfig {
  headline: string;
  targetAge: string;
  groupBanner: string;
  massTime: string;
  practiceTime: string;
  contact: string;
}

export interface TextTypographyConfig {
  /** 본문 글자 크기 (pt, 기본 28) */
  fontSizePt: number;
  /** 줄 간격 배수 (기본 1.5) */
  lineHeight: number;
  /** 자간 (pt, 기본 0, 음수=좁게 / 양수=넓게) */
  letterSpacingPt: number;
  /** 문단(줄) 사이 추가 간격 (pt, 기본 6) */
  paraGapPt: number;
  /** 제목 글자 크기 (pt, 기본 28) */
  titleSizePt: number;
  /** 상자를 넘치는 긴 슬라이드 자동 축소 허용 (기본 true) */
  autoFitOverflow: boolean;
  /** 화답송·복음 환호송 본문에도 함께 적용 (기본 true) */
  applyToLiturgicalReadings: boolean;
}

export interface MassConfigState {
  date: string;
  massVariantId: string | null;
  includeGloria: boolean;
  autoGloria: boolean;
  isLentAcclamation: boolean;
  autoLentAcclamation: boolean;
  sequence: SequenceType;
  autoSequence: boolean;
  creed: CreedType;
  theme: SlideTheme;
  selectedSongs: Record<HymnSlotKey, number | null>;
  signOfCrossSongNo: number | null;
  ordinaryComposer: string;
  prayers: PrayerPreset[];
  enabledPrayersBefore: string[];
  enabledPrayersBeforeRecessional: string[];
  enabledPrayersAfter: string[];
  includeEndingArt: boolean;
  includeEndingNotice: boolean;
  insertBlankBetweenContents: boolean;
  blankSlideColor: BlankSlideColor;
  pdfPageOffset: number;
  autoCropScores: boolean;
  scoreLinesPerSlide: number; // 0 = no split, 3 = default 3 staves per slide (입·봉·성·파 only)
  useJejuJuboArt: boolean;
  jejuJuboDateOverride: string | null;
  psalmOverride?: ParsedPsalm | null;
  acclamationOverride?: ParsedAcclamation | null;
  notice: NoticeConfig;
  typography: TextTypographyConfig;
  hiddenSlideIds: string[];
  customSlideOrder: string[];
}
