import * as THREE from 'three';

const _c1 = new THREE.Color(), _c2 = new THREE.Color();

// the player's rim light: the VRM's own MToon rim, tinted by the street's sun and strengthened at golden hour.
// After dark it turns into a neon edge, lit by itself: MToon's street rim is multiplied by the light reaching the
// figure, which at night is so little that a dark outfit went to a black cut-out against the lit street
export function charLight(view, low, night = 0) {
  const ch = view.walk.ch;
  if (ch !== view.rimCh) {
    view.rimCh = ch; view.rimMats = [];
    ch?.root.traverse((o) => {
      if (!o.isMesh) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (!m?.isMToonMaterial || m.userData.rim0) continue;
        m.userData.rim0 = { c: m.parametricRimColorFactor.clone(), p: m.parametricRimFresnelPowerFactor, l: m.parametricRimLiftFactor, x: m.rimLightingMixFactor };
        view.rimMats.push(m);
      }
    });
  }
  const on = low > 0.5, nk = on ? THREE.MathUtils.smoothstep(night, 0.35, 0.85) : 0;
  // (the neon: a cool cyan-violet, the colour the signs throw on the street; the city's own glow)
  _c2.setRGB(0.35, 0.5, 0.95).multiplyScalar(nk);
  const st = (view.rimState ||= {});
  st.on = on; st.pow = on ? 4 + 1.5 * nk : null; st.lift = on ? 0.02 : null; st.mix = on ? 1 - 0.85 * nk : null; // (a tight edge, not a wash)
  for (const m of view.rimMats) {
    const r = m.userData.rim0;
    m.parametricRimColorFactor.copy(r.c).add(_c1.copy(view.sun.color).multiplyScalar(0.16 * Math.max(0, view.streetRim) * low * (1 - nk))).add(_c2);
    m.parametricRimFresnelPowerFactor = on ? (nk > 0 ? st.pow : Math.min(r.p || 5, 4)) : r.p;
    m.parametricRimLiftFactor = on ? (nk > 0 ? st.lift : Math.max(r.l || 0, 0.02)) : r.l;
    m.rimLightingMixFactor = on ? st.mix : r.x;
    m.userData.rimState = st;
  }
}
