const router = require('express').Router();
const { pool } = require('../db/pool');
const { authenticate, requireRole } = require('../middleware/auth');

// The sign-in screen needs only the public appearance flag.
router.get('/', async (_req, res) => {
  const [[row]] = await pool.query('SELECT christmas FROM site_appearance WHERE id = 1');
  res.set('Cache-Control', 'no-store').json({ christmas: Boolean(row.christmas) });
});

router.put('/', authenticate, requireRole('admin'), async (req, res) => {
  const christmas = req.body?.christmas;
  if (typeof christmas !== 'boolean') {
    return res.status(400).json({ message: 'Christmas theme must be on or off.' });
  }
  await pool.query('UPDATE site_appearance SET christmas = ? WHERE id = 1', [christmas]);
  res.json({ christmas });
});

module.exports = router;
