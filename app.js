import { playCanvasSwarm } from "./swarm-canvas.js";

const byId = id => document.getElementById(id);
const menu = byId("menu");
function setMenu(open) {
  menu.setAttribute("aria-expanded", open);
  byId("links").classList.toggle("open", open);
}
menu.onclick = () => setMenu(menu.getAttribute("aria-expanded") === "false");
document.querySelector("header").addEventListener("click", event => {
  if (event.target.closest("a")) setMenu(false);
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && menu.getAttribute("aria-expanded") === "true") {
    setMenu(false);
    menu.focus();
  }
});

const states = document.querySelectorAll("[data-state]");
const fields = [...document.querySelectorAll("#cluster dd, #summary, #path, #input")];
const before = fields.map(field => field.textContent);
const after = [
  "Cordoned", "0/1 CrashLoopBackOff", "1 (NodeCordoned)",
  "node-03이 cordon 상태이며 NodeCordoned 경보가 발화했습니다. 신규 파드 배치를 보류하고 의도된 유지보수 여부를 확인해야 합니다.",
  "node-03 → NodeCordoned → change log → runbook", "입력 2,141토큰"
];
states.forEach(button => {
  button.onclick = () => {
    const incident = button.dataset.state === "after";
    states.forEach(item => item.setAttribute("aria-pressed", item === button));
    fields.forEach((field, index) => {
      field.lastChild.textContent = (incident ? after : before)[index];
      if (index < 3) {
        field.firstChild.className = incident ? (index === 2 ? "dot alert" : "dot warning") : "dot";
      }
    });
  };
});

const questions = [
  ["노드 상태 및 경보 점검", 1680, 12, 7],
  ["과거 장애 원인 대조", 1628, 8, 5],
  ["API 경로별 의존성 비교", 1588, 3, 7],
  ["변경 이력 및 명칭 변경", 1555, 6, 7],
  ["롤백 기준 및 구버전 런북", 1511, 7, 6],
  ["노드 드레인 안전성 확인", 1510, 9, 7],
  ["스테이징 워커 상태 확인", 1439, 5, 5],
  ["서비스 소유 팀 이관 확인", 1429, 6, 10],
  ["캐시 정책 변경 전후 비교", 1418, 5, 2],
  ["미기록 운영 절차 확인", 1169, 6, 5]
];
const bars = byId("bars");
const maxTokens = Math.max(...questions.map(row => row[1]));
questions.forEach(([title, tokens, docs, sources], index) => {
  const label = "Q" + String(index + 1).padStart(2, "0");
  const count = tokens.toLocaleString("ko-KR");
  const button = document.createElement("button");
  button.setAttribute("aria-label", label + " " + title + ", " + count + "토큰");
  button.setAttribute("aria-pressed", "false");
  const name = document.createElement("span");
  name.className = "ql";
  const code = document.createElement("span");
  code.className = "qc";
  code.textContent = label;
  name.append(code, title);
  const bar = document.createElement("i");
  bar.style.width = tokens / maxTokens * 100 + "%";
  const val = document.createElement("span");
  val.className = "qv";
  val.textContent = count;
  button.append(name, bar, val);
  bars.append(button);

  function select() {
    for (const item of bars.children) item.setAttribute("aria-pressed", item === button);
    byId("question").textContent = "문항 " + label + " " + title;
    byId("tokens").textContent = count;
    byId("docs").textContent = docs;
    byId("sources").textContent = sources;
  }
  button.onclick = button.onfocus = button.onmouseenter = select;
  if (index === 0) select();
});

// vtrail-style Canvas cursor swarm reveal per section (IntersectionObserver + instant skip on interaction)
const scenes = [...document.querySelectorAll("[data-swarm-scene]")];
const seen = new WeakSet();
let activeIntro = null;
let activeScene = null;

function skipActive() {
  if (!activeIntro) return;
  const intro = activeIntro;
  activeIntro = null;
  activeScene = null;
  intro.skip();
}

const headerEl = document.querySelector("header");
const tickerEl = document.querySelector(".ticker");

function launchScene(scene) {
  if (document.hidden || seen.has(scene)) return;
  seen.add(scene);
  skipActive();
  activeScene = scene;
  const isHero = scene.dataset.swarmScene === "hero";
  const intro = playCanvasSwarm(scene, {
    speed: isHero ? 0.95 : 1.05,
    preserveInteractions: false,
    additionalRoots: isHero ? [headerEl, tickerEl] : [],
    names: ["지식", "관측", "검색", "검증"],
    colors: ["#1F4DFF", "#4E73FF", "#7B99FF", "#5C6B8A"],
    zIndex: isHero ? 45 : 20,
  });
  activeIntro = intro;
  intro.finished.then(() => {
    if (activeIntro === intro) {
      activeIntro = null;
      activeScene = null;
    }
  });
}

if ("IntersectionObserver" in window && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting || entry.intersectionRatio < 0.2) continue;
      const scene = entry.target;
      if (scene.dataset.swarmScene === "hero" && window.location.hash && window.location.hash !== "#top") {
        seen.add(scene);
        continue;
      }
      launchScene(scene);
    }
  }, { threshold: 0.2 });

  scenes.forEach(s => observer.observe(s));

  window.addEventListener("scroll", () => {
    if (!activeScene) return;
    const r = activeScene.getBoundingClientRect();
    if (r.bottom <= 72 || r.top >= window.innerHeight) skipActive();
  }, { passive: true });
  document.addEventListener("visibilitychange", () => { if (document.hidden) skipActive(); });
  document.addEventListener("pointerdown", event => {
    if (!event.target.closest("[data-replay-swarm]")) skipActive();
  });
  document.querySelector("main").addEventListener("focusin", skipActive);
}

document.querySelectorAll("[data-replay-swarm]").forEach(btn => {
  btn.onclick = () => {
    skipActive();
    scenes.forEach(s => seen.delete(s));
    window.scrollTo({ top: 0, behavior: "instant" });
    const hero = document.querySelector('[data-swarm-scene="hero"]');
    if (hero) setTimeout(() => launchScene(hero), 80);
  };
});
