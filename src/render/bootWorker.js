import { hullMaps, foamMap } from './bootMaps.js';

self.onmessage = ({ data }) => {
  const out = data.foam ? { foam: foamMap(data.foam) } : hullMaps();
  self.postMessage({ id: data.id, out }, Object.values(out).map((a) => a.buffer));
};
