// Chapter 1 (The Grounds) and Chapter 2 (The East Wing).
// Station spawn coords are [dx, dz]: meters to the camera's right and ahead, at that station.
export const S = (t, dx, dz, o = {}) => ({ t, at: [dx, dz], ...o });

export const CH1 = {
  id: 1, title: 'Chapter I', name: 'The Grounds', seed: 11,
  intro: 'ch1_intro', bossScene: 'ch1_boss', outro: 'ch1_outro', boss: 'groundskeeper',
  music: 45,
  palette: { fog: [16, 20, 30], fogStart: 9, fogEnd: 36, ambient: [0.24, 0.26, 0.36], sky: [[6, 8, 18], [34, 38, 56]], storm: true, flashAmt: 0.7, trees: [8, 10, 12] },
  rooms: [
    { w: 16, l: 22, style: 'grounds', wallH: 2.3, facadeH: 2.3, doorW: 3.2,
      props: [{ k: 'gate', x: 0, z: 0.4 }, { k: 'hedge', x: -6, z: 6, w: 3, d: 1 }, { k: 'hedge', x: 6, z: 7, w: 3, d: 1 }, { k: 'grave', x: -5, z: 13 }, { k: 'grave', x: -3.4, z: 14.5, h: 0.9 }, { k: 'grave', x: -6.2, z: 16 }, { k: 'statue', x: 5.5, z: 15 }, { k: 'hedge', x: 3, z: 19, w: 2, d: 1 }],
      lights: [{ x: -6.5, z: 4, y: 2.6, r: 9, i: 1.1, flicker: 0.2 }, { x: 6.5, z: 12, y: 2.6, r: 9, i: 1.0, flicker: 0.25 }, { x: -6, z: 20, y: 2.6, r: 8, i: 0.9 }] },
    { w: 18, l: 22, style: 'graveyard', wallH: 2.6, facadeH: 2.6, doorW: 3.2,
      props: [{ k: 'grave', x: -6, z: 4 }, { k: 'grave', x: -4, z: 6, h: 1.3 }, { k: 'grave', x: 5, z: 5 }, { k: 'coffin', x: 6.5, z: 9 }, { k: 'hedge', x: -2.5, z: 11, w: 4, d: 1, h: 1.3 }, { k: 'statue', x: 6, z: 16 }, { k: 'grave', x: -6.5, z: 17, h: 1.4 }, { k: 'hedge', x: 3.5, z: 19, w: 3, d: 1 }],
      lights: [{ x: 0, z: 6, y: 2.6, r: 10, i: 1.0, c: [0.7, 0.8, 1.1], flicker: 0.1 }, { x: -6, z: 15, y: 2.4, r: 9, i: 1.1, flicker: 0.3 }, { x: 7, z: 20, y: 2.4, r: 8, i: 0.9 }] },
    { w: 20, l: 22, style: 'grounds', wallH: 2.3, facadeH: 10,
      props: [{ k: 'fountain', x: 0, z: 15 }, { k: 'hedge', x: -7.5, z: 8, w: 2, d: 3 }, { k: 'hedge', x: 7.5, z: 8, w: 2, d: 3 }, { k: 'statue', x: -6, z: 19 }, { k: 'statue', x: 6, z: 19 }],
      lights: [{ x: -4, z: 20.5, y: 3, r: 11, i: 1.4, flicker: 0.1 }, { x: 4, z: 20.5, y: 3, r: 11, i: 1.4, flicker: 0.1 }, { x: 0, z: 8, y: 3, r: 10, i: 0.8, c: [0.7, 0.8, 1.1] }] },
  ],
  stations: [
    { room: 0, x: 0, z: 2.5, yaw: 0, time: 32, cover: 'stone', radio: 'ch1_s1',
      crates: [{ at: [-2.6, 4.5], drop: 'shotgun' }],
      waves: [
        { spawns: [S('rotter', -3, 9), S('rotter', 0.5, 11, { delay: 0.6 }), S('rotter', 3.5, 9.5, { delay: 1.2 })], until: 1 },
        { spawns: [S('rotter', -4.5, 12, { mode: 'walk' }), S('crawler', 2, 13, { delay: 0.8 }), S('rotter', 4.5, 10, { delay: 1.4, gold: true })], until: 0 },
        { spawns: [S('rotter', -1.5, 8), S('rotter', 1.5, 8.5, { delay: 0.3 }), S('crawler', 0, 12, { delay: 1 })] },
      ] },
    { room: 0, x: 2, z: 11, yaw: -20, time: 34, cover: 'hedge', radio: 'ch1_s2',
      drums: [{ at: [-1.5, 7] }],
      waves: [
        { spawns: [S('rotter', -2.5, 7), S('rotter', -0.5, 8.5, { delay: 0.5 }), S('rotter', -3.5, 9.5, { delay: 0.9 }), S('rotter', -1, 6.2, { delay: 1.4 })], until: 1 },
        { spawns: [S('survivor', 5, 6, { to: [-6, 6], mode: 'walk', delay: 0.3 }), S('crawler', 1.5, 9, { delay: 0.6 }), S('rotter', 3, 8.5, { delay: 1 })], until: 0, radio: 'ch1_survivor' },
        { spawns: [S('spitter', 0, 10, { to: [0.5, 9] }), S('rotter', -2, 7), S('rotter', 2.5, 7, { delay: 0.5 })] },
      ] },
    { room: 1, x: -2, z: 4, yaw: 12, time: 36, cover: 'stone', radio: 'ch1_s3',
      crates: [{ at: [2.8, 4], drop: 'smg' }, { at: [-2.8, 5.5], drop: 'med' }],
      waves: [
        { spawns: [S('crawler', -2, 10), S('crawler', 2, 11, { delay: 0.4 }), S('rotter', 0, 9, { delay: 0.8 }), S('rotter', 4, 9.5, { delay: 1.2 })], until: 1 },
        { spawns: [S('spitter', -3, 12, { to: [-3, 11] }), S('rotter', 0, 8), S('rotter', 2.5, 8.5, { delay: 0.6, gold: true }), S('crawler', 5, 11, { delay: 1 })], until: 1 },
        { spawns: [S('rotter', -1, 7), S('rotter', 1, 7.4, { delay: 0.3 }), S('rotter', 3, 8, { delay: 0.6 }), S('crawler', -3, 10, { delay: 0.9 })] },
      ] },
    { room: 1, x: 1, z: 14, yaw: 0, time: 38, cover: 'hedge', radio: 'ch1_s4',
      drums: [{ at: [-2, 8.5] }, { at: [3, 9.5] }],
      waves: [
        { spawns: [S('rotter', -2, 9), S('rotter', -1, 10, { delay: 0.3 }), S('rotter', 3, 9.5, { delay: 0.6 }), S('rotter', 2, 10.5, { delay: 0.9 }), S('spitter', 0, 13, { to: [0, 12] })], until: 2 },
        { spawns: [S('crawler', -4, 12), S('crawler', 4, 12, { delay: 0.3 }), S('crawler', 0, 13, { delay: 0.6 }), S('rotter', 1, 8, { delay: 1, gold: true })], until: 0 },
      ] },
    { room: 2, x: 0, z: 3, yaw: 0, cover: 'stone', boss: true },
  ],
};

export const CH2 = {
  id: 2, title: 'Chapter II', name: 'The East Wing', seed: 23,
  intro: 'ch2_intro', bossScene: 'ch2_boss', outro: 'ch2_outro', boss: 'matron',
  music: 43,
  palette: { fog: [10, 9, 8], fogStart: 6, fogEnd: 28, ambient: [0.2, 0.18, 0.17], sky: null },
  rooms: [
    { w: 7, l: 20, h: 3.6, style: 'servants', doorW: 2.2,
      closedDoors: [{ wall: 'w', at: 5 }, { wall: 'e', at: 7 }, { wall: 'w', at: 12 }, { wall: 'e', at: 15 }],
      paintings: [{ wall: 'e', at: 11, w: 0.8, h: 1 }],
      props: [{ k: 'cabinet', x: -3, z: 9, rot: 1, w: 1 }, { k: 'table', x: 2.8, z: 3, w: 1, d: 0.6 }, { k: 'crate', x: 2.9, z: 18, s: 0.8 }],
      lights: [{ x: 0, z: 3, r: 7, i: 1.1, flicker: 0.4 }, { x: 0, z: 10, r: 7, i: 1.0, flicker: 0.6 }, { x: 0, z: 17, r: 7, i: 0.9, flicker: 0.3 }] },
    { w: 11, l: 22, h: 5, style: 'hall', doorW: 2.6,
      windows: [{ wall: 'w', at: 5 }, { wall: 'w', at: 11 }, { wall: 'w', at: 17 }],
      paintings: [{ wall: 'e', at: 4, eyes: true }, { wall: 'e', at: 9.5 }, { wall: 'e', at: 15, eyes: true }, { wall: 'e', at: 19.5 }],
      props: [{ k: 'piano', x: 3.5, z: 12 }, { k: 'table', x: -2, z: 17, candle: true }, { k: 'cabinet', x: 4.6, z: 18, rot: 1 }, { k: 'statue', x: -4.3, z: 8 }],
      lights: [{ x: 0, z: 4, r: 8, i: 1.0, flicker: 0.2 }, { x: 0, z: 12, r: 9, i: 1.2, flicker: 0.2 }, { x: -2, z: 17, y: 1.2, r: 5, i: 0.9, flicker: 0.3 }] },
    { w: 12, l: 16, h: 4.2, style: 'nursery', doorW: 2.6,
      windows: [{ wall: 'e', at: 6, w: 1.2 }],
      paintings: [{ wall: 'w', at: 7, w: 0.9, h: 0.9, y: 1.8 }],
      props: [{ k: 'crib', x: -4, z: 4 }, { k: 'crib', x: -4, z: 7 }, { k: 'crib', x: 4, z: 9 }, { k: 'crib', x: -3.6, z: 12 }, { k: 'crib', x: 4.2, z: 13.5 }, { k: 'bed', x: 4, z: 4 }],
      lights: [{ x: 0, z: 5, r: 8, i: 0.9, c: [0.8, 0.9, 0.8], flicker: 0.5 }, { x: 0, z: 12, r: 8, i: 0.8, c: [0.8, 0.9, 0.8], flicker: 0.3 }] },
    { w: 15, l: 17, h: 6.5, style: 'nursery',
      windows: [{ wall: 'w', at: 8, h: 3 }, { wall: 'e', at: 8, h: 3 }],
      props: [{ k: 'crib', x: -5.5, z: 14 }, { k: 'crib', x: 5.5, z: 14 }, { k: 'crib', x: -6, z: 9 }, { k: 'crib', x: 6, z: 9 }, { k: 'growth', x: 0, z: 15.5, s: 2, h: 1.4 }],
      lights: [{ x: 0, z: 6, r: 11, i: 1.1, c: [0.8, 1, 0.75], flicker: 0.2 }, { x: 0, z: 13, y: 4, r: 10, i: 1.0, c: [0.7, 1.1, 0.6], flicker: 0.4 }] },
  ],
  stations: [
    { room: 0, x: 0, z: 2, yaw: 0, time: 30, cover: 'wood',
      waves: [
        { spawns: [S('rotter', -2.5, 3.5, { at: [-3.2, 3], to: [-1, 5], mode: 'walk' }), S('rotter', 2.6, 5, { mode: 'walk', delay: 0.6 }), S('rotter', 0, 9, { delay: 1 })], until: 1 },
        { spawns: [S('crawler', 0, 12), S('rotter', -2.5, 10, { mode: 'walk', delay: 0.5 }), S('rotter', 2.5, 13, { mode: 'walk', delay: 0.9 })], until: 0 },
        { spawns: [S('rotter', -1, 7), S('rotter', 1, 8, { delay: 0.4, gold: true }), S('crawler', 0, 11, { delay: 0.8 })] },
      ] },
    { room: 0, x: 0, z: 10, yaw: 0, time: 30, cover: 'wood', radio: 'ch2_s1',
      crates: [{ at: [2.4, 6.5], drop: 'smg' }],
      waves: [
        { spawns: [S('spitter', 0, 9, { to: [0.3, 8.5] }), S('rotter', -2, 5, { mode: 'walk' }), S('rotter', 2.4, 6, { mode: 'walk', delay: 0.7 })], until: 1 },
        { spawns: [S('spitter', -1.5, 10, { to: [-1.5, 9.5] }), S('crawler', 1, 8), S('rotter', 0, 5, { delay: 1 })] },
      ] },
    { room: 1, x: -1, z: 4, yaw: 8, time: 36, cover: 'wood', radio: 'ch2_s2',
      drums: [{ at: [2.5, 9] }],
      waves: [
        { spawns: [S('rotter', -2, 9), S('rotter', 0, 10, { delay: 0.3 }), S('rotter', 2, 9.5, { delay: 0.6 }), S('spitter', 3.5, 13, { to: [3.5, 12] })], until: 1 },
        { spawns: [S('survivor', -4, 7, { to: [5, 7], mode: 'walk' }), S('crawler', -2, 12, { delay: 0.8 }), S('rotter', 1, 8, { delay: 1, gold: true })], until: 0 },
        { spawns: [S('spitter', -3, 13, { to: [-3, 12] }), S('spitter', 3, 13, { to: [3, 12], delay: 0.6 }), S('rotter', 0, 7)] },
      ] },
    { room: 1, x: 1, z: 13, yaw: 0, time: 38, cover: 'wood', radio: 'ch2_s3',
      crates: [{ at: [-2.6, 4], drop: 'launcher' }],
      waves: [
        { spawns: [S('brute', 0, 11)], until: 0 },
        { spawns: [S('crawler', -2.5, 10), S('crawler', 2.5, 10, { delay: 0.3 }), S('rotter', -1, 8, { delay: 0.6 }), S('rotter', 1.5, 8.5, { delay: 0.9 }), S('spitter', 0, 12, { to: [0, 11.5] })] },
      ] },
    { room: 2, x: 0, z: 3, yaw: 0, time: 34, cover: 'wood', radio: 'ch2_s4',
      crates: [{ at: [-2.4, 4], drop: 'med' }],
      waves: [
        { spawns: [S('crawler', -2, 6, { mode: 'drop' }), S('crawler', 2, 7, { mode: 'drop', delay: 0.5 }), S('crawler', 0, 9, { mode: 'drop', delay: 1 })], until: 1 },
        { spawns: [S('spitter', -2, 10, { to: [-2, 9.5] }), S('crawler', 3, 6, { mode: 'drop' }), S('rotter', 0, 8, { gold: true })], until: 0 },
        { spawns: [S('crawler', -3, 7, { mode: 'drop' }), S('crawler', 3, 7, { mode: 'drop', delay: 0.4 }), S('crawler', 0, 6, { mode: 'drop', delay: 0.8 }), S('brute', 0, 11, { delay: 1.2 })] },
      ] },
    { room: 3, x: 0, z: 2.5, yaw: 0, cover: 'wood', boss: true },
  ],
};
