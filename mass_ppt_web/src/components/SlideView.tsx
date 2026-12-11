import React from 'react';
import type { SlideModel, SlideTheme, TextTypographyConfig } from '../types/mass';
import {
  DEFAULT_TYPOGRAPHY,
  normalizeTypography,
  pickPrayerBodyPt,
  ptToCqw,
} from '../lib/slideTypography';

interface SlideViewProps {
  slide: SlideModel;
  theme: SlideTheme;
  typography?: TextTypographyConfig;
}

export const SlideView: React.FC<SlideViewProps> = ({ slide, theme, typography }) => {
  const isDark = theme === 'dark';
  const typo = typography ? normalizeTypography(typography) : DEFAULT_TYPOGRAPHY;
  const letterSpacingCss =
    typo.letterSpacingPt !== 0 ? ptToCqw(typo.letterSpacingPt) : undefined;
  const titleStyle: React.CSSProperties = {
    fontSize: ptToCqw(typo.titleSizePt),
  };

  // 0. 완전 공백 페이지 (아무것도 띄워지지 않는 전환 슬라이드)
  if (slide.kind === 'blank') {
    const bg = slide.blankColor === 'white' ? '#ffffff' : '#000000';
    return (
      <div className="slide-root">
        <div
          className="slide-canvas"
          style={{
            background: bg,
            padding: 0,
          }}
        />
      </div>
    );
  }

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
                  fontSize: '1.9cqw',
                  fontWeight: 700,
                  color: 'var(--liturgical)',
                  letterSpacing: '0.03em',
                }}
              >
                {slide.headerBadge || '성가 악보'}
              </div>
              <div
                className="font-serif"
                style={{
                  fontSize: '3.7cqw',
                  fontWeight: 700,
                  color: '#243028',
                  letterSpacing: '-0.02em',
                }}
              >
                {slide.songNo
                  ? `${slide.songNo}번 · ${slide.songTitle ?? ''}`
                  : slide.songTitle || slide.label}
              </div>
              <div className="slide-gold-rule" style={{ width: '12cqw', margin: '0.4cqw auto' }} />
              <div
                style={{
                  fontSize: '1.65cqw',
                  color: '#647067',
                  lineHeight: 1.55,
                  maxWidth: '78%',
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

  // 2. 성화 / Canva 대기 화면 슬라이드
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
                  fontSize: '2.1cqw',
                  fontWeight: 600,
                  color: '#c4933f',
                }}
              >
                {slide.headerBadge || '동광성당 나타나엘 청년미사'}
              </div>
              <div
                className="font-serif"
                style={{
                  fontSize: '4.0cqw',
                  fontWeight: 700,
                  color: '#243028',
                }}
              >
                {slide.title || '묵상 대기 화면'}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // 3. 화답송 슬라이드
  if (slide.kind === 'psalm') {
    const readingBodyStyle: React.CSSProperties | undefined = typo.applyToLiturgicalReadings
      ? {
          fontSize: ptToCqw(typo.fontSizePt),
          lineHeight: typo.lineHeight,
          letterSpacing: letterSpacingCss,
        }
      : undefined;
    const readingRefrainStyle: React.CSSProperties | undefined = typo.applyToLiturgicalReadings
      ? {
          fontSize: ptToCqw(typo.fontSizePt),
          letterSpacing: letterSpacingCss,
        }
      : undefined;

    return (
      <div className="slide-root">
        <div className={`slide-canvas ${isDark ? 'dark' : ''}`}>
          <div>
            <div className="slide-gold-rule" />
            <div className="slide-header-row">
              <div
                className="slide-title-accent font-serif"
                style={typo.applyToLiturgicalReadings ? titleStyle : undefined}
              >
                &lt;화답송&gt;
              </div>
              {slide.citation && <div className="slide-citation">{slide.citation}</div>}
            </div>
            {slide.refrain && (
              <div className="slide-refrain-box" style={readingRefrainStyle}>
                {slide.refrain}
              </div>
            )}
          </div>

          <div
            className="slide-body-lines"
            style={
              typo.applyToLiturgicalReadings
                ? { gap: ptToCqw(typo.paraGapPt) }
                : undefined
            }
          >
            {(slide.lines ?? []).map((line, idx) => (
              <div key={idx} className="slide-line" style={readingBodyStyle}>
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
    const readingBodyStyle: React.CSSProperties | undefined = typo.applyToLiturgicalReadings
      ? {
          fontSize: ptToCqw(typo.fontSizePt),
          lineHeight: typo.lineHeight,
          letterSpacing: letterSpacingCss,
        }
      : undefined;

    return (
      <div className="slide-root">
        <div className={`slide-canvas ${isDark ? 'dark' : ''}`}>
          <div>
            <div className="slide-gold-rule" />
            <div className="slide-header-row">
              <div
                className="slide-title-accent font-serif"
                style={typo.applyToLiturgicalReadings ? titleStyle : undefined}
              >
                &lt;복음 환호송&gt;
              </div>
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
              <div
                className="slide-refrain-box font-serif"
                style={{
                  textAlign: 'center',
                  ...(typo.applyToLiturgicalReadings
                    ? {
                        fontSize: ptToCqw(typo.fontSizePt),
                        letterSpacing: letterSpacingCss,
                      }
                    : {}),
                }}
              >
                {slide.refrain || '◎ 알렐루야.'}
              </div>
            )}
          </div>

          <div
            className="slide-body-lines"
            style={
              typo.applyToLiturgicalReadings
                ? { gap: ptToCqw(typo.paraGapPt) }
                : undefined
            }
          >
            {(slide.lines ?? []).map((line, idx) => (
              <div key={idx} className="slide-line" style={readingBodyStyle}>
                {line}
              </div>
            ))}
          </div>

          {slide.isLentMode && slide.refrain && (
            <div
              className="slide-title-accent font-serif"
              style={{ textAlign: 'center', fontSize: '2.7cqw' }}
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
        <div className={`slide-canvas ${isDark ? 'dark' : ''}`} style={{ position: 'relative' }}>
          <div className="slide-gold-rule" />
          <div
            className="slide-title-accent font-serif"
            style={{ textAlign: 'center', fontSize: '3.1cqw', marginTop: '0.8cqw' }}
          >
            {slide.title}
          </div>

          <div
            style={{
              textAlign: 'center',
              display: 'flex',
              flexDirection: 'column',
              gap: '1.05cqw',
            }}
          >
            {headline.map((line, idx) => (
              <div key={idx} className="slide-line" style={{ fontSize: '2.95cqw' }}>
                {line}
              </div>
            ))}
            {slide.subtitle && (
              <div
                style={{
                  fontSize: '2.15cqw',
                  fontWeight: 700,
                  color: '#b88635',
                  marginTop: '0.6cqw',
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
                  style={{ fontSize: '2.2cqw', fontWeight: 700, lineHeight: 1.4 }}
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

  // 6. 기도문 / 부속가 / 신경 슬라이드 — PPTX와 같은 크기·줄 간격·자간 사용
  const lines = slide.lines ?? [];
  const bodyPt = pickPrayerBodyPt(lines, Boolean(slide.footerNote), typo);
  const bodyStyle: React.CSSProperties = {
    fontSize: ptToCqw(bodyPt),
    lineHeight: typo.lineHeight,
    letterSpacing: letterSpacingCss,
  };

  return (
    <div className="slide-root">
      <div className={`slide-canvas ${isDark ? 'dark' : ''}`}>
        <div>
          <div className="slide-gold-rule" />
          <div className="slide-header-row">
            <div className="slide-title-accent font-serif" style={titleStyle}>
              {slide.title || slide.headerBadge}
            </div>
            {slide.subtitle && <div className="slide-citation">{slide.subtitle}</div>}
          </div>
        </div>

        <div
          className="slide-body-lines prayer-body"
          style={{ gap: ptToCqw(typo.paraGapPt) }}
        >
          {lines.map((line, idx) => (
            <div key={idx} className="slide-line" style={bodyStyle}>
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
