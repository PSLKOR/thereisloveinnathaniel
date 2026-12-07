import React from 'react';
import type { SlideModel, SlideTheme } from '../types/mass';

interface SlideViewProps {
  slide: SlideModel;
  theme: SlideTheme;
}

export const SlideView: React.FC<SlideViewProps> = ({ slide, theme }) => {
  const isDark = theme === 'dark';

  // 1. 악보 슬라이드
  if (slide.kind === 'score') {
    return (
      <div className="slide-root">
        <div className="slide-canvas score-canvas">
          {slide.imageUrl ? (
            <img
              className="slide-score-img"
              src={slide.imageUrl}
              alt={slide.label}
              draggable={false}
            />
          ) : (
            <div className="slide-score-placeholder">
              <div
                style={{
                  fontSize: '2.1cqw',
                  fontWeight: 700,
                  color: 'var(--liturgical)',
                }}
              >
                {slide.headerBadge || '성가 악보'}
              </div>
              <div
                style={{
                  fontSize: '3.9cqw',
                  fontWeight: 800,
                  color: '#111827',
                  letterSpacing: '-0.02em',
                }}
              >
                {slide.songNo
                  ? `${slide.songNo}번 · ${slide.songTitle ?? ''}`
                  : slide.songTitle || slide.label}
              </div>
              <div
                style={{
                  fontSize: '1.75cqw',
                  color: '#64748b',
                  lineHeight: 1.5,
                  maxWidth: '82%',
                }}
              >
                {slide.pdfPage
                  ? `『나는 주님께 노래하리라』 PDF ${slide.pdfPage}쪽 — 좌측 [성가·PDF] 탭에서 로컬 PDF를 연결하면 이 자리에 악보가 자동 렌더링됩니다.`
                  : '좌측 [미사곡·성화] 탭에서 악보 이미지를 업로드하거나 기존 PPT에서 가져오세요.'}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // 2. 성화 / 전체 이미지 슬라이드
  if (slide.kind === 'image_full') {
    return (
      <div className="slide-root">
        <div className="slide-canvas art-canvas">
          {slide.imageUrl ? (
            <img
              className="slide-art-img"
              src={slide.imageUrl}
              alt={slide.label}
              draggable={false}
            />
          ) : (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                textAlign: 'center',
                padding: '6cqw',
                gap: '2cqw',
              }}
            >
              <div
                style={{
                  fontSize: '2.2cqw',
                  fontWeight: 600,
                  color: '#cbd5e1',
                  letterSpacing: '0.02em',
                }}
              >
                {slide.headerBadge || '동광성당 나타나엘 청년미사'}
              </div>
              <div
                style={{
                  fontSize: '4.1cqw',
                  fontWeight: 800,
                  color: '#ffffff',
                }}
              >
                {slide.title || '묵상 대기 화면'}
              </div>
              {slide.subtitle && (
                <div
                  style={{
                    fontSize: '1.9cqw',
                    color: '#94a3b8',
                    maxWidth: '80%',
                    lineHeight: 1.5,
                  }}
                >
                  {slide.subtitle}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  // 3. 화답송 슬라이드
  if (slide.kind === 'psalm') {
    return (
      <div className="slide-root">
        <div className={`slide-canvas ${isDark ? 'dark' : ''}`}>
          <div>
            <div className="slide-header-row">
              <div className="slide-title-accent">&lt;화답송&gt;</div>
              {slide.citation && <div className="slide-citation">{slide.citation}</div>}
            </div>
            {slide.refrain && <div className="slide-refrain-box">{slide.refrain}</div>}
          </div>

          <div className="slide-body-lines">
            {(slide.lines ?? []).map((line, idx) => (
              <div key={idx} className="slide-line">
                {line}
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // 4. 복음 환호송 슬라이드
  if (slide.kind === 'acclamation') {
    return (
      <div className="slide-root">
        <div className={`slide-canvas ${isDark ? 'dark' : ''}`}>
          <div>
            <div className="slide-header-row">
              <div className="slide-title-accent">&lt;복음 환호송&gt;</div>
              {slide.citation && <div className="slide-citation">{slide.citation}</div>}
            </div>

            {!slide.isLentMode && slide.stripImageUrl ? (
              <img
                className="slide-alleluia-strip"
                src={slide.stripImageUrl}
                alt="알렐루야 악보"
                draggable={false}
              />
            ) : (
              <div className="slide-refrain-box" style={{ textAlign: 'center' }}>
                {slide.refrain || '◎ 알렐루야.'}
              </div>
            )}
          </div>

          <div className="slide-body-lines">
            {(slide.lines ?? []).map((line, idx) => (
              <div key={idx} className="slide-line">
                {line}
              </div>
            ))}
          </div>

          {slide.isLentMode && slide.refrain && (
            <div
              className="slide-title-accent"
              style={{ textAlign: 'center', fontSize: '2.8cqw' }}
            >
              {slide.refrain}
            </div>
          )}
        </div>
      </div>
    );
  }

  // 5. 청년회 모집 안내 슬라이드
  if (slide.kind === 'notice') {
    const raw = slide.lines ?? [];
    const sepIdx = raw.indexOf('---');
    const headline = sepIdx >= 0 ? raw.slice(0, sepIdx) : raw;
    const infos = sepIdx >= 0 ? raw.slice(sepIdx + 1) : [];

    return (
      <div className="slide-root">
        <div className={`slide-canvas ${isDark ? 'dark' : ''}`}>
          <div
            className="slide-title-accent"
            style={{ textAlign: 'center', fontSize: '3.2cqw' }}
          >
            {slide.title}
          </div>

          <div
            style={{
              textAlign: 'center',
              display: 'flex',
              flexDirection: 'column',
              gap: '1.1cqw',
            }}
          >
            {headline.map((line, idx) => (
              <div key={idx} className="slide-line" style={{ fontSize: '3.0cqw' }}>
                {line}
              </div>
            ))}
            {slide.subtitle && (
              <div
                style={{
                  fontSize: '2.2cqw',
                  fontWeight: 700,
                  color: isDark ? '#cbd5e1' : '#4b5563',
                  marginTop: '0.8cqw',
                }}
              >
                {slide.subtitle}
              </div>
            )}
          </div>

          {infos.length > 0 && (
            <div className="slide-notice-box">
              {infos.map((line, idx) => (
                <div
                  key={idx}
                  style={{ fontSize: '2.25cqw', fontWeight: 700, lineHeight: 1.4 }}
                >
                  {line}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // 6. 기도문 / 부속가 / 신경 슬라이드
  const lines = slide.lines ?? [];
  const totalChars = lines.reduce((sum, l) => sum + l.length, 0);
  const densityClass =
    totalChars > 220 ? 'very-dense' : totalChars > 155 ? 'dense' : '';

  return (
    <div className="slide-root">
      <div className={`slide-canvas ${isDark ? 'dark' : ''}`}>
        <div className="slide-header-row">
          <div className="slide-title-accent">{slide.title || slide.headerBadge}</div>
          {slide.subtitle && <div className="slide-citation">{slide.subtitle}</div>}
        </div>

        <div className="slide-body-lines">
          {lines.map((line, idx) => (
            <div key={idx} className={`slide-line ${densityClass}`}>
              {line}
            </div>
          ))}
        </div>

        {slide.footerNote ? (
          <div className="slide-footer-note">{slide.footerNote}</div>
        ) : (
          <div />
        )}
      </div>
    </div>
  );
};
