(function () {
  const frame = document.getElementById("frame");
  const stage = document.getElementById("close-stage");
  if (!frame || !stage) return;
  const COUNT = 10;
  let progress = 0;
  let ticking = false;

  function themeName() {
    return document.documentElement.classList.contains("dark") ? "dark" : "light";
  }
  function src(index) {
    const n = String(index + 1).padStart(2, "0");
    return "/public/home-frames/" + themeName() + "-" + n + ".png?v=name";
  }
  function show() {
    const index = Math.round(Math.min(1, Math.max(0, progress)) * (COUNT - 1));
    const next = src(index);
    if (frame.getAttribute("src") !== next) frame.setAttribute("src", next);
    if (!frame.dataset.baseAlt) frame.dataset.baseAlt = frame.alt;
    frame.alt = frame.dataset.baseAlt + " (" + (index + 1) + "/" + COUNT + ")";
    frame.dataset.frame = String(index + 1);
    const closed = progress > 0.72;
    const label = document.querySelector(".stage-label");
    const kicker = document.getElementById("stage-kicker");
    const note = document.getElementById("stage-note");
    if (label) label.hidden = closed;
    if (kicker) kicker.textContent = kicker.dataset.open;
    if (note) note.textContent = note.dataset.open;
  }
  function read() {
    const total = stage.offsetHeight - window.innerHeight;
    const top = stage.getBoundingClientRect().top;
    progress = total <= 0 ? 0 : Math.min(1, Math.max(0, -top / total));
    show();
  }
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      read();
    });
  }
  ["light", "dark"].forEach((theme) => {
    for (let i = 1; i <= COUNT; i++) {
      const img = new Image();
      img.src = "/public/home-frames/" + theme + "-" + String(i).padStart(2, "0") + ".png?v=name";
    }
  });
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", read);
  new MutationObserver(show).observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  read();
})();
