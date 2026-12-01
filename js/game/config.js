export const PHYSICS = Object.freeze({
  radius: 0.62,
  gravity: 23,
  slope: 0.095,
  startSpeed: 19,
  maxSpeed: 43,
  forwardAcceleration: 0.43,
  lateralSpeed: 10,
  steeringAcceleration: 54,
  damping: 4.2,
  minSensitivity: 0.5,
  airSteering: 0.67,
  fallDepth: 11,
  step: 1 / 120,
});

export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
export const speedAt = (distance, p = PHYSICS) => Math.min(p.maxSpeed,
  Math.sqrt(p.startSpeed ** 2 + 2 * p.forwardAcceleration * Math.max(0, distance)));
