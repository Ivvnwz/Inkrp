import assert from "node:assert/strict";
import test from "node:test";
import { buildDiscoveryProfilePreview } from "./discovery.js";

test("discovery profile preview is absent when the user has no profile", () => {
  assert.equal(buildDiscoveryProfilePreview(null), null);
});

test("discovery profile preview includes bounded design and featured text", () => {
  const preview = buildDiscoveryProfilePreview({
    theme: {
      background: "#123456",
      backgroundImageUrl: "https://example.com/background.gif",
      layoutMode: "freeform",
      columns: 3,
    },
    blocks: [{
      type: "TextBlock",
      config: { title: "  About me  ", text: `  ${"a".repeat(150)}  ` },
    }],
  });

  assert.deepEqual(preview, {
    background: "#123456",
    backgroundImageUrl: "https://example.com/background.gif",
    layoutMode: "freeform",
    columns: 3,
    featuredBlock: {
      type: "TextBlock",
      title: "About me",
      text: "a".repeat(140),
      imageUrl: null,
    },
  });
});

test("discovery profile preview includes only the first gallery image", () => {
  const preview = buildDiscoveryProfilePreview({
    theme: {},
    blocks: [{
      type: "GalleryBlock",
      config: { images: ["https://example.com/first.jpg", "https://example.com/second.jpg"] },
    }],
  });

  assert.equal(preview?.featuredBlock?.imageUrl, "https://example.com/first.jpg");
});
