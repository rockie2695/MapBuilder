/**
 * Perf probe flags, parsed once: `?noroads ?noareas ?nocities ?noveg
 * ?norivers ?nopeaks ?noflow`.
 *
 * Stripping one scene layer at a time from the query string isolates the cost of
 * that layer while profiling a dense map (see README, "Performance"). `?noflow`
 * freezes the animated water textures for a fair static-frame comparison.
 */
export const PROBE = new URLSearchParams(typeof location !== 'undefined' ? location.search : '')
