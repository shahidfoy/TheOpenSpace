import * as THREE from 'three';

// THE SUN'S SHADOWS IN THE STREETS. One map over 220 m gave every shadow a texel of 11 cm: a hand, a railing or a wire
// left a smudge or nothing. So there are two maps side by side in one picture: the wide one (220 m, drawn again only every few
// frames: a building's shadow doesn't hurry), and one of a sixth of its width round you, drawn every frame, with a texel
// under 2 cm. Both look along the same sun at the same middle, so a point's place in the near map is its place in the wide
// one times six: no material has to know there are two. It is settled in three's own getShadow(), which the toon materials, the
// characters' MToon and the terrain all call, and the number of lights never changes (that would recompile the street).
const SPAN = 220, DEEP = 1399, K = 6; // (m across, m along the sun's way, wide over near)

// (a negative radius says: this light's map holds the two. Any other light, in Eden or on Mars, is drawn as three does it)
// (one way in and one way out: Direct3D's compiler frets over slopes taken past an early return)
const TWO = /* glsl */ `
		float getShadow( sampler2DShadow shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
			float s = 1.0;
			if ( shadowIntensity <= 0.0 ) s = 1.0; // (under cloud and at night: earthView.shade)
			else if ( shadowRadius < 0.0 ) {
				vec3 c = shadowCoord.xyz, span = vec3( ${SPAN.toFixed(1)}, ${SPAN.toFixed(1)}, ${DEEP.toFixed(1)} );
				vec3 n = cross( dFdx( c * span ), dFdy( c * span ) );
				float edge = max( abs( c.x - 0.5 ), abs( c.y - 0.5 ) ) * 2.0, wide = smoothstep( 0.88, 0.98, edge * ${K.toFixed(1)} );
				float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2, a = 0.0, b = 0.0;
				vec2 tx = vec2( 0.5, 1.0 ) / shadowMapSize;
				if ( wide < 1.0 ) {
					vec3 q = vec3( ( c.xy - 0.5 ) * ${K.toFixed(1)} + 0.5, c.z + shadowBias ); q.x = 0.5 + q.x * 0.5;
					a = ${[0, 1, 2, 3, 4].map((i) => `texture( shadowMap, q + vec3( vogelDiskSample( ${i}, 5, phi ) * tx * - shadowRadius, 0.0 ) )`).join(' + ')};
				}
				if ( wide > 0.0 && edge < 0.995 ) {
					// (its texels are six times the size, so a surface is held six times as far off its own shadow: by the way it
					// faces, taken from the picture, as the near map's own small push is already in the coordinate)
					c += n * ( ( n.z > 0.0 ? - 1.0 : 1.0 ) / max( length( n ), 1e-9 ) * ${(SPAN * 1.1).toFixed(1)} / shadowMapSize.x ) / span;
					vec3 q = vec3( clamp( c.x * 0.5, 2.0 * tx.x, 0.5 - 2.0 * tx.x ), c.y, c.z - 0.0003 );
					b = ${[0, 1, 2, 3, 4].map((i) => `texture( shadowMap, q + vec3( vogelDiskSample( ${i}, 5, phi ) * tx, 0.0 ) )`).join(' + ')};
				}
				s = mix( a * 0.2, mix( b * 0.2, 1.0, smoothstep( 0.92, 0.995, edge ) ), wide ); // (and past the last of it, open sun, not a line across the street)
				if ( c.z > 1.0 ) s = 1.0;
				s = mix( 1.0, s, shadowIntensity );
			} else s = getShadowOne( shadowMap, shadowMapSize, shadowIntensity, shadowBias, shadowRadius, shadowCoord );
			return s;
		}
`;
{
  const C = THREE.ShaderChunk, src = C.shadowmap_pars_fragment, a = 'float getShadow( sampler2DShadow', b = '#elif defined( SHADOWMAP_TYPE_VSM )';
  const at = src.indexOf(a), end = src.indexOf(b, at);
  if (at < 0 || end < 0) console.warn('street shadows: three has changed its shadow chunk');
  else C.shadowmap_pars_fragment = `${src.slice(0, at)}float getShadowOne( sampler2DShadow${src.slice(at + a.length, end)}${TWO}\n\t${src.slice(end)}`;
}

const _d = new THREE.Vector3(), _t = new THREE.Vector3(), _p = new THREE.Vector3();
const box = (h) => new THREE.OrthographicCamera(-h, h, h, -h, 1, 1 + DEEP);

export class StreetShadow extends THREE.LightShadow {
  constructor(quality, light, k = 1) {
    super(box(SPAN / 2));
    this.light = light;
    this.near = box(SPAN / 2 / K);
    this.near.updateProjectionMatrix();
    this._frameExtents.set(2, 1);
    this.views = [new THREE.Vector4(0, 0, 1, 1), new THREE.Vector4(1, 0, 1, 1)];
    this.nearFrustum = new THREE.Frustum();
    this.nearMatrix = new THREE.Matrix4();
    this.at = new THREE.Vector3(1e9, 0, 0); this.dir = new THREE.Vector3();
    this.all = true; this.wait = 0;
    this.bias = -0.00002;
    this.radius = -1.3;
    this.setQuality(quality, k);
  }
  // (returns nothing to redo: three makes the map again when it finds it gone)
  setQuality(q, k = 1) {
    const s = Math.max(1024, Math.round((q === 'mobile' || q === 'low' ? 1024 : 2048) * k / 256) * 256);
    if (this.mapSize.x === s && this.every) return;
    this.mapSize.setScalar(s);
    this.normalBias = (SPAN / K / s) * 1.4;
    this.every = q === 'ultra' ? 3 : q === 'mobile' || q === 'low' ? 2 : 4; // (a phone draws shadows in every other picture only: earthView.shade)
    this.map?.dispose(); this.map = null; this.drawn = false;
  }
  // (three asks how many views to draw before anything else, so this is where it is settled which)
  getViewportCount() {
    if (!this.settled) this.settle();
    this.settled = false;
    return this.all ? 2 : 1;
  }
  // (flatScene.js asks first, to list only what these maps can hold)
  settle() {
    const light = this.light;
    _t.setFromMatrixPosition(light.target.matrixWorld);
    _d.setFromMatrixPosition(light.matrixWorld).sub(_t).normalize();
    // the wide map again: every few frames, or when you have moved on (or been set down elsewhere), or the sun has
    this.all = !this.drawn || --this.wait <= 0 || _t.distanceToSquared(this.at) > 16 || _d.dot(this.dir) < 0.99999;
    this.drawn = this.settled = true;
  }
  // can a thing of this size and place throw a shadow into what is drawn this time? (the wide map: a square, so its corner)
  holds(s) {
    if (!this.all) return this.nearFrustum.intersectsSphere(s);
    const x = s.center.x - _t.x, y = s.center.y - _t.y, z = s.center.z - _t.z, a = x * _d.x + y * _d.y + z * _d.z, r = s.radius + SPAN * 0.7072 + 1;
    return x * x + y * y + z * z - a * a < r * r;
  }
  updateMatrices() {
    if (this.all) {
      this.wait = this.every; this.at.copy(_t); this.dir.copy(_d);
      const C = this.camera, texel = SPAN / this.mapSize.x;
      C.position.copy(_t).addScaledVector(_d, 700); C.lookAt(_t);
      // stepped by whole texels of the wide map (six of the near one's), or the edges crawl as the maps follow you
      _p.copy(C.position).applyQuaternion(C.quaternion.clone().invert());
      _p.x = Math.round(_p.x / texel) * texel; _p.y = Math.round(_p.y / texel) * texel;
      C.position.copy(_p.applyQuaternion(C.quaternion));
      C.updateMatrixWorld();
      this._updateMatrix(C, this.matrix, this._frustum);
      this.near.position.copy(C.position); this.near.quaternion.copy(C.quaternion); this.near.updateMatrixWorld();
      this._updateMatrix(this.near, this.nearMatrix, this.nearFrustum);
    }
    // (three clears the whole picture before it draws; on the frames between, only the near half)
    const M = this.map, s = this.mapSize.x;
    M.scissorTest = !this.all; M.scissor.set(s, 0, s, s);
  }
  isNear(face) { return !this.all || face === 1; }
  getCamera(face) { return this.isNear(face) ? this.near : this.camera; }
  getFrustum(face) { return this.isNear(face) ? this.nearFrustum : this._frustum; }
  getViewport(face) { return this.views[this.isNear(face) ? 1 : 0]; }
}

// WHERE FEET AND WHEELS MEET THE GROUND: a soft patch of shade under everyone near you and under the cars, on every
// tier. It is what keeps them on the street at night and under cloud, when nothing casts a shadow; in the sun it is
// only the darkness under a car. One draw call of flat quads that multiply what lies beneath them.
const MAX = 72;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _g = new THREE.Quaternion(), _w = new THREE.Vector3();
export class GroundShade {
  constructor(scene) {
    const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.k = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3); // (its size in metres, and how dark: over 1, a person)
    geo.setAttribute('aK', this.k);
    this.mat = new THREE.ShaderMaterial({
      name: 'ground-shade', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
      blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: /* glsl */ `attribute vec3 aK; varying vec3 vK; varying vec2 vP;
        void main() { vK = aK; vP = position.xz * aK.xy; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `varying vec3 vK; varying vec2 vP;
        void main() {
          float a;
          if (vK.z > 1.0) { float r = length(vP / vK.xy) * 2.0; a = (vK.z - 1.0) * (1.0 - smoothstep(0.1, 1.0, r)); }
          else { vec2 h = vK.xy * 0.5 - 0.62, q = max(abs(vP) - h, 0.0); a = vK.z * (1.0 - smoothstep(0.0, 0.62, length(q))); }
          gl_FragColor = vec4(mix(vec3(1.0), vec3(0.21, 0.2, 0.28), a), 1.0);
        }`,
    });
    this.mesh = new THREE.InstancedMesh(geo, this.mat, MAX);
    this.mesh.name = 'ground-shade'; this.mesh.frustumCulled = false; this.mesh.renderOrder = 4; this.mesh.count = 0; this.mesh.visible = false;
    scene.add(this.mesh);
  }
  put(x, y, z, q, w, l, k) {
    const i = this.mesh.count;
    if (i >= MAX || k <= 0.01) return;
    this.mesh.setMatrixAt(i, _m.compose(_w.set(x, y, z), q, _s.set(w, 1, l)));
    this.k.setXYZ(i, w, l, k); this.mesh.count = i + 1;
  }
  update(view, focus, on) {
    const M = this.mesh;
    M.visible = on; M.count = 0;
    if (!on) return;
    const sun = view.sunCasts, man = sun ? 0.3 : 0.62, car = sun ? 0.75 : 0.85, W = view.walk, D = view.drive, L = view.life;
    const person = (p, yaw, y, k) => this.put(p.x, y + 0.03, p.z, _q.setFromAxisAngle(_up, yaw), 0.95, 0.8, 1 + man * k);
    if (W.active && W.ctrl) { // (it stays on the ground when he jumps, and pales as he rises)
      const p = W.ctrl.pos, y = view.standAtXZ?.(p.x, p.z, p.y) ?? p.y, up = p.y - y;
      person(p, 0, Math.abs(up) < 3 ? y : p.y, up > 0.05 && up < 3 ? 1 - up / 3 : 1);
    }
    const auto = (c) => {
      const g = c.group;
      if (!g || !g.visible || c.spec?.boat || c.flood != null) return;
      const d = Math.hypot(g.position.x - focus.x, g.position.z - focus.z);
      if (d > 90) return;
      const l = c.len || 4.4, thin = c.spec?.pedal || /bike|moto|scooter|cycle/i.test(c.type || '');
      g.getWorldQuaternion(_g);
      this.put(g.position.x, g.position.y + 0.04, g.position.z, _g, thin ? 1.3 : l > 7.5 ? 3.3 : 2.4, l + 0.5, car * (thin ? 0.6 : 1) * (1 - THREE.MathUtils.smoothstep(d, 60, 90)));
    };
    if (D.active && D.car) auto(D.car);
    for (const c of D.parked || []) auto(c);
    for (const c of L?.cars || []) if (c.live) auto(c);
    for (const p of L?.peds || []) {
      const d = Math.hypot(p.pos.x - focus.x, p.pos.z - focus.z);
      if (d < 45 && (!(p.down > 0) || (p.rag && p.rag.x[7] < p.pos.y + 1))) person(p.pos, p.yaw || 0, p.pos.y, 1 - THREE.MathUtils.smoothstep(d, 30, 45));
    }
    M.instanceMatrix.needsUpdate = true; this.k.needsUpdate = true;
  }
}
