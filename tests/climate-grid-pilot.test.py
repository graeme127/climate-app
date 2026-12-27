import importlib.util
from pathlib import Path
import unittest
import numpy as np

spec = importlib.util.spec_from_file_location('pilot',Path(__file__).parents[1]/'scripts'/'climate-grid-pilot.py')
pilot = importlib.util.module_from_spec(spec)
spec.loader.exec_module(pilot)

class ClimateGridTests(unittest.TestCase):
    def test_threshold_rain_units_leap_year_missing_and_invalid(self):
        # Cell 0 fully valid, cell 1 missing min (hot days still valid), cell 2
        # missing max/negative rain, cell 3 contradictory min/max.
        shape=(366,1,4)
        lo=np.full(shape, 293.15)
        hi=np.full(shape, 308.15)
        pr=np.full(shape, 2./86400.)
        lo[5,0,1]=np.nan
        hi[6,0,2]=np.nan
        pr[7,0,2]=-1
        lo[8,0,3]=310
        temp,heat,rain=pilot.annual_tile(lo,hi,pr,min_offset=pilot.temperature_factor('K'),max_offset=pilot.temperature_factor('K'),rain_scale=pilot.rain_factor('kg m-2 s-1'))
        np.testing.assert_allclose(temp,[[27.5,np.nan,np.nan,np.nan]],atol=1e-4,equal_nan=True)
        np.testing.assert_allclose(heat,[[366,366,np.nan,np.nan]],equal_nan=True)
        np.testing.assert_allclose(rain,[[732,732,np.nan,732]],atol=1e-4,equal_nan=True)
    def test_extended_indicators_thresholds_monthly_leap(self):
        lo=np.full((366,1,1),20.)
        hi=np.full((366,1,1),40.)
        rain=np.full((366,1,1),20.)
        lo[0]=25.; rain[0]=50.
        out=dict(zip(pilot.METRICS,pilot.annual_tile(lo,hi,rain,extended=True)))
        self.assertEqual(out['very_hot_days'].item(),366)
        self.assertEqual(out['warm_nights'].item(),366)
        self.assertEqual(out['hot_nights'].item(),1)
        self.assertEqual(out['heavy_rain_days'].item(),366)
        self.assertEqual(out['very_heavy_rain_days'].item(),1)
        self.assertEqual(out['maximum_daily_rain'].item(),50)
        self.assertEqual(out['cooling_degree_days'].item(),366*8+2.5)
        self.assertEqual(out['monthly_rainfall'][1].item(),580)
        np.testing.assert_equal(out['monthly_rainfall'].sum(axis=0),out['rainfall'])
        rain[0]=np.nan
        out=dict(zip(pilot.METRICS,pilot.annual_tile(lo,hi,rain,extended=True)))
        self.assertTrue(np.isnan(out['rainfall']).all())
        self.assertTrue(np.isnan(out['monthly_rainfall'][0]).all())
        self.assertEqual(out['monthly_rainfall'][1].item(),580)

    def test_missing_year_not_silently_annualised(self):
        with self.assertRaises(ValueError):
            pilot.annual_tile(*[np.ones((364,1,1))]*3)
    def test_unknown_units_rejected(self):
        for fn in (pilot.temperature_factor,pilot.rain_factor):
            with self.assertRaises(ValueError): fn(None)
    def test_threshold_is_inclusive_and_zero_rain_valid(self):
        lo=np.full((365,1,1),20.)
        hi=np.full((365,1,1),34.9)
        hi[0]=35.
        temp,heat,rain=pilot.annual_tile(lo,hi,np.zeros_like(lo))
        self.assertEqual(heat.item(),1)
        self.assertEqual(rain.item(),0)

if __name__=='__main__': unittest.main()
