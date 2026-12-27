"""Run using python3 tests/test-relative-exposure-ranks.py."""
import importlib.util
import sys
import unittest
from pathlib import Path
import numpy as np

spec = importlib.util.spec_from_file_location('relative_exposure_ranks',Path(__file__).resolve().parents[1]/'scripts'/'relative-exposure-ranks.py')
mod = importlib.util.module_from_spec(spec);sys.modules[spec.name]=mod;spec.loader.exec_module(mod)
fit, fit_groups = mod.fit, mod.fit_groups

class RelativeExposureTests(unittest.TestCase):
    def assertRank(self, dist, x, expected):
        np.testing.assert_allclose(dist.rank(x),expected,equal_nan=True)

    def test_weighted_reference_and_missing(self):
        d=fit([0,0,1,9,np.nan],[2,3,1,4,10])
        self.assertEqual(d.valid_weight,10);self.assertEqual(d.eligible_weight,20)
        self.assertEqual(d.coverage,.5)
        self.assertRank(d,0,[0,.5,.5]);self.assertRank(d,9,[.6,1,.4])
        self.assertRank(d,2,[.6,.6,0]);self.assertRank(d,np.nan,[np.nan]*3)

    def test_all_ties_and_empty(self):
        d=fit([3,3,3],[1,10,20])
        self.assertTrue(d.tied_reference)
        self.assertRank(d,3,[0,1,1]);self.assertRank(d,2,[0,0,0]);self.assertRank(d,4,[1,1,0])
        self.assertRank(fit([np.nan],[1]),3,[np.nan]*3)
        self.assertRank(fit([7],[0]),3,[np.nan]*3)

    def test_inverted(self):
        self.assertRank(fit([1,2,3],direction=-1),1,[2/3,1,1/3])

    def test_groups_with_boundary_cells_and_new_properties(self):
        # same native grid value weighted separately in each suburb
        groups=fit_groups([1,9,9,11,np.nan],['A','A','B','B','B'],[99,1,10,20,5])
        self.assertRank(groups['A'],9,[.99,1,.01])
        self.assertRank(groups['B'],9,[0,1/3,1/3])
        self.assertRank(groups['B'],10,[1/3,1/3,0])
        self.assertAlmostEqual(groups['B'].coverage,30/35)

    def test_bruteforce_oracle(self):
        rng=np.random.default_rng(487)
        x=rng.integers(-5,10,size=250).astype(float); x[::11]=np.nan
        w=rng.integers(0,20,size=len(x)); good=np.isfinite(x)&(w>0)
        for direction in (-1,1):
            d=fit(x,w,direction=direction)
            for target in range(-8,13):
                lo=w[good & (x*direction<target*direction)].sum()/w[good].sum()
                hi=w[good & (x*direction<=target*direction)].sum()/w[good].sum()
                self.assertRank(d,target,[lo,hi,hi-lo])

    def test_weighted_is_repeated_addresses(self):
        d=fit([0,1,5],[4,1,2]);r=fit([0]*4+[1]+[5]*2)
        for x in [0,1,2,5]:
            self.assertRank(d,x,r.rank(x))
        self.assertRank(fit([0,1,5],[4,0,2]),1,[4/6,4/6,0])

    def test_reject_invalid_input(self):
        for w in ([-1],[np.nan],[np.inf],[1,2]):
            with self.assertRaises(ValueError):fit([0],w)
        with self.assertRaises(ValueError):fit([0],direction=0)
        with self.assertRaises(ValueError):fit_groups([0],[''])
        with self.assertRaises(ValueError):fit_groups([0],[np.nan])

if __name__=='__main__':unittest.main(verbosity=2)
