import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCoordinates } from '../backend-functions/coordinateSearch.js';

test('parse decimal latitude followed by longitude',()=>{
    for(const value of ['-33.8688, 151.2093',' -33.8688 151.2093 ','-33.8688 , +151.2093']) assert.deepEqual(parseCoordinates(value),{lat:-33.8688,lon:151.2093});
    for(const value of ['','151,-33','-91,151','-33,181','-33,151,0','NaN,151','-33°,151°','-33,,151','-3e1,151', ['-33,151'], '-33,151'+' '.repeat(100)]) assert.equal(parseCoordinates(value),null);
});
