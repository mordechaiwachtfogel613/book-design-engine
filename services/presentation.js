// ─── Report parser (no LLM needed) ──────────────────────

// ─── HTML template ───────────────────────────────────────
function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function buildSlideHtml(slide) {
  if (slide.type === 'title') {
    // Support both legacy {title, subtitle} and new {lines: [...]} format
    if (slide.lines && slide.lines.length > 0) {
      const [first, ...rest] = slide.lines;
      const restHtml = rest.map(l => `<p style="font-size:30px;color:#e2e8f0;margin-top:16px;font-weight:300">${escapeHtml(l)}</p>`).join('\n');
      return `
    <div class="slide title-slide">
        <div class="border"></div>
        <div class="gold-line"></div>
        <h1>${escapeHtml(first)}</h1>
        ${restHtml}
    </div>`;
    }
    const nameHtml = slide.personName ? `
        <div style="width:100px;height:1px;background:#d4af37;margin:20px auto;opacity:0.5"></div>
        <p style="font-size:52px;color:#e2e8f0;margin:0;font-weight:400;letter-spacing:1px;font-family:'Heebo',sans-serif">${escapeHtml(slide.personName)}</p>` : '';
    return `
    <div class="slide title-slide">
        <div class="border"></div>
        <div class="gold-line"></div>
        <h1>${escapeHtml(slide.title)}</h1>
        ${nameHtml}
        ${slide.subtitle ? `<p style="font-size:30px;color:#e2e8f0;margin-top:24px;font-weight:300">${escapeHtml(slide.subtitle)}</p>` : ''}
    </div>`;
  }

  if (slide.type === 'chapter') {
    return `
    <div class="slide chapter-slide">
        <div class="border"></div>
        <div class="gold-line"></div>
        <h2 class="chapter-title">${escapeHtml(slide.title)}</h2>
    </div>`;
  }

  return `
    <div class="slide">
        <div class="border"></div>
        <div class="gold-line"></div>
        <div class="content">
            <h2>${escapeHtml(slide.title)}</h2>
            <p>${escapeHtml(slide.content)}</p>
        </div>
    </div>`;
}

function buildPresentationHTML(slides) {
  const slidesHtml = slides.map(buildSlideHtml).join('\n');
  return `<!DOCTYPE html>
<html lang="he" dir="rtl">
<head>
    <meta charset="UTF-8">
    <link href="https://fonts.googleapis.com/css2?family=Assistant:wght@300;400;700&family=Heebo:wght@500;800&display=swap" rel="stylesheet">
    <style>
        :root {
            --bg: #0f172a;
            --gold: #d4af37;
            --white: #f8fafc;
            --body-text: #e2e8f0;
        }

        body {
            margin: 0;
            padding: 0;
            background: #1a1a1a;
            font-family: 'Assistant', sans-serif;
        }

        .slide {
            width: 1280px;
            min-height: 720px;
            background-color: var(--bg);
            position: relative;
            overflow: visible;
            display: flex;
            flex-direction: column;
            margin: 20px auto;
        }

        .slide::before {
            content: '';
            position: absolute;
            top: -100px;
            left: -100px;
            width: 600px;
            height: 600px;
            background: radial-gradient(circle, rgba(212, 175, 55, 0.1) 0%, transparent 70%);
        }

        .border {
            position: absolute;
            top: 30px;
            bottom: 30px;
            left: 30px;
            right: 30px;
            border: 1px solid rgba(212, 175, 55, 0.2);
            pointer-events: none;
        }

        .gold-line {
            position: absolute;
            bottom: 0;
            left: 0;
            width: 100%;
            height: 5px;
            background: linear-gradient(90deg, transparent, var(--gold), transparent);
        }

        .content {
            padding: 80px;
            z-index: 2;
        }

        h2 {
            font-family: 'Heebo', sans-serif;
            font-size: 44px;
            color: var(--gold);
            margin: 0 0 40px 0;
            border-bottom: 2px solid rgba(212, 175, 55, 0.3);
            display: inline-block;
            padding-bottom: 10px;
        }

        p {
            font-size: 28px;
            line-height: 1.7;
            color: var(--body-text);
            text-align: justify;
            margin: 0;
            font-weight: 300;
        }

        .title-slide {
            justify-content: center;
            align-items: center;
            text-align: center;
        }

        .title-slide h1 {
            font-family: 'Heebo', sans-serif;
            font-size: 90px;
            color: var(--gold);
            margin: 0;
        }

        .chapter-slide {
            justify-content: center;
            align-items: center;
            text-align: center;
        }

        .chapter-slide .chapter-title {
            font-family: 'Heebo', sans-serif;
            font-size: 64px;
            color: var(--gold);
            margin: 0;
            border-bottom: none;
            display: block;
            padding-bottom: 0;
        }

        @page {
            size: 1280px 720px;
            margin: 0;
        }

        @media print {
            body { background: #0f172a; }
            .slide {
                margin: 0;
                page-break-after: always;
                break-after: page;
            }
            .slide:last-child {
                page-break-after: avoid;
                break-after: avoid;
            }
        }
    </style>
</head>
<body>
${slidesHtml}
</body>
</html>`;
}

// Split content into slides so nothing overflows 720px.
// Slide content area: 1280px wide, 720px tall.
// Padding 80px each side → 1120px content width.
// H2 title occupies ~100px. Remaining for text: ~460px.
// At font-size 28px, line-height 1.7 → ~47.6px/line → ~9 lines fit.
// Hebrew ~60 chars/line → ~9 × 60 = 540 chars; use 420 to be safe.
const MAX_SLIDE_CHARS = 700;

function splitIntoSlides(title, content) {
  if (content.length <= MAX_SLIDE_CHARS) {
    return [{ type: 'content', title, content }];
  }

  const slides = [];
  let remaining = content;
  let isFirst = true;

  while (remaining.length > 0) {
    if (remaining.length <= MAX_SLIDE_CHARS) {
      slides.push({ type: 'content', title: isFirst ? title : `${title} (המשך)`, content: remaining });
      break;
    }

    // Find a clean break point within the allowed range
    let breakAt = MAX_SLIDE_CHARS;
    const slice = remaining.slice(0, MAX_SLIDE_CHARS + 1);

    // Prefer break at end of sentence
    const periodIdx = Math.max(slice.lastIndexOf('.'), slice.lastIndexOf('?'), slice.lastIndexOf('!'));
    // Fall back to comma or newline
    const softIdx = Math.max(slice.lastIndexOf(','), slice.lastIndexOf('\n'));
    // Last resort: word boundary
    const spaceIdx = slice.lastIndexOf(' ');

    if (periodIdx > MAX_SLIDE_CHARS * 0.5) breakAt = periodIdx + 1;
    else if (softIdx > MAX_SLIDE_CHARS * 0.5) breakAt = softIdx + 1;
    else if (spaceIdx > MAX_SLIDE_CHARS * 0.5) breakAt = spaceIdx;

    slides.push({ type: 'content', title: isFirst ? title : `${title} (המשך)`, content: remaining.slice(0, breakAt).trim() });
    remaining = remaining.slice(breakAt).trim();
    isFirst = false;
  }

  return slides;
}

// ─── Parse report text into slides (no LLM) ──────────────
// Report format from buildReport():
//   PromptTitle\n──────────\n\nSubSection1\ncontent...\n\nSubSection2\ncontent...
//
// Strategy: split the answer of each prompt into sub-sections.
// A sub-section heading is a short line (≤60 chars, no trailing period) that
// appears after an empty line (or at the start) and is followed by content.
function parseReportToSlides(reportText, personName) {
  const slides = [];

  // Title slide
  slides.push({ type: 'title', title: 'אבחון גרפולוגי', subtitle: 'מכון בינת הלב', personName: personName || null });

  // Split into prompt blocks (separated by 3+ newlines)
  const promptBlocks = reportText.split(/\n{3,}/);

  for (const block of promptBlocks) {
    const lines = block.trim().split('\n');
    if (lines.length < 1) continue;

    // Extract prompt block title for chapter slide
    let start = 0;
    let chapterTitle = null;
    if (lines[0] && !/^[─\-]+$/.test(lines[0].trim())) start = 0;
    if (lines[1] && /^[─\-─]+$/.test(lines[1].trim())) {
      start = 2;
      chapterTitle = lines[0].trim().replace(/^#+\s*/, '');
    } else if (/^[─\-─]+$/.test(lines[0].trim())) {
      start = 1;
    }

    if (chapterTitle) {
      slides.push({ type: 'chapter', title: chapterTitle });
    }

    const answerLines = lines.slice(start);
    if (answerLines.length === 0) continue;

    // Parse sub-sections within the answer:
    // A line is a sub-heading if it's short, not empty, and preceded by empty line (or is first)
    const subSections = [];
    let currentTitle = '';
    let currentContent = [];
    let prevWasEmpty = true; // treat start as after empty line

    for (const line of answerLines) {
      const trimmed = line.trim();

      if (trimmed === '') {
        if (currentContent.length > 0) currentContent.push('');
        prevWasEmpty = true;
        continue;
      }

      const isHeading = prevWasEmpty
        && trimmed.length <= 60
        && trimmed.length >= 2
        && !trimmed.endsWith('.')
        && !trimmed.endsWith(',');

      if (isHeading && currentContent.join('').trim().length > 0) {
        // Save current sub-section
        subSections.push({ title: currentTitle, content: currentContent.join('\n').trim() });
        currentTitle = trimmed.replace(/^#+\s*/, '');
        currentContent = [];
      } else if (isHeading && currentContent.join('').trim().length === 0) {
        // Start of first sub-section
        currentTitle = trimmed.replace(/^#+\s*/, '');
        currentContent = [];
      } else {
        currentContent.push(line);
      }

      prevWasEmpty = false;
    }

    // Flush last sub-section
    if (currentContent.join('').trim().length > 0) {
      subSections.push({ title: currentTitle, content: currentContent.join('\n').trim() });
    }

    for (const sub of subSections) {
      if (!sub.content) continue;
      slides.push(...splitIntoSlides(sub.title, sub.content));
    }
  }

  return slides;
}

// ─── Main export ─────────────────────────────────────────
function generatePresentation(reportText, personName) {
  const slides = parseReportToSlides(reportText, personName);
  return buildPresentationHTML(slides);
}

async function renderPresentationPdf(htmlContent, jobId) {
  const { execFile } = require('child_process');
  const os = require('os');
  const path = require('path');
  const fs = require('fs');

  const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  const htmlFile = path.join(os.tmpdir(), `pres_${jobId}.html`);
  const pdfFile  = path.join(os.tmpdir(), `pres_${jobId}.pdf`);
  const fileUrl  = 'file:///' + htmlFile.split('\\').join('/');

  fs.writeFileSync(htmlFile, htmlContent, 'utf8');

  try {
    await new Promise((resolve, reject) => {
      execFile(chromePath, [
        '--headless=new',
        '--no-sandbox',
        '--disable-gpu',
        `--print-to-pdf=${pdfFile}`,
        '--print-to-pdf-no-header',
        '--no-pdf-header-footer',
        '--paper-width=13.333',   // 1280px ÷ 96dpi
        '--paper-height=7.5',     // 720px ÷ 96dpi
        '--margin-top=0',
        '--margin-bottom=0',
        '--margin-left=0',
        '--margin-right=0',
        '--run-all-compositor-stages-before-draw',
        '--virtual-time-budget=5000',
        fileUrl,
      ], { timeout: 30000 }, (err) => {
        if (err) reject(err); else resolve();
      });
    });

    return fs.readFileSync(pdfFile);
  } finally {
    try { fs.unlinkSync(htmlFile); } catch (_) {}
    try { fs.unlinkSync(pdfFile);  } catch (_) {}
  }
}

// ─── Book HTML Generation ─────────────────────────────────

function parseReportToBookSections(reportText) {
  const chapters = [];
  const promptBlocks = reportText.split(/\n{3,}/);

  for (const block of promptBlocks) {
    const lines = block.trim().split('\n');
    if (lines.length < 1) continue;

    let start = 0;
    let chapterTitle = null;

    if (lines[1] && /^[─\-]+$/.test(lines[1].trim())) {
      chapterTitle = lines[0].trim().replace(/^#+\s*/, '');
      start = 2;
    } else if (/^[─\-]+$/.test(lines[0]?.trim())) {
      start = 1;
    }

    const answerLines = lines.slice(start);
    const subsections = [];
    let currentTitle = '';
    let currentContent = [];
    let prevWasEmpty = true;

    for (const line of answerLines) {
      const trimmed = line.trim();
      if (trimmed === '') {
        if (currentContent.length > 0) currentContent.push('');
        prevWasEmpty = true;
        continue;
      }
      const isHeading = prevWasEmpty
        && trimmed.length <= 60
        && trimmed.length >= 2
        && !trimmed.endsWith('.')
        && !trimmed.endsWith(',');

      if (isHeading && currentContent.join('').trim().length > 0) {
        subsections.push({ title: currentTitle, content: currentContent.join('\n').trim() });
        currentTitle = trimmed.replace(/^#+\s*/, '');
        currentContent = [];
      } else if (isHeading && currentContent.join('').trim().length === 0) {
        currentTitle = trimmed.replace(/^#+\s*/, '');
        currentContent = [];
      } else {
        currentContent.push(line);
      }
      prevWasEmpty = false;
    }

    if (currentContent.join('').trim().length > 0) {
      subsections.push({ title: currentTitle, content: currentContent.join('\n').trim() });
    }
    if (chapterTitle || subsections.length > 0) {
      chapters.push({ chapterTitle: chapterTitle || '', subsections });
    }
  }

  return chapters;
}

// ── Book page: 170×240mm (standard Israeli ספר עיון)
// ── Margins: 38mm top, 28mm outer, 44mm bottom (footer room), 32mm inner
// ── Text area: 110mm wide × 158mm tall
// ── Typography: Frank Rühl Libre 13pt, line-height 1.6
// ── Enhancements (each clearly marked — easy to remove):
//    [E1] Running footer: chapter name + page number
//    [E2] End-of-chapter ornament (fleuron ❦)
//    [E3] Section break divider (· · ·)

// גרסאות שוליים לספר 125×190מ"מ
// גרסה 1 (מקורי לפי הבריף): פנימי 18 / חיצוני 14 / עליון 16 / תחתון 20
// גרסה 2 (סטנדרט מתוקן): חיצוני > פנימי, תחתון > עליון — כנורמה הטיפוגרפית
// גרסה 3 (קאנון Tschichold): יחס 2:3:4:6 — הזהב של עיצוב ספרים קלאסי
function bookPageMarginCSS(variant) {
  // CSS שוליים: :right = עמוד אי-זוגי (ימין פיזי) → שדרה בשמאל → margin-left = פנימי
  if (variant === '3') {
    // Tschichold: פנימי=14 / עליון=21 / חיצוני=25 / תחתון=38 (יחס 2:3:4:6 מותאם)
    return `
    @page { size: 125mm 190mm; }
    @page :right { margin: 21mm 25mm 38mm 14mm; } /* top / outer-right / bottom / gutter-left */
    @page :left  { margin: 21mm 14mm 38mm 25mm; } /* top / gutter-right / bottom / outer-left */
    @page :first { margin: 25mm 20mm 25mm 20mm; }`;
  }
  if (variant === '2') {
    // סטנדרט מקצועי: חיצוני גדול מפנימי, תחתון גדול מעליון
    return `
    @page { size: 125mm 190mm; }
    @page :right { margin: 18mm 22mm 30mm 15mm; } /* top / outer-right / bottom / gutter-left */
    @page :left  { margin: 18mm 15mm 30mm 22mm; } /* top / gutter-right / bottom / outer-left */
    @page :first { margin: 22mm 18mm 22mm 18mm; }`;
  }
  // גרסה 4 — שוליים מאוזנים לספר כיס 125×190 + עמודי ציטוט
  // בלוק טקסט: 91×146mm | פנימי 20mm לכריכה, תחתון 25mm, חיצוני 14mm
  if (variant === '4') {
    return `
    @page { size: 125mm 190mm; }
    @page :right { margin: 19mm 14mm 25mm 20mm; } /* top / outer-right / bottom / gutter-left */
    @page :left  { margin: 19mm 20mm 25mm 14mm; } /* top / gutter-right / bottom / outer-left */
    @page :first { margin: 22mm 17mm 22mm 17mm; }`;
  }
  // גרסה 5 — עיצוב מקצועי מחדש: בלוק טקסט 91×146mm, פנימי 20 לכריכה
  if (variant === '5') {
    return `
    @page { size: 125mm 190mm; }
    @page :right { margin: 19mm 14mm 25mm 20mm; } /* top / outer-right / bottom / gutter-left */
    @page :left  { margin: 19mm 20mm 25mm 14mm; } /* top / gutter-right / bottom / outer-left */
    @page :first { margin: 22mm 17mm 22mm 17mm; }`;
  }
  // גרסה 6 — שחור על לבן
  if (variant === '6') {
    return `
    @page { size: 125mm 190mm; }
    @page :right { margin: 18mm 15mm 24mm 18mm; }
    @page :left  { margin: 18mm 18mm 24mm 15mm; }
    @page :first { margin: 20mm 16mm 20mm 16mm; }`;
  }
  // גרסה 1 (ברירת מחדל — לפי הבריף המקורי)
  return `
    @page { size: 125mm 190mm; }
    @page :right { margin: 16mm 14mm 20mm 18mm; }
    @page :left  { margin: 16mm 18mm 20mm 14mm; }
    @page :first { margin: 20mm 16mm 20mm 16mm; }`;
}

function bookCSS(variant) {

  // ══════════════════════════════════════════════════════════════════════
  // גרסה 6 — "שחור על לבן" (Black on White)
  // ──────────────────────────────────────────────────────────────────────
  // פילוסופיה: הטיפוגרפיה עצמה היא האיור. ללא צבע.
  // מספר פרק ענק ובהיר (#EBEBEB) כווטרמרק מאחורי הכותרת.
  // ✒ (U+2712, Black Nib) — האיור היחיד, מתאים לגרפולוגיה.
  // קו דק 1px כמפריד — ושום דבר אחר.
  //
  // גופנים:
  //   גוף:     Noto Serif Hebrew 400 — ניטרלי, נקי, מודרני-קלאסי
  //   כותרות:  Frank Ruhl Libre 900 — ניגוד קווים עמוק, סמכותי
  //
  // סולם:
  //   גוף:     12pt / 18pt
  //   H2:      24pt / 1.1 Frank Ruhl Libre 900
  //   H3:      13pt / 1.3 Frank Ruhl Libre 700
  //   ווטרמרק: 68pt Frank Ruhl Libre 900, #EBEBEB
  //   תחתית:   8pt Noto Serif Hebrew, #888888
  //
  // צבעים: #0D0D0D (גוף), #EBEBEB (ווטרמרק), #888888 (תחתית) — ותו לא
  // ══════════════════════════════════════════════════════════════════════
  if (variant === '6') {
    return `
    *, *::before, *::after { box-sizing: border-box; }

    html, body {
      margin: 0; padding: 0; background: #ffffff;
      font-family: 'Noto Serif Hebrew', Georgia, serif;
      direction: rtl; color: #0D0D0D;
    }

    .book-body { width: 91mm; margin: 0 auto; padding: 20mm 0 26mm; }

    /* ── עמוד כותרת ── */
    .book-title-page {
      min-height: 146mm;
      display: flex; flex-direction: column;
      justify-content: space-between;
      padding: 48mm 0 16mm;
      page-break-after: always; break-after: page;
    }
    .title-inner {
      display: flex; flex-direction: column;
      align-items: flex-end;
      gap: 6mm;
    }
    /* קו שחור דק — הדבר היחיד שמפריד בין שם המוסד לכותרת */
    .title-rule {
      width: 100%; height: 1px;
      background: #0D0D0D;
      align-self: stretch;
    }
    h1.main-title {
      font-family: 'Frank Ruhl Libre', Georgia, serif;
      font-size: 30pt; font-weight: 900; line-height: 1.1;
      margin: 0; color: #0D0D0D;
      text-align: right;
    }
    .title-person {
      font-family: 'Noto Serif Hebrew', Georgia, serif;
      font-size: 15pt; font-weight: 400; color: #0D0D0D;
      text-align: right;
    }
    .title-extra {
      font-family: 'Noto Serif Hebrew', Georgia, serif;
      font-size: 11pt; font-weight: 300; color: #0D0D0D;
      text-align: right;
    }
    .title-institute {
      font-family: 'Noto Serif Hebrew', Georgia, serif;
      font-size: 9pt; font-weight: 400; color: #888888;
      text-align: right;
    }
    .title-date {
      font-family: 'Noto Serif Hebrew', Georgia, serif;
      font-size: 8pt; color: #888888;
      text-align: right; align-self: flex-end;
    }

    /* ── פרק: ווטרמרק מספר + ✒ + כותרת ── */
    .book-chapter { page-break-before: always; break-before: page; }
    .chapter-heading {
      text-align: right;
      margin-top: 36mm;
      margin-bottom: 10mm;
      position: relative;
    }
    /* מספר פרק ענק ובהיר — ווטרמרק */
    .chapter-number {
      font-family: 'Frank Ruhl Libre', Georgia, serif;
      font-size: 68pt; font-weight: 900; line-height: 0.85;
      color: #EBEBEB;
      margin-bottom: -38pt; /* pull title up over watermark */
      display: block; text-align: right;
      page-break-after: avoid; break-after: avoid;
    }
    h2.chapter-title {
      font-family: 'Frank Ruhl Libre', Georgia, serif;
      font-size: 22pt; font-weight: 900; line-height: 1.15;
      margin: 0; color: #0D0D0D;
      text-align: right;
      string-set: chapter-name content();
    }
    .chapter-rule { display: none; }
    .chapter-heading + .book-section { margin-top: 10mm; }

    /* סוף פרק: ✒ ממורכז */
    .book-chapter::after {
      content: '\u2712';
      display: block; text-align: center;
      font-size: 10pt; color: #888888;
      margin-top: 14mm;
      page-break-before: avoid; break-before: avoid;
    }

    /* ── קטע ── */
    .book-section { margin-bottom: 0; }
    h3.section-title {
      font-family: 'Frank Ruhl Libre', Georgia, serif;
      font-size: 13pt; font-weight: 700; color: #0D0D0D;
      margin: 11mm 0 3mm 0;
      text-align: right; line-height: 1.3;
      page-break-after: avoid; break-after: avoid;
    }
    h3.section-title + p { page-break-before: avoid; break-before: avoid; }

    /* מפריד בין קטעים: קו דק מרכזי */
    .book-section + .book-section::before {
      content: '';
      display: block; width: 28mm; height: 1px;
      background: #0D0D0D;
      margin: 9mm auto 7mm;
      page-break-after: avoid; break-after: avoid;
      page-break-before: avoid; break-before: avoid;
    }

    /* ── גוף טקסט — Noto Serif Hebrew 12pt/18pt ── */
    p {
      font-family: 'Noto Serif Hebrew', Georgia, serif;
      font-size: 12pt; line-height: 18pt; color: #0D0D0D;
      text-align: justify; text-align-last: right;
      text-justify: inter-word;
      hyphens: none; -webkit-hyphens: none;
      text-indent: 1.5em; margin: 0;
      orphans: 3; widows: 3;
      overflow-wrap: break-word;
    }
    p.first-para { text-indent: 0; }

    ${bookPageMarginCSS('6')}

    /* ── כותרת תחתונה: Noto Serif 8pt אפור ── */
    h2.chapter-title { string-set: chapter-name content(); }
    @page {
      @bottom-right {
        content: string(chapter-name);
        font-family: 'Noto Serif Hebrew', Georgia, serif;
        font-size: 8pt; color: #888888;
        vertical-align: bottom; padding-bottom: 10mm;
        direction: rtl; text-align: right;
      }
      @bottom-center {
        content: counter(page);
        font-family: 'Noto Serif Hebrew', Georgia, serif;
        font-size: 9pt; color: #888888;
        vertical-align: bottom; padding-bottom: 10mm;
      }
    }

    /* ── עמוד ציטוט: מינימליסטי, קו שחור בלבד ── */
    .quote-page {
      page-break-before: always; break-before: page;
      page-break-after: always; break-after: page;
      min-height: 140mm;
      display: flex; flex-direction: column;
      justify-content: center; align-items: flex-end;
      padding: 0;
    }
    .quote-ornament { display: none; }
    .quote-text {
      font-family: 'Noto Serif Hebrew', Georgia, serif;
      font-size: 13pt; font-weight: 400;
      line-height: 1.95; color: #0D0D0D;
      margin: 0 0 8mm 0; text-indent: 0; text-align: right;
      border-right: 2px solid #0D0D0D;
      padding-right: 5mm;
      max-width: 82mm;
    }
    .quote-rule { display: none; }
    .quote-source {
      font-family: 'Noto Serif Hebrew', Georgia, serif;
      font-size: 8.5pt; font-weight: 400;
      color: #888888; text-align: right;
    }

    @media print {
      html, body { background: white; }
      .book-body { width: auto; margin: 0; padding: 0; }
    }`;
  }

  // ── גרסה 5: עיצוב מחדש לחלוטין — Secular One + Noto Serif Hebrew, פלטה חמה ──
  // פילוסופיה שונה: כותרות ימין (לא מרכז), רווח בין פסקאות (לא הזחה),
  // מפריד CSS (לא סמלים), צבע ענבר חם במקום navy קר
  if (variant === '5') {
    return `
    *, *::before, *::after { box-sizing: border-box; }

    html, body {
      margin: 0; padding: 0; background: #ffffff;
      font-family: 'Noto Serif Hebrew', Georgia, serif;
      direction: rtl; color: #1C1208;
    }

    .book-body { width: 91mm; margin: 0 auto; padding: 20mm 0 30mm; }

    /* ── עמוד כותרת — כותרת ימין, מוסד בתחתית ── */
    .book-title-page {
      min-height: 158mm;
      display: flex; flex-direction: column;
      justify-content: space-between;
      padding: 52mm 0 18mm;
      page-break-after: always; break-after: page;
    }
    .title-inner {
      display: flex; flex-direction: column;
      align-items: flex-end; /* flush right — טבעי לעברית */
      gap: 6mm;
    }
    .title-rule {
      width: 22mm; height: 3px;
      background: #7C5A2A; /* ענבר חם */
      align-self: flex-end;
    }
    h1.main-title {
      font-family: 'Secular One', sans-serif;
      font-size: 30pt; font-weight: 400; line-height: 1.1;
      margin: 0; color: #1C1208; letter-spacing: 0;
      text-align: right;
    }
    .title-person {
      font-family: 'Noto Serif Hebrew', Georgia, serif;
      font-size: 14pt; font-weight: 400; color: #7C5A2A;
      text-align: right;
    }
    .title-extra {
      font-family: 'Noto Serif Hebrew', Georgia, serif;
      font-size: 11pt; font-weight: 300; color: #5A4020;
      text-align: right;
    }
    .title-institute {
      font-family: 'Noto Serif Hebrew', Georgia, serif;
      font-size: 9pt; font-weight: 400; color: #7A6A50;
      text-align: right;
      align-self: flex-end;
    }
    .title-date {
      font-family: 'Noto Serif Hebrew', Georgia, serif;
      font-size: 8.5pt; color: #9A8060;
      text-align: right; align-self: flex-end;
      margin-top: auto; /* דוחף תאריך לתחתית */
    }

    /* ── פרק: כותרת ימין, קו ענבר מעל ── */
    .book-chapter { page-break-before: always; break-before: page; }
    .chapter-heading {
      text-align: right;
      padding-top: 40mm; padding-bottom: 0; margin-bottom: 10mm;
      border-top: 3px solid #7C5A2A;
      padding-top: 5mm; /* פנימי מעל הקו */
      margin-top: 40mm; /* sink — רחוק מהגבול העליון */
    }
    .chapter-number {
      font-family: 'Secular One', sans-serif;
      font-size: 9pt; font-weight: 400;
      letter-spacing: 0; color: #7C5A2A;
      margin-bottom: 3mm; display: block;
      text-align: right;
    }
    h2.chapter-title {
      font-family: 'Secular One', sans-serif;
      font-size: 20pt; font-weight: 400; line-height: 1.2;
      margin: 0; color: #1C1208; letter-spacing: 0;
      text-align: right;
      string-set: chapter-name content();
    }
    .chapter-rule { display: none; }
    .chapter-heading + .book-section { margin-top: 8mm; }

    /* סוף פרק — קו דק, לא סמל ── */
    .book-chapter::after {
      content: '';
      display: block;
      width: 20mm;
      height: 1px;
      background: #C8A870;
      margin: 14mm 0 0 auto; /* flush right */
      page-break-before: avoid; break-before: avoid;
    }

    /* ── קטע ── */
    .book-section { margin-bottom: 0; }
    h3.section-title {
      font-family: 'Secular One', sans-serif;
      font-size: 12pt; font-weight: 400; color: #5A3A10;
      margin: 10mm 0 3mm 0;
      text-align: right; letter-spacing: 0; line-height: 1.3;
      page-break-after: avoid; break-after: avoid;
    }
    h3.section-title + p {
      page-break-before: avoid; break-before: avoid;
    }

    /* מפריד בין קטעים — שלושה כוכביות בענבר */
    .book-section + .book-section::before {
      content: '\u2736  \u2736  \u2736';
      display: block; text-align: center;
      font-size: 8pt; color: #C8A870;
      margin: 9mm 0 7mm;
      letter-spacing: 0.3em;
      page-break-after: avoid; break-after: avoid;
      page-break-before: avoid; break-before: avoid;
    }

    /* ── גוף טקסט — Noto Serif Hebrew 11.5pt/17pt, רווח בין פסקאות ── */
    p {
      font-size: 11.5pt; line-height: 17.5pt; color: #1C1208;
      text-align: justify; text-align-last: right;
      text-justify: inter-word;
      word-spacing: 0.02em;
      hyphens: none; -webkit-hyphens: none;
      text-indent: 0;
      margin: 0 0 3.5mm 0; /* רווח בין פסקאות — לא הזחה */
      orphans: 3; widows: 3;
      overflow-wrap: break-word;
    }
    p.first-para { margin-top: 0; }
    /* בטל ריווח בפסקה האחרונה של כל קטע */
    .book-section p:last-child { margin-bottom: 0; }

    /* ── שוליים PDF ── */
    ${bookPageMarginCSS('5')}

    /* ── כותרת תחתונה רצה ── */
    @page {
      @bottom-right {
        content: string(chapter-name);
        font-family: 'Noto Serif Hebrew', Georgia, serif;
        font-size: 8pt; color: #9A8060;
        vertical-align: bottom; padding-bottom: 10mm;
        direction: rtl; text-align: right;
      }
      @bottom-center {
        content: counter(page);
        font-family: 'Noto Serif Hebrew', Georgia, serif;
        font-size: 9pt; color: #9A8060;
        vertical-align: bottom; padding-bottom: 10mm;
      }
    }

    /* ── עמוד ציטוט — מינימליסטי, ימין ── */
    .quote-page {
      page-break-before: always; break-before: page;
      page-break-after: always; break-after: page;
      min-height: 150mm;
      display: flex; flex-direction: column;
      justify-content: center; align-items: flex-end;
      padding: 0 0 0 8mm;
    }
    .quote-ornament { display: none; } /* ללא סמל — רק קו */
    .quote-text {
      font-family: 'Noto Serif Hebrew', Georgia, serif;
      font-size: 13pt; font-weight: 300;
      font-style: normal; /* לא italic — עברית לא נוטה */
      line-height: 1.9; color: #2A1C08;
      margin: 0 0 7mm 0; text-indent: 0; text-align: right;
      border-right: 3px solid #C8A870;
      padding-right: 5mm;
    }
    .quote-rule { display: none; } /* הקו הימני של quote-text מחליף את זה */
    .quote-source {
      font-family: 'Secular One', sans-serif;
      font-size: 8.5pt; font-weight: 400;
      color: #7C5A2A; letter-spacing: 0;
      text-align: right; align-self: flex-end;
    }

    @media print {
      html, body { background: white; }
      .book-body { width: auto; margin: 0; padding: 0; }
    }`;
  }

  return `
    *, *::before, *::after { box-sizing: border-box; }

    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      font-family: 'Frank R\u00fchl Libre', Georgia, 'Times New Roman', serif;
      direction: rtl;
      color: #111111;
    }

    /* ── Browser preview: centered flowing text ── */
    .book-body {
      width: 110mm;
      margin: 0 auto;
      padding: 20mm 0 30mm;
    }

    /* ── Title page ── */
    .book-title-page {
      min-height: 158mm;
      display: flex;
      flex-direction: column;
      justify-content: center;
      align-items: center;
      text-align: center;
      padding-bottom: 30mm;
      page-break-after: always;
      break-after: page;
    }

    .title-inner {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 9mm;
    }

    .title-rule {
      width: 44px;
      height: 1px;
      background: #111111;
    }

    h1.main-title {
      font-size: 26pt;
      font-weight: 900;
      line-height: 1.2;
      margin: 0;
      color: #111111;
    }

    .title-person {
      font-size: 17pt;
      font-weight: 500;
      color: #111111;
    }

    .title-extra {
      font-size: 12pt;
      color: #444444;
    }

    .title-institute {
      font-size: 12pt;
      color: #444444;
      letter-spacing: 0.04em;
    }

    .title-date {
      font-size: 10pt;
      color: #666666;
    }

    /* ── Chapter: always starts on a new page ── */
    .book-chapter {
      page-break-before: always;
      break-before: page;
    }

    .chapter-heading {
      text-align: center;
      padding-top: 28mm;
      padding-bottom: 0;
      margin-bottom: 16mm;
    }

    /* "פרק N" — small, light, spaced: a subordinate label */
    .chapter-number {
      font-size: 8.5pt;
      font-weight: 300;
      letter-spacing: 0.18em;
      color: #999999;
      margin-bottom: 5mm;
    }

    /* כותרת פרק — Heebo 700 26pt #26345A לפי הבריף */
    h2.chapter-title {
      font-family: 'Heebo', sans-serif;
      font-size: 26pt;
      font-weight: 700;
      line-height: 1.2;
      margin: 0;
      color: #26345A;
      letter-spacing: 0;
    }

    .chapter-rule { display: none; }

    /* ── Section ── */
    .book-section {
      margin-bottom: 0;
    }

    /* כותרת קטע — Heebo 500 15pt #3A4E7A, margin 26pt/6pt לפי הבריף */
    h3.section-title {
      font-family: 'Heebo', sans-serif;
      font-size: 15pt;
      font-weight: 500;
      color: #3A4E7A;
      margin: 26pt 0 6pt 0;
      text-align: right;
      letter-spacing: 0;
      line-height: 1.3;
      page-break-after: avoid;
      break-after: avoid;
    }

    /* ── Body text (Frank Ruhl Libre 12pt / 18pt) ── */
    p {
      font-size: 12pt;
      line-height: 18pt;
      color: #111111;
      text-align: justify;
      text-align-last: right;
      hyphens: auto;
      -webkit-hyphens: auto;
      text-indent: 1.5em;
      margin: 0;
      orphans: 2;
      widows: 2;
    }

    p.first-para {
      text-indent: 0;
    }

    /* ── PDF page size & margins (variant-based) ── */
    ${bookPageMarginCSS(variant)}

    /* ════════════════════════════════════════════
       [E1] ENHANCEMENT: Running footer
            chapter name (right) + page number (center)
            Uses string-set/string() for running header text
            To remove: delete this entire block
       ════════════════════════════════════════════ */

    /* Hidden span — kept in DOM to feed position:running() in some engines */
    .running-chapter-title {
      position: running(chapter-title);
      display: none;
      font-family: 'Frank Rühl Libre', Georgia, serif;
      font-size: 9pt;
      color: #555555;
      direction: rtl;
    }

    /* string-set approach for broader Chrome headless support */
    h2.chapter-title {
      string-set: chapter-name content();
    }

    @page {
      @bottom-right {
        content: string(chapter-name);
        font-family: 'Frank Rühl Libre', Georgia, serif;
        font-size: 9pt;
        color: #555555;
        vertical-align: bottom;
        padding-bottom: 10mm;
        direction: rtl;
        text-align: right;
      }
      @bottom-center {
        content: '— ' counter(page) ' —';
        font-family: 'Frank Rühl Libre', Georgia, serif;
        font-size: 10pt;
        color: #555555;
        vertical-align: bottom;
        padding-bottom: 10mm;
      }
    }
    /* ════════════════ END [E1] ════════════════ */

    /* ════════════════════════════════════════════
       [E2] ENHANCEMENT: End-of-chapter ornament
            fleuron ❦ after each chapter's last paragraph
            To remove: delete this entire block
       ════════════════════════════════════════════ */
    .book-chapter::after {
      content: '\u2766';
      display: block;
      text-align: center;
      font-size: 18pt;
      color: #bbbbbb;
      margin-top: 14mm;
      page-break-before: avoid;
      break-before: avoid;
    }
    /* ════════════════ END [E2] ════════════════ */

    /* ════════════════════════════════════════════
       [E3] ENHANCEMENT: Section break divider
            ⁂ asterism between sections within a chapter
            To remove: delete this entire block
       ════════════════════════════════════════════ */
    .book-section + .book-section::before {
      content: '\u2042';
      display: block;
      text-align: center;
      font-size: 20pt;
      color: #444444;
      margin: 14mm 0 12mm;
      page-break-after: avoid;
      break-after: avoid;
    }
    /* ════════════════ END [E3] ════════════════ */



    /* ════════════════════════════════════════════
       [E7] ENHANCEMENT: Additional visual richness
            - Widened elegant chapter rule
            - Prominent section subtitles
            To remove: delete this entire block
       ════════════════════════════════════════════ */

    /* Section title — medium weight, clear but not aggressive */
    h3.section-title {
      font-size: 14pt;
      font-weight: 500;
      color: #222222;
      text-align: right;
      margin: 13mm 0 5mm 0;
      letter-spacing: 0.02em;
      line-height: 1.4;
      page-break-after: avoid;
      break-after: avoid;
    }

    /* Slightly larger spacing after chapter heading before content */
    .chapter-heading + .book-section {
      margin-top: 6mm;
    }
    /* ════════════════ END [E7] ════════════════ */

    /* ── עמוד ציטוט (גרסה 4) ── */
    .quote-page {
      page-break-before: always;
      break-before: page;
      page-break-after: always;
      break-after: page;
      min-height: 150mm;
      display: flex;
      flex-direction: column;
      justify-content: center;
      align-items: center;
      text-align: center;
      padding: 0 8mm;
    }

    .quote-ornament {
      font-size: 22pt;
      color: #c0b090;
      margin-bottom: 10mm;
      line-height: 1;
    }

    .quote-text {
      font-family: 'Frank Ruhl Libre', Georgia, serif;
      font-size: 16pt;
      font-weight: 300;
      font-style: italic;
      line-height: 1.9;
      color: #222222;
      margin: 0 0 8mm 0;
      text-indent: 0;
      text-align: center;
      max-width: 88mm;
    }

    .quote-rule {
      width: 30mm;
      height: 1px;
      background: #bbbbbb;
      margin: 0 auto 6mm;
    }

    .quote-source {
      font-family: 'Heebo', sans-serif;
      font-size: 10pt;
      font-weight: 400;
      font-style: normal;
      color: #888888;
      letter-spacing: 0.04em;
    }

    @media print {
      html, body { background: white; }
      .book-body {
        width: auto;
        margin: 0;
        padding: 0;
      }
    }`;
}

// ── ציטוטי אינשטיין לעמודי ההשראה ──
const EINSTEIN_QUOTES = [
  { text: 'דמיון חשוב מהידע. ידע מוגבל, אך דמיון מקיף את העולם כולו.', source: 'אלברט אינשטיין' },
  { text: 'החיים הן כמו רכיבה על אופניים — כדי לשמור על האיזון, עליך להמשיך ולנוע.', source: 'אלברט אינשטיין' },
  { text: 'כולם גאונים. אבל אם תשפוט דג על יכולתו לטפס על עץ, הוא יחיה כל חייו בתחושה שהוא טיפש.', source: 'אלברט אינשטיין' },
  { text: 'השגעון הוא לעשות את אותו דבר שוב ושוב ולצפות לתוצאות שונות.', source: 'אלברט אינשטיין' },
  { text: 'הדרך הקלה ביותר לחיות חיים מאושרים היא להיות קשור לאנשים ולא לדברים.', source: 'אלברט אינשטיין' },
  { text: 'השכל אינטואיטיבי הוא מתנה קדושה, והשכל הרציונלי הוא משרת נאמן. יצרנו חברה שמכבדת את המשרת ושכחה את המתנה.', source: 'אלברט אינשטיין' },
  { text: 'אם אתה לא יכול להסביר זאת בפשטות, אתה לא מבין זאת מספיק טוב.', source: 'אלברט אינשטיין' },
  { text: 'שאל לא על מה שמדינתך יכולה לעשות בשבילך, שאל על מה אתה יכול לעשות בשביל עצמך.', source: 'אלברט אינשטיין' },
  { text: 'ערך של אדם אינו נמדד במה שהוא מקבל, אלא במה שהוא נותן.', source: 'אלברט אינשטיין' },
  { text: 'ניסיון היא הידע היחיד. כל השאר הוא פרשנות.', source: 'אלברט אינשטיין' },
  { text: 'ממה שיש לו אמת, אפשר לגלות יופי. ממה שיש בו יופי, אפשר לגלות טוב.', source: 'אלברט אינשטיין' },
  { text: 'כאשר אתה מפסיק לשאול שאלות, אתה מפסיק לחיות.', source: 'אלברט אינשטיין' },
  { text: 'האנרגיה של יקום היא אינסופית, כמו גם הסקרנות האנושית.', source: 'אלברט אינשטיין' },
  { text: 'בתוך כל קושי טמונה הזדמנות.', source: 'אלברט אינשטיין' },
];

function buildQuotePage(index) {
  const q = EINSTEIN_QUOTES[index % EINSTEIN_QUOTES.length];
  return `<div class="quote-page">
  <div class="quote-ornament">❦</div>
  <p class="quote-text">${escapeHtml(q.text)}</p>
  <div class="quote-rule"></div>
  <p class="quote-source">— ${escapeHtml(q.source)}</p>
</div>`;
}

function buildBookHTMLDoc(contentHtml, variant) {
  // Font URLs per variant:
  //   6 → Frank Ruhl Libre (body) + Secular One (display) — Intimate Wisdom foundation
  //   5 → Secular One + Noto Serif Hebrew
  //   1-4 → Frank Ruhl Libre + Heebo
  const fontsUrl = variant === '6'
    ? 'https://fonts.googleapis.com/css2?family=Noto+Serif+Hebrew:wght@300;400;700&family=Frank+Ruhl+Libre:wght@700;900&display=swap'
    : variant === '5'
      ? 'https://fonts.googleapis.com/css2?family=Secular+One&family=Noto+Serif+Hebrew:wght@300;400;500;700&display=swap'
      : 'https://fonts.googleapis.com/css2?family=Frank+Ruhl+Libre:wght@300;400;500;700;900&family=Heebo:wght@400;500;700&display=swap';
  return `<!DOCTYPE html>
<html lang="he" dir="rtl">
<head>
  <meta charset="UTF-8">
  <link href="${fontsUrl}" rel="stylesheet">
  <style>${bookCSS(variant)}
  </style>
</head>
<body>
<div class="book-body">
${contentHtml}
</div>
</body>
</html>`;
}

function buildBookChaptersHtml(chapters, withQuotes) {
  return chapters.map((chapter, index) => {
    const headingHtml = chapter.chapterTitle ? `
  <div class="chapter-heading">
    <div class="chapter-number">פרק ${index + 1}</div>
    <h2 class="chapter-title">${escapeHtml(chapter.chapterTitle)}</h2>
  </div>` : '';

    const subsectionsHtml = chapter.subsections.map(sub => {
      const titleHtml = sub.title
        ? `<h3 class="section-title">${escapeHtml(sub.title)}</h3>`
        : '';
      const paragraphs = sub.content.split(/\n{2,}/)
        .map(p => p.replace(/\n/g, ' ').trim())
        .filter(p => p.length > 0);
      const paragraphsHtml = paragraphs
        .map((p, i) => `<p${i === 0 ? ' class="first-para"' : ''}>${escapeHtml(p)}</p>`)
        .join('\n');
      return `<div class="book-section">\n      ${titleHtml}\n      ${paragraphsHtml}\n    </div>`;
    }).join('\n');

    const quoteHtml = withQuotes ? buildQuotePage(index) : '';
    return `<div class="book-chapter">
  ${headingHtml}
  ${subsectionsHtml}
</div>${quoteHtml}`;
  }).join('\n');
}

function generateBookHtml(reportText, personName) {
  const chapters = parseReportToBookSections(reportText);
  const dateStr = new Date().toLocaleDateString('he-IL', { year: 'numeric', month: 'long', day: 'numeric' });
  const personHtml = personName ? `<div class="title-person">${escapeHtml(personName)}</div>` : '';

  const titlePage = `<div class="book-title-page">
  <div class="title-inner">
    <div class="title-institute">מכון בינת הלב</div>
    <div class="title-rule"></div>
    <h1 class="main-title">ניתוח גרפולוגי</h1>
    <div class="title-rule"></div>
    ${personHtml}
    <div class="title-date">${dateStr}</div>
  </div>
</div>`;

  return buildBookHTMLDoc(titlePage + '\n' + buildBookChaptersHtml(chapters));
}

// Generate book HTML directly from parsed docx elements (for Word → Book pipeline)

function generateBookHtmlFromElements(elements, personName, variant) {
  const chapters = [];
  let currentChapter = null;
  let titleBlock = null;

  for (const el of elements) {
    if (el.type === 'titleBlock') {
      titleBlock = el;
    } else if (el.type === 'chapter') {
      if (currentChapter) chapters.push(currentChapter);
      currentChapter = { chapterTitle: el.title, subsections: [] };
    } else if (el.type === 'section') {
      if (!currentChapter) currentChapter = { chapterTitle: '', subsections: [] };
      currentChapter.subsections.push({ title: el.title, content: el.content });
    }
  }
  if (currentChapter) chapters.push(currentChapter);

  const bookTitle = titleBlock?.lines?.[0] || 'מסמך';
  const extraLines = (titleBlock?.lines || []).slice(1);
  const dateStr = new Date().toLocaleDateString('he-IL', { year: 'numeric', month: 'long', day: 'numeric' });
  const personHtml = personName ? `<div class="title-person">${escapeHtml(personName)}</div>` : '';
  const extraHtml = extraLines.map(l => `<div class="title-extra">${escapeHtml(l)}</div>`).join('\n');

  // גרסה 6: עמוד כותרת — ימין, ענבר, מכון בתחתית
  const titlePage = variant === '6' ? `<div class="book-title-page">
  <div class="title-inner">
    <div class="title-rule"></div>
    <h1 class="main-title">${escapeHtml(bookTitle)}</h1>
    ${extraHtml}
    ${personHtml}
    <div class="title-date">${dateStr}</div>
  </div>
  <div class="title-institute">מכון בינת הלב</div>
</div>` : `<div class="book-title-page">
  <div class="title-inner">
    <div class="title-rule"></div>
    <h1 class="main-title">${escapeHtml(bookTitle)}</h1>
    <div class="title-rule"></div>
    ${extraHtml}
    ${personHtml}
    <div class="title-date">${dateStr}</div>
  </div>
</div>`;

  return buildBookHTMLDoc(titlePage + '\n' + buildBookChaptersHtml(chapters, variant === '4' || variant === '5' || variant === '6'), variant);
}

async function renderBookPdf(htmlContent, jobId) {
  const puppeteer = require('puppeteer');

  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu'],
  });

  try {
    const page = await browser.newPage();
    await page.setContent(htmlContent, { waitUntil: 'networkidle0', timeout: 30000 });
    const pdfBuffer = await page.pdf({
      width: '125mm',
      height: '190mm',
      printBackground: true,
      margin: { top: 0, bottom: 0, left: 0, right: 0 },
    });
    return Buffer.from(pdfBuffer);
  } finally {
    await browser.close();
  }
}

module.exports = { generatePresentation, renderPresentationPdf, buildPresentationHTML, generateBookHtml, generateBookHtmlFromElements, renderBookPdf };
