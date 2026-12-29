// Every place that can be shared: what its page is called and says. tools/pages.mjs writes the pages from this.
export const PLACES = {
  robot: ['#/robot', 'Wake my robot', 'Its battery, computers, LiDAR and motor start one after another, and the lab lights up with them. Built from my own CAD files.'],
  'robot-apart': ['#/robot/apart', 'Take my robot apart', 'Ten parts come off along their own axes. Pick one to see its numbers and what it is joined to.'],
  'lab-thinks': ['#/show', 'The lab thinks', 'In half a minute: my robot wakes up, drives out of the lab and picks one of 18 paths, using the same planning steps as the real one.'],
  arena: ['#/arena', 'Watch a robot think', 'Scan, generate, collision check, score, select, move: one decision of my 18-curve planner, slowed down so you can follow it.'],
  drive: ['#/drive', 'Drive my robot', 'Drive a 3D model of my robot between my projects, or let its own planner steer.'],
  race: ['#/drive/race', 'Race my planner', 'A new course every day. Drive it by hand against a ghost: my robot’s own 18-curve planner on the same course, at the same top speed.'],
  'real-robot': ['#/real-robot', 'The real robot', 'Photos and films of the ball-following robot I built, next to its 3D model.'],
  terrarover: ['#/terrarover', 'TerraROVER on Mars', 'Send a simulated six-wheel rover across Mars and watch it plan its route and map the ground.'],
  'rover-arm': ['#/rover-arm', 'Move a robot arm', 'Drag a target and see the triangle maths that brings the arm to it.'],
  'space-invaders': ['#/space-invaders', 'An agent that learned Space Invaders', 'Play next to a recording of my trained agent: 684 points on average, against 152 for random play, from one training run.'],
  'object-seeking-robot': ['#/object-seeking-robot', 'Name an object, the robot finds it', 'How YOLOv8 and a depth picture take a simulated robot to the thing you asked for.'],
  'eureka-lite': ['#/eureka-lite', 'Rewards an LLM writes', 'Change the reward and watch small robots learn the right thing, or the wrong one.'],
  control: ['#/control', 'Control room', 'Who I am, what I work with and how to reach me.'],
};
export const TITLES = Object.fromEntries(Object.entries(PLACES).map(([id, [, t]]) => [id, t]));
