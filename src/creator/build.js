// THE BUILDING of a character from its recipe: a VRM file's bytes. Runs in a worker (worker.js), or on the page where a browser has no canvas for workers
import './shim.js';
import * as THREE from 'three';
import { make } from './base.js';
import { bake } from './bake.js';
import { specOf } from './spec.js';
import { PAINT } from './cloth.js';
import { KNOWN } from './recall.js';
import { letGo } from './letGo.js';
THREE.Cache.enabled = true; // (the free models are read again for each character: from memory)
export async function build(recipe, { size = 1024, keep = 30 } = {}, tell = () => {}) {
  PAINT.max = size; PAINT.keep = keep; KNOWN.most = keep * 3; const o = specOf(recipe); tell('clothes');
  const x = await make(o); tell('saving'); const b = await bake(x.file, x.v, x.h.group, o.hair, o.cup, x.f, o.id);
  letGo(x.v.scene); return { bytes: await b.arrayBuffer(), tris: x.tris };
}
