(() => {
  function initGallery(root) {
    let items = [];
    try { items = JSON.parse(root.dataset.taGallery || "[]"); } catch (_) { items = []; }
    if (!Array.isArray(items) || items.length <= 1) return;

    const mainImg = root.querySelector("[data-gal-main]");
    const counterEl = root.querySelector("[data-gal-counter]");
    const leftSide = root.querySelector("[data-gal-side=left]");
    const rightSide = root.querySelector("[data-gal-side=right]");
    let idx = 0;

    function renderThumbButton(url, targetIndex) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "ta-gallery-thumb" + (targetIndex === idx ? " is-active" : "");
      btn.setAttribute("aria-label", "Image " + (targetIndex + 1));
      const img = document.createElement("img");
      img.src = url;
      img.alt = "";
      btn.appendChild(img);
      btn.addEventListener("click", () => setIndex(targetIndex));
      return btn;
    }

    function setIndex(next) {
      idx = (next + items.length) % items.length;
      if (mainImg) mainImg.src = items[idx];
      if (counterEl) counterEl.textContent = (idx + 1) + " / " + items.length;

      if (leftSide && rightSide) {
        leftSide.innerHTML = "";
        rightSide.innerHTML = "";
        const otherIndices = [];
        for (let offset = 1; offset < items.length; offset++) {
          otherIndices.push((idx + offset) % items.length);
        }
        const half = Math.ceil(otherIndices.length / 2);
        const rightGroup = otherIndices.slice(0, half);
        const leftGroup = otherIndices.slice(half);

        leftGroup.forEach((i) => leftSide.appendChild(renderThumbButton(items[i], i)));
        rightGroup.forEach((i) => rightSide.appendChild(renderThumbButton(items[i], i)));
      }
    }

    root.querySelectorAll("[data-gal-nav]").forEach((btn) => {
      btn.addEventListener("click", () => {
        setIndex(idx + Number(btn.dataset.galNav || 0));
      });
    });

    setIndex(0);
  }

  function initAll() {
    document.querySelectorAll("[data-ta-gallery]").forEach(initGallery);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initAll);
  } else {
    initAll();
  }
})();
