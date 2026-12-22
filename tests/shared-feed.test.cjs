const test = require("node:test");
const assert = require("node:assert/strict");
const shared = require("../shared-feed.js");
globalThis.SharedFeed = shared;
const model = require("../model.js");
const TOKEN = "github_pat_example_test_only";
const sha = (n) => String(n).padStart(40, "0");
const data = "data:image/png;base64,abc=";
const photo = { id: "upload-photo", src: data, alt: "Photo test" };
const photos = () => model.insert(model.fresh(), [photo]);

function mockGithub() {
  const requests = [];
  const trees = [];
  let manifest = shared.initial();
  let parent = sha(1);
  let failPatch = false;
  let conflictPatch = false;
  let sequence = 0;
  let rateLimited = false;
  const ok = (data) => ({ ok: true, json: async () => data });
  const error = (status) => ({ ok: false, status });
  const fetcher = async (value, { method, headers = {}, body } = {}) => {
    const url = new URL(value);
    body = body && JSON.parse(body);
    requests.push({ url, method, headers, body });
    const path = url.pathname;
    if (url.hostname === "raw.githubusercontent.com") return ok(manifest);
    if (path === "/user") return ok({ login: "editor" });
    if (path.endsWith("/FEED-INSTA"))
      return ok({ permissions: { push: true } });
    if (path.endsWith("/git/ref/heads/feed-data"))
      return ok({ object: { sha: parent } });
    if (method === "GET" && path.includes("/git/commits/"))
      return ok({ tree: { sha: sha(2) } });
    if (path.endsWith("/contents/feed/composition.json")) {
      if (!headers.Authorization) {
        assert.equal(url.searchParams.get("ref"), "feed-data");
        assert.equal(headers.Accept, "application/vnd.github.raw+json");
        return rateLimited ? error(429) : ok(manifest);
      }
      assert.equal(url.searchParams.get("ref"), parent);
      return ok({
        encoding: "base64",
        content: Buffer.from(JSON.stringify(manifest)).toString("base64"),
      });
    }
    if (path.endsWith("/git/blobs")) return ok({ sha: sha(3) });
    if (path.endsWith("/git/trees")) {
      trees.push(body.tree);
      return ok({ sha: sha(4) });
    }
    if (path.endsWith("/git/commits")) {
      assert.deepEqual(body.parents, [parent]);
      return ok({ sha: sha(5 + sequence) });
    }
    if (path.endsWith("/git/refs/heads/feed-data")) {
      assert.equal(body.force, false);
      if (conflictPatch) {
        parent = sha(999);
        manifest = { ...manifest, revision: "other-editor" };
        return error(422);
      }
      parent = body.sha;
      manifest = JSON.parse(
        trees.at(-1).find((entry) => entry.path === "feed/composition.json")
          .content,
      );
      if (failPatch) throw new Error("The network lost the response");
      return ok({ object: { sha: parent } });
    }
    throw new Error(`Unexpected request: ${method} ${path}`);
  };
  return {
    client: shared.create({ fetcher, random: () => `revision-${++sequence}` }),
    requests,
    trees,
    limit: () => {
      rateLimited = true;
    },
    loseResponse: () => {
      failPatch = true;
    },
    race: () => {
      conflictPatch = true;
    },
  };
}

test("public read sends no credential and validates the exact feed order", async () => {
  const { client, requests } = mockGithub();
  const manifest = await client.publicManifest();
  assert.deepEqual(shared.postsFor(manifest, model), model.fresh());
  assert.equal(requests[0].headers.Authorization, undefined);
  assert.equal(requests[0].url.hostname, "api.github.com");
  assert.ok(requests[0].url.searchParams.get("t"));
});
test("the public reader falls back to GitHub raw when the API is rate-limited", async () => {
  const { client, requests, limit } = mockGithub();
  limit();
  assert.deepEqual(await client.publicManifest(), shared.initial());
  assert.equal(requests[1].url.hostname, "raw.githubusercontent.com");
  assert.ok(requests[1].url.pathname.includes("/refs/heads/feed-data/"));
  assert.equal(requests[1].headers.Authorization, undefined);
});
test("a restricted token is sent only to GitHub API and classic tokens are rejected", async () => {
  const { client, requests } = mockGithub();
  await assert.rejects(client.connect("ghp_token"), /accès limité/);
  assert.equal(requests.length, 0);
  assert.equal(await client.connect(TOKEN), "editor");
  assert.ok(
    requests.every(
      (entry) =>
        entry.url.hostname === "api.github.com" &&
        entry.headers.Authorization === `Bearer ${TOKEN}`,
    ),
  );
});
test("publishing writes the uploaded photo and its manifest in one commit", async () => {
  const { client, trees, requests } = mockGithub();
  const result = await client.publish(TOKEN, photos(), shared.INITIAL);
  assert.equal(result.order[0], "expertises");
  assert.equal(result.order[1], photo.id);
  assert.deepEqual(
    trees[0].map((entry) => entry.path),
    ["feed/images/upload-photo.png", "feed/composition.json"],
  );
  assert.equal(trees[0][0].sha, sha(3));
  assert.equal(
    requests.find((entry) => entry.url.pathname.endsWith("/git/blobs")).body
      .content,
    "abc=",
  );
  const publicPosts = shared.postsFor(await client.publicManifest(), model);
  assert.match(
    publicPosts[1].src,
    /raw\.githubusercontent\.com.*feed-data\/feed\/images\/upload-photo\.png/,
  );
});
test("moving posts writes only their order; deletion removes the image and manifest entry together", async () => {
  const { client, trees, requests } = mockGithub();
  const first = await client.publish(TOKEN, photos(), shared.INITIAL);
  const moved = model.swap(shared.postsFor(first, model), photo.id, "team");
  const second = await client.publish(TOKEN, moved, first.revision);
  assert.equal(second.order.at(-1), photo.id);
  assert.deepEqual(
    trees[1].map((entry) => entry.path),
    ["feed/composition.json"],
  );
  assert.equal(
    requests.filter((entry) => entry.url.pathname.endsWith("/git/blobs"))
      .length,
    1,
  );
  const removed = await client.publish(
    TOKEN,
    model.remove(moved, photo.id),
    second.revision,
  );
  assert.deepEqual(removed.images, {});
  assert.equal(trees[2][0].path, "feed/images/upload-photo.png");
  assert.equal(trees[2][0].sha, null);
  const restored = await client.publish(TOKEN, moved, removed.revision);
  assert.ok(restored.images[photo.id]);
  assert.equal(trees[3][0].sha, sha(3));
});
test("an identical composition does not write another commit", async () => {
  const { client, trees } = mockGithub();
  const result = await client.publish(TOKEN, model.fresh(), shared.INITIAL);
  assert.equal(result.revision, shared.INITIAL);
  assert.equal(trees.length, 0);
});
test("a stale draft cannot overwrite somebody else's shared feed", async () => {
  const { client, requests } = mockGithub();
  await assert.rejects(client.publish(TOKEN, photos(), "outdated"), {
    code: "conflict",
  });
  assert.ok(requests.every((entry) => entry.method === "GET"));
});
test("a concurrent update between the read and ref update is reported as a conflict", async () => {
  const { client, race } = mockGithub();
  race();
  await assert.rejects(client.publish(TOKEN, photos(), shared.INITIAL), {
    code: "conflict",
  });
});
test("a lost response after a successful update recovers the committed state", async () => {
  const { client, loseResponse } = mockGithub();
  loseResponse();
  const result = await client.publish(TOKEN, photos(), shared.INITIAL);
  assert.equal(result.order[1], photo.id);
});
test("only canonical photo paths are accepted and the pinned post cannot move", () => {
  const manifest = shared.initial();
  manifest.order.splice(1, 0, photo.id);
  manifest.images[photo.id] = {
    path: "../../secret.png",
    sha: sha(3),
    alt: "Test",
  };
  assert.throws(() => shared.validate(manifest), /invalide/);
  assert.equal(
    shared.trustedImage(photo.id, "https://example.com/image.jpg", sha(3)),
    null,
  );
  [manifest.order[0], manifest.order[1]] = [
    manifest.order[1],
    manifest.order[0],
  ];
  assert.throws(() => shared.validate(manifest), /illisible/);
});

test("caption-only edits survive publication, reload and removal", async () => {
  const { client, trees } = mockGithub();
  const posts = photos();
  posts[0].caption = "Épinglé";
  posts[1].caption = "Photo\n✨";
  const first = await client.publish(TOKEN, posts, shared.initial().revision);
  const draft = shared.postsFor(first, model);
  assert.equal(draft[0].caption, "Épinglé");
  assert.equal(draft[1].caption, "Photo\n✨");
  draft[1].caption = "";
  draft[2].caption = "Nouvelle légende";
  const second = await client.publish(TOKEN, draft, first.revision);
  assert.equal(trees.at(-1).length, 1);
  assert.notEqual(first.revision, second.revision);
  const restored = shared.postsFor(second, model);
  assert.equal(restored[1].caption, undefined);
  assert.equal(restored[2].caption, "Nouvelle légende");
});

test("carousel slides stay grouped through local and shared saves", async () => {
  const { client, trees } = mockGithub();
  const draft = photos();
  draft[1].slides = ["a","b"].map((id) => ({ ...photo, id: "upload-" + id }));
  const local = model.restore(draft);
  assert.equal(local[1].slides.length, 2);
  const first = await client.publish(TOKEN, local, shared.initial().revision);
  assert.equal(first.order.length, 8);
  const saved = shared.postsFor(first, model);
  assert.equal(saved[1].slides[1].id, "upload-b");
  saved[1].slides = saved[1].slides.slice(1);
  const second = await client.publish(TOKEN, saved, first.revision);
  assert.equal(second.images["upload-a"], undefined);
  assert.equal(trees.at(-1).filter((entry) => entry.sha === null).length, 1);
  assert.throws(() => shared.validate({ ...second, slides: { expertises: ["upload-photo"] } }));
});

test("Peugeot survives legacy manifests, reset and deletion attempts", () => {
  const legacy = shared.initial();
  legacy.order = legacy.order.filter(id => id !== "peugeot");
  const posts = shared.postsFor(legacy, model);
  assert.deepEqual(posts, model.fresh());
  assert.equal(posts[1].id, "peugeot");
  assert.equal(posts[1].frames.length, 5);
  assert.equal(posts[1].frames[4].src, "assets/posts/peugeot/06.jpg");
  assert.equal(model.remove(posts, "peugeot"), posts);
  assert.deepEqual(model.restore(posts), posts);
});
