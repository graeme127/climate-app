// Public, non-residential location probes. Only report source states, not
// coordinates or instruments. Run manually against the official NSW services.
import { getHazardScreening } from '../backend-functions/hazardScreening.js';
const points=[
    ['Sydney Harbour foreshore',-33.8568,151.2153],
    ['Bondi Beach',-33.8914,151.2767],
    ['Central NSW inland',-33.283,149.097],
];
const results=[];
for(const [name,lat,lon] of points){
    const r=await getHazardScreening(lat,lon);
    const row={place:name,heat:r.heat.status,flood:r.flood.status,bushfire:r.bushfire.status,
        tidal:Object.values(r.estuary).map(x=>x.status).join('/'),
        erosion:Object.values(r.erosion).map(x=>x.status).join('/')};
    results.push(row);
}
for(const r of results){
    console.log(r.place+": heat="+r.heat+" flood="+r.flood+" bushfire="+r.bushfire);
    console.log("  tidal="+r.tidal+" erosion="+r.erosion);
}
// An unavailable provider must be investigated, not counted as a safe result.
// A map with no intersections is a successful query, not verified coverage.
for(const field of ['heat','flood','bushfire','tidal','erosion']){
    if(results.every(r=>r[field].split('/').every(s=>s==='unavailable'))){
        console.error('No usable response from '+field+' service');
        process.exitCode=1;
    }
}
