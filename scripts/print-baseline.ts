import { computeScore } from '../lib/scoring/compute';
import { DEMO_INPUT, DEMO_NOW } from '../lib/demo-data';
console.log(JSON.stringify(computeScore(DEMO_INPUT, DEMO_NOW), null, 2));
