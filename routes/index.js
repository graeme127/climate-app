import express from 'express';
import { nationalAddressIndex } from '../backend-functions/nationalAddresses.js';
import { regionalPlacesEnabled } from '../backend-functions/regionalPlaces.js';
export const route = express.Router();
route.get('/', (_req, res) => res.render('index', { demoMode: process.env.USETESTDATA === 'true', nationalMode: Boolean(nationalAddressIndex()), placesMode:regionalPlacesEnabled() }));
