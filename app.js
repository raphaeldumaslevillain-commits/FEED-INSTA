(function () {
  "use strict";
  const model = window.FeedModel;
  const params = new URLSearchParams(window.location.search);
  const storage = window.FeedStorage.create({
    sandbox: params.get("sandbox") === "1",
  });
  const grid = document.querySelector("#post-grid");
  const toggle = document.querySelector("#editor-toggle");
  const controls = document.querySelector("#editor-controls");
  const input = document.querySelector("#image-input");
  const uploadZone = document.querySelector("#upload-zone");
  const status = document.querySelector("#editor-status");
  const selectionLabel = document.querySelector("#selection-label");
  const backButton = document.querySelector("#move-back");
  const nextButton = document.querySelector("#move-next");
  const removeButton = document.querySelector("#remove-post");
  const undoButton = document.querySelector("#undo");
  const saveNote = document.querySelector(".save-note");
  const retrySave = document.querySelector("#retry-save");
  const shared =
    params.get("sandbox") === "1" || !/^https?:$/.test(location.protocol)
      ? null
      : window.SharedFeed.create();
  const sharedControls = document.querySelector("#shared-controls");
  const sharedStatus = document.querySelector("#shared-status");
  const githubForm = document.querySelector("#github-form");
  const githubToken = document.querySelector("#github-token");
  const githubConnect = document.querySelector("#github-connect");
  const githubConnection = document.querySelector("#github-connection");
  const disconnect = document.querySelector("#github-disconnect");
  const publishDraft = document.querySelector("#publish-draft");
  let publishedPosts = model.fresh();
  let publishedRevision = null;
  let draftBase = null;
  let pending = false;
  let credential = null;
  let writer = null;
  let posting = false;
  let refreshJob = null;
  let draftSerial = 0;
  let publicationConflict = false;
  let saveVersion = 0;
  let dirty = false;
  let ready = false;
  let posts = model.fresh();
  let editing = false;
  let selectedId = null;
  let draggedId = null;
  let touchDrag = null;
  let importGeneration = 0;
  let importQueue = Promise.resolve();
  const history = [];
  if (new URLSearchParams(window.location.search).get("view") === "reference")
    document.body.classList.add("reference-view");
  function announce(message, error = false) {
    status.textContent = message;
    status.classList.toggle("error", error);
  }
  function shareMessage(text, state = "") {
    sharedStatus.textContent = text;
    sharedStatus.dataset.state = state;
  }
  function shareControls() {
    if (!shared) return;
    sharedControls.hidden = false;
    githubConnection.hidden = Boolean(credential);
    disconnect.hidden = !credential;
    disconnect.disabled = posting;
    publishDraft.hidden = !credential || !pending;
    publishDraft.disabled = posting;
    publishDraft.textContent = publicationConflict
      ? "Remplacer la composition publiée…"
      : "Publier le brouillon sur GitHub";
  }
  function syncMetadata() {
    return { pending, base: draftBase };
  }
  function readPublished() {
    if (!shared || refreshJob) return refreshJob;
    const revisionAtStart = publishedRevision;
    refreshJob = shared
      .publicManifest()
      .then((manifest) => {
        if (posting || publishedRevision !== revisionAtStart) return;
        publishedPosts = window.SharedFeed.postsFor(manifest, model);
        publishedRevision = manifest.revision;
        if (!pending) {
          posts = publishedPosts;
          history.length = 0;
          draftBase = publishedRevision;
        }
        if (!pending && !credential)
          shareMessage(
            "Connectez GitHub pour publier vos modifications. Les visiteurs peuvent consulter le feed librement.",
          );
        render();
      })
      .catch(() => {
        if (publishedRevision === null)
          shareMessage(
            "La composition partagée est momentanément indisponible. Réessayez en rouvrant la page.",
            "error",
          );
      })
      .finally(() => {
        refreshJob = null;
      });
    return refreshJob;
  }
  async function sendDraft() {
    if (!credential || !pending || posting) return;
    posting = true;
    shareControls();
    shareMessage("Publication sur GitHub…", "busy");
    let sentSerial;
    try {
      do {
        sentSerial = draftSerial;
        const snapshot = posts;
        const manifest = await shared.publish(credential, snapshot, draftBase);
        publishedPosts = window.SharedFeed.postsFor(manifest, model);
        publishedRevision = manifest.revision;
        draftBase = publishedRevision;
        pending = draftSerial !== sentSerial;
        if (!pending) posts = publishedPosts;
        await save();
        render();
      } while (pending && credential);
      publicationConflict = false;
      shareMessage(
        "Publié sur GitHub. Le lien partagé affiche cette composition.",
        "published",
      );
    } catch (error) {
      publicationConflict = error.code === "conflict";
      shareMessage(
        `${error.message} Vos changements restent dans ce navigateur s’ils ont été enregistrés localement.`,
        "error",
      );
    } finally {
      posting = false;
      shareControls();
    }
  }
  githubForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!shared || githubConnect.disabled) return;
    const token = githubToken.value.trim();
    githubToken.value = "";
    githubConnect.disabled = true;
    shareMessage("Connexion à GitHub…", "busy");
    try {
      writer = await shared.connect(token);
      credential = token;
      githubConnection.open = false;
      shareMessage(
        pending
          ? `Connecté : ${writer}. Vous pouvez publier le brouillon de ce navigateur.`
          : `Connecté : ${writer}. Les prochaines modifications seront publiées automatiquement.`,
      );
    } catch (error) {
      shareMessage(error.message, "error");
    } finally {
      githubConnect.disabled = false;
      shareControls();
    }
  });
  disconnect.addEventListener("click", () => {
    credential = null;
    writer = null;
    githubConnection.open = false;
    shareMessage(
      pending
        ? "Déconnecté. Votre brouillon reste local."
        : "GitHub déconnecté.",
    );
    shareControls();
  });
  publishDraft.addEventListener("click", async () => {
    if (!credential || posting) return;
    if (publicationConflict) {
      if (
        !window.confirm(
          "Remplacer la composition partagée par votre brouillon ? Les photos absentes de votre brouillon seront retirées du feed public.",
        )
      )
        return;
      const token = credential;
      try {
        const revision = await shared.latestRevision(token);
        if (credential !== token || posting) return;
        draftBase = revision;
        publicationConflict = false;
      } catch (error) {
        shareMessage(error.message, "error");
        return;
      }
    }
    sendDraft();
  });
  function changed() {
    if (shared) {
      if (!pending) draftBase = publishedRevision || window.SharedFeed.INITIAL;
      pending = true;
      draftSerial++;
      shareControls();
      if (!credential)
        shareMessage(
          "Brouillon local. Connectez GitHub pour le rendre visible sur le lien partagé.",
        );
    }
    save();
    if (credential && !publicationConflict) sendDraft();
  }
  function savedNote(backend) {
    retrySave.textContent = "Réessayer la sauvegarde";
    saveNote.dataset.state = "saved";
    saveNote.textContent =
      backend === "indexeddb"
        ? shared && pending
          ? "Brouillon enregistré dans ce navigateur."
          : "Photos et composition enregistrées. Vous les retrouverez à la prochaine ouverture dans ce navigateur."
        : "Composition enregistrée dans ce navigateur. Le stockage des photos est limité ici.";
    retrySave.hidden = true;
  }
  function save() {
    const version = ++saveVersion;
    dirty = true;
    saveNote.dataset.state = "saving";
    saveNote.textContent = "Enregistrement des photos et de la composition…";
    retrySave.hidden = true;
    return storage
      .save(posts, shared ? syncMetadata() : undefined)
      .then((result) => {
        if (version !== saveVersion) return;
        dirty = false;
        savedNote(result.backend);
      })
      .catch(() => {
        if (version !== saveVersion) return;
        saveNote.dataset.state = "error";
        saveNote.textContent =
          "Sauvegarde impossible. Gardez cette page ouverte et réessayez pour conserver vos modifications.";
        retrySave.hidden = false;
        announce(
          "Vos dernières modifications n’ont pas encore pu être enregistrées.",
          true,
        );
      });
  }
  retrySave.addEventListener("click", () =>
    ready ? save() : loadComposition(),
  );
  window.addEventListener("beforeunload", (event) => {
    if (!dirty && !posting) return;
    event.preventDefault();
    event.returnValue = "";
  });
  function icon(name, className = "") {
    const image = document.createElement("img");
    image.src = `assets/icons/${name}.svg`;
    image.alt = "";
    image.draggable = false;
    image.className = className;
    return image;
  }
  function updateControls() {
    const index = posts.findIndex((p) => p.id === selectedId);
    const post = posts[index];
    selectionLabel.textContent =
      index > 0
        ? `Post ${index + 1} sur ${posts.length} sélectionné.`
        : "Sélectionnez un post pour le déplacer.";
    backButton.disabled = !editing || index <= 1;
    nextButton.disabled = !editing || index < 1 || index >= posts.length - 1;
    removeButton.disabled = !editing || !post?.uploaded;
    undoButton.disabled = history.length === 0;
    grid
      .querySelectorAll(".post")
      .forEach((card) =>
        card.classList.toggle(
          "selected",
          editing && card.dataset.id === selectedId,
        ),
      );
  }
  const profile = document.querySelector(".phone-scroll");
  const detail = document.querySelector("#publication");
  const photo = document.querySelector("#post-media");
  const track = document.querySelector("#slide-track");
  const dots = document.querySelector("#slide-dots");
  const counter = document.querySelector("#slide-counter");
  const prev = document.querySelector("#slide-prev");
  const next = document.querySelector("#slide-next");
  const postTools = document.querySelector("#post-tools");
  const removeSlide = document.querySelector("#remove-slide");
  const addSlides = document.querySelector("#add-slides");
  const slideFiles = document.querySelector("#slide-files");
  let slideIndex = 0;
  let fixedSlides = 0;
  function syncVideo() {
    for (const video of track.querySelectorAll("video")) {
      if (!detail.hidden && !photo.hidden && track.children[slideIndex] === video)
        video.play().catch(() => { video.controls = true; });
      else video.pause();
    }
  }
  let slideTarget = null;
  let dragStart = null;

  function indicateSlide(index) {
    const count = track.childElementCount;
    slideIndex = Math.max(0, Math.min(index, count - 1));
    prev.hidden = !slideIndex;
    next.hidden = slideIndex >= count - 1;
    counter.hidden = dots.hidden = count < 2;
    counter.textContent = (slideIndex + 1) + "/" + count;
    syncVideo();
    removeSlide.hidden = slideIndex <= fixedSlides;
    addSlides.disabled = count >= 20;
    Array.from(dots.children).forEach((dot, i) => dot.classList.toggle("current", i === slideIndex));
  }
  function goToSlide(index, smooth = true) {
    indicateSlide(index);
    track.scrollTo({
      left: slideIndex * track.clientWidth,
      behavior: smooth && !matchMedia("(prefers-reduced-motion: reduce)").matches ? "smooth" : "instant",
    });
  }
  function renderSlides(post) {
    fixedSlides = post.frames?.length || 0;
    const images = [post, ...(post.frames || []), ...(post.slides || [])];
    track.replaceChildren(...images.map((slide, i) => {
      if (slide.video) {
        const video = document.createElement("video");
        video.muted = video.loop = video.playsInline = true;
        video.preload = "metadata";
        video.setAttribute("aria-label", slide.alt);
        video.src = slide.src;
        return video;
      }
      const img = document.createElement("img");
      img.alt = slide.alt;
      img.src = slide.src;
      img.draggable = false;
      if (!i) img.id = "publication-photo";
      return img;
    }));
    dots.replaceChildren(...images.map(() => document.createElement("i")));
    goToSlide(slideIndex, false);
  }
  track.addEventListener("scroll", () => {
    if (track.clientWidth && !dragStart)
      indicateSlide(Math.round(track.scrollLeft / track.clientWidth));
  });
  prev.onclick = () => goToSlide(slideIndex - 1);
  next.onclick = () => goToSlide(slideIndex + 1);
  track.addEventListener("pointerdown", (event) => {
    if (event.pointerType !== "mouse" || event.button || track.childElementCount < 2) return;
    dragStart = { x: event.clientX, index: slideIndex };
    track.setPointerCapture(event.pointerId);
    track.classList.add("sliding");
  });
  track.addEventListener("pointermove", (event) => {
    if (dragStart) track.scrollLeft = dragStart.index * track.clientWidth + dragStart.x - event.clientX;
  });
  function endSlideDrag(event) {
    if (!dragStart) return;
    const dx = dragStart.x - event.clientX;
    const index = dragStart.index;
    dragStart = null;
    track.classList.remove("sliding");
    goToSlide(index + (Math.abs(dx) > 30 && event.type === "pointerup" ? Math.sign(dx) : 0));
  }
  track.addEventListener("pointerup", endSlideDrag);
  track.addEventListener("pointercancel", endSlideDrag);
  document.querySelector("#new-carousel").onclick = () => {
    slideTarget = null;
    slideFiles.click();
  };
  addSlides.onclick = () => {
    slideTarget = openId;
    slideFiles.click();
  };
  slideFiles.onchange = () => {
    enqueueImport(slideFiles.files, slideTarget === null ? "carousel" : "append", slideTarget);
    slideFiles.value = "";
  };
  removeSlide.onclick = () => {
    if (slideIndex <= fixedSlides || !editing) return;
    const index = slideIndex - fixedSlides - 1;
    commit(posts.map((p) => p.id !== openId ? p : {
      ...p, slides: p.slides.filter((_, i) => i !== index),
    }), "Slide retirée.");
  };
  const closePost = document.querySelector("#close-post");
  const caption = document.querySelector("#caption-preview");
  const editCaption = document.querySelector("#edit-caption");
  const form = document.querySelector("#caption-form");
  const field = document.querySelector("#caption-input");
  let openId = null;
  let scrollPosition = 0;
  let lastTap = null;

  function preview(value) {
    caption.hidden = !value.trim();
    caption.querySelector("span").textContent = value.trim();
  }
  function showPost() {
    const post = posts.find((p) => p.id === openId);
    if (!post) return closeDetail();
    renderSlides(post);
    postTools.hidden = !editing || !form.hidden;
    editCaption.hidden = !editing || !form.hidden;
    editCaption.textContent = post.caption ? "Modifier la légende" : "Ajouter une légende";
    if (form.hidden) {
      field.value = post.caption || "";
      preview(field.value);
    }
  }
  function openPost(card) {
    if (!card || !detail.hidden) return;
    slideIndex = 0;
    openId = card.dataset.id;
    scrollPosition = profile.scrollTop;
    profile.hidden = true;
    detail.hidden = false;
    detail.scrollTop = 0;
    showPost();
    closePost.focus({ preventScroll: true });
  }
  function closeDetail() {
    const id = openId;
    openId = null;
    detail.hidden = form.hidden = true;
    syncVideo();
    track.replaceChildren();
    photo.hidden = profile.hidden = false;
    profile.scrollTop = scrollPosition;
    grid.querySelector('[data-id="' + CSS.escape(id) + '"]')?.focus({ preventScroll: true });
  }
  function finishEditing() {
    form.hidden = true;
    photo.hidden = false;
    showPost();
    editCaption.focus({ preventScroll: true });
  }
  closePost.addEventListener("click", () => {
    if (!form.hidden) form.requestSubmit();
    closeDetail();
  });
  editCaption.addEventListener("click", () => {
    photo.hidden = postTools.hidden = editCaption.hidden = true;
    form.hidden = false;
    syncVideo();
    field.focus();
  });
  field.addEventListener("input", () => preview(field.value));
  document.querySelector("#cancel-caption").addEventListener("click", finishEditing);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const value = field.value.trim();
    if (posts.some((p) => p.id === openId && (p.caption || "") !== value))
      commit(posts.map((p) => p.id === openId ? { ...p, caption: value } : p),
        "Légende mise à jour.");
    finishEditing();
  });
  detail.addEventListener("keydown", (event) => {
    if (form.hidden && ["ArrowLeft", "ArrowRight"].includes(event.key)) {
      event.preventDefault();
      goToSlide(slideIndex + (event.key === "ArrowLeft" ? -1 : 1));
    }
    if (event.key === "Escape") form.hidden ? closeDetail() : finishEditing();
  });
  grid.addEventListener("dblclick", (event) => {
    if (!event.target.closest(".drag-handle")) openPost(event.target.closest(".post"));
  });
  grid.addEventListener("pointerup", (event) => {
    if (event.pointerType !== "touch" || !event.isPrimary || event.target.closest(".drag-handle")) return;
    const card = event.target.closest(".post");
    if (card && lastTap?.card === card && event.timeStamp - lastTap.time < 350 &&
        Math.hypot(event.clientX - lastTap.x, event.clientY - lastTap.y) < 28) {
      lastTap = null;
      openPost(card);
    } else lastTap = { card, time: event.timeStamp, x: event.clientX, y: event.clientY };
  });
  function render() {
    const activeId = document.activeElement?.closest(".post")?.dataset.id;
    const fragment = document.createDocumentFragment();
    const displayedPosts = posts;
    for (const post of displayedPosts) {
      const card = document.createElement("figure");
      card.className = "post";
      card.dataset.id = post.id;
      card.dataset.pinned = String(Boolean(post.pinned));
      card.draggable = editing && !post.pinned;
      if (editing && !post.pinned) {
        card.tabIndex = 0;
        card.setAttribute(
          "aria-label",
          `${post.alt}. Utilisez les flèches pour déplacer ce post.`,
        );
      }
      const image = document.createElement("img");
      image.src = post.src;
      image.alt = post.alt;
      image.width = 480;
      image.height = 640;
      image.draggable = false;
      image.decoding = "async";
      card.append(image);
      if (post.pinned) {
        const badge = icon("pin-filled", "post-badge pinned");
        badge.alt = "Publication épinglée — position verrouillée";
        card.append(badge);
        card.title = "Post épinglé : cette position est verrouillée.";
      } else if (post.carousel || post.slides?.length) {
        const badge = icon("carousel", "post-badge");
        badge.alt = "Carrousel";
        card.append(badge);
      }
      const hover = document.createElement("div");
      hover.className = "post-hover";
      hover.setAttribute("aria-hidden", "true");
      hover.append(icon("heart-filled"), icon("message-circle-filled"));
      card.append(hover);
      if (!post.pinned) {
        const handle = document.createElement("button");
        handle.type = "button";
        handle.className = "drag-handle";
        handle.setAttribute("aria-label", `Déplacer le post ${post.alt}`);
        handle.tabIndex = -1;
        handle.append(icon("grid-dots"));
        card.append(handle);
      }
      card.tabIndex = 0;
      card.title = (card.title ? card.title + " " : "") + "Double-clic ou Entrée pour ouvrir.";
      fragment.append(card);
    }
    grid.replaceChildren(fragment);
    if (openId) showPost();
    grid.setAttribute(
      "aria-label",
      `${displayedPosts.length} publications du feed`,
    );
    document.querySelector("#publication-count").textContent =
      542 + displayedPosts.filter((p) => p.uploaded).length;
    updateControls();
    if (activeId && editing)
      grid
        .querySelector(`[data-id="${CSS.escape(activeId)}"]`)
        ?.focus({ preventScroll: true });
  }
  function commit(nextPosts, message) {
    if (!editing || nextPosts === posts) return;
    history.push(posts);
    if (history.length > 30) history.shift();
    posts = nextPosts;
    changed();
    render();
    announce(message);
  }
  function swap(sourceId, targetId) {
    commit(
      model.swap(posts, sourceId, targetId),
      "Positions échangées. Le post épinglé reste en place.",
    );
  }
  function clearDrag() {
    draggedId = null;
    grid.classList.remove("file-over");
    uploadZone.classList.remove("file-over");
    grid
      .querySelectorAll(".drop-target,.dragging")
      .forEach((card) => card.classList.remove("drop-target", "dragging"));
    if (touchDrag) {
      touchDrag.ghost?.remove();
      touchDrag = null;
    }
  }
  toggle.addEventListener("click", () => {
    if (!form.hidden) form.requestSubmit();
    editing = !editing;
    importGeneration++;
    selectedId = null;
    clearDrag();
    document.body.classList.toggle("editing", editing);
    toggle.setAttribute("aria-pressed", String(editing));
    controls.hidden = !editing;
    input.disabled = !editing;
    announce(
      editing && shared && pending
        ? "Brouillon restauré dans l’éditeur."
        : editing
          ? "Mode éditeur activé."
          : pending ? "Aperçu de votre brouillon local." : "Mode aperçu activé.",
    );
    if (shared && !editing && !posting && !pending) readPublished();
    render();
  });
  grid.addEventListener("click", (event) => {
    if (!editing) return;
    const card = event.target.closest(".post");
    if (!card || card.dataset.pinned === "true") return;
    selectedId = card.dataset.id;
    updateControls();
  });
  grid.addEventListener("focusin", (event) => {
    const card = event.target.closest(".post");
    if (editing && card?.dataset.pinned !== "true") {
      selectedId = card?.dataset.id || null;
      updateControls();
    }
  });
  function moveSelected(step) {
    const index = posts.findIndex((p) => p.id === selectedId);
    const target = posts[index + step];
    if (editing && index > 0 && target && !target.pinned)
      swap(selectedId, target.id);
  }
  grid.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.target.closest(".drag-handle")) {
      openPost(event.target.closest(".post"));
      return;
    }
    if (!editing || event.target.closest(".post")?.dataset.pinned === "true")
      return;
    const steps = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -3, ArrowDown: 3 };
    if (Object.hasOwn(steps, event.key)) {
      event.preventDefault();
      moveSelected(steps[event.key]);
    } else if (event.key === "Escape") {
      clearDrag();
      selectedId = null;
      updateControls();
    }
  });
  backButton.addEventListener("click", () => moveSelected(-1));
  nextButton.addEventListener("click", () => moveSelected(1));
  removeButton.addEventListener("click", () => {
    const next = model.remove(posts, selectedId);
    if (next !== posts) {
      selectedId = null;
      commit(next, "Faux post supprimé.");
    }
  });
  undoButton.addEventListener("click", () => {
    if (!editing || !history.length) return;
    posts = history.pop();
    selectedId = null;
    changed();
    render();
    announce("Dernière modification annulée.");
  });
  document.querySelector("#reset").addEventListener("click", () => {
    if (!editing) return;
    importGeneration++;
    selectedId = null;
    clearDrag();
    commit(
      model.fresh(),
      "Les six publications d’origine sont restaurées. Vous pouvez annuler cette action.",
    );
  });
  grid.addEventListener("dragstart", (event) => {
    const card = event.target.closest(".post");
    if (!editing || !card || card.dataset.pinned === "true") {
      event.preventDefault();
      return;
    }
    draggedId = card.dataset.id;
    selectedId = draggedId;
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("application/x-anekdote-post", draggedId);
    event.dataTransfer.setData("text/plain", draggedId);
    card.classList.add("dragging");
    updateControls();
  });
  const hasFiles = (event) =>
    Array.from(event.dataTransfer?.types || []).includes("Files");
  grid.addEventListener("dragover", (event) => {
    if (!editing) return;
    if (hasFiles(event)) {
      event.preventDefault();
      event.dataTransfer.dropEffect = "copy";
      grid.classList.add("file-over");
    } else if (draggedId) {
      event.preventDefault();
      const card = event.target.closest(".post");
      const movable =
        card && card.dataset.pinned !== "true" && card.dataset.id !== draggedId;
      event.dataTransfer.dropEffect = movable ? "move" : "none";
      grid
        .querySelectorAll(".drop-target")
        .forEach((el) => el.classList.remove("drop-target"));
      if (movable) card.classList.add("drop-target");
    }
  });
  grid.addEventListener("dragleave", (event) => {
    if (!grid.contains(event.relatedTarget)) grid.classList.remove("file-over");
  });
  grid.addEventListener("drop", (event) => {
    event.preventDefault();
    if (!editing) return;
    if (event.dataTransfer.files.length)
      enqueueImport(event.dataTransfer.files);
    else if (draggedId) {
      const card = event.target.closest(".post");
      if (card) swap(draggedId, card.dataset.id);
    }
    clearDrag();
  });
  grid.addEventListener("dragend", clearDrag);
  // File drops never navigate away from the preview, including outside editor mode.
  window.addEventListener("dragover", (event) => {
    if (hasFiles(event)) event.preventDefault();
  });
  window.addEventListener("drop", (event) => {
    if (hasFiles(event)) {
      event.preventDefault();
      clearDrag();
    }
  });
  uploadZone.addEventListener("dragover", (event) => {
    if (editing && hasFiles(event)) {
      event.preventDefault();
      event.dataTransfer.dropEffect = "copy";
      uploadZone.classList.add("file-over");
    }
  });
  uploadZone.addEventListener("dragleave", () =>
    uploadZone.classList.remove("file-over"),
  );
  uploadZone.addEventListener("drop", (event) => {
    event.preventDefault();
    if (editing) enqueueImport(event.dataTransfer.files);
    clearDrag();
  });
  input.addEventListener("change", () => {
    enqueueImport(input.files);
    input.value = "";
  });
  input.addEventListener("focus", () => uploadZone.classList.add("file-over"));
  input.addEventListener("blur", () =>
    uploadZone.classList.remove("file-over"),
  );
  function dataURL(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error("Lecture impossible."));
      reader.readAsDataURL(file);
    });
  }
  async function prepareImage(file) {
    if (
      !["image/jpeg", "image/png", "image/webp", "image/gif"].includes(
        file.type,
      )
    )
      throw new Error(`${file.name} : format non pris en charge.`);
    if (file.size > 15 * 1024 * 1024)
      throw new Error(`${file.name} : limite de 15 Mo dépassée.`);
    const objectURL = URL.createObjectURL(file);
    const image = new Image();
    try {
      await new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = () =>
          reject(
            new Error(`${file.name} : ce fichier n’est pas une image valide.`),
          );
        image.src = objectURL;
      });
      if (!image.naturalWidth || !image.naturalHeight)
        throw new Error(`${file.name} : image illisible.`);
      if (file.type === "image/gif") return await dataURL(file);
      const factor = Math.min(
        1,
        1600 / Math.max(image.naturalWidth, image.naturalHeight),
      );
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.naturalWidth * factor));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * factor));
      canvas
        .getContext("2d")
        .drawImage(image, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL("image/webp", 0.92);
    } finally {
      URL.revokeObjectURL(objectURL);
    }
  }
  function enqueueImport(files, mode = "posts", targetId = null) {
    if (!editing || !files?.length) return;
    const batch = Array.from(files);
    const generation = importGeneration;
    importQueue = importQueue
      .then(async () => {
        if (!editing || generation !== importGeneration) return;
        announce("Préparation des images…");
        const additions = [];
        const errors = [];
        for (const file of batch.slice(0, 20)) {
          if (mode !== "append" && posts.length + (mode === "posts" ? additions.length : 0) >= 100) {
            errors.push("Limite de 100 posts atteinte.");
            break;
          }
          try {
            const src = await prepareImage(file);
            additions.push({
              id: `upload-${crypto.randomUUID ? crypto.randomUUID() : Date.now() + "-" + Math.random().toString(36).slice(2)}`,
              src,
              alt: file.name,
            });
          } catch (error) {
            errors.push(error.message);
          }
        }
        if (batch.length > 20)
          errors.push("Importez au maximum 20 images à la fois.");
        if (!editing || generation !== importGeneration) return;
        if (mode === "carousel" && additions.length < 2) {
          announce([...errors, "Choisissez au moins deux images pour le carrousel."].join(" "), true);
          return;
        }
        if (mode === "append" && additions.length) {
          const parent = posts.find((p) => p.id === targetId);
          if (!parent) return;
          const slides = parent.slides || [];
          const offset = parent.frames?.length || 0;
          if (offset + slides.length + additions.length > 19) {
            announce("Carrousel limité à 20 images, couverture comprise.", true);
            return;
          }
          if (targetId === openId) slideIndex = offset + slides.length + 1;
          commit(posts.map((p) => p !== parent ? p : {
            ...p, slides: [...slides, ...additions],
          }), "Slides ajoutées.");
        } else if (mode === "carousel") {
          const [cover, ...slides] = additions;
          const updated = model.insert(posts, [cover]);
          updated[1] = { ...updated[1], slides };
          if (openId) closeDetail();
          selectedId = cover.id;
          commit(updated, "Carrousel créé.");
          openPost(grid.children[1]);
        } else if (additions.length) {
          selectedId = additions[0].id;
          commit(
            model.insert(posts, additions),
            `${additions.length} nouveau${additions.length > 1 ? "x" : ""} post${additions.length > 1 ? "s" : ""} ajouté${additions.length > 1 ? "s" : ""} après le post épinglé.`,
          );
        }
        if (errors.length)
          announce(
            `${additions.length ? `${additions.length} image(s) ajoutée(s). ` : ""}${errors.join(" ")}`,
            true,
          );
      })
      .catch(() =>
        announce("L’import a échoué. Réessayez avec une autre image.", true),
      );
  }
  // Touch devices drag from the handle so ordinary scrolling still works.
  grid.addEventListener("pointerdown", (event) => {
    if (
      !editing ||
      event.pointerType === "mouse" ||
      !event.target.closest(".drag-handle")
    )
      return;
    const handle = event.target.closest(".drag-handle");
    const card = handle.closest(".post");
    if (card.dataset.pinned === "true") return;
    event.preventDefault();
    handle.setPointerCapture(event.pointerId);
    selectedId = card.dataset.id;
    touchDrag = {
      id: selectedId,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      ghost: null,
    };
    updateControls();
  });
  grid.addEventListener("pointermove", (event) => {
    if (!touchDrag || event.pointerId !== touchDrag.pointerId || !editing)
      return;
    event.preventDefault();
    if (
      !touchDrag.ghost &&
      Math.hypot(
        event.clientX - touchDrag.startX,
        event.clientY - touchDrag.startY,
      ) < 6
    )
      return;
    if (!touchDrag.ghost) {
      touchDrag.ghost = document.createElement("img");
      touchDrag.ghost.src = posts.find((p) => p.id === touchDrag.id).src;
      touchDrag.ghost.className = "touch-ghost";
      touchDrag.ghost.alt = "";
      document.body.append(touchDrag.ghost);
    }
    touchDrag.ghost.style.left = `${event.clientX}px`;
    touchDrag.ghost.style.top = `${event.clientY}px`;
    const card = document
      .elementFromPoint(event.clientX, event.clientY)
      ?.closest(".post");
    grid
      .querySelectorAll(".drop-target")
      .forEach((el) => el.classList.remove("drop-target"));
    if (
      card &&
      card.dataset.pinned !== "true" &&
      card.dataset.id !== touchDrag.id
    )
      card.classList.add("drop-target");
    const scroller = document.querySelector(".phone-scroll");
    const bounds = scroller.getBoundingClientRect();
    if (event.clientY > bounds.bottom - 36) scroller.scrollTop += 12;
    else if (event.clientY < bounds.top + 36) scroller.scrollTop -= 12;
  });
  grid.addEventListener("pointerup", (event) => {
    if (!touchDrag || event.pointerId !== touchDrag.pointerId) return;
    const id = touchDrag.id;
    const moved = Boolean(touchDrag.ghost);
    const card = document
      .elementFromPoint(event.clientX, event.clientY)
      ?.closest(".post");
    clearDrag();
    if (editing && moved && card) swap(id, card.dataset.id);
  });
  grid.addEventListener("pointercancel", clearDrag);
  window.addEventListener("blur", clearDrag);
  input.disabled = true;
  toggle.disabled = true;
  grid.setAttribute("aria-busy", "true");
  saveNote.dataset.state = "loading";
  render();
  function loadComposition() {
    toggle.disabled = true;
    retrySave.hidden = true;
    grid.setAttribute("aria-busy", "true");
    return storage
      .load()
      .then(async (result) => {
        if (result.posts) posts = model.restore(result.posts);
        if (shared) {
          pending = Boolean(
            result.posts &&
              (result.sync
                ? result.sync.pending
                : JSON.stringify(posts) !== JSON.stringify(model.fresh())),
          );
          draftBase = pending
            ? result.sync?.base || window.SharedFeed.INITIAL
            : null;
          if (pending)
            shareMessage(
              "Brouillon local retrouvé. Connectez GitHub pour le publier.",
            );
          shareControls();
          if (pending) render();
          await readPublished();
        }
        render();
        ready = true;
        if (result.posts) announce("Votre composition a été restaurée.");
        if (result.migrate) await save();
        else if (result.backend === "memory") {
          saveNote.dataset.state = "error";
          saveNote.textContent =
            "Le stockage est indisponible. Gardez cette page ouverte pour conserver vos modifications.";
          announce(
            "Le navigateur ne permet pas de sauvegarder votre composition.",
            true,
          );
          retrySave.hidden = false;
        } else savedNote(result.backend);
        toggle.disabled = false;
      })
      .catch(() => {
        saveNote.dataset.state = "error";
        saveNote.textContent =
          "Impossible de charger votre sauvegarde. Réessayez pour retrouver vos photos.";
        announce(
          "Votre sauvegarde n’a pas pu être chargée. Elle n’a pas été remplacée.",
          true,
        );
        retrySave.textContent = "Réessayer le chargement";
        retrySave.hidden = false;
      })
      .finally(() => grid.setAttribute("aria-busy", "false"));
  }
  loadComposition();
  window.addEventListener("focus", () => {
    if (shared && ready && !editing && !posting && !pending) readPublished();
  });
})();
