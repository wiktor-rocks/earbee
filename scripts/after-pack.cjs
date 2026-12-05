// electron-builder's afterPack hook (package.json "build.afterPack"): on a
// Windows build, puts the Microsoft Visual C++ runtime next to ONNX
// Runtime's native files, so the beat model and the stems run on a Windows
// without the "Visual C++ Redistributable" installed.
//
// onnxruntime_binding.node and onnxruntime.dll need msvcp140.dll,
// vcruntime140.dll and three more of that runtime. Windows doesn't come
// with them, and Electron doesn't need them, so EarBee itself starts; but
// without them ONNX Runtime can't load ("The specified module could not be
// found."): the beats came from the simple beat finder and the stems
// failed (found on the owner's Windows VM, 2026-12-05). Windows looks for a
// native module's DLLs in its own folder first, so copies there are found.
// Microsoft lets an app ship these files with it this way (app-local).
//
// The copies come from the Visual Studio on the build machine (GitHub's
// windows-latest, for releases and Windows test builds): its newest
// "Redist" folder, the files Microsoft provides for shipping. Without one
// the build fails, rather than making an installer whose beat model and
// stems don't work on many computers.
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

// What onnxruntime_binding.node and onnxruntime.dll import from the
// runtime (objdump -p on each lists its imports).
const RUNTIME = [
  "msvcp140.dll",
  "msvcp140_1.dll",
  "msvcp140_atomic_wait.dll",
  "vcruntime140.dll",
  "vcruntime140_1.dll",
];

/** "14.44.35112" → [14, 44, 35112], for sorting. @param {string} name */
const versionOf = (name) => name.split(".").map(Number);
/** @param {number[]} a @param {number[]} b */
const newer = (a, b) => {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) - (b[i] ?? 0);
  }
  return 0;
};

/**
 * The newest x64 runtime folder of the Visual Studios installed, e.g.
 * …\VC\Redist\MSVC\14.44.35112\x64\Microsoft.VC143.CRT, holding every
 * file of RUNTIME; or null.
 */
function runtimeFolder() {
  const programFiles = process.env["ProgramFiles(x86)"] || "C:\\Program Files (x86)";
  const vswhere = path.join(programFiles, "Microsoft Visual Studio", "Installer", "vswhere.exe");
  if (!fs.existsSync(vswhere)) return null;
  const installs = execFileSync(vswhere, ["-all", "-products", "*", "-property", "installationPath"], {
    encoding: "utf8",
  })
    .split(/\r?\n/)
    .filter(Boolean);
  const found = [];
  for (const install of installs) {
    const redist = path.join(install, "VC", "Redist", "MSVC");
    if (!fs.existsSync(redist)) continue;
    for (const version of fs.readdirSync(redist).filter((name) => /^\d+(\.\d+)+$/.test(name))) {
      const x64 = path.join(redist, version, "x64");
      if (!fs.existsSync(x64)) continue;
      for (const crt of fs.readdirSync(x64).filter((name) => /^Microsoft\.VC\d+\.CRT$/.test(name))) {
        const folder = path.join(x64, crt);
        if (RUNTIME.every((file) => fs.existsSync(path.join(folder, file)))) {
          found.push({ version: versionOf(version), folder });
        }
      }
    }
  }
  found.sort((a, b) => newer(b.version, a.version));
  return found[0]?.folder ?? null;
}

/** @param {{ electronPlatformName: string, appOutDir: string }} context */
exports.default = async function afterPack({ electronPlatformName, appOutDir }) {
  if (electronPlatformName !== "win32") return;
  const binaries = path.join(
    appOutDir,
    "resources",
    "app.asar.unpacked",
    "node_modules",
    "onnxruntime-node",
    "bin",
    "napi-v6",
    "win32",
    "x64",
  );
  if (!fs.existsSync(path.join(binaries, "onnxruntime_binding.node"))) {
    throw new Error(`after-pack: ONNX Runtime's Windows files aren't in ${binaries}`);
  }
  const from = runtimeFolder();
  if (!from) {
    throw new Error(
      "after-pack: no Visual C++ runtime to ship with ONNX Runtime (a Visual Studio with the C++ tools, " +
        "VC\\Redist\\MSVC\\<version>\\x64\\Microsoft.VC*.CRT). Build for Windows on Windows, as the workflows do.",
    );
  }
  for (const file of RUNTIME) fs.copyFileSync(path.join(from, file), path.join(binaries, file));
  console.log(`  • after-pack: the Visual C++ runtime from ${from}, next to ONNX Runtime`);
};
