# Upgrading from Node.js Mobile 18 to 22

This tree is based on Node.js **v22.24.0 (LTS)**. `NODE_MOBILE_VERSION_STRING` and `process.versions.mobile` report **22.24.0**.

## Why Node 22

Node.js 24 dropped prebuilt/ARMv7 support. Node **22.24.0** is the last maintained LTS line that still builds for 32-bit ARM (`armeabi-v7a`) and also includes the built-in zstd API added in Node 22.15.0, so an application can keep ARMv7 and still use zstd. Node 23.11.1 was the final individual release with ARMv7 binaries, but that non-LTS line is already end-of-life and is not the target here. Node 24 and 26 are not ARMv7 targets.

## What changes for applications

- `process.versions.modules` is now **127** (108 in Node 18). Rebuild native addons against the new headers and libraries; do not copy a Node 18 `.node` binary into the app.
- The Node-API support range is 1 through 10. Rebuilding a Node-API addon from source is still required and should be checked on a device.
- Node 22 includes the zstd compression API (`zlib.zstdCompressSync`, `zstdDecompressSync`, and stream variants). This is the API that was missing in the Node 18 baseline.
- JavaScript released between Node 18 and Node 22 includes upstream removals and deprecations. Check the application against the Node.js migration guides.
- The Android and iOS library names and public embedding APIs stay the same.

## Features intentionally not enabled

- `node:sqlite`: built with `--without-sqlite` to keep the mobile binary smaller and avoid another native dependency.
- ICU / full `Intl`: built with `--with-intl=none`, as before.
- OpenSSL assembly: built with `--openssl-no-asm` on mobile.
- QUIC experimental features stay off. FFI and Temporal are Node 26 additions and do not exist in this Node 22 runtime.

The existing mobile limitations still apply: spawning arbitrary child processes is not supported, `process.exit()` is not suitable for App Store apps, and iOS runs V8 without JIT. Test newly added Node 22 APIs on the target OS.

## Build environment

- Android: NDK **r29** and Android API level 24 or later. `tools/android_build.sh` produces `armeabi-v7a`, `arm64-v8a`, and `x86_64`.
- iOS: **Xcode 16.4 or newer**; deployment target remains iOS 13.0.
- Node 22 uses C++17 for the shared C++ build. Python 3.12 is used by CI.
- V8 trap handling stays disabled on Android and iOS devices and is only available on the x86_64 iOS Simulator.
- Android libraries are linked with `-Wl,-z,max-page-size=16384`, and CI runs `tools/check_android_16kb.py` to fail if a LOAD segment is below 16 KB aligned.

## Optional performance work

Compare the Node 22.24.0 build with the released Node 18.20.4 build on the same device. Node 22 includes a module compile cache; it is opt-in and the application owns the writable cache directory, so the runtime does not choose it. Call the following before loading the rest of the application:

```js
const { enableCompileCache } = require('node:module');
enableCompileCache(appOwnedCacheDirectory);
```

`NODE_COMPILE_CACHE=<directory>` has the same effect. Measure the first load separately from warm loads, and do not expect JIT-level speed on iOS. Leave LTO, pointer compression, extra V8 flags, and native CPU tuning off unless they are measured and native-addon compatibility is checked.

The repository includes [test-mobile-runtime-smoke.js](../test/parallel/test-mobile-runtime-smoke.js) and [runtime-benchmark.js](../tools/mobile-test/runtime-benchmark.js). Run them through the Android/iOS host app; they do not replace an app-level cold-start measurement.

## Validation checklist

1. Build all CI targets; confirm every Android ABI includes 16 KB-aligned LOAD segments.
2. Rebuild one Node-API addon and load it through the app bridge.
3. Test CommonJS, ESM imports, file system, streams, crypto, TLS/network, zstd, and shutdown on a real device.
4. Test ARMv7 on an API-24-or-newer armeabi-v7a device or emulator.
5. Record benchmark results before keeping an optional performance change.
