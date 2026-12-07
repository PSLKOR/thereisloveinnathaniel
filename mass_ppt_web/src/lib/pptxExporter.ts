import PptxGenJS from 'pptxgenjs';
import type { DailyMassDay, SlideModel, SlideTheme } from '../types/mass';

const SLIDE_W = 13.333;
const SLIDE_H = 7.5;
const FONT_KO = '맑은 고딕';

function getImageSize(dataUrl: string): Promise<{ w: number; h: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ w: img.naturalWidth || 1000, h: img.naturalHeight || 700 });
    img.onerror = () => resolve({ w: 1000, h: 700 });
    img.src = dataUrl;
  });
}

function fitRect(
  imgW: number,
  imgH: number,
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number,
) {
  const ratio = Math.min(boxW / imgW, boxH / imgH);
  const w = imgW * ratio;
  const h = imgH * ratio;
  const x = boxX + (boxW - w) / 2;
  const y = boxY + (boxH - h) / 2;
  return { x, y, w, h };
}

export async function exportDeckToPptx(
  slides: SlideModel[],
  options: {
    day: DailyMassDay | null;
    date: string;
    theme: SlideTheme;
    liturgicalHex: string;
  },
): Promise<string> {
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE';
  pptx.author = '동광성당 나타나엘 청년회 미사 PPT 스튜디오';
  pptx.title = `${options.date} ${options.day?.liturgicalTitle ?? '청년미사'}`;

  const isDark = options.theme === 'dark';
  const bgHex = isDark ? '111318' : 'FFFFFF';
  const textHex = isDark ? 'F8FAFC' : '111827';
  const mutedHex = isDark ? 'CBD5E1' : '4B5563';
  const accentHex = options.liturgicalHex.replace('#', '') || '5B21B6';

  for (const slide of slides) {
    const s = pptx.addSlide();
    s.background = { color: slide.kind === 'score' ? 'FFFFFF' : bgHex };

    // ==================== 1. 악보 슬라이드 ====================
    if (slide.kind === 'score') {
      if (slide.imageUrl) {
        const dims = await getImageSize(slide.imageUrl);
        const rect = fitRect(dims.w, dims.h, 0.25, 0.18, SLIDE_W - 0.5, SLIDE_H - 0.36);
        s.addImage({
          data: slide.imageUrl,
          x: rect.x,
          y: rect.y,
          w: rect.w,
          h: rect.h,
        });
      } else {
        // Clean placeholder card when PDF/image hasn't been attached yet
        s.addShape(pptx.ShapeType.roundRect, {
          x: 1.2,
          y: 1.4,
          w: SLIDE_W - 2.4,
          h: SLIDE_H - 2.8,
          fill: { color: 'F8FAFC' },
          line: { color: 'CBD5E1', width: 1.5, dashType: 'dash' },
          rectRadius: 0.16,
        });
        s.addText(slide.headerBadge || '성가 악보', {
          x: 1.6,
          y: 2.0,
          w: SLIDE_W - 3.2,
          h: 0.6,
          fontFace: FONT_KO,
          fontSize: 22,
          bold: true,
          color: accentHex,
          align: 'center',
        });
        s.addText(
          slide.songNo ? `${slide.songNo}번  ${slide.songTitle ?? ''}` : slide.songTitle ?? slide.label,
          {
            x: 1.6,
            y: 2.8,
            w: SLIDE_W - 3.2,
            h: 1.1,
            fontFace: FONT_KO,
            fontSize: 40,
            bold: true,
            color: '111827',
            align: 'center',
          },
        );
        s.addText(
          slide.pdfPage
            ? `『나는 주님께 노래하리라』 PDF ${slide.pdfPage}쪽 — 웹사이트에서 PDF를 연결하면 악보 이미지가 자동 삽입됩니다.`
            : '웹사이트 [미사곡·성화] 또는 [성가·PDF] 탭에서 악보 이미지를 연결해 주세요.',
          {
            x: 1.8,
            y: 4.3,
            w: SLIDE_W - 3.6,
            h: 0.9,
            fontFace: FONT_KO,
            fontSize: 18,
            color: '64748B',
            align: 'center',
          },
        );
      }
      continue;
    }

    // ==================== 2. 성화 / 전체 이미지 슬라이드 ====================
    if (slide.kind === 'image_full') {
      s.background = { color: '0B0D12' };
      if (slide.imageUrl) {
        const dims = await getImageSize(slide.imageUrl);
        const rect = fitRect(dims.w, dims.h, 0, 0, SLIDE_W, SLIDE_H);
        s.addImage({
          data: slide.imageUrl,
          x: rect.x,
          y: rect.y,
          w: rect.w,
          h: rect.h,
        });
      } else {
        s.addText(slide.headerBadge || '동광성당 나타나엘 청년미사', {
          x: 0.8,
          y: 2.6,
          w: SLIDE_W - 1.6,
          h: 0.8,
          fontFace: FONT_KO,
          fontSize: 26,
          bold: true,
          color: 'E2E8F0',
          align: 'center',
        });
        s.addText(slide.title || '묵상 대기 화면', {
          x: 0.8,
          y: 3.45,
          w: SLIDE_W - 1.6,
          h: 1.0,
          fontFace: FONT_KO,
          fontSize: 40,
          bold: true,
          color: 'FFFFFF',
          align: 'center',
        });
        if (slide.subtitle) {
          s.addText(slide.subtitle, {
            x: 1.2,
            y: 4.6,
            w: SLIDE_W - 2.4,
            h: 0.8,
            fontFace: FONT_KO,
            fontSize: 20,
            color: '94A3B8',
            align: 'center',
          });
        }
      }
      continue;
    }

    // ==================== 3. 화답송 슬라이드 (단락 양식 반영) ====================
    if (slide.kind === 'psalm') {
      s.addText('<화답송>', {
        x: 0.65,
        y: 0.42,
        w: 4.0,
        h: 0.55,
        fontFace: FONT_KO,
        fontSize: 28,
        bold: true,
        color: accentHex,
      });

      if (slide.citation) {
        s.addText(slide.citation, {
          x: 4.6,
          y: 0.5,
          w: 8.1,
          h: 0.45,
          fontFace: FONT_KO,
          fontSize: 18,
          color: mutedHex,
          align: 'right',
        });
      }

      // Refrain box
      if (slide.refrain) {
        s.addShape(pptx.ShapeType.roundRect, {
          x: 0.65,
          y: 1.15,
          w: SLIDE_W - 1.3,
          h: 1.15,
          fill: { color: isDark ? '1E2433' : 'F5F3FF' },
          line: { color: isDark ? '334155' : 'DDD6FE', width: 1 },
          rectRadius: 0.1,
        });
        s.addText(slide.refrain, {
          x: 0.9,
          y: 1.22,
          w: SLIDE_W - 1.8,
          h: 1.0,
          fontFace: FONT_KO,
          fontSize: 30,
          bold: true,
          color: isDark ? 'FFFFFF' : '1E1B4B',
          valign: 'middle',
        });
      }

      // Stanza lines (generous 52pt line spacing inspired by parish PPT)
      const stanzaText = (slide.lines ?? []).join('\n');
      s.addText(stanzaText, {
        x: 0.8,
        y: 2.55,
        w: SLIDE_W - 1.6,
        h: 4.4,
        fontFace: FONT_KO,
        fontSize: 31,
        bold: true,
        color: textHex,
        lineSpacing: 50,
        paraSpaceBefore: 10,
        valign: 'top',
      });
      continue;
    }

    // ==================== 4. 복음 환호송 슬라이드 ====================
    if (slide.kind === 'acclamation') {
      s.addText('<복음 환호송>', {
        x: 0.65,
        y: 0.42,
        w: 4.8,
        h: 0.55,
        fontFace: FONT_KO,
        fontSize: 28,
        bold: true,
        color: accentHex,
      });

      if (slide.citation) {
        s.addText(slide.citation, {
          x: 5.5,
          y: 0.5,
          w: 7.2,
          h: 0.45,
          fontFace: FONT_KO,
          fontSize: 18,
          color: mutedHex,
          align: 'right',
        });
      }

      let bodyTop = 1.3;
      if (!slide.isLentMode && slide.stripImageUrl) {
        const dims = await getImageSize(slide.stripImageUrl);
        const rect = fitRect(dims.w, dims.h, 0.7, 1.15, SLIDE_W - 1.4, 1.75);
        s.addImage({
          data: slide.stripImageUrl,
          x: rect.x,
          y: rect.y,
          w: rect.w,
          h: rect.h,
        });
        bodyTop = 3.15;
      } else {
        // Lent or text Alleluia refrain banner
        s.addShape(pptx.ShapeType.roundRect, {
          x: 0.65,
          y: 1.2,
          w: SLIDE_W - 1.3,
          h: 1.05,
          fill: { color: isDark ? '1E2433' : 'F5F3FF' },
          line: { color: isDark ? '334155' : 'DDD6FE', width: 1 },
          rectRadius: 0.1,
        });
        s.addText(slide.refrain || '◎ 알렐루야.', {
          x: 0.9,
          y: 1.25,
          w: SLIDE_W - 1.8,
          h: 0.95,
          fontFace: FONT_KO,
          fontSize: 32,
          bold: true,
          color: isDark ? 'FFFFFF' : '1E1B4B',
          align: 'center',
          valign: 'middle',
        });
        bodyTop = 2.6;
      }

      const verseText = (slide.lines ?? []).join('\n');
      s.addText(verseText, {
        x: 0.85,
        y: bodyTop,
        w: SLIDE_W - 1.7,
        h: 3.1,
        fontFace: FONT_KO,
        fontSize: 32,
        bold: true,
        color: textHex,
        lineSpacing: 50,
        valign: 'middle',
      });

      // Repeat closing refrain in Lent mode
      if (slide.isLentMode && slide.refrain) {
        s.addText(slide.refrain, {
          x: 0.85,
          y: 6.1,
          w: SLIDE_W - 1.7,
          h: 0.8,
          fontFace: FONT_KO,
          fontSize: 30,
          bold: true,
          color: accentHex,
          align: 'center',
        });
      }
      continue;
    }

    // ==================== 5. 청년회 모집 안내 슬라이드 ====================
    if (slide.kind === 'notice') {
      const parts = slide.lines ?? [];
      const sepIdx = parts.indexOf('---');
      const headline = (sepIdx >= 0 ? parts.slice(0, sepIdx) : parts).join('\n');
      const infoLines = sepIdx >= 0 ? parts.slice(sepIdx + 1) : [];

      s.addText(slide.title || '♡ 동광성당 나타나엘 청년회와 함께해요 ♡', {
        x: 0.7,
        y: 0.55,
        w: SLIDE_W - 1.4,
        h: 0.85,
        fontFace: FONT_KO,
        fontSize: 34,
        bold: true,
        color: accentHex,
        align: 'center',
      });

      s.addText(headline, {
        x: 1.0,
        y: 1.6,
        w: SLIDE_W - 2.0,
        h: 2.1,
        fontFace: FONT_KO,
        fontSize: 32,
        bold: true,
        color: textHex,
        align: 'center',
        lineSpacing: 46,
      });

      if (slide.subtitle) {
        s.addText(slide.subtitle, {
          x: 1.5,
          y: 3.9,
          w: SLIDE_W - 3.0,
          h: 0.65,
          fontFace: FONT_KO,
          fontSize: 24,
          bold: true,
          color: mutedHex,
          align: 'center',
        });
      }

      if (infoLines.length > 0) {
        s.addShape(pptx.ShapeType.roundRect, {
          x: 1.6,
          y: 4.8,
          w: SLIDE_W - 3.2,
          h: 2.0,
          fill: { color: isDark ? '1E2433' : 'F8FAFC' },
          line: { color: isDark ? '334155' : 'E2E8F0', width: 1 },
          rectRadius: 0.14,
        });
        s.addText(infoLines.join('\n'), {
          x: 1.9,
          y: 4.95,
          w: SLIDE_W - 3.8,
          h: 1.7,
          fontFace: FONT_KO,
          fontSize: 24,
          bold: true,
          color: textHex,
          align: 'center',
          lineSpacing: 36,
          valign: 'middle',
        });
      }
      continue;
    }

    // ==================== 6. 기도문 / 부속가 / 신경 슬라이드 ====================
    s.addText(slide.title || slide.headerBadge || '', {
      x: 0.65,
      y: 0.45,
      w: SLIDE_W - 1.3,
      h: 0.65,
      fontFace: FONT_KO,
      fontSize: 28,
      bold: true,
      color: accentHex,
    });

    const lines = slide.lines ?? [];
    const totalChars = lines.reduce((sum, l) => sum + l.length, 0);
    const fontSize = totalChars > 220 ? 23 : totalChars > 160 ? 26 : 30;
    const lineSpacing = fontSize >= 30 ? 46 : fontSize >= 26 ? 40 : 35;

    s.addText(lines.join('\n'), {
      x: 0.75,
      y: 1.25,
      w: SLIDE_W - 1.5,
      h: slide.footerNote ? 5.1 : 5.7,
      fontFace: FONT_KO,
      fontSize,
      bold: true,
      color: textHex,
      lineSpacing,
      valign: 'middle',
    });

    if (slide.footerNote) {
      s.addText(slide.footerNote, {
        x: 0.75,
        y: 6.5,
        w: SLIDE_W - 1.5,
        h: 0.55,
        fontFace: FONT_KO,
        fontSize: 19,
        italic: true,
        color: mutedHex,
        align: 'center',
      });
    }
  }

  const safeTitle = (options.day?.liturgicalTitle ?? '청년미사')
    .replace(/[\\/:*?"<>|]/g, '')
    .replace(/\s+/g, '_')
    .slice(0, 28);
  const fileName = `${options.date}_${safeTitle}_동광청년미사.pptx`;

  await pptx.writeFile({ fileName });
  return fileName;
}
