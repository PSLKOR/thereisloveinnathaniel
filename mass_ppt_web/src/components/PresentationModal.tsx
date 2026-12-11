import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Grid, MonitorOff, X } from 'lucide-react';
import type { SlideModel, SlideTheme, TextTypographyConfig } from '../types/mass';
import { SlideView } from './SlideView';

interface PresentationModalProps {
  slides: SlideModel[];
  initialIndex: number;
  theme: SlideTheme;
  typography?: TextTypographyConfig;
  onClose: (lastIndex: number) => void;
}

export const PresentationModal: React.FC<PresentationModalProps> = ({
  slides,
  initialIndex,
  theme,
  typography,
  onClose,
}) => {
  const [index, setIndex] = useState(
    Math.min(Math.max(initialIndex, 0), Math.max(slides.length - 1, 0)),
  );
  const [screenMode, setScreenMode] = useState<'normal' | 'black' | 'white'>('normal');
  const [showGrid, setShowGrid] = useState(false);
  const [hudVisible, setHudVisible] = useState(true);
  const rootRef = useRef<HTMLDivElement>(null);
  const hideTimer = useRef<number | null>(null);

  const revealHud = useCallback(() => {
    setHudVisible(true);
    if (hideTimer.current) window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => setHudVisible(false), 2600);
  }, []);

  const exitPresentation = useCallback(() => {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
    onClose(index);
  }, [index, onClose]);

  useEffect(() => {
    rootRef.current?.focus();
    rootRef.current?.requestFullscreen?.().catch(() => {});
    revealHud();
    return () => {
      if (hideTimer.current) window.clearTimeout(hideTimer.current);
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
    };
  }, [revealHud]);

  const goNext = useCallback(() => {
    setScreenMode('normal');
    setIndex((prev) => Math.min(prev + 1, slides.length - 1));
  }, [slides.length]);

  const goPrev = useCallback(() => {
    setScreenMode('normal');
    setIndex((prev) => Math.max(prev - 1, 0));
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (showGrid) {
          setShowGrid(false);
        } else {
          exitPresentation();
        }
        return;
      }
      if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown' || e.key === 'Enter') {
        e.preventDefault();
        goNext();
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp' || e.key === 'Backspace') {
        e.preventDefault();
        goPrev();
      } else if (e.key === 'Home') {
        setIndex(0);
      } else if (e.key === 'End') {
        setIndex(slides.length - 1);
      } else if (e.key.toLowerCase() === 'b') {
        setScreenMode((m) => (m === 'black' ? 'normal' : 'black'));
      } else if (e.key.toLowerCase() === 'w') {
        setScreenMode((m) => (m === 'white' ? 'normal' : 'white'));
      } else if (e.key.toLowerCase() === 'g') {
        setShowGrid((g) => !g);
      }
      revealHud();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [exitPresentation, goNext, goPrev, revealHud, showGrid, slides.length]);

  const currentSlide = slides[index];
  const nextSlide = slides[index + 1];

  return (
    <div
      ref={rootRef}
      className="presenter-overlay"
      tabIndex={-1}
      onMouseMove={revealHud}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest('.presenter-hud, .presenter-grid-modal')) {
          return;
        }
        goNext();
      }}
    >
      {screenMode === 'black' ? (
        <div
          style={{
            color: '#444',
            fontSize: 14,
            userSelect: 'none',
          }}
        >
          검은 화면 (B 키 또는 클릭으로 복귀)
        </div>
      ) : screenMode === 'white' ? (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: '#fff',
          }}
        />
      ) : (
        <div className="presenter-stage">
          {currentSlide && (
            <SlideView slide={currentSlide} theme={theme} typography={typography} />
          )}
        </div>
      )}

      <div className={`presenter-hud ${hudVisible ? '' : 'faded'}`}>
        <button
          className="btn btn-sm btn-ghost"
          style={{ color: '#fff' }}
          onClick={goPrev}
          disabled={index === 0}
          title="이전 슬라이드 (←)"
        >
          <ChevronLeft size={16} />
        </button>

        <span style={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
          {index + 1} / {slides.length}
        </span>

        <span
          style={{
            color: '#cbd5e1',
            maxWidth: 220,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {currentSlide?.label}
        </span>

        {nextSlide && (
          <span
            style={{
              color: '#94a3b8',
              fontSize: 11.5,
              borderLeft: '1px solid rgba(255,255,255,0.18)',
              paddingLeft: 10,
              maxWidth: 180,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            다음: {nextSlide.label}
          </span>
        )}

        <button
          className="btn btn-sm btn-ghost"
          style={{ color: '#fff' }}
          onClick={goNext}
          disabled={index >= slides.length - 1}
          title="다음 슬라이드 (→ / Space)"
        >
          <ChevronRight size={16} />
        </button>

        <button
          className="btn btn-sm btn-ghost"
          style={{ color: screenMode === 'black' ? '#fbbf24' : '#fff' }}
          onClick={() => setScreenMode((m) => (m === 'black' ? 'normal' : 'black'))}
          title="화면 끄기 (B)"
        >
          <MonitorOff size={15} />
        </button>

        <button
          className="btn btn-sm btn-ghost"
          style={{ color: '#fff' }}
          onClick={() => setShowGrid(true)}
          title="전체 슬라이드 이동 (G)"
        >
          <Grid size={15} />
        </button>

        <button
          className="btn btn-sm btn-ghost"
          style={{ color: '#fca5a5' }}
          onClick={exitPresentation}
          title="종료 (Esc)"
        >
          <X size={16} />
        </button>
      </div>

      {showGrid && (
        <div
          className="presenter-grid-modal"
          onClick={(e) => e.stopPropagation()}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <h2 style={{ margin: 0, fontSize: 18 }}>
              슬라이드 바로 이동 ({slides.length}장)
            </h2>
            <button
              className="btn btn-sm"
              onClick={() => setShowGrid(false)}
            >
              <X size={14} /> 닫기
            </button>
          </div>
          <div className="presenter-grid">
            {slides.map((s, idx) => (
              <div
                key={s.id}
                onClick={() => {
                  setIndex(idx);
                  setScreenMode('normal');
                  setShowGrid(false);
                }}
                style={{
                  cursor: 'pointer',
                  borderRadius: 10,
                  padding: 8,
                  background: idx === index ? 'rgba(139,92,246,0.28)' : 'rgba(255,255,255,0.06)',
                  border:
                    idx === index
                      ? '2px solid #a78bfa'
                      : '1px solid rgba(255,255,255,0.12)',
                }}
              >
                <div style={{ aspectRatio: '16/9', borderRadius: 6, overflow: 'hidden' }}>
                  <SlideView slide={s} theme={theme} typography={typography} />
                </div>
                <div
                  style={{
                    marginTop: 6,
                    fontSize: 12,
                    fontWeight: 600,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {idx + 1}. {s.label}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
