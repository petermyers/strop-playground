# strop playground

A consumer project for [strop](https://github.com/petermyers/strop): it uses strop the way
a user does, as an installed dependency, and checks that the exports, types, ESM and
CommonJS usage, and source maps all work. Nothing here imports strop's source directly.

By default it tests the **published** package (`strop` from npm). CI runs the checks on
every push and weekly against the latest release, so a broken release is caught even when
nothing changes here.

```sh
npm ci
npm run typecheck  # TS 7: nodenext, bundler, node16; TS 5.9: legacy "moduleResolution": "node"
npm test           # node --test, with source maps
npm run test:cjs   # CommonJS: compile cjs/ with TS 7 (nodenext) and TS 5.9 (commonjs + node), then run
```

## Testing a local build of strop

To check a change before publishing it, install a local checkout instead. `setup` builds
it and installs the tarball `npm pack` produces, which is exactly what `npm publish` would
upload (unlike `npm link` or a `file:` folder dependency, which would hide packaging
mistakes):

```sh
npm run setup                  # the checkout at ../strop
npm run setup -- ../my-strop   # or any other path
npm run check                  # setup + typecheck + test + test:cjs, using ../strop
```

This changes `package.json` and the lockfile to point at the tarball; don't commit that.
`git checkout package.json package-lock.json && npm ci` goes back to the published version.

## What is checked

- `test/exports.test.ts`: the exact export list, internals not importable, `require()`
  from CommonJS, no runtime dependencies.
- `test/usage.test.ts`: realistic use (sources, a Lambda-style pipeline, `Result`, Node and
  web interop, fork/observe, timers, cancellation, custom sources, stack traces into
  `node_modules/strop/src`).
- `cjs/`: a separate CommonJS package (like many Lambda projects). Its TypeScript compiles to
  `require('strop')` and is run, both with modern (`nodenext`) and legacy (`commonjs` +
  `"moduleResolution": "node"`, TS 5.9) settings.
- `types/api.ts`: type-level checks against the shipped `.d.ts` (inference, covariance,
  and `@ts-expect-error` for misuse).
- `legacy/check.ts`: typechecks with TS 5.9 and `"moduleResolution": "node"`.
