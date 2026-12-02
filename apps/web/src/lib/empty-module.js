/**
 * An empty object, for browser bundles that must not receive a Node built-in.
 *
 * ⚠ THIS EXISTS BECAUSE TURBOPACK AND WEBPACK DISAGREE ABOUT `fs`. `@xenova/transformers`
 * decides whether it is running in Node by asking `Object.keys(fs).length === 0`. Webpack
 * used to hand browser bundles an EMPTY OBJECT for Node built-ins, so that test answered
 * "not Node" and everything worked. Turbopack — the default since Next 16 — hands back
 * `undefined`, and `Object.keys(undefined)` THROWS at module-evaluation time.
 *
 * The symptom was a transcription feature that appeared to have a network problem: the
 * import failed before anything was fetched, and every CDN it would have used answers 200.
 */
/** Named, because an anonymous default export is a lint error and a worse stack trace. */
const EMPTY = {};
export default EMPTY;
