const frame = document.querySelector("#app");
const result = document.querySelector("#result");
const run = document.querySelector("#run");
run.onclick = async () => {
  run.disabled = true;
  try {
    const doc = frame.contentDocument;
    const cards = [...doc.querySelectorAll(".post")];
    if (cards.length !== 10 || doc.querySelector("aside, input, textarea, #editor-toggle"))
      throw Error("Grille incorrecte ou éditeur présent.");
    for (const [index, count] of [1,1,6,4,6,1,1,1,1,1].entries()) {
      cards[index].dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
      const images = [...doc.querySelectorAll("#slide-track img")];
      if (images.length !== count) throw Error("Carrousel incorrect.");
      await Promise.all(images.map(image => image.decode()));
      doc.querySelector("#close-post").click();
      if (doc.querySelector(".phone-scroll").hidden) throw Error("Retour impossible.");
    }
    result.textContent = "10 publications vérifiées, sans éditeur.";
  } catch (error) {
    result.textContent = "Échec — " + error.message;
  } finally {
    run.disabled = false;
  }
};