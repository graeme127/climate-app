import importlib.util
from pathlib import Path
import unittest
import numpy as np

spec=importlib.util.spec_from_file_location('qc',Path(__file__).resolve().parents[1]/'scripts/qdc-qc-ensemble.py')
qc=importlib.util.module_from_spec(spec); spec.loader.exec_module(qc)

class QCTest(unittest.TestCase):
    def test_crossings_and_sensitivity(self):
        lo=np.full((365,1,5),19.,dtype=np.float32); hi=np.full_like(lo,29.); pr=np.ones_like(lo)
        lo[0,0,0]=23.95; hi[0,0,0]=23.924
        lo[0,0,1]=20.1; hi[0,0,1]=19.8
        lo[0,0,2]=22; hi[0,0,2]=20
        lo[0,0,3]=np.nan
        r=qc.tile(lo,hi,pr)
        np.testing.assert_array_equal(np.isfinite(r['strict__temperature']),[[False,False,False,False,True]])
        np.testing.assert_array_equal(np.isfinite(r['midpoint_0p1__temperature']),[[True,False,False,False,True]])
        np.testing.assert_array_equal(np.isfinite(r['midpoint_0p5__temperature']),[[True,True,False,False,True]])
        self.assertEqual(r['midpoint_0p5__warm_nights'][0,1],0)
        self.assertEqual(r['ordered_0p5__warm_nights'][0,1],0)
        self.assertEqual(r['qc_inverted_days'][0,0],1)
        self.assertAlmostEqual(r['qc_max_inversion_c'][0,0],.026,places=4)
        np.testing.assert_allclose(r['rainfall'],365)
        for j in range(5): qc.independently_check(lo,hi,pr,r,0,j)
    def test_ordering_sensitivity_near_20(self):
        lo=np.full((365,1,1),19.,dtype=np.float32); hi=np.full_like(lo,30); pr=np.ones_like(lo)
        lo[0,0,0]=20.2;hi[0,0,0]=19.9
        r=qc.tile(lo,hi,pr)
        self.assertEqual(r['midpoint_0p5__warm_nights'][0,0],1)
        self.assertEqual(r['ordered_0p5__warm_nights'][0,0],0)
        self.assertEqual(r['midpoint_0p5__temperature'][0,0],r['ordered_0p5__temperature'][0,0])
        qc.independently_check(lo,hi,pr,r,0,0)
    def test_shape_validation(self):
        with self.assertRaises(ValueError): qc.tile(np.zeros((364,1,1)),np.zeros((364,1,1)),np.zeros((364,1,1)))

if __name__=='__main__': unittest.main()
