// Public landmark probe, not a residential address.
import {getHazardScreening} from '../backend-functions/hazardScreening.js';
const result=await getHazardScreening(-33.8568,151.2153);
console.log(JSON.stringify(result,null,2));
if (result.heat.status==='unavailable' && result.flood.status==='unavailable' && result.bushfire.status==='unavailable') process.exitCode=1;
