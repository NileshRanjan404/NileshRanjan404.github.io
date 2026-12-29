// The second half of the facility, loaded when the lab is ready or when somebody asks for it.
import { still, warm } from '../lib/stage.js';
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
  for (const w of Object.values(F.worlds)) w.group.visible = true; roam(F, cad, { names, onArrive, onTell }); fly(F, { names }); F.names = names; F.settle(0, 0); await warm(F.stage); void still; return F;
}
