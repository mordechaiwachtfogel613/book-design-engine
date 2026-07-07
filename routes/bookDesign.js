const express = require('express');
const multer = require('multer');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const { runBookDesignPipeline, getBookDesignJob, addBookSSEClient, removeBookSSEClient } = require('../services/bookDesignPipeline');
const { renderBookPdf } = require('../services/presentation');
const { UPLOADS_DIR } = require('../config/paths');

const router = express.Router();

// ─── Multer: docx only ────────────────────────────────────
const docxStorage = multer.diskStorage({
  destination: UPLOADS_DIR,
  filename: (req, file, cb) => cb(null, `${uuidv4()}.docx`),
});
const uploadDocx = multer({
  storage: docxStorage,
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ok = file.mimetype === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
            || file.originalname.toLowerCase().endsWith('.docx');
    ok ? cb(null, true) : cb(new Error('יש להעלות קובץ Word (.docx)'));
  },
});

// POST /api/book-design/upload
router.post('/book-design/upload', uploadDocx.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'לא הועלה קובץ' });
  const jobId = uuidv4();
  const variant = req.body.variant || '1';
  runBookDesignPipeline(jobId, req.file.path, variant);
  res.json({ jobId });
});

// GET /api/book-design/stream/:jobId  (SSE progress)
router.get('/book-design/stream/:jobId', (req, res) => {
  const { jobId } = req.params;
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();
  addBookSSEClient(jobId, res);
  const keepAlive = setInterval(() => { try { res.write(': ping\n\n'); } catch (_) {} }, 20000);
  req.on('close', () => { clearInterval(keepAlive); removeBookSSEClient(jobId, res); });
});

// GET /api/book-design/job/:jobId  (status poll)
router.get('/book-design/job/:jobId', (req, res) => {
  const job = getBookDesignJob(req.params.jobId);
  if (!job) return res.status(404).json({ error: 'עבודה לא נמצאה' });
  res.json({ status: job.status, progress: job.progress, total: job.total, error: job.error });
});

// GET /api/book-design/result/:jobId  (HTML preview)
router.get('/book-design/result/:jobId', (req, res) => {
  const job = getBookDesignJob(req.params.jobId);
  if (!job?.bookHtml) return res.status(404).send('<h1>ספר לא זמין</h1>');
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(job.bookHtml);
});

// GET /api/book-design/result/:jobId/pdf  (PDF download)
router.get('/book-design/result/:jobId/pdf', async (req, res) => {
  const job = getBookDesignJob(req.params.jobId);
  if (!job?.bookHtml) return res.status(404).send('ספר לא זמין');
  try {
    const pdfBuffer = await renderBookPdf(job.bookHtml, `book-design-${req.params.jobId}`);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="book.pdf"');
    res.send(pdfBuffer);
  } catch (err) {
    console.error('[PDF]', err.message);
    res.status(500).send('שגיאה ביצירת PDF');
  }
});

module.exports = router;
