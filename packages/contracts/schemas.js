/**
 * Resolution shim for `@dheergayush/contracts/schemas`. See schemas.d.ts.
 * Node itself uses the `exports` map and never loads this file; it exists for
 * node10-style resolvers.
 */
module.exports = require('./dist/generated/schemas');
