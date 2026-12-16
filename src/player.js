const $ = (id) => document.getElementById(id);
const data = unpackMotion(JSON.parse($("data").textContent));
const { fps, frames } = data;
const last = frames - 1;
let reverse = false;
let moves = data.moves;
let language = browserLanguage(navigator);
const t = (key) => messages[key][language === "zh" ? 1 : 0];
const sample = createSampler(data);
const geometry = makeMeshes(data);
const view = $("view");
const palette = [
  "#ff6954",
  "#36cf93",
  "#549fff",
  "#ffb53e",
  "#b285ff",
  "#2ad4e2",
  "#f583b5",
  "#b8d952",
  "#ed9964",
];
const overview = { azimuth: 0.99, elevation: 0.373, zoom: 1, focused: false };
const closeUp = { azimuth: 0.74, elevation: 0.83, zoom: 1, focused: true };
const orbit = { ...overview };
let current = 0;
let frame = 0;
let complete = false;
let playing = false;
let looping = false;
let resumeAfterScrub = false;
let lastTime = 0;
let lastDraw = -Infinity;
let pending = 0;
const toggle = (id, on) => $(id).setAttribute("aria-pressed", String(on));

const gl = view.getContext("webgl", { alpha: true, antialias: true });
let draw;

function setupRenderer() {
  if (!gl) {
    $("error").textContent = t("noWebGL");
    $("error").hidden = false;
    return;
  }
  draw = createRenderer(gl, geometry, palette);
  $("error").hidden = true;
  requestDraw();
}
view.addEventListener("webglcontextlost", (e) => {
  e.preventDefault();
  setPlaying(false);
  draw = null;
  $("error").textContent = t("restoring");
  $("error").hidden = false;
});
view.addEventListener("webglcontextrestored", setupRenderer);
new ResizeObserver(() => {
  const w = view.clientWidth,
    h = view.clientHeight;
  if (!w || !h) return;
  const ratio = Math.min(devicePixelRatio, 2, Math.sqrt(2200000 / (w * h)));
  view.width = Math.round(w * ratio);
  view.height = Math.round(h * ratio);
  requestDraw();
}).observe(view);

const timeline = $("timeline"),
  rows = $("rows"),
  filter = $("filter");
timeline.max = last;
$("number").max = moves.length;
$("total").textContent = moves.length;
const padded = (n) => String(n).padStart(2, "0");
function clock(f) {
  const seconds = Math.floor(f / fps);
  return padded(Math.floor(seconds / 60)) + ":" + padded(seconds % 60);
}
$("duration").textContent = clock(last);
const actionText = ({ remove, ring }) =>
  t(remove ? "remove" : "attach") + ring + t("ringSuffix");
const stepText = (i) => t("step") + " " + (i + 1) + t("stepSuffix");
for (let i = 1; i <= RING_COUNT; i++) filter.add(new Option("", i));
const stepLinks = moves.map((_, i) => {
  const button = document.createElement("a");
  button.className = "row";
  button.innerHTML = `<span>${String(i + 1).padStart(3, "0")}</span><i class="ring"></i><bdi></bdi><time></time>`;
  button.onclick = (e) => {
    if (!e.metaKey && !e.ctrlKey && !e.shiftKey) {
      e.preventDefault();
      jump(i);
    }
  };
  rows.append(button);
  return button;
});
function refreshSteps() {
  stepLinks.forEach((button, i) => {
    const { begin, ring } = moves[i];
    button.href = (reverse ? "#mode=reassemble&step=" : "#step=") + (i + 1);
    button.style.setProperty("--ring", palette[ring - 1]);
    button.querySelector("bdi").textContent = actionText(moves[i]);
    button.querySelector("time").textContent = clock(begin);
  });
}

function localize() {
  document.documentElement.lang = language === "zh" ? "zh-CN" : "en";
  document.title = t("name") + " · " + t("subtitle");
  $("language").lang = language === "zh" ? "en" : "zh-CN";
  for (const el of document.querySelectorAll("[data-text]"))
    el.textContent = t(el.dataset.text);
  for (const el of document.querySelectorAll("[data-label]")) {
    const label = t(el.dataset.label);
    el.setAttribute("aria-label", label);
    if (el.matches("button,select")) el.title = label;
  }
  $("previous").title += " (←)";
  $("next").title += " (→)";
  $("number").placeholder = t("placeholder") + moves.length;
  if (!$("error").hidden)
    $("error").textContent = t(gl ? "restoring" : "noWebGL");
  for (let i = 1; i <= RING_COUNT; i++)
    filter.options[i].textContent = t("ring") + i + t("ringSuffix");
  updatePlayLabel();
}
$("language").onclick = () => {
  language = language === "zh" ? "en" : "zh";
  localize();
  refreshSteps();
  updateProgress(true);
};

// Browsing ahead in the list must not be interrupted by auto-scrolling.
let follow = true;
for (const event of ["wheel", "touchmove"])
  rows.addEventListener(event, () => (follow = false), { passive: true });
function revealCurrentStep() {
  follow = true;
  const item = stepLinks[current];
  if (item.hidden) return;
  const rect = item.getBoundingClientRect(),
    box = rows.getBoundingClientRect();
  if (rect.top < box.top || rect.bottom > box.bottom)
    rows.scrollTop += rect.top - box.top - box.height * 0.38;
}
function applyFilter(ring) {
  filter.value = ring;
  stepLinks.forEach((b, i) => {
    b.hidden = ring !== 0 && moves[i].ring !== ring;
  });
  rows.scrollTop = 0;
}
filter.onchange = () => applyFilter(+filter.value);
$("current").onclick = () => {
  applyFilter(0);
  revealCurrentStep();
};
$("jump").onsubmit = (e) => {
  e.preventDefault();
  applyFilter(0);
  jump(+$("number").value - 1);
  $("number").value = "";
  $("number").blur();
};

function renderStep() {
  stepLinks[current].setAttribute("aria-current", "step");
  $("step").textContent = current + 1;
  $("action").textContent = complete
    ? t(reverse ? "reassembled" : "solved")
    : actionText(moves[current]);
  $("marker").style.setProperty(
    "--ring",
    complete ? "var(--accent)" : palette[moves[current].ring - 1],
  );
  $("next").disabled = current === moves.length - 1;
}
function updateProgress(force = false) {
  const index = locate(moves, frame);
  const done = frame >= moves.at(-1).end;
  if (force || current !== index || complete !== done) {
    stepLinks[current].removeAttribute("aria-current");
    current = index;
    complete = done;
    renderStep();
    if (follow) revealCurrentStep();
  }
  $("previous").disabled = frame === 0;
  const stamp = clock(frame);
  if ($("time").textContent !== stamp) $("time").textContent = stamp;
  timeline.value = frame;
  timeline.parentElement.style.setProperty("--pos", (100 * frame) / last + "%");
  timeline.setAttribute("aria-valuetext", stamp + " · " + stepText(current));
}

function requestDraw() {
  if (!pending) pending = requestAnimationFrame(tick);
}
function tick(now) {
  pending = 0;
  if (playing) {
    // Limit GPU work on high-refresh displays without slowing the timeline.
    if (now - lastDraw < 15) {
      requestDraw();
      return;
    }
    lastDraw = now;
    const delta =
      (Math.max(0, now - lastTime) * fps * +$("speed").value) / 1000;
    lastTime = now;
    frame += delta;
    if (looping) {
      const begin = moves[current].begin,
        end = moves[current].end + data.gap;
      if (frame >= end) frame = begin + ((frame - begin) % (end - begin));
    } else if (frame >= last) {
      frame = last;
      setPlaying(false);
    }
    updateProgress();
  }
  if (draw) {
    const poses = sample(reverse ? last - frame : frame);
    const move = moves[current];
    const projection = cameraProjection(view, orbit, data, poses, move, frame);
    draw(poses, projection, orbit.focused ? move.ring : 0);
  }
  if (playing) requestDraw();
}
function setPlaying(on) {
  if (on && frame >= last) seek(looping ? moves[current].begin : 0);
  playing = on;
  lastTime = performance.now();
  $("play")
    .querySelector("use")
    .setAttribute("href", playing ? "#pauseIcon" : "#playIcon");
  updatePlayLabel();
  requestDraw();
}
function updatePlayLabel() {
  const label = t(playing ? "pause" : "play");
  $("play").title = label + " (" + t("space") + ")";
  $("play").setAttribute("aria-label", label);
}
function seek(value, revealStep = false) {
  frame = clamp(value, 0, last);
  if (frame >= last && playing) setPlaying(false);
  lastTime = performance.now();
  if (revealStep) follow = true;
  updateProgress(revealStep);
  requestDraw();
}
function jump(i) {
  seek(moves[clamp(i, 0, moves.length - 1)].begin, true);
}
function togglePlayback() {
  setPlaying(!playing);
}
function nextStep() {
  jump(current + 1);
}
function previousStep() {
  if (current > 0) jump(current - 1);
  else seek(0);
}
$("play").onclick = togglePlayback;
$("previous").onclick = previousStep;
$("next").onclick = nextStep;
$("loop").onclick = () => {
  looping = !looping;
  toggle("loop", looping);
  if (looping && complete) jump(current);
};
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    resumeAfterScrub = false;
    setPlaying(false);
  }
});
function previewTimeline(e) {
  const rect = timeline.getBoundingClientRect(),
    x = clamp(e.clientX - rect.left, 0, rect.width);
  const f = clamp((x - 7.5) / (rect.width - 15), 0, 1) * last;
  const tip = $("preview");
  tip.style.left = clamp(x, 76, rect.width - 76) + "px";
  tip.textContent = clock(f) + " · " + stepText(locate(moves, f));
  tip.hidden = false;
}
timeline.onpointerdown = (e) => {
  timeline.setPointerCapture(e.pointerId);
  resumeAfterScrub = playing;
  setPlaying(false);
  previewTimeline(e);
};
timeline.onpointermove = previewTimeline;
timeline.onpointerleave = () => {
  $("preview").hidden = true;
};
timeline.onpointerup = timeline.onpointercancel = () => {
  $("preview").hidden = true;
  if (resumeAfterScrub && +timeline.value < last) setPlaying(true);
  resumeAfterScrub = false;
};
timeline.oninput = () => seek(+timeline.value);
function resetCamera(close = false) {
  Object.assign(orbit, close ? closeUp : overview);
  toggle("focus", close);
  requestDraw();
}
$("focus").onclick = () => resetCamera(!orbit.focused);
view.ondblclick = $("reset").onclick = () => resetCamera();
function magnify(r) {
  orbit.zoom = clamp(orbit.zoom * r, 0.55, 4);
  requestDraw();
}
$("minus").onclick = () => magnify(1 / 1.24);
$("plus").onclick = () => magnify(1.24);
view.addEventListener(
  "wheel",
  (e) => {
    e.preventDefault();
    magnify(Math.exp(-e.deltaY * 0.0013));
  },
  { passive: false },
);
const points = new Map();
const distance = (a, b) =>
  Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
view.onpointerdown = (e) => {
  view.setPointerCapture(e.pointerId);
  points.set(e.pointerId, e);
};
view.onpointermove = (e) => {
  const p = points.get(e.pointerId);
  if (!p) return;
  if (points.size === 1) {
    orbit.azimuth -= (e.clientX - p.clientX) * 0.009;
    orbit.elevation = clamp(
      orbit.elevation + (e.clientY - p.clientY) * 0.009,
      -1.52,
      1.52,
    );
    requestDraw();
  } else if (points.size === 2) {
    const other = [...points.values()].find((a) => a !== p);
    magnify(distance(e, other) / Math.max(1, distance(p, other)));
  }
  points.set(e.pointerId, e);
};
view.onlostpointercapture = (e) => points.delete(e.pointerId);
const player = document.querySelector(".player");
$("full").onclick = async () => {
  if (document.fullscreenElement) return document.exitFullscreen();
  if (player.classList.contains("cover")) {
    player.classList.remove("cover");
    return;
  }
  try {
    await player.requestFullscreen();
  } catch {
    // Embedded browsers may deny native fullscreen.
    player.classList.add("cover");
  }
};
$("gesture").hidden = !navigator.maxTouchPoints;
const shortcuts = {
  " ": togglePlayback,
  ArrowRight: nextStep,
  ArrowLeft: previousStep,
  Home: () => seek(0),
  End: () => {
    setPlaying(false);
    seek(last);
  },
  ".": () => {
    setPlaying(false);
    seek(Math.floor(frame) + 1);
  },
  ",": () => {
    setPlaying(false);
    seek(Math.ceil(frame) - 1);
  },
};
document.addEventListener("keydown", (e) => {
  if (
    e.altKey ||
    e.ctrlKey ||
    e.metaKey ||
    e.target.matches("input[type=number],select")
  )
    return;
  if (e.key === "Escape") player.classList.remove("cover");
  if (Object.hasOwn(shortcuts, e.key)) {
    e.preventDefault();
    shortcuts[e.key]();
  }
});
function openLocation() {
  const params = new URLSearchParams(location.hash.slice(1));
  reverse = params.get("mode") === "reassemble";
  moves = reverse ? reverseMoves(data.moves, last) : data.moves;
  refreshSteps();
  toggle("solve", !reverse);
  toggle("reassemble", reverse);
  applyFilter(0);
  const step = Number(params.get("step"));
  seek(moves[step - 1]?.begin ?? 0, true);
}
$("solve").onclick = () => {
  if (reverse) location.hash = "mode=solve";
};
$("reassemble").onclick = () => {
  if (!reverse) location.hash = "mode=reassemble";
};
window.addEventListener("hashchange", openLocation);
localize();
setupRenderer();
openLocation();
