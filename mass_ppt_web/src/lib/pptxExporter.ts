import PptxGenJS from 'pptxgenjs';
import type { DailyMassDay, SlideModel, SlideTheme } from '../types/mass';
import { PRAYER_TYPO, pickPrayerBodyPt } from './slideTypography';

const SLIDE_W = 13.333;
const SLIDE_H = 7.5;
const FONT_KO = '맑은 고딕';
const FONT_SERIF = '바탕';

async function resolveImageDataUrl(urlOrData: string): Promise<string> {
  if (urlOrData.startsWith('data:')) return urlOrData;
  const res = await fetch(urlOrData);
  const blob = await res.blob();
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function getImageSize(dataUrl: string): Promise<{ w: number; h: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ w: img.naturalWidth || 1600, h: img.naturalHeight || 900 });
    img.onerror = () => resolve({ w: 1600, h: 900 });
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
  const bgHex = isDark ? '181D1A' : 'FAF7F0';
  const cardBgHex = isDark ? '232A26' : 'F3EDE1';
  const cardBorderHex = isDark ? '39453E' : 'DFD5C0';
  const textHex = isDark ? 'F5F2EB' : '243028';
  const mutedHex = isDark ? 'B5BEB7' : '5C675F';
  const goldHex = 'C4933F';
  const accentHex = options.liturgicalHex.replace('#', '') || '3F624D';

  for (const slide of slides) {
    const s = pptx.addSlide();

    // ==================== 0. 완전 공백 페이지 ====================
    if (slide.kind === 'blank') {
      s.background = { color: slide.blankColor === 'white' ? 'FFFFFF' : '000000' };
      continue;
    }

    s.background = { color: slide.kind === 'score' ? 'FFFFFF' : bgHex };

    // ==================== 1. 악보 슬라이드 ====================
    if (slide.kind === 'score') {
      if (slide.imageUrl) {
        const dataUrl = await resolveImageDataUrl(slide.imageUrl);
        const dims = await getImageSize(dataUrl);
        const rect = fitRect(dims.w, dims.h, 0.25, 0.18, SLIDE_W - 0.5, SLIDE_H - 0.36);
        s.addImage({
          data: dataUrl,
          x: rect.x,
          y: rect.y,
          w: rect.w,
          h: rect.h,
        });
      } else {
        s.addShape(pptx.ShapeType.roundRect, {
          x: 1.2,
          y: 1.4,
          w: SLIDE_W - 2.4,
          h: SLIDE_H - 2.8,
          fill: { color: 'FAF7F0' },
          line: { color: 'D8CEB8', width: 1.5, dashType: 'dash' },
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
            fontFace: FONT_SERIF,
            fontSize: 40,
            bold: true,
            color: '243028',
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
            color: '66726A',
            align: 'center',
          },
        );
      }
      continue;
    }

    // ==================== 2. 성화 / Canva 대기 화면 슬라이드 ====================
    if (slide.kind === 'image_full') {
      s.background = { color: 'F6F1E6' };
      if (slide.imageUrl) {
        const dataUrl = await resolveImageDataUrl(slide.imageUrl);
        const dims = await getImageSize(dataUrl);
        const rect = fitRect(dims.w, dims.h, 0, 0, SLIDE_W, SLIDE_H);
        s.addImage({
          data: dataUrl,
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
          fontSize: 24,
          bold: true,
          color: accentHex,
          align: 'center',
        });
        s.addText(slide.title || '묵상 대기 화면', {
          x: 0.8,
          y: 3.45,
          w: SLIDE_W - 1.6,
          h: 1.0,
          fontFace: FONT_SERIF,
          fontSize: 40,
          bold: true,
          color: textHex,
          align: 'center',
        });
      }
      continue;
    }

    // Subtle delicate golden top accent bar on all liturgical text slides
    s.addShape(pptx.ShapeType.rect, {
      x: 0.65,
      y: 0.3,
      w: SLIDE_W - 1.3,
      h: 0.025,
      fill: { color: goldHex },
      line: { color: goldHex, width: 0 },
    });

    // ==================== 3. 화답송 슬라이드 ====================
    if (slide.kind === 'psalm') {
      s.addText('<화답송>', {
        x: 0.65,
        y: 0.45,
        w: 4.0,
        h: 0.55,
        fontFace: FONT_SERIF,
        fontSize: 28,
        bold: true,
        color: isDark ? 'E4C481' : accentHex,
      });

      if (slide.citation) {
        s.addText(slide.citation, {
          x: 4.6,
          y: 0.52,
          w: 8.1,
          h: 0.45,
          fontFace: FONT_KO,
          fontSize: 18,
          color: mutedHex,
          align: 'right',
        });
      }

      if (slide.refrain) {
        s.addShape(pptx.ShapeType.roundRect, {
          x: 0.65,
          y: 1.18,
          w: SLIDE_W - 1.3,
          h: 1.15,
          fill: { color: cardBgHex },
          line: { color: cardBorderHex, width: 1 },
          rectRadius: 0.12,
        });
        s.addText(slide.refrain, {
          x: 0.92,
          y: 1.24,
          w: SLIDE_W - 1.84,
          h: 1.0,
          fontFace: FONT_KO,
          fontSize: 30,
          bold: true,
          color: textHex,
          valign: 'middle',
        });
      }

      const stanzaText = (slide.lines ?? []).join('\n');
      s.addText(stanzaText, {
        x: 0.8,
        y: 2.58,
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
        y: 0.45,
        w: 4.8,
        h: 0.55,
        fontFace: FONT_SERIF,
        fontSize: 28,
        bold: true,
        color: isDark ? 'E4C481' : accentHex,
      });

      if (slide.citation) {
        s.addText(slide.citation, {
          x: 5.5,
          y: 0.52,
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
        const dataUrl = await resolveImageDataUrl(slide.stripImageUrl);
        const dims = await getImageSize(dataUrl);
        const rect = fitRect(dims.w, dims.h, 0.7, 1.18, SLIDE_W - 1.4, 1.75);
        s.addImage({
          data: dataUrl,
          x: rect.x,
          y: rect.y,
          w: rect.w,
          h: rect.h,
        });
        bodyTop = 3.15;
      } else {
        s.addShape(pptx.ShapeType.roundRect, {
          x: 0.65,
          y: 1.22,
          w: SLIDE_W - 1.3,
          h: 1.05,
          fill: { color: cardBgHex },
          line: { color: cardBorderHex, width: 1 },
          rectRadius: 0.12,
        });
        s.addText(slide.refrain || '◎ 알렐루야.', {
          x: 0.9,
          y: 1.27,
          w: SLIDE_W - 1.8,
          h: 0.95,
          fontFace: FONT_SERIF,
          fontSize: 32,
          bold: true,
          color: textHex,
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

      if (slide.isLentMode && slide.refrain) {
        s.addText(slide.refrain, {
          x: 0.85,
          y: 6.1,
          w: SLIDE_W - 1.7,
          h: 0.8,
          fontFace: FONT_SERIF,
          fontSize: 30,
          bold: true,
          color: isDark ? 'E4C481' : accentHex,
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
        y: 0.58,
        w: SLIDE_W - 1.4,
        h: 0.85,
        fontFace: FONT_SERIF,
        fontSize: 33,
        bold: true,
        color: isDark ? 'E4C481' : '3F624D',
        align: 'center',
      });

      s.addText(headline, {
        x: 1.0,
        y: 1.65,
        w: SLIDE_W - 2.0,
        h: 2.0,
        fontFace: FONT_KO,
        fontSize: 31,
        bold: true,
        color: textHex,
        align: 'center',
        lineSpacing: 46,
      });

      if (slide.subtitle) {
        s.addText(slide.subtitle, {
          x: 1.5,
          y: 3.85,
          w: SLIDE_W - 3.0,
          h: 0.65,
          fontFace: FONT_KO,
          fontSize: 23,
          bold: true,
          color: goldHex,
          align: 'center',
        });
      }

      if (infoLines.length > 0) {
        s.addShape(pptx.ShapeType.roundRect, {
          x: 1.6,
          y: 4.72,
          w: SLIDE_W - 3.2,
          h: 2.05,
          fill: { color: cardBgHex },
          line: { color: cardBorderHex, width: 1 },
          rectRadius: 0.14,
        });
        s.addText(infoLines.join('\n'), {
          x: 1.9,
          y: 4.88,
          w: SLIDE_W - 3.8,
          h: 1.75,
          fontFace: FONT_KO,
          fontSize: 23,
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
      y: 0.48,
      w: SLIDE_W - 1.3,
      h: 0.65,
      fontFace: FONT_SERIF,
      fontSize: PRAYER_TYPO.titlePt,
      bold: true,
      color: isDark ? 'E4C481' : accentHex,
    });

    // 모든 기도문은 같은 크기·줄 간격·위치(상단 정렬)로 통일.
    // 상자를 넘칠 때(주로 커스텀 슬라이드)만 글자 크기를 줄인다.
    const lines = slide.lines ?? [];
    const hasFooter = Boolean(slide.footerNote);
    const bodyPt = pickPrayerBodyPt(lines, hasFooter);
    const lineSpacing = Math.round(bodyPt * PRAYER_TYPO.lineHeight);

    s.addText(
      lines.map((line, idx) => ({
        text: line,
        options: {
          breakLine: idx < lines.length - 1,
          paraSpaceAfter: idx < lines.length - 1 ? PRAYER_TYPO.paraGapPt : 0,
        },
      })),
      {
        x: PRAYER_TYPO.bodyX,
        y: PRAYER_TYPO.bodyY,
        w: PRAYER_TYPO.bodyW,
        h: hasFooter ? PRAYER_TYPO.bodyHWithFooter : PRAYER_TYPO.bodyHNoFooter,
        fontFace: FONT_KO,
        fontSize: bodyPt,
        bold: true,
        color: textHex,
        lineSpacing,
        valign: 'top',
      },
    );

    if (slide.footerNote) {
      s.addText(slide.footerNote, {
        x: 0.75,
        y: 6.48,
        w: SLIDE_W - 1.5,
        h: 0.55,
        fontFace: FONT_KO,
        fontSize: PRAYER_TYPO.footerPt,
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
