import React from 'react';
import { BookOpen, Megaphone } from 'lucide-react';
import type { MassConfigState, NoticeConfig } from '../types/mass';
import { PRAYER_PRESETS } from '../lib/prayersData';

interface PrayersPanelProps {
  config: MassConfigState;
  onUpdateConfig: (patch: Partial<MassConfigState>) => void;
}

export const PrayersPanel: React.FC<PrayersPanelProps> = ({
  config,
  onUpdateConfig,
}) => {
  const beforePrayers = PRAYER_PRESETS.filter((p) => p.category === 'before');
  const afterPrayers = PRAYER_PRESETS.filter((p) => p.category === 'after');

  const togglePrayer = (category: 'before' | 'after', id: string) => {
    const key = category === 'before' ? 'enabledPrayersBefore' : 'enabledPrayersAfter';
    const prev = config[key];
    const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
    onUpdateConfig({ [key]: next });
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
      {/* 1. 미사 전 기도문 */}
      <div className="section-card">
        <div className="section-card-title">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <BookOpen size={14} /> 미사 전 기도문
          </span>
          <span className="badge">{config.enabledPrayersBefore.length}개 선택</span>
        </div>

        {beforePrayers.map((p) => {
          const checked = config.enabledPrayersBefore.includes(p.id);
          return (
            <label key={p.id} className="toggle-row" style={{ cursor: 'pointer' }}>
              <div>
                <div className="toggle-row-title">{p.name}</div>
                <div className="toggle-row-sub">
                  {p.slides.length}장{p.description ? ` · ${p.description}` : ''}
                </div>
              </div>
              <input
                type="checkbox"
                checked={checked}
                onChange={() => togglePrayer('before', p.id)}
              />
            </label>
          );
        })}
      </div>

      {/* 2. 미사 후 기도문 */}
      <div className="section-card">
        <div className="section-card-title">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <BookOpen size={14} /> 미사 후 기도문
          </span>
          <span className="badge">{config.enabledPrayersAfter.length}개 선택</span>
        </div>

        {afterPrayers.map((p) => {
          const checked = config.enabledPrayersAfter.includes(p.id);
          return (
            <label key={p.id} className="toggle-row" style={{ cursor: 'pointer' }}>
              <div>
                <div className="toggle-row-title">{p.name}</div>
                <div className="toggle-row-sub">
                  {p.slides.length}장{p.description ? ` · ${p.description}` : ''}
                </div>
              </div>
              <input
                type="checkbox"
                checked={checked}
                onChange={() => togglePrayer('after', p.id)}
              />
            </label>
          );
        })}

        <label className="toggle-row" style={{ cursor: 'pointer' }}>
          <div>
            <div className="toggle-row-title">미사 마지막 청년회 모집 안내 포함</div>
            <div className="toggle-row-sub">파견성가 이후 마무리 안내 슬라이드 표시</div>
          </div>
          <input
            type="checkbox"
            checked={config.includeEndingNotice}
            onChange={(e) => onUpdateConfig({ includeEndingNotice: e.target.checked })}
          />
        </label>
      </div>

      {/* 3. 청년회 모집 안내 편집 */}
      <div className="section-card">
        <div className="section-card-title">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Megaphone size={14} /> 청년회 모집 안내 문구
          </span>
        </div>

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
    </>
  );
};
