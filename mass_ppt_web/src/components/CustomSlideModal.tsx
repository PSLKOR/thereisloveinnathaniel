import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  FileText,
  Image as ImageIcon,
  Music,
  Pencil,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  CustomSlideItem,
  CustomSlideMode,
  MassSectionKey,
  SlideModel,
  SlideTheme,
  TextTypographyConfig,
} from '../types/mass';
import {
  customItemToSlideModel,
  SECTION_LABELS,
} from '../lib/slideDeckBuilder';
import { SlideView } from './SlideView';

interface CustomSlideModalProps {
  open: boolean;
  editingSlide: CustomSlideItem | null;
  defaultPlacement: string;
  allSlides: SlideModel[];
  customSlides: CustomSlideItem[];
  theme: SlideTheme;
  typography?: TextTypographyConfig;
  onClose: () => void;
  onAddSlides: (items: CustomSlideItem[]) => void;
  onUpdateSlide: (item: CustomSlideItem) => void;
  onDeleteSlide: (id: string) => void;
  onMoveSlide: (id: string, direction: 'up' | 'down') => void;
  onSelectForEdit: (item: CustomSlideItem | null) => void;
}

interface PendingImage {
  name: string;
  dataUrl: string;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function inferSectionFromPlacement(
  placement: string,
  allSlides: SlideModel[],
): { section: MassSectionKey; sectionLabel: string } {
  if (placement === 'start') {
    const s = allSlides[0]?.section ?? 'before';
    return { section: s, sectionLabel: SECTION_LABELS[s] };
  }
  if (placement === 'end') {
    return { section: 'concluding', sectionLabel: SECTION_LABELS.concluding };
  }
  if (placement.startsWith('section:')) {
    const sec = placement.slice('section:'.length) as MassSectionKey;
    return { section: sec, sectionLabel: SECTION_LABELS[sec] ?? '마침 예식' };
  }
  if (placement.startsWith('after:')) {
    const id = placement.slice('after:'.length);
    const found = allSlides.find((s) => s.id === id);
    if (found) {
      return { section: found.section, sectionLabel: found.sectionLabel };
    }
  }
  return { section: 'concluding', sectionLabel: SECTION_LABELS.concluding };
}

function describePlacement(placement: string, allSlides: SlideModel[]): string {
  if (placement === 'start') return '맨 처음';
  if (placement === 'end') return '맨 마지막';
  if (placement.startsWith('section:')) {
    const sec = placement.slice('section:'.length) as MassSectionKey;
    return `${SECTION_LABELS[sec] ?? sec} 끝`;
  }
  if (placement.startsWith('after:')) {
    const id = placement.slice('after:'.length);
    const idx = allSlides.findIndex((s) => s.id === id);
    if (idx >= 0) {
      return `${idx + 1}번 (${allSlides[idx].label}) 뒤`;
    }
  }
  return '맨 마지막';
}

export const CustomSlideModal: React.FC<CustomSlideModalProps> = ({
  open,
  editingSlide,
  defaultPlacement,
  allSlides,
  customSlides,
  theme,
  typography,
  onClose,
  onAddSlides,
  onUpdateSlide,
  onDeleteSlide,
  onMoveSlide,
  onSelectForEdit,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [mode, setMode] = useState<CustomSlideMode>('text');
  const [placement, setPlacement] = useState<string>(defaultPlacement || 'end');
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [bodyText, setBodyText] = useState('');
  const [footerNote, setFooterNote] = useState('');
  const [splitByBlankLine, setSplitByBlankLine] = useState(false);
  const [pendingImages, setPendingImages] = useState<PendingImage[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Sync form state whenever modal opens or editingSlide changes
  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    if (editingSlide) {
      setMode(editingSlide.mode);
      setPlacement(editingSlide.placement);
      setTitle(editingSlide.title ?? editingSlide.label ?? '');
      setSubtitle(editingSlide.subtitle ?? '');
      setBodyText((editingSlide.lines ?? []).join('\n'));
      setFooterNote(editingSlide.footerNote ?? '');
      setSplitByBlankLine(false);
      setPendingImages(
        editingSlide.imageUrl
          ? [{ name: editingSlide.label || '이미지', dataUrl: editingSlide.imageUrl }]
          : [],
      );
    } else {
      setMode('text');
      setPlacement(defaultPlacement || 'end');
      setTitle('');
      setSubtitle('');
      setBodyText('');
      setFooterNote('');
      setSplitByBlankLine(false);
      setPendingImages([]);
    }
  }, [open, editingSlide, defaultPlacement]);

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const anchorOptions = useMemo(() => {
    return allSlides.filter((s) => s.kind !== 'blank' && s.id !== editingSlide?.id);
  }, [allSlides, editingSlide]);

  const previewSlide = useMemo<SlideModel>(() => {
    const sec = inferSectionFromPlacement(placement, allSlides);
    const firstBlock = splitByBlankLine
      ? bodyText.split(/\n\s*\n/)[0] ?? ''
      : bodyText;
    const lines = firstBlock
      .split('\n')
      .map((l) => l.trimEnd());
    const hasAnyText = lines.some((l) => l.trim().length > 0);

    const previewItem: CustomSlideItem = {
      id: editingSlide?.id ?? 'custom-preview',
      mode,
      label: title.trim() || (mode === 'text' ? '임의 텍스트 슬라이드' : '임의 이미지 슬라이드'),
      title: title.trim() || (mode === 'text' ? '<공지 / 안내 제목>' : ''),
      subtitle: subtitle.trim() || undefined,
      lines: hasAnyText ? lines : ['여기에 입력한 본문 내용이 표시됩니다.'],
      footerNote: footerNote.trim() || undefined,
      imageUrl: pendingImages[0]?.dataUrl,
      placement,
      section: sec.section,
      sectionLabel: sec.sectionLabel,
      createdAt: Date.now(),
    };
    return customItemToSlideModel(previewItem);
  }, [
    allSlides,
    bodyText,
    editingSlide?.id,
    footerNote,
    mode,
    pendingImages,
    placement,
    splitByBlankLine,
    subtitle,
    title,
  ]);

  if (!open) return null;

  const handleImageFiles = async (files: FileList | File[]) => {
    const arr = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (arr.length === 0) {
      setErrorMsg('이미지 파일(PNG, JPG, WebP 등)을 선택해 주세요.');
      return;
    }
    try {
      const loaded: PendingImage[] = [];
      for (const f of arr) {
        const dataUrl = await readFileAsDataUrl(f);
        loaded.push({
          name: f.name.replace(/\.[^.]+$/, ''),
          dataUrl,
        });
      }
      setErrorMsg(null);
      if (editingSlide) {
        setPendingImages([loaded[0]]);
      } else {
        setPendingImages((prev) => [...prev, ...loaded]);
      }
      if (!title.trim() && loaded[0]) {
        setTitle(loaded[0].name);
      }
    } catch {
      setErrorMsg('이미지를 읽는 중 오류가 발생했습니다.');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const sec = inferSectionFromPlacement(placement, allSlides);

    if (mode === 'text') {
      const trimmedTitle = title.trim();
      const rawBody = bodyText.trim();
      if (!trimmedTitle && !rawBody) {
        setErrorMsg('제목 또는 본문 내용을 입력해 주세요.');
        return;
      }

      if (editingSlide) {
        const lines = bodyText.split('\n').map((l) => l.trimEnd());
        onUpdateSlide({
          ...editingSlide,
          mode: 'text',
          label: trimmedTitle || lines.find((l) => l.trim())?.slice(0, 24) || '임의 슬라이드',
          title: trimmedTitle || '안내',
          subtitle: subtitle.trim() || undefined,
          lines: lines.some((l) => l.trim()) ? lines : [''],
          footerNote: footerNote.trim() || undefined,
          imageUrl: undefined,
          placement,
          section: sec.section,
          sectionLabel: sec.sectionLabel,
        });
        onClose();
        return;
      }

      const blocks = splitByBlankLine
        ? bodyText
            .split(/\n\s*\n/)
            .map((b) => b.split('\n').map((l) => l.trimEnd()))
            .filter((lines) => lines.some((l) => l.trim().length > 0))
        : [bodyText.split('\n').map((l) => l.trimEnd())];

      const safeBlocks = blocks.length > 0 ? blocks : [['']];
      const now = Date.now();
      const baseTitle = trimmedTitle || '안내';
      const batchGroupId = safeBlocks.length > 1 ? `grp-${now}` : undefined;

      const newItems: CustomSlideItem[] = safeBlocks.map((lines, idx) => ({
        id: `custom-${now}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        groupId: batchGroupId,
        mode: 'text',
        label:
          safeBlocks.length > 1
            ? `${baseTitle} (${idx + 1}/${safeBlocks.length})`
            : baseTitle,
        title: baseTitle,
        subtitle: subtitle.trim() || undefined,
        lines,
        footerNote: footerNote.trim() || undefined,
        placement,
        section: sec.section,
        sectionLabel: sec.sectionLabel,
        createdAt: now + idx,
      }));

      onAddSlides(newItems);
      onClose();
      return;
    }

    // Image modes ('image_full' or 'image_score')
    if (pendingImages.length === 0) {
      setErrorMsg('슬라이드에 넣을 이미지를 1장 이상 선택해 주세요.');
      return;
    }

    if (editingSlide) {
      const img = pendingImages[0];
      const finalLabel = title.trim() || img.name || '임의 이미지 슬라이드';
      onUpdateSlide({
        ...editingSlide,
        mode,
        label: finalLabel,
        title: finalLabel,
        subtitle: subtitle.trim() || undefined,
        lines: undefined,
        footerNote: undefined,
        imageUrl: img.dataUrl,
        placement,
        section: sec.section,
        sectionLabel: sec.sectionLabel,
      });
      onClose();
      return;
    }

    const now = Date.now();
    const baseLabel = title.trim();
    const newItems: CustomSlideItem[] = pendingImages.map((img, idx) => {
      const slideLabel =
        pendingImages.length > 1
          ? `${baseLabel || img.name} (${idx + 1}/${pendingImages.length})`
          : baseLabel || img.name || '임의 이미지 슬라이드';
      return {
        id: `custom-${now}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        mode,
        label: slideLabel,
        title: slideLabel,
        subtitle: subtitle.trim() || undefined,
        imageUrl: img.dataUrl,
        placement,
        section: sec.section,
        sectionLabel: sec.sectionLabel,
        createdAt: now + idx,
      };
    });

    onAddSlides(newItems);
    onClose();
  };

  return (
    <div
      className="custom-modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="custom-modal-window" role="dialog" aria-modal="true">
        <div className="custom-modal-header">
          <div>
            <h2 className="custom-modal-title font-serif">
              {editingSlide ? '임의 PPT 슬라이드 편집' : '임의 PPT 슬라이드 추가'}
            </h2>
            <p className="custom-modal-sub">
              공지·특별 기도문·포스터·추가 악보 등 원하는 슬라이드를 자유롭게 끼워 넣을 수 있습니다.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-sm"
            onClick={onClose}
            aria-label="닫기"
          >
            <X size={15} /> 닫기
          </button>
        </div>

        <div className="custom-modal-body">
          {/* Left: Form */}
          <form className="custom-modal-form" onSubmit={handleSubmit}>
            <div>
              <label className="field-label">슬라이드 유형</label>
              <div className="custom-mode-grid">
                <button
                  type="button"
                  className={`custom-mode-btn ${mode === 'text' ? 'active' : ''}`}
                  onClick={() => setMode('text')}
                >
                  <FileText size={15} />
                  <span>텍스트</span>
                  <small>공지·기도·안내</small>
                </button>
                <button
                  type="button"
                  className={`custom-mode-btn ${mode === 'image_full' ? 'active' : ''}`}
                  onClick={() => setMode('image_full')}
                >
                  <ImageIcon size={15} />
                  <span>전체 이미지</span>
                  <small>포스터·성화·사진</small>
                </button>
                <button
                  type="button"
                  className={`custom-mode-btn ${mode === 'image_score' ? 'active' : ''}`}
                  onClick={() => setMode('image_score')}
                >
                  <Music size={15} />
                  <span>흰 배경 악보</span>
                  <small>추가 악보·문서</small>
                </button>
              </div>
            </div>

            <div>
              <label className="field-label">삽입 위치</label>
              <select
                className="select"
                value={placement}
                onChange={(e) => setPlacement(e.target.value)}
              >
                <optgroup label="빠른 위치 선택">
                  <option value="start">맨 처음 (1번 슬라이드 앞)</option>
                  <option value="section:before">미사 전 끝</option>
                  <option value="section:introductory">시작 예식 끝</option>
                  <option value="section:word">말씀 전례 끝</option>
                  <option value="section:eucharist">성찬 전례 끝</option>
                  <option value="end">맨 마지막 (마침 예식 끝)</option>
                </optgroup>
                {Array.from(
                  anchorOptions.reduce((acc, s, idx) => {
                    const list = acc.get(s.sectionLabel) ?? [];
                    list.push({ slide: s, num: idx + 1 });
                    acc.set(s.sectionLabel, list);
                    return acc;
                  }, new Map<string, Array<{ slide: SlideModel; num: number }>>()),
                ).map(([secLabel, entries]) => (
                  <optgroup key={secLabel} label={`${secLabel} — 슬라이드 뒤`}>
                    {entries.map(({ slide: s, num }) => (
                      <option key={s.id} value={`after:${s.id}`}>
                        {num}번 · {s.label} 뒤
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>

            <div>
              <label className="field-label">
                {mode === 'text' ? '슬라이드 제목' : '슬라이드 이름 (목차 표시용)'}
              </label>
              <input
                className="input"
                placeholder={
                  mode === 'text'
                    ? '예: <본당 공지사항>, <특별 지향 기도>'
                    : '예: 청년회 피정 포스터, 특송 악보'
                }
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>

            {mode === 'text' ? (
              <>
                <div>
                  <label className="field-label">우측 상단 부제목 (선택)</label>
                  <input
                    className="input"
                    placeholder="예: 12월 본당 행사 안내"
                    value={subtitle}
                    onChange={(e) => setSubtitle(e.target.value)}
                  />
                </div>

                <div>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      marginBottom: 4,
                    }}
                  >
                    <label className="field-label" style={{ marginBottom: 0 }}>
                      본문 내용
                    </label>
                    {!editingSlide && (
                      <label
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 5,
                          fontSize: 11,
                          color: 'var(--text-muted)',
                          cursor: 'pointer',
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={splitByBlankLine}
                          onChange={(e) => setSplitByBlankLine(e.target.checked)}
                        />
                        빈 줄로 여러 장 자동 분할
                      </label>
                    )}
                  </div>
                  <textarea
                    className="textarea"
                    rows={6}
                    placeholder={'슬라이드에 표시할 본문을 입력하세요.\n줄바꿈이 그대로 반영됩니다.'}
                    value={bodyText}
                    onChange={(e) => setBodyText(e.target.value)}
                  />
                </div>

                <div>
                  <label className="field-label">하단 안내 / 각주 (선택)</label>
                  <input
                    className="input"
                    placeholder="예: (모두 함께 바칩니다)"
                    value={footerNote}
                    onChange={(e) => setFooterNote(e.target.value)}
                  />
                </div>
              </>
            ) : (
              <div>
                <label className="field-label">
                  이미지 파일 {editingSlide ? '(교체할 이미지 선택)' : '(여러 장 한 번에 추가 가능)'}
                </label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple={!editingSlide}
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    if (e.target.files) handleImageFiles(e.target.files);
                    e.target.value = '';
                  }}
                />
                <div
                  className="dropzone"
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (e.dataTransfer.files) handleImageFiles(e.dataTransfer.files);
                  }}
                >
                  <Upload size={18} style={{ color: 'var(--brand-olive)', marginBottom: 4 }} />
                  <div style={{ fontSize: 12.5, fontWeight: 700, marginBottom: 3 }}>
                    클릭하거나 이미지 파일을 여기에 드롭하세요
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-subtle)' }}>
                    PNG, JPG, WebP 지원 · {!editingSlide ? '여러 장 선택 시 순서대로 슬라이드가 생성됩니다.' : '새 이미지로 교체합니다.'}
                  </div>
                </div>

                {pendingImages.length > 0 && (
                  <div className="custom-pending-imgs">
                    {pendingImages.map((img, i) => (
                      <div key={`${img.name}-${i}`} className="custom-pending-chip">
                        <img src={img.dataUrl} alt={img.name} />
                        <span>{img.name}</span>
                        <button
                          type="button"
                          className="btn btn-sm"
                          style={{ padding: '2px 5px' }}
                          onClick={() =>
                            setPendingImages((prev) => prev.filter((_, idx) => idx !== i))
                          }
                          title="제거"
                        >
                          <Trash2 size={11} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {errorMsg && <div className="gate-error">{errorMsg}</div>}

            <div className="custom-modal-actions">
              {editingSlide && (
                <button
                  type="button"
                  className="btn"
                  onClick={() => onSelectForEdit(null)}
                >
                  새 슬라이드 작성으로 전환
                </button>
              )}
              <div style={{ flex: 1 }} />
              <button type="button" className="btn" onClick={onClose}>
                취소
              </button>
              <button type="submit" className="btn btn-primary">
                <Plus size={14} />
                {editingSlide
                  ? '수정 내용 저장'
                  : mode !== 'text' && pendingImages.length > 1
                    ? `${pendingImages.length}장 한 번에 추가`
                    : '슬라이드 추가'}
              </button>
            </div>
          </form>

          {/* Right: Live Preview + Existing Custom Slides */}
          <div className="custom-modal-side">
            <div>
              <div className="field-label" style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>실시간 미리보기 (16:9)</span>
                <span style={{ color: 'var(--brand-olive)' }}>
                  {describePlacement(placement, allSlides)}
                </span>
              </div>
              <div className="custom-preview-frame">
                <SlideView slide={previewSlide} theme={theme} typography={typography} />
              </div>
            </div>

            <div className="custom-list-box">
              <div className="section-card-title" style={{ marginBottom: 4 }}>
                <span>추가된 임의 슬라이드</span>
                <span className="badge badge-accent">{customSlides.length}장</span>
              </div>

              {customSlides.length === 0 ? (
                <div style={{ fontSize: 11.5, color: 'var(--text-subtle)', padding: '10px 4px' }}>
                  아직 추가한 임의 슬라이드가 없습니다. 왼쪽에서 텍스트나 이미지를 추가해 보세요.
                </div>
              ) : (
                <div className="custom-list-items">
                  {customSlides.map((item, idx) => {
                    const isEditing = editingSlide?.id === item.id;
                    return (
                      <div
                        key={item.id}
                        className={`custom-list-row ${isEditing ? 'editing' : ''}`}
                      >
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div className="custom-list-row-title">
                            {idx + 1}. {item.label}
                          </div>
                          <div className="custom-list-row-meta">
                            {item.mode === 'text'
                              ? '텍스트'
                              : item.mode === 'image_full'
                                ? '전체 이미지'
                                : '흰 배경 악보'}{' '}
                            · {describePlacement(item.placement, allSlides)}
                          </div>
                        </div>

                        <div style={{ display: 'flex', gap: 3, flexShrink: 0 }}>
                          <button
                            type="button"
                            className="btn btn-sm"
                            style={{ padding: '4px 6px' }}
                            disabled={idx === 0}
                            onClick={() => onMoveSlide(item.id, 'up')}
                            title="위로 이동"
                          >
                            <ArrowUp size={11} />
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm"
                            style={{ padding: '4px 6px' }}
                            disabled={idx === customSlides.length - 1}
                            onClick={() => onMoveSlide(item.id, 'down')}
                            title="아래로 이동"
                          >
                            <ArrowDown size={11} />
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm"
                            style={{ padding: '4px 6px' }}
                            onClick={() => onSelectForEdit(item)}
                            title="편집"
                          >
                            <Pencil size={11} />
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm"
                            style={{ padding: '4px 6px', color: '#be123c' }}
                            onClick={() => onDeleteSlide(item.id)}
                            title="삭제"
                          >
                            <Trash2 size={11} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
