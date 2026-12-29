# nileshranjan404.github.io

My robotics page, built as one 3D world. It opens in a laboratory with my ball-following robot in the middle. You can take the robot apart, open the door to a dark test arena lit only by the robot's LiDAR, and enter a place for each project. The places share one floor of steel blocks, and a wall of light rebuilds it each time you move on. The same content is also a normal page, under "Text version".

Live at https://nileshranjan404.github.io/

## What is where

- `index.html`, `assets/site.css`: the page. It reads fine without JavaScript or WebGL.
- `src/main.js`, `src/ui.js`: the dot background, project case studies and diagrams.
- `src/lab.js`, `src/scenes/`, `src/lib/`, `src/models/`: the 3D scenes. All scenes share one renderer and pause when off screen.
- `src/sim/`: the planner, ball tracker and room, with no graphics in them. The planner and tracker are ported from my [robot's code](https://github.com/NileshRanjan404/obstacle-avoidance-target-following) and use its settings. The rooms, boxes and sensor readings are simulated.
- `tools/build_robot_model.py`: makes `assets/models/robot.glb` from the robot's CAD files. The plates, clamps, wheels, servo and steering come from the CAD. The electronics are simple stand-ins drawn in `src/models/rover.js`.
- `src/scenes/hall.js`, `laboratory.js`, `screens.js`: the laboratory, its opening, the scan and the stations. The lab is imagined; the robot in it is built from its CAD files.
- `tools/build_lab.py`, `tools/pack_lab.py`: model the laboratory in Blender, bake its lighting into `assets/lab/`, and shrink the result. Six lighting circuits share two pictures, so each one can be dimmed on its own.
- `play/`: a 3D version of the robot that you can drive around boxes.

- `src/universe.js`: the addresses (`#/arena`, `#/terrarover` and so on), the panel with each place's controls, and the way between places.
- `src/world/`: the floor of blocks (`blocks.js`), the director that moves the light and the camera (`field.js`), and one file per place. `arm.js` uses my inverse kinematics formula, `mars.js` my rover's wheel speed and steering formulas. All of them are browser simulations and say so on the page.

## Build and test

```
npm install
npm run build
npm test
```

The bundles in `assets/` are committed, because GitHub Pages serves this folder as it is.

The 3D graphics use [three.js](https://threejs.org) (MIT licence).
