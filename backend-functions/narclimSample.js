import { narclimIndicators, narclimMetadata } from './narclim.js';
// Public central Sydney example point (151.208, -33.868), retrieved from the
// NARCliM2.0 raster identify services on 26 December 2026. This snapshot is
// independent of the old IndraWeb illustrative datasets; it never represents
// a user's address. Values are raw annual changes from the 1990–2009 baseline.
const values = {
    temperature: [[.727017,1.016116,1.155640],[.763550,1.318234,2.262405],[.712067,1.636932,3.326743]],
    rainfall: [[-4.878116,-4.300368,-5.509603],[-4.222815,-6.977765,-11.575914],[-7.019867,-15.012276,-7.294093]],
    heat: [[2.647654,3.812064,4.277369],[2.404351,3.657218,6.898590],[1.981181,4.875495,11.108351]],
    fire: [[.384239,.654425,.690992],[.511581,.536872,1.603342],[.468559,.925810,2.073335]]
};
export const narclimSample = {
    available: true, partial: false, metadata: narclimMetadata, accessed: '2026-12-26',
    label: 'Central Sydney example', latitude: -33.868, longitude: 151.208,
    rows: narclimIndicators.map(({key, name, units}) => ({ key, name, units, status: 'available', values: Object.fromEntries(['ssp126','ssp245','ssp370'].map((pathway,i) => [pathway, Object.fromEntries(['near','mid','late'].map((period,j) => [period, values[key][i][j]]))])) }))
};
