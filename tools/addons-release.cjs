#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { execFileSync } = require("child_process");

const root = path.resolve(__dirname, "..");
const addonsDir = path.join(root, "addons");
const catalogPath = path.join(addonsDir, "catalog.json");

const sha256 = str => crypto.createHash("sha256").update(str, "utf8").digest("hex");

function run() {
  let prevDeploy = 0;
  if (fs.existsSync(catalogPath)) {
    try { prevDeploy = Number(JSON.parse(fs.readFileSync(catalogPath, "utf8")).deploy || 0); } catch (_) {}
  }
  const commit = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
  const dirs = fs.readdirSync(addonsDir, { withFileTypes: true })
    .filter(d => d.isDirectory() && d.name !== "resources")
    .map(d => d.name)
    .sort();

  const presets = [];
  for (const dir of dirs) {
    const relFile = `addons/${dir}/preset.json`;
    const absFile = path.join(root, relFile);
    if (!fs.existsSync(absFile)) continue;
    const raw = fs.readFileSync(absFile, "utf8");
    const p = JSON.parse(raw);
    const resources = {};
    for (const [rk, rv] of Object.entries(p.resources || {})) {
      if (!rv.src) continue;
      const absRes = path.join(root, rv.src);
      const resRaw = fs.readFileSync(absRes, "utf8");
      resources[rk] = { file: rv.src, sha256: sha256(resRaw) };
    }
    presets.push({
      id: p.id,
      version: p.version,
      minEngine: p.minEngine,
      name: p.name,
      icon: p.icon,
      genres: p.genres,
      file: relFile,
      sha256: sha256(raw),
      resources
    });
  }

  const catalog = {
    catalogVersion: 1,
    deploy: prevDeploy + 1,
    commit,
    presets,
    signature: null
  };
  fs.writeFileSync(catalogPath, JSON.stringify(catalog, null, 2) + "\n", "utf8");
  console.log(`Generated addons/catalog.json (deploy=${catalog.deploy}, commit=${commit.slice(0, 7)}, presets=${presets.length})`);
}

run();
