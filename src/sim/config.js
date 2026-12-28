// The real robot's numbers, copied from src/agv_follower/config/agv.yaml in the robot's repo.
// Metres, seconds and degrees. Frame: x forward, y left, origin under the centre of the rear axle.
export const ROBOT = {
  wheelbase: 0.14, maxSteer: 11, front: 0.205, rear: 0.045, width: 0.28,
  laserX: 0.08, laserMax: 4, wheelRadius: 0.035,
  steerRate: 200 / 4.4,               // firmware servo limit / linkage ratio, degrees at the wheels
  cameraX: 0.205, hfov: 37.7, imageW: 640, imageH: 480,
};

export const PLAN = {
  rate: 20, arcs: 17,                 // 17 evenly spread curves + 1 aimed at the target = 18
  stopDistance: 0.30, stopHysteresis: 0.05,
  maxSpeed: 0.383, minSpeed: 0.15, speedGain: 1.343, decel: 0.8,
  margin: 0.062, buffer: 0.10, horizon: 1.246, step: 0.05,
  squeezeMargin: 0.02, squeezeBuffer: 0.05,
  wGoal: 1, wBlock: 2.503, wClear: 0.176, wSmooth: 0, clearRef: 0.51,
  escapeLen: 0.65, escapeCheck: 0.161, wTrap: 1.718,
  leadTime: 0.402, stillSpeed: 0.05, maxExtrapolation: 2,
  memoryMoving: 2.898, memoryStill: 4.361,
  searchSpeed: 0.285, searchCircleRoom: 1.881, ballKeepout: 0.216, keepoutFresh: 1.657,
};

export const BALL_DIAMETER = 0.07;
