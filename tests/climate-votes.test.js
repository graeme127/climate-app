import {test} from 'node:test';
import assert from 'node:assert/strict';
import {climateVoteSignals} from '../backend-functions/climateVotes.js';
test('published policy positions receive transparent labels, not a global score',()=>{
    const rows=climateVoteSignals({policy_comparisons:[{policy_comparisons:[
        {policy:{id:285},agreement:65},{policy:{id:227},agreement:40},{policy:{id:228},agreement:0},
        {policy:{id:302},agreement:100}
    ]}]});
    assert.deepEqual(rows.map(r=>r.state),['for','mixed','against']);
    assert.equal(rows.length,3);
});
test('missing, blank and impossible agreement records remain unrated',()=>{
    assert.ok(climateVoteSignals(null).every(r=>r.state==='unknown'));
    assert.ok(climateVoteSignals({policy_comparisons:[{policy_comparisons:[
        {policy:{id:285},agreement:null},{policy:{id:227},agreement:''},{policy:{id:228},agreement:200}
    ]}]}).every(r=>r.state==='unknown'));
});
