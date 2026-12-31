import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read=(path)=>readFile(new URL(`../${path}`,import.meta.url),"utf8");

test("service worker ignores non-cacheable application requests",async()=>{
  const source=await read("public/sw.js");
  assert.match(source,/if \(!isCacheableSameOriginRequest\(request\)\) return/);
});

test("successful navigations refresh the canonical SPA shell",async()=>{
  const source=await read("public/sw.js");
  assert.match(source,/request\.mode === "navigate" \? "\/index\.html" : request/);
  assert.match(source,/caches\.match\("\/index\.html"\) \|\| await caches\.match\("\/"\)/);
});

test("cache version is rotated for route recovery",async()=>{
  const source=await read("public/sw.js");
  assert.match(source,/medical-elites-v3-route-recovery-20261014/);
});

test("revalidate cached deep links, preserve offline fallback, and reuse fingerprinted assets", async () => {
  const { runInNewContext } = await import("node:vm");
  const origin = "https://medical-elites-lms-staging.web.app";
  const handlers = {};
  const calls = [];
  const shell = { label: "last-known-good" };
  runInNewContext(await read("public/sw.js"), {
    URL, Response,
    self: { location: { origin }, addEventListener: (name, handler) => { handlers[name] = handler; } },
    caches: { match: async key => key === "/index.html" ? shell : undefined },
    fetch: async (request, options) => {
      calls.push([request.url, options?.cache]);
      throw Error("offline");
    },
  });
  function dispatch(url, mode) {
    let response;
    handlers.fetch({ request: { method: "GET", mode, url }, respondWith: value => { response = value; } });
    return response;
  }
  assert.equal(await dispatch(origin + "/tutor/exam-submissions", "navigate"), shell);
  assert.equal(calls[0][1], "no-cache");
  await dispatch(origin + "/assets/index-123.js", "cors");
  assert.equal(calls[1][1], undefined);
  assert.equal(dispatch("https://firebasestorage.googleapis.com/v0/b/test/o/paper", "cors"), undefined);
  assert.equal(calls.length, 2);
});
