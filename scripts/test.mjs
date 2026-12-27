// Runs each test file in one process. `node --test` is not required, which
// keeps the project portable to environments where spawning child processes is
// restricted.
await import("../test/engine.test.js");
await import("../test/simulation.test.js");
await import("../test/format.test.js");
await import("../test/hex-engine.test.js");
await import("../test/hex-save.test.js");
