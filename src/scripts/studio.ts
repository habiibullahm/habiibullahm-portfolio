import type { StudioChapterId, StudioObjectId, StudioSceneHandle } from "./studio-scene-3d";

const CHAPTER_IDS: Array<{ id: StudioChapterId; anchor: string }> = [
  { id: "idle", anchor: "home" },
  { id: "work", anchor: "projects" },
  { id: "about", anchor: "about" },
  { id: "nibie", anchor: "nibie" },
  { id: "lab", anchor: "lab" },
  { id: "contact", anchor: "contact" },
];

const hashToChapter = new Map<string, string>([
  ["home", "home"],
  ["projects", "projects"],
  ["ai-projects", "projects"],
  ["engineering-projects", "projects"],
  ["focus", "projects"],
  ["about", "about"],
  ["experience", "about"],
  ["contributions", "about"],
  ["nibie", "nibie"],
  ["lab", "lab"],
  ["contact", "contact"],
]);

const objectToAnchor: Record<StudioObjectId, string> = {
  work: "projects",
  about: "about",
  nibie: "nibie",
  lab: "lab",
  contact: "contact",
};

let abort: AbortController | null = null;
let sceneHandle: StudioSceneHandle | null = null;
let cachedSceneModule: typeof import("./studio-scene-3d") | null = null;
let lazyTimer = 0;
let rafId = 0;

function isObjectId(value: string | undefined): value is StudioObjectId {
  return value === "work" || value === "about" || value === "nibie" || value === "lab" || value === "contact";
}

function canUse3D(): boolean {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  if (conn?.saveData) return false;
  if (typeof navigator.hardwareConcurrency === "number" && navigator.hardwareConcurrency <= 2) return false;
  try {
    if (localStorage.getItem("studio-mode") === "still") return false;
  } catch {
    /* private mode */
  }
  const probe = document.createElement("canvas");
  const gl = probe.getContext("webgl2") ?? probe.getContext("webgl");
  if (!gl) return false;
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  return true;
}

function clearProjectedHotspots() {
  document.querySelectorAll<HTMLElement>(".room-hotspot").forEach((el) => {
    el.style.left = "";
    el.style.top = "";
    delete el.dataset.projected;
  });
}

function initStudio() {
  abort?.abort();
  abort = null;
  if (lazyTimer) {
    window.clearTimeout(lazyTimer);
    lazyTimer = 0;
  }
  if (rafId) {
    cancelAnimationFrame(rafId);
    rafId = 0;
  }
  sceneHandle?.dispose();
  sceneHandle = null;

  const stage = document.querySelector<HTMLElement>("[data-studio-stage]");
  if (!stage) return;

  stage.dataset.sceneMode = "still";
  abort = new AbortController();
  const { signal } = abort;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");

  const canvasHost = document.querySelector<HTMLElement>("[data-room-canvas-host]");
  const hotspotLayer = document.querySelector<HTMLElement>("[data-hotspot-layer]");
  const progressBar = document.querySelector<HTMLElement>("[data-dock-progress]");
  const toggleBtn = document.querySelector<HTMLButtonElement>("[data-studio-3d-toggle]");
  const label3d = toggleBtn?.querySelector<HTMLElement>("[data-toggle-3d-label]");
  const labelStill = toggleBtn?.querySelector<HTMLElement>("[data-toggle-still-label]");

  const hotspotEls = new Map<StudioObjectId, HTMLElement>();
  document.querySelectorAll<HTMLElement>(".room-hotspot").forEach((el) => {
    const id = el.dataset.studioTrigger;
    if (isObjectId(id)) hotspotEls.set(id, el);
  });

  const dockItems = [...document.querySelectorAll<HTMLElement>("[data-dock-item]")];
  const chapterEls = CHAPTER_IDS.map(({ id, anchor }) => ({
    id,
    el: document.getElementById(anchor),
  }));

  let lastActive: StudioChapterId = "idle";
  let desiredMode: "3d" | "still" = "still";
  let mountGen = 0;

  const syncToggleUi = (is3d: boolean) => {
    if (!toggleBtn) return;
    toggleBtn.setAttribute("aria-pressed", String(is3d));
    const lang = document.documentElement.dataset.lang === "id" ? "id" : "en";
    const enLabel = is3d ? "Switch to still studio image" : "Switch to interactive 3D studio";
    const idLabel = is3d ? "Ganti ke gambar studio diam" : "Ganti ke studio 3D interaktif";
    toggleBtn.dataset.labelEn = enLabel;
    toggleBtn.dataset.labelId = idLabel;
    toggleBtn.setAttribute("aria-label", lang === "id" ? idLabel : enLabel);
    if (label3d) label3d.hidden = !is3d;
    if (labelStill) labelStill.hidden = is3d;
  };

  const computeScrollProgress = (): number => {
    const centers: number[] = [];
    for (const item of chapterEls) {
      if (!item.el) {
        centers.push(0);
        continue;
      }
      const rect = item.el.getBoundingClientRect();
      const docTop = rect.top + window.scrollY;
      centers.push(item.id === "idle" ? 0 : docTop);
    }

    const y = window.scrollY + window.innerHeight * 0.28;
    if (window.scrollY <= 8) return 0;

    // Between #home and the last chapter
    for (let i = 0; i < centers.length - 1; i++) {
      const start = centers[i];
      const end = centers[i + 1];
      if (y <= start) return i;
      if (y >= start && y <= end) {
        const span = Math.max(end - start, 1);
        return i + (y - start) / span;
      }
    }
    return centers.length - 1;
  };

  const updateScrollState = () => {
    rafId = 0;
    const progress = computeScrollProgress();
    const maxIdx = CHAPTER_IDS.length - 1;
    const nearestIdx = Math.min(Math.max(Math.round(progress), 0), maxIdx);
    const activeId = CHAPTER_IDS[nearestIdx].id;
    const scrolled = progress > 0.35;

    stage.dataset.focus = activeId;
    stage.dataset.scrolled = scrolled ? "true" : "false";
    if (hotspotLayer) hotspotLayer.inert = scrolled;

    if (progressBar) {
      const docMax = Math.max(document.documentElement.scrollHeight - window.innerHeight, 1);
      const frac = Math.min(Math.max(window.scrollY / docMax, 0), 1);
      progressBar.style.setProperty("--scroll-progress", frac.toFixed(4));
    }

    if (activeId !== lastActive) {
      lastActive = activeId;
      dockItems.forEach((item) => {
        if (item.dataset.dockItem === activeId) {
          item.setAttribute("aria-current", "true");
        } else {
          item.removeAttribute("aria-current");
        }
      });
    }

    sceneHandle?.setScrollProgress(progress);
  };

  const scheduleScrollUpdate = () => {
    if (rafId) return;
    rafId = requestAnimationFrame(updateScrollState);
  };

  const scrollToObject = (id: StudioObjectId) => {
    const anchorId = objectToAnchor[id];
    const target = document.getElementById(anchorId);
    if (!target) return;
    if (location.hash !== `#${anchorId}`) {
      history.replaceState(null, "", `#${anchorId}`);
    }
    target.scrollIntoView({ behavior: reduce.matches ? "auto" : "smooth", block: "start" });
  };

  const fallbackToStill = () => {
    desiredMode = "still";
    mountGen++;
    if (lazyTimer) {
      window.clearTimeout(lazyTimer);
      lazyTimer = 0;
    }
    stage.dataset.sceneMode = "still";
    sceneHandle?.dispose();
    sceneHandle = null;
    clearProjectedHotspots();
    syncToggleUi(false);
  };

  const attachScene = (mod: typeof import("./studio-scene-3d"), gen: number) => {
    if (signal.aborted || gen !== mountGen || desiredMode !== "3d" || sceneHandle) return;
    try {
      const handle = mod.mountStudioScene({
        container: canvasHost!,
        onSelect(id) {
          scrollToObject(id);
        },
        onHoverChange(id) {
          hotspotEls.forEach((el, key) => {
            el.classList.toggle("is-3d-hover", key === id);
          });
        },
        onProjectHotspots(coords) {
          hotspotEls.forEach((el, key) => {
            const p = coords[key];
            if (!p) return;
            el.style.left = `${p.x.toFixed(2)}%`;
            el.style.top = `${p.y.toFixed(2)}%`;
            el.dataset.projected = String(p.visible);
          });
        },
        onContextLost() {
          if (gen === mountGen && desiredMode === "3d" && !signal.aborted) {
            fallbackToStill();
          }
        },
      });
      if (!handle) {
        if (gen === mountGen && desiredMode === "3d") fallbackToStill();
        return;
      }
      sceneHandle = handle;
      stage.dataset.sceneMode = "3d";
      if (toggleBtn) toggleBtn.hidden = false;
      syncToggleUi(true);
      updateScrollState();
    } catch {
      if (gen === mountGen && desiredMode === "3d") fallbackToStill();
    }
  };

  const mount3D = async () => {
    if (!canvasHost || signal.aborted) return;
    desiredMode = "3d";
    if (lazyTimer) {
      window.clearTimeout(lazyTimer);
      lazyTimer = 0;
    }
    if (sceneHandle) {
      stage.dataset.sceneMode = "3d";
      syncToggleUi(true);
      return;
    }
    const gen = ++mountGen;
    if (cachedSceneModule) {
      attachScene(cachedSceneModule, gen);
      return;
    }
    try {
      const mod = await import("./studio-scene-3d");
      cachedSceneModule = mod;
      if (signal.aborted || gen !== mountGen || desiredMode !== "3d" || sceneHandle) return;
      attachScene(mod, gen);
    } catch {
      if (gen === mountGen && desiredMode === "3d") fallbackToStill();
    }
  };

  document.querySelectorAll<HTMLElement>("[data-studio-trigger]").forEach((trigger) => {
    trigger.addEventListener(
      "click",
      (event) => {
        if (event instanceof MouseEvent && (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)) {
          return;
        }
        const id = trigger.dataset.studioTrigger;
        if (!isObjectId(id)) return;
        event.preventDefault();
        scrollToObject(id);
      },
      { signal },
    );
  });

  document.querySelectorAll<HTMLElement>("[data-studio-reset]").forEach((el) => {
    el.addEventListener(
      "click",
      (event) => {
        event.preventDefault();
        if (location.hash) {
          history.replaceState(null, "", location.pathname + location.search);
        }
        window.scrollTo({ top: 0, behavior: reduce.matches ? "auto" : "smooth" });
      },
      { signal },
    );
  });

  toggleBtn?.addEventListener(
    "click",
    () => {
      const nextIs3d = desiredMode !== "3d";
      try {
        localStorage.setItem("studio-mode", nextIs3d ? "3d" : "still");
      } catch {
        /* private mode */
      }
      if (nextIs3d) {
        void mount3D();
      } else {
        fallbackToStill();
      }
    },
    { signal },
  );

  window.addEventListener("scroll", scheduleScrollUpdate, { passive: true, signal });
  window.addEventListener("resize", scheduleScrollUpdate, { passive: true, signal });

  document.addEventListener("studio:sync-scroll", scheduleScrollUpdate, { signal });

  reduce.addEventListener(
    "change",
    () => {
      if (reduce.matches && stage.dataset.sceneMode === "3d") {
        fallbackToStill();
      }
    },
    { signal },
  );

  // Sync initial scroll position / hash
  if (location.hash) {
    const clean = decodeURIComponent(location.hash.replace(/^#/, ""));
    const mapped = hashToChapter.get(clean);
    if (mapped) {
      const target = document.getElementById(mapped);
      if (target) target.scrollIntoView({ behavior: "auto", block: "start" });
    }
  }
  updateScrollState();

  // Lazy-load 3D after the first screen is readable
  let userPrefersStill = false;
  try {
    userPrefersStill = localStorage.getItem("studio-mode") === "still";
  } catch {
    /* private mode */
  }
  if (canUse3D()) {
    lazyTimer = window.setTimeout(() => {
      lazyTimer = 0;
      void mount3D();
    }, 120);
  } else if (userPrefersStill && toggleBtn && !reduce.matches) {
    toggleBtn.hidden = false;
    syncToggleUi(false);
  }
}

document.addEventListener("astro:page-load", initStudio);
document.addEventListener("astro:before-swap", () => {
  if (lazyTimer) {
    window.clearTimeout(lazyTimer);
    lazyTimer = 0;
  }
  if (rafId) {
    cancelAnimationFrame(rafId);
    rafId = 0;
  }
  sceneHandle?.dispose();
  sceneHandle = null;
  abort?.abort();
});
