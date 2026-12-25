// STAND-IN until the CRF300L team puts the real one here: replace this whole file. It must export CRF, a kind as described in the head of bike-model.js.
import { TRANSALP } from './bike-transalp.js';
import { BIKE } from '../core/bikes.js';
export const CRF = { ...TRANSALP, id: 'crf', ride: BIKE.crf.ride };
