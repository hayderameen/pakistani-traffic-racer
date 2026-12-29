import { MAPS } from '../src/sim/maps';
import { overlapSuite } from './trafficSuite';

overlapSuite(MAPS[1], 200, 'chaos');
