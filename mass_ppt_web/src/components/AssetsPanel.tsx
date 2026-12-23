import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FolderArchive,
  ImagePlus,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { OrdinaryAssetKey, StoredImageAsset } from '../types/mass';
import {
  BUILT_IN_ORDINARY_SLIDES,
  ORDINARY_ASSET_META,
} from '../lib/slideDeckBuilder';
import {
  extractImagesFromPptx,
  type ExtractedPptxImage,
} from '../lib/assetStore';
import type { JejuJuboManifest, ResolvedJejuJubo } from '../lib/jejuJubo';

interface AssetsPanelProps {
  ordinaryAssets: Record<string, StoredImageAsset>;
  ordinaryComposer: string;
  useJejuJuboArt: boolean;
  jejuJuboDateOverride: string | null;
  jejuJuboManifest: JejuJuboManifest | null;
  resolvedJejuJubo: ResolvedJejuJubo | null;
  customJejuJuboArt: {
    name: string;
    dataUrl: string;
    width: number;
    height: number;
  } | null;
  onToggleJejuJuboArt: (enabled: boolean) => void;
  onChangeJejuJuboOverride: (dateOverride: string | null) => void;
  onUploadJejuJuboFile: (file: File) => void;
  onClearCustomJejuJubo: () => void;
  onChangeComposer: (composer: string) => void;
  onUploadAsset: (key: OrdinaryAssetKey, file: File) => void;
  onAssignExtractedImage: (key: OrdinaryAssetKey, img: ExtractedPptxImage) => void;
  onDeleteAsset: (key: OrdinaryAssetKey) => void;
  onNotify: (msg: string) => void;
}

const ALL_ASSET_KEYS = (Object.keys(ORDINARY_ASSET_META) as OrdinaryAssetKey[]).filter(
  (k) => k !== 'sign_of_cross',
);
const ART_ASSET_KEYS: OrdinaryAssetKey[] = ['cover_art', 'gospel_art', 'communion_art'];
const ORDINARY_SCORE_KEYS: OrdinaryAssetKey[] = ALL_ASSET_KEYS.filter(
  (k) => !k.endsWith('_art'),
);

export const AssetsPanel: React.FC<AssetsPanelProps> = ({
  ordinaryAssets,
  ordinaryComposer,
  useJejuJuboArt,
  jejuJuboDateOverride,
  jejuJuboManifest,
  resolvedJejuJubo,
  customJejuJuboArt,
  onToggleJejuJuboArt,
  onChangeJejuJuboOverride,
  onUploadJejuJuboFile,
  onClearCustomJejuJubo,
  onChangeComposer,
  onUploadAsset,
  onAssignExtractedImage,
  onDeleteAsset,
  onNotify,
}) => {
  const pptxInputRef = useRef<HTMLInputElement>(null);
  const juboInputRef = useRef<HTMLInputElement>(null);
  const [extracted, setExtracted] = useState<ExtractedPptxImage[]>([]);
  const [extracting, setExtracting] = useState(false);

  const syncedBulletins = useMemo(() => {
    if (!jejuJuboManifest?.entries) return [];
    return Object.values(jejuJuboManifest.entries).sort((a, b) =>
      b.date.localeCompare(a.date),
    );
  }, [jejuJuboManifest]);

  const activePreviewUrl =
    customJejuJuboArt?.dataUrl ?? resolvedJejuJubo?.entry.imagePath ?? null;

  const matchBadgeText = customJejuJuboArt
    ? '직접 올린 주보'
    : resolvedJejuJubo?.matchKind === 'exact'
      ? '해당 주일 일치'
      : resolvedJejuJubo?.matchKind === 'nearby'
        ? '인근 주일 자동 매칭'
        : resolvedJejuJubo?.matchKind === 'override'
          ? '직접 선택됨'
          : resolvedJejuJubo
            ? '최신 주보 적용'
            : '연동 대기';

  const handlePptxImport = async (file: File) => {
    setExtracting(true);
    try {
      const imgs = await extractImagesFromPptx(file);
      setExtracted(imgs);
      onNotify(`기존 PPT에서 이미지 ${imgs.length}장을 추출했습니다. 원하는 슬롯에 배정해 주세요.`);
    } catch {
      onNotify('PPTX 파일을 읽지 못했습니다. 유효한 .pptx 파일인지 확인해 주세요.');
    } finally {
      setExtracting(false);
    }
  };

  const renderSlotRow = (key: OrdinaryAssetKey) => {
    const meta = ORDINARY_ASSET_META[key];
    const stored = ordinaryAssets[key];
    const isArt = key.endsWith('_art');
    const usesJuboAuto = isArt && !stored && useJejuJuboArt && Boolean(activePreviewUrl);
    const builtInList = !isArt ? BUILT_IN_ORDINARY_SLIDES[key] : undefined;
    const usesBuiltInOrdinary = !isArt && !stored && Boolean(builtInList && builtInList.length > 0);
    const thumbSrc =
      stored?.dataUrl ??
      (usesJuboAuto ? activePreviewUrl : null) ??
      (usesBuiltInOrdinary ? builtInList![0] : null);

    return (
      <div key={key} className="asset-slot-row">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: 1 }}>
          {thumbSrc ? (
            <img
              src={thumbSrc}
              alt={meta.label}
              style={{
                width: 56,
                height: 40,
                objectFit: isArt ? 'cover' : 'contain',
                background: '#fff',
                borderRadius: 6,
                border: '1px solid var(--border-strong)',
                flexShrink: 0,
              }}
            />
          ) : (
            <div
              style={{
                width: 56,
                height: 40,
                borderRadius: 6,
                background: '#f1efe9',
                border: '1px solid var(--border)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 11,
                fontWeight: 600,
                color: 'var(--text-subtle)',
                flexShrink: 0,
              }}
            >
              없음
            </div>
          )}

          <div style={{ minWidth: 0, flex: 1 }}>
            <div
              style={{
                fontSize: 13,
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 5,
              }}
            >
              <span>{meta.label}</span>
              {stored && <CheckCircle2 size={13} color="#059669" />}
              {usesJuboAuto && (
                <span
                  className="badge badge-accent"
                  style={{ fontSize: 10.5, padding: '1px 6px', flexShrink: 0 }}
                >
                  주보 자동
                </span>
              )}
              {usesBuiltInOrdinary && (
                <span
                  className="badge badge-ok"
                  style={{ fontSize: 10.5, padding: '1px 6px', flexShrink: 0 }}
                >
                  본당 {builtInList!.length}장
                </span>
              )}
            </div>
            <div className="asset-slot-hint">
              {usesBuiltInOrdinary
                ? '기본 PPT 악보 탑재 (직접 업로드 시 덮어쓰기)'
                : meta.hint}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexShrink: 0 }}>
          <label className="btn btn-sm" style={{ cursor: 'pointer', padding: '5px 9px' }} title="이미지 직접 업로드">
            <ImagePlus size={13} /> {stored || usesBuiltInOrdinary ? '교체' : '올리기'}
            <input
              type="file"
              accept="image/*"
              style={{ display: 'none' }}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onUploadAsset(key, f);
                e.target.value = '';
              }}
            />
          </label>
          {stored && (
            <button
              type="button"
              className="btn btn-sm"
              style={{ padding: '5px 7px' }}
              onClick={() => onDeleteAsset(key)}
              title="삭제"
            >
              <Trash2 size={13} />
            </button>
          )}
        </div>
      </div>
    );
  };

  const activeBulletinIndex = syncedBulletins.findIndex(
    (b) => b.date === (jejuJuboDateOverride ?? resolvedJejuJubo?.entry.date ?? ''),
  );
  const canStepOlder = activeBulletinIndex >= 0 && activeBulletinIndex < syncedBulletins.length - 1;
  const canStepNewer = activeBulletinIndex > 0;

  return (
    <>
      {/* 0. 제주교구 주보(<가톨릭제주>) 1면 그림 자동 연동 */}
      <div className="section-card">
        <div className="section-card-title">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Sparkles size={15} /> 제주교구 주보 1면 성화
          </span>
          <span className="badge badge-ok">{matchBadgeText}</span>
        </div>

        <label className="toggle-row" style={{ cursor: 'pointer' }}>
          <div style={{ minWidth: 0 }}>
            <div className="toggle-row-title">성화 자리에 주보 1면 그림 자동 적용</div>
            <div className="toggle-row-sub">
              매주 &lt;가톨릭제주&gt; 1면 그림을 자동 크롭해 성화 슬라이드에 넣습니다
            </div>
          </div>
          <span className="switch-control">
            <input
              type="checkbox"
              className="switch-input"
              checked={useJejuJuboArt}
              onChange={(e) => onToggleJejuJuboArt(e.target.checked)}
            />
            <span className="switch-track" />
          </span>
        </label>

        {useJejuJuboArt &&
          ART_ASSET_KEYS.some((k) => Boolean(ordinaryAssets[k])) && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                padding: '7px 9px',
                borderRadius: 8,
                background: '#fef9ec',
                border: '1px solid #ecd59a',
                fontSize: 11,
                color: '#8a5a0e',
                lineHeight: 1.4,
              }}
            >
              <span>
                아래에 개별 성화가{' '}
                <strong>
                  {ART_ASSET_KEYS.filter((k) => Boolean(ordinaryAssets[k])).length}곳
                </strong>{' '}
                등록되어 있어 주보 그림 대신 개별 성화가 표시 중입니다.
              </span>
              <button
                className="btn btn-sm"
                style={{ padding: '3px 7px', fontSize: 10.5, flexShrink: 0 }}
                onClick={() => {
                  for (const k of ART_ASSET_KEYS) {
                    if (ordinaryAssets[k]) onDeleteAsset(k);
                  }
                }}
              >
                주보 그림으로 통일
              </button>
            </div>
          )}

        {activePreviewUrl && (
          <div
            style={{
              background: '#fff',
              border: '1px solid var(--border)',
              borderRadius: 10,
              overflow: 'hidden',
            }}
          >
            <img
              src={activePreviewUrl}
              alt="제주교구 주보 1면 그림"
              style={{
                width: '100%',
                maxHeight: 150,
                objectFit: 'contain',
                background: '#f5efe3',
                display: 'block',
              }}
            />
            <div
              style={{
                padding: '7px 10px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 6,
                borderTop: '1px solid var(--border)',
                fontSize: 11,
              }}
            >
              <span
                style={{
                  fontWeight: 600,
                  color: 'var(--text)',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
                title={customJejuJuboArt?.name ?? resolvedJejuJubo?.entry.title}
              >
                {customJejuJuboArt?.name ?? resolvedJejuJubo?.entry.title}
              </span>
              {customJejuJuboArt ? (
                <button
                  className="btn btn-sm"
                  style={{ padding: '2px 7px', fontSize: 10.5 }}
                  onClick={onClearCustomJejuJubo}
                >
                  <RotateCcw size={11} /> 자동 복원
                </button>
              ) : (
                resolvedJejuJubo?.entry.postUrl && (
                  <a
                    href={resolvedJejuJubo.entry.postUrl}
                    target="_blank"
                    rel="noreferrer"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 3,
                      color: 'var(--brand-olive)',
                      textDecoration: 'none',
                      fontWeight: 600,
                      flexShrink: 0,
                    }}
                  >
                    원본 <ExternalLink size={11} />
                  </a>
                )
              )}
            </div>
          </div>
        )}

        {syncedBulletins.length > 0 && !customJejuJuboArt && (
          <div>
            <label className="field-label">연동된 제주교구 주보 선택 ({syncedBulletins.length}주)</label>
            <div className="date-stepper-row">
              <button
                type="button"
                className="btn date-step-btn"
                disabled={!canStepOlder}
                onClick={() => {
                  const older = syncedBulletins[activeBulletinIndex + 1];
                  if (older) onChangeJejuJuboOverride(older.date);
                }}
                title="이전 주보 보기"
              >
                <ChevronLeft size={14} />
              </button>
              <select
                className="select"
                style={{ flex: 1 }}
                value={jejuJuboDateOverride ?? ''}
                onChange={(e) =>
                  onChangeJejuJuboOverride(e.target.value || null)
                }
              >
                <option value="">자동 매칭 (선택한 미사 날짜 기준)</option>
                {syncedBulletins.map((item) => (
                  <option key={item.date} value={item.date}>
                    {item.title}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="btn date-step-btn"
                disabled={!canStepNewer}
                onClick={() => {
                  const newer = syncedBulletins[activeBulletinIndex - 1];
                  if (newer) onChangeJejuJuboOverride(newer.date);
                }}
                title="다음(최신) 주보 보기"
              >
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}

        <input
          ref={juboInputRef}
          type="file"
          accept="image/*,application/pdf"
          style={{ display: 'none' }}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onUploadJejuJuboFile(f);
            e.target.value = '';
          }}
        />
        <button
          className="btn btn-sm"
          style={{ width: '100%' }}
          onClick={() => juboInputRef.current?.click()}
        >
          <ImagePlus size={13} /> 주보 1면 PNG 또는 PDF 직접 올리기 (그림만 자동 크롭)
        </button>
      </div>

      {/* 1. 미사곡(통상문) 악보 (본당 PPT 기본 내장 + 직접 덮어쓰기) */}
      <div className="section-card">
        <div className="section-card-title">
          <span>미사곡(통상문) 악보 · 본당 PPT 내장</span>
          <span className="badge">
            {ORDINARY_SCORE_KEYS.filter((k) => Boolean(ordinaryAssets[k])).length > 0
              ? `개별 변경 ${ORDINARY_SCORE_KEYS.filter((k) => Boolean(ordinaryAssets[k])).length} / ${ORDINARY_SCORE_KEYS.length}`
              : `기본 내장 ${ORDINARY_SCORE_KEYS.length}종 적용`}
          </span>
        </div>

        <div style={{ fontSize: 11, color: 'var(--text-subtle)', lineHeight: 1.45 }}>
          나타나엘 청년회 미사 PPT의 통상문 악보(총 21장)가 기본으로 자동 적용됩니다. 미사곡은 3줄 분할이 적용되지 않으며, 특정 곡만 바꾸고 싶을 때 아래에서 직접 이미지를 올리면 덮어씁니다.
        </div>

        <div>
          <label className="field-label">미사곡 세트 이름</label>
          <select
            className="select"
            value={ordinaryComposer}
            onChange={(e) => onChangeComposer(e.target.value)}
          >
            <option value="신상옥">신상옥 미사곡 (동광 청년회 기본)</option>
            <option value="서정호">서정호 미사곡</option>
            <option value="성기영">성기영 미사곡</option>
            <option value="이용현">이용현 미사곡 (KYD)</option>
            <option value="한덕훈">한덕훈 미사곡</option>
            <option value="황영준">황영준 미사곡</option>
          </select>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {ORDINARY_SCORE_KEYS.map(renderSlotRow)}
        </div>
      </div>

      {/* 2. 성화 슬롯 개별 덮어쓰기 (선택) */}
      <div className="section-card">
        <div className="section-card-title">
          <span>성화 슬롯 개별 설정 (선택)</span>
          <span className="badge">
            {ART_ASSET_KEYS.filter((k) => Boolean(ordinaryAssets[k])).length} / 3 개별 지정
          </span>
        </div>
        <div style={{ fontSize: 11, color: 'var(--text-subtle)', lineHeight: 1.45 }}>
          비워두면 위의 제주교구 주보 1면 그림이 자동 적용됩니다. 특정 자리만 다른 성화를 쓰고 싶을 때 업로드하세요.
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {ART_ASSET_KEYS.map(renderSlotRow)}
        </div>
      </div>

      {/* 3. 기존 PPT에서 미사곡·성화 일괄 가져오기 */}
      <div className="section-card">
        <div className="section-card-title">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <FolderArchive size={14} /> 기존 청년회 PPT(.pptx) 이미지 가져오기
          </span>
        </div>

        <input
          ref={pptxInputRef}
          type="file"
          accept=".pptx"
          style={{ display: 'none' }}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handlePptxImport(f);
            e.target.value = '';
          }}
        />

        <div
          className="dropzone"
          onClick={() => pptxInputRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const f = e.dataTransfer.files?.[0];
            if (f && f.name.toLowerCase().endsWith('.pptx')) {
              handlePptxImport(f);
            }
          }}
        >
          <div style={{ fontSize: 12.5, fontWeight: 700, marginBottom: 4 }}>
            {extracting
              ? 'PPT 내부 이미지 추출 중...'
              : '사용 중인 .pptx 파일을 여기에 드롭하세요'}
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-subtle)', lineHeight: 1.45 }}>
            미사곡 악보, 알렐루야 띠 등을 한 번만 꺼내 배정해 두면 브라우저에 영구 저장됩니다.
          </div>
        </div>

        {extracted.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--liturgical-text)' }}>
              추출된 이미지 ({extracted.length}장) — 배정할 슬롯 선택
            </div>
            <div className="asset-grid">
              {extracted.map((img, i) => (
                <div key={`${img.fileName}-${i}`} className="extracted-card">
                  <img src={img.dataUrl} alt={img.fileName} />
                  <select
                    className="select"
                    style={{ fontSize: 11, padding: '4px 6px' }}
                    defaultValue=""
                    onChange={(e) => {
                      const k = e.target.value as OrdinaryAssetKey;
                      if (k) {
                        onAssignExtractedImage(k, img);
                        e.target.value = '';
                      }
                    }}
                  >
                    <option value="">슬롯에 배정...</option>
                    {ALL_ASSET_KEYS.map((k) => (
                      <option key={k} value={k}>
                        {ORDINARY_ASSET_META[k].label}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </>
  );
};
