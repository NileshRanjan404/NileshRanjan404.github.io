# nileshranjan404.github.io

My robotics page. It opens in a 3D laboratory with my ball-following robot in the middle. You can scan the lab with the robot's LiDAR beam, visit the project stations, turn the robot around, take it apart, and try browser versions of its obstacle avoidance and target following.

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

## Build and test

```
npm install
npm run build
npm test
```

The bundles in `assets/` are committed, because GitHub Pages serves this folder as it is.

The 3D graphics use [three.js](https://threejs.org) (MIT licence).
