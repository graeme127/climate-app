import express from 'express';
import { getNarclimProjections, validCoordinates } from '../backend-functions/narclim.js';
export const narclim = express.Router();
let active = 0;
// Small bounded concurrency avoids swamping the public service or our server.
narclim.post('/', express.json({ limit: '1kb' }), async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    if (process.env.USETESTDATA === 'true') return res.status(503).json({ error: 'Live NSW projections are not available in demo mode.' });
    const { lat, lon } = req.body ?? {};
    if (!validCoordinates(lat, lon)) return res.status(400).json({ error: 'This location is outside the NSW/ACT climate service extent.' });
    if (active >= 4) return res.status(429).json({ error: 'The NSW projection service is busy. Try again shortly.' });
    active++;
    try {
        const report = await getNarclimProjections(lat, lon);
        return res.status(report.rows.every(row => row.status === 'unavailable') ? 503 : 200).json(report);
    } catch {
        return res.status(503).json({ error: 'NSW projections are temporarily unavailable.' });
    } finally { active--; }
});
