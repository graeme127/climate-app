"""Test complete and explicitly provisional QDC climatology reductions."""
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest

import numpy as np

spec = importlib.util.spec_from_file_location(
    'qdc_climatology', Path(__file__).resolve().parents[1] / 'scripts' / 'qdc-climatology.py')
qdc = importlib.util.module_from_spec(spec)
spec.loader.exec_module(qdc)


class ClimatologyTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.paths = []
        for year in range(2035, 2065):
            fields = {k: np.full((12, 1, 2) if k == 'monthly_rainfall' else (1, 2),
                                 year-2034, dtype=float) for k in qdc.METRICS}
            if year == 2040:
                fields['temperature'][0, 1] = np.nan
            path = Path(self.tmp.name) / f'{year}.npz'
            np.savez(path, lat=[-30], lon=[150, 151], month=np.arange(1, 13),
                     metadata=json.dumps({'pilot': True, 'year': year,
                                          'qdc_provenance': {'observation_id': 'AGCD',
                                                             'projection_period': '2035-2064'}}), **fields)
            self.paths.append(path)

    def test_complete_period(self):
        result = qdc.aggregate(self.paths, 2035, 2064)
        meta = json.loads(result['metadata'])
        self.assertFalse(meta['provisional'])
        self.assertEqual(meta['missing_calendar_years'], [])
        self.assertAlmostEqual(result['rainfall'][0, 0], 15.5)
        self.assertAlmostEqual(result['rainfall_interannual_sd'][0, 0], np.std(np.arange(1, 31), ddof=1))
        self.assertTrue(np.isnan(result['temperature'][0, 1]))

    def test_default_rejects_incomplete_period(self):
        with self.assertRaises(ValueError):
            qdc.aggregate(self.paths[:-1], 2035, 2063)

    def test_provisional_explicit_29_years(self):
        result = qdc.aggregate(self.paths[:-1], 2035, 2063, provisional=True)
        meta = json.loads(result['metadata'])
        self.assertTrue(meta['provisional'])
        self.assertEqual(meta['period'], [2035, 2063])
        self.assertEqual(meta['expected_source_period'], [2035, 2064])
        self.assertEqual(meta['missing_calendar_years'], [2064])
        self.assertAlmostEqual(result['rainfall'][0, 0], 15.)
        self.assertAlmostEqual(result['rainfall_interannual_sd'][0, 0], np.std(np.arange(1, 30), ddof=1))
        self.assertEqual(result['rainfall_valid_years'][0, 0], 29)
        self.assertTrue(np.isnan(result['temperature'][0, 1]))

    def test_provisional_rejects_different_period(self):
        with self.assertRaises(ValueError):
            qdc.aggregate(self.paths[1:], 2036, 2064, provisional=True)


if __name__ == '__main__':
    unittest.main()
