# nileshranjan404.github.io

My robotics page, built as one 3D world. It opens in a laboratory with my ball-following robot in the middle. You walk around the lab and use the things in it: wake the robot, take it apart, or go through an exhibit into its project. You can also drive the robot out of the door. Outside is one piece of land with a place for each project, a dark test arena lit only by the robot's LiDAR, and screens with photos and recordings of the real robot. The land is made of steel blocks that rise as the robot comes near, and its simulated LiDAR draws the map. The same content is also a normal page, under "Text version".

Live at https://nileshranjan404.github.io/

## What is where

- `index.html`, `assets/site.css`: the page. It reads fine without JavaScript or WebGL.
- `src/main.js`, `src/ui.js`: the dot background, project case studies and diagrams.
- `src/lab.js`, `src/scenes/`, `src/lib/`, `src/models/`: the 3D scenes. All scenes share one renderer and pause when off screen.
- `src/sim/`: the planner, ball tracker and room, with no graphics in them. The planner and tracker are ported from my [robot's code](https://github.com/NileshRanjan404/obstacle-avoidance-target-following) and use its settings. The rooms, boxes and sensor readings are simulated.
- `src/places.js`: the title and text of every place that can be shared. `tools/pages.mjs` writes `see/<place>/` from it, small pages with their own preview picture from `assets/share/` that open the place.
- `src/lib/progress.js`: downloads the lab's files and counts the real bytes for the loading line.
- `tools/build_robot_model.py`: makes `assets/models/robot.glb` from the robot's CAD files. The plates, clamps, wheels, servo and steering come from the CAD. The electronics are simple stand-ins drawn in `src/models/rover.js`.
- `src/scenes/hall.js`, `laboratory.js`, `screens.js`: the laboratory, its opening, the scan and the stations. The lab is imagined; the robot in it is built from its CAD files.
- `tools/build_lab.py`, `tools/pack_lab.py`: model the laboratory in Blender, bake its lighting into `assets/lab/`, and shrink the result. Six lighting circuits share two pictures, so each one can be dimmed on its own.
- `src/scenes/walk.js`, `things.js`, `inspect.js`: walking in the lab, the things you can use there, and the labels, signals and guide lines on the robot.
- `src/world/think.js`: one planner decision shown step by step, from the simulated scan to the chosen curve.
- `src/show.js`: "The lab thinks" (`#/show`), a film of about half a minute made live from the start-up, the drive and one real planner decision.
- `src/world/fly.js`, `src/world/whole.js` and `src/world/snow.js`: looking at the campus from above or freely all around (`#/world`, `#/world/free`), the ground of all nine plots for that view, and the snow.
- `src/world/campus.js` and `src/world/sky.js`: buildings, yards, cones and grass around the roads, and the evening sky.
- `src/models/fittings.js`: the robot's bolts, connectors and cables, placed from photos.
- `src/world/roadwork.js`: the test road outside: lamps, name gates, flood masts and the horizon.
- `src/lib/sound.js`: every sound is made in the browser. Sound is on from the start at full level. Browsers hold it back until the first click, key or tap, and the button remembers if you turn it off.
- `src/cut.js`: the loading screen. A laser cuts the robot's real plates as the bytes arrive. `tools/plates.mjs` takes the outlines from `robot.glb`, and `tools/code.mjs` writes down how large the lab's code is, so the count is real.
- `src/world/ball.js`: the yellow ball that rolls after the pointer in Explore. The robot follows it with the same 18-curve planner and stops 30 cm short, which is the design target of the real robot.
- `play/`: an old address that now leads to the driving part.
- `src/universe.js`: the addresses (`#/arena`, `#/terrarover` and so on), the panel with each place's controls, and the way between places.
- `src/world/`: the floor of blocks (`blocks.js`), where everything stands and the streets between (`land.js`), driving, rides and the LiDAR map (`roam.js`), the light and the camera (`field.js`), and one file per place. `arm.js` uses my inverse kinematics formula, `mars.js` my rover's wheel speed and steering formulas. All of them are browser simulations and say so on the page.

## Build and test

```
npm install
npm run build
npm test
```

The bundles in `assets/` are committed, because GitHub Pages serves this folder as it is.

The 3D graphics use [three.js](https://threejs.org) (MIT licence).
