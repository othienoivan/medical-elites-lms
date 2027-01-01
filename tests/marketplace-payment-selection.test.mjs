import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

const read = name => readFileSync(new URL("../" + name, import.meta.url), "utf8");
const component = read("src/components/marketplace/PaymentMethodSelector.tsx");
const module = { exports: {} };
const code = ts.transpileModule(component, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
}).outputText;
runInNewContext(code, { module, exports: module.exports, require: createRequire(import.meta.url) });
const PaymentMethodSelector = module.exports.default;
const render = (method, phone = "", disabled = false) => renderToStaticMarkup(React.createElement(PaymentMethodSelector, { method, phone, onMethodChange() {}, onPhoneChange() {}, disabled }));

test("both payment methods render with neither automatically selected", () => {
  const markup = render(null);
  assert.match(markup, /Bank card/);
  assert.match(markup, /Mobile Money/);
  assert.equal((markup.match(/type="radio"/g) ?? []).length, 2);
  assert.doesNotMatch(markup, /checked=""/);
  assert.doesNotMatch(markup, /type="tel"/);
});
test("choosing card checks the card radio and does not collect mobile number", () => {
  const markup = render("card", "256700000001");
  const radio = markup.match(/<input[^>]*type="radio"[^>]*>/g);
  assert.ok(radio.find(input => input.includes('value="card"')).includes('checked=""'));
  assert.ok(!radio.find(input => input.includes('value="mobile_money"')).includes('checked=""'));
  assert.doesNotMatch(markup, /type="tel"/);
});
test("choosing mobile money checks the mobile radio and requires the phone number", () => {
  const markup = render("mobile_money", "256700000001");
  const radio = markup.match(/<input[^>]*type="radio"[^>]*>/g);
  assert.ok(radio.find(input => input.includes('value="mobile_money"')).includes('checked=""'));
  assert.ok(!radio.find(input => input.includes('value="card"')).includes('checked=""'));
  const phone = markup.match(/<input[^>]*type="tel"[^>]*>/)?.[0];
  assert.ok(phone?.includes('required=""'));
  assert.ok(phone?.includes('value="256700000001"'));
});
test("paid product and cart never submit without selection, forward method and only forward mobile phone for mobile money", () => {
  const product = read("src/pages/marketplace/MarketplaceProductPage.tsx");
  const cart = read("src/pages/marketplace/MarketplaceCheckoutPage.tsx");
  for (const source of [product, cart]) {
    assert.match(source, /useState<MarketplacePaymentMethod \| null>\(null\)/);
    assert.match(source, /<PaymentMethodSelector/);
    assert.match(source, /submitting\.current/);
    assert.doesNotMatch(source, /paymentMethod: "card"/);
    assert.match(source, /window\.location\.assign\(result\.checkoutUrl\)/);
  }
  assert.match(product, /if \(!paymentMethod && couponSummary\?\.totalAmount!==0\)/);
  assert.match(product, /paymentMethod: couponSummary\?\.totalAmount===0\?"card":paymentMethod\?\?"card"/);
  assert.match(product, /phoneNumber: paymentMethod === "mobile_money" \? phone\.trim\(\) : undefined/);
  assert.match(product, /couponCode: couponCode\.trim\(\)\.toUpperCase\(\) \|\| undefined/);
  assert.match(cart, /if \(!method && discount\?\.totalAmount!==0\)/);
  assert.match(cart, /phoneNumber: method === "mobile_money" \? phone\.trim\(\) : undefined, paymentMethod: discount\?\.totalAmount===0\?"card":method\?\?"card"/);
});
test("both existing server callables map explicit mobile money to Flutterwave mobilemoneyuganda and card to card", () => {
  const source = read("functions/src/index.ts");
  const single = source.slice(source.indexOf("export const createCommerceCheckout"), source.indexOf("export const createMarketplaceCartCheckout"));
  const cart = source.slice(source.indexOf("export const createMarketplaceCartCheckout"), source.indexOf("export const createMarketplaceCartCheckout") + 15000);
  for (const part of [single, cart]) {
    assert.match(part, /payment_options: paymentMethod === "mobile_money" \? "mobilemoneyuganda" : "card"/);
    assert.match(part, /paymentMethod === "mobile_money" && !phoneNumber/);
    assert.match(part, /phonenumber: phoneNumber \|\| undefined/);
  }
});
