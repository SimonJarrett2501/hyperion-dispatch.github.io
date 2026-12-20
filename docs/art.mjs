// RGB222, grouped by instrument role to preserve the map's palette indices.
export const PALETTE = Object.freeze([
  '#000000', '#000055', '#550055', '#005555', '#5555AA', '#555555', '#555500', '#AAAAAA',
  '#550000', '#AA0000', '#AA0055', '#AA5500', '#AA5555', '#AA55AA', '#AA55FF', '#FFFFAA',
  '#00FF00', '#005500', '#00AA00', '#55AA55', '#55FF55', '#00AA55', '#AAFFAA', '#55FFAA',
  '#0055AA', '#0055FF', '#00AAAA', '#00AAFF', '#00FFAA', '#55AAAA', '#55FFFF', '#AAFFFF',
  '#FF0000', '#FF0055', '#FF00AA', '#FF00FF', '#FF5500', '#00FF55', '#FFAA55', '#FFAA00',
  '#55AA00', '#55FF00', '#AAAA00', '#FFFF00', '#AAAA55', '#FFFF55', '#FFAAAA', '#FFAAFF',
  '#AA00AA', '#AA00FF', '#FF55AA', '#FF55FF', '#AAFF00', '#FF5555', '#AAFF55', '#00FFFF',
  '#0000AA', '#0000FF', '#5500AA', '#5500FF', '#5555FF', '#55AAFF', '#AAAAFF', '#FFFFFF'
]);

export const COLORS = Object.freeze({
  background: PALETTE[0], bg: PALETTE[0], panel: PALETTE[0], panelRaised: PALETTE[0],
  grid: PALETTE[3], border: PALETTE[29], rule: PALETTE[5], subdued: PALETTE[7],
  muted: PALETTE[7], text: PALETTE[15], orange: PALETTE[38], accentOrange: PALETTE[44],
  mint: PALETTE[22], cyan: PALETTE[29], amber: PALETTE[46], danger: PALETTE[53],
  industrial: PALETTE[7], agrarian: PALETTE[19], garrison: PALETTE[44], vacant: PALETTE[63]
});

export const SPECTRAL_COLORS = Object.freeze({
  O: PALETTE[61], B: PALETTE[62], A: PALETTE[31], F: PALETTE[63], G: PALETTE[15],
  K: PALETTE[38], M: PALETTE[53], L: PALETTE[36], T: PALETTE[12], Y: PALETTE[11],
  D: PALETTE[30], UNKNOWN: PALETTE[7]
});

export const SHIP_KEYS = Object.freeze(['AET','MANTA','GOLIATH','NEGEV','DAMOCLES','HERMES','KARAKUM','SAYAN']);
export const vesselIcon = key => './icons/' + key + '.png';
const webp = new Set(['GOLIATH','NEGEV','HERMES']);
export const vesselSource = key => './icons/ships/' + key + (webp.has(key) ? '.webp' : '.png');
export const SHIP_TEXTURE_SIZE = 512;
const vesselStamps = new Map();
export const vesselColor = selected => selected ? COLORS.orange : PALETTE[19];
export const vesselSelected = (ui,id) => !ui.shipCleared && id===ui.ship;

// The original drawings use green ink on white. Derive coverage before
// resampling, keeping detached details and a uniform margin on all sides.
function vesselMask(image){
  const w=image.naturalWidth,h=image.naturalHeight;
  const canvas=document.createElement('canvas');
  canvas.width=w;canvas.height=h;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(image,0,0);
  const pixels=ctx.getImageData(0,0,w,h),data=pixels.data;
  let left=w,top=h,right=-1,bottom=-1;
  for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i+=4){
    // Use luminance to account for chroma subsampling in the WebP sources.
    const luminance=(data[i]*77+data[i+1]*150+data[i+2]*29)/256;
    if(luminance>190||!data[i+3]){data[i+3]=0;continue;}
    left=Math.min(left,x);top=Math.min(top,y);
    right=Math.max(right,x);bottom=Math.max(bottom,y);
  }
  if(right<left)throw Error('Empty vessel silhouette');
  ctx.putImageData(pixels,0,0);
  return {canvas,left,top,width:right-left+1,height:bottom-top+1};
}

async function vesselStamp(mask,selected){
  const canvas=document.createElement('canvas'),size=SHIP_TEXTURE_SIZE;
  canvas.width=canvas.height=size;
  const ctx=canvas.getContext('2d');
  const {left,top,width,height}=mask;
  const scale=(size-16)/Math.max(width,height);
  const w=width*scale,h=height*scale;
  ctx.imageSmoothingQuality='high';
  ctx.drawImage(mask.canvas,left,top,width,height,(size-w)/2,(size-h)/2,w,h);
  ctx.globalCompositeOperation='source-in';
  ctx.fillStyle=vesselColor(selected);
  ctx.fillRect(0,0,size,size);
  // Keep registry HTML small even when many rows share a high-resolution sprite.
  const blob=await new Promise(resolve=>canvas.toBlob(resolve));
  return {canvas,url:blob?URL.createObjectURL(blob):canvas.toDataURL(),sizes:new Map()};
}

function stampFor(key, selected) {
  const stamps = vesselStamps.get(key);
  return selected ? stamps?.selected : stamps?.normal;
}

export const vesselSprite = (key,selected) => stampFor(key,selected).url;

export let stationIcon;
export async function loadVesselIcons(){
  stationIcon=new Image();stationIcon.src='./icons/HELIOS.png';await stationIcon.decode();
  await Promise.all(SHIP_KEYS.map(async key => {
    const image = new Image();
    let mask;
    try{
      image.src=vesselSource(key);
      await image.decode();
      mask=vesselMask(image);
    }catch{
      // A cached client can still open the terminal during a partial deployment.
      image.src=vesselIcon(key);
      await image.decode();
      mask={canvas:image,left:0,top:0,width:image.naturalWidth,height:image.naturalHeight};
    }
    const [normal,selected]=await Promise.all([vesselStamp(mask,false),vesselStamp(mask,true)]);
    vesselStamps.set(key,{normal,selected});
  }));
}

export const INSTRUMENT_BITMAP = Object.freeze([
  '................', '..........+.....', '............+...', '.......+.....+..',
  '........+.....+.', '..#.....#+......', '..##...##.......', '..###.##........',
  '...#####........', '....######......', '.....########...', '.......##.......',
  '......####......', '.....##..##.....', '....########....', '................'
]);

const HEADINGS = 16;
const paletteSet = new Set(PALETTE);
const masks = new Map();
const stamps = new Map();

function ink(value, fallback) {
  if (typeof value === 'number' && PALETTE[value]) return PALETTE[value];
  const hex = typeof value === 'string' && value.toUpperCase();
  return paletteSet.has(hex) ? hex : fallback;
}

// Rotate in the indexed raster. Canvas rotations would blend edge colors and
// make the outline lose contrast against dense star fields.
function getMask(key, grid, heading) {
  const maskKey = key + ':' + heading;
  if (masks.has(maskKey)) return masks.get(maskKey);
  const angle = heading * 2 * Math.PI / HEADINGS;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const size = 2 * Math.ceil(8 * (Math.abs(cos) + Math.abs(sin)) - 1e-8);
  const runs = { '#': [], '+': [] };
  for (let y = 0; y < size; y++) {
    let previous = '.';
    let start = 0;
    for (let x = 0; x <= size; x++) {
      const dx = x + 0.5 - size / 2;
      const dy = y + 0.5 - size / 2;
      const sourceX = Math.floor(cos * dx + sin * dy + 8);
      const sourceY = Math.floor(-sin * dx + cos * dy + 8);
      const pixel = x === size ? '.' : grid[sourceY]?.[sourceX] ?? '.';
      if (pixel === previous) continue;
      if (previous !== '.') runs[previous].push([start, y, x - start]);
      previous = pixel;
      start = x;
    }
  }
  const mask = { key: maskKey, size, base: runs['#'], detail: runs['+'] };
  masks.set(maskKey, mask);
  return mask;
}

function paint(ctx, mask, left, top, scale, color, accent) {
  ctx.fillStyle = color;
  for (const [x, y, width] of mask.base) {
    ctx.fillRect(left + x * scale, top + y * scale, width * scale, scale);
  }
  ctx.fillStyle = accent;
  for (const [x, y, width] of mask.detail) {
    ctx.fillRect(left + x * scale, top + y * scale, width * scale, scale);
  }
}

function getStamp(mask, color, accent) {
  const key = mask.key + color + accent;
  if (stamps.has(key)) return stamps.get(key);
  let canvas;
  if (typeof OffscreenCanvas === 'function') canvas = new OffscreenCanvas(mask.size, mask.size);
  else if (typeof document !== 'undefined') {
    canvas = document.createElement('canvas');
    canvas.width = canvas.height = mask.size;
  }
  const ctx = canvas?.getContext('2d');
  if (!ctx) return null;
  paint(ctx, mask, 0, 0, 1, color, accent);
  if (stamps.size >= 384) stamps.delete(stamps.keys().next().value);
  stamps.set(key, canvas);
  return canvas;
}

function draw(ctx, key, grid, x, y, options, defaultAccent) {
  if (!grid || !Number.isFinite(x) || !Number.isFinite(y)) return false;
  const scale = options.scale ?? 1;
  const rotation = options.rotation ?? 0;
  if (!(scale > 0) || !Number.isFinite(scale) || !Number.isFinite(rotation)) return false;
  const heading = (Math.round(rotation * HEADINGS / (2 * Math.PI)) % HEADINGS + HEADINGS) % HEADINGS;
  const mask = getMask(key, grid, heading);
  const color = ink(options.color, COLORS.mint);
  const accent = ink(options.accent, defaultAccent);
  const size = Math.max(1, Math.round(mask.size * scale));
  const left = Math.round(x - size / 2);
  const top = Math.round(y - size / 2);
  const stamp = getStamp(mask, color, accent);
  if (stamp) {
    const smoothing = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(stamp, left, top, size, size);
    ctx.imageSmoothingEnabled = smoothing;
  } else {
    const fill = ctx.fillStyle;
    paint(ctx, mask, left, top, scale, color, accent);
    ctx.fillStyle = fill;
  }
  return true;
}

/** Draw the full silhouette at its existing map scale. */
export function drawVessel(ctx, key, x, y, {scale=1,color,selected=color===COLORS.orange}={}){
  const stamp = stampFor(key,selected);
  if(!stamp)return false;
  const size = Math.max(1,Math.round(40*scale));
  // Threshold the alpha at the final map size so resampling cannot tint the edges.
  if (!stamp.sizes.has(size)) {
    const icon = document.createElement('canvas');
    icon.width = icon.height = size;
    const g = icon.getContext('2d');
    g.imageSmoothingQuality='high';
    g.drawImage(stamp.canvas,0,0,size,size);
    const pixels = g.getImageData(0,0,size,size);
    for(let i=3;i<pixels.data.length;i+=4) pixels.data[i]=pixels.data[i]>=128 ? 255 : 0;
    g.putImageData(pixels,0,0);
    stamp.sizes.set(size,icon);
  }
  ctx.drawImage(stamp.sizes.get(size),Math.round(x-size/2),Math.round(y-size/2));
  return true;
}

/** A generic tracking dish for the instrument, independent of in-world heraldry. */
export function drawInstrument(ctx, centerX, centerY, options = {}) {
  return draw(ctx, 'DISH', INSTRUMENT_BITMAP, centerX, centerY, options, COLORS.orange);
}
