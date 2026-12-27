/* Confetti: fetched the first time it is needed, and never for a visitor who
   has asked for reduced motion. */
let _confetti = null;

export async function fireConfetti(options = {}) {
  if (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    return;
  }
  if (!_confetti) _confetti = (await import("canvas-confetti")).default;
  _confetti({
    particleCount: 80,
    spread: 70,
    origin: { y: 0.6 },
    ...options,
  });
}
