/* The landscape's two moods: sunrise and night are one scene, lerped by a
   theme value from 0 (sunrise) to 1 (night). Values come from the
   prototype's PAL (design/landscape-prototype/app.js). The scene renders
   as r128 did: colour management off and linear output, so hex values mix
   exactly as in the approved prototype; only the light units changed in
   r155+, so the prototype's intensities are multiplied by π (LIGHT below).
   Colours are plain hex numbers: scene.ts builds THREE.Color objects after
   turning colour management off. */

export type Mood = {
  band: number; // how far a band's plate fades toward the sky colour
  bg: number; // the sky colour columns fade toward when they rank low
  hs: number; hg: number; hi: number; // hemisphere sky, ground, intensity
  em: number; // extra emissive on a lit (well-ranked) column
  em0: number; // emissive floor of every column
  rim: number; ri: number; // back light
  mote: number; moteOpacity: number;
  mute: number; // how far a low-ranked column fades toward bg
  sh: number; // ground shadow opacity (scaled by the sun, so none at night)
};

export const PAL: { sunrise: Mood; night: Mood } = {
  sunrise: {
    band: 0.55, bg: 0x2b1866, hs: 0xffd6e8, hg: 0x2a1660, hi: 0.75,
    em: 0.28, em0: 0.06, rim: 0x6fd0ff, ri: 0.7, mote: 0xffd9a8, moteOpacity: 0.65, mute: 0.45, sh: 0.34,
  },
  night: {
    band: 0.5, bg: 0x0c0a2e, hs: 0x6c5bd6, hg: 0x070516, hi: 0.45,
    em: 0.6, em0: 0.22, rim: 0xff3d8b, ri: 0.6, mote: 0x9fe7ff, moteOpacity: 0.9, mute: 0.32, sh: 0.45,
  },
};

/** Light scale over the prototype's numbers (r128 legacy units -> r187 physical).
    Final, checked by eye on 2026-12-12 against reference/{sunrise,night}.png
    (e2e scene.spec screenshots), with colour management off: hemisphere
    0.75π / 0.45π, sun 1.25π (0 at night), moon 0.55π at night, rim 0.7π / 0.6π. */
export const LIGHT = { hemi: Math.PI, sun: 1.25 * Math.PI, moon: 0.55 * Math.PI, rim: Math.PI };
