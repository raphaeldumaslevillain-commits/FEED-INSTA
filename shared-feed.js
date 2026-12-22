/* The public feed reads a dedicated branch; only the editor sends a credential. */
(function (root, factory) {
  const shared = factory();
  if (typeof module === "object" && module.exports) module.exports = shared;
  else root.SharedFeed = shared;
})(globalThis, function () {
  "use strict";
  const repository = "raphaeldumaslevillain-commits/FEED-INSTA";
  const branch = "feed-data";
  const api = `https://api.github.com/repos/${repository}`;
  const raw = `https://raw.githubusercontent.com/${repository}/${branch}/`;
  const manifestPath = "feed/composition.json";
  const extensions = { jpeg: "jpg", png: "png", webp: "webp", gif: "gif" };
  const originalIds = [
    "expertises",
    "peugeot",
    "activations",
    "mots-fleches",
    "emoji",
    "glace",
    "team",
  ];
  const originals = new Set(originalIds);
  const uploadId = /^upload-[a-zA-Z0-9-]{1,90}$/;
  const shaPattern = /^[a-f0-9]{40}$/;
  const revisionPattern = /^[a-zA-Z0-9-]{1,90}$/;
  const imagePattern =
    /^data:image\/(jpeg|png|webp|gif);base64,([A-Za-z0-9+/=]+)$/;
  const INITIAL = "initial";
  const pathFor = (id, ext) => `feed/images/${id}.${ext}`;
  const assetUrl = (path, sha) => `${raw}${path}?v=${sha}`;
  const initial = () => ({
    version: 1,
    revision: INITIAL,
    order: [...originalIds],
    images: {},
  });

  function validate(manifest) {
    if (
      manifest?.version !== 1 ||
      typeof manifest.revision !== "string" ||
      !revisionPattern.test(manifest.revision) ||
      !Array.isArray(manifest.order) ||
      manifest.order.length > 100 ||
      manifest.order[0] !== "expertises" ||
      !originalIds.every((id) => id === "peugeot" || manifest.order.includes(id)) ||
      new Set(manifest.order).size !== manifest.order.length ||
      !manifest.images ||
      typeof manifest.images !== "object" ||
      Array.isArray(manifest.images)
    ) {
      throw new Error("La composition partagée est illisible.");
    }
    if (manifest.captions !== undefined && (
      !manifest.captions || typeof manifest.captions !== "object" ||
      Array.isArray(manifest.captions) ||
      Object.entries(manifest.captions).some(([id, value]) =>
        !manifest.order.includes(id) || typeof value !== "string" || value.length > 2200)
    )) throw new Error("Les légendes partagées sont invalides.");
    const added = new Set(manifest.order.filter((id) => !originals.has(id)));
    const groups = manifest.slides === undefined ? {} : manifest.slides;
    if (!groups || typeof groups !== "object" || Array.isArray(groups))
      throw new Error("Carrousels invalides.");
    for (const [parent, ids] of Object.entries(groups)) {
      if (!manifest.order.includes(parent) || !Array.isArray(ids) || ids.length > 19)
        throw new Error("Carrousel invalide.");
      for (const id of ids) {
        if (typeof id !== "string" || !uploadId.test(id) || added.has(id))
          throw new Error("Image de carrousel invalide.");
        added.add(id);
      }
    }
    if (Object.keys(manifest.images).length !== added.size)
      throw new Error("La liste des photos partagées est incomplète.");
    for (const id of added) {
      const image = Object.hasOwn(manifest.images, id)
        ? manifest.images[id]
        : null;
      if (
        typeof id !== "string" ||
        !uploadId.test(id) ||
        !image ||
        typeof image.alt !== "string" ||
        typeof image.sha !== "string" ||
        !shaPattern.test(image.sha) ||
        !Object.values(extensions).some(
          (ext) => image.path === pathFor(id, ext),
        )
      ) {
        throw new Error("Une photo partagée est invalide.");
      }
    }
    return manifest;
  }
  function postsFor(manifest, model) {
    return model.restore(
      validate(manifest).order.map((id) => {
        const image = manifest.images[id];
        return {
          ...image, id, caption: manifest.captions?.[id],
          slides: manifest.slides?.[id]?.map((key) => ({ ...manifest.images[key], id: key })),
        };
      }),
    );
  }
  function fail(status, authorized) {
    if (authorized && status === 401)
      return new Error("Le jeton GitHub est invalide ou a expiré.");
    if (authorized && (status === 403 || status === 404))
      return new Error(
        "GitHub refuse l’accès. Vérifiez que le jeton autorise l’écriture dans FEED-INSTA.",
      );
    if (status === 429)
      return new Error(
        "GitHub limite temporairement les demandes. Réessayez dans un instant.",
      );
    return new Error(`Impossible de joindre la sauvegarde GitHub (${status}).`);
  }
  function conflict() {
    const error = new Error(
      "La version partagée a été modifiée ailleurs. Votre brouillon a été conservé.",
    );
    error.code = "conflict";
    return error;
  }
  function create({
    fetcher = globalThis.fetch.bind(globalThis),
    random = () => globalThis.crypto.randomUUID(),
  } = {}) {
    async function request(url, { token, method = "GET", body } = {}) {
      const headers = { Accept: "application/vnd.github+json" };
      if (token) headers.Authorization = `Bearer ${token}`;
      if (body) headers["Content-Type"] = "application/json";
      const response = await fetcher(url, {
        method,
        headers,
        body: body && JSON.stringify(body),
        cache: "no-store",
        credentials: "omit",
        redirect: "error",
      });
      if (!response.ok) {
        const error = fail(response.status, Boolean(token));
        error.status = response.status;
        throw error;
      }
      return response.json();
    }
    async function publicManifest() {
      const nonce = Date.now();
      const options = {
        cache: "no-store",
        credentials: "omit",
        redirect: "error",
      };
      try {
        // The raw branch CDN can keep an old manifest after writes, even with a query parameter.
        const response = await fetcher(
          `${api}/contents/${manifestPath}?ref=${branch}&t=${nonce}`,
          {
            ...options,
            headers: { Accept: "application/vnd.github.raw+json" },
            signal: AbortSignal.timeout(4500),
          },
        );
        if (!response.ok) throw fail(response.status, false);
        return validate(await response.json());
      } catch (_) {
        // Retain a public fallback when the unauthenticated API quota is exhausted.
        const fallback = `https://raw.githubusercontent.com/${repository}/refs/heads/${branch}/${manifestPath}`;
        const response = await fetcher(`${fallback}?t=${nonce}`, {
          ...options,
          signal: AbortSignal.timeout(4000),
        });
        if (!response.ok) throw fail(response.status, false);
        return validate(await response.json());
      }
    }
    async function connect(token) {
      if (!/^github_pat_[A-Za-z0-9_]+$/.test(token))
        throw new Error(
          "Utilisez un jeton GitHub à accès limité (github_pat_…).",
        );
      const [user, repo] = await Promise.all([
        request("https://api.github.com/user", { token }),
        request(api, { token }),
      ]);
      if (!user.login || repo.permissions?.push === false)
        throw new Error("Ce compte ne peut pas écrire dans FEED-INSTA.");
      return user.login;
    }
    async function head(token) {
      const ref = await request(`${api}/git/ref/heads/${branch}`, { token });
      const parent = ref.object.sha;
      const [commit, file] = await Promise.all([
        request(`${api}/git/commits/${parent}`, { token }),
        request(`${api}/contents/${manifestPath}?ref=${parent}`, { token }),
      ]);
      if (file.encoding !== "base64")
        throw new Error("Impossible de lire la composition GitHub.");
      const bytes = Uint8Array.from(
        atob(file.content.replace(/\s/g, "")),
        (char) => char.charCodeAt(0),
      );
      return {
        parent,
        tree: commit.tree.sha,
        manifest: validate(JSON.parse(new TextDecoder().decode(bytes))),
      };
    }
    async function publish(token, posts, expectedRevision) {
      const current = await head(token);
      if (current.manifest.revision !== expectedRevision) throw conflict();
      const next = {
        version: 1,
        revision: random(),
        slides: Object.fromEntries(posts.filter((p) => p.slides?.length)
          .map((p) => [p.id, p.slides.map((slide) => slide.id)])),
        captions: Object.fromEntries(posts.filter((p) => p.caption).map((p) => [p.id, p.caption])),
        order: posts.map((post) => post.id),
        images: {},
      };
      const entries = [];
      for (const post of posts.flatMap((p) => [p, ...(p.slides || [])])) {
        if (originals.has(post.id)) continue;
        if (!uploadId.test(post.id))
          throw new Error("Identifiant de photo invalide.");
        const old = current.manifest.images[post.id];
        let file;
        if (old) file = old;
        else if (
          post.sha &&
          shaPattern.test(post.sha) &&
          Object.values(extensions).some(
            (ext) => post.path === pathFor(post.id, ext),
          )
        ) {
          file = { path: post.path, sha: post.sha, alt: post.alt };
        } else {
          const image = imagePattern.exec(post.src);
          if (!image)
            throw new Error("Impossible de lire une photo du brouillon.");
          const blob = await request(`${api}/git/blobs`, {
            token,
            method: "POST",
            body: { content: image[2], encoding: "base64" },
          });
          file = {
            path: pathFor(post.id, extensions[image[1]]),
            sha: blob.sha,
            alt: post.alt,
          };
        }
        next.images[post.id] = {
          path: file.path,
          sha: file.sha,
          alt: String(post.alt || "Nouveau post").slice(0, 200),
        };
        if (!old)
          entries.push({
            path: file.path,
            mode: "100644",
            type: "blob",
            sha: file.sha,
          });
      }
      validate(next);
      for (const [id, file] of Object.entries(current.manifest.images)) {
        if (!Object.hasOwn(next.images, id))
          entries.push({
            path: file.path,
            mode: "100644",
            type: "blob",
            sha: null,
          });
      }
      if (
        !entries.length &&
        next.order.every((id) => JSON.stringify(next.slides[id]) === JSON.stringify(current.manifest.slides?.[id])) &&
        next.order.every((id) => next.captions[id] === current.manifest.captions?.[id]) &&
        JSON.stringify(next.order) === JSON.stringify(current.manifest.order)
      )
        return current.manifest;
      entries.push({
        path: manifestPath,
        mode: "100644",
        type: "blob",
        content: JSON.stringify(next, null, 2) + "\n",
      });
      const tree = await request(`${api}/git/trees`, {
        token,
        method: "POST",
        body: { base_tree: current.tree, tree: entries },
      });
      const commit = await request(`${api}/git/commits`, {
        token,
        method: "POST",
        body: {
          message: "Mettre à jour la composition du feed",
          tree: tree.sha,
          parents: [current.parent],
        },
      });
      try {
        await request(`${api}/git/refs/heads/${branch}`, {
          token,
          method: "PATCH",
          body: { sha: commit.sha, force: false },
        });
      } catch (error) {
        // A lost response can occur after GitHub accepted the update.
        const latest = await head(token).catch(() => null);
        if (latest?.manifest.revision === next.revision) return next;
        if (latest && latest.parent !== current.parent) throw conflict();
        throw error;
      }
      return next;
    }
    async function latestRevision(token) {
      return (await head(token)).manifest.revision;
    }
    return Object.freeze({ publicManifest, connect, publish, latestRevision });
  }
  function trustedImage(id, path, sha) {
    return typeof id === "string" &&
      uploadId.test(id) &&
      typeof sha === "string" &&
      shaPattern.test(sha) &&
      Object.values(extensions).some((ext) => path === pathFor(id, ext))
      ? assetUrl(path, sha)
      : null;
  }
  return Object.freeze({
    create,
    initial,
    validate,
    postsFor,
    trustedImage,
    INITIAL,
  });
});
