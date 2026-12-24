/**
 * Sonic 3 & Knuckles — 1:1 SPG Core Engine (Zero-DOM, Deterministic 60 Hz Library).
 *
 * This barrel exports the complete physics, terrain height-map sensor, camera,
 * animator, and Tails sidekick simulation core with ZERO browser/DOM dependencies
 * so it can run identically in browsers, Node.js headless tests, or custom frontends.
 */
export * from './constants';
export * from './tiles';
export * from './terrain';
export * from './terrainShapes';
export * from './rockCanvas';
export * from './tileBlocks';
export * from './player';
export * from './camera';
export * from './animator';
export * from './sidekick';
export * from './rng';
