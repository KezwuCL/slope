import * as THREE from 'three';
import { PHYSICS as P, clamp } from './config.js';

export class ChaseCamera {
  constructor(camera) {
    this.camera = camera;
    this.target = new THREE.Vector3();
    this.desired = new THREE.Vector3();
    this.look = new THREE.Vector3();
    this.lastS = this.lastX = 0;
    this.lean = 0;
    this.shake = 0;
    this.snap = true;
  }

  update(dt, track, s, x, height, speed, steer, reduced, attract = 0) {
    const origin = track.origin;
    const behind = Math.max(8.5, 6.6 / Math.max(0.48, this.camera.aspect));
    const ahead = 12 + speed * 0.1;
    const center = track.centerAt(s);
    const rise = Math.max(0, height - 0.65) * 0.47;
    this.desired.set(track.centerAt(s - behind) - origin.x + (x - center) * 0.72 + attract,
      5.5 + rise - P.slope * (s - behind - origin.s), behind + origin.s - s);
    this.look.set(track.centerAt(s + ahead) - origin.x + (x - center) * 0.34,
      0.9 + rise - P.slope * (s + ahead - origin.s), origin.s - s - ahead);
    if (this.lastS !== origin.s || this.lastX !== origin.x) {
      const dx = this.lastX - origin.x;
      const ds = origin.s - this.lastS;
      this.camera.position.x += dx;
      this.camera.position.y += P.slope * ds;
      this.camera.position.z += ds;
      this.target.x += dx;
      this.target.y += P.slope * ds;
      this.target.z += ds;
    }
    this.lastS = origin.s;
    this.lastX = origin.x;
    const blend = this.snap ? 1 : 1 - Math.exp(-dt * 7.5);
    this.snap = false;
    this.camera.position.lerp(this.desired, blend);
    this.target.lerp(this.look, blend);
    this.lean += ((reduced ? 0 : clamp(-track.headingAt(s + 7) * 0.46 - steer * 0.027, -0.12, 0.12)) - this.lean) * blend;
    this.camera.up.set(Math.sin(this.lean), Math.cos(this.lean), 0);
    this.camera.lookAt(this.target);
    this.shake *= Math.exp(-dt * 8);
    if (!reduced && this.shake > 0.004) {
      this.camera.rotateZ(this.shake * Math.sin(this.shake * 56));
      this.camera.rotateX(this.shake * Math.cos(this.shake * 41) * 0.4);
    }
    const fov = 55 + (speed - P.startSpeed) / (P.maxSpeed - P.startSpeed) * 8;
    const adjusted = this.camera.fov + (fov - this.camera.fov) * blend;
    if (Math.abs(adjusted - this.camera.fov) > 0.015) {
      this.camera.fov = adjusted;
      this.camera.updateProjectionMatrix();
    }
  }
}
