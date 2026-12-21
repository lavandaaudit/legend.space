// IBONARIUM — global configuration
export const CONFIG = {
  camera: { fov: 72, near: 0.1, far: 24000 },   // v15: далі видно великі туманності глибокого космосу з усіх галактик
  fog: { density: 0.00078 },
  flight: {
    accel: 34,              // повільна, плавна тяга — насолода космосом
    damping: 2.55,
    baseSpeed: 26,
    speedStep: 1.13,
    minMult: 0.22,
    maxMult: 9,
    lookSpeed: 0.0021,
    pitchLimit: 1.52,
    spawnGlide: 8,          // units/s gentle drift at spawn before first input
  },
  paintings: {
    loadDistance: 320,      // start loading media
    videoPlayDistance: 105,
    videoPauseDistance: 135,
    highlightDistance: 30,  // proximity highlight radius
    interactDistance: 26,   // [E] inspect radius
  },
  inspector: {
    tweenDuration: 2.3,
    minZoomFactor: 0.42,    // closest dolly (fraction of fit distance)
    maxZoomFactor: 1.75,
  },
  autopilot: { duration: 3.4, speed: 480, minS: 24, maxS: 210 },  // повільний кінематографічний автопілот (v5: світ ×1.7 — швидкість пропорційно вгору)
  sun: {
    distance: 5600,
    radius: 300,
    weatherRefreshMs: 30 * 60 * 1000,
  },
  livingText: {
    formDistance: 165,
    dissolveDistance: 205,
    formDuration: 3.2,      // slower, dreamier dissolves
    dissolveDuration: 3.6,
  },
  messages: [
    'HELLO, TRAVELER.',
    'YOU HAVE ENTERED ANOTHER WORLD.',
    'LOOK CLOSER.',
    'ART IS NEVER STILL.',
    'YOU ARE NOT JUST OBSERVING.',
    'KEEP EXPLORING.',
  ],
  hints: {
    boundsLimit: 3400,
    boundsText: 'TURN BACK — LEAVING THE KNOWN UNIVERSE',
  },
};
