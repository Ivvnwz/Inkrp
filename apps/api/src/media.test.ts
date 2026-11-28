import assert from "node:assert/strict";
import test from "node:test";
import { isValidImageUpload, MAX_IMAGE_UPLOAD_BYTES } from "./media.js";

test("image upload validation accepts supported image signatures", () => {
  assert.equal(isValidImageUpload("image/gif", Buffer.from("GIF89a")), true);
  assert.equal(isValidImageUpload("image/jpeg", Buffer.from([0xff, 0xd8, 0xff])), true);
  assert.equal(isValidImageUpload("image/png", Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), true);
  assert.equal(isValidImageUpload("image/webp", Buffer.from("RIFF0000WEBP")), true);
});

test("image upload validation rejects unsupported, mismatched, empty, and oversized files", () => {
  assert.equal(isValidImageUpload("image/svg+xml", Buffer.from("<svg/>")), false);
  assert.equal(isValidImageUpload("image/png", Buffer.from("GIF89a")), false);
  assert.equal(isValidImageUpload("image/gif", Buffer.alloc(0)), false);
  assert.equal(isValidImageUpload("image/gif", Buffer.alloc(MAX_IMAGE_UPLOAD_BYTES + 1)), false);
});
