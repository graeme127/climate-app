import test from 'node:test';
import assert from 'node:assert/strict';
import {formatReportAddress} from '../backend-functions/reportAddress.js';
test('report address has readable street and locality lines without database casing',()=>{
    assert.deepEqual(formatReportAddress('UNIT 12 8 EXAMPLE STRAIT EXAMPLE POINT NSW 2127'),{primary:'12/8 Example Strait',secondary:'Example Point NSW 2127'});
    assert.deepEqual(formatReportAddress('Example street, Melbourne VIC 3000'),{primary:'Example street',secondary:'Melbourne VIC 3000'});
    assert.deepEqual(formatReportAddress('17A TOWER ROAD NORTH ST MARYS NSW 2760'),{primary:'17A Tower Road North',secondary:'St Marys NSW 2760'});
    assert.deepEqual(formatReportAddress("4 O’CONNOR STREET, SYDNEY NSW 2000"),{primary:"4 O’Connor Street",secondary:'Sydney NSW 2000'});
});
test('unusual addresses and report labels retain meaningful content',()=>{
    assert.deepEqual(formatReportAddress('LOT 2 BUNGALOW NSW 2000'),{primary:'Lot 2 Bungalow',secondary:'NSW 2000'});
    assert.deepEqual(formatReportAddress('Sample climate report',{demo:true}),{primary:'Sample climate report',secondary:''});
    assert.deepEqual(formatReportAddress('Melbourne, VIC',{placeLocation:true}),{primary:'Melbourne, VIC',secondary:''});
});
