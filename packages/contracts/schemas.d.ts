/**
 * Resolution shim for `@dheergayush/contracts/schemas`.
 *
 * The `exports` map in package.json is what Node and any modern bundler use. The API
 * compiles with `moduleResolution: "Node"` (node10), which predates `exports` and
 * looks for a real file at the subpath instead — this is that file. Both routes land
 * on the same generated module.
 */
export * from './dist/generated/schemas';
