import React, { useRef, useState } from 'react';
import {
  BookOpen,
  Download,
  Eye,
  Megaphone,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  MassConfigState,
  NoticeConfig,
  PrayerCategory,
  PrayerPreset,
  PrayerSlideContent,
} from '../types/mass';
import { PRAYER_PRESETS } from '../lib/prayersData';

interface PrayersPanelProps {
  config: MassConfigState;
  hasUnsavedChanges: boolean;
  onUpdateConfig: (patch: Partial<MassConfigState>) => void;
  onSaveAll: () => void;
  onExportSettingsJson: () => void;
  onImportSettingsJson: (file: File) => void;
  onPreviewPrayer?: (prayerId: string) => void;
}

const CATEGORY_META: Array<{
  key: PrayerCategory;
  title: string;
  hint: string;
  enabledField:
    | 'enabledPrayersBefore'
    | 'enabledPrayersBeforeRecessional'
    | 'enabledPrayersAfter';
}> = [
  {
    key: 'before',
    title: '미사 전 기도문',
    hint: '입당 전 표시',
    enabledField: 'enabledPrayersBefore',
  },
  {
    key: 'before_recessional',
    title: '영성체 후 · 파견 전 기도문',
    hint: '파견성가 앞',
    enabledField: 'enabledPrayersBeforeRecessional',
  },
  {
    key: 'after',
    title: '파견 후 · 마침 기도문',
    hint: '파견성가 뒤',
    enabledField: 'enabledPrayersAfter',
  },
];

function slidesToBodyText(slides: PrayerSlideContent[]): string {
  return slides.map((s) => s.lines.join('\n')).join('\n\n');
}

function bodyTextToSlides(
  text: string,
  title: string,
  subtitle?: string,
  footerNote?: string,
): PrayerSlideContent[] {
  const blocks = text
    .split(/\n\s*\n/)
    .map((b) =>
      b
        .split('\n')
        .map((l) => l.trimEnd())
        .filter((l) => l.trim().length > 0),
    )
    .filter((b) => b.length > 0);

  const safeBlocks = blocks.length > 0 ? blocks : [['기도문 본문을 입력해 주세요.']];
  return safeBlocks.map((lines, idx) => ({
    title: title.trim() || '<기도문>',
    subtitle: subtitle?.trim() || undefined,
    lines,
    footerNote: idx === safeBlocks.length - 1 && footerNote?.trim() ? footerNote.trim() : undefined,
  }));
}

export const PrayersPanel: React.FC<PrayersPanelProps> = ({
  config,
  hasUnsavedChanges,
  onUpdateConfig,
  onSaveAll,
  onExportSettingsJson,
  onImportSettingsJson,
  onPreviewPrayer,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  const togglePrayer = (category: PrayerCategory, id: string) => {
    const meta = CATEGORY_META.find((c) => c.key === category)!;
    const prev = config[meta.enabledField];
    const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
    onUpdateConfig({ [meta.enabledField]: next });
  };

  const updatePrayer = (id: string, updater: (p: PrayerPreset) => PrayerPreset) => {
    const prevPreset = config.prayers.find((p) => p.id === id);
    if (!prevPreset) return;
    const updated = updater(prevPreset);
    const nextPrayers = config.prayers.map((p) => (p.id === id ? updated : p));

    if (prevPreset.category !== updated.category) {
      const oldMeta = CATEGORY_META.find((c) => c.key === prevPreset.category)!;
      const newMeta = CATEGORY_META.find((c) => c.key === updated.category)!;
      const wasEnabled = config[oldMeta.enabledField].includes(id);
      const patch: Partial<MassConfigState> = {
        prayers: nextPrayers,
        [oldMeta.enabledField]: config[oldMeta.enabledField].filter((x) => x !== id),
      };
      if (wasEnabled && !config[newMeta.enabledField].includes(id)) {
        patch[newMeta.enabledField] = [...config[newMeta.enabledField], id];
      }
      onUpdateConfig(patch);
      return;
    }

    onUpdateConfig({ prayers: nextPrayers });
  };

  const handleAddPrayer = () => {
    const newId = `custom_${Date.now()}`;
    const newPrayer: PrayerPreset = {
      id: newId,
      name: '새 기도문',
      category: 'after',
      defaultEnabled: true,
      isCustom: true,
      description: '직접 추가한 기도문',
      slides: [
        {
          title: '<새 기도문>',
          lines: [
            '○ 주님, 저희와 함께 하시어',
            '● 언제나 평화와 기쁨을 누리게 하소서.',
            '◎ 아멘.',
          ],
        },
      ],
    };
    onUpdateConfig({
      prayers: [...config.prayers, newPrayer],
      enabledPrayersAfter: [...config.enabledPrayersAfter, newId],
    });
    setEditingId(newId);
  };

  const handleDeletePrayer = (prayer: PrayerPreset) => {
    onUpdateConfig({
      prayers: config.prayers.filter((p) => p.id !== prayer.id),
      enabledPrayersBefore: config.enabledPrayersBefore.filter((x) => x !== prayer.id),
      enabledPrayersBeforeRecessional: config.enabledPrayersBeforeRecessional.filter(
        (x) => x !== prayer.id,
      ),
      enabledPrayersAfter: config.enabledPrayersAfter.filter((x) => x !== prayer.id),
    });
    if (editingId === prayer.id) setEditingId(null);
  };

  const handleResetBuiltInPrayer = (id: string) => {
    const original = PRAYER_PRESETS.find((p) => p.id === id);
    if (!original) return;
    updatePrayer(id, () => JSON.parse(JSON.stringify(original)) as PrayerPreset);
  };

  const updateNotice = (patch: Partial<NoticeConfig>) => {
    onUpdateConfig({
      notice: {
        ...config.notice,
        ...patch,
      },
    });
  };

  return (
    <>
      {/* 상단 빠른 액션: 새 기도문 추가 + 저장 */}
      <div className="section-card">
        <div className="section-card-title">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <BookOpen size={14} /> 기도문 관리 · 언제든 편집
          </span>
          <button className="btn btn-sm" onClick={handleAddPrayer}>
            <Plus size={12} /> 새 기도문
          </button>
        </div>
        <div style={{ fontSize: 11.5, color: 'var(--text-subtle)', lineHeight: 1.45 }}>
          각 기도문의 <strong>편집</strong> 버튼으로 제목·본문·미사 내 위치를 바꿀 수 있습니다.
          본문에서 <strong>빈 줄(엔터 2번)</strong>로 슬라이드를 나눕니다.
        </div>
        <button
          className={`btn ${hasUnsavedChanges ? 'btn-primary' : ''}`}
          style={{ width: '100%' }}
          onClick={onSaveAll}
        >
          <Save size={14} />
          {hasUnsavedChanges ? '기도문 · 순서 · 미사 설정 저장하기' : '현재 설정 저장됨 ✓'}
        </button>
      </div>

      {/* 카테고리별 기도문 목록 + 인라인 편집기 */}
      {CATEGORY_META.map((cat) => {
        const list = config.prayers.filter((p) => p.category === cat.key);
        const enabledIds = config[cat.enabledField];

        return (
          <div key={cat.key} className="section-card">
            <div className="section-card-title">
              <span>{cat.title}</span>
              <span className="badge">
                {enabledIds.length}개 표시 · {cat.hint}
              </span>
            </div>

            {list.length === 0 && (
              <div style={{ fontSize: 11.5, color: 'var(--text-subtle)', padding: '4px 2px' }}>
                이 위치에 배치된 기도문이 없습니다.
              </div>
            )}

            {list.map((p) => {
              const checked = enabledIds.includes(p.id);
              const isEditing = editingId === p.id;
              const isBuiltIn = PRAYER_PRESETS.some((orig) => orig.id === p.id);
              const firstTitle = p.slides[0]?.title ?? `<${p.name}>`;
              const lastFooter = p.slides[p.slides.length - 1]?.footerNote ?? '';

              return (
                <div
                  key={p.id}
                  style={{
                    background: 'var(--surface)',
                    border: isEditing
                      ? '1.5px solid var(--brand-olive)'
                      : '1px solid var(--border)',
                    borderRadius: 11,
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      padding: '9px 11px',
                    }}
                  >
                    <label
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        cursor: 'pointer',
                        flex: 1,
                        minWidth: 0,
                      }}
                    >
                      <span className="switch-control">
                        <input
                          type="checkbox"
                          className="switch-input"
                          checked={checked}
                          onChange={() => togglePrayer(cat.key, p.id)}
                        />
                        <span className="switch-track" />
                      </span>
                      <div style={{ minWidth: 0 }}>
                        <div className="toggle-row-title" style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                          <span>{p.name}</span>
                          {!checked && (
                            <span className="badge" style={{ fontSize: 10.5, padding: '0px 6px' }}>
                              숨김
                            </span>
                          )}
                        </div>
                        <div className="toggle-row-sub">
                          {p.slides.length}장
                          {p.description ? ` · ${p.description}` : ''}
                        </div>
                      </div>
                    </label>

                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
                      {checked && onPreviewPrayer && (
                        <button
                          type="button"
                          className="btn btn-sm"
                          style={{ padding: '5px 8px' }}
                          onClick={() => onPreviewPrayer(p.id)}
                          title="이 기도문 슬라이드 바로 보기"
                        >
                          <Eye size={13} />
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => setEditingId(isEditing ? null : p.id)}
                        title="기도문 내용 편집"
                      >
                        {isEditing ? <X size={13} /> : <Pencil size={13} />}
                        {isEditing ? '닫기' : '편집'}
                      </button>
                    </div>
                  </div>

                  {isEditing && (
                    <div
                      style={{
                        padding: '10px 11px 12px',
                        borderTop: '1px solid var(--border)',
                        background: 'var(--surface-tint)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 9,
                      }}
                    >
                      <div>
                        <label className="field-label">기도문 이름 (목록 표시)</label>
                        <input
                          className="input"
                          value={p.name}
                          onChange={(e) =>
                            updatePrayer(p.id, (prev) => ({
                              ...prev,
                              name: e.target.value,
                            }))
                          }
                        />
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                        <div>
                          <label className="field-label">슬라이드 상단 제목</label>
                          <input
                            className="input"
                            value={firstTitle}
                            onChange={(e) => {
                              const nextTitle = e.target.value;
                              updatePrayer(p.id, (prev) => ({
                                ...prev,
                                slides: prev.slides.map((s) => ({
                                  ...s,
                                  title: nextTitle,
                                })),
                              }));
                            }}
                          />
                        </div>

                        <div>
                          <label className="field-label">미사 내 위치</label>
                          <select
                            className="select"
                            value={p.category}
                            onChange={(e) =>
                              updatePrayer(p.id, (prev) => ({
                                ...prev,
                                category: e.target.value as PrayerCategory,
                              }))
                            }
                          >
                            <option value="before">미사 전</option>
                            <option value="before_recessional">파견성가 앞</option>
                            <option value="after">파견성가 뒤</option>
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className="field-label">
                          기도문 본문 (빈 줄로 슬라이드 분할 · 현재 {p.slides.length}장)
                        </label>
                        <textarea
                          className="textarea"
                          rows={7}
                          value={slidesToBodyText(p.slides)}
                          onChange={(e) => {
                            const nextSlides = bodyTextToSlides(
                              e.target.value,
                              firstTitle,
                              p.slides[0]?.subtitle,
                              lastFooter,
                            );
                            updatePrayer(p.id, (prev) => ({
                              ...prev,
                              slides: nextSlides,
                            }));
                          }}
                        />
                      </div>

                      <div>
                        <label className="field-label">마지막 장 하단 안내 (선택)</label>
                        <input
                          className="input"
                          placeholder="예: (영광송을 3번 바치겠습니다.)"
                          value={lastFooter}
                          onChange={(e) => {
                            const note = e.target.value;
                            updatePrayer(p.id, (prev) => ({
                              ...prev,
                              slides: prev.slides.map((s, idx) => ({
                                ...s,
                                footerNote:
                                  idx === prev.slides.length - 1
                                    ? note.trim() || undefined
                                    : undefined,
                              })),
                            }));
                          }}
                        />
                      </div>

                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                          paddingTop: 4,
                        }}
                      >
                        <div style={{ display: 'flex', gap: 6 }}>
                          {isBuiltIn ? (
                            <button
                              className="btn btn-sm"
                              onClick={() => handleResetBuiltInPrayer(p.id)}
                            >
                              <RotateCcw size={12} /> 원문 복원
                            </button>
                          ) : (
                            <button
                              className="btn btn-sm"
                              style={{ color: '#ae4448' }}
                              onClick={() => handleDeletePrayer(p)}
                            >
                              <Trash2 size={12} /> 삭제
                            </button>
                          )}
                        </div>
                        <button
                          className="btn btn-sm btn-primary"
                          onClick={() => {
                            onSaveAll();
                            setEditingId(null);
                          }}
                        >
                          <Save size={12} /> 저장 후 닫기
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        );
      })}

      {/* 마무리 슬라이드 옵션 & 청년회 모집 안내 편집 */}
      <div className="section-card">
        <div className="section-card-title">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Megaphone size={14} /> 마무리 슬라이드 &amp; 청년회 안내
          </span>
        </div>

        <label className="toggle-row" style={{ cursor: 'pointer' }}>
          <div style={{ minWidth: 0 }}>
            <div className="toggle-row-title">마무리 묵상 성화 포함</div>
            <div className="toggle-row-sub">Drive 원본 PPT 168번 위치 (파견 후 기도 뒤)</div>
          </div>
          <span className="switch-control">
            <input
              type="checkbox"
              className="switch-input"
              checked={config.includeEndingArt}
              onChange={(e) => onUpdateConfig({ includeEndingArt: e.target.checked })}
            />
            <span className="switch-track" />
          </span>
        </label>

        <label className="toggle-row" style={{ cursor: 'pointer' }}>
          <div style={{ minWidth: 0 }}>
            <div className="toggle-row-title">미사 마지막 청년회 모집 안내 포함</div>
            <div className="toggle-row-sub">Drive 원본 PPT 169번 위치 (맨 마지막)</div>
          </div>
          <span className="switch-control">
            <input
              type="checkbox"
              className="switch-input"
              checked={config.includeEndingNotice}
              onChange={(e) => onUpdateConfig({ includeEndingNotice: e.target.checked })}
            />
            <span className="switch-track" />
          </span>
        </label>

        <div>
          <label className="field-label">상단 배너</label>
          <input
            className="input"
            value={config.notice.groupBanner}
            onChange={(e) => updateNotice({ groupBanner: e.target.value })}
          />
        </div>

        <div>
          <label className="field-label">본문 안내</label>
          <textarea
            className="textarea"
            rows={3}
            value={config.notice.headline}
            onChange={(e) => updateNotice({ headline: e.target.value })}
          />
        </div>

        <div className="notice-grid-2">
          <div>
            <label className="field-label">대상 연령</label>
            <input
              className="input"
              value={config.notice.targetAge}
              onChange={(e) => updateNotice({ targetAge: e.target.value })}
            />
          </div>

          <div>
            <label className="field-label">미사 시간</label>
            <input
              className="input"
              value={config.notice.massTime}
              onChange={(e) => updateNotice({ massTime: e.target.value })}
            />
          </div>

          <div>
            <label className="field-label">성가 연습</label>
            <input
              className="input"
              value={config.notice.practiceTime}
              onChange={(e) => updateNotice({ practiceTime: e.target.value })}
            />
          </div>

          <div>
            <label className="field-label">문의처</label>
            <input
              className="input"
              value={config.notice.contact}
              onChange={(e) => updateNotice({ contact: e.target.value })}
            />
          </div>
        </div>
      </div>

      {/* 설정 백업 / 다른 PC 공유 */}
      <div className="section-card">
        <div className="section-card-title">
          <span>설정 백업 · 다른 PC로 옮기기</span>
        </div>
        <div style={{ fontSize: 11.5, color: 'var(--text-subtle)', lineHeight: 1.45 }}>
          저장한 기도문·슬라이드 순서·공지 문구를 JSON 파일로 내려받아 다른 청년회 PC에 그대로 불러올 수 있습니다.
        </div>
        <input
          ref={importInputRef}
          type="file"
          accept="application/json,.json"
          style={{ display: 'none' }}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onImportSettingsJson(f);
            e.target.value = '';
          }}
        />
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <button className="btn btn-sm" onClick={onExportSettingsJson}>
            <Download size={12} /> 설정 내보내기
          </button>
          <button
            className="btn btn-sm"
            onClick={() => importInputRef.current?.click()}
          >
            <Upload size={12} /> 설정 불러오기
          </button>
        </div>
      </div>
    </>
  );
};
