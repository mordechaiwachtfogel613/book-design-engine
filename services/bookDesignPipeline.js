const fs = require('fs');
const path = require('path');
const { generateBookHtmlFromElements } = require('./presentation');
const { parseDocx } = require('./docxParser');
const { UPLOADS_DIR } = require('../config/paths');

const jobs = new Map();
const sseClients = new Map();

function sendSSE(jobId, event) {
  const clients = sseClients.get(jobId) || [];
  const msg = `data: ${JSON.stringify(event)}\n\n`;
  clients.forEach(res => { try { res.write(msg); } catch (_) {} });
}

function addBookSSEClient(jobId, res) {
  if (!sseClients.has(jobId)) sseClients.set(jobId, []);
  sseClients.get(jobId).push(res);
}

function removeBookSSEClient(jobId, res) {
  const clients = sseClients.get(jobId) || [];
  sseClients.set(jobId, clients.filter(c => c !== res));
}

function getBookDesignJob(jobId) {
  const job = jobs.get(jobId);
  if (job) return job;

  const bookPath = path.join(UPLOADS_DIR, `${jobId}-book-design.html`);
  if (fs.existsSync(bookPath)) {
    return { status: 'done', bookHtml: fs.readFileSync(bookPath, 'utf8') };
  }
  return null;
}

async function runBookDesignPipeline(jobId, filePath, variant) {
  const job = { status: 'running', progress: 0, total: 0, bookHtml: null, error: null, variant: variant || '1' };
  jobs.set(jobId, job);

  try {
    sendSSE(jobId, { type: 'progress', message: 'מנתח קובץ Word...' });
    const elements = await parseDocx(filePath);

    if (elements.length === 0) throw new Error('לא נמצא תוכן בקובץ. ודא שהקובץ מכיל טקסט.');

    job.total = elements.length;
    sendSSE(jobId, { type: 'start', total: elements.length });

    for (let i = 0; i < elements.length; i++) {
      job.progress = i + 1;
      sendSSE(jobId, {
        type: 'progress',
        step: i + 1,
        total: elements.length,
        message: `מעבד אלמנט ${i + 1} מתוך ${elements.length}`,
      });
      sendSSE(jobId, { type: 'result', step: i + 1 });
    }

    sendSSE(jobId, { type: 'progress', message: 'בונה ספר...' });
    job.bookHtml = generateBookHtmlFromElements(elements, null, job.variant);
    job.status = 'done';

    try {
      fs.writeFileSync(path.join(UPLOADS_DIR, `${jobId}-book-design.html`), job.bookHtml, 'utf8');
    } catch (_) {}

    sendSSE(jobId, { type: 'done' });

  } catch (err) {
    job.status = 'error';
    job.error = err.message;
    sendSSE(jobId, { type: 'error', message: err.message });
    console.error(`[BookDesignPipeline] Job ${jobId} failed:`, err.message);
  } finally {
    setTimeout(() => {
      try { fs.unlinkSync(filePath); } catch (_) {}
      jobs.delete(jobId);
      sseClients.delete(jobId);
    }, 10 * 60 * 1000);
  }
}

module.exports = { runBookDesignPipeline, getBookDesignJob, addBookSSEClient, removeBookSSEClient };
