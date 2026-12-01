// Node resolve hook for tests only. Babylon's deep imports look like
// "@babylonjs/core/Materials/standardMaterial" with no ".js", which Node's ESM loader rejects.
// This hook retries such specifiers with ".js" appended. Used by tests/babylon-node.mjs.
// Written as a synchronous function so it works with both module.registerHooks and module.register.
export function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith("@babylonjs/core/") && !/\.m?js$/.test(specifier)) {
    try {
      return nextResolve(specifier + ".js", context);
    } catch {
      // fall through to the default resolution (the normal error message stays)
    }
  }
  return nextResolve(specifier, context);
}
