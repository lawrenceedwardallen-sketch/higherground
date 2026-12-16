// The demo level, as data (a blockout: shapes first, art later).
// Coordinates: x right, y DOWN, the water starts at y = 0. Units are world
// px; she is about 60 tall, the hook reaches 420.
//
// The run climbs from a roof just above the water to a water tower 1300 px
// up, while the flood rises behind her in surges. Each surge starts when she
// moves on, so resting is always free.
//
//   A  Start roof. The water is still until she leaves it.
//   B  Crossing: a low route over car roofs and a bus shelter, a high route
//      on poles and a billboard (slick board, hookable legs; a rotten sign
//      arm as a risky shortcut). Surge 1 drowns the low route.
//   C  Chill roof, above anything the water will reach.
//   D  The water as a tool: a pool walled in by a slick glass podium. Leave
//      the roof and surge 2 floats the boat up until the crane hook comes
//      within reach; swing from it onto the podium.
//   E  The shaft: glass on the left, brick on the right, balconies to
//      hook. Surge 3 follows her up it. A drone sweeps the top; the water
//      tank on the right-hand roof is cover.
//   F  The stairwell: four floors, a gap in each, slick walls. Surge 4
//      floods it floor by floor; under a floor with no gap there's no air.
//      Checkpoint at the door.
//   G  Out of the roof, swing from the mast to the water tower: the
//      survivor.
const H = 22;   // her half height: a spawn point stands her on a surface

export function demoLevel() {
  const deep = 600;   // building bodies run down to here
  const post = (x, top, w = 14) => ({ x: x - w / 2, y: top, w, h: deep - top, post: true, kind: 'pole' });
  return {
    name: 'Demo: the flood',
    length: 3900,
    start: { x: 60, y: -120 },
    swimTime: Infinity,          // out in the open the water never hands her back
    platforms: [
      // A: start roof
      { x: -240, w: 480, top: -120, kind: 'brick' },
      // B low route: cars and the bus shelter, then a low roof
      { x: 330, w: 120, top: -40, kind: 'car' },
      { x: 600, w: 120, top: -40, kind: 'car' },
      { x: 860, w: 160, top: -70, kind: 'shelter' },
      { x: 1120, w: 180, top: -80, kind: 'brick' },
      // C: chill roof
      { x: 1480, w: 220, top: -230, kind: 'plaster' },
      // D: the boat, and the glass podium she has to get onto
      { x: 1980, w: 120, top: -10, kind: 'boat', float: true, free: 10, depth: 24 },
      { x: 2260, w: 300, top: -250, kind: 'glass', surf: 'nohook' },
      // E: the shaft's right wall (brick, climbable)
      { x: 2820, w: 100, top: -780, kind: 'brick' },
      // F: the stairwell building, ground floor and everything below it
      { x: 3000, w: 400, top: -800, kind: 'concrete' },
    ],
    blocks: [
      // B high route: poles, the billboard, a rotten sign arm
      post(400, -330),
      post(700, -360),
      { x: 707, y: -372, w: 110, h: 10, surf: 'rotten', kind: 'arm' },
      { x: 960, y: -420, w: 200, h: 80, surf: 'nohook', kind: 'billboard' },
      post(985, -340, 12), post(1135, -340, 12),
      post(1300, -380),
      // D: the crane hook over the pool
      { x: 2130, y: -666, w: 36, h: 16, kind: 'crane' },
      { x: 2100, y: -720, w: 340, h: 18, surf: 'nohook', kind: 'crane' },
      // E: the glass tower over the podium (an arch underneath to walk through)
      { x: 2460, y: -820, w: 100, h: 490, surf: 'nohook', kind: 'glass' },
      // E: balconies up the shaft
      { x: 2760, y: -420, w: 60, h: 10, kind: 'balcony' },
      { x: 2560, y: -540, w: 60, h: 10, kind: 'balcony' },
      { x: 2760, y: -660, w: 60, h: 10, kind: 'balcony' },
      // E: water tank on the shaft's right-hand roof (stand under it: cover)
      { x: 2848, y: -868, w: 56, h: 40, kind: 'tank' },
      // F: stairwell. Outer walls are slick; door at the bottom left.
      { x: 3000, y: -1280, w: 20, h: 390, surf: 'nohook', kind: 'wall', opaque: true },
      { x: 3380, y: -1280, w: 20, h: 480, surf: 'nohook', kind: 'wall', opaque: true },
      // floors: gap left, right, left, then the roof's gap right
      { x: 3020, y: -920, w: 70, h: 16, kind: 'floor', opaque: true }, { x: 3160, y: -920, w: 220, h: 16, kind: 'floor', opaque: true },
      { x: 3020, y: -1040, w: 240, h: 16, kind: 'floor', opaque: true }, { x: 3330, y: -1040, w: 50, h: 16, kind: 'floor', opaque: true },
      { x: 3020, y: -1160, w: 70, h: 16, kind: 'floor', opaque: true }, { x: 3160, y: -1160, w: 220, h: 16, kind: 'floor', opaque: true },
      { x: 3000, y: -1280, w: 240, h: 20, surf: 'nohook', kind: 'roof', opaque: true }, { x: 3240, y: -1280, w: 20, h: 20, kind: 'lip', opaque: true },
      { x: 3330, y: -1280, w: 20, h: 20, kind: 'lip', opaque: true }, { x: 3350, y: -1280, w: 50, h: 20, surf: 'nohook', kind: 'roof', opaque: true },
      // G: the mast and the water tower
      post(3540, -1560),
      { x: 3640, y: -1300, w: 130, h: 60, kind: 'watertower' },
      { x: 3650, y: -1240, w: 10, h: 1840, kind: 'leg' }, { x: 3750, y: -1240, w: 10, h: 1840, kind: 'leg' },
    ],
    props: [],
    scenery: [],
    // Drawn behind everything: the stairwell's inside wall.
    backs: [{ x: 3000, y: -1280, w: 400, h: 480 }],
    // The water tank's shade blocks the drone's light.
    cover: [{ x: 2848, y: -868, w: 56, h: 40 }],
    drones: [{ x0: 2600, x1: 2780, y: -1080 }],
    survivor: { x: 3705, y: -1300 },
    checkpoints: [
      // inside the stairwell door, before the flood comes in after her
      { x0: 3020, y0: -900, x1: 3110, y1: -800, x: 3060, y: -800 - H },
    ],
    water: {
      y: 0,
      surges: [
        { when: { x: 250 }, to: -95, rate: 7 },        // 1: leaving the start roof; drowns the low route
        { when: { x: 1715 }, to: -195, rate: 9 },      // 2: leaving the chill roof; floats the boat to the crane
        { when: { x: 2565 }, to: -740, rate: 18 },     // 3: into the shaft; follows her up
        { when: { x: 3030 }, to: -1240, rate: 12, rushTo: -770, rush: 150 },   // 4: into the stairwell: races to the door, then floods it floor by floor
      ],
    },
    // Where the camera fits a whole space instead of following closely.
    zones: [
      { x0: 2440, x1: 2960, y0: -1120, y1: -160 },   // the shaft
      { x0: 2960, x1: 3440, y0: -1330, y1: -760 },   // the stairwell
    ],
    // The route, for the bot and the playtest report: it measures progress
    // along these points.
    route: [[60, -142], [700, -300], [1300, -320], [1600, -252], [2040, -230], [2400, -272], [2600, -300], [2700, -600], [2870, -802], [3060, -822], [3120, -942], [3250, -1062], [3120, -1182], [3300, -1302], [3705, -1322]],
    sections: [
      { name: 'start', x: -240 }, { name: 'crossing', x: 250 }, { name: 'chill roof', x: 1480 }, { name: 'pool', x: 1715 },
      { name: 'shaft', x: 2565 }, { name: 'stairwell', x: 3020 }, { name: 'tower', x: 3400 },
    ],
  };
}
