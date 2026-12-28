/* =========================================================
   2065 — ULTIMO DEMONE
   Settori (25 livelli), nemici, demoni colossali e atmosfere.
   ========================================================= */

export const FIRST_GIANT_LEVEL = 5;
export const FIRST_ARMOR_LEVEL = 5;
export const ARMOR_CHARGES = 10;
export const PILLS_LEVEL_ONE = 1;
export const PILLS_FROM_LEVEL_TWO = 2;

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
  colosso: {
    id: 'colosso', name: 'Colosso', build: 'colosso', giant: true, hp: 420, scale: 1.62, speed: 2.05, dmg: 19, windup: 0.68,
    body: 0x2c1c19, bone: 0xb49d80, eye: 0xff6a2a, accent: 0x7a1a0e, cloth: 0x1d100d, bar: 0xff7a3a,
  },
  primo: {
    id: 'primo', name: 'Il Primo', build: 'boss', boss: true, hp: 430, scale: 1.38, speed: 2.35, dmg: 18, windup: 0.56,
    body: 0x2c1e20, bone: 0xb2a48c, eye: 0xff4a24, accent: 0x7a1a0e, cloth: 0x1f0a0a, bar: 0xff3b1c,
  },
};

/* I colossi compaiono dal quinto settore: ad ogni livello sono più grandi,
   più resistenti e più letali del precedente. */
export function giantStats(levelNumber) {
  const s = Math.max(0, levelNumber - FIRST_GIANT_LEVEL);
  return {
    scale: +(1.62 + s * 0.055).toFixed(3),   // 1.62 (liv. 5) → 2.72 (liv. 25)
    hp: Math.round(420 + s * 46),            // 420 → 1340
    dmg: +(19 + s * 1.05).toFixed(1),        // 19 → 40
    speed: +(2.05 - Math.min(0.32, s * 0.012)).toFixed(3),
  };
}

const ATMOS = {
  ash: {
    skyLow: 0x4f2a23, skyMid: 0x131a29, skyHigh: 0x050912, glow: 0x9a3a1e, stars: 0.9,
    fogColor: 0x141c29, fogDensity: 0.0098,
    hemiSky: 0x9db3d8, hemiGround: 0x3a2520, hemiInt: 1.75,
    moonColor: 0xc4d2ee, moonInt: 2.7, moonDisc: 0xffc9ae, moonPos: [-44, 36, -128],
    rimColor: 0xff6f45, rimInt: 0.9, exposure: 1.18,
    particles: 'ash', particleColor: 0xd8c8c0, starsText: 'Nebbia di ceneri',
  },
  ember: {
    skyLow: 0x6a3320, skyMid: 0x241b2c, skyHigh: 0x0a0a18, glow: 0xc0502a, stars: 0.55,
    fogColor: 0x241a22, fogDensity: 0.0105,
    hemiSky: 0xcaa58c, hemiGround: 0x3a221c, hemiInt: 1.62,
    moonColor: 0xffd2aa, moonInt: 2.5, moonDisc: 0xffd0a8, moonPos: [-36, 28, -128],
    rimColor: 0xff7a3d, rimInt: 1.0, exposure: 1.16,
    particles: 'embers', particleColor: 0xff9a5a, starsText: 'Braci sospese',
  },
  quarantine: {
    skyLow: 0x1e3a38, skyMid: 0x101b24, skyHigh: 0x050b12, glow: 0x2d6e66, stars: 0.15,
    fogColor: 0x0e1b20, fogDensity: 0.0135,
    hemiSky: 0x8fb6b8, hemiGround: 0x1e2a28, hemiInt: 1.56,
    moonColor: 0xa8d4d8, moonInt: 2.38, moonDisc: 0xcfeff0, moonPos: [-30, 32, -128],
    rimColor: 0x3fa89c, rimInt: 0.85, exposure: 1.14,
    particles: 'rain', particleColor: 0xa9c4cc, starsText: 'Pioggia acida',
  },
  blood: {
    skyLow: 0x6b1a12, skyMid: 0x260d12, skyHigh: 0x0a0306, glow: 0xe0401f, stars: 0.35,
    fogColor: 0x1e0b0c, fogDensity: 0.0125,
    hemiSky: 0xcf8d78, hemiGround: 0x3a1210, hemiInt: 1.48,
    moonColor: 0xff9d78, moonInt: 2.55, moonDisc: 0xff8a66, moonPos: [-26, 26, -128],
    rimColor: 0xff3d1f, rimInt: 1.15, exposure: 1.14,
    particles: 'embers', particleColor: 0xff7a45, starsText: 'Cenere rossa',
  },
  storm: {
    skyLow: 0x222b3e, skyMid: 0x111827, skyHigh: 0x04070f, glow: 0x5274b8, stars: 0.35,
    fogColor: 0x0c121c, fogDensity: 0.012,
    hemiSky: 0x9fb4d6, hemiGround: 0x1c2430, hemiInt: 1.52,
    moonColor: 0xb8cdf2, moonInt: 2.7, moonDisc: 0xdfe9ff, moonPos: [-40, 34, -128],
    rimColor: 0x6f8fd8, rimInt: 0.85, exposure: 1.14,
    particles: 'rain', particleColor: 0xb7c9e2, starsText: 'Tempesta',
  },
  toxic: {
    skyLow: 0x2d3a1c, skyMid: 0x141d12, skyHigh: 0x05090a, glow: 0x7d9c34, stars: 0.2,
    fogColor: 0x10180f, fogDensity: 0.014,
    hemiSky: 0xb0c78c, hemiGround: 0x20261a, hemiInt: 1.5,
    moonColor: 0xcfe2aa, moonInt: 2.4, moonDisc: 0xd8f0b0, moonPos: [-32, 30, -128],
    rimColor: 0x8fbf3f, rimInt: 0.95, exposure: 1.14,
    particles: 'embers', particleColor: 0xb7e05a, starsText: 'Spore tossiche',
  },
  void: {
    skyLow: 0x2a2144, skyMid: 0x120f24, skyHigh: 0x04040d, glow: 0x7a55c8, stars: 0.75,
    fogColor: 0x121022, fogDensity: 0.012,
    hemiSky: 0xa9b0e0, hemiGround: 0x221c36, hemiInt: 1.55,
    moonColor: 0xcfc6f5, moonInt: 2.6, moonDisc: 0xe3d9ff, moonPos: [-36, 32, -128],
    rimColor: 0x9b75ff, rimInt: 0.95, exposure: 1.15,
    particles: 'ash', particleColor: 0xcbc0ea, starsText: 'Vento del vuoto',
  },
};

function roster(parts) {
  const list = [];
  for (const [id, count] of parts) for (let i = 0; i < count; i++) list.push(id);
  return list;
}

/* 25 settori: i primi tre e il Nucleo finale conservano i quattro settori
   storici; dal quinto in poi compaiono i Colossi e la corazza. */
const LEVEL_DEFS = [
  {
    name: 'Viale delle Ceneri', tag: 'Settore 07 · Superficie', env: 'street', atmo: 'ash',
    intro: 'Le ceneri coprono ancora le impronte degli ultimi vivi. Qualcosa si muove tra i relitti.',
    clear: 'Il viale tace. Più a est, una luce ambrata pulsa tra i palazzi crollati.',
    roster: roster([['ombra', 6]]),
  },
  {
    name: 'Piazza dei Relitti', tag: 'Settore 12 · Zona franata', env: 'crash', atmo: 'ember',
    intro: 'Carcasse di veicoli e insegne spezzate. Le ombre hanno imparato a cacciare in branco.',
    clear: 'La piazza è un cimitero di lamiere. Oltre il muro, qualcosa di più grande respira.',
    roster: roster([['ombra', 4], ['anima', 3]]),
  },
  {
    name: 'Distretto Ospedale', tag: 'Settore 23 · Quarantena', env: 'quarantine', atmo: 'quarantine',
    intro: 'La pioggia lava i reparti abbandonati. I Bruti dormono nelle corsie: svegliarli sarà un errore.',
    clear: 'Le corsie sono vuote. Al centro della metropoli, il cielo si tinge di sangue.',
    roster: roster([['ombra', 3], ['anima', 4], ['bruto', 2]]),
  },
  {
    name: 'Cimitero dei Cavi', tag: 'Settore 08 · Rete morta', env: 'street', atmo: 'storm',
    intro: 'Cavi spezzati pendono come radici morte. La corrente non è tornata: qualcosa di peggio sì.',
    clear: 'I cavi oscillano nel vento. Più avanti, le rovine diventano un mercato.',
    roster: roster([['ombra', 3], ['anima', 3], ['bruto', 2], ['mietitore', 1]]),
  },
  {
    name: 'Mercato Nero', tag: 'Settore 14 · Bazar dei relitti', env: 'crash', atmo: 'ember',
    intro: 'Banchi vuoti e gabbie aperte. Tra i relitti si muovono i primi Colossi, e qualcosa luccica sull\'asfalto.',
    clear: 'Il mercato è deserto. I Colossi non sono più soli: altri, più grandi, li seguono.',
    roster: roster([['ombra', 3], ['anima', 2], ['bruto', 1], ['mietitore', 1], ['colosso', 1]]),
  },
  {
    name: 'Viadotto Spezzato', tag: 'Settore 17 · Sopraelevata', env: 'street', atmo: 'ash',
    intro: 'L\'asfalto sospeso si interrompe sul vuoto. Le ombre pattugliano l\'unica via rimasta.',
    clear: 'Il viadotto regge ancora. Sotto, la metropolitana chiama dal buio.',
    roster: roster([['ombra', 3], ['anima', 2], ['bruto', 2], ['mietitore', 1], ['colosso', 1]]),
  },
  {
    name: 'Stazione Fantasma', tag: 'Settore 19 · Linea morta', env: 'quarantine', atmo: 'quarantine',
    intro: 'I treni non arrivano da dodici anni. Eppure le luci della banchina continuano a lampeggiare.',
    clear: 'La banchina è silenziosa. Un\'altra luce, più fredda, pulsa dalle officine.',
    roster: roster([['ombra', 2], ['anima', 3], ['bruto', 2], ['mietitore', 1], ['colosso', 1]]),
  },
  {
    name: 'Officine del Virus', tag: 'Settore 21 · Laboratori', env: 'quarantine', atmo: 'toxic',
    intro: 'Vetri rotti e fiale secche: qui il virus ha imparato a camminare. I Colossi montano la guardia.',
    clear: 'Le officine bruciano di verde. Oltre il cancello, i giardini sono diventati pietra.',
    roster: roster([['ombra', 2], ['anima', 2], ['bruto', 2], ['mietitore', 2], ['colosso', 1]]),
  },
  {
    name: 'Parco delle Statue', tag: 'Settore 25 · Giardini secchi', env: 'street', atmo: 'ash',
    intro: 'Statue senza volto fissano il cielo nero. Qualcosa di enorme ha spezzato le ringhiere.',
    clear: 'Il parco tace. Più a est, i lampioni si accendono da soli.',
    roster: roster([['ombra', 2], ['anima', 2], ['bruto', 2], ['mietitore', 2], ['colosso', 1]]),
  },
  {
    name: 'Viale dei Lampioni Spenti', tag: 'Settore 27 · Zona est', env: 'street', atmo: 'ember',
    intro: 'Ogni lampione è un occhio cieco. I demoni si nascondono dove la luce muore.',
    clear: 'Il viale sprofonda nel buio. La metropolitana sommersa respira sotto i piedi.',
    roster: roster([['ombra', 2], ['anima', 2], ['bruto', 2], ['mietitore', 2], ['colosso', 2]]),
  },
  {
    name: 'Padiglione Zero', tag: 'Settore 29 · Contagio', env: 'quarantine', atmo: 'quarantine',
    intro: 'Il reparto dove tutto è iniziato. Le barelle sono ancora occupate.',
    clear: 'Il padiglione è vuoto. Le serre del virus sono la prossima tappa.',
    roster: roster([['ombra', 2], ['anima', 2], ['bruto', 2], ['mietitore', 2], ['colosso', 2]]),
  },
  {
    name: 'Discarica dei Droni', tag: 'Settore 31 · Deposito', env: 'crash', atmo: 'toxic',
    intro: 'Centinaia di droni spenti ammucchiati come carcasse. I Colossi li schiacciano senza fermarsi.',
    clear: 'La discarica è un campo di metallo piegato. Sotto, qualcosa scorre ancora.',
    roster: roster([['ombra', 2], ['anima', 2], ['bruto', 2], ['mietitore', 2], ['colosso', 2]]),
  },
  {
    name: 'Metropolitana Sommersa', tag: 'Settore 33 · Livello -2', env: 'quarantine', atmo: 'void',
    intro: 'L\'acqua nera riflette una luce che non esiste. I Mietitori scivolano lungo i binari.',
    clear: 'I binari finiscono contro una porta d\'acciaio. Oltre, si canta ancora.',
    roster: roster([['ombra', 2], ['anima', 2], ['bruto', 3], ['mietitore', 1], ['colosso', 2]]),
  },
  {
    name: 'Cattedrale Sconsacrata', tag: 'Settore 36 · Culto', env: 'core', atmo: 'blood',
    intro: 'Le vetrate raccontano la fine del mondo. Qualcuno le ha decorate con ossa vere.',
    clear: 'La navata è vuota. Il culto è fuggito verso la caserma.',
    roster: roster([['ombra', 1], ['anima', 2], ['bruto', 2], ['mietitore', 3], ['colosso', 2]]),
  },
  {
    name: 'Caserma Fantasma', tag: 'Settore 38 · Presidio', env: 'street', atmo: 'ash',
    intro: 'Mezzi corazzati arrugginiti e bandiere bruciate. L\'ultimo presidio umano non ha lasciato eredi.',
    clear: 'La caserma è vuota. Le officine del virus ti aspettano più a sud.',
    roster: roster([['ombra', 2], ['anima', 2], ['bruto', 2], ['mietitore', 2], ['colosso', 2]]),
  },
  {
    name: 'Campo dei Container', tag: 'Settore 41 · Dogana', env: 'crash', atmo: 'ember',
    intro: 'Container impilati come un labirinto. Dentro, qualcosa gratta per uscire.',
    clear: 'La dogana è sigillata. Le serre tossiche brillano in lontananza.',
    roster: roster([['ombra', 2], ['anima', 2], ['bruto', 2], ['mietitore', 2], ['colosso', 2]]),
  },
  {
    name: 'Serre Tossiche', tag: 'Settore 44 · Bio-dome', env: 'quarantine', atmo: 'toxic',
    intro: 'Piante morte e spore luminose. I Colossi respirano il veleno come aria.',
    clear: 'Le serre si spengono. La torre spezzata grida nel vento.',
    roster: roster([['ombra', 2], ['anima', 2], ['bruto', 2], ['mietitore', 2], ['colosso', 2]]),
  },
  {
    name: 'Torre Spezzata', tag: 'Settore 47 · Torre est', env: 'street', atmo: 'storm',
    intro: 'Il grattacielo è piegato a metà. I lampi illuminano i Colossi che scalano le macerie.',
    clear: 'La torre resiste. Sotto di essa, il laboratorio aspetta.',
    roster: roster([['ombra', 1], ['anima', 2], ['bruto', 2], ['mietitore', 2], ['colosso', 3]]),
  },
  {
    name: 'Laboratorio Zero', tag: 'Settore 49 · Origine del virus', env: 'quarantine', atmo: 'toxic',
    intro: 'Il cuore scientifico della catastrofe. Ogni provetta è un fantasma.',
    clear: 'Il laboratorio è sigillato. L\'anello della metropoli è l\'ultima strada.',
    roster: roster([['ombra', 1], ['anima', 2], ['bruto', 2], ['mietitore', 2], ['colosso', 3]]),
  },
  {
    name: 'Anello della Metropoli', tag: 'Settore 52 · Tangenziale', env: 'crash', atmo: 'ember',
    intro: 'L\'anello che cinge la città è un serpente di lamiera. I Colossi lo percorrono in fila.',
    clear: 'L\'anello si chiude alle spalle. Il capolinea è vicino.',
    roster: roster([['ombra', 2], ['anima', 1], ['bruto', 2], ['mietitore', 2], ['colosso', 3]]),
  },
  {
    name: 'Cimitero delle Macchine', tag: 'Settore 56 · Capolinea', env: 'crash', atmo: 'ash',
    intro: 'Treni, auto, droni: tutto ciò che correva ora riposa qui. I Colossi sono i becchini.',
    clear: 'Il capolinea è silenzioso. La cittadella dei demoni si alza oltre i binari.',
    roster: roster([['ombra', 2], ['anima', 1], ['bruto', 2], ['mietitore', 2], ['colosso', 3]]),
  },
  {
    name: 'Cittadella dei Demoni', tag: 'Settore 58 · Avamposto', env: 'core', atmo: 'blood',
    intro: 'Mura di ossa e ferro, torri fatte di relitti. Qui i Colossi sono di casa.',
    clear: 'La cittadella cade. Più in basso, la voragine pulsa di rosso.',
    roster: roster([['ombra', 1], ['anima', 2], ['bruto', 2], ['mietitore', 2], ['colosso', 3]]),
  },
  {
    name: 'Voragine del Nucleo', tag: 'Settore 61 · Abisso', env: 'core', atmo: 'void',
    intro: 'La strada si spacca e sprofonda. Dal fondo sale un ruggito che non è di questo mondo.',
    clear: 'La voragine si richiude. Resta solo l\'anticamera del Primo.',
    roster: roster([['ombra', 1], ['anima', 2], ['bruto', 2], ['mietitore', 2], ['colosso', 3]]),
  },
  {
    name: 'Anticamera del Primo', tag: 'Settore 63 · Trono', env: 'core', atmo: 'blood',
    intro: 'L\'ultima soglia. I Colossi più grandi della metropoli montano la guardia al trono.',
    clear: 'I guardiani cadono. Oltre il varco, il Primo ti aspetta.',
    roster: roster([['ombra', 1], ['anima', 1], ['bruto', 2], ['mietitore', 3], ['colosso', 3]]),
  },
  {
    name: 'Nucleo della Metropoli', tag: 'Settore 00 · Origine', env: 'core', atmo: 'blood',
    intro: 'Dove tutto è cominciato. Il Primo ti aspetta, e non è solo.',
    clear: 'Il cuore della metropoli si spegne. Per la prima volta, l\'alba non fa paura.',
    roster: roster([['ombra', 1], ['anima', 2], ['bruto', 2], ['mietitore', 2], ['colosso', 2], ['primo', 1]]),
  },
];

const HP_MUL = [1.0, 1.22, 1.5, 1.72];
const DMG_MUL = [1.0, 1.15, 1.35, 1.55];
const SPEED_MUL = [1.0, 1.06, 1.12, 1.17];

export const LEVELS = LEVEL_DEFS.map((def, i) => {
  const num = i + 1;
  const hpMul = i < 4 ? HP_MUL[i] : +(1.72 + (num - 4) * 0.078).toFixed(3);
  const dmgMul = i < 4 ? DMG_MUL[i] : +(1.55 + (num - 4) * 0.045).toFixed(3);
  const speedMul = i < 4 ? SPEED_MUL[i] : +Math.min(1.34, 1.17 + (num - 4) * 0.0085).toFixed(3);
  const heal = i < 4 ? [20, 18, 16, 14][i] : Math.max(8, 16 - Math.floor((num - 4) / 3) * 2);
  return {
    id: num,
    ...def,
    hpMul, dmgMul, speedMul, heal,
    atmo: ATMOS[def.atmo] || ATMOS.ash,
    giant: num >= FIRST_GIANT_LEVEL ? giantStats(num) : null,
    armor: num >= FIRST_ARMOR_LEVEL,
    pills: num === 1 ? PILLS_LEVEL_ONE : PILLS_FROM_LEVEL_TWO,
  };
});

export const SPAWN_SLOTS = [
  [-12, -3], [12, -5], [-22, 1], [22, -1],
  [-32, -6], [32, -6], [-42, -2], [42, -3],
  [-18, -7], [18, -6], [-28, 2], [28, 3],
];
export const BOSS_SLOT = [0, -8.6];

export function getEnemyType(id) {
  return ENEMY_TYPES[id];
}
