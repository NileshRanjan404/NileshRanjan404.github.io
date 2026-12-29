// The second half of the facility, loaded when the lab is ready or when somebody asks for it.
import { rehearse, warm } from '../lib/stage.js';
import { Field } from './field.js';
import { arena } from './arena.js';
import { mars } from './mars.js';
import { armWorld } from './arm.js';
import { arcade } from './arcade.js';
import { seeker } from './seeker.js';
import { hopper } from './hopper.js';
import { control } from './control.js';
import { gallery } from './gallery.js';
import { roam } from './roam.js';
import { fly } from './fly.js';

export async function facility(host, cad, { small, names, onArrive, onTell }) {
  const F = new Field(host, { small, onChange: () => {}, names }); arena(F, cad); mars(F); armWorld(F); arcade(F); seeker(F); hopper(F); gallery(F); control(F, cad, (id) => { location.hash = `#/${id}`; });
  for (const w of Object.values(F.worlds)) w.group.visible = true; roam(F, cad, { names, onArrive, onTell }); fly(F, { names }); F.names = names; F.settle(0, 0); F.snow.ready(); await warm(F.stage); return F;
}

// Behind the lab, once its opening is over: the ground of all plots piece by piece, then one drawing that nobody sees.
// Whoever walks out of the door then finds everything standing.
export async function prepare(F, ready) {
  const pause = (ms = 40) => new Promise((ok) => setTimeout(ok, ms)), free = () => F.stage.paused && ready(); for (;;) { while (!free()) { if (F.fly.on) return; await pause(400); } if (F.fly.build()) break; await pause(); }
  const g = F.fly.whole.group; g.visible = true; await warm(F.stage); g.visible = F.fly.on; await pause(120); if (!free()) return;
  g.visible = true; rehearse(F.stage); g.visible = F.fly.on;
}
