// Each RGB222 channel has four equally spaced levels. Quantize after drawing
// so orbital lines, fading rings and scaled sprites share the same color grid.
const channel = Uint8Array.from({length:256}, (_, value) => 85 * Math.round(value / 85));

export function quantize(frame) {
  const pixels = frame.data;
  for (let i = 0; i < pixels.length; i += 4) {
    pixels[i] = channel[pixels[i]];
    pixels[i + 1] = channel[pixels[i + 1]];
    pixels[i + 2] = channel[pixels[i + 2]];
  }
  return frame;
}
