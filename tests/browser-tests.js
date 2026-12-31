const frame = document.querySelector("#app");
const result = document.querySelector("#result");
const run = document.querySelector("#run");
run.onclick = async () => {
  run.disabled = true;
  try {
    const doc = frame.contentDocument;
    const cards = [...doc.querySelectorAll(".post")];
    if (cards.length !== 10 || !doc.querySelector("#preview-add") || !doc.querySelector("#preview-file") || doc.querySelector("aside, textarea, #editor-toggle"))
      throw Error("Grille ou contrôles de prévisualisation incorrects.");
    for (const [index, count] of [1,1,6,4,6,1,1,1,1,1].entries()) {
      cards[index].dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
      const images = [...doc.querySelectorAll("#slide-track img")];
      if (images.length !== count) throw Error("Carrousel incorrect.");
      await Promise.all(images.map(image => image.decode()));
      doc.querySelector("#close-post").click();
      if (doc.querySelector(".phone-scroll").hidden) throw Error("Retour impossible.");
    }
    const win = frame.contentWindow;
    const input = doc.querySelector("#preview-file");
    const reset = doc.querySelector("#preview-reset");
    const testImage = doc.createElement("canvas");
    testImage.width = testImage.height = 8;
    testImage.getContext("2d").fillRect(0, 0, 8, 8);
    const blob = await new Promise(resolve => testImage.toBlob(resolve, "image/png"));
    async function addTemp(name) {
      const transfer = new win.DataTransfer();
      transfer.items.add(new win.File([blob], name, { type: "image/png" }));
      input.files = transfer.files;
      const before = doc.querySelectorAll(".post").length;
      input.dispatchEvent(new win.Event("change", { bubbles: true }));
      for (let i = 0; i < 80 && doc.querySelectorAll(".post").length === before; i++) {
        await new Promise(resolve => setTimeout(resolve, 25));
      }
      const updated = [...doc.querySelectorAll(".post")];
      if (updated.length !== before + 1 || updated[0].dataset.id !== "expertises" ||
          !updated[1].dataset.id.startsWith("preview-") ||
          !updated[1].querySelector("img").alt.endsWith(name))
        throw Error("Le post temporaire n’a pas été inséré après le post épinglé.");
      await updated[1].querySelector("img").decode();
      return updated[1];
    }
    await addTemp("test-1.png");
    const temporary = await addTemp("test-2.png");
    temporary.dispatchEvent(new win.MouseEvent("dblclick", { bubbles: true }));
    const previewImage = doc.querySelector("#slide-track img");
    if (!previewImage || !previewImage.src.startsWith("blob:"))
      throw Error("Impossible d’ouvrir le post temporaire.");
    await previewImage.decode();
    reset.click();
    if (doc.querySelectorAll(".post").length !== 10 || !reset.hidden || doc.querySelector(".phone-scroll").hidden)
      throw Error("Réinitialisation incorrecte.");
    await addTemp("test-reload.png");
    await new Promise(resolve => {
      frame.addEventListener("load", resolve, { once: true });
      frame.contentWindow.location.reload();
    });
    const reloaded = frame.contentDocument;
    if (reloaded.querySelectorAll(".post").length !== 10 || !reloaded.querySelector("#preview-reset").hidden ||
        reloaded.querySelector('[data-id^="preview-"]'))
      throw Error("Un post temporaire a survécu à l’actualisation.");
    result.textContent = "10 publications vérifiées · import temporaire, navigation, suppression et actualisation OK.";
  } catch (error) {
    result.textContent = "Échec — " + error.message;
  } finally {
    run.disabled = false;
  }
};