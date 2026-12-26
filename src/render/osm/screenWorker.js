// The big screens' pictures, drawn beside the game instead of in it (wideScreens.js asks, screenArt.js draws).
import { paintScreen } from './screenArt.js';

const canvases = new Map(); // a feed's number -> its canvas
onmessage = ({ data: { id, W, H, t, phase, hour, back } }) => {
  let c = canvases.get(id);
  // (kept in plain memory: the graphics chip is the game's)
  if (!c) { const cv = new OffscreenCanvas(W, H); canvases.set(id, (c = cv.getContext('2d', { willReadFrequently: true }))); }
  paintScreen(c, W, H, t, phase, hour);
  // (its bare pixels, the lowest row first, as the chip wants them: a tenth of a millisecond to send, where a canvas or a
  // finished picture waits for the browser's own painter)
  const d = c.getImageData(0, 0, W, H).data, row = W * 4, px = back || new Uint8Array(row * H);
  for (let y = 0; y < H; y++) px.set(d.subarray(y * row, (y + 1) * row), (H - 1 - y) * row);
  postMessage({ id, px }, [px.buffer]);
};
