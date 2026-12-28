import express from 'express';
import { getAddressMetadata, AddressError } from '../backend-functions/getAddressMetadata.js';
import { buildClimateReport, indraPeriods, indraGridPosition } from '../backend-functions/climateReport.js';
import { narclimSample } from '../backend-functions/narclimSample.js';
import { getMPJson } from '../backend-functions/getMPdata.js';
import { climateVoteSignals } from '../backend-functions/climateVotes.js';
import { getNationalAddressMetadata, nationalAddressIndex } from '../backend-functions/nationalAddresses.js';
import { reportCoverage } from '../backend-functions/reportCoverage.js';
import { parseCoordinates } from '../backend-functions/coordinateSearch.js';
import { formatReportAddress } from '../backend-functions/reportAddress.js';
import { regionalPlaceClient, regionalPlacesEnabled } from '../backend-functions/regionalPlaces.js';
export function createDataOverviewRouter({ climateClient, placeClient=regionalPlaceClient } = {}) {
const dataOverview = express.Router();
async function renderReport(req, res, next) {
    try {
        const mapLocation = req.method === 'POST';
        const params = mapLocation ? req.body : req.query;
        if (mapLocation && (!params || Object.keys(req.query).length || Object.keys(params).some(key=>!['coordinates','horizon','scenario'].includes(key)))) throw new AddressError('Enter one latitude and longitude pair.',400);
        const placeLocation = !mapLocation && req.query.place !== undefined;
        if(placeLocation && (!regionalPlacesEnabled() || req.query.address !== undefined)) throw new AddressError('Choose either a town or an address from the search results. Regional preview must be enabled.',400);
        const demo = !mapLocation && req.query.address === 'demo';
        if (!demo && process.env.USETESTDATA === 'true') {
            throw new AddressError('This environment is in demo mode. Open the sample report to explore the interface.', 503);
        }
        let coordinateMetadata;
        if (mapLocation) {
            const point=parseCoordinates(params.coordinates);
            if(!point) throw new AddressError('Enter latitude, then longitude in decimal degrees, for example -33.8688, 151.2093. Use a minus sign for southern latitudes.',400);
            if(!indraGridPosition(point.lat,point.lon)) throw new AddressError('These coordinates fall outside the current Australian climate grid. Check the order and signs of the latitude and longitude.',400);
            coordinateMetadata={LATITUDE:point.lat,LONGITUDE:point.lon,label:'Selected location',coordinates:point.lat+', '+point.lon};
        }
        const addressMetadata = mapLocation ? coordinateMetadata : demo ? { id: 'demo', label: 'Sample climate report' } : placeLocation ? await placeClient.get(req.query.place) : (nationalAddressIndex() ? await getNationalAddressMetadata(req.query.address) : await getAddressMetadata(req.query.address));
        const horizon = demo ? 'near' : (params.horizon ?? 'near');
        if (!indraPeriods.some(p=>p.id===horizon)) throw new AddressError('Choose a valid climate outlook period.',400);
        const selectedScenario = params.scenario ?? 'rcp45';
        if (!['rcp45','rcp85'].includes(selectedScenario)) throw new AddressError('Choose a valid emissions pathway.',400);
        const report = await buildClimateReport(addressMetadata, { demo, horizon, ...(!demo && climateClient ? {client:climateClient} : {}) });
        if (demo && !report.available) throw new AddressError('Climate data is temporarily unavailable for this location. Please try again later.', 503);
        const mpData = !demo && addressMetadata.MP_ID ? await getMPJson(addressMetadata.MP_ID) : null;
        res.render('data-overview', { addressMetadata, addressHeading:mapLocation ? {primary:'Selected location',secondary:Math.abs(addressMetadata.LATITUDE).toFixed(4)+'°S, '+addressMetadata.LONGITUDE.toFixed(4)+'°E'} : formatReportAddress(addressMetadata.label,{demo,placeLocation}), ...report, demo, selectedScenario, mpData, voteSignals: climateVoteSignals(mpData), coverage: reportCoverage(addressMetadata,{demo,placeLocation,mapLocation}), narclimExample: demo ? narclimSample : null });
    } catch (error) { next(error); }
}
dataOverview.get('/', renderReport);
dataOverview.post('/', express.urlencoded({extended:false,limit:'1kb',parameterLimit:5}), renderReport);

return dataOverview;
}
