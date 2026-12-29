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

export async function facility(host, cad, { small }) {
  const F = new Field(host, { small, onChange: () => {} }); arena(F, cad); mars(F); armWorld(F); arcade(F); seeker(F); hopper(F); control(F, cad, (id) => { location.hash = `#/${id}`; });
  await warm(F.stage); void still; return F;
}
