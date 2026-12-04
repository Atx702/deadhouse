import { Groundskeeper } from './groundskeeper.js';
import { Matron } from './matron.js';
import { Choir } from './choir.js';
import { Vale } from './vale.js';

export function makeBoss(id, g) {
  switch (id) {
    case 'groundskeeper': return new Groundskeeper(g);
    case 'matron': return new Matron(g, g.world.rooms[g.stations[g.si].room].h);
    case 'choir': return new Choir(g);
    default: return new Vale(g);
  }
}
