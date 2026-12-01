import * as THREE from 'three';

export class GameRenderer {
  constructor(canvas, stage, quality, onLost) {
    this.canvas = canvas;
    this.stage = stage;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x060a16);
    this.scene.fog = new THREE.FogExp2(0x0a1224, 0.014);
    this.camera = new THREE.PerspectiveCamera(57, 1, 0.15, 500);
    this.sun = new THREE.DirectionalLight(0xc3ebff, 2.15);
    this.sun.shadow.mapSize.set(1024, 1024);
    Object.assign(this.sun.shadow.camera, { left: -16, right: 16, top: 23, bottom: -23, far: 75 });
    this.sun.shadow.camera.updateProjectionMatrix();
    this.sun.shadow.normalBias = 0.045;
    this.scene.add(new THREE.HemisphereLight(0x87affc, 0x242039, 1.65), this.sun, this.sun.target);
    // Probe first so Three does not log an initialization error when WebGL is unavailable.
    const context = canvas.getContext('webgl2', { antialias: quality.antialias, alpha: false });
    if (!context) throw new Error('WebGL 2 unavailable');
    this.renderer = new THREE.WebGLRenderer({ canvas, context, antialias: quality.antialias });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    canvas.addEventListener('webglcontextlost', event => {
      event.preventDefault();
      onLost();
    });
    this.applyQuality(quality);
    new ResizeObserver(() => this.resize()).observe(stage);
  }

  applyQuality(quality) {
    this.quality = quality;
    this.renderer.shadowMap.enabled = quality.shadows;
    this.sun.castShadow = quality.shadows;
    this.camera.far = quality.drawDistance + 34;
    this.scene.fog.density = 2.2 / quality.drawDistance;
    this.resize();
  }

  resize() {
    this.dpr = window.devicePixelRatio || 1;
    this.renderer.setPixelRatio(Math.min(this.dpr, this.quality.maxPixelRatio));
    this.renderer.setSize(this.canvas.clientWidth, this.canvas.clientHeight, false);
    this.camera.aspect = Math.max(this.canvas.clientWidth, 1) / Math.max(this.canvas.clientHeight, 1);
    this.camera.updateProjectionMatrix();
  }

  draw(target) {
    if ((window.devicePixelRatio || 1) !== this.dpr) this.resize();
    if (this.quality.shadows) {
      this.sun.position.copy(target).add(this.lightOffset ??= new THREE.Vector3(-7, 15, -7));
      this.sun.target.position.copy(target);
    }
    this.renderer.render(this.scene, this.camera);
  }
}
