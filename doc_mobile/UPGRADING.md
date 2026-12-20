# Upgrading from Node.js Mobile 18 to 26

This tree is based on Node.js **v26.15.1 (LTS)** and the `NODE_MOBILE`/`NODE_MOBILE_VERSION_STRING` build metadata now reports **26.15.1**.

## What changes for applications

- `process.versions.modules` is now **147** (it was 108 in Node 18). Rebuild every native addon against the new headers and libraries; do not copy an old Node 18 `.node` file into an app.
- The Node-API range is 1 through 10 (the default for addons remains 8). A source-level Node-API addon should be rebuilt and tested on a device; the ABI promise does not replace that test.
- JavaScript released between Node 18 and Node 26 includes upstream removals and deprecations. Check the application against the Node.js migration guides, especially before relying on old URL, test-runner, or Web API behaviour.
- The Android and iOS library names and public embedding APIs are unchanged. The shipped binaries are still Android shared libraries and an iOS `NodeMobile.xcframework`.

## Features intentionally not enabled in this port

These were not available in the Node 18 mobile baseline and add native dependencies that are not part of the first mobile port. They are disabled explicitly, not silently left to autodetection.

| Node 26 feature | Mobile setting | Reason |
| --- | --- | --- |
| `node:sqlite` / Web Storage | `--without-sqlite` | Avoids a new native dependency and binary-size growth. |
| `node:ffi` | `--without-ffi` | Avoids the bundled libffi integration until it has a mobile implementation and tests. |
| Temporal | `--v8-disable-temporal-support` | Its implementation needs a cross-compiled Rust toolchain; do not make builds depend on whether cargo happens to be installed on the build host. |
| QUIC | upstream default (off) | It was experimental and is not enabled for mobile. |

The existing mobile limitations still apply: ICU/Intl is not built, spawning arbitrary child processes is not supported, `process.exit()` is not suitable for App Store apps, and iOS runs V8 without JIT. Without Intl, Unicode property escapes are still unsupported. Test any newly added Node 26 API on the target OS instead of treating the runtime as a desktop Node installation.

## Build environment

- Android: NDK **r29** (`29.0.14206865`, Clang 21), Android API level 24 or later, Python 3.10–3.15 (CI uses 3.12), and a host C/C++ compiler for build tools. `tools/android_build.sh <ndk> 24 <arch>` builds the supported arches.
- iOS: **Xcode 16.4 or newer** on a supported macOS host and Python 3.12. The deployment target stays at iOS 13.0 in the build settings, but this needs to be checked with the final toolchain on a real device.
- Node 26 compiles C++20. Both the upstream GYP defaults and the mobile iOS settings were raised from C++17 to C++20.
- V8's trap handler remains disabled on Android and iOS devices. It is enabled only for the x86_64 iOS Simulator, which needs it to compile. Do not turn it on for a device build without a separate safety review.

## Optional performance work

The first step is to measure the upgrade: build 26.15.1 without tuning, compare it with the released 18.20.4 build on the same device, and compare later changes against the same 26.15.1 build. Device, OS, thermal state, build type, and cold/warm-run handling must be recorded.

Node 26 includes a module compile cache. It is opt-in and the **application** owns the writable cache directory, so the runtime cannot pick one for it. On Android this is normally a subdirectory of the app's cache directory; on iOS use an app container cache or Application Support directory excluded from backup as appropriate.

```js
// Run this before loading the rest of the application's modules.
const { enableCompileCache } = require('node:module');
enableCompileCache(appOwnedCacheDirectory);
```

The `NODE_COMPILE_CACHE=<directory>` environment variable has the same effect. Cache only files whose contents and load order are controlled by the app, clear it when its references change, and measure the first run separately from warm runs: enabling it can make the first load slower. It is a starting point for startup work, not a guarantee of a speedup on every app. The iOS runtime remains jitless, so do not expect desktop or Android JIT throughput.

`tools/ios_framework_prepare.sh` continues to link the C++ runtime statically and to build V8 with `--v8-options=--jitless`. Do not enable LTO, pointer compression, native CPU tuning, or extra V8 flags by default; each changes addon compatibility or device support and needs its own measurements.

The repository now includes a small device smoke test at [test-mobile-runtime-smoke.js](../test/parallel/test-mobile-runtime-smoke.js). Run it through the existing Android/iOS test harness; it deliberately avoids child processes and checks the reported versions, CommonJS and ESM built-ins, a writable directory round trip, hashing, compression, and a loopback HTTP request. [runtime-benchmark.js](../tools/mobile-test/runtime-benchmark.js) prints a JSON line for repeatable hashing, compression, and JSON timings with peak process-memory fields. Neither script replaces an app-level cold-start measurement or the full device suite.

## Validation checklist before publishing binaries

1. Build all six CI targets and verify the version/ABI values on a device.
2. Load at least one Node-API addon rebuilt for the new headers on each architecture, including an app that uses a native module through the React Native or Cordova bridge.
3. Run the device smoke tests for CommonJS, ESM/dynamic import, file system, streams, crypto, TLS/network, and startup/shutdown on Android and iOS. Re-check Wasm-dependent Web APIs separately in the jitless iOS build.
4. Check Android 16 KB page alignment with the NDK `llvm-readelf` and load the library on a 16 KB environment.
5. Record benchmark results. Keep an optional change only if the gain is repeatable and no primary metric regresses beyond its measurement noise.