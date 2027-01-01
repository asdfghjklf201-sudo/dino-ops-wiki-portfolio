// Canvas cursor-swarm engine adapted from gost1930/cursor-swarm-build (MIT) & vtrail-portfolio-vercel.
// Zero dependencies, zero DOM text splitting, 60fps Canvas 2D curved tracks + clipPath text reveal.

const INTRO = 1.1;
const FADE = 0.25;
const TARGET_BUILD = 6.5;
const ARRIVE_EARLY = 0.05;
const MAX_TRAVEL = 0.75;
const GAP = 0.08;
const REVEAL_SECONDS = 0.24;
const SETTLE_MS = 140;
const GUIDE_SECONDS = 0.28;
const RIPPLE_SECONDS = 0.42;
const LEAN_WINDOW = 0.05;
const MAX_LAYERS = 180;
const TAG_FONT = '600 11px "Pretendard Variable", Inter, system-ui, sans-serif';
const MEDIA = new Set(["img", "video", "svg", "canvas", "picture", "iframe"]);
const SIDES = ["Top", "Right", "Bottom", "Left"];

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const easeOut = t => 1 - (1 - t) ** 3;
const minJerk = t => t * t * t * (t * (t * 6 - 15) + 10);

function seededRandom(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let m = Math.imul(s ^ (s >>> 15), s | 1);
    m ^= m + Math.imul(m ^ (m >>> 7), m | 61);
    return ((m ^ (m >>> 14)) >>> 0) / 4294967296;
  };
}

function sampleTrack(frames, time) {
  const first = frames[0];
  const last = frames[frames.length - 1];
  if (!first || !last) return { x: 0, y: 0 };
  if (time <= first.t) return { x: first.x, y: first.y };
  if (time >= last.t) return { x: last.x, y: last.y };
  const idx = frames.findIndex(f => f.t > time);
  const from = frames[idx - 1] || first;
  const to = frames[idx] || last;
  const u = minJerk(clamp((time - from.t) / Math.max(to.t - from.t, 0.001), 0, 1));
  const bend = from.bend || 0;
  const cx = (from.x + to.x) / 2 - (to.y - from.y) * bend;
  const cy = (from.y + to.y) / 2 + (to.x - from.x) * bend;
  const r = 1 - u;
  return {
    x: r * r * from.x + 2 * r * u * cx + u * u * to.x,
    y: r * r * from.y + 2 * r * u * cy + u * u * to.y,
  };
}

const tremor = (t, seed) => ({
  x: (Math.sin(t * 5.3 + seed * 7.1) + 0.6 * Math.sin(t * 9.1 + seed * 3.3)) * 0.45,
  y: (Math.sin(t * 4.7 + seed * 5.7) + 0.6 * Math.sin(t * 8.3 + seed * 1.9)) * 0.45,
});

const toBox = rect => ({
  x: rect.left + window.scrollX,
  y: rect.top + window.scrollY,
  w: rect.width,
  h: rect.height,
});

function isTransparent(color) {
  if (color === "transparent") return true;
  const m = /[,/]\s*([\d.]+)\s*\)$/.exec(color);
  return m ? Number.parseFloat(m[1] || "1") === 0 : false;
}

function hasLook(style) {
  if (style.backgroundImage !== "none" || style.boxShadow !== "none") return true;
  if (!isTransparent(style.backgroundColor)) return true;
  return SIDES.some(side =>
    Number.parseFloat(style.getPropertyValue(`border-${side.toLowerCase()}-width`)) > 0 &&
    style.getPropertyValue(`border-${side.toLowerCase()}-style`) !== "none"
  );
}

function textArea(el) {
  const range = document.createRange();
  let area = null;
  let chars = 0;
  for (const node of el.childNodes) {
    const txt = (node.textContent || "").trim();
    if (node.nodeType !== Node.TEXT_NODE || !txt) continue;
    range.selectNodeContents(node);
    const box = toBox(range.getBoundingClientRect());
    chars += txt.length;
    area = area
      ? {
          x: Math.min(area.x, box.x),
          y: Math.min(area.y, box.y),
          w: Math.max(area.x + area.w, box.x + box.w) - Math.min(area.x, box.x),
          h: Math.max(area.y + area.h, box.y + box.h) - Math.min(area.y, box.y),
        }
      : box;
  }
  return area ? { box: area, chars } : null;
}

function classify(el) {
  const style = getComputedStyle(el);
  const frame = toBox(el.getBoundingClientRect());
  if (frame.w < 2 || frame.h < 2) return null;
  const rtl = style.direction === "rtl";
  if (MEDIA.has(el.localName) || el.classList.contains("pulse")) return { element: el, kind: "media", box: frame, frame, chars: 0, rtl };
  const text = textArea(el);
  if (hasLook(style)) return { element: el, kind: "box", box: frame, frame, chars: text ? text.chars : 0, rtl };
  return text ? { element: el, kind: "text", box: text.box, frame, chars: text.chars, rtl } : null;
}

function collectLayers(root) {
  const found = [];
  const walk = parent => {
    for (const child of parent.children) {
      if (!(child instanceof HTMLElement || child instanceof SVGElement)) continue;
      const st = getComputedStyle(child);
      if (st.display === "none" || st.visibility === "hidden") continue;
      const layer = classify(child);
      if (layer) found.push(layer);
      if (!layer || layer.kind !== "media") walk(child);
    }
  };
  walk(root);
  if (found.length <= MAX_LAYERS) return found;
  const keep = new Set([...found].sort((a, b) => b.frame.w * b.frame.h - a.frame.w * a.frame.h).slice(0, MAX_LAYERS));
  return found.filter(l => keep.has(l));
}

function baseDuration(layer) {
  if (layer.kind === "text") return clamp(0.32 + layer.chars * 0.016, 0.36, 1.15);
  return layer.kind === "media" ? 0.8 : 0.6;
}

function stroke(layer) {
  const { x, y, w, h } = layer.box;
  if (layer.kind !== "text") return [{ x, y }, { x: x + w, y: y + h }];
  const mid = y + h / 2;
  return layer.rtl ? [{ x: x + w, y: mid }, { x, y: mid }] : [{ x, y: mid }, { x: x + w, y: mid }];
}

function buildPlan(layers, viewport, opts) {
  const { names, colors, agentCount, originY } = opts;
  const random = seededRandom(layers.length * 7919 + Math.round(viewport.w));
  const count = clamp(Math.round(agentCount || 4), 1, 8);
  const durations = layers.map(baseDuration);
  const load = durations.reduce((s, v) => s + v, 0) / count;
  const scale = load > TARGET_BUILD ? Math.max(TARGET_BUILD / load, 0.28) : 1;

  const free = new Array(count).fill(INTRO);
  let previous = INTRO;
  const planned = layers.map((layer, index) => {
    const cursor = free.indexOf(Math.min(...free));
    const len = Math.max(0.14, durations[index] * scale);
    const start = Math.max(free[cursor], previous);
    previous = start;
    free[cursor] = start + len + GAP;
    const revealAt = layer.kind === "text" ? start : start + len * 0.7;
    return { layer, cursor, start, revealAt, end: start + len };
  });

  const lastEnd = planned.reduce((m, item) => Math.max(m, item.end), INTRO);
  const outro = 0.75;
  const duration = lastEnd + outro;

  const cursors = Array.from({ length: count }, (_, cursor) => {
    const edge = random() < 0.5 ? -40 : viewport.w + 40;
    const bow = () => (random() - 0.5) * 0.5;
    const frames = [
      { t: 0, x: edge, y: originY + random() * viewport.h, bend: bow() },
      { t: INTRO * 0.55, x: viewport.w * (0.32 + random() * 0.36), y: originY + viewport.h * (0.28 + random() * 0.32), bend: bow() },
      { t: INTRO, x: viewport.w * (0.2 + random() * 0.6), y: originY + viewport.h * (0.15 + random() * 0.55), bend: bow() },
    ];
    for (const item of planned.filter(p => p.cursor === cursor)) {
      const [from, to] = stroke(item.layer);
      const prev = frames[frames.length - 1];
      const arrive = Math.max(item.start - ARRIVE_EARLY, (prev ? prev.t : 0) + 0.05);
      if (prev && arrive - prev.t > MAX_TRAVEL) {
        frames.push({ t: arrive - MAX_TRAVEL, x: prev.x, y: prev.y, bend: bow() });
      }
      frames.push({ t: arrive, ...from, bend: 0 });
      frames.push({ t: Math.max(item.revealAt, item.end - 0.04), ...to, bend: bow() });
    }
    const tail = frames[frames.length - 1];
    const exitX = (tail ? tail.x : 0) < viewport.w / 2 ? -60 : viewport.w + 60;
    frames.push({ t: Math.max(duration, (tail ? tail.t : 0) + 0.1), x: exitX, y: tail ? tail.y : originY });
    return {
      name: names[cursor % names.length] || "",
      color: colors[cursor % colors.length] || "#1F4DFF",
      frames,
    };
  });

  return { layers: planned, cursors, duration };
}

function drawTag(ctx, text, x, y, color) {
  ctx.font = TAG_FONT;
  const w = ctx.measureText(text).width + 16;
  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.24)";
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 1;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, w, 21, 10.5);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = "#ffffff";
  ctx.textBaseline = "middle";
  ctx.fillText(text, x + 8, y + 11);
}

function drawCursor(ctx, x, y, color, lean, scale) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(lean);
  ctx.scale(scale, scale);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, 16.6);
  ctx.lineTo(4.4, 12.6);
  ctx.lineTo(7.7, 19.6);
  ctx.lineTo(11, 18.1);
  ctx.lineTo(7.7, 11.2);
  ctx.lineTo(13.2, 11);
  ctx.closePath();
  ctx.shadowColor = "rgba(0, 0, 0, 0.28)";
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = color;
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = "#ffffff";
  ctx.stroke();
  ctx.restore();
}

function drawShape(ctx, item, color, time, scrollY, view) {
  const { x, w, h } = item.layer.box;
  const y = item.layer.box.y - scrollY;
  const drawn = easeOut(clamp((time - item.start) / Math.max(item.revealAt - item.start, 0.01), 0, 1));
  const fade = 1 - clamp((time - item.revealAt) / FADE, 0, 1);

  if (time - item.start < GUIDE_SECONDS) {
    ctx.save();
    ctx.globalAlpha = (1 - (time - item.start) / GUIDE_SECONDS) * 0.7;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, Math.round(y) + 0.5);
    ctx.lineTo(view.w, Math.round(y) + 0.5);
    ctx.stroke();
    ctx.restore();
  }
  if (fade <= 0) return;

  ctx.save();
  ctx.globalAlpha = fade * 0.08;
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w * drawn, h * drawn);
  ctx.globalAlpha = fade;
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = color;
  ctx.strokeRect(x, y, w * drawn, h * drawn);
  ctx.fillStyle = "#ffffff";
  for (const [cx, cy] of [[x, y], [x + w * drawn, y], [x, y + h * drawn], [x + w * drawn, y + h * drawn]]) {
    ctx.fillRect(cx - 3, cy - 3, 6, 6);
    ctx.strokeRect(cx - 3, cy - 3, 6, 6);
  }
  if (time < item.revealAt) {
    drawTag(ctx, `${Math.round(w * drawn)} × ${Math.round(h * drawn)}`, x + w * drawn + 10, y + h * drawn + 12, color);
  }
  ctx.restore();
}

function drawTyping(ctx, item, color, time, scrollY) {
  const { x, w, h } = item.layer.box;
  const y = item.layer.box.y - scrollY;
  const typed = clamp((time - item.start) / Math.max(item.end - item.start, 0.01), 0, 1);
  const fade = 1 - clamp((time - item.end) / FADE, 0, 1);
  if (fade <= 0) return;

  const caret = item.layer.rtl ? x + w - w * typed : x + w * typed;
  ctx.save();
  ctx.globalAlpha = fade;
  ctx.lineWidth = 1;
  ctx.strokeStyle = color;
  ctx.strokeRect(x - 2, y - 2, w + 4, h + 4);
  ctx.globalAlpha = fade * 0.12;
  ctx.fillStyle = color;
  ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
  ctx.globalAlpha = fade;
  ctx.fillRect(caret - 1, y, 2, h);
  ctx.restore();
}

function drawRipple(ctx, item, color, time, scrollY) {
  const p = clamp((time - item.start) / RIPPLE_SECONDS, 0, 1);
  if (p >= 1) return;
  const { x, y, w, h } = item.layer.box;
  const isText = item.layer.kind === "text";
  const ox = isText && item.layer.rtl ? x + w : x;
  const oy = (isText ? y + h / 2 : y) - scrollY;
  ctx.save();
  ctx.globalAlpha = (1 - p) * 0.55;
  ctx.lineWidth = 2 - p;
  ctx.strokeStyle = color;
  ctx.beginPath();
  ctx.arc(ox, oy, 3 + easeOut(p) * 15, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawFrame(ctx, plan, time, scrollY, view, opts) {
  ctx.clearRect(0, 0, view.w, view.h);
  const scanAlpha = clamp((INTRO - time) / 0.35, 0, 1) * clamp(time / 0.25, 0, 1);
  if (scanAlpha > 0) {
    ctx.save();
    ctx.globalAlpha = scanAlpha * 0.45;
    drawCursor(ctx, view.w / 2 - 14 + Math.sin(time * 3) * 6, view.h / 2 + Math.cos(time * 3) * 6, "#9a9a9a", 0, 2.4);
    ctx.restore();
  }

  for (const item of plan.layers) {
    if (time < item.start || time > item.end + FADE) continue;
    const top = item.layer.box.y - scrollY;
    if (top > view.h || top + item.layer.box.h < 0) continue;
    const color = plan.cursors[item.cursor]?.color || "#1F4DFF";
    if (item.layer.kind === "text") drawTyping(ctx, item, color, time, scrollY);
    else drawShape(ctx, item, color, time, scrollY, view);
    drawRipple(ctx, item, color, time, scrollY);
  }

  const presence = Math.min(clamp(time / 0.35, 0, 1), clamp((plan.duration - time) / 0.5, 0, 1));
  plan.cursors.forEach((track, i) => {
    const here = sampleTrack(track.frames, time);
    const before = sampleTrack(track.frames, time - LEAN_WINDOW);
    const shake = tremor(time, i);
    const x = here.x + shake.x;
    const y = here.y + shake.y - scrollY;
    if (y < -40 || y > view.h + 40) return;
    const lean = clamp((here.x - before.x) / LEAN_WINDOW / 3200, -0.22, 0.22);
    ctx.globalAlpha = presence;
    drawCursor(ctx, x, y, track.color, lean, opts.size);
    if (opts.tags) drawTag(ctx, track.name, x + 14 * opts.size, y + 20 * opts.size, track.color);
  });
  ctx.globalAlpha = 1;
}

function hideLayers(layers) {
  const saved = layers.map(({ element }) => ({
    element,
    value: element.style.getPropertyValue("visibility"),
    priority: element.style.getPropertyPriority("visibility"),
    hadStyle: element.hasAttribute("style"),
    attr: element.getAttribute("style"),
  }));
  const restore = () => {
    for (const s of saved) {
      if (s.value) s.element.style.setProperty("visibility", s.value, s.priority);
      else s.element.style.removeProperty("visibility");
      if (!s.hadStyle && !s.element.getAttribute("style")) s.element.removeAttribute("style");
      else if (s.attr !== null) s.element.setAttribute("style", s.attr);
    }
  };
  for (const { element } of layers) element.style.setProperty("visibility", "hidden", "important");
  return restore;
}

function revealLayer(el, layer, seconds) {
  el.style.removeProperty("visibility");
  const frame = el.getBoundingClientRect();
  const text = layer.box;
  const typed = layer.rtl
    ? `inset(0 0 0 ${Math.max(0, text.x + text.w - (frame.left + window.scrollX))}px)`
    : `inset(0 ${Math.max(0, frame.right + window.scrollX - text.x)}px 0 0)`;
  const frames = layer.kind === "text"
    ? [{ clipPath: typed }, { clipPath: "inset(0 0 0 0)" }]
    : [{ opacity: 0 }, { opacity: 1 }];
  return el.animate(frames, { duration: Math.max(80, seconds * 1000), easing: "linear" });
}

let endCurrent = () => {};

export function playCanvasSwarm(root, options = {}) {
  const mobile = window.matchMedia("(max-width: 768px), (pointer: coarse)").matches;
  if (
    window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
    typeof Element.prototype.animate !== "function"
  ) {
    return { skip: () => {}, finished: Promise.resolve() };
  }

  endCurrent();
  const roots = [...(options.additionalRoots || []).filter(Boolean), root];
  const dedup = new Set();
  const layers = roots.flatMap(region => collectLayers(region)).filter(({ element }) => {
    if (dedup.has(element)) return false;
    dedup.add(element);
    if (element.tagName === "HEADER") return false;
    return !(options.preserveInteractions && (element.matches("a,[data-state],.pill,[data-replay-swarm]") || element.querySelector("a,[data-state],.pill,[data-replay-swarm]")));
  });
  if (!layers.length) return { skip: () => {}, finished: Promise.resolve() };

  const cfg = {
    speed: options.speed ?? (mobile ? 1.25 : 1.0),
    agentCount: options.agentCount ?? (mobile ? 2 : 4),
    tags: options.tags ?? !mobile,
    size: mobile ? 0.9 : 1,
    names: options.names ?? ["지식", "관측", "검색", "검증"],
    colors: options.colors ?? ["#1F4DFF", "#4E73FF", "#7B99FF", "#5C6B8A"],
    zIndex: options.zIndex ?? 20,
    maxDpr: mobile ? 1.5 : 2,
  };

  let over = false;
  let raf = 0;
  let timer = 0;
  let release = () => {};
  const finished = new Promise(res => { release = res; });
  const running = new Set();
  const shown = new Set();

  const canvas = document.createElement("canvas");
  canvas.dataset.swarmOverlay = "";
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.cssText = `position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:${cfg.zIndex}`;

  const clip = () => {
    const rects = roots.map(region => region.getBoundingClientRect());
    const top = Math.min(...rects.map(r => r.top));
    const left = Math.min(...rects.map(r => r.left));
    const right = Math.max(...rects.map(r => r.right));
    const bottom = Math.max(...rects.map(r => r.bottom));
    canvas.style.clipPath = `inset(${Math.max(0, top)}px ${Math.max(0, window.innerWidth - right)}px ${Math.max(0, window.innerHeight - bottom)}px ${Math.max(0, left)}px)`;
  };

  let restore = () => {};
  const end = () => {
    if (over) return;
    over = true;
    window.clearTimeout(timer);
    cancelAnimationFrame(raf);
    window.removeEventListener("keydown", onKey);
    window.removeEventListener("scroll", clip);
    window.removeEventListener("resize", onResize);
    for (const anim of running) { try { anim.cancel(); } catch {} }
    running.clear();
    try { restore(); } catch {}
    try { canvas.remove(); canvas.width = canvas.height = 0; } catch {}
    if (endCurrent === end) endCurrent = () => {};
    release();
  };
  endCurrent = end;

  const onKey = e => { if (e.key === "Escape") end(); };
  const onResize = () => end();
  window.addEventListener("keydown", onKey);
  window.addEventListener("scroll", clip, { passive: true });
  window.addEventListener("resize", onResize);

  document.body.append(canvas);
  clip();
  restore = hideLayers(layers);

  const ctx = canvas.getContext("2d");
  if (!ctx) { end(); return { skip: end, finished }; }

  const fit = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, cfg.maxDpr);
    canvas.width = Math.round(window.innerWidth * dpr);
    canvas.height = Math.round(window.innerHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  Promise.resolve(document.fonts && document.fonts.ready).then(() => {
    if (over) return;
    timer = window.setTimeout(() => {
      if (over) return;
      fit();
      const plan = buildPlan(
        layers,
        { w: window.innerWidth, h: window.innerHeight },
        { names: cfg.names, colors: cfg.colors, agentCount: cfg.agentCount, originY: window.scrollY }
      );
      let time = 0;
      let last = performance.now();
      const tick = now => {
        if (over) return;
        const dt = Math.min((now - last) / 1000, 0.1);
        last = now;
        time += dt * cfg.speed;

        plan.layers.forEach((item, idx) => {
          if (time < item.revealAt || shown.has(idx)) return;
          shown.add(idx);
          const len = item.layer.kind === "text" ? item.end - item.start : REVEAL_SECONDS;
          const anim = revealLayer(item.layer.element, item.layer, len / cfg.speed);
          running.add(anim);
          anim.finished.then(() => running.delete(anim), () => running.delete(anim));
        });

        drawFrame(ctx, plan, time, window.scrollY, { w: window.innerWidth, h: window.innerHeight }, cfg);
        if (time >= plan.duration) { end(); return; }
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }, SETTLE_MS);
  }).catch(end);

  return { skip: end, finished };
}
