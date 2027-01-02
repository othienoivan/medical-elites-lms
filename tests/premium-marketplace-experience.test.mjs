import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = name => readFileSync(new URL("../" + name, import.meta.url), "utf8");
const page = name => read("src/pages/marketplace/" + name + ".tsx");
test("marketplace preserves catalogue filtering and commerce destinations", () => {
  const home = page("MarketplaceHomePage");
  assert.match(home, /filterMarketplaceProducts\(products, term, category, type\)/);
  assert.match(home, /ratingAverage >= minimumRating/);
  assert.match(home, /a\.price\.currency\.localeCompare\(b\.price\.currency\)/);
  for (const route of ["/marketplace/cart", "/marketplace/wishlist", "/student/library", "/marketplace/insights", "/marketplace/sell", "/marketplace/seller-analytics"]) assert.ok(home.includes(route), route);
  assert.match(home, /aria-label="Search marketplace"/);
  assert.match(home, /Not yet rated/);
  assert.match(home, /void refresh\(\)/);
});
test("product access and buying continue to use existing services", () => {
  const product = page("MarketplaceProductPage");
  assert.match(product, /product\.status !== "published" && !isOwner/);
  assert.match(product, /MarketplaceCommerceService\.buyProduct/);
  assert.match(product, /MarketplaceCommerceService\.validateCoupon/);
  assert.match(product, /MarketplaceCommerceService\.addToCart/);
  assert.match(product, /MarketplaceCommerceService\.toggleWishlist/);
  assert.match(product, /window\.location\.assign\(result\.checkoutUrl\)/);
  assert.match(product, /key=\{JSON\.stringify\(\[productId, currentUser\?\.uid\]\)\}/);
  assert.match(product, /Related resources could not be loaded/);
});
test("checkout preserves server authority, payment choices, redirects and failure recovery", () => {
  const checkout = page("MarketplaceCheckoutPage");
  assert.match(checkout, /MarketplaceCommerceService\.checkout\(/);
  assert.match(checkout, /window\.location\.assign\(result\.checkoutUrl\)/);
  assert.match(checkout, /marketplace\/orders\?payment=complete/);
  assert.match(checkout, /"mobile_money"/);
  assert.match(checkout, /<PaymentMethodSelector/);
  assert.match(read("src/components/marketplace/PaymentMethodSelector.tsx"), /value: "card"/);
  assert.match(checkout, /submitting\.current/);
  assert.match(checkout, /mixedCurrency/);
  assert.match(checkout, /Unable to load your cart/);
  assert.ok(checkout.includes('key={currentUser?.uid ?? "visitor"}'));
});
test("storefront retains publication filter and owner controls, and cache advances", () => {
  const seller = page("MarketplaceSellerPage");
  assert.match(seller, /product\.status === "published"/);
  assert.match(seller, /currentUser\?\.uid === seller\.ownerUid/);
  assert.match(seller, /seller\.verified/);
  assert.match(read("public/sw.js"), /admin-v4-market-v5/);
});
