/**
 * Perf probe flags, parsed once: `?noroads ?noareas ?nocities ?noveg ?norivers`.
 *
 * Stripping one scene layer at a time from the query string isolates the cost of
 * that layer while profiling a dense map (see README, "Performance").
 */
export const PROBE = new URLSearchParams(typeof location !== 'undefined' ? location.search : '')
