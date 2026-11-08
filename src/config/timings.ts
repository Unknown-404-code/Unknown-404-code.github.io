/** Every shelf and book duration, in seconds. Slow enough to enjoy and to follow what is happening. */
export const timings = {
  flyToShelf: 2.8,
  flyToTerminal: 2.8,
  hoverSlide: 0.5,
  takePull: 0.8,
  takeTravel: 1.5,
  takeFlurry: 2,
  pageTurn: 1,
  /** Sliding across to the other page of a spread, on narrow screens. */
  pageSlide: 0.6,
  closeReturn: 2.5,
  /** One way of a fade-through-black, used instead of movement with reduced motion. */
  reducedFade: 0.25,
} as const;
