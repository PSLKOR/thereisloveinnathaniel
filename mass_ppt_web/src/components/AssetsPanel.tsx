import React, { useRef, useState } from 'react';
import { FolderArchive, ImagePlus, Trash2, CheckCircle2 } from 'lucide-react';
import type { OrdinaryAssetKey, StoredImageAsset } from '../types/mass';
import { ORDINARY_ASSET_META } from '../lib/slideDeckBuilder';
import {
  extractImagesFromPptx,
  type ExtractedPptxImage,
} from '../lib/assetStore';

interface AssetsPanelProps {
  ordinaryAssets: Record<string, StoredImageAsset>;
  ordinaryComposer: string;
  onChangeComposer: (composer: string) => void;
  onUploadAsset: (key: OrdinaryAssetKey, file: File) => void;
  onAssignExtractedImage: (key: OrdinaryAssetKey, img: ExtractedPptxImage) => void;
  onDeleteAsset: (key: OrdinaryAssetKey) => void;
  onNotify: (msg: string) => void;
}

const ASSET_KEYS = Object.keys(ORDINARY_ASSET_META) as OrdinaryAssetKey[];

export const AssetsPanel: React.FC<AssetsPanelProps> = ({
  ordinaryAssets,
  ordinaryComposer,
  onChangeComposer,
  onUploadAsset,
  onAssignExtractedImage,
  onDeleteAsset,
  onNotify,
}) => {
  const pptxInputRef = useRef<HTMLInputElement>(null);
  const [extracted, setExtracted] = useState<ExtractedPptxImage[]>([]);
  const [extracting, setExtracting] = useState(false);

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

  return (
    <>
      {/* 1. 기존 PPT에서 미사곡·성화 일괄 가져오기 */}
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
            신상옥 미사곡 악보, 알렐루야 띠, 성화 이미지를 한 번만 꺼내 배정해 두면 브라우저에 영구 저장됩니다.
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
                    {ASSET_KEYS.map((k) => (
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

      {/* 2. 미사곡 작곡가 라벨 & 고정 슬롯 목록 */}
      <div className="section-card">
        <div className="section-card-title">
          <span>미사곡 · 성화 보관함</span>
          <span className="badge">
            {Object.keys(ordinaryAssets).length} / {ASSET_KEYS.length} 등록
          </span>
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
          {ASSET_KEYS.map((key) => {
            const meta = ORDINARY_ASSET_META[key];
            const stored = ordinaryAssets[key];
            return (
              <div
                key={key}
                style={{
                  background: '#fff',
                  border: '1px solid var(--border)',
                  borderRadius: 9,
                  padding: 8,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                  {stored ? (
                    <img
                      src={stored.dataUrl}
                      alt={meta.label}
                      style={{
                        width: 44,
                        height: 32,
                        objectFit: 'cover',
                        borderRadius: 5,
                        border: '1px solid var(--border)',
                        flexShrink: 0,
                      }}
                    />
                  ) : (
                    <div
                      style={{
                        width: 44,
                        height: 32,
                        borderRadius: 5,
                        background: '#f1efe9',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 10,
                        color: 'var(--text-subtle)',
                        flexShrink: 0,
                      }}
                    >
                      없음
                    </div>
                  )}

                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: 12,
                        fontWeight: 700,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 4,
                      }}
                    >
                      <span
                        style={{
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {meta.label}
                      </span>
                      {stored && <CheckCircle2 size={12} color="#059669" />}
                    </div>
                    <div
                      style={{
                        fontSize: 10.5,
                        color: 'var(--text-subtle)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {meta.hint}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
                  <label className="btn btn-sm" style={{ cursor: 'pointer' }} title="이미지 업로드">
                    <ImagePlus size={12} />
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
                      className="btn btn-sm"
                      onClick={() => onDeleteAsset(key)}
                      title="삭제"
                    >
                      <Trash2 size={12} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
};
