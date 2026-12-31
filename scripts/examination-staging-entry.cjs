"use strict";
// Copied into the generated staging-only lib directory; never used by production.
const scope = require("./examination-staging-scope.json");
const config = JSON.parse(process.env.FIREBASE_CONFIG || "{}");
const projects = [process.env.GCLOUD_PROJECT, process.env.GOOGLE_CLOUD_PROJECT, config.projectId].filter(Boolean);
if (!projects.length || projects.some(project => project !== scope.project)) {
  throw Error("Staging-only entry point: project mismatch");
}
if (config.storageBucket && ![`${scope.project}.appspot.com`, `${scope.project}.firebasestorage.app`].includes(config.storageBucket)) {
  throw Error("Staging-only entry point: bucket mismatch");
}

const original = require("./index.js");
const params = require("firebase-functions/params");
for (const name of scope.functions) {
  const fn = original[name];
  if (!fn || !fn.__endpoint || (fn.__endpoint.secretEnvironmentVariables || []).length) {
    throw Error("Invalid or secret-dependent staging function: " + name);
  }
  exports[name] = fn;
}

// Firebase SDK registers global defineSecret declarations during discovery,
// even for functions that aren't exported. Clearing the exact, reviewed unused
// declarations is a staging-only workaround using an internal SDK API. The
// independent manifest check must fail closed on changes to the SDK contract.
if (JSON.stringify(params.declaredParams.map(p => p.name).sort()) !== JSON.stringify([...scope.globalSecretDeclarations].sort())) {
  throw Error("Unexpected global deployment parameters");
}
if (typeof params.clearParams !== "function") throw Error("Unsupported Firebase SDK");
params.clearParams();
if (params.declaredParams.length) throw Error("Staging parameter clearance failed");
