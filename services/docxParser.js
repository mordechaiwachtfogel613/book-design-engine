const mammoth = require('mammoth');

// Parse a .docx file into structured elements: titleBlock, chapter, section.
async function parseDocx(filePath) {
  const htmlResult = await mammoth.convertToHtml({ path: filePath });
  let html = htmlResult.value;

  // Convert bold-only paragraphs to headings (handles attributes + nested tags inside <strong>)
  html = html.replace(/<p[^>]*>\s*<strong[^>]*>([\s\S]*?)<\/strong>\s*<\/p>/gi, (match, inner) => {
    const text = stripTags(inner).trim();
    return (text.length >= 2 && text.length <= 150) ? `<h2>${text}</h2>` : match;
  });

  // Extract all elements in document order
  const elements = [];
  const elemRegex = /<(h[1-6]|p)[^>]*>([\s\S]*?)<\/\1>/gi;
  let m;
  while ((m = elemRegex.exec(html)) !== null) {
    const tag = m[1].toLowerCase();
    const text = stripTags(m[2]).trim().replace(/\s+/g, ' ');
    if (text.length > 0) elements.push({ tag, text });
  }

  if (elements.length === 0) return [];

  const result = [];
  let i = 0;

  // ── 1. Title block ─────────────────────────────────────────────────────────
  // Consecutive short lines at the very start (before any "פרק" or long content)
  const titleLines = [];
  while (i < elements.length) {
    const { text } = elements[i];
    if (text.length <= 70 && !/^פרק[\s\dא-ת]/i.test(text)) {
      titleLines.push(text);
      i++;
    } else {
      break;
    }
  }
  if (titleLines.length > 0) {
    result.push({ type: 'titleBlock', lines: titleLines });
  }

  // ── 2. Rest of document ────────────────────────────────────────────────────
  let currentSection = null;

  function flushSection() {
    if (currentSection && currentSection.content.trim().length > 0) {
      result.push({
        type: 'section',
        title: currentSection.title,
        content: currentSection.content.trim(),
      });
    }
    currentSection = null;
  }

  while (i < elements.length) {
    const { tag, text } = elements[i];

    // Chapter heading: line starting with "פרק" (פרק 1, פרק א, פרק ב, etc.)
    if (/^פרק[\s\dא-ת]/i.test(text)) {
      flushSection();
      result.push({ type: 'chapter', title: text });
      i++;
      continue;
    }

    // Section heading: h1/h2/h3 (includes bold-converted headings)
    if (['h1', 'h2', 'h3'].includes(tag)) {
      flushSection();
      currentSection = { title: text, content: '' };
      i++;
      continue;
    }

    // Content paragraph
    if (!currentSection) {
      currentSection = { title: '', content: '' };
    }
    currentSection.content += (currentSection.content ? '\n\n' : '') + text;
    i++;
  }

  flushSection();

  // Fallback: if nothing was structured, treat entire text as one section per paragraph group
  if (result.length === 0) {
    const paragraphs = elements.map(e => e.text).filter(t => t.length > 15);
    const CHUNK = 3;
    for (let j = 0; j < paragraphs.length; j += CHUNK) {
      result.push({
        type: 'section',
        title: `קטע ${Math.floor(j / CHUNK) + 1}`,
        content: paragraphs.slice(j, j + CHUNK).join('\n\n'),
      });
    }
  }

  return result;
}

function stripTags(html) {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ');
}

module.exports = { parseDocx };
