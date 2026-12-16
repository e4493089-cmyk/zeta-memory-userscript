const assert = require("node:assert/strict");
const src = require("node:fs").readFileSync(__dirname + "/../zerobook.user.js", "utf8");
assert.doesNotMatch(src, /generationStop\(|zb-generation-stop|답변 수신 정지/);
assert.match(src, /response=await original\(input,nextInit\)/);
assert.match(src, /echoSeen=true;memoryDiag/);
assert.match(src, /function echoPause\(/);
console.log("passive generation observation passed");
