const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const { UPLOADS_DIR } = require('./config/paths');

const app = express();
const PORT = process.env.PORT || 3001;

// Ensure uploads directory exists
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Book design API routes
app.use('/api', require('./routes/bookDesign'));

// Health check
app.get('/health', (req, res) => res.json({ ok: true }));

app.listen(PORT, () => console.log(`Book Design Engine running on port ${PORT}`));
