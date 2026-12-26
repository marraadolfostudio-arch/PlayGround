/* =========================================================
   2065 — ULTIMO DEMONE
   Settori (livelli), nemici e parametri di difficoltà.
   ========================================================= */

export const ENEMY_TYPES = {
  ombra: {
    id: 'ombra', name: 'Ombra', build: 'omera', hp: 52, scale: 0.96, speed: 3.5, dmg: 7, windup: 0.42,
    body: 0x241f22, bone: 0x9c948a, eye: 0xff5a32, accent: 0x501417, cloth: 0x141216, bar: 0xff5a45,
  },
  anima: {
    id: 'anima', name: 'Anima Corrotta', build: 'anima', hp: 88, scale: 1.04, speed: 2.95, dmg: 11, windup: 0.48,
    body: 0x2b2420, bone: 0xb3a58e, eye: 0xff7a3a, accent: 0x6b2014, cloth: 0x1c1412, bar: 0xff7a3a,
  },
  bruto: {
    id: 'bruto', name: 'Bruto', build: 'brute', hp: 140, scale: 1.3, speed: 2.3, dmg: 16, windup: 0.62,
    body: 0x2e201e, bone: 0xa3937f, eye: 0xffa23a, accent: 0x5e1a0e, cloth: 0x1a1210, bar: 0xffa02e,
  },
  mietitore: {
    id: 'mietitore', name: 'Mietitore', build: 'reaper', hp: 78, scale: 1.08, speed: 3.9, dmg: 12, windup: 0.34,
    body: 0x1e2327, bone: 0xaab2ae, eye: 0xa9e6d8, accent: 0x1a4b47, cloth: 0x101619, bar: 0x9fe6d2,
  },
  primo: {
    id: 'primo', name: 'Il Primo', build: 'boss', boss: true, hp: 430, scale: 1.38, speed: 2.35, dmg: 18, windup: 0.56,
    body: 0x2c1e20, bone: 0xb2a48c, eye: 0xff4a24, accent: 0x7a1a0e, cloth: 0x1f0a0a, bar: 0xff3b1c,
  },
};

export const LEVELS = [
  {
    id: 1,
    name: 'Viale delle Ceneri',
    tag: 'Settore 07 · Superficie',
    intro: 'Le ceneri coprono ancora le impronte degli ultimi vivi. Qualcosa si muove tra i relitti.',
    clear: 'Il viale tace. Più a est, una luce ambrata pulsa tra i palazzi crollati.',
    hpMul: 1.0, dmgMul: 1.0, speedMul: 1.0, heal: 20,
    roster: ['ombra', 'ombra', 'ombra', 'ombra', 'ombra', 'ombra'],
    atmo: {
      skyLow: 0x4f2a23, skyMid: 0x131a29, skyHigh: 0x050912, glow: 0x9a3a1e, stars: 0.9,
      fogColor: 0x141c29, fogDensity: 0.0098,
      hemiSky: 0x9db3d8, hemiGround: 0x3a2520, hemiInt: 1.75,
      moonColor: 0xc4d2ee, moonInt: 2.7, moonDisc: 0xffc9ae, moonPos: [-44, 36, -128],
      rimColor: 0xff6f45, rimInt: 0.9, exposure: 1.18,
      particles: 'ash', particleColor: 0xd8c8c0, starsText: 'Nebbia di ceneri',
    },
  },
  {
    id: 2,
    name: 'Piazza dei Relitti',
    tag: 'Settore 12 · Zona franata',
    intro: 'Carcasse di veicoli e insegne spezzate. Le ombre hanno imparato a cacciare in branco.',
    clear: 'La piazza è un cimitero di lamiere. Oltre il muro, qualcosa di più grande respira.',
    hpMul: 1.22, dmgMul: 1.15, speedMul: 1.06, heal: 18,
    roster: ['ombra', 'ombra', 'ombra', 'ombra', 'anima', 'anima', 'anima'],
    atmo: {
      skyLow: 0x6a3320, skyMid: 0x241b2c, skyHigh: 0x0a0a18, glow: 0xc0502a, stars: 0.55,
      fogColor: 0x241a22, fogDensity: 0.0105,
      hemiSky: 0xcaa58c, hemiGround: 0x3a221c, hemiInt: 1.62,
      moonColor: 0xffd2aa, moonInt: 2.5, moonDisc: 0xffd0a8, moonPos: [-36, 28, -128],
      rimColor: 0xff7a3d, rimInt: 1.0, exposure: 1.16,
      particles: 'embers', particleColor: 0xff9a5a, starsText: 'Braci sospese',
    },
  },
  {
    id: 3,
    name: 'Distretto Ospedale',
    tag: 'Settore 23 · Quarantena',
    intro: 'La pioggia lava i reparti abbandonati. I Bruti dormono nelle corsie: svegliarli sarà un errore.',
    clear: 'Le corsie sono vuote. Al centro della metropoli, il cielo si tinge di sangue.',
    hpMul: 1.5, dmgMul: 1.35, speedMul: 1.12, heal: 16,
    roster: ['ombra', 'ombra', 'ombra', 'anima', 'anima', 'anima', 'anima', 'bruto', 'bruto'],
    atmo: {
      skyLow: 0x1e3a38, skyMid: 0x101b24, skyHigh: 0x050b12, glow: 0x2d6e66, stars: 0.15,
      fogColor: 0x0e1b20, fogDensity: 0.0135,
      hemiSky: 0x8fb6b8, hemiGround: 0x1e2a28, hemiInt: 1.56,
      moonColor: 0xa8d4d8, moonInt: 2.38, moonDisc: 0xcfeff0, moonPos: [-30, 32, -128],
      rimColor: 0x3fa89c, rimInt: 0.85, exposure: 1.14,
      particles: 'rain', particleColor: 0xa9c4cc, starsText: 'Pioggia acida',
    },
  },
  {
    id: 4,
    name: 'Nucleo della Metropoli',
    tag: 'Settore 00 · Origine',
    intro: 'Dove tutto è cominciato. Il Primo ti aspetta, e non è solo.',
    clear: 'Il cuore della metropoli si spegne. Per la prima volta, l\'alba non fa paura.',
    hpMul: 1.72, dmgMul: 1.55, speedMul: 1.17, heal: 14,
    roster: ['ombra', 'ombra', 'ombra', 'anima', 'anima', 'anima', 'bruto', 'bruto', 'mietitore', 'primo'],
    atmo: {
      skyLow: 0x6b1a12, skyMid: 0x260d12, skyHigh: 0x0a0306, glow: 0xe0401f, stars: 0.35,
      fogColor: 0x1e0b0c, fogDensity: 0.0125,
      hemiSky: 0xcf8d78, hemiGround: 0x3a1210, hemiInt: 1.48,
      moonColor: 0xff9d78, moonInt: 2.55, moonDisc: 0xff8a66, moonPos: [-26, 26, -128],
      rimColor: 0xff3d1f, rimInt: 1.15, exposure: 1.14,
      particles: 'embers', particleColor: 0xff7a45, starsText: 'Cenere rossa',
    },
  },
];

export const SPAWN_SLOTS = [
  [-12, -3], [12, -5], [-22, 1], [22, -1],
  [-32, -6], [32, -6], [-42, -2], [42, -3],
  [-18, -7], [18, -6], [-28, 2], [28, 3],
];
export const BOSS_SLOT = [0, -8.6];

export function getEnemyType(id) {
  return ENEMY_TYPES[id];
}
