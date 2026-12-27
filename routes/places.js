import express from 'express';
import { regionalPlaceClient, regionalPlacesEnabled, placeStates, validatePlaceQuery } from '../backend-functions/regionalPlaces.js';
export function createPlacesRouter({placeClient=regionalPlaceClient}={}) {
    const router=express.Router();
    router.get('/',async(req,res,next)=>{
        if(!regionalPlacesEnabled())return next();
        res.set('Cache-Control','private, no-store');
        const state=req.query.state ?? '';
        const q=req.query.q ?? '';
        let result=null, message=null, status=200;
        if(req.query.q!==undefined){
            try{ const input=validatePlaceQuery(q,state); result=await placeClient.search(input.q,input.state); }
            catch(error){ status=error.status===400?400:503; message=error.status ? error.message : 'Town search is temporarily unavailable.'; }
        }
        res.status(status).render('places',{q:typeof q==='string'?q.slice(0,80):'', state:placeStates.includes(state)?state:'',placeStates,result,message});
    });
    return router;
}
