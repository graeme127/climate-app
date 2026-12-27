import express from 'express';
import { getAddressMetadata, AddressError } from '../backend-functions/getAddressMetadata.js';
import { buildClimateReport, indraPeriods } from '../backend-functions/climateReport.js';
import { narclimSample } from '../backend-functions/narclimSample.js';
import { getMPJson } from '../backend-functions/getMPdata.js';
import { climateVoteSignals } from '../backend-functions/climateVotes.js';
import { getNationalAddressMetadata, nationalAddressIndex } from '../backend-functions/nationalAddresses.js';
import { reportCoverage } from '../backend-functions/reportCoverage.js';
import { formatReportAddress } from '../backend-functions/reportAddress.js';
import { regionalPlaceClient, regionalPlacesEnabled } from '../backend-functions/regionalPlaces.js';
export function createDataOverviewRouter({ climateClient, placeClient=regionalPlaceClient } = {}) {
const dataOverview = express.Router();
dataOverview.get('/', async (req, res, next) => {
    try {
        const placeLocation = req.query.place !== undefined;
        if(placeLocation && (!regionalPlacesEnabled() || req.query.address !== undefined)) throw new AddressError('Choose either a town or an address from the search results. Regional preview must be enabled.',400);
        const demo = req.query.address === 'demo';
        if (!demo && process.env.USETESTDATA === 'true') {
            throw new AddressError('This environment is in demo mode. Open the sample report to explore the interface.', 503);
        }
        const addressMetadata = demo ? { id: 'demo', label: 'Sample climate report' } : placeLocation ? await placeClient.get(req.query.place) : (nationalAddressIndex() ? await getNationalAddressMetadata(req.query.address) : await getAddressMetadata(req.query.address));
        const horizon = demo ? 'near' : (req.query.horizon ?? 'near');
        if (!indraPeriods.some(p=>p.id===horizon)) throw new AddressError('Choose a valid climate outlook period.',400);
        const selectedScenario = req.query.scenario ?? 'rcp45';
        if (!['rcp45','rcp85'].includes(selectedScenario)) throw new AddressError('Choose a valid emissions pathway.',400);
        const report = await buildClimateReport(addressMetadata, { demo, horizon, ...(!demo && climateClient ? {client:climateClient} : {}) });
        if (demo && !report.available) throw new AddressError('Climate data is temporarily unavailable for this location. Please try again later.', 503);
        const mpData = !demo && addressMetadata.MP_ID ? await getMPJson(addressMetadata.MP_ID) : null;
        res.render('data-overview', { addressMetadata, addressHeading:formatReportAddress(addressMetadata.label,{demo,placeLocation}), ...report, demo, selectedScenario, mpData, voteSignals: climateVoteSignals(mpData), coverage: reportCoverage(addressMetadata,{demo,placeLocation}), narclimExample: demo ? narclimSample : null });
    } catch (error) { next(error); }
});

return dataOverview;
}
