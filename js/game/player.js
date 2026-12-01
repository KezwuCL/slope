import * as THREE from 'three';
import { PHYSICS as P, clamp, speedAt } from './config.js';

export class Player {
  constructor(scene) {
    this.mesh = new THREE.Mesh(
      new THREE.SphereGeometry(P.radius, 32, 20),
      new THREE.MeshStandardMaterial({
        color: 0x4fffd6, emissive: 0x0aaa75, emissiveIntensity: 0.8, metalness: 0.25, roughness: 0.24,
      }),
    );
    const rings = new THREE.TorusGeometry(P.radius * 0.995, 0.033, 7, 48);
    const accent = new THREE.MeshBasicMaterial({ color: 0xe1fff6 });
    const first = new THREE.Mesh(rings, accent);
    first.rotation.x = 0.73;
    const second = new THREE.Mesh(rings, accent);
    second.rotation.y = 1.12;
    this.mesh.add(first, second);
    scene.add(this.mesh);
    this.axis = new THREE.Vector3();
    this.rotation = new THREE.Quaternion();
    this.reset();
  }

  reset() {
    this.s = this.x = this.vx = this.vy = 0;
    this.y = P.radius;
    this.speed = P.startSpeed;
    this.grounded = true;
    this.cue = '';
    this.mesh.visible = true;
    this.mesh.quaternion.identity();
  }

  step(dt, steer, sensitivity, time, track) {
    const nextS = this.s + this.speed * dt;
    const oldPiece = track.at(this.s);
    const piece = track.at(nextS);
    const headingVelocity = track.headingAt(nextS, piece) * this.speed;
    const oldHeadingVelocity = track.headingAt(this.s, oldPiece) * this.speed;
    const acceleration = steer * sensitivity * P.steeringAcceleration * (this.grounded ? 1 : P.airSteering);
    this.vx = clamp(this.vx + (acceleration - P.damping * this.vx) * dt -
      (headingVelocity - oldHeadingVelocity) * 0.28, -P.lateralSpeed, P.lateralSpeed);
    const dx = track.centerAt(nextS, piece) - track.centerAt(this.s, oldPiece) + this.vx * dt;
    const ds = nextS - this.s;
    this.s = nextS;
    this.x += dx;
    this.speed = speedAt(nextS);
    const height = track.support(piece, this.s, this.x, time);
    const bottom = this.y - P.radius;
    const risingDeck = this.grounded && height >= bottom - 0.0001;

    if (risingDeck) {
      this.y = height + P.radius;
      this.vy = this.speed * piece.rise / (piece.end - piece.start);
    } else {
      const wasGrounded = this.grounded;
      this.grounded = false;
      if (wasGrounded && this.vy > 0.5) this.cue = 'jump';
      this.y += this.vy * dt - P.gravity * dt * dt / 2;
      this.vy -= P.gravity * dt;
      if (this.vy <= 0 && bottom >= height - 0.0001 && this.y - P.radius <= height) {
        if (this.vy < -2) this.cue = 'land';
        this.y = height + P.radius;
        this.vy = this.speed * piece.rise / (piece.end - piece.start);
        this.grounded = true;
      }
    }

    this.axis.set(-ds, P.slope * dx, -dx).normalize();
    this.rotation.setFromAxisAngle(this.axis, Math.hypot(ds, dx) / P.radius * (this.grounded ? 1 : 0.72));
    this.mesh.quaternion.premultiply(this.rotation);
    if (track.hitsBlock(piece, this.s, this.x, this.y)) return 'You hit a block';
    if (this.y < -P.fallDepth) return 'You fell off the track';
    return '';
  }

  place(origin) {
    this.mesh.position.set(this.x - origin.x, this.y - P.slope * (this.s - origin.s), origin.s - this.s);
  }
}
