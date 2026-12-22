const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
global.SharedFeed = require("../shared-feed.js");
global.FeedModel = require("../model.js");
require("../release.js");

test("release includes every post and its local media in the approved order", () => {
  const posts = global.releasedFeed;
  assert.ok(Object.isFrozen(posts));
  assert.deepEqual(posts.map(p => p.id), ["expertises","upload-yvesrocher2026-1","upload-noel2026-0","peugeot","activations","mots-fleches","emoji","glace","team"]);
  assert.deepEqual(posts.slice(1,4).map(p => 1 + p.slides.length + (p.frames?.length || 0)), [6,4,6]);
  assert.match(posts[1].caption, /Chloé Morand/);
  assert.match(posts[2].caption, /Notre plus belle collab/);
  for (const p of posts) {
    for (const image of [p, ...p.slides, ...(p.frames || [])]) {
      assert.match(image.src, /^(assets\/posts|feed\/images)\//);
      assert.ok(fs.statSync(path.join(__dirname, "..", image.src)).size > 0);
    }
  }
});
