import express from 'express';
import {getHazardScreening} from '../backend-functions/hazardScreening.js';
import {validPlanningCoordinates} from '../backend-functions/planningContext.js';
export const hazardScreening=express.Router();
let active=0;
hazardScreening.post('/',(req,res,next)=>{res.set('Cache-Control','private, no-store');next();},express.json({limit:'1kb'}),async(req,res)=>{
    if(process.env.USETESTDATA==='true') return res.status(503).json({error:'Live maps are not available in demo mode.'});
    const {lat,lon}=req.body??{};
    if(!validPlanningCoordinates(lat,lon)) return res.status(400).json({error:'Invalid location.'});
    if(active>=3) return res.status(429).json({error:'Map services are busy. Try again shortly.'});
    active++;
    try { return res.json(await getHazardScreening(lat,lon)); }
    catch { return res.status(503).json({error:'Map services are unavailable.'}); }
    finally { active--; }
});
