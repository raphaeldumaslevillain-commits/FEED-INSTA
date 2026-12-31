(function () {
  "use strict";
  const posts = [...window.releasedFeed];
  const temporaryPosts = [];
  let nextPreviewId = 0;
  const grid = document.querySelector("#post-grid");
  function icon(name, className = "") {
    const image = document.createElement("img");
    image.src = `assets/icons/${name}.svg`;
    image.alt = "";
    image.draggable = false;
    image.className = className;
    return image;
  }
  const profile = document.querySelector(".phone-scroll");
  const detail = document.querySelector("#publication");
  const photo = document.querySelector("#post-media");
  const track = document.querySelector("#slide-track");
  const dots = document.querySelector("#slide-dots");
  const counter = document.querySelector("#slide-counter");
  const prev = document.querySelector("#slide-prev");
  const next = document.querySelector("#slide-next");
  let slideIndex = 0;
  let dragStart = null;

  function indicateSlide(index) {
    const count = track.childElementCount;
    slideIndex = Math.max(0, Math.min(index, count - 1));
    prev.hidden = !slideIndex;
    next.hidden = slideIndex >= count - 1;
    counter.hidden = dots.hidden = count < 2;
    counter.textContent = (slideIndex + 1) + "/" + count;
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
    const images = [post, ...(post.slides || [])];
    track.replaceChildren(...images.map((slide, i) => {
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
  const closePost = document.querySelector("#close-post");
  const caption = document.querySelector("#caption-preview");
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
    preview(post.caption || "");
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
    detail.hidden = true;

    track.replaceChildren();
    photo.hidden = profile.hidden = false;
    profile.scrollTop = scrollPosition;
    grid.querySelector('[data-id="' + CSS.escape(id) + '"]')?.focus({ preventScroll: true });
  }
  closePost.addEventListener("click", closeDetail);
  grid.addEventListener("keydown", (event) => {
    if (event.key === "Enter") openPost(event.target.closest(".post"));
  });
  detail.addEventListener("keydown", (event) => {
    if (["ArrowLeft", "ArrowRight"].includes(event.key)) {
      event.preventDefault();
      goToSlide(slideIndex + (event.key === "ArrowLeft" ? -1 : 1));
    }
    if (event.key === "Escape") closeDetail();
  });
  grid.addEventListener("dblclick", (event) => {
    openPost(event.target.closest(".post"));
  });
  grid.addEventListener("pointerup", (event) => {
    if (event.pointerType !== "touch" || !event.isPrimary) return;
    const card = event.target.closest(".post");
    if (card && lastTap?.card === card && event.timeStamp - lastTap.time < 350 &&
        Math.hypot(event.clientX - lastTap.x, event.clientY - lastTap.y) < 28) {
      lastTap = null;
      openPost(card);
    } else lastTap = { card, time: event.timeStamp, x: event.clientX, y: event.clientY };
  });
  function render() {
    const fragment = document.createDocumentFragment();
    for (const post of posts) {
      const card = document.createElement("figure");
      card.className = "post";
      card.dataset.id = post.id;
      card.dataset.pinned = String(Boolean(post.pinned));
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
      card.tabIndex = 0;
      card.title = (card.title ? card.title + " " : "") + "Double-clic ou Entrée pour ouvrir.";
      fragment.append(card);
    }
    grid.replaceChildren(fragment);
    grid.setAttribute(
      "aria-label",
      `${posts.length} publications du feed`,
    );
    document.querySelector("#publication-count").textContent =
      535 + posts.length;
  }

  // Imported images live only in this page's memory; nothing is sent or saved.
  const addButton = document.querySelector("#preview-add");
  const resetButton = document.querySelector("#preview-reset");
  const fileInput = document.querySelector("#preview-file");
  const status = document.querySelector("#preview-status");
  let importing = false;

  function setPreviewStatus(message = "", error = false) {
    status.dataset.error = String(error);
    status.textContent = message;
  }

  function updatePreviewControls() {
    addButton.disabled = importing;
    resetButton.hidden = temporaryPosts.length === 0;
    resetButton.disabled = importing;
    const count = temporaryPosts.length;
    setPreviewStatus(count ? count + " post" + (count > 1 ? "s temporaires" : " temporaire") : "");
  }

  addButton.addEventListener("click", () => fileInput.click());
  fileInput.addEventListener("change", async () => {
    const file = fileInput.files?.[0];
    fileInput.value = "";
    if (!file || importing) return;
    if (file.size > 20 * 1024 * 1024) {
      setPreviewStatus("Image trop volumineuse (20 Mo maximum).", true);
      return;
    }
    const supported = /^image\/(jpeg|png|webp|gif|avif)$/i;
    if (!supported.test(file.type) && !(file.type === "" && /\.(jpe?g|png|webp|gif|avif)$/i.test(file.name))) {
      setPreviewStatus("Choisis une image JPG, PNG, WebP, GIF ou AVIF.", true);
      return;
    }
    importing = true;
    updatePreviewControls();
    setPreviewStatus("Chargement de l’image…");
    let url = "";
    try {
      url = URL.createObjectURL(file);
      const testImage = new Image();
      testImage.src = url;
      await testImage.decode();
      const post = {
        id: "preview-" + (++nextPreviewId),
        src: url,
        alt: "Post temporaire — " + file.name,
        pinned: false,
        carousel: false,
        slides: [],
      };
      if (!detail.hidden) closeDetail();
      const firstUnpinned = posts.findIndex((p) => !p.pinned);
      posts.splice(firstUnpinned < 0 ? posts.length : firstUnpinned, 0, post);
      temporaryPosts.push(post);
      render();
      profile.scrollTop = 0;
    } catch (error) {
      if (url) URL.revokeObjectURL(url);
      importing = false;
      updatePreviewControls();
      setPreviewStatus("Impossible d’ouvrir cette image. Essaie un autre fichier.", true);
      return;
    }
    importing = false;
    updatePreviewControls();
  });

  resetButton.addEventListener("click", () => {
    if (importing) return;
    if (!detail.hidden) closeDetail();
    for (const post of temporaryPosts) URL.revokeObjectURL(post.src);
    temporaryPosts.length = 0;
    posts.splice(0, posts.length, ...window.releasedFeed);
    render();
    profile.scrollTop = 0;
    updatePreviewControls();
    addButton.focus({ preventScroll: true });
  });

  updatePreviewControls();
  render();
})();