/**
 * The single colour source for the whole game (see docs/ART_BIBLE.md).
 * Materials, lights, fog, particles and UI all read from here.
 */
export const Palette = {
  // sky & shadow
  twilight: 0x1b1f4a,
  twilightDeep: 0x0f1233,
  duskViolet: 0x3a2a6a,
  horizonRose: 0xc8577a,
  horizonGold: 0xf3a55a,
  shadow: 0x2a1e3a,

  // architecture
  plaster: 0xeed9b6,
  plasterWarm: 0xe8c9a0,
  terracotta: 0xc96f4a,
  terracottaDark: 0x8e4a32,
  adobe: 0xd99a6c,
  stone: 0x9a8f8a,
  stoneDark: 0x5f5763,
  wood: 0x7a4a2c,
  woodDark: 0x4a2c1c,
  cobble: 0x6d6070,

  // painted colours
  teal: 0x1f7a78,
  tealLight: 0x3fb7b0,
  rose: 0xd9467a,
  pink: 0xf06292,
  violet: 0x7e3fb0,
  cobalt: 0x2a5fa8,
  sky: 0x2fa4d7,
  leaf: 0x3e8e4e,
  lime: 0x8bc34a,
  mustard: 0xf2b134,
  scarlet: 0xc8352b,
  orange: 0xe4572e,
  cream: 0xf4e7ce,

  // light
  marigold: 0xff9a1f,
  marigoldDeep: 0xff7a00,
  candle: 0xffc75a,
  candleHot: 0xffe3a3,
  moon: 0xcfe0ff,
  spiritCyan: 0x7ef0e0,
  spiritViolet: 0xa070ff,
} as const;

export type PaletteKey = keyof typeof Palette;

/** Papel picado / bunting rotation, in the order banners cycle through. */
export const FestiveColours: number[] = [
  Palette.rose,
  Palette.mustard,
  Palette.teal,
  Palette.violet,
  Palette.orange,
  Palette.sky,
  Palette.lime,
  Palette.pink,
];

export function css(hex: number, alpha = 1): string {
  const r = (hex >> 16) & 255;
  const g = (hex >> 8) & 255;
  const b = hex & 255;
  return alpha >= 1 ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${alpha})`;
}
