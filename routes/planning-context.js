import express from 'express';
import { getPlanningContext, validPlanningCoordinates } from '../backend-functions/planningContext.js';
export const planningContext = express.Router();
let active = 0;
planningContext.post('/', (req, res, next) => { res.set('Cache-Control', 'private, no-store'); next(); }, express.json({ limit: '1kb' }), async (req, res) => {
    if (process.env.USETESTDATA === 'true') return res.status(503).json({ error: 'Live planning maps are not available in demo mode.' });
    const { lat, lon } = req.body ?? {};
    if (!validPlanningCoordinates(lat, lon)) return res.status(400).json({ error: 'Invalid location.' });
    if (active >= 4) return res.status(429).json({ error: 'The planning map service is busy. Try again shortly.' });
    active++;
    try {
        const result = await getPlanningContext(lat, lon);
        return res.status(result.status === 'unavailable' ? 503 : 200).json(result);
    } catch {
        return res.status(503).json({ error: 'The planning map is unavailable.' });
    } finally { active--; }
});
