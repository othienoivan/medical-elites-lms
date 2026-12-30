import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
const read = p => readFile(new URL("../"+p, import.meta.url), "utf8");
const code = stripTypeScriptTypes(await read("src/branding/identity.ts"));
const identity = await import("data:text/javascript;base64," + Buffer.from(code).toString("base64"));
const { MEDICAL_ELITES_BRAND: brand, resolveBranding, contrastRatio, safeBrandAsset, shouldUseWorkspaceBranding, readableForeground } = identity;

test("default academic color palette has accessible action, link and sidebar text", () => {
  const b = resolveBranding();
  assert.equal(b.primary, "#0F766E");
  assert.equal(b.sidebar, "#0C2340");
  assert.equal(b.accent, "#D4AF37");
  assert.ok(contrastRatio(b.primary,b.onPrimary)>=4.5);
  assert.ok(contrastRatio(b.link,"#FFFFFF")>=4.5);
  assert.ok(contrastRatio(b.sidebar,"#FFFFFF")>=7);
  assert.ok(contrastRatio(brand.accent,b.sidebar)>=4.5);
});

test("tenant branding respects valid custom colors and safely falls back on invalid or low-contrast choices", () => {
  const custom = resolveBranding({primaryColor:"#EEEEEE",secondaryColor:"#FFFFFF",accentColor:"#AABBCC",seoTitle:"Test school",faviconUrl:"https://example.edu/favicon.png"});
  assert.equal(custom.primary,"#EEEEEE");
  assert.equal(custom.onPrimary,"#000000");
  assert.equal(custom.sidebar,brand.secondary);
  assert.equal(custom.accent,"#AABBCC");
  assert.equal(custom.title,"Test school");
  assert.ok(contrastRatio(custom.link,"#FFFFFF")>=4.5);
  for (const color of ["#FFFFFF","#FFFF00","#777777","#112233","#000000","#AE12DC"]) assert.ok(contrastRatio(color,readableForeground(color))>=4.5);
  const defaults = resolveBranding({primaryColor:"red; background: url(bad)",faviconUrl:"javascript:bad"});
  assert.equal(defaults.primary,brand.primary);
  assert.equal(defaults.favicon,brand.favicon);
  assert.equal(resolveBranding(null).title,brand.title);
});

test("only safe asset URLs are accepted; public and platform routes retain parent brand", () => {
  for (const url of ["javascript:alert(1)","data:image/svg+xml,x","//example.org/x","http://example.org/x","https://user:pass@example.org/x"]) assert.equal(safeBrandAsset(url),undefined);
  assert.equal(safeBrandAsset("/brand/icon-192.png"),"/brand/icon-192.png");
  assert.equal(safeBrandAsset("https://example.org/icon.png"),"https://example.org/icon.png");
  for (const route of ["/","/login","/register","/marketplace/item/xyz","/platform/branding","/share/abc","/open-live/abc","/store/tutor"]) assert.equal(shouldUseWorkspaceBranding(route,true),false);
  for (const route of ["/dashboard","/tutor/lessons","/admin","/student/library"]) {
    assert.equal(shouldUseWorkspaceBranding(route,true),true);
    assert.equal(shouldUseWorkspaceBranding(route,false),false);
  }
});

test("PWA and social images exist in the declared formats and sizes; checkout logo exists",async()=>{
  const m=JSON.parse(await read("public/manifest.webmanifest"));
  assert.equal(m.theme_color,brand.secondary);
  for (const icon of m.icons) {
    const b=await readFile(new URL("../public"+icon.src,import.meta.url));
    assert.equal(b.subarray(1,4).toString(),"PNG");
    const [w,h]=icon.sizes.split("x").map(Number);
    assert.equal(b.readUInt32BE(16),w);assert.equal(b.readUInt32BE(20),h);
  }
  assert.ok(m.icons.some(x=>x.purpose==="maskable"));
  const social=await readFile(new URL("../public/images/medical-elites-social-card.png",import.meta.url));
  assert.equal(social.readUInt32BE(16),1200);assert.equal(social.readUInt32BE(20),630);
  const logo=await readFile(new URL("../public/images/logo.png",import.meta.url));
  assert.equal(logo.readUInt32BE(16),512);
  assert.match(await read("index.html"),/medical-elites-social-card\.png/);
});

test("portal layouts share parent emblem and tenant-specific branding is scoped and reset",async()=>{
  for(const file of ["src/components/layout/StudentLayout.tsx","src/components/layout/TutorLayout.tsx","src/components/layout/AdminLayout.tsx","src/components/platform/PlatformLayout.tsx"]) assert.match(await read(file),/<PortalBrand /);
  const effect=await read("src/components/layout/SiteIdentityEffects.tsx");
  assert.match(effect,/activeMembership\?\.tenantId === activeTenant\?\.id/);
  assert.match(effect,/style\.removeProperty/);
  assert.match(effect,/shouldUseWorkspaceBranding/);
  assert.match(await read("src/components/ui/PortalBrand.tsx"),/safeBrandAsset/);
  assert.match(await read("src/components/ui/Button.tsx"),/bg-brand-primary text-brand-on-primary/);
});
