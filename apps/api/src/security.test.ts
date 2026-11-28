import assert from "node:assert/strict";
import test from "node:test";
import { isHttpOrigin, isSafeCssColor, isSafeExternalUrl, isSafeProfileAssetUrl, isSafeProfileBlockLayout, isSafeProfileBlockStyle, resolveJwtSecret } from "./security.js";

test("external URLs allow HTTP(S) but reject executable and credential-bearing URLs", () => {
  assert.equal(isSafeExternalUrl("https://inkrp.example/profile"), true);
  assert.equal(isSafeExternalUrl("http://localhost:5173/image.png"), true);
  assert.equal(isSafeExternalUrl("cdn.inkrp.example/image.gif"), true);
  assert.equal(isSafeExternalUrl("localhost:4000/image.png"), true);
  assert.equal(isSafeExternalUrl("javascript:alert(1)"), false);
  assert.equal(isSafeExternalUrl("data:text/html,<script>alert(1)</script>"), false);
  assert.equal(isSafeExternalUrl("//inkrp.example/image.png"), false);
  assert.equal(isSafeExternalUrl("https://user:pass@inkrp.example/image.png"), false);
});

test("profile assets allow stored media URLs but reject arbitrary local paths", () => {
  assert.equal(isSafeProfileAssetUrl("/api/media/c123456789012345678901234"), true);
  assert.equal(isSafeProfileAssetUrl("/api/media/../../secret"), false);
  assert.equal(isSafeProfileAssetUrl("/uploads/private.png"), false);
  assert.equal(isSafeProfileAssetUrl("https://cdn.example/image.gif"), true);
});

test("profile themes accept colors without accepting CSS resource expressions", () => {
  assert.equal(isSafeCssColor("#d3e8ad"), true);
  assert.equal(isSafeCssColor("rgb(12, 16, 20)"), true);
  assert.equal(isSafeCssColor("linear-gradient(135deg, #151819, #4b6580)"), true);
  assert.equal(isSafeCssColor("linear-gradient(361deg, #151819, #4b6580)"), false);
  assert.equal(isSafeCssColor("linear-gradient(135deg, #151819, url(https://attacker.example))"), false);
  assert.equal(isSafeCssColor("url(https://attacker.example/pixel)"), false);
  assert.equal(isSafeCssColor("var(--secret)"), false);
});

test("profile block styles accept bounded typography and reject unsafe style values", () => {
  assert.equal(isSafeProfileBlockStyle({
    backgroundColor: "linear-gradient(135deg, #151819, #4b6580)",
    textColor: "#e5e7eb",
    padding: 20,
    borderRadius: 8,
    fontFamily: "serif",
    fontSize: 24,
    opacity: 0.8,
    lineHeight: 1.5,
    letterSpacing: 0.2,
    layerName: "About me",
    shadow: "soft",
    align: "center",
    linkUrl: "https://example.com",
  }), true);
  assert.equal(isSafeProfileBlockStyle({ backgroundColor: "url(https://attacker.example)" }), false);
  assert.equal(isSafeProfileBlockStyle({ textColor: "linear-gradient(90deg, #000000, #ffffff)" }), false);
  assert.equal(isSafeProfileBlockStyle({ padding: 100 }), false);
  assert.equal(isSafeProfileBlockStyle({ opacity: 1.1 }), false);
  assert.equal(isSafeProfileBlockStyle({ linkUrl: "javascript:alert(1)" }), false);
});

test("freeform layouts stay inside the canvas and use bounded z-order", () => {
  assert.equal(isSafeProfileBlockLayout({ layoutX: 2, layoutY: 2, layoutWidth: 46, layoutHeight: 20, zIndex: 1, layoutLocked: true }), true);
  assert.equal(isSafeProfileBlockLayout({ layoutX: 10, layoutY: 10, layoutWidth: 4, layoutHeight: 2, layoutRotation: -180 }), true);
  assert.equal(isSafeProfileBlockLayout({ layoutRotation: 181 }), false);
  assert.equal(isSafeProfileBlockLayout({ layoutX: 60, layoutWidth: 46 }), false);
  assert.equal(isSafeProfileBlockLayout({ layoutY: 90, layoutHeight: 20 }), false);
  assert.equal(isSafeProfileBlockLayout({ zIndex: 41 }), false);
  assert.equal(isSafeProfileBlockLayout({ layoutX: Number.NaN }), false);
});

test("CORS configuration accepts only one exact HTTP(S) origin", () => {
  assert.equal(isHttpOrigin("https://inkrp.example"), true);
  assert.equal(isHttpOrigin("http://localhost:5173"), true);
  assert.equal(isHttpOrigin("*"), false);
  assert.equal(isHttpOrigin("https://inkrp.example/path"), false);
});

test("production requires a unique, sufficiently long session secret", () => {
  assert.throws(() => resolveJwtSecret(undefined, true), /JWT_SECRET/);
  assert.throws(() => resolveJwtSecret("short", true), /JWT_SECRET/);
  assert.throws(() => resolveJwtSecret("replace-with-a-long-random-secret", true), /JWT_SECRET/);
  assert.equal(resolveJwtSecret("a".repeat(48), true), "a".repeat(48));
  assert.equal(resolveJwtSecret(undefined, false), "development-only-change-before-production");
});
