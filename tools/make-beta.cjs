#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const root = path.resolve(__dirname, "..");
const BETA_NUM = process.env.ZEROBOOK_BETA_NUM || "10";

function buildBetaCore() {
  const srcPath = path.join(root, "zerobook.user.js");
  const outPath = path.join(root, "zerobook-beta.user.js");
  const src = fs.readFileSync(srcPath, "utf8");

  const verMatch = src.match(/^(\/\/ @version\s+)(\d+\.\d+\.\d+)\s*$/m);
  if (!verMatch) throw new Error("Cannot locate @version in zerobook.user.js");
  const baseVer = verMatch[2];
  const betaSuffix = `-beta.${BETA_NUM}`;

  let out = src;
  out = out.replace(/^(\/\/ @name\s+)제로북\s*$/m, "$1제로북 Beta");
  out = out.replace(/^(\/\/ @namespace\s+)https:\/\/zeta-ai\.io\/\s*$/m, "$1https://zeta-ai.io/zerobook-beta");
  out = out.replace(/^(\/\/ @version\s+)\d+\.\d+\.\d+\s*$/m, `$1${baseVer}${betaSuffix}`);
  out = out.replace(
    /^(\/\/ @updateURL\s+)https:\/\/raw\.githubusercontent\.com\/e4493089-cmyk\/zeta-zerobook\/main\/zerobook\.user\.js\s*$/m,
    "$1https://raw.githubusercontent.com/e4493089-cmyk/zeta-zerobook/beta/zerobook-beta.user.js"
  );
  out = out.replace(
    /^(\/\/ @downloadURL\s+)https:\/\/raw\.githubusercontent\.com\/e4493089-cmyk\/zeta-zerobook\/main\/zerobook\.user\.js\s*$/m,
    "$1https://raw.githubusercontent.com/e4493089-cmyk/zeta-zerobook/beta/zerobook-beta.user.js"
  );

  const editionRe = /\/\/ ZEROBOOK_EDITION_BEGIN[\s\S]*?\/\/ ZEROBOOK_EDITION_END/;
  if (!editionRe.test(out)) throw new Error("Missing ZEROBOOK_EDITION_BEGIN/END markers");
  const betaEdition = `// ZEROBOOK_EDITION_BEGIN
  const EDITION = Object.freeze({
    id: "beta",
    title: "제로북 Beta",
    versionSuffix: "${betaSuffix}",
    vaultName: "ZETA-Archive-Encrypted-Beta",
    bridge: "zeta-memory-frame-v2-beta",
    otherBridge: "zeta-memory-frame-v2",
    cloudSlotPrefix: "beta:",
    backupPrefix: "zeta-memory-beta-",
    catalogBranch: "beta"
  });
  // ZEROBOOK_EDITION_END`;
  out = out.replace(editionRe, betaEdition);

  // Guard checks
  if (!out.includes("// zerobook-ios-bridge-v1")) throw new Error("Lost zerobook-ios-bridge-v1 marker");
  if (!out.trimEnd().endsWith("// zerobook-core-end-v1")) throw new Error("Lost zerobook-core-end-v1 marker");
  if (/^\/\/ @namespace\s+https:\/\/zeta-ai\.io\/\s*$/m.test(out)) throw new Error("Stable @namespace leaked into beta");
  if (/indexedDB\.open\("ZETA-Archive-Encrypted"/.test(out)) throw new Error("Stable IndexedDB vault name leaked into beta");
  if (/main\/zerobook\.user\.js/.test(out)) throw new Error("Stable update/download URL leaked into beta");
  if (/zeta-memory-userscript/.test(out)) throw new Error("Old repo name zeta-memory-userscript leaked into beta");

  fs.writeFileSync(outPath, out, "utf8");
  execFileSync(process.execPath, ["--check", outPath], { stdio: "inherit" });
  return { outPath, version: baseVer + betaSuffix, bytes: Buffer.byteLength(out) };
}

function buildBetaIosLoader() {
  const srcPath = path.join(root, "zerobook-ios-loader.user.js");
  const outPath = path.join(root, "zerobook-ios-loader-beta.user.js");
  const src = fs.readFileSync(srcPath, "utf8");

  let out = src;
  out = out.replace(/^(\/\/ @name\s+)제로북 · iOS 로더\s*$/m, "$1제로북 Beta · iOS 로더");
  out = out.replace(/^(\/\/ @namespace\s+)https:\/\/zeta-ai\.io\/zerobook-ios-loader\s*$/m, "$1https://zeta-ai.io/zerobook-ios-loader-beta");
  out = out.replace(/^(\/\/ @version\s+)(\d+\.\d+\.\d+)\s*$/m, `$1$2-beta.${BETA_NUM}`);
  out = out.replace(
    /^(\/\/ @updateURL\s+)https:\/\/raw\.githubusercontent\.com\/e4493089-cmyk\/zeta-zerobook\/main\/zerobook-ios-loader\.user\.js\s*$/m,
    "$1https://raw.githubusercontent.com/e4493089-cmyk/zeta-zerobook/beta/zerobook-ios-loader-beta.user.js"
  );
  out = out.replace(
    /^(\/\/ @downloadURL\s+)https:\/\/raw\.githubusercontent\.com\/e4493089-cmyk\/zeta-zerobook\/main\/zerobook-ios-loader\.user\.js\s*$/m,
    "$1https://raw.githubusercontent.com/e4493089-cmyk/zeta-zerobook/beta/zerobook-ios-loader-beta.user.js"
  );
  out = out.replace(
    'const SOURCE="https://raw.githubusercontent.com/e4493089-cmyk/zeta-zerobook/main/zerobook.user.js";',
    'const SOURCE="https://raw.githubusercontent.com/e4493089-cmyk/zeta-zerobook/beta/zerobook-beta.user.js";'
  );
  out = out.replace(
    'const CACHE="zerobook.ios.loader.runtime.v1"',
    'const CACHE="zerobook.ios.loader.beta.runtime.v1"'
  );
  out = out.replace(
    'if(!/^\\/\\/ @name\\s+제로북\\s*$/m.test(meta)||!/^\\/\\/ @namespace\\s+https:\\/\\/zeta-ai\\.io\\/\\s*$/m.test(meta)||!code.includes("__zetaLongMemoryV2Installed"))return "";',
    'if(!/^\\/\\/ @name\\s+제로북 Beta\\s*$/m.test(meta)||!/^\\/\\/ @namespace\\s+https:\\/\\/zeta-ai\\.io\\/zerobook-beta\\s*$/m.test(meta)||!code.includes("__zetaLongMemoryV2Installed"))return "";'
  );
  out = out.replace(
    'return meta.match(/^\\/\\/ @version\\s+(\\d+\\.\\d+\\.\\d+)\\s*$/m)?.[1]||"";',
    'return meta.match(/^\\/\\/ @version\\s+(\\d+\\.\\d+\\.\\d+(?:-beta\\.\\d+)?)\\s*$/m)?.[1]||"";'
  );
  out = out.replace(
    'const aa=a.split(".").map(Number),bb=b.split(".").map(Number);',
    'const aa=a.split("-")[0].split(".").map(Number),bb=b.split("-")[0].split(".").map(Number);'
  );
  out = out.replace("제로북 iOS · 원본 업데이트 확인", "제로북 Beta iOS · 원본 업데이트 확인");

  if (out.includes("/main/zerobook.user.js")) throw new Error("Stable SOURCE leaked into beta iOS loader");
  if (out.includes('"zerobook.ios.loader.runtime.v1"')) throw new Error("Stable CACHE key leaked into beta iOS loader");

  fs.writeFileSync(outPath, out, "utf8");
  execFileSync(process.execPath, ["--check", outPath], { stdio: "inherit" });
  return { outPath, bytes: Buffer.byteLength(out) };
}

const core = buildBetaCore();
const ios = buildBetaIosLoader();
console.log(`Built ${path.basename(core.outPath)} (${core.version}, ${core.bytes} bytes)`);
console.log(`Built ${path.basename(ios.outPath)} (${ios.bytes} bytes)`);
