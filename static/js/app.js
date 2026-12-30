import { StoryboardPlayer } from "/js/renderer_core.js";

const $ = (id) => document.getElementById(id);
const escHtml = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// Bypass Vercel's 4.5 MB serverless proxy limit & timeouts by talking directly to Railway when on vercel.app
const API_BASE = /(^|\.)vercel\.app$/i.test(location.hostname)
  ? "https://creatorforge-backend-production.up.railway.app"
  : "";
const apiUrl = (u) => {
  const s = String(u || "");
  if (!s) return "";
  if (/^https?:\/\//i.test(s) || /^blob:/i.test(s) || /^data:/i.test(s)) return s;
  return (s.startsWith("/") && API_BASE) ? API_BASE + s : s;
};
const mediaUrl = (u) => apiUrl(u);

const state = {
  clipSourceUrl: null,
  clipSourceMetaText: "",
  clipAspect: "9:16_auto",
  clipWords: [],
  clipSuggestions: [],
  capSourceUrl: null,
  capPreviewingOutput: false,
  capAudioUrl: null,
  capWords: [],
  capHighlightHex: "#d7ff3e",
  storyboard: null,
  animStyle: "auto",
  animAudioUrl: null,
  animRefImageUrl: null,
  animLastOutputUrl: null,
  animPlaying: false,
  animTime: 0,
  animRaf: null,
  library: [],
  libFilter: "all",
  libSearch: "",
  toasts: new Map(),
};

const player = new StoryboardPlayer($("animCanvas2d"), $("animCanvas3d"), $("animHudCanvas"));

// ---- Non-blocking Toasts & Background Job Dock ----
function notify(msg, kind = "ok", ms = 4200, links = null) {
  const id = "t_" + Math.random().toString(36).slice(2, 8);
  state.toasts.set(id, { id, label: kind === "err" ? "Notice" : "Done", message: msg, status: kind, progress: 100, links });
  renderDock();
  setTimeout(() => { state.toasts.delete(id); renderDock(); }, ms);
}

function renderLinksHtml(links) {
  if (!links || !links.length) return "";
  return `<div class="flex-row" style="gap:6px; margin-top:8px;">` + links.map((l) => `<a class="btn btn-sm btn-primary" href="${mediaUrl(l.href)}" download="${l.name || ""}" target="_blank" rel="noopener" style="text-decoration:none;">${l.label}</a>`).join("") + `</div>`;
}

function trackJob(jobId, onDone) {
  state.toasts.set(jobId, { id: jobId, label: "Working...", message: "Starting...", status: "running", progress: 6, onDone });
  renderDock();
}

function renderDock() {
  const dock = $("jobDock");
  dock.innerHTML = "";
  for (const j of state.toasts.values()) {
    const el = document.createElement("div");
    const cls = j.status === "error" || j.status === "err" ? "err" : (j.status === "done" || j.status === "ok" ? "ok" : "");
    el.className = `toast ${cls}`;
    const pctText = j.status === "running" ? `${j.progress}%` : (cls === "err" ? "Error" : "Ready");
    el.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; font-weight:700;">
        <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escHtml(j.label)}</span>
        <div style="display:flex; align-items:center; gap:6px; flex-shrink:0;">
          <span style="color:${cls === "err" ? "#f87171" : (cls === "ok" ? "#34d399" : "#d7ff3e")}">${pctText}</span>
          <button type="button" data-dismiss="${escHtml(j.id)}" title="Dismiss" style="background:none; border:none; color:var(--dim); cursor:pointer; font-size:13px; padding:0 2px; line-height:1;">&times;</button>
        </div>
      </div>
      <div style="color:var(--muted); font-size:12px; margin-top:4px; word-break:break-word;">${escHtml(j.message)}</div>
      ${renderLinksHtml(j.links)}
      ${j.status === "running" ? `<div class="bar-bg"><div class="bar-fg" style="width:${j.progress}%;"></div></div>` : ""}
    `;
    const db = el.querySelector("[data-dismiss]");
    if (db) db.onclick = () => { state.toasts.delete(j.id); renderDock(); };
    dock.appendChild(el);
  }
}

setInterval(async () => {
  for (const [id, item] of state.toasts.entries()) {
    if (item.status !== "running") continue;
    try {
      const data = await api(`/api/jobs/${id}`);
      item._missCount = 0;
      Object.assign(item, data);
      renderDock();
      if (data.status === "done") {
        if (item.onDone) item.onDone(data.result);
        setTimeout(() => { state.toasts.delete(id); renderDock(); }, 2400);
      } else if (data.status === "error") {
        setTimeout(() => { state.toasts.delete(id); renderDock(); }, 8000);
      }
    } catch (err) {
      item._missCount = (item._missCount || 0) + 1;
      const isGone = /not found|404/i.test(String(err && err.message || ""));
      if (isGone || item._missCount >= 4) {
        item.status = "error";
        item.message = isGone
          ? "Job lost — the server restarted while rendering. Please retry."
          : "Lost connection to render server. Check your network and retry.";
        renderDock();
        setTimeout(() => { state.toasts.delete(id); renderDock(); }, 9000);
      }
    }
  }
}, 800);

function buildApiHeaders(extra = {}) {
  const headers = new Headers(extra || {});
  const params = new URLSearchParams(location.search);
  const urlKey = params.get("key");
  if (urlKey) {
    localStorage.setItem("cf_api_key", urlKey.trim());
    params.delete("key");
    const cleanUrl = location.pathname + (params.toString() ? `?${params.toString()}` : "") + location.hash;
    history.replaceState(null, "", cleanUrl);
  }
  let wsId = localStorage.getItem("cf_ws");
  if (!wsId) {
    wsId = "ws_" + Math.random().toString(36).slice(2, 10);
    localStorage.setItem("cf_ws", wsId);
  }
  if (!headers.has("X-Workspace")) headers.set("X-Workspace", wsId);
  const storedKey = localStorage.getItem("cf_api_key");
  if (storedKey && !headers.has("X-API-Key")) headers.set("X-API-Key", storedKey);
  const byok = loadByokConfig();
  headers.set("X-Render-Mode", byok.mode);
  if (byok.videoProvider) headers.set("X-Video-Provider", byok.videoProvider);
  if (byok.videoModel) headers.set("X-Video-Model", byok.videoModel);
  if (byok.cinemaStyle) headers.set("X-Cinema-Style", byok.cinemaStyle);
  if (byok.cinemaCamera) headers.set("X-Cinema-Camera", byok.cinemaCamera);
  if (byok.cinemaLens) headers.set("X-Cinema-Lens", byok.cinemaLens);
  if (byok.cinemaTransition) headers.set("X-Cinema-Transition", byok.cinemaTransition);
  const keyHeaders = {
    fal: "X-Fal-Key",
    runway: "X-Runway-Key",
    replicate: "X-Replicate-Key",
    openai: "X-OpenAI-Key",
    gemini: "X-Gemini-Key",
    groq: "X-Groq-Key",
    pollinations: "X-Pollinations-Key",
  };
  for (const [k, hName] of Object.entries(keyHeaders)) {
    const val = (byok.keys && byok.keys[k] || "").trim();
    if (val) headers.set(hName, val);
  }
  return headers;
}

async function api(url, opts = {}) {
  const headers = buildApiHeaders(opts.headers);
  const target = apiUrl(url);
  const res = await fetch(target, { ...opts, headers });
  if (res.status === 401) {
    if (!state._authPrompt) {
      state._authPrompt = Promise.resolve().then(() => {
        const entered = window.prompt("Enter CreatorForge Studio Access Key:") || "";
        if (entered.trim()) localStorage.setItem("cf_api_key", entered.trim());
        else localStorage.removeItem("cf_api_key");
        return entered.trim();
      }).finally(() => { state._authPrompt = null; });
    }
    const keyVal = await state._authPrompt;
    if (keyVal) {
      headers.set("X-API-Key", keyVal);
      const retry = await fetch(target, { ...opts, headers });
      const retryData = await retry.json().catch(() => ({}));
      if (retry.status === 401) localStorage.removeItem("cf_api_key");
      if (!retry.ok) throw new Error(retryData.detail || `Request failed (${retry.status})`);
      return retryData;
    }
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.detail || `Request failed (${res.status})`);
  return data;
}

function uploadWithProgress(file, ids) {
  return new Promise((resolve, reject) => {
    const bar = $(ids.bar);
    const lbl = $(ids.lbl);
    const pctEl = $(ids.pct);
    const fill = $(ids.fill);
    if (bar) bar.hidden = false;
    if (lbl) lbl.textContent = `Uploading ${file.name} (${(file.size / 1048576).toFixed(1)} MB)...`;
    if (pctEl) pctEl.textContent = "0%";
    if (fill) fill.style.width = "0%";

    const xhr = new XMLHttpRequest();
    xhr.open("POST", apiUrl("/api/clipper/upload"));
    const headers = buildApiHeaders();
    headers.forEach((v, k) => xhr.setRequestHeader(k, v));

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable) {
        const p = Math.round((ev.loaded / ev.total) * 100);
        if (pctEl) pctEl.textContent = `${p}%`;
        if (fill) fill.style.width = `${p}%`;
        if (lbl) {
          lbl.textContent = p >= 100
            ? `Processing ${file.name} (optimizing MP4)...`
            : `Uploading ${(ev.loaded / 1048576).toFixed(1)} / ${(ev.total / 1048576).toFixed(1)} MB`;
        }
      }
    };
    xhr.onload = () => {
      if (bar) setTimeout(() => { bar.hidden = true; }, 600);
      let data = {};
      try { data = JSON.parse(xhr.responseText || "{}"); } catch (_) {}
      if (xhr.status >= 200 && xhr.status < 300) resolve(data);
      else reject(new Error(data.detail || `Upload failed (HTTP ${xhr.status})`));
    };
    xhr.onerror = () => {
      if (bar) bar.hidden = true;
      reject(new Error("Network error during upload. Check your connection and retry."));
    };
    const fd = new FormData();
    fd.append("file", file);
    xhr.send(fd);
  });
}

// ---- Drag & Drop Helper ----
function bindDropZone(zoneEl, onFile) {
  ["dragenter", "dragover"].forEach((ev) => {
    zoneEl.addEventListener(ev, (e) => { e.preventDefault(); zoneEl.classList.add("dragover"); });
  });
  ["dragleave", "drop"].forEach((ev) => {
    zoneEl.addEventListener(ev, (e) => { e.preventDefault(); zoneEl.classList.remove("dragover"); });
  });
  zoneEl.addEventListener("drop", (e) => {
    const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (file) onFile(file);
  });
}

const PLAY_ICO = '<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M7 5l12 7-12 7V5z"/></svg>Play';
const PAUSE_ICO = '<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>Pause';

// ---- Navigation ----
function switchTab(name) {
  if (name !== "animate" && state.animPlaying) {
    state.animPlaying = false;
    $("btnAnimPlay").innerHTML = PLAY_ICO;
    if (state.animRaf) cancelAnimationFrame(state.animRaf);
    try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch (_) {}
  }
  document.querySelectorAll(".nav-item").forEach((b) => b.classList.toggle("active", b.dataset.tab === name));
  document.querySelectorAll(".panel").forEach((p) => p.classList.toggle("active", p.id === `tab-${name}`));
  if (name === "library" || name === "captions" || name === "publish" || name === "clipper") refreshLibrary();
  if (name === "publish") refreshAccounts();
}
document.querySelectorAll(".nav-item").forEach((b) => b.addEventListener("click", () => switchTab(b.dataset.tab)));

// ---- Init ----
const BYOK_KEY = "cf_byok_v1";
const BYOK_FIELDS = ["fal", "runway", "replicate", "openai", "gemini", "groq", "pollinations"];

function loadByokConfig() {
  try {
    const parsed = JSON.parse(localStorage.getItem(BYOK_KEY) || "{}");
    return {
      mode: parsed.mode === "byok" ? "byok" : "local",
      videoProvider: parsed.videoProvider || "auto",
      videoModel: parsed.videoModel || "fal_kling_25_turbo",
      cinemaStyle: parsed.cinemaStyle || "cinematic_35mm",
      cinemaCamera: parsed.cinemaCamera || "auto",
      cinemaLens: parsed.cinemaLens || "auto",
      cinemaTransition: parsed.cinemaTransition || "fade",
      keys: parsed.keys || {},
    };
  } catch (_) {
    return { mode: "local", videoProvider: "auto", videoModel: "fal_kling_25_turbo", cinemaStyle: "cinematic_35mm", cinemaCamera: "auto", cinemaLens: "auto", cinemaTransition: "fade", keys: {} };
  }
}

function saveByokConfig(cfg) {
  localStorage.setItem(BYOK_KEY, JSON.stringify(cfg));
  syncByokUI();
}

function activeVideoProviderLabel(cfg) {
  const names = {
    fal: "fal.ai Kling",
    runway: "Runway Gen-4",
    replicate: "Replicate Video-01",
    openai_image: "OpenAI Cinema",
    pollinations: "Pollinations Flux",
  };
  if (cfg.videoProvider && cfg.videoProvider !== "auto") return names[cfg.videoProvider] || cfg.videoProvider;
  for (const [p, k] of [["fal", "fal"], ["runway", "runway"], ["replicate", "replicate"], ["openai_image", "openai"], ["pollinations", "pollinations"]]) {
    if ((cfg.keys[k] || "").trim()) return names[p];
  }
  return "No Key Configured";
}

function syncByokUI() {
  const cfg = loadByokConfig();
  const isByok = cfg.mode === "byok";
  document.querySelectorAll("#globalModeToggle button").forEach((b) => {
    b.classList.toggle("active", b.dataset.engineMode === cfg.mode);
  });
  const badge = $("animModeBadge");
  const banner = $("animEngineBanner");
  const bannerText = $("animEngineBannerText");
  const cardTitle = $("animEngineCardTitle");
  const cardDesc = $("animEngineCardDesc");
  const prov = activeVideoProviderLabel(cfg);
  if (badge) {
    badge.className = isByok ? "badge badge-violet" : "badge";
    badge.textContent = isByok ? `BYOK Cinema · ${prov}` : "Local Free · No Key";
  }
  if (banner) banner.classList.toggle("byok", isByok);
  if (bannerText) {
    bannerText.innerHTML = isByok
      ? `<strong>BYOK Cloud AI Mode (${escHtml(prov)}):</strong> Renders scenes with your private API key plus studio voiceover, SFX &amp; word captions. Keys never leave your browser except per-request.`
      : `<strong>Local Free Mode:</strong> Renders 3D physics stickman explainers with Edge TTS, Whisper captions &amp; SFX directly on your machine.`;
  }
  if (cardTitle && cardDesc) {
    if (isByok) {
      cardTitle.textContent = `Auto + BYOK (${prov})`;
      cardDesc.textContent = "Diffusion-grade video & cinema scenes via your private fal.ai, Runway, Replicate, OpenAI, or Pollinations key.";
    } else {
      cardTitle.textContent = "Auto (Smart Context AI)";
      cardDesc.textContent = "Automatically picks real literal scene visuals for countries/history/science or 3D stickman for cartoon physics.";
    }
  }
  const cc = $("byokCinemaControls");
  if (cc) cc.hidden = !isByok;
  if ($("animCinemaModel") && cfg.videoModel) {
    const hasOpt = Array.from($("animCinemaModel").options).some((o) => o.value === cfg.videoModel);
    if (hasOpt) $("animCinemaModel").value = cfg.videoModel;
  }
  if ($("animCinemaStyle")) $("animCinemaStyle").value = cfg.cinemaStyle || "cinematic_35mm";
  if ($("animCinemaCamera")) $("animCinemaCamera").value = cfg.cinemaCamera || "auto";
  if ($("animCinemaLens")) $("animCinemaLens").value = cfg.cinemaLens || "auto";
  if ($("animCinemaTransition")) $("animCinemaTransition").value = cfg.cinemaTransition || "fade";
  updateByokEstimate();
  if (state.storyboard) renderStoryboardUI();
}

function updateByokEstimate() {
  const est = $("animByokEstimate");
  if (!est) return;
  const cfg = loadByokConfig();
  const sel = $("animCinemaModel");
  const opt = sel && sel.selectedOptions ? sel.selectedOptions[0] : null;
  const rate = opt ? parseFloat(opt.dataset.rate || "0.10") : 0.10;
  const modelName = opt ? opt.textContent.split("·")[0].split("(")[0].trim() : activeVideoProviderLabel(cfg);
  const n = state.storyboard && state.storyboard.scenes ? state.storyboard.scenes.length : Math.max(4, Math.round(parseInt($("animTargetSec")?.value || "35", 10) / 5));
  const estSec = n * 5;
  const estUsd = (estSec * rate).toFixed(2);
  const modeTag = state.animRefImageUrl ? " · I2V" : " · T2V";
  const hasAnyKey = activeVideoProviderLabel(cfg) !== "No Key Configured";
  est.textContent = `${n} scenes (~${estSec}s) · ~$${estUsd} on ${modelName}${modeTag}${hasAnyKey ? "" : " (Add Key)"}`;
}

function openByokModal() {
  const cfg = loadByokConfig();
  $("byokRenderMode").value = cfg.mode;
  $("byokVideoProvider").value = cfg.videoProvider;
  $("byokVideoModel").value = cfg.videoModel;
  BYOK_FIELDS.forEach((p) => {
    const inp = $(`key_${p}`);
    if (inp) inp.value = (cfg.keys && cfg.keys[p]) || "";
    const st = $(`status_${p}`);
    if (st) { st.textContent = ""; st.className = "key-status"; }
  });
  $("byokModal").hidden = false;
}

function wireByokControls() {
  document.querySelectorAll("#globalModeToggle button").forEach((b) => {
    b.addEventListener("click", () => {
      const cfg = loadByokConfig();
      cfg.mode = b.dataset.engineMode === "byok" ? "byok" : "local";
      saveByokConfig(cfg);
      if (cfg.mode === "byok" && activeVideoProviderLabel(cfg) === "No Key Configured") {
        openByokModal();
      } else {
        notify(cfg.mode === "byok" ? `Switched to BYOK Cloud AI (${activeVideoProviderLabel(cfg)})` : "Switched to Local Free Mode");
      }
    });
  });
  if ($("btnOpenByokModal")) $("btnOpenByokModal").onclick = openByokModal;
  if ($("btnBannerKeys")) $("btnBannerKeys").onclick = openByokModal;
  if ($("btnCloseByokModal")) $("btnCloseByokModal").onclick = () => { $("byokModal").hidden = true; };
  if ($("byokModal")) {
    $("byokModal").addEventListener("click", (e) => {
      if (e.target.id === "byokModal") $("byokModal").hidden = true;
    });
  }
  if ($("btnSaveByok")) {
    $("btnSaveByok").onclick = () => {
      const prev = loadByokConfig();
      const keys = {};
      BYOK_FIELDS.forEach((p) => { keys[p] = ($(`key_${p}`)?.value || "").trim(); });
      saveByokConfig({
        ...prev,
        mode: $("byokRenderMode").value === "byok" ? "byok" : "local",
        videoProvider: $("byokVideoProvider").value || "auto",
        videoModel: ($("byokVideoModel").value || "").trim(),
        keys,
      });
      $("byokModal").hidden = true;
      notify("Private API settings saved in browser only.");
    };
  }
  ["animCinemaModel", "animCinemaStyle", "animCinemaLens", "animCinemaCamera", "animCinemaTransition"].forEach((id) => {
    const el = $(id);
    if (!el) return;
    el.addEventListener("change", () => {
      const cfg = loadByokConfig();
      if (id === "animCinemaModel") {
        cfg.videoModel = el.value;
        const opt = el.selectedOptions && el.selectedOptions[0];
        if (opt && opt.dataset.provider) cfg.videoProvider = opt.dataset.provider;
      }
      if (id === "animCinemaStyle") cfg.cinemaStyle = el.value;
      if (id === "animCinemaLens") cfg.cinemaLens = el.value;
      if (id === "animCinemaCamera") cfg.cinemaCamera = el.value;
      if (id === "animCinemaTransition") cfg.cinemaTransition = el.value;
      saveByokConfig(cfg);
    });
  });
  if ($("animTargetSec")) $("animTargetSec").addEventListener("input", updateByokEstimate);
  if ($("animRefImageInput")) {
    $("animRefImageInput").onchange = async (e) => {
      const f = e.target.files[0];
      e.target.value = "";
      if (!f) return;
      try {
        notify(`Uploading reference image ${f.name}...`, "ok", 2200);
        const meta = await uploadWithProgress(f, {
          bar: "animUploadBar", lbl: "animUploadLbl", pct: "animUploadPct", fill: "animUploadFill",
        });
        state.animRefImageUrl = meta.url;
        if ($("animRefThumb")) { $("animRefThumb").src = mediaUrl(meta.url); $("animRefThumb").hidden = false; }
        if ($("btnClearRefImage")) $("btnClearRefImage").hidden = false;
        if ($("animRefBtnLbl")) $("animRefBtnLbl").textContent = f.name.slice(0, 18);
        updateByokEstimate();
        notify(`Locked reference image (${f.name}) for Image-to-Video consistency!`);
      } catch (err) { notify(err.message, "err", 6500); }
    };
  }
  if ($("btnClearRefImage")) {
    $("btnClearRefImage").onclick = () => {
      state.animRefImageUrl = null;
      if ($("animRefThumb")) { $("animRefThumb").hidden = true; $("animRefThumb").src = ""; }
      $("btnClearRefImage").hidden = true;
      if ($("animRefBtnLbl")) $("animRefBtnLbl").textContent = "Upload Ref Image (I2V)";
      updateByokEstimate();
    };
  }
  if ($("btnClearByok")) {
    $("btnClearByok").onclick = () => {
      saveByokConfig({ mode: "local", videoProvider: "auto", videoModel: "", keys: {} });
      BYOK_FIELDS.forEach((p) => {
        if ($(`key_${p}`)) $(`key_${p}`).value = "";
        if ($(`status_${p}`)) { $(`status_${p}`).textContent = ""; $(`status_${p}`).className = "key-status"; }
      });
      notify("Cleared all private API keys from browser.");
    };
  }
  document.querySelectorAll(".byok-test").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const prov = btn.dataset.provider;
      const key = ($(`key_${prov}`)?.value || "").trim();
      const st = $(`status_${prov}`);
      if (st) { st.textContent = "Testing..."; st.className = "key-status"; }
      btn.disabled = true;
      try {
        const res = await api("/api/settings/test-key", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ provider: prov, api_key: key }),
        });
        if (st) {
          st.textContent = res.message || (res.ok ? "Verified" : "Rejected");
          st.className = "key-status " + (res.ok ? "ok" : "err");
        }
      } catch (err) {
        if (st) { st.textContent = err.message; st.className = "key-status err"; }
      } finally {
        btn.disabled = false;
      }
    });
  });
}

async function init() {
  wireByokControls();
  try {
    const sp = new URLSearchParams(location.search);
    const utm = sp.get("utm_source");
    if (utm) localStorage.setItem("cf_utm_source", utm);
    if (sp.get("mode") === "byok") {
      const cfg = loadByokConfig();
      cfg.mode = "byok";
      saveByokConfig(cfg);
      if (activeVideoProviderLabel(cfg) === "No Key Configured") openByokModal();
    } else {
      syncByokUI();
    }
    const reqTab = sp.get("tab");
    if (reqTab && document.getElementById(`tab-${reqTab}`)) switchTab(reqTab);
    const reqStyle = sp.get("style");
    if (reqStyle && typeof setAnimStyle === "function") setAnimStyle(reqStyle);
    const reqPrompt = sp.get("prompt");
    if (reqPrompt && $("animPrompt")) $("animPrompt").value = reqPrompt;
  } catch (_) {}
  try {
    const h = await api("/api/health");
    $("dotFfmpeg").classList.toggle("off", !h.ffmpeg);
    $("dotBrowser").classList.toggle("off", !h.browser);
    $("dotOpencode").classList.toggle("off", !h.opencode);
    $("dotOllama").classList.toggle("off", !h.ollama);
    const engSel = $("animScriptEngine");
    if (engSel) {
      for (const opt of engSel.options) {
        if (opt.value === "opencode" && !h.opencode) {
          opt.disabled = true;
          opt.textContent = "OpenCode AI (Unavailable)";
        } else if (opt.value === "ollama" && !h.ollama) {
          opt.disabled = true;
          opt.textContent = "Ollama Local (Offline)";
        }
      }
    }
    if ($("saasQueueRow")) {
      const busy = (h.active_jobs || 0) + (h.queued_jobs || 0);
      $("saasQueueRow").textContent = `Queue: ${busy} / ${h.max_workers || 2} workers` + (h.auth_enabled ? " • 🔒" : "");
    }
    if ($("saasWorkspaceRow")) {
      const wsCur = localStorage.getItem("cf_ws") || "default";
      $("saasWorkspaceRow").textContent = `WS: ${wsCur} ✎`;
      $("saasWorkspaceRow").onclick = async () => {
        const nextWs = window.prompt("Switch isolated SaaS Workspace ID:", localStorage.getItem("cf_ws") || "");
        if (nextWs !== null && nextWs.trim()) {
          localStorage.setItem("cf_ws", nextWs.trim().replace(/[^a-zA-Z0-9_-]/g, "") || "default");
        }
        if (h.auth_enabled) {
          const nextKey = window.prompt("Update Access Key (leave blank to keep current):", "");
          if (nextKey && nextKey.trim()) localStorage.setItem("cf_api_key", nextKey.trim());
        }
        $("saasWorkspaceRow").textContent = `WS: ${localStorage.getItem("cf_ws") || "default"} ✎`;
        await refreshLibrary();
        await refreshAccounts();
      };
    }

    const vData = await api("/api/anim/voices");
    $("animVoice").innerHTML = vData.voices.map((v) => `<option value="${v.id}">${v.label}</option>`).join("");
  } catch (err) {
    notify(err.message, "err");
  }
  await refreshLibrary();
  await refreshAccounts();
}

// ---- Library ----
function renderLibraryGrid() {
  const grid = $("libraryGrid");
  if (!grid) return;
  const all = state.library || [];
  const q = (state.libSearch || "").trim().toLowerCase();
  const items = all.filter((m) => {
    if (state.libFilter && state.libFilter !== "all" && m.folder !== state.libFilter) return false;
    if (q && !String(m.filename || "").toLowerCase().includes(q)) return false;
    return true;
  });
  if ($("libCountBadge")) {
    $("libCountBadge").textContent = `${items.length}${items.length !== all.length ? ` / ${all.length}` : ""} item${items.length === 1 ? "" : "s"}`;
  }
  if (!items.length) {
    grid.innerHTML = `<div class="card" style="grid-column:1/-1;"><div class="drop-empty"><div class="drop-icon"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"/></svg></div><strong>${all.length ? "No matching videos" : "Library is empty"}</strong><span>${all.length ? "Try clearing the search or choosing another filter." : "Fetch a video in Clipper or generate an animation to see your files here."}</span></div></div>`;
    return;
  }
  grid.innerHTML = "";
  for (const m of items) {
    const card = document.createElement("div");
    card.className = "lib-item";
    const qBadge = m.quality ? `<span class="badge badge-green">Q ${m.quality.score}</span>` : "";
    const srtBtn = m.srt_url ? `<a class="btn btn-sm" href="${mediaUrl(m.srt_url)}" download target="_blank" title="Download SRT captions">SRT</a>` : "";
    card.innerHTML = `
      <video src="${mediaUrl(m.url)}#t=0.6" controls preload="metadata" playsinline></video>
      <div class="lib-meta">
        <div style="font-weight:700; font-size:13px; word-break:break-all;">${escHtml(m.filename)}</div>
        <div style="font-size:12px; color:var(--muted); display:flex; flex-wrap:wrap; gap:6px; align-items:center;">
          <span>${m.width}×${m.height} • ${m.duration.toFixed(1)}s</span>
          <span class="badge">${escHtml(m.folder)}</span>
          ${qBadge}
        </div>
        <div class="flex-row" style="gap:6px;">
          <a class="btn btn-sm btn-primary" style="flex:1; text-decoration:none;" href="${mediaUrl(m.url)}" download="${escHtml(m.filename)}" target="_blank" title="Download MP4">⬇ MP4</a>
          ${srtBtn}
          <button class="btn btn-sm" data-act="clip" title="Send to Clipper">Clip</button>
          <button class="btn btn-sm" data-act="caption" title="Send to Captions">Captions</button>
          <button class="btn btn-sm btn-danger" data-act="del" title="Delete">✕</button>
        </div>
      </div>
    `;
    card.querySelector('[data-act="clip"]').onclick = () => { loadClipSource(m); switchTab("clipper"); };
    card.querySelector('[data-act="caption"]').onclick = () => { loadCapVideo(m.url); switchTab("captions"); };
    card.querySelector('[data-act="del"]').onclick = async () => {
      if (!window.confirm(`Delete "${m.filename}" from your workspace?`)) return;
      try {
        await api(`/api/library/${m.folder}/${encodeURIComponent(m.filename)}`, { method: "DELETE" });
        refreshLibrary();
      } catch (err) { notify(err.message, "err"); }
    };
    grid.appendChild(card);
  }
}

document.querySelectorAll("#libFilterPills .seg-pill").forEach((pill) => {
  pill.onclick = () => {
    document.querySelectorAll("#libFilterPills .seg-pill").forEach((p) => p.classList.remove("active"));
    pill.classList.add("active");
    state.libFilter = pill.dataset.folder || "all";
    renderLibraryGrid();
  };
});
if ($("libSearchInput")) {
  $("libSearchInput").addEventListener("input", (e) => {
    state.libSearch = e.target.value || "";
    renderLibraryGrid();
  });
}

async function refreshLibrary() {
  try {
    const items = await api("/api/library");
    state.library = items;

    const makeOpts = (placeholder) =>
      [`<option value="">${placeholder}</option>`]
        .concat(items.map((m) => `<option value="${m.url}">[${m.folder}] ${m.filename} (${m.duration.toFixed(1)}s)</option>`))
        .join("");

    const keep = [
      [$("clipLibPick"), "Load existing video from Library..."],
      [$("capLibrarySelect"), "Choose video from Library..."],
      [$("pubVideoSelect"), "Select a rendered video..."],
    ];
    for (const [sel, ph] of keep) {
      const prev = sel.value;
      sel.innerHTML = makeOpts(ph);
      if (prev) sel.value = prev;
    }

    renderLibraryGrid();
  } catch (err) {
    console.error(err);
  }
}

$("btnRefreshLibrary").onclick = refreshLibrary;
$("btnOpenFolder").onclick = async () => {
  try {
    const res = await api("/api/library/open-folder", { method: "POST" });
    if (res && res.headless) notify(`Server storage path: ${res.path}`, "ok", 3500);
  } catch (err) { notify(err.message, "err"); }
};

// ---- TAB 1: CLIPPER ----
function loadClipSource(meta) {
  state.clipSourceUrl = meta.url;
  state.clipWords = [];
  state.clipSuggestions = [];
  if ($("btnRenderTop3")) $("btnRenderTop3").hidden = true;
  const vp = $("clipPlayer");
  vp.src = mediaUrl(meta.url);
  vp.onerror = () => notify("Video preview could not load — try re-uploading as MP4.", "err");
  vp.hidden = false;
  $("clipEmptyState").style.display = "none";
  vp.load();
  state.clipSourceMetaText = `${meta.width}×${meta.height} • ${meta.duration.toFixed(1)}s`;
  $("clipSourceMeta").textContent = state.clipSourceMetaText;
  $("clipSourceMeta").className = "badge";
  if ($("btnClipBackSource")) $("btnClipBackSource").hidden = true;
  $("clipStart").value = "0";
  $("clipEnd").value = Math.min(35, meta.duration || 30).toFixed(1);
  updateClipTrimUI();
  renderClipWaveform(mediaUrl(meta.url), meta.size_bytes || 0);
}

async function renderClipWaveform(url, sizeBytes) {
  const cv = $("clipWaveCanvas");
  if (!cv) return;
  const rect = cv.parentElement.getBoundingClientRect();
  const cw = Math.max(240, Math.round(rect.width || 480));
  const ch = Math.max(30, Math.round(rect.height || 38));
  cv.width = cw;
  cv.height = ch;
  const ctx = cv.getContext("2d");
  ctx.clearRect(0, 0, cw, ch);
  // Subtle baseline guide
  ctx.fillStyle = "rgba(255,255,255,0.08)";
  ctx.fillRect(0, ch / 2 - 0.5, cw, 1);
  if (sizeBytes > 60 * 1024 * 1024) return;
  try {
    const resp = await fetch(url);
    if (!resp.ok) return;
    const buf = await resp.arrayBuffer();
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ac = new AudioCtx();
    const decoded = await ac.decodeAudioData(buf);
    const data = decoded.getChannelData(0);
    const bars = Math.min(180, Math.floor(cw / 3));
    const step = Math.max(1, Math.floor(data.length / bars));
    const peaks = [];
    let maxP = 0.01;
    for (let i = 0; i < bars; i++) {
      let peak = 0;
      const start = i * step;
      for (let j = 0; j < step; j += Math.max(1, Math.floor(step / 48))) {
        const v = Math.abs(data[start + j] || 0);
        if (v > peak) peak = v;
      }
      peaks.push(peak);
      if (peak > maxP) maxP = peak;
    }
    ctx.clearRect(0, 0, cw, ch);
    const bw = cw / bars;
    peaks.forEach((p, idx) => {
      const h = Math.max(2, (p / maxP) * (ch - 8));
      ctx.fillStyle = p / maxP < 0.14 ? "rgba(255,255,255,0.16)" : "rgba(215,255,62,0.72)";
      ctx.fillRect(idx * bw + 0.5, (ch - h) / 2, Math.max(1.2, bw - 1), h);
    });
    ac.close().catch(() => {});
  } catch (_) {}
}

async function uploadClipFile(file) {
  try {
    const meta = await uploadWithProgress(file, {
      bar: "clipUploadBar", lbl: "clipUploadLbl", pct: "clipUploadPct", fill: "clipUploadFill",
    });
    loadClipSource(meta);
    refreshLibrary();
    notify(`Loaded ${file.name} (${meta.duration.toFixed(1)}s)!`);
  } catch (err) { notify(err.message, "err", 7500); }
}

bindDropZone($("clipDropZone"), uploadClipFile);
$("clipFileInput").onchange = (e) => { if (e.target.files[0]) uploadClipFile(e.target.files[0]); };

$("clipLibPick").onchange = () => {
  const url = $("clipLibPick").value;
  const item = state.library.find((x) => x.url === url);
  if (item) loadClipSource(item);
};

async function fetchUrlVideo() {
  const url = $("clipUrlInput").value.trim();
  if (!url) return notify("Paste a YouTube or Instagram URL first.", "err");
  try {
    const { job_id } = await api("/api/clipper/download", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url }),
    });
    trackJob(job_id, (res) => { loadClipSource(res); refreshLibrary(); });
  } catch (err) { notify(err.message, "err"); }
}

const SAMPLE_REEL_URL = "https://creatorforge-studio.vercel.app/showcase/india_reel.mp4";
async function loadSampleInto(target) {
  try {
    notify("Loading sample 9:16 reel...", "ok", 3000);
    const { job_id } = await api("/api/clipper/download", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: SAMPLE_REEL_URL }),
    });
    trackJob(job_id, (res) => {
      if (target === "clipper") loadClipSource(res);
      else loadCapVideo(res.url);
      refreshLibrary();
      notify(target === "clipper" ? "Sample reel loaded — try Find Viral Moments or Render Short!" : "Sample reel loaded — click Extract Words!");
    });
  } catch (err) { notify(err.message, "err"); }
}
if ($("btnClipSample")) $("btnClipSample").onclick = () => loadSampleInto("clipper");
if ($("btnCapSample")) $("btnCapSample").onclick = () => loadSampleInto("captions");

$("btnDownloadUrl").onclick = fetchUrlVideo;
$("clipUrlInput").addEventListener("keydown", (e) => { if (e.key === "Enter") fetchUrlVideo(); });

function updateClipTrimUI() {
  const vp = $("clipPlayer");
  const dur = Math.max(0.5, vp.duration || parseFloat($("clipEnd").value || 30));
  const st = Math.max(0, Math.min(dur, parseFloat($("clipStart").value || 0)));
  const en = Math.max(st + 0.2, Math.min(dur, parseFloat($("clipEnd").value || dur)));
  const win = $("clipTrimWindow");
  const ph = $("clipTrimPlayhead");
  const durBadge = $("clipDurBadge");
  if (durBadge && state.clipSourceUrl) {
    const selDur = Math.max(0, en - st);
    durBadge.hidden = false;
    durBadge.textContent = `${selDur.toFixed(1)}s clip`;
    durBadge.className = (selDur >= 15 && selDur <= 60)
      ? "badge badge-violet"
      : (selDur > 60 ? "badge badge-warn" : "badge");
  }
  if (win) {
    win.style.left = `${(st / dur) * 100}%`;
    win.style.width = `${Math.max(1.5, ((en - st) / dur) * 100)}%`;
  }
  if (ph) ph.style.left = `${Math.min(100, ((vp.currentTime || 0) / dur) * 100)}%`;

  // Update live crop safe-frame guide on landscape video when targeting 9:16, 4:5, or 1:1
  const guide = $("clipCropGuide");
  const glbl = $("clipCropGuideLbl");
  if (guide && vp.videoWidth > 0 && vp.videoHeight > 0 && !vp.hidden) {
    const vAr = vp.videoWidth / vp.videoHeight;
    const isVert = state.clipAspect.startsWith("9:16") && state.clipAspect !== "9:16_blur";
    const isFourFive = state.clipAspect === "4:5";
    const isSq = state.clipAspect === "1:1";
    const targetAr = isVert ? (9 / 16) : (isFourFive ? (4 / 5) : (isSq ? 1 : vAr));
    if ((isVert || isFourFive || isSq) && vAr > targetAr * 1.12) {
      const r = vp.getBoundingClientRect();
      const stageR = $("clipDropZone").getBoundingClientRect();
      const renderedW = Math.min(r.width, r.height * vAr);
      const cropW = renderedW * (targetAr / vAr);
      guide.style.width = `${Math.max(40, cropW)}px`;
      guide.style.height = `${r.height}px`;
      guide.style.top = `${r.top - stageR.top}px`;
      guide.style.bottom = "auto";
      guide.hidden = false;
      if (glbl) glbl.textContent = isVert ? "9:16 CROP" : (isFourFive ? "4:5 CROP" : "1:1 CROP");
    } else {
      guide.hidden = true;
    }
  } else if (guide) {
    guide.hidden = true;
  }
}

$("btnSetStart").onclick = () => { $("clipStart").value = ($("clipPlayer").currentTime || 0).toFixed(1); updateClipTrimUI(); };
$("btnSetEnd").onclick = () => { $("clipEnd").value = ($("clipPlayer").currentTime || 1).toFixed(1); updateClipTrimUI(); };
["clipStart", "clipEnd"].forEach((id) => $(id).addEventListener("input", updateClipTrimUI));
$("clipPlayer").addEventListener("timeupdate", () => {
  updateClipTrimUI();
  if (state._loopTrim) {
    const en = parseFloat($("clipEnd").value || 30);
    if ($("clipPlayer").currentTime >= en) {
      $("clipPlayer").pause();
      state._loopTrim = false;
    }
  }
});
$("clipPlayer").addEventListener("loadedmetadata", updateClipTrimUI);
window.addEventListener("resize", updateClipTrimUI);
if ($("clipTrimTrack")) {
  $("clipTrimTrack").onclick = (e) => {
    const vp = $("clipPlayer");
    if (!vp.duration) return;
    const r = $("clipTrimTrack").getBoundingClientRect();
    const frac = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    vp.currentTime = frac * vp.duration;
    updateClipTrimUI();
  };
}
if ($("btnPreviewTrim")) {
  $("btnPreviewTrim").onclick = () => {
    const vp = $("clipPlayer");
    if (!state.clipSourceUrl) return notify("Load or drop a video first.", "err");
    vp.currentTime = Math.max(0, parseFloat($("clipStart").value || 0));
    state._loopTrim = true;
    vp.play().catch(() => {});
  };
}

$("clipAspectPills").querySelectorAll(".seg-pill").forEach((pill) => {
  pill.onclick = () => {
    $("clipAspectPills").querySelectorAll(".seg-pill").forEach((p) => p.classList.remove("active"));
    pill.classList.add("active");
    state.clipAspect = pill.dataset.val;
    updateClipTrimUI();
  };
});

$("btnAnalyzeClip").onclick = async () => {
  if (!state.clipSourceUrl) return notify("Load or drop a video first.", "err");
  try {
    const { job_id } = await api("/api/clipper/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ media_url: state.clipSourceUrl }),
    });
    trackJob(job_id, (res) => {
      state.clipWords = (res.transcript && res.transcript.words) || [];
      const list = $("clipSuggestions");
      const suggs = res.suggestions || [];
      state.clipSuggestions = suggs;
      if ($("btnRenderTop3")) $("btnRenderTop3").hidden = suggs.length < 2;
      $("clipSuggestCount").textContent = `${suggs.length} found`;
      list.innerHTML = "";
      if (!suggs.length) {
        list.innerHTML = `<div class="drop-empty"><span>No spoken segments detected. Use manual Start/End trim controls.</span></div>`;
        return;
      }
      for (const s of suggs) {
        const div = document.createElement("div");
        div.className = "highlight-card";
        div.innerHTML = `
          <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
            <b>${s.start}s – ${s.end}s (${s.duration}s)</b>
            <div class="flex-row" style="gap:6px;">
              <span class="badge badge-gold">Score ${s.score}</span>
              <button class="btn btn-sm btn-accent" data-act="quick-clip" title="Trim & render this highlight">Clip</button>
            </div>
          </div>
          <div class="score-bar"><i style="width:${Math.min(100, Math.max(20, s.score))}%;"></i></div>
          <div style="font-size:12px; color:var(--accent);">${escHtml(s.reason)}</div>
          <div style="font-size:12.5px; color:var(--muted);">"${escHtml(s.preview_text)}"</div>
        `;
        div.onclick = () => {
          $("clipStart").value = s.start;
          $("clipEnd").value = s.end;
          $("clipPlayer").currentTime = s.start;
          state._loopTrim = true;
          updateClipTrimUI();
          $("clipPlayer").play().catch(() => { });
        };
        div.querySelector('[data-act="quick-clip"]').onclick = (ev) => {
          ev.stopPropagation();
          $("clipStart").value = s.start;
          $("clipEnd").value = s.end;
          $("btnRenderClip").click();
        };
        list.appendChild(div);
      }
    });
  } catch (err) { notify(err.message, "err"); }
};

async function renderOneClip(start, end, titleHint = "short_clip") {
  const preset = $("clipCaptionPreset").value;
  const { job_id } = await api("/api/clipper/render", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      media_url: state.clipSourceUrl,
      start,
      end,
      aspect: state.clipAspect,
      add_captions: preset !== "none",
      caption_preset: preset === "none" ? "volt_cinema" : preset,
      custom_words: state.clipWords.length ? state.clipWords : null,
      title: titleHint,
      speed: parseFloat($("clipSpeed") ? $("clipSpeed").value : "1") || 1.0,
      hook_zoom: !!($("clipHookZoom") && $("clipHookZoom").checked),
      enhance_audio: !($("clipEnhanceAudio") && !$("clipEnhanceAudio").checked),
    }),
  });
  trackJob(job_id, (res) => {
    const vp = $("clipPlayer");
    vp.src = mediaUrl(res.url);
    vp.hidden = false;
    $("clipSourceMeta").textContent = `Rendered: ${res.width}×${res.height} • ${res.duration.toFixed(1)}s`;
    $("clipSourceMeta").className = "badge badge-green";
    if ($("btnClipBackSource")) $("btnClipBackSource").hidden = false;
    refreshLibrary();
    const q = res.quality ? ` • Quality ${res.quality.score}/100` : "";
    const links = [{ label: "⬇ Download MP4", href: res.url, name: res.filename }];
    if (res.srt_url) links.push({ label: "SRT", href: res.srt_url, name: "" });
    notify(`Rendered clip: ${res.filename}${q}`, "ok", 14000, links);
  });
}

if ($("btnClipBackSource")) {
  $("btnClipBackSource").onclick = () => {
    if (!state.clipSourceUrl) return;
    const vp = $("clipPlayer");
    vp.src = mediaUrl(state.clipSourceUrl);
    vp.load();
    $("clipSourceMeta").textContent = state.clipSourceMetaText || "Source video";
    $("clipSourceMeta").className = "badge";
    $("btnClipBackSource").hidden = true;
    updateClipTrimUI();
  };
}

$("btnRenderClip").onclick = async () => {
  if (!state.clipSourceUrl) return notify("Load or drop a video first.", "err");
  try {
    await renderOneClip(parseFloat($("clipStart").value || 0), parseFloat($("clipEnd").value || 30), "short_clip");
  } catch (err) { notify(err.message, "err"); }
};

if ($("btnJumpCut")) {
  $("btnJumpCut").onclick = async () => {
    if (!state.clipSourceUrl) return notify("Load or drop a video first.", "err");
    try {
      const { job_id } = await api("/api/clipper/jumpcut", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ media_url: state.clipSourceUrl, noise_db: -35, min_silence: 0.45 }),
      });
      trackJob(job_id, (res) => {
        loadClipSource(res);
        refreshLibrary();
        notify(`Removed ${res.cuts_count} pauses (${res.removed_seconds}s saved)!`, "ok", 10000, [{ label: "⬇ Download MP4", href: res.url, name: res.filename }]);
      });
    } catch (err) { notify(err.message, "err", 7000); }
  };
}

if ($("btnRenderTop3")) {
  $("btnRenderTop3").onclick = async () => {
    if (!state.clipSourceUrl || !state.clipSuggestions.length) return;
    const top = [...state.clipSuggestions].sort((a, b) => b.score - a.score).slice(0, 3);
    notify(`Queueing Top ${top.length} viral clips...`, "ok", 3500);
    for (let i = 0; i < top.length; i++) {
      try {
        await renderOneClip(top[i].start, top[i].end, `viral_top${i + 1}`);
      } catch (err) { notify(err.message, "err"); }
    }
  };
}

// ---- TAB 2: CAPTIONS & SYNC (PRO STUDIO) ----
function loadCapVideo(url, isOutput = false) {
  if (!isOutput) state.capSourceUrl = url;
  state.capPreviewingOutput = isOutput;
  const vp = $("capPlayer");
  vp.src = mediaUrl(url);
  vp.onerror = () => notify("Video preview could not load — try uploading an MP4 file.", "err");
  vp.hidden = false;
  $("capEmptyState").style.display = "none";
  if (!isOutput && $("capLibrarySelect")) $("capLibrarySelect").value = url;
  if ($("capOutputBadge")) $("capOutputBadge").hidden = !isOutput;
  if ($("btnCapBackSource")) $("btnCapBackSource").hidden = !isOutput;
  updateCaptionPreview();
}

if ($("btnCapBackSource")) {
  $("btnCapBackSource").onclick = () => {
    if (state.capSourceUrl) loadCapVideo(state.capSourceUrl, false);
  };
}

function getActiveCaptionTokens(t) {
  if (!state.capWords.length) return { tokens: [], activeIdx: -1 };
  const off = parseFloat($("capSyncOffset") ? $("capSyncOffset").value : "0") || 0;
  const perChunk = parseInt($("capWordsChunk").value, 10) || 3;
  const adj = state.capWords
    .filter((w) => (w.word || "").trim())
    .map((w) => ({ word: w.word, start: w.start + off, end: w.end + off }));
  const chunks = [];
  let cur = [];
  for (const w of adj) {
    if (!cur.length) { cur.push(w); continue; }
    const prev = cur[cur.length - 1];
    if (/[.,!?;:]$/.test(prev.word) || (w.start - prev.end) > 0.24 || cur.length >= perChunk) {
      chunks.push(cur); cur = [w];
    } else cur.push(w);
  }
  if (cur.length) chunks.push(cur);

  for (const ch of chunks) {
    if (t >= ch[0].start && t <= ch[ch.length - 1].end + 0.15) {
      let ai = 0;
      for (let i = 0; i < ch.length; i++) if (t >= ch[i].start) ai = i;
      return { tokens: ch.map((x) => x.word), activeIdx: ai };
    }
  }
  return { tokens: [], activeIdx: -1 };
}

function updateCaptionPreview() {
  const prev = $("capLivePreview");
  const rawSize = parseInt($("capFontSize").value, 10);
  const size = Math.round(rawSize * 0.34);
  const upper = $("capUppercase").checked;
  const preset = $("capPreset").value;
  const animStyle = $("capAnimStyle") ? $("capAnimStyle").value : "pop";
  const yPct = $("capYPct") ? parseFloat($("capYPct").value) : 14;
  const off = $("capSyncOffset") ? parseFloat($("capSyncOffset").value) : 0;
  const hiColor = state.capHighlightHex || "#d7ff3e";

  $("capSizeVal").textContent = rawSize;
  if ($("capYVal")) $("capYVal").textContent = Math.round(yPct);
  if ($("capOffsetVal")) $("capOffsetVal").textContent = (off >= 0 ? "+" : "") + off.toFixed(2);
  const fontFam = $("capFontFamily") ? $("capFontFamily").value : (preset === "editorial_serif" ? "Georgia" : "Arial Black");
  prev.style.fontSize = `${size}px`;
  prev.style.fontFamily = `"${fontFam}", sans-serif`;
  prev.style.top = "auto";
  prev.style.bottom = `${yPct}%`;

  if (!state.capSourceUrl || state.capPreviewingOutput) {
    prev.classList.remove("visible");
    return;
  }
  prev.classList.add("visible");
  const { tokens, activeIdx } = getActiveCaptionTokens($("capPlayer").currentTime || 0);
  const list = tokens.length ? tokens : ["Direct", "Vertical", "Cinema"];
  const hi = tokens.length ? activeIdx : 1;
  prev.innerHTML = list.map((tok, i) => {
    const isAct = i === hi;
    const isPast = animStyle === "karaoke" && i < hi;
    const col = (isAct || isPast) ? hiColor : "#f6f3ec";
    const glow = (isAct && animStyle === "glow") ? `text-shadow:0 0 18px ${hiColor}, 0 3px 10px #000;` : "";
    const scl = (isAct && animStyle === "pop") ? "display:inline-block; transform:scale(1.12); margin:0 0.18em;" : "display:inline-block;";
    return `<span style="color:${col}; ${scl} ${glow} transition:transform 0.08s ease;">${escHtml(upper ? tok.toUpperCase() : tok)}</span>`;
  }).join("");

  // Highlight active word chip in Editable Transcript panel during playback
  const curT = ($("capPlayer").currentTime || 0) - off;
  const chips = $("capWordGrid") ? $("capWordGrid").querySelectorAll(".word-chip") : [];
  if (chips.length && state.capWords.length === chips.length) {
    let spIdx = -1;
    for (let i = 0; i < state.capWords.length; i++) {
      const w = state.capWords[i];
      if (curT >= w.start && curT <= w.end + 0.08) { spIdx = i; break; }
    }
    chips.forEach((el, i) => el.classList.toggle("speaking", i === spIdx));
    if (spIdx >= 0 && chips[spIdx] && $("capWordGrid")) {
      const box = $("capWordGrid");
      const chip = chips[spIdx];
      const top = chip.offsetTop - box.offsetTop;
      if (top < box.scrollTop || top + chip.offsetHeight > box.scrollTop + box.clientHeight) {
        box.scrollTop = Math.max(0, top - box.clientHeight * 0.35);
      }
    }
  }
}

// Drag live caption overlay vertically directly on video preview!
(function bindCaptionDrag() {
  const prev = $("capLivePreview");
  const zone = $("capDropZone");
  if (!prev || !zone) return;
  let dragging = false;
  prev.addEventListener("pointerdown", (e) => {
    dragging = true;
    prev.setPointerCapture(e.pointerId);
    e.preventDefault();
  });
  prev.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    const r = zone.getBoundingClientRect();
    const pct = Math.max(6, Math.min(82, ((r.bottom - e.clientY) / r.height) * 100));
    if ($("capYPct")) $("capYPct").value = Math.round(pct);
    updateCaptionPreview();
  });
  prev.addEventListener("pointerup", () => { dragging = false; });
})();
$("capPlayer").addEventListener("seeked", updateCaptionPreview);

["capPreset", "capFontFamily", "capAnimStyle", "capFontSize", "capYPct", "capSyncOffset", "capUppercase", "capWordsChunk"].forEach((id) => {
  if ($(id)) $(id).addEventListener("input", updateCaptionPreview);
});
if ($("capSafeToggle") && $("capSafeZone")) {
  $("capSafeToggle").addEventListener("change", () => {
    $("capSafeZone").hidden = !$("capSafeToggle").checked;
  });
}
if ($("capPreset")) {
  $("capPreset").addEventListener("change", () => {
    const presetDefaults = {
      volt_cinema: { hex: "#d7ff3e", anim: "pop", upper: true, size: 76 },
      hormozi: { hex: "#ffe500", anim: "pop", upper: true, size: 78 },
      rick: { hex: "#ffd400", anim: "pop", upper: true, size: 84 },
      rick_center: { hex: "#ffffff", anim: "pop", upper: false, size: 56 },
      editorial_serif: { hex: "#d7ff3e", anim: "fade", upper: false, size: 66 },
      zachd: { hex: "#ffaa55", anim: "pop", upper: false, size: 74 },
      neon: { hex: "#00f0ff", anim: "glow", upper: true, size: 76 },
      minimal: { hex: "#ffe500", anim: "static", upper: false, size: 64 },
    };
    const d = presetDefaults[$("capPreset").value];
    if (d) {
      state.capHighlightHex = d.hex;
      if ($("capColorPicker")) $("capColorPicker").value = d.hex;
      document.querySelectorAll(".swatch").forEach((s) => s.classList.toggle("active", s.dataset.hex === d.hex));
      if ($("capAnimStyle")) $("capAnimStyle").value = d.anim;
      $("capUppercase").checked = d.upper;
      $("capFontSize").value = d.size;
      updateCaptionPreview();
    }
  });
}
document.querySelectorAll(".swatch").forEach((sw) => {
  sw.onclick = () => {
    state.capHighlightHex = sw.dataset.hex;
    if ($("capColorPicker")) $("capColorPicker").value = sw.dataset.hex;
    document.querySelectorAll(".swatch").forEach((s) => s.classList.toggle("active", s === sw));
    updateCaptionPreview();
  };
});
if ($("capColorPicker")) {
  $("capColorPicker").addEventListener("input", (e) => {
    state.capHighlightHex = e.target.value;
    document.querySelectorAll(".swatch").forEach((s) => s.classList.remove("active"));
    updateCaptionPreview();
  });
}
$("capPlayer").addEventListener("timeupdate", updateCaptionPreview);

$("capLibrarySelect").onchange = () => { if ($("capLibrarySelect").value) loadCapVideo($("capLibrarySelect").value); };

async function uploadCapVideo(file) {
  try {
    const meta = await uploadWithProgress(file, {
      bar: "capUploadBar", lbl: "capUploadLbl", pct: "capUploadPct", fill: "capUploadFill",
    });
    loadCapVideo(meta.url);
    refreshLibrary();
    notify(`Loaded ${file.name} (${meta.duration.toFixed(1)}s) — click Extract Words!`);
  } catch (err) { notify(err.message, "err", 7500); }
}
bindDropZone($("capDropZone"), uploadCapVideo);
$("capVideoUpload").onchange = (e) => { if (e.target.files[0]) uploadCapVideo(e.target.files[0]); };

$("capAudioUpload").onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const meta = await uploadWithProgress(file, {
      bar: "capUploadBar", lbl: "capUploadLbl", pct: "capUploadPct", fill: "capUploadFill",
    });
    state.capAudioUrl = meta.url;
    $("capAudioStatus").textContent = `Voiceover: ${file.name}`;
    $("capAudioStatus").className = "badge badge-green";
    $("btnClearCapAudio").hidden = false;
    notify(`Attached voiceover: ${file.name}`);
  } catch (err) { notify(err.message, "err", 7500); }
};

$("btnClearCapAudio").onclick = () => {
  state.capAudioUrl = null;
  $("capAudioStatus").textContent = "Audio: Original video track";
  $("capAudioStatus").className = "badge";
  $("btnClearCapAudio").hidden = true;
};

const capUndoStack = [];
function pushCapUndo() {
  capUndoStack.push(JSON.parse(JSON.stringify(state.capWords || [])));
  if (capUndoStack.length > 20) capUndoStack.shift();
  if ($("btnUndoWords")) $("btnUndoWords").disabled = capUndoStack.length === 0;
}
if ($("btnUndoWords")) {
  $("btnUndoWords").onclick = () => {
    if (!capUndoStack.length) return;
    state.capWords = capUndoStack.pop();
    $("btnUndoWords").disabled = capUndoStack.length === 0;
    renderEditableWords();
    updateCaptionPreview();
    notify("Undid last transcript edit.");
  };
}
if ($("btnReplaceAllWords")) {
  $("btnReplaceAllWords").onclick = () => {
    const find = ($("capFindWord")?.value || "").trim();
    const rep = ($("capReplaceWord")?.value || "").trim();
    if (!find) return notify("Enter a word to find.", "err");
    if (!state.capWords.length) return notify("Extract words first.", "err");
    const esc = find.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(`^([^\\w]*)${esc}([^\\w]*)$`, "i");
    let count = 0;
    const next = state.capWords.map((w) => {
      const m = String(w.word || "").match(re);
      if (m) { count++; return { ...w, word: `${m[1]}${rep}${m[2]}` }; }
      return w;
    });
    if (!count) return notify(`No match found for "${find}".`, "err");
    pushCapUndo();
    state.capWords = next.filter((w) => w.word.trim());
    renderEditableWords();
    updateCaptionPreview();
    notify(`Replaced ${count} occurrence${count === 1 ? "" : "s"} of "${find}"!`);
  };
}

function renderEditableWords() {
  const grid = $("capWordGrid");
  $("capWordCount").textContent = `${state.capWords.length} words`;
  grid.innerHTML = "";
  if (!state.capWords.length) {
    grid.innerHTML = `<div class="drop-empty" style="width:100%; padding:36px 16px;"><strong>No words yet</strong><span>Click <b>Extract Words</b> to transcribe speech with Whisper.</span></div>`;
    return;
  }
  state.capWords.forEach((w, idx) => {
    const chip = document.createElement("div");
    chip.className = "word-chip";
    chip.innerHTML = `<input type="text" value="${escHtml(w.word)}" title="Edit word" /><small style="cursor:pointer;" title="Seek to ${w.start.toFixed(2)}s">${w.start.toFixed(2)}s</small><button type="button" class="word-del" title="Remove word">&times;</button>`;
    chip.querySelector("input").oninput = (ev) => { state.capWords[idx].word = ev.target.value; updateCaptionPreview(); };
    chip.querySelector("small").onclick = () => {
      const vp = $("capPlayer");
      if (state.capSourceUrl) {
        vp.currentTime = Math.max(0, w.start);
        vp.play().catch(() => { });
      }
    };
    chip.querySelector(".word-del").onclick = () => {
      pushCapUndo();
      state.capWords.splice(idx, 1);
      renderEditableWords();
      updateCaptionPreview();
    };
    grid.appendChild(chip);
  });
}

if ($("btnSmartClean")) {
  $("btnSmartClean").onclick = () => {
    if (!state.capWords.length) return notify("Extract words first.", "err");
    pushCapUndo();
    let capNext = true;
    state.capWords.forEach((w) => {
      let t = String(w.word || "").replace(/\s+/g, " ").trim();
      if (!t) return;
      if (capNext) { t = t.charAt(0).toUpperCase() + t.slice(1); capNext = false; }
      if (/[.!?]$/.test(t)) capNext = true;
      w.word = t;
    });
    renderEditableWords();
    updateCaptionPreview();
    notify("Auto-capitalized sentences & cleaned spacing!");
  };
}

if ($("btnStripFillers")) {
  $("btnStripFillers").onclick = () => {
    if (!state.capWords.length) return notify("Extract words first.", "err");
    const fillerRe = /^(um+|uh+|er+|ah+|hmm+|mhm+|uh-huh)[.,!?]*$/i;
    const before = state.capWords.length;
    const filtered = state.capWords.filter((w) => !fillerRe.test((w.word || "").trim()));
    const removed = before - filtered.length;
    if (removed > 0) { pushCapUndo(); state.capWords = filtered; }
    renderEditableWords();
    updateCaptionPreview();
    notify(removed > 0 ? `Removed ${removed} filler word${removed === 1 ? "" : "s"}!` : "No filler words found — transcript is clean!");
  };
}

function formatSrtTime(sec) {
  const ms = Math.max(0, Math.round(sec * 1000));
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const rem = ms % 1000;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")},${String(rem).padStart(3, "0")}`;
}

function buildSubtitleCues() {
  const off = parseFloat($("capSyncOffset") ? $("capSyncOffset").value : "0") || 0;
  const clean = (state.capWords || []).filter((w) => (w.word || "").trim());
  const cues = [];
  for (let i = 0; i < clean.length; i += 4) {
    const g = clean.slice(i, i + 4);
    cues.push({ start: Math.max(0, g[0].start + off), end: Math.max(0.08, g[g.length - 1].end + off), text: g.map((x) => x.word.trim()).join(" ") });
  }
  return cues;
}

function parseSrtToWords(srtText) {
  const blocks = String(srtText || "").replace(/\r\n/g, "\n").trim().split(/\n{2,}/);
  const toSec = (ts) => {
    const m = ts.trim().match(/(\d+):(\d+):(\d+)[,.](\d+)/);
    if (!m) return 0;
    return (+m[1]) * 3600 + (+m[2]) * 60 + (+m[3]) + (+m[4].padEnd(3, "0").slice(0, 3)) / 1000;
  };
  const out = [];
  for (const b of blocks) {
    const lines = b.split("\n").map((l) => l.trim()).filter(Boolean);
    const tsIdx = lines.findIndex((l) => l.includes("-->"));
    if (tsIdx === -1) continue;
    const [a, c] = lines[tsIdx].split("-->");
    const st = toSec(a);
    const en = Math.max(st + 0.15, toSec(c));
    const toks = lines.slice(tsIdx + 1).join(" ").replace(/<[^>]+>/g, "").trim().split(/\s+/).filter(Boolean);
    if (!toks.length) continue;
    const step = (en - st) / toks.length;
    toks.forEach((tok, idx) => {
      out.push({
        word: tok,
        start: Number((st + idx * step).toFixed(3)),
        end: Number((st + (idx + 1) * step).toFixed(3)),
      });
    });
  }
  return out;
}

if ($("capSrtUpload")) {
  $("capSrtUpload").onchange = async (e) => {
    const f = e.target.files[0];
    e.target.value = "";
    if (!f) return;
    try {
      const parsed = parseSrtToWords(await f.text());
      if (!parsed.length) return notify("Could not find valid caption cues in that .srt file.", "err");
      pushCapUndo();
      state.capWords = parsed;
      renderEditableWords();
      updateCaptionPreview();
      notify(`Imported ${parsed.length} timed words from ${f.name}!`);
    } catch (err) {
      notify(err.message || "Failed to read .srt file.", "err");
    }
  };
}

$("btnExportSrt").onclick = () => {
  const cues = buildSubtitleCues();
  if (!cues.length) return notify("Extract words first to export SRT.", "err");
  const srt = cues.map((c, i) => `${i + 1}\n${formatSrtTime(c.start)} --> ${formatSrtTime(c.end)}\n${c.text}\n`).join("\n");
  const blob = new Blob([srt], { type: "application/x-subrip" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "captions.srt";
  a.click();
  URL.revokeObjectURL(a.href);
  notify("Exported edited subtitles (captions.srt)!");
};

if ($("btnCopyCapText")) {
  $("btnCopyCapText").onclick = async () => {
    const text = (state.capWords || []).map((w) => (w.word || "").trim()).filter(Boolean).join(" ");
    if (!text) return notify("Extract words first.", "err");
    try { await navigator.clipboard.writeText(text); notify("Copied transcript to clipboard!"); }
    catch (_) { notify("Could not copy automatically."); }
  };
}

if ($("btnExportAss")) {
  $("btnExportAss").onclick = () => {
    const off = parseFloat($("capSyncOffset") ? $("capSyncOffset").value : "0") || 0;
    const clean = (state.capWords || [])
      .filter((w) => (w.word || "").trim())
      .map((w) => ({ word: w.word.trim(), start: Math.max(0, w.start + off), end: Math.max(0.08, w.end + off) }));
    if (!clean.length) return notify("Extract words first to export ASS.", "err");
    const font = $("capFontFamily") ? $("capFontFamily").value : "Arial Black";
    const size = parseInt($("capFontSize").value, 10) || 76;
    const upper = $("capUppercase").checked;
    const animStyle = $("capAnimStyle") ? $("capAnimStyle").value : "pop";
    const perChunk = Math.max(1, parseInt($("capWordsChunk")?.value || "3", 10));
    const yPct = parseFloat($("capYPct") ? $("capYPct").value : "14");
    const marginV = Math.round(1920 * (yPct / 100));
    const hex = (state.capHighlightHex || "#d7ff3e").replace("#", "");
    const assHi = hex.length === 6 ? `&H00${hex.slice(4,6)}${hex.slice(2,4)}${hex.slice(0,2)}`.toUpperCase() : "&H003EFFD7";
    const toAssTs = (t) => {
      const cs = Math.max(0, Math.round(t * 100));
      const h = Math.floor(cs / 360000);
      const m = Math.floor((cs % 360000) / 6000);
      const s = Math.floor((cs % 6000) / 100);
      const c = cs % 100;
      return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(c).padStart(2, "0")}`;
    };
    const escAss = (s) => String(s).replace(/\{/g, "(").replace(/\}/g, ")");
    const chunks = [];
    let cur = [];
    for (const w of clean) {
      if (!cur.length) { cur.push(w); continue; }
      const prev = cur[cur.length - 1];
      if (/[.,!?;:]$/.test(prev.word) || (w.start - prev.end) > 0.24 || cur.length >= perChunk) {
        chunks.push(cur); cur = [w];
      } else cur.push(w);
    }
    if (cur.length) chunks.push(cur);
    const lines = [];
    for (let ci = 0; ci < chunks.length; ci++) {
      const ch = chunks[ci];
      const nextSt = ci + 1 < chunks.length ? chunks[ci + 1][0].start : ch[ch.length - 1].end + 0.14;
      const chEnd = (nextSt - ch[ch.length - 1].end <= 0.25) ? nextSt : ch[ch.length - 1].end + 0.14;
      for (let wi = 0; wi < ch.length; wi++) {
        const st = ch[wi].start;
        const en = Math.max(st + 0.08, wi + 1 < ch.length ? ch[wi + 1].start : chEnd);
        const parts = ch.map((cw, j) => {
          const txt = escAss(upper ? cw.word.toUpperCase() : cw.word);
          if (j === wi) {
            let tag = `\\c${assHi}&`;
            if (animStyle === "pop") tag += "\\fscx106\\fscy106\\t(0,70,\\fscx120\\fscy120)";
            else if (animStyle === "glow") tag += "\\bord11\\blur2.2\\fscx108\\fscy108";
            else if (animStyle === "karaoke") tag += "\\fscx108\\fscy108";
            else if (animStyle === "fade") tag += "\\fad(85,40)";
            return `{${tag}}${txt}{\\r}`;
          }
          if (animStyle === "karaoke" && j < wi) return `{\\c${assHi}&}${txt}{\\r}`;
          return txt;
        });
        lines.push(`Dialogue: 0,${toAssTs(st)},${toAssTs(en)},Default,,0,0,0,,${parts.join(" ")}`);
      }
    }
    const header = `[Script Info]\nTitle: CreatorForge Animated Captions\nScriptType: v4.00+\nPlayResX: 1080\nPlayResY: 1920\nWrapStyle: 0\nScaledBorderAndShadow: yes\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: Default,${font},${size},&H00ECF3F6,${assHi},&H000B0A0A,&HB0000000,-1,0,0,0,100,100,1,0,1,8,3,2,50,50,${marginV},1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n`;
    const blob = new Blob([header + lines.join("\n") + "\n"], { type: "text/x-ssa" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "captions.ass";
    a.click();
    URL.revokeObjectURL(a.href);
    notify(`Exported animated ASS subtitles (${animStyle}, captions.ass)!`);
  };
}

if ($("btnExportVtt")) {
  $("btnExportVtt").onclick = () => {
    const cues = buildSubtitleCues();
    if (!cues.length) return notify("Extract words first to export VTT.", "err");
    const vtt = "WEBVTT\n\n" + cues.map((c) => `${formatSrtTime(c.start).replace(",", ".")} --> ${formatSrtTime(c.end).replace(",", ".")}\n${c.text}\n`).join("\n");
    const blob = new Blob([vtt], { type: "text/vtt" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "captions.vtt";
    a.click();
    URL.revokeObjectURL(a.href);
    notify("Exported WebVTT subtitles (captions.vtt)!");
  };
}

$("btnTranscribeCap").onclick = async () => {
  const target = state.capAudioUrl || state.capSourceUrl;
  if (!target) return notify("Select or drop a video first.", "err");
  try {
    const { job_id } = await api("/api/captions/transcribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ media_url: target }),
    });
    trackJob(job_id, (res) => {
      state.capWords = res.words || [];
      renderEditableWords();
      updateCaptionPreview();
      notify(`Extracted ${state.capWords.length} word timestamps!`);
    });
  } catch (err) { notify(err.message, "err"); }
};

$("btnRenderCap").onclick = async () => {
  if (!state.capSourceUrl) return notify("Select or drop a video first.", "err");
  try {
    const { job_id } = await api("/api/captions/render", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        media_url: state.capSourceUrl,
        voiceover_url: state.capAudioUrl,
        caption_preset: $("capPreset").value,
        caption_overrides: {
          font: $("capFontFamily") ? $("capFontFamily").value : undefined,
          font_size: parseInt($("capFontSize").value, 10),
          y_pct: parseFloat($("capYPct") ? $("capYPct").value : "14"),
          words_per_chunk: parseInt($("capWordsChunk").value, 10),
          uppercase: $("capUppercase").checked,
          anim_style: $("capAnimStyle") ? $("capAnimStyle").value : "pop",
          highlight_color_hex: state.capHighlightHex,
        },
        custom_words: state.capWords.length ? state.capWords : null,
        sync_offset: parseFloat($("capSyncOffset") ? $("capSyncOffset").value : "0") || 0,
        enhance_audio: !($("capEnhanceAudio") && !$("capEnhanceAudio").checked),
        title: "captioned",
      }),
    });
    trackJob(job_id, (res) => {
      loadCapVideo(res.url, true);
      refreshLibrary();
      const q = res.quality ? ` • Quality ${res.quality.score}/100` : "";
      const links = [{ label: "⬇ Download MP4", href: res.url, name: res.filename }];
      if (res.srt_url) links.push({ label: "SRT", href: res.srt_url, name: "" });
      notify(`Saved captioned video: ${res.filename}${q}`, "ok", 14000, links);
    });
  } catch (err) { notify(err.message, "err"); }
};

// ---- TAB 3: ANIMATION STUDIO ----
function setAnimStyle(style) {
  state.animStyle = style;
  $("animStyleCards").querySelectorAll(".style-card").forEach((c) => c.classList.toggle("active", c.dataset.style === style));
  if ($("animCaptionPreset")) {
    $("animCaptionPreset").value = style === "rick_2d" ? "rick_center" : (style === "zach_3d" ? "zachd" : "hormozi");
  }
}
$("animStyleCards").querySelectorAll(".style-card").forEach((c) => {
  c.onclick = () => setAnimStyle(c.dataset.style);
});

function updateAnimPreview(t) {
  player.renderAt(t);
  const sc = player.findSceneAt(t);
  $("animLiveSub").textContent = sc ? (sc.narration || "") : "";
  const cards = $("animSceneList").querySelectorAll(".scene-card");
  if (state.storyboard && cards.length) {
    const activeIdx = state.storyboard.scenes.indexOf(sc);
    cards.forEach((c, idx) => c.classList.toggle("active", idx === activeIdx));
  }
  const capEl = $("animCapPreview");
  const preset = $("animCaptionPreset") ? $("animCaptionPreset").value : "hormozi";
  if (!sc || preset === "none" || !sc.narration) {
    capEl.classList.remove("visible");
  } else {
    const words = sc.narration.trim().split(/\s+/);
    const localT = Math.max(0, t - sc.start);
    const dur = Math.max(0.2, (sc.end - sc.start) || sc.duration || 3);
    const wIdx = Math.min(words.length - 1, Math.floor((localT / dur) * words.length));
    const perChunk = preset === "rick_center" ? 2 : (preset === "editorial_serif" ? 4 : 3);
    const chunkStart = Math.floor(wIdx / perChunk) * perChunk;
    const chunk = words.slice(chunkStart, chunkStart + perChunk);
    const upper = preset === "hormozi" || preset === "rick" || preset === "neon" || preset === "volt_cinema";
    const hiColor = (preset === "volt_cinema" || preset === "editorial_serif")
      ? "#d7ff3e"
      : (preset === "rick_center" ? "#ffffff" : (preset === "zachd" ? "#55aaff" : (preset === "neon" ? "#00f0ff" : "#fbbf24")));
    capEl.style.bottom = preset === "rick_center" ? "20%" : "9%";
    capEl.style.fontSize = preset === "rick_center" ? "15px" : (preset === "editorial_serif" ? "16px" : "18px");
    capEl.style.fontFamily = preset === "editorial_serif"
      ? 'Georgia, serif'
      : (preset === "rick_center" || preset === "volt_cinema" ? "'Arial Black', 'Montserrat', sans-serif" : "");
    capEl.innerHTML = chunk.map((w, ci) => {
      const txt = upper ? w.toUpperCase() : w;
      const isHi = chunkStart + ci === wIdx && (perChunk > 1 || wIdx % 2 === 0);
      return isHi ? `<span style="color:${hiColor}">${escHtml(txt)}</span>` : `<span style="color:#f6f3ec">${escHtml(txt)}</span>`;
    }).join(" ");
    capEl.classList.add("visible");
  }
}

const BGS = [
  ["india_map_vanish", "India 3D Map Vanish"], ["india_zero_math", "India Zero & Decimal Orbit"], ["india_taj_vanish", "Taj Mahal 3D Dissolve"],
  ["india_spice_ships", "Indian Ocean Spice Ships"], ["india_isro_moon", "ISRO Chandrayaan-3 Launch"], ["india_tech_health", "India Tech & Vaccine Core"],
  ["india_himalaya", "Himalayas & Flowing River"], ["india_globe_impact", "India Global Impact Globe"],
  ["usa_shatter", "USA Map Shatter Physics"], ["usa_colonies", "1750 Colonial Flag Slam"], ["usa_monarchy", "Royal Crown & Pendulum"],
  ["usa_ww2", "WWII Artillery Blast"], ["usa_nuke", "Fission Chain Reaction"], ["usa_soviet", "Domino Collapse Physics"],
  ["usa_space", "Space Race Launchpad"], ["usa_tech", "Falling Satellites & Phone"], ["usa_culture", "Hollywood Reel Bounce"],
  ["usa_dollar", "Tipping Dollar Scale"], ["usa_globe", "Spinning World Globe"], ["usa_domino1776", "1776 Domino Finale"],
  ["history_map", "1526 Subcontinent Map"], ["heritage_monument", "Heritage Monument Pool"],
  ["mirror_room", "Mirror Vanish Bath"], ["eye_optics", "Eye Photon Optics"], ["bakery_shop", "Pastel Bakery Counter"],
  ["blind_street", "Blind Pole Impact"], ["rain_thermal", "Rain & Thermal Cam"], ["modern_lounge", "Modern Living Room"],
  ["wave_physics", "Wave Physics Lab"],
  ["dark_bedroom", "Dark Bedroom"], ["kitchen_hall", "Midnight Fridge Hall"], ["lego_floor", "Carpet & Red Lego"],
  ["eye_macro", "Macro Eyeball HUD"], ["skyline_office", "Skyline Executive Office"], ["bright_office", "Bright Day Shift Office"],
  ["diner_gray", "1940s Retro Diner"], ["dark_alley", "Night City Alley"], ["backyard_night", "Moonlit Backyard Deck"],
  ["car_dash_pov", "Car Windshield POV"], ["mailbox_crash", "Suburban Mailbox Crash"],
  ["city_night", "ATM Night Plaza"], ["atm_insert", "ATM Keypad Insert"], ["server_room", "Server Room (1 AM)"],
  ["office", "Security Control"], ["monitor_click", "Monitor Freeze Click"], ["house", "Apartment Cash Pile"],
  ["airplane", "Private Jet"], ["tv", "Live TV Studio"], ["police", "Police Night Sirens"],
  ["jail_corridor", "Cellblock C-4 Hall"], ["jail", "Prison Bunk Cell"], ["airport", "Airport"],
  ["lab", "Science Lab"], ["studio_blue", "Studio Blue"], ["space", "Outer Space"],
  ["mountain", "Mountains"], ["street", "City Street"], ["ocean", "Ocean"], ["stage", "Spotlight Stage"],
];
const CAMS = [["push", "Push In"], ["close_up", "Close-Up"], ["orbit", "3D Orbit"], ["wide", "Wide Shot"], ["medium", "Medium Shot"], ["low_angle", "Low Angle"], ["over_table", "Over Desk"], ["over_shoulder", "Over Shoulder"], ["crane", "Crane Wide"], ["dolly_shock", "Dolly Shock"], ["pan_right", "Pan Right"], ["pan_left", "Pan Left"], ["pull", "Pull Back"], ["floor_pov", "Floor POV"], ["dash_pov", "Car Dash POV"], ["atm_close", "ATM Close-Up"], ["slow_mo", "Slow Motion"]];
const EMOS = [["neutral", "Neutral"], ["happy", "Happy"], ["smirk", "Smirk"], ["laughing", "Laughing"], ["angry", "Angry"], ["shocked", "Shocked"], ["sad", "Sad"], ["serious", "Serious"], ["squint", "Squint / Blinded"]];
const ACTS = [["talk", "Talking"], ["walk", "Walking"], ["run", "Running"], ["point", "Pointing"], ["slap", "Slap / Slam"], ["sit", "Sitting"], ["cheer", "Celebrating"], ["panic", "Panicking"]];
const POSES = [["", "Auto (From Action)"], ["point_up", "Point Up (Reveal)"], ["brag_talk", "Brag / Confess"], ["ask_question", "Ask Question"], ["seated", "Seated at Desk"], ["hold_prop", "Hold Mug / Object"], ["hold_phone", "Hold Phone"], ["snap_vanish", "Snap Fingers & Vanish"], ["sneak_tiptoe", "Sneak Tiptoe"], ["grope_blind", "Grope Blindly"], ["stumble_bump", "Stumble & Impact Recoil"], ["flick_switch", "Flick Light Switch"], ["step_over", "Step Over Obstacle"], ["cover_eyes", "Shield / Cover Eyes"], ["shine_light", "Shine Flashlight"], ["hold_bag", "Carry Trash Bag"], ["angry_fists", "Angry Fists"], ["arms_up", "Hands Up Panic"], ["donut_bite", "Eat Donut"]];

function renderStoryboardUI() {
  const sb = state.storyboard;
  if (!sb) return;
  player.setStoryboard(sb);
  const previewT = Math.min(0.4, (sb.duration || 1) * 0.15);
  $("animScrub").max = sb.duration || 10;
  $("animScrub").value = previewT;
  state.animTime = previewT;
  updateAnimPreview(previewT);
  $("animTimeBadge").textContent = `${previewT.toFixed(1)}s / ${(sb.duration || 0).toFixed(1)}s`;
  $("btnRenderAnimation").disabled = false;

  const list = $("animSceneList");
  list.innerHTML = "";
  const optHtml = (pairs, cur) => pairs.map(([v, lbl]) => `<option value="${v}" ${cur === v ? "selected" : ""}>${lbl}</option>`).join("");

  const isByokMode = loadByokConfig().mode === "byok";
  const MOTIONS = [["zoom_in", "Zoom In (Push)"], ["zoom_out", "Zoom Out (Pull)"], ["pan_right", "Pan Right"], ["pan_left", "Pan Left"], ["tilt_up", "Tilt Up"], ["drift", "Gentle Drift"]];
  const isDocStyle = sb.style === "realistic_doc";
  const isKineticStyle = sb.style === "kinetic";
  sb.scenes.forEach((sc, idx) => {
    const el = document.createElement("div");
    el.className = "scene-card";
    const hero = sc.characters && sc.characters[0] ? sc.characters[0] : { action: "talk", emotion: "neutral" };
    const engineFieldsHtml = isDocStyle ? `
      <div class="cols-2">
        <div class="field"><label>Camera Motion</label><select data-f="motion">${optHtml(MOTIONS, sc.motion || "zoom_in")}</select></div>
        <div class="field">
          <label>Duration (sec)</label>
          <input type="number" data-f="dur" value="${Number(sc.duration || 4).toFixed(1)}" min="1.2" max="15" step="0.5" />
        </div>
      </div>
      <div class="field">
        <label>Realistic Visual Search Query (Fresh Photo / AI)</label>
        <input type="text" data-f="imgq" value="${escHtml(sc.image_query || "")}" placeholder="e.g. Taj Mahal sunrise Agra|Yamuna river mist" />
      </div>` : (isKineticStyle ? `
      <div class="cols-2">
        <div class="field">
          <label>Stat / Callout Badge</label>
          <input type="text" data-f="callout" value="${escHtml(sc.callout || "")}" placeholder="e.g. 450°C, 99.8%, 1,300×..." />
        </div>
        <div class="field"><label>Theme Backdrop</label><select data-f="bg">${optHtml(BGS, sc.background)}</select></div>
      </div>
      <div class="field">
        <label>Visual Cue Props (comma-separated)</label>
        <input type="text" data-f="props" value="${escHtml((sc.props || []).join(", "))}" placeholder="planet, rocket, black_hole, wave..." />
      </div>` : `
      <div class="cols-2">
        <div class="field"><label>Background</label><select data-f="bg">${optHtml(BGS, sc.background)}</select></div>
        <div class="field"><label>Camera</label><select data-f="cam">${optHtml(CAMS, sc.camera)}</select></div>
        <div class="field"><label>Mood</label><select data-f="emo">${optHtml(EMOS, hero.emotion)}</select></div>
        <div class="field"><label>Action</label><select data-f="act">${optHtml(ACTS, hero.action)}</select></div>
      </div>
      <div class="field">
        <label>Character Hand Pose</label>
        <select data-f="pose">${optHtml(POSES, hero.pose || "")}</select>
      </div>
      <div class="cols-2">
        <div class="field">
          <label>Props (comma-separated)</label>
          <input type="text" data-f="props" value="${escHtml((sc.props || []).join(", "))}" placeholder="money_stack, golden_ticket, bullet, armor_vest..." />
        </div>
        <div class="field">
          <label>Callout Badge</label>
          <input type="text" data-f="callout" value="${escHtml(sc.callout || "")}" placeholder="e.g. 500 m/s, $21M..." />
        </div>
      </div>`);
    el.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center;">
        <b>Scene ${idx + 1} <span class="badge">${sc.start.toFixed(1)}s – ${sc.end.toFixed(1)}s</span></b>
        <div class="flex-row" style="gap:6px;">
          <button class="btn btn-sm" data-act="up" title="Move Up">↑</button>
          <button class="btn btn-sm" data-act="dn" title="Move Down">↓</button>
          <button class="btn btn-sm" data-act="dup" title="Duplicate Scene">⧉</button>
          <button class="btn btn-sm" data-act="jump"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>Preview</button>
          <button class="btn btn-sm btn-danger" data-act="del">✕</button>
        </div>
      </div>
      <div class="field">
        <label>Narration</label>
        <input type="text" data-f="narration" value="${escHtml(sc.narration)}" />
      </div>
      ${engineFieldsHtml}
      ${isByokMode ? `
      <div class="field">
        <div class="flex-row" style="justify-content:space-between; gap:6px;">
          <label style="color:var(--accent); margin:0;">AI Cinema Prompt Override (Optional)</label>
          <button class="btn btn-sm" type="button" data-act="copy_ai_prompt" style="padding:3px 8px; font-size:11px;">Copy Prompt</button>
        </div>
        <input type="text" data-f="ai_prompt" value="${escHtml(sc.ai_prompt || "")}" placeholder="Auto-directed from narration + style look, or type exact shot prompt..." />
      </div>` : ""}
    `;
    const bind = (sel, evt, fn) => { const node = el.querySelector(sel); if (node) node[evt] = fn; };
    el.querySelector('[data-act="up"]').onclick = () => {
      if (idx === 0) return;
      [sb.scenes[idx - 1], sb.scenes[idx]] = [sb.scenes[idx], sb.scenes[idx - 1]];
      recalcStoryboardTimes();
      renderStoryboardUI();
    };
    el.querySelector('[data-act="dn"]').onclick = () => {
      if (idx >= sb.scenes.length - 1) return;
      [sb.scenes[idx], sb.scenes[idx + 1]] = [sb.scenes[idx + 1], sb.scenes[idx]];
      recalcStoryboardTimes();
      renderStoryboardUI();
    };
    const dupBtn = el.querySelector('[data-act="dup"]');
    if (dupBtn) {
      dupBtn.onclick = () => {
        const clone = JSON.parse(JSON.stringify(sc));
        sb.scenes.splice(idx + 1, 0, clone);
        recalcStoryboardTimes();
        renderStoryboardUI();
        notify(`Duplicated Scene ${idx + 1}`);
      };
    }
    el.querySelector('[data-act="jump"]').onclick = () => {
      state.animTime = sc.start + 0.2;
      $("animScrub").value = state.animTime;
      updateAnimPreview(state.animTime);
      $("animTimeBadge").textContent = `${state.animTime.toFixed(1)}s / ${sb.duration.toFixed(1)}s`;
    };
    el.querySelector('[data-act="del"]').onclick = () => {
      if (sb.scenes.length <= 1) return;
      sb.scenes.splice(idx, 1);
      recalcStoryboardTimes();
      renderStoryboardUI();
    };
    bind('[data-f="narration"]', "oninput", (ev) => { sc.narration = ev.target.value; updateAnimPreview(state.animTime); });
    bind('[data-f="motion"]', "onchange", (ev) => { sc.motion = ev.target.value; updateAnimPreview(sc.start + 0.2); });
    bind('[data-f="dur"]', "onchange", (ev) => {
      const v = Math.max(1.2, Math.min(15, parseFloat(ev.target.value) || 4));
      sc.duration = v;
      recalcStoryboardTimes();
      renderStoryboardUI();
    });
    bind('[data-f="bg"]', "onchange", (ev) => { sc.background = ev.target.value; updateAnimPreview(sc.start + 0.1); });
    bind('[data-f="cam"]', "onchange", (ev) => { sc.camera = ev.target.value; sc.slow_mo = ev.target.value === "slow_mo"; updateAnimPreview(sc.start + 0.1); });
    bind('[data-f="emo"]', "onchange", (ev) => { if (sc.characters[0]) sc.characters[0].emotion = ev.target.value; updateAnimPreview(sc.start + 0.1); });
    bind('[data-f="act"]', "onchange", (ev) => { if (sc.characters[0]) sc.characters[0].action = ev.target.value; updateAnimPreview(sc.start + 0.1); });
    bind('[data-f="pose"]', "onchange", (ev) => { if (sc.characters[0]) sc.characters[0].pose = ev.target.value; updateAnimPreview(sc.start + 0.1); });
    bind('[data-f="props"]', "onchange", (ev) => {
      sc.props = ev.target.value.split(",").map((x) => x.trim()).filter(Boolean);
      updateAnimPreview(sc.start + 0.1);
    });
    bind('[data-f="callout"]', "oninput", (ev) => {
      sc.callout = ev.target.value;
      updateAnimPreview(sc.start + 0.2);
    });
    const aiPromptEl = el.querySelector('[data-f="ai_prompt"]');
    if (aiPromptEl) {
      aiPromptEl.oninput = (ev) => { sc.ai_prompt = ev.target.value; };
    }
    const copyAiBtn = el.querySelector('[data-act="copy_ai_prompt"]');
    if (copyAiBtn) {
      copyAiBtn.onclick = async () => {
        const cfg = loadByokConfig();
        const styleLbl = ($("animCinemaStyle")?.selectedOptions?.[0]?.textContent || cfg.cinemaStyle).trim();
        const camLbl = ($("animCinemaCamera")?.selectedOptions?.[0]?.textContent || cfg.cinemaCamera).trim();
        const compiled = (sc.ai_prompt && sc.ai_prompt.trim())
          ? `${sc.ai_prompt.trim()}. Style: ${styleLbl}. Camera: ${camLbl}. No text, no watermark.`
          : `${styleLbl}. Camera: ${camLbl}. Mood: ${(sc.characters && sc.characters[0]?.emotion) || "dramatic"}. Film: '${sb.title || "Short"}'. Action: ${sc.narration}. No text, no watermark.`;
        try { await navigator.clipboard.writeText(compiled); notify("Copied compiled cinema prompt!"); }
        catch (_) { notify("Prompt ready to copy."); }
      };
    }
    const imgqEl = el.querySelector('[data-f="imgq"]');
    if (imgqEl) {
      imgqEl.oninput = (ev) => { sc.image_query = ev.target.value; updateAnimPreview(sc.start + 0.2); };
    }
    list.appendChild(el);
  });
}

function recalcStoryboardTimes() {
  let c = 0;
  state.storyboard.scenes.forEach((s, i) => {
    s.id = i + 1;
    s.start = Number(c.toFixed(2));
    c += Number(s.duration || 3.5);
    s.end = Number(c.toFixed(2));
  });
  state.storyboard.duration = Number(c.toFixed(2));
}

async function generateStoryboard() {
  const prompt = $("animPrompt").value.trim();
  const script = $("animScript").value.trim();
  if (!prompt && !script) return notify("Enter a topic prompt or script first.", "err");
  const eng = $("animScriptEngine").value;
  const btn = $("btnBuildStoryboard");
  const prevHtml = btn.innerHTML;
  btn.disabled = true;
  btn.textContent = "Directing scenes...";
  try {
    state.storyboard = await api("/api/anim/storyboard", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        prompt,
        script,
        style: state.animStyle || "auto",
        aspect: $("animAspect").value,
        target_seconds: parseInt($("animTargetSec").value || 35, 10),
        script_engine: eng,
        use_ollama: eng === "ollama",
        use_opencode: eng === "opencode",
      }),
    });
    renderStoryboardUI();
    updateByokEstimate();
    const chosenLabel = state.storyboard.style === "realistic_doc"
      ? "Real Visuals (Photos/Maps)"
      : (state.storyboard.style === "kinetic" ? "Kinetic Motion Cards" : "3D Animated / Physics");
    notify(state.storyboard.auto_reason ? `Auto → ${chosenLabel}: ${state.storyboard.auto_reason}` : (state.storyboard.ai_powered ? "AI Director generated custom storyboard!" : "Storyboard ready!"), "ok", 6500);
  } catch (err) { notify(err.message, "err"); }
  finally {
    btn.disabled = false;
    btn.innerHTML = prevHtml;
  }
}

document.querySelectorAll(".tone-chip").forEach((chip) => {
  chip.onclick = () => {
    const p = $("animPrompt").value.trim();
    const tone = chip.dataset.tone || "";
    if (!p) {
      $("animPrompt").value = `Tell a story in ${tone}`;
    } else if (!p.toLowerCase().includes(tone.slice(0, 12))) {
      $("animPrompt").value = `${p} — ${tone}`;
    }
    document.querySelectorAll(".tone-chip").forEach((c) => c.classList.toggle("active", c === chip));
    $("animPrompt").dispatchEvent(new Event("input"));
    $("animPrompt").focus();
  };
});

document.querySelectorAll(".example-chip").forEach((chip) => {
  chip.onclick = () => {
    setAnimStyle(chip.dataset.style || "auto");
    $("animPrompt").value = chip.dataset.prompt;
    $("animTargetSec").value = chip.dataset.seconds || "35";
    $("animScript").value = "";
    generateStoryboard();
  };
});

$("btnBuildStoryboard").onclick = generateStoryboard;
$("animPrompt").addEventListener("keydown", (e) => { if (e.key === "Enter") generateStoryboard(); });
$("animPrompt").addEventListener("input", () => {
  const hint = $("animRouteHint");
  if (!hint) return;
  const q = $("animPrompt").value.trim().toLowerCase();
  if (!q) { hint.textContent = ""; return; }
  if (/(india|rome|roman|mughal|egypt|japan|viking|empire|history|war|king|queen|ancient|world|planet|nasa|isro|country|dynasty)/.test(q)) {
    hint.textContent = "Smart Route → Cinema 2.5D";
  } else if (/(fact|stat|percent|number|how|why|noise|wave|space|venus|mars|science|money|billion)/.test(q)) {
    hint.textContent = "Smart Route → Kinetic / 3D Explainer";
  } else if (/(invisible|gravity|bartender|atm|dark|superpower|usa|asteroid|dinosaur|funny|glitch)/.test(q)) {
    hint.textContent = "Smart Route → 3D Physics & Stickman";
  } else {
    hint.textContent = "Smart Route → Auto AI Director";
  }
});

$("btnCopyScript").onclick = async () => {
  if (!state.storyboard || !state.storyboard.scenes.length) return notify("Generate a storyboard first.", "err");
  const fullText = state.storyboard.scenes.map((s) => s.narration).join("\n");
  try {
    await navigator.clipboard.writeText(fullText);
    notify("Copied full script to clipboard!");
  } catch (_) {
    notify("Script ready in scenes panel.");
  }
};

$("btnAddScene").onclick = () => {
  if (!state.storyboard) return;
  const last = state.storyboard.scenes[state.storyboard.scenes.length - 1];
  const nextChars = JSON.parse(JSON.stringify(last.characters || []));
  for (const ch of nextChars) delete ch.invisible;
  state.storyboard.scenes.push({
    id: state.storyboard.scenes.length + 1,
    start: last.end,
    end: last.end + 3.5,
    duration: 3.5,
    narration: "And here is the next big moment in the story.",
    background: last.background,
    characters: nextChars,
    props: [],
    camera: "medium",
    sfx: "click",
    sfx_file: "metalclick.ogg",
  });
  recalcStoryboardTimes();
  renderStoryboardUI();
};

$("animScrub").oninput = (e) => {
  if (!state.storyboard) return;
  state.animTime = parseFloat(e.target.value);
  updateAnimPreview(state.animTime);
  $("animTimeBadge").textContent = `${state.animTime.toFixed(1)}s / ${state.storyboard.duration.toFixed(1)}s`;
};

function jumpSceneDelta(delta) {
  if (!state.storyboard || !state.storyboard.scenes.length) return;
  const scenes = state.storyboard.scenes;
  const cur = player.findSceneAt(state.animTime);
  const idx = Math.max(0, Math.min(scenes.length - 1, scenes.indexOf(cur) + delta));
  state.animTime = Number((scenes[idx].start + 0.35).toFixed(2));
  $("animScrub").value = state.animTime;
  updateAnimPreview(state.animTime);
  $("animTimeBadge").textContent = `${state.animTime.toFixed(1)}s / ${state.storyboard.duration.toFixed(1)}s`;
}
$("btnAnimPrev").onclick = () => jumpSceneDelta(-1);
$("btnAnimNext").onclick = () => jumpSceneDelta(1);
$("animCaptionPreset").onchange = () => { if (state.storyboard) updateAnimPreview(state.animTime); };
$("btnExportSbJson").onclick = () => {
  if (!state.storyboard) return notify("Generate a storyboard first.", "err");
  const blob = new Blob([JSON.stringify(state.storyboard, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${(state.storyboard.title || "storyboard").replace(/[^\w-]+/g, "_")}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  notify("Exported storyboard JSON.");
};

$("importSbJsonInput").onchange = async (e) => {
  const f = e.target.files[0];
  e.target.value = "";
  if (!f) return;
  try {
    const parsed = JSON.parse(await f.text());
    if (!parsed || !Array.isArray(parsed.scenes) || !parsed.scenes.length) {
      throw new Error("Invalid storyboard JSON (missing scenes).");
    }
    state.storyboard = parsed;
    if (parsed.title) $("animPrompt").value = parsed.title;
    if (parsed.aspect) $("animAspect").value = parsed.aspect;
    renderStoryboardUI();
    updateByokEstimate();
    notify(`Loaded ${parsed.scenes.length} scenes from ${f.name}`);
  } catch (err) {
    notify(err.message, "err");
  }
};

$("animAspect").onchange = () => {
  const asp = $("animAspect").value;
  if ($("animResBadge")) $("animResBadge").textContent = asp === "16:9" ? "16:9 · 1920×1080" : "9:16 · 1080×1920";
  if (state.storyboard) {
    state.storyboard.aspect = asp;
    player.setStoryboard(state.storyboard);
    updateAnimPreview(state.animTime);
  }
};

function speakPreviewContinuous(startIdx = 0) {
  try {
    if (!$("chkPreviewVoice")?.checked || !("speechSynthesis" in window) || !state.storyboard?.scenes?.length) return;
    window.speechSynthesis.cancel();
    const text = state.storyboard.scenes
      .slice(Math.max(0, startIdx))
      .map((s) => String(s.narration || "").trim())
      .filter(Boolean)
      .join(" ");
    if (!text) return;
    const u = new SpeechSynthesisUtterance(text);
    const ratePct = parseFloat($("animVoiceRate")?.value || "-2") || 0;
    u.rate = Math.max(0.75, Math.min(1.4, 1.0 + ratePct / 100));
    window.speechSynthesis.speak(u);
  } catch (_) {}
}

$("btnAnimPlay").onclick = () => {
  if (!state.storyboard) return;
  state.animPlaying = !state.animPlaying;
  $("btnAnimPlay").innerHTML = state.animPlaying ? PAUSE_ICO : PLAY_ICO;
  if (state.animPlaying) {
    let lastTs = performance.now();
    const curSc0 = player.findSceneAt(state.animTime);
    const startIdx = curSc0 ? Math.max(0, state.storyboard.scenes.findIndex((s) => s.id === curSc0.id)) : 0;
    speakPreviewContinuous(startIdx);
    const tick = (now) => {
      if (!state.animPlaying) return;
      const dt = (now - lastTs) / 1000;
      lastTs = now;
      state.animTime += dt;
      if (state.animTime >= state.storyboard.duration) {
        state.animTime = 0;
        speakPreviewContinuous(0);
      }
      $("animScrub").value = state.animTime;
      $("animTimeBadge").textContent = `${state.animTime.toFixed(1)}s / ${state.storyboard.duration.toFixed(1)}s`;
      updateAnimPreview(state.animTime);
      state.animRaf = requestAnimationFrame(tick);
    };
    state.animRaf = requestAnimationFrame(tick);
  } else {
    if (state.animRaf) cancelAnimationFrame(state.animRaf);
    try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch (_) {}
  }
};

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && $("byokModal") && !$("byokModal").hidden) {
    $("byokModal").hidden = true;
    return;
  }
  const tag = (e.target && e.target.tagName || "").toLowerCase();
  if (tag === "input" || tag === "textarea" || tag === "select") return;
  if (!$("tab-animate")?.classList.contains("active") || !state.storyboard) return;
  if (e.code === "Space") { e.preventDefault(); $("btnAnimPlay").click(); }
  else if (e.key === "ArrowLeft") { e.preventDefault(); jumpSceneDelta(-1); }
  else if (e.key === "ArrowRight") { e.preventDefault(); jumpSceneDelta(1); }
});

$("btnTestVoice").onclick = async () => {
  const btn = $("btnTestVoice");
  btn.disabled = true;
  try {
    const data = await api("/api/anim/voice-sample", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ voice: $("animVoice").value }),
    });
    const audio = $("voiceSamplePlayer");
    audio.src = data.url;
    await audio.play();
  } catch (err) { notify(err.message, "err"); }
  finally { btn.disabled = false; }
};

$("animAudioUpload").onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const meta = await uploadWithProgress(file, {
      bar: "animUploadBar", lbl: "animUploadLbl", pct: "animUploadPct", fill: "animUploadFill",
    });
    state.animAudioUrl = meta.url;
    $("animCustomAudioBadge").textContent = `Custom: ${file.name}`;
    $("animCustomAudioBadge").className = "badge badge-green";
    if ($("btnClearAnimAudio")) $("btnClearAnimAudio").hidden = false;
    notify(`Attached custom voiceover: ${file.name}`);
  } catch (err) { notify(err.message, "err", 7500); }
};

if ($("btnClearAnimAudio")) {
  $("btnClearAnimAudio").onclick = () => {
    state.animAudioUrl = null;
    $("animCustomAudioBadge").textContent = "Using Free Edge TTS";
    $("animCustomAudioBadge").className = "badge";
    $("btnClearAnimAudio").hidden = true;
    notify("Switched back to Free Edge TTS voiceover.");
  };
}

$("btnRenderAnimation").onclick = async () => {
  if (!state.storyboard) return;
  const byokCfg = loadByokConfig();
  if (byokCfg.mode === "byok" && activeVideoProviderLabel(byokCfg) === "No Key Configured") {
    notify("Add a private video API key (fal.ai, Runway, Replicate, OpenAI, or Pollinations) or switch to Local Free mode.", "err", 6500);
    openByokModal();
    return;
  }
  const capPreset = $("animCaptionPreset").value;
  try {
    const { job_id } = await api("/api/anim/render", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        storyboard: state.storyboard,
        voice: $("animVoice").value,
        voice_rate: parseInt($("animVoiceRate")?.value ?? "-2", 10),
        custom_audio_url: state.animAudioUrl,
        reference_image_url: state.animRefImageUrl,
        add_captions: capPreset !== "none",
        caption_preset: capPreset === "none" ? "hormozi" : capPreset,
        music_bed: $("animMusicBed").value,
      }),
    });
    trackJob(job_id, (res) => {
      refreshLibrary();
      loadPubVideo(res.url, res.filename);
      state.animLastOutputUrl = res.url;
      const outCard = $("animOutputCard");
      if (outCard) {
        outCard.hidden = false;
        const ov = $("animOutputPlayer");
        ov.src = mediaUrl(res.url);
        ov.load();
        $("animOutputDlMp4").href = mediaUrl(res.url);
        $("animOutputDlMp4").download = res.filename;
        const srtA = $("animOutputDlSrt");
        if (res.srt_url && srtA) { srtA.href = mediaUrl(res.srt_url); srtA.hidden = false; }
        else if (srtA) srtA.hidden = true;
        if ($("animOutputMeta")) {
          const scoreTxt = res.quality ? `Q ${res.quality.score}/100 · ` : "";
          $("animOutputMeta").textContent = `${scoreTxt}${res.width}×${res.height} · ${res.duration.toFixed(1)}s`;
        }
        outCard.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
      const q = res.quality ? ` • Quality ${res.quality.score}/100 (${res.quality.trials} pass${res.quality.trials > 1 ? "es" : ""})` : "";
      const links = [{ label: "⬇ Download MP4", href: res.url, name: res.filename }];
      if (res.srt_url) links.push({ label: "SRT", href: res.srt_url, name: "" });
      notify(`Animation rendered: ${res.filename}${q}`, "ok", 12000, links);
    });
  } catch (err) { notify(err.message, "err"); }
};

if ($("btnAnimSendCaptions")) {
  $("btnAnimSendCaptions").onclick = () => {
    if (!state.animLastOutputUrl) return;
    loadCapVideo(state.animLastOutputUrl, false);
    switchTab("captions");
  };
}

// ---- TAB 4: PUBLISH & ACCOUNTS ----
function loadPubVideo(url, titleHint = "") {
  $("pubVideoSelect").value = url;
  const vp = $("pubPlayer");
  vp.src = url;
  vp.hidden = false;
  $("pubEmptyState").style.display = "none";
  if (titleHint) {
    $("pubTitle").value = titleHint.replace(/\.[^.]+$/, "").replace(/_/g, " ");
  }
}

$("pubVideoSelect").onchange = () => {
  const v = $("pubVideoSelect").value;
  if (v) loadPubVideo(v);
};

async function refreshAccounts() {
  try {
    const acc = await api("/api/accounts");
    const yt = acc.youtube;
    $("ytStatusBadge").textContent = yt.connected ? "Connected" : (yt.has_secrets ? "Secrets Loaded" : "Not Connected");
    $("ytStatusBadge").className = yt.connected ? "badge badge-green" : "badge";
    $("ytAccountInfo").textContent = yt.connected
      ? `Channel: ${yt.channel_title} (${yt.subscribers || "?"} subscribers)`
      : (yt.has_secrets ? "Secrets saved. Click Connect YouTube to sign in." : "No YouTube channel connected.");

    const ig = acc.instagram;
    $("igStatusBadge").textContent = ig.connected ? "Connected" : "Not Connected";
    $("igStatusBadge").className = ig.connected ? "badge badge-green" : "badge";
    $("igAccountInfo").textContent = ig.connected ? `Linked: @${ig.username}` : "No Instagram Business/Creator account connected.";

    const hist = acc.history || [];
    $("pubHistoryList").innerHTML = hist.length
      ? `<b>Recent Uploads:</b><br>` + hist.slice(0, 5).map((h) => `• [${escHtml((h.platform || "").toUpperCase())}] <a href="${escHtml(h.url)}" target="_blank" style="color:var(--accent-2)">${escHtml(h.title)}</a>`).join("<br>")
      : "";
  } catch (err) { console.error(err); }
}

$("ytSecretsFile").onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    await api("/api/accounts/youtube/secrets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ secrets_json: await file.text() }),
    });
    await refreshAccounts();
    notify("client_secrets.json saved. Click Connect YouTube.");
  } catch (err) { notify(err.message, "err"); }
};

$("ytTokenFile").onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    await api("/api/accounts/youtube/token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token_json: await file.text() }),
    });
    await refreshAccounts();
    notify("YouTube OAuth token saved!");
  } catch (err) { notify(err.message, "err"); }
};

$("btnConnectYT").onclick = async () => {
  try {
    const { job_id } = await api("/api/accounts/youtube/connect", { method: "POST" });
    trackJob(job_id, () => { refreshAccounts(); notify("YouTube channel connected!"); });
  } catch (err) { notify(err.message, "err"); }
};

$("btnDisconnectYT").onclick = async () => {
  try { await api("/api/accounts/youtube/disconnect", { method: "POST" }); refreshAccounts(); }
  catch (err) { notify(err.message, "err"); }
};

$("btnConnectIG").onclick = async () => {
  try {
    await api("/api/accounts/instagram/connect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ig_user_id: $("igUserId").value, access_token: $("igToken").value }),
    });
    await refreshAccounts();
    notify("Instagram account linked!");
  } catch (err) { notify(err.message, "err"); }
};

$("btnDisconnectIG").onclick = async () => {
  try { await api("/api/accounts/instagram/disconnect", { method: "POST" }); refreshAccounts(); }
  catch (err) { notify(err.message, "err"); }
};

$("btnGenSocialMeta").onclick = async () => {
  const media_url = $("pubVideoSelect").value;
  const titleHint = $("pubTitle").value.trim() || (media_url ? media_url.split("/").pop() : "Viral Short");
  const btn = $("btnGenSocialMeta");
  btn.disabled = true;
  try {
    const res = await api("/api/publish/generate-meta", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title_hint: titleHint,
        media_url: media_url || null,
        transcript: state.storyboard ? state.storyboard.scenes.map((s) => s.narration).join(" ") : "",
      }),
    });
    $("pubTitle").value = res.title || titleHint;
    $("pubDesc").value = res.caption || "";
    notify("Generated catchy title & hashtags!");
  } catch (err) { notify(err.message, "err"); }
  finally { btn.disabled = false; }
};

$("btnUploadYT").onclick = async () => {
  const media_url = $("pubVideoSelect").value;
  if (!media_url) return notify("Select a video to upload.", "err");
  try {
    const { job_id } = await api("/api/publish/youtube", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        media_url,
        title: $("pubTitle").value || "My Short",
        description: $("pubDesc").value || "",
        privacy: $("pubPrivacy").value,
        is_short: $("pubIsShort").checked,
      }),
    });
    trackJob(job_id, (res) => { refreshAccounts(); notify(`Uploaded to YouTube: ${res.url}`); });
  } catch (err) { notify(err.message, "err"); }
};

$("btnUploadIG").onclick = async () => {
  const media_url = $("pubVideoSelect").value;
  if (!media_url) return notify("Select a video to upload.", "err");
  try {
    const { job_id } = await api("/api/publish/instagram", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ media_url, caption: $("pubDesc").value || $("pubTitle").value || "" }),
    });
    trackJob(job_id, () => { refreshAccounts(); notify("Uploaded to Instagram Reels!"); });
  } catch (err) { notify(err.message, "err"); }
};

// Pro Keyboard Shortcuts for Video Clipper (I = In, O = Out, L = Loop, Space = Play/Pause) & Captions (Space)
document.addEventListener("keydown", (e) => {
  const tag = (e.target && e.target.tagName) || "";
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (e.target && e.target.isContentEditable)) return;
  const k = (e.key || "").toLowerCase();
  if ($("tab-clipper") && $("tab-clipper").classList.contains("active") && state.clipSourceUrl) {
    const vp = $("clipPlayer");
    if (k === "i") { $("btnSetStart").click(); e.preventDefault(); }
    else if (k === "o") { $("btnSetEnd").click(); e.preventDefault(); }
    else if (k === "l" && $("btnPreviewTrim")) { $("btnPreviewTrim").click(); e.preventDefault(); }
    else if (e.code === "Space") { vp.paused ? vp.play().catch(() => {}) : vp.pause(); e.preventDefault(); }
  } else if ($("tab-captions") && $("tab-captions").classList.contains("active") && state.capSourceUrl) {
    const vp = $("capPlayer");
    if (e.code === "Space") { vp.paused ? vp.play().catch(() => {}) : vp.pause(); e.preventDefault(); }
  }
});

init();
