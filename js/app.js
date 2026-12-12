import { ModelViewport, canPreviewFormat } from "./viewer.js";
import {
  getAllLocalModels,
  saveLocalModel,
  deleteLocalModel,
  loadGithubConfig,
  saveGithubConfig,
} from "./storage.js";
import {
  fetchGithubUser,
  startGithubOAuth,
  consumeGithubOAuthCallback,
  publishModelToGithub,
  buildGithubIssueSubmissionUrl,
} from "./github.js";
import {
  startAppwriteGithubOAuth,
  getAppwriteGithubToken,
  signOutAppwrite,
} from "./appwrite-auth.js";
import {
  initSupabaseAuth,
  startSupabaseGithubOAuth,
  signOutSupabase,
} from "./supabase-auth.js";

const state = {
  repoCatalog: { site: {}, categories: [], models: [] },
  localModels: [],
  categories: [],
  models: [],
  activeCategory: "all",
  activeFormat: "all",
  sortBy: "newest",
  searchQuery: "",
  ghConfig: {
    repo: "",
    branch: "main",
    supabaseUrl: "",
    supabaseAnonKey: "",
    appwriteEndpoint: "https://cloud.appwrite.io/v1",
    appwriteProjectId: "",
    oauthClientId: "",
    oauthExchangeUrl: "",
    token: "",
    user: null,
  },
  activeModel: null,
  uploadFile: null,
  uploadBuffer: null,
  uploadFormat: "GLB",
  uploadStats: { triangles: 0, vertices: 0, meshes: 0 },
  uploadThumbDataUrl: null,
  uploadThumbExt: "png",
  uploadPreviewable: true,
};

let mainViewport = null;
let uploadViewport = null;

// DOM references
const els = {
  searchInput: document.getElementById("searchInput"),
  categoryPills: document.getElementById("categoryPills"),
  formatFilter: document.getElementById("formatFilter"),
  sortSelect: document.getElementById("sortSelect"),
  resultsCount: document.getElementById("resultsCount"),
  clearFiltersBtn: document.getElementById("clearFiltersBtn"),
  modelsGrid: document.getElementById("modelsGrid"),
  emptyState: document.getElementById("emptyState"),
  statModels: document.getElementById("statModels"),
  statCategories: document.getElementById("statCategories"),
  statLocal: document.getElementById("statLocal"),
  repoBadgeText: document.getElementById("repoBadgeText"),
  ghNavAvatarWrap: document.getElementById("ghNavAvatarWrap"),
  ghNavAvatar: document.getElementById("ghNavAvatar"),
  ghNavIcon: document.getElementById("ghNavIcon"),

  // Viewer Modal
  viewerModal: document.getElementById("viewerModal"),
  viewerCanvasContainer: document.getElementById("viewerCanvasContainer"),
  viewerLoading: document.getElementById("viewerLoading"),
  viewerLoadingText: document.getElementById("viewerLoadingText"),
  viewerTitle: document.getElementById("viewerTitle"),
  viewerAuthor: document.getElementById("viewerAuthor"),
  viewerDescription: document.getElementById("viewerDescription"),
  viewerTags: document.getElementById("viewerTags"),
  viewerFormatBadge: document.getElementById("viewerFormatBadge"),
  viewerCategoryBadge: document.getElementById("viewerCategoryBadge"),
  viewerLocalBadge: document.getElementById("viewerLocalBadge"),
  statTriangles: document.getElementById("statTriangles"),
  statVertices: document.getElementById("statVertices"),
  statMeshes: document.getElementById("statMeshes"),
  statSize: document.getElementById("statSize"),
  statLicense: document.getElementById("statLicense"),
  statDate: document.getElementById("statDate"),
  viewerDownloadBtn: document.getElementById("viewerDownloadBtn"),
  viewerCopyLinkBtn: document.getElementById("viewerCopyLinkBtn"),
  viewerDeleteLocalBtn: document.getElementById("viewerDeleteLocalBtn"),
  closeViewerBtn: document.getElementById("closeViewerBtn"),
  vpAutoRotate: document.getElementById("vpAutoRotate"),
  vpWireframe: document.getElementById("vpWireframe"),
  vpGrid: document.getElementById("vpGrid"),
  vpResetCam: document.getElementById("vpResetCam"),
  vpLighting: document.getElementById("vpLighting"),
  vpAnimControls: document.getElementById("vpAnimControls"),
  vpAnimToggle: document.getElementById("vpAnimToggle"),
  vpAnimSelect: document.getElementById("vpAnimSelect"),

  // Upload Modal
  uploadModal: document.getElementById("uploadModal"),
  openUploadBtn: document.getElementById("openUploadBtn"),
  emptyUploadBtn: document.getElementById("emptyUploadBtn"),
  footerUploadLink: document.getElementById("footerUploadLink"),
  closeUploadBtn: document.getElementById("closeUploadBtn"),
  uploadAuthGate: document.getElementById("uploadAuthGate"),
  uploadLoginPromptBtn: document.getElementById("uploadLoginPromptBtn"),
  uploadSignedBar: document.getElementById("uploadSignedBar"),
  uploadUserAvatar: document.getElementById("uploadUserAvatar"),
  uploadUserName: document.getElementById("uploadUserName"),
  uploadRepoTarget: document.getElementById("uploadRepoTarget"),
  uploadSwitchAccountBtn: document.getElementById("uploadSwitchAccountBtn"),
  uploadForm: document.getElementById("uploadForm"),
  uploadDropzone: document.getElementById("uploadDropzone"),
  modelFileInput: document.getElementById("modelFileInput"),
  dropzonePrompt: document.getElementById("dropzonePrompt"),
  uploadPreviewWrap: document.getElementById("uploadPreviewWrap"),
  selectedExtBadge: document.getElementById("selectedExtBadge"),
  uploadFileName: document.getElementById("uploadFileName"),
  uploadOptional3dRow: document.getElementById("uploadOptional3dRow"),
  toggleUpload3dBtn: document.getElementById("toggleUpload3dBtn"),
  uploadCanvasWrap: document.getElementById("uploadCanvasWrap"),
  uploadCanvasContainer: document.getElementById("uploadCanvasContainer"),
  imageDropzone: document.getElementById("imageDropzone"),
  imageDropPrompt: document.getElementById("imageDropPrompt"),
  customThumbInput: document.getElementById("customThumbInput"),
  uploadFileMeta: document.getElementById("uploadFileMeta"),
  captureThumbBtn: document.getElementById("captureThumbBtn"),
  changeFileBtn: document.getElementById("changeFileBtn"),
  changeImageBtn: document.getElementById("changeImageBtn"),
  imageMetaText: document.getElementById("imageMetaText"),
  thumbPreviewRow: document.getElementById("thumbPreviewRow"),
  capturedThumbImg: document.getElementById("capturedThumbImg"),
  upTitle: document.getElementById("upTitle"),
  upCategory: document.getElementById("upCategory"),
  upCustomCategory: document.getElementById("upCustomCategory"),
  upAuthor: document.getElementById("upAuthor"),
  upLicense: document.getElementById("upLicense"),
  upTags: document.getElementById("upTags"),
  upDescription: document.getElementById("upDescription"),
  publishLocalBtn: document.getElementById("publishLocalBtn"),
  publishGithubBtn: document.getElementById("publishGithubBtn"),
  exportPackBtn: document.getElementById("exportPackBtn"),

  // GitHub Login Modal
  githubModal: document.getElementById("githubModal"),
  githubSettingsBtn: document.getElementById("githubSettingsBtn"),
  footerRepoLink: document.getElementById("footerRepoLink"),
  closeGithubBtn: document.getElementById("closeGithubBtn"),
  closeGithubFooterBtn: document.getElementById("closeGithubFooterBtn"),
  ghProfileCard: document.getElementById("ghProfileCard"),
  ghModalAvatar: document.getElementById("ghModalAvatar"),
  ghModalName: document.getElementById("ghModalName"),
  ghModalHandle: document.getElementById("ghModalHandle"),
  ghSignOutBtn: document.getElementById("ghSignOutBtn"),
  ghOAuthBtn: document.getElementById("ghOAuthBtn"),
  ghOAuthStatusNote: document.getElementById("ghOAuthStatusNote"),
  ghOAuthSetupDetails: document.getElementById("ghOAuthSetupDetails"),
  ghSupabaseUrlInput: document.getElementById("ghSupabaseUrlInput"),
  ghSupabaseAnonKeyInput: document.getElementById("ghSupabaseAnonKeyInput"),
  ghOAuthClientIdInput: document.getElementById("ghOAuthClientIdInput"),
  ghOAuthExchangeInput: document.getElementById("ghOAuthExchangeInput"),
  ghAppwriteEndpointInput: document.getElementById("ghAppwriteEndpointInput"),
  ghAppwriteProjectInput: document.getElementById("ghAppwriteProjectInput"),
  ghRepoInput: document.getElementById("ghRepoInput"),
  ghBranchInput: document.getElementById("ghBranchInput"),
  ghTokenInput: document.getElementById("ghTokenInput"),
  saveGhSettingsBtn: document.getElementById("saveGhSettingsBtn"),

  toastContainer: document.getElementById("toastContainer"),
};

function showToast(message, type = "info") {
  const toast = document.createElement("div");
  toast.className = `toast ${type}`;
  toast.textContent = message;
  els.toastContainer.appendChild(toast);
  setTimeout(() => {
    toast.remove();
  }, 4200);
}

function formatBytes(bytes) {
  if (!bytes) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function slugify(str) {
  return (str || "model")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "model";
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function getCategoryInfo(categoryId) {
  return (
    state.categories.find((c) => c.id === categoryId) || {
      id: categoryId,
      name: categoryId,
    }
  );
}

function isSignedIn() {
  return Boolean(state.ghConfig.token && state.ghConfig.user?.login);
}

function updateAuthUI() {
  const user = state.ghConfig.user;
  if (isSignedIn()) {
    els.repoBadgeText.textContent = `@${user.login}`;
    els.ghNavAvatar.src = user.avatar_url;
    els.ghNavAvatarWrap.classList.remove("hidden");
    els.ghNavIcon.classList.add("hidden");

    els.uploadAuthGate.classList.add("hidden");
    els.uploadSignedBar.classList.remove("hidden");
    els.uploadUserAvatar.src = user.avatar_url;
    els.uploadUserName.textContent = `${user.name} (@${user.login})`;
    els.uploadRepoTarget.textContent = state.ghConfig.repo || "Set repository in Account / Repo";

    if (!els.upAuthor.value.trim()) {
      els.upAuthor.value = `@${user.login}`;
    }
  } else {
    els.repoBadgeText.textContent = "Login with GitHub";
    els.ghNavAvatarWrap.classList.add("hidden");
    els.ghNavIcon.classList.remove("hidden");

    els.uploadAuthGate.classList.remove("hidden");
    els.uploadSignedBar.classList.add("hidden");
  }
}

async function loadData() {
  try {
    const res = await fetch("data/catalog.json", { cache: "no-store" });
    if (!res.ok) throw new Error("Failed to load catalog.json");
    state.repoCatalog = await res.json();
  } catch (err) {
    console.error(err);
    showToast("Could not load catalog.json", "error");
  }

  try {
    state.localModels = await getAllLocalModels();
  } catch (err) {
    console.warn("IndexedDB unavailable:", err);
    state.localModels = [];
  }

  state.ghConfig = loadGithubConfig(state.repoCatalog.site || {});

  const urlParams = new URLSearchParams(window.location.search);
  const authStatus = urlParams.get("auth");
  if (authStatus) {
    window.history.replaceState(null, "", `${window.location.pathname}${window.location.hash}`);
    if (authStatus === "failed") {
      showToast("GitHub sign-in was cancelled or failed.", "error");
    }
  }

  try {
    const oauthResult = await consumeGithubOAuthCallback(state.ghConfig.oauthExchangeUrl);
    if (oauthResult) {
      saveGithubConfig({ ...state.ghConfig, token: oauthResult.token, user: oauthResult.user });
      state.ghConfig = loadGithubConfig(state.repoCatalog.site || {});
      showToast(`Signed in with GitHub as @${oauthResult.user.login}!`, "success");
    }
  } catch (err) {
    console.error(err);
    showToast(`GitHub OAuth failed: ${err.message}`, "error");
  }

  if (state.ghConfig.supabaseUrl && state.ghConfig.supabaseAnonKey) {
    try {
      const supaSession = await initSupabaseAuth({
        supabaseUrl: state.ghConfig.supabaseUrl,
        supabaseAnonKey: state.ghConfig.supabaseAnonKey,
        onSession: async ({ event, token, user }) => {
          if (event === "SIGNED_OUT") {
            saveGithubConfig({ ...state.ghConfig, token: "", user: null });
            state.ghConfig = loadGithubConfig(state.repoCatalog.site || {});
            updateAuthUI();
            return;
          }
          if (token) {
            const resolvedUser = user || (await fetchGithubUser(token).catch(() => null));
            if (resolvedUser) {
              saveGithubConfig({ ...state.ghConfig, token, user: resolvedUser });
              state.ghConfig = loadGithubConfig(state.repoCatalog.site || {});
              updateAuthUI();
              showToast(`Signed in with GitHub as @${resolvedUser.login}!`, "success");
            }
          }
        },
      });
      if (supaSession?.token) {
        const resolvedUser =
          supaSession.user || (await fetchGithubUser(supaSession.token).catch(() => null));
        if (resolvedUser) {
          saveGithubConfig({ ...state.ghConfig, token: supaSession.token, user: resolvedUser });
          state.ghConfig = loadGithubConfig(state.repoCatalog.site || {});
        }
      }
    } catch (err) {
      console.warn("Supabase auth init warning:", err);
    }
  }

  if (!state.ghConfig.token && state.ghConfig.appwriteEndpoint && state.ghConfig.appwriteProjectId) {
    const appwriteToken = await getAppwriteGithubToken({
      endpoint: state.ghConfig.appwriteEndpoint,
      projectId: state.ghConfig.appwriteProjectId,
    });
    if (appwriteToken) {
      try {
        const user = await fetchGithubUser(appwriteToken);
        saveGithubConfig({ ...state.ghConfig, token: appwriteToken, user });
        state.ghConfig = loadGithubConfig(state.repoCatalog.site || {});
        if (authStatus === "success") {
          showToast(`Signed in with GitHub as @${user.login}!`, "success");
        }
      } catch (err) {
        console.warn("Appwrite GitHub token check failed:", err);
      }
    }
  }

  if (state.ghConfig.token && !state.ghConfig.user) {
    try {
      state.ghConfig.user = await fetchGithubUser(state.ghConfig.token);
      saveGithubConfig(state.ghConfig);
    } catch {
      state.ghConfig.token = "";
      state.ghConfig.user = null;
      saveGithubConfig(state.ghConfig);
    }
  }

  updateAuthUI();
  rebuildCatalogState();
  renderAll();
  checkDeepLink();
}

function rebuildCatalogState() {
  const catMap = new Map();
  for (const cat of state.repoCatalog.categories || []) {
    catMap.set(cat.id, { ...cat });
  }

  for (const m of state.localModels) {
    if (m.category && !catMap.has(m.category)) {
      catMap.set(m.category, {
        id: m.category,
        name: m.customCategoryName || m.category,
      });
    }
  }

  for (const m of state.repoCatalog.models || []) {
    if (m.category && !catMap.has(m.category)) {
      catMap.set(m.category, {
        id: m.category,
        name: m.category,
      });
    }
  }

  state.categories = Array.from(catMap.values());
  const repoModels = (state.repoCatalog.models || []).map((m) => ({ ...m, isLocal: false }));
  const localModels = state.localModels.map((m) => ({ ...m, isLocal: true }));
  state.models = [...localModels, ...repoModels];
}

function getFilteredModels() {
  const q = state.searchQuery.trim().toLowerCase();
  const list = state.models.filter((m) => {
    if (state.activeCategory !== "all" && m.category !== state.activeCategory) return false;
    if (state.activeFormat !== "all" && (m.format || "").toUpperCase() !== state.activeFormat) return false;
    if (q) {
      const cat = getCategoryInfo(m.category);
      const haystack = [
        m.title,
        m.author,
        m.description,
        cat.name,
        ...(m.tags || []),
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });

  if (state.sortBy === "name") {
    list.sort((a, b) => a.title.localeCompare(b.title));
  } else if (state.sortBy === "size-asc") {
    list.sort((a, b) => (a.sizeBytes || 0) - (b.sizeBytes || 0));
  } else if (state.sortBy === "size-desc") {
    list.sort((a, b) => (b.sizeBytes || 0) - (a.sizeBytes || 0));
  } else {
    list.sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
  }

  return list;
}

function renderAll() {
  els.statModels.textContent = String(state.models.length);
  els.statCategories.textContent = String(state.categories.length);
  els.statLocal.textContent = String(state.localModels.length);

  renderCategoryPills();
  renderUploadCategories();
  renderGrid();
}

function renderCategoryPills() {
  const counts = new Map();
  for (const m of state.models) {
    counts.set(m.category, (counts.get(m.category) || 0) + 1);
  }

  const pills = [
    `<button type="button" class="cat-pill ${state.activeCategory === "all" ? "active" : ""}" data-cat="all">
      <span>All Models</span>
      <span class="cat-count">${state.models.length}</span>
    </button>`,
  ];

  for (const cat of state.categories) {
    const count = counts.get(cat.id) || 0;
    pills.push(
      `<button type="button" class="cat-pill ${state.activeCategory === cat.id ? "active" : ""}" data-cat="${escapeHtml(cat.id)}">
        <span>${escapeHtml(cat.name)}</span>
        <span class="cat-count">${count}</span>
      </button>`,
    );
  }

  els.categoryPills.innerHTML = pills.join("");
}

function renderUploadCategories() {
  els.upCategory.innerHTML = state.categories
    .map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}</option>`)
    .join("");
}

function renderGrid() {
  const filtered = getFilteredModels();
  const hasFilters =
    state.activeCategory !== "all" || state.activeFormat !== "all" || state.searchQuery.trim() !== "";

  els.clearFiltersBtn.classList.toggle("hidden", !hasFilters);
  els.resultsCount.textContent = `Showing ${filtered.length} of ${state.models.length} assets`;

  if (filtered.length === 0) {
    els.modelsGrid.innerHTML = "";
    els.emptyState.classList.remove("hidden");
    return;
  }

  els.emptyState.classList.add("hidden");
  els.modelsGrid.innerHTML = filtered
    .map((model) => {
      const cat = getCategoryInfo(model.category);
      const thumbSrc = model.thumbnailDataUrl || model.thumbnail || "";
      const previewable = canPreviewFormat(model.format);
      const tagsHtml = (model.tags || [])
        .slice(0, 4)
        .map((t) => `<button type="button" class="tag-chip" data-tag="${escapeHtml(t)}">#${escapeHtml(t)}</button>`)
        .join("");

      const thumbHtml = thumbSrc
        ? `<img class="card-thumb-img" src="${escapeHtml(thumbSrc)}" alt="${escapeHtml(model.title)} preview" loading="lazy" />`
        : `<div class="card-thumb-placeholder">
             <span class="fallback-ext">.${escapeHtml((model.format || "FILE").toUpperCase())}</span>
             <span class="static-card-sub">${previewable ? "Click Inspect 3D to view" : "Downloadable asset"}</span>
           </div>`;

      return `
        <article class="model-card" data-id="${escapeHtml(model.id)}">
          <div class="card-thumb-wrap" data-action="preview" data-id="${escapeHtml(model.id)}">
            ${thumbHtml}
            <div class="card-badges">
              <span class="badge badge-format">${escapeHtml(model.format || "GLB")}</span>
              ${
                model.isLocal
                  ? `<span class="badge badge-source">Local Draft</span>`
                  : `<span class="badge badge-category">${escapeHtml(cat.name)}</span>`
              }
            </div>
          </div>
          <div class="card-body">
            <div class="card-title-row">
              <h3 class="card-title" data-action="preview" data-id="${escapeHtml(model.id)}">${escapeHtml(model.title)}</h3>
              <span class="card-size">${formatBytes(model.sizeBytes)}</span>
            </div>
            <div class="card-meta">
              <span>by ${escapeHtml(model.author || "Community")}</span>
              <span>${model.triangles ? `${model.triangles.toLocaleString()} tris` : escapeHtml(cat.name)}</span>
            </div>
            <div class="card-tags">${tagsHtml}</div>
            <div class="card-actions">
              <button type="button" class="btn btn-secondary" data-action="preview" data-id="${escapeHtml(model.id)}">
                ${previewable ? "Inspect 3D" : "Details"}
              </button>
              <button type="button" class="btn btn-primary" data-action="download" data-id="${escapeHtml(model.id)}">Download</button>
            </div>
          </div>
        </article>
      `;
    })
    .join("");
}

// Download helper
async function downloadModel(model) {
  try {
    let blob;
    let filename = model.fileName || `${slugify(model.title)}.${(model.format || "glb").toLowerCase()}`;
    if (model.isLocal && model.fileBuffer) {
      blob = new Blob([model.fileBuffer], { type: "application/octet-stream" });
    } else {
      const parts = model.file.split("/");
      filename = parts[parts.length - 1] || filename;
      const res = await fetch(encodeURI(model.file));
      if (!res.ok) throw new Error("Download failed");
      blob = await res.blob();
    }

    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(`Downloading ${filename}`, "success");
  } catch (err) {
    console.error(err);
    showToast(`Failed to download ${model.title}`, "error");
  }
}

// Viewer Modal
async function openViewer(modelId) {
  const model = state.models.find((m) => m.id === modelId);
  if (!model) return;
  state.activeModel = model;

  const cat = getCategoryInfo(model.category);
  const previewable = canPreviewFormat(model.format);

  els.viewerTitle.textContent = model.title;
  els.viewerAuthor.textContent = model.author || "Community Creator";
  els.viewerDescription.textContent = model.description || "Community-contributed asset on 3DHeaven.";
  els.viewerFormatBadge.textContent = model.format || "GLB";
  els.viewerCategoryBadge.textContent = cat.name;
  els.viewerLocalBadge.classList.toggle("hidden", !model.isLocal);
  els.viewerDeleteLocalBtn.classList.toggle("hidden", !model.isLocal);

  els.viewerTags.innerHTML = (model.tags || [])
    .map((t) => `<span class="tag-chip">#${escapeHtml(t)}</span>`)
    .join("");

  els.statTriangles.textContent = model.triangles ? model.triangles.toLocaleString() : "—";
  els.statVertices.textContent = model.vertices ? model.vertices.toLocaleString() : "—";
  els.statMeshes.textContent = "—";
  els.statSize.textContent = formatBytes(model.sizeBytes);
  els.statLicense.textContent = model.license || "CC0-1.0";
  els.statDate.textContent = model.createdAt || "—";

  els.vpAnimControls.classList.add("hidden");
  els.viewerModal.classList.remove("hidden");
  window.history.replaceState(null, "", `#model=${encodeURIComponent(model.id)}`);

  if (!previewable) {
    els.viewerLoading.classList.add("hidden");
    els.viewerCanvasContainer.innerHTML = `
      <div class="upload-file-fallback">
        <div class="fallback-ext">.${escapeHtml(model.format || "FILE")}</div>
        <p>${escapeHtml(model.title)}</p>
        <span>Browser 3D viewport supports GLB, GLTF, OBJ, STL, FBX, and PLY. Click Download File to open this asset in your 3D software.</span>
      </div>
    `;
    return;
  }

  els.viewerLoading.classList.remove("hidden");
  els.viewerLoadingText.textContent = `Loading ${model.title}...`;

  if (!mainViewport) {
    mainViewport = new ModelViewport(els.viewerCanvasContainer, { autoRotate: true });
  } else {
    if (!els.viewerCanvasContainer.contains(mainViewport.renderer.domElement)) {
      els.viewerCanvasContainer.innerHTML = "";
      els.viewerCanvasContainer.appendChild(mainViewport.renderer.domElement);
    }
    mainViewport.resize();
  }

  try {
    const source = model.isLocal
      ? { buffer: model.fileBuffer.slice(0), format: model.format }
      : { url: encodeURI(model.file), format: model.format };

    const info = await mainViewport.loadModel(source);
    els.statTriangles.textContent = info.triangles.toLocaleString();
    els.statVertices.textContent = info.vertices.toLocaleString();
    els.statMeshes.textContent = String(info.meshes);

    if (info.animations.length > 0) {
      els.vpAnimControls.classList.remove("hidden");
      els.vpAnimSelect.innerHTML = info.animations
        .map((a) => `<option value="${a.index}">${escapeHtml(a.name)}</option>`)
        .join("");
      els.vpAnimToggle.classList.add("active");
      els.vpAnimToggle.textContent = "⏸ Anim";
    }
  } catch (err) {
    console.error(err);
    showToast(`Could not load 3D model: ${err.message}`, "error");
    els.viewerCanvasContainer.innerHTML = `
      <div class="upload-file-fallback">
        <div class="fallback-ext">ERROR</div>
        <p>Could not load ${escapeHtml(model.title)}</p>
        <span>${escapeHtml(err.message)}. Make sure the local server or GitHub Pages site is running.</span>
      </div>
    `;
  } finally {
    els.viewerLoading.classList.add("hidden");
  }
}

function closeViewer() {
  els.viewerModal.classList.add("hidden");
  if (mainViewport) mainViewport.clearModel();
  state.activeModel = null;
  if (window.location.hash.startsWith("#model=")) {
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
  }
}

function checkDeepLink() {
  const hash = window.location.hash;
  if (hash.startsWith("#model=")) {
    const id = decodeURIComponent(hash.slice("#model=".length));
    if (state.models.some((m) => m.id === id)) {
      openViewer(id);
    }
  }
}

// Upload Modal
function openUploadModal() {
  updateAuthUI();
  els.uploadModal.classList.remove("hidden");
  if (uploadViewport && state.uploadPreviewable) uploadViewport.resize();
}

function closeUploadModal() {
  els.uploadModal.classList.add("hidden");
}

function resetUploadFile() {
  state.uploadFile = null;
  state.uploadBuffer = null;
  state.uploadThumbDataUrl = null;
  state.uploadThumbExt = "png";
  state.uploadPreviewable = true;
  els.modelFileInput.value = "";
  els.customThumbInput.value = "";
  els.dropzonePrompt.classList.remove("hidden");
  els.uploadPreviewWrap.classList.add("hidden");
  els.uploadOptional3dRow.classList.add("hidden");
  els.uploadCanvasWrap.classList.add("hidden");
  els.imageDropPrompt.classList.remove("hidden");
  els.thumbPreviewRow.classList.add("hidden");
  if (uploadViewport) uploadViewport.clearModel();
}

async function handleSelectedFile(file) {
  if (!file) return;
  const parts = file.name.split(".");
  const ext = parts.length > 1 ? parts.pop().toUpperCase() : "FILE";

  try {
    const buffer = await file.arrayBuffer();
    state.uploadFile = file;
    state.uploadBuffer = buffer;
    state.uploadFormat = ext;
    state.uploadStats = { triangles: 0, vertices: 0, meshes: 0 };
    state.uploadPreviewable = canPreviewFormat(ext);

    els.dropzonePrompt.classList.add("hidden");
    els.uploadPreviewWrap.classList.remove("hidden");
    els.selectedExtBadge.textContent = `.${ext}`;
    els.uploadFileName.textContent = file.name;
    els.uploadFileMeta.textContent = `${ext} • ${formatBytes(file.size)}`;
    els.uploadCanvasWrap.classList.add("hidden");
    els.uploadOptional3dRow.classList.toggle("hidden", !state.uploadPreviewable);

    if (!els.upTitle.value.trim()) {
      const cleanName = file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ");
      els.upTitle.value = cleanName.replace(/\b\w/g, (c) => c.toUpperCase());
    }

    showToast(`Model selected: ${file.name}. Now upload a preview image in Step 2.`, "success");
  } catch (err) {
    console.error(err);
    showToast(`Could not read ${file.name}: ${err.message}`, "error");
  }
}

async function handleToggleUpload3dPreview() {
  if (!state.uploadBuffer || !state.uploadPreviewable) return;
  const opening = els.uploadCanvasWrap.classList.contains("hidden");
  if (!opening) {
    els.uploadCanvasWrap.classList.add("hidden");
    els.toggleUpload3dBtn.textContent = "Optional: Snap Image from 3D";
    return;
  }

  els.uploadCanvasWrap.classList.remove("hidden");
  els.toggleUpload3dBtn.textContent = "Hide 3D Preview";

  if (!uploadViewport) {
    uploadViewport = new ModelViewport(els.uploadCanvasContainer, {
      autoRotate: false,
      preserveDrawingBuffer: true,
    });
  } else {
    uploadViewport.resize();
  }

  try {
    const stats = await uploadViewport.loadModel({
      buffer: state.uploadBuffer.slice(0),
      format: state.uploadFormat,
    });
    state.uploadStats = stats;
  } catch (err) {
    showToast(`Could not preview 3D file: ${err.message}`, "error");
  }
}

function captureUploadThumbnail() {
  if (!uploadViewport || !state.uploadPreviewable) return;
  const dataUrl = uploadViewport.captureSnapshot(640, 480);
  state.uploadThumbDataUrl = dataUrl;
  state.uploadThumbExt = "png";
  els.capturedThumbImg.src = dataUrl;
  els.imageMetaText.textContent = "snapped-preview.png";
  els.imageDropPrompt.classList.add("hidden");
  els.thumbPreviewRow.classList.remove("hidden");
  showToast("Preview image snapped from 3D!", "success");
}

function handleCustomThumbUpload(file) {
  if (!file) return;
  const extMatch = file.name.split(".").pop()?.toLowerCase();
  const ext = ["png", "jpg", "jpeg", "webp"].includes(extMatch) ? (extMatch === "jpeg" ? "jpg" : extMatch) : "png";
  const reader = new FileReader();
  reader.onload = () => {
    state.uploadThumbDataUrl = reader.result;
    state.uploadThumbExt = ext;
    els.capturedThumbImg.src = reader.result;
    els.imageMetaText.textContent = `${file.name} (${formatBytes(file.size)})`;
    els.imageDropPrompt.classList.add("hidden");
    els.thumbPreviewRow.classList.remove("hidden");
    showToast("Preview image attached!", "success");
  };
  reader.readAsDataURL(file);
}

function buildModelMetadataFromForm() {
  if (!state.uploadBuffer || !state.uploadFile) {
    throw new Error("Step 1: Please upload a 3D model file first.");
  }
  if (!state.uploadThumbDataUrl) {
    throw new Error("Step 2: Please upload a preview image for this model.");
  }
  const title = els.upTitle.value.trim();
  const author = els.upAuthor.value.trim() || (state.ghConfig.user ? `@${state.ghConfig.user.login}` : "");
  if (!title) throw new Error("Please enter a title.");
  if (!author) throw new Error("Please enter a creator name or sign in with GitHub.");

  const customName = els.upCustomCategory.value.trim();
  let categoryId = els.upCategory.value;
  let customCategory = null;

  if (customName) {
    categoryId = slugify(customName);
    customCategory = {
      id: categoryId,
      name: customName,
      description: `Community category: ${customName}`,
    };
  }

  const slug = slugify(title);
  const extLower = state.uploadFormat.toLowerCase();
  const thumbExt = state.uploadThumbExt || "png";
  const tags = els.upTags.value
    .split(",")
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);

  return {
    id: `${slug}-${Date.now().toString(36).slice(-4)}`,
    slug,
    title,
    category: categoryId,
    customCategory,
    customCategoryName: customName || null,
    author,
    description: els.upDescription.value.trim(),
    tags: tags.length ? tags : [categoryId, extLower],
    format: state.uploadFormat,
    file: `assets/models/${slug}.${extLower}`,
    thumbnail: `assets/thumbnails/${slug}.${thumbExt}`,
    fileName: `${slug}.${extLower}`,
    sizeBytes: state.uploadBuffer.byteLength,
    triangles: state.uploadStats.triangles || 0,
    vertices: state.uploadStats.vertices || 0,
    license: els.upLicense.value,
    createdAt: new Date().toISOString().slice(0, 10),
  };
}

async function handlePublishLocal(e) {
  e.preventDefault();
  try {
    const meta = buildModelMetadataFromForm();
    await saveLocalModel({
      ...meta,
      fileBuffer: state.uploadBuffer,
      thumbnailDataUrl: state.uploadThumbDataUrl,
      isLocal: true,
    });

    state.localModels = await getAllLocalModels();
    rebuildCatalogState();
    state.activeCategory = meta.category;
    renderAll();
    closeUploadModal();
    els.uploadForm.reset();
    resetUploadFile();
    showToast(`Saved "${meta.title}" locally!`, "success");
  } catch (err) {
    showToast(err.message, "error");
  }
}

async function handlePublishGithub() {
  if (!isSignedIn()) {
    openGithubModal();
    showToast("Please sign in with GitHub to upload files.", "info");
    return;
  }

  if (!state.ghConfig.repo) {
    openGithubModal();
    showToast("Enter your target GitHub repository (owner/repo).", "info");
    return;
  }

  try {
    const meta = buildModelMetadataFromForm();

    els.publishGithubBtn.disabled = true;
    els.publishGithubBtn.textContent = "Uploading...";

    const result = await publishModelToGithub({
      repo: state.ghConfig.repo,
      branch: state.ghConfig.branch,
      token: state.ghConfig.token,
      modelEntry: meta,
      fileBuffer: state.uploadBuffer,
      thumbnailDataUrl: state.uploadThumbDataUrl,
      onProgress: (msg) => {
        els.publishGithubBtn.textContent = msg;
      },
    });

    closeUploadModal();
    els.uploadForm.reset();
    resetUploadFile();

    if (result.mode === "pr") {
      showToast("Pull Request created on GitHub!", "success");
      window.open(result.url, "_blank", "noopener");
    } else {
      showToast("Uploaded directly to GitHub repo!", "success");
      window.open(result.url, "_blank", "noopener");
    }
  } catch (err) {
    console.error(err);
    showToast(`GitHub upload failed: ${err.message}`, "error");
  } finally {
    els.publishGithubBtn.disabled = false;
    els.publishGithubBtn.textContent = "Upload to GitHub";
  }
}

function handleExportPack() {
  try {
    const meta = buildModelMetadataFromForm();
    const cleanJson = {
      id: meta.slug,
      title: meta.title,
      category: meta.category,
      author: meta.author,
      description: meta.description,
      tags: meta.tags,
      format: meta.format,
      file: meta.file,
      thumbnail: meta.thumbnail,
      sizeBytes: meta.sizeBytes,
      triangles: meta.triangles,
      vertices: meta.vertices,
      license: meta.license,
      createdAt: meta.createdAt,
    };

    const jsonBlob = new Blob([JSON.stringify(cleanJson, null, 2)], { type: "application/json" });
    const jsonUrl = URL.createObjectURL(jsonBlob);
    const a = document.createElement("a");
    a.href = jsonUrl;
    a.download = `${meta.slug}-catalog-entry.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(jsonUrl), 1000);

    const issueUrl = buildGithubIssueSubmissionUrl(state.ghConfig.repo, cleanJson);
    if (issueUrl) {
      window.open(issueUrl, "_blank", "noopener");
      showToast("Downloaded catalog JSON & opened GitHub submission!", "success");
    } else {
      showToast("Downloaded catalog-entry.json!", "success");
    }
  } catch (err) {
    showToast(err.message, "error");
  }
}

// GitHub Login Modal
function hasOAuthConfigured(cfg = state.ghConfig) {
  return Boolean(
    (cfg.supabaseUrl && cfg.supabaseAnonKey) ||
    (cfg.appwriteEndpoint && cfg.appwriteProjectId) ||
    (cfg.oauthClientId && cfg.oauthExchangeUrl),
  );
}

function openGithubModal() {
  els.ghRepoInput.value = state.ghConfig.repo || "";
  els.ghBranchInput.value = state.ghConfig.branch || "main";
  els.ghSupabaseUrlInput.value = state.ghConfig.supabaseUrl || "";
  els.ghSupabaseAnonKeyInput.value = state.ghConfig.supabaseAnonKey || "";
  els.ghAppwriteEndpointInput.value = state.ghConfig.appwriteEndpoint || "https://cloud.appwrite.io/v1";
  els.ghAppwriteProjectInput.value = state.ghConfig.appwriteProjectId || "";
  els.ghOAuthClientIdInput.value = state.ghConfig.oauthClientId || "";
  els.ghOAuthExchangeInput.value = state.ghConfig.oauthExchangeUrl || "";
  els.ghTokenInput.value = state.ghConfig.token || "";

  els.ghOAuthStatusNote.textContent = hasOAuthConfigured()
    ? "Redirects cleanly to GitHub to authorize your account—no token copy-pasting needed."
    : "Site owner: paste your Supabase Project URL & Anon Key below to enable 1-click GitHub login.";

  if (isSignedIn()) {
    els.ghProfileCard.classList.remove("hidden");
    els.ghModalAvatar.src = state.ghConfig.user.avatar_url;
    els.ghModalName.textContent = state.ghConfig.user.name;
    els.ghModalHandle.textContent = `@${state.ghConfig.user.login}`;
  } else {
    els.ghProfileCard.classList.add("hidden");
  }

  els.githubModal.classList.remove("hidden");
}

function closeGithubModal() {
  els.githubModal.classList.add("hidden");
}

async function handleContinueWithGithub() {
  const supabaseUrl = els.ghSupabaseUrlInput.value.trim() || state.ghConfig.supabaseUrl;
  const supabaseAnonKey = els.ghSupabaseAnonKeyInput.value.trim() || state.ghConfig.supabaseAnonKey;
  const appwriteEndpoint =
    els.ghAppwriteEndpointInput.value.trim() || state.ghConfig.appwriteEndpoint || "https://cloud.appwrite.io/v1";
  const appwriteProjectId = els.ghAppwriteProjectInput.value.trim() || state.ghConfig.appwriteProjectId;
  const clientId = els.ghOAuthClientIdInput.value.trim() || state.ghConfig.oauthClientId;
  const exchangeUrl = els.ghOAuthExchangeInput.value.trim() || state.ghConfig.oauthExchangeUrl;

  saveGithubConfig({
    ...state.ghConfig,
    repo: els.ghRepoInput.value.trim() || state.ghConfig.repo,
    branch: els.ghBranchInput.value.trim() || state.ghConfig.branch,
    supabaseUrl,
    supabaseAnonKey,
    appwriteEndpoint,
    appwriteProjectId,
    oauthClientId: clientId,
    oauthExchangeUrl: exchangeUrl,
  });
  state.ghConfig = loadGithubConfig(state.repoCatalog.site || {});

  if (supabaseUrl && supabaseAnonKey) {
    try {
      await startSupabaseGithubOAuth({ supabaseUrl, supabaseAnonKey });
    } catch (err) {
      showToast(`Supabase GitHub OAuth failed: ${err.message}`, "error");
    }
    return;
  }

  if (appwriteEndpoint && appwriteProjectId) {
    try {
      await startAppwriteGithubOAuth({ endpoint: appwriteEndpoint, projectId: appwriteProjectId });
    } catch (err) {
      showToast(`Appwrite GitHub OAuth failed: ${err.message}`, "error");
    }
    return;
  }

  if (clientId && exchangeUrl) {
    try {
      const result = await startGithubOAuth({ clientId, scope: "public_repo", preferPopup: true });
      if (result?.token && result?.user) {
        saveGithubConfig({ ...state.ghConfig, token: result.token, user: result.user });
        state.ghConfig = loadGithubConfig(state.repoCatalog.site || {});
        updateAuthUI();
        closeGithubModal();
        showToast(`Signed in with GitHub as @${result.user.login}!`, "success");
      }
    } catch (err) {
      showToast(`GitHub OAuth failed: ${err.message}`, "error");
    }
    return;
  }

  els.ghOAuthSetupDetails.open = true;
  showToast("Add your Supabase URL & Anon Key below to enable 1-click GitHub login.", "info");
}

function handleNavbarGithubClick() {
  if (!isSignedIn() && hasOAuthConfigured()) {
    handleContinueWithGithub();
    return;
  }
  openGithubModal();
}

async function handleGithubSignInSave() {
  const token = els.ghTokenInput.value.trim();
  const repo = els.ghRepoInput.value.trim();
  const branch = els.ghBranchInput.value.trim() || "main";
  const supabaseUrl = els.ghSupabaseUrlInput.value.trim();
  const supabaseAnonKey = els.ghSupabaseAnonKeyInput.value.trim();
  const appwriteEndpoint = els.ghAppwriteEndpointInput.value.trim() || "https://cloud.appwrite.io/v1";
  const appwriteProjectId = els.ghAppwriteProjectInput.value.trim();
  const oauthClientId = els.ghOAuthClientIdInput.value.trim();
  const oauthExchangeUrl = els.ghOAuthExchangeInput.value.trim();

  if (!token) {
    saveGithubConfig({
      repo,
      branch,
      supabaseUrl,
      supabaseAnonKey,
      appwriteEndpoint,
      appwriteProjectId,
      oauthClientId,
      oauthExchangeUrl,
      token: "",
      user: null,
    });
    state.ghConfig = loadGithubConfig(state.repoCatalog.site || {});
    updateAuthUI();
    closeGithubModal();
    showToast("Supabase / GitHub settings saved.", "success");
    return;
  }

  els.saveGhSettingsBtn.disabled = true;
  els.saveGhSettingsBtn.textContent = "Verifying...";

  try {
    const user = await fetchGithubUser(token);
    saveGithubConfig({
      repo,
      branch,
      supabaseUrl,
      supabaseAnonKey,
      appwriteEndpoint,
      appwriteProjectId,
      oauthClientId,
      oauthExchangeUrl,
      token,
      user,
    });
    state.ghConfig = loadGithubConfig(state.repoCatalog.site || {});
    updateAuthUI();
    closeGithubModal();
    showToast(`Signed in to 3DHeaven as @${user.login}!`, "success");
  } catch (err) {
    showToast(`GitHub sign-in failed: ${err.message}`, "error");
  } finally {
    els.saveGhSettingsBtn.disabled = false;
    els.saveGhSettingsBtn.textContent = "Save Config";
  }
}

async function handleGithubSignOut() {
  const supabaseUrl = els.ghSupabaseUrlInput.value.trim() || state.ghConfig.supabaseUrl;
  const supabaseAnonKey = els.ghSupabaseAnonKeyInput.value.trim() || state.ghConfig.supabaseAnonKey;
  const appwriteEndpoint = els.ghAppwriteEndpointInput.value.trim() || state.ghConfig.appwriteEndpoint;
  const appwriteProjectId = els.ghAppwriteProjectInput.value.trim() || state.ghConfig.appwriteProjectId;

  await Promise.all([
    signOutSupabase({ supabaseUrl, supabaseAnonKey }),
    signOutAppwrite({ endpoint: appwriteEndpoint, projectId: appwriteProjectId }),
  ]);

  saveGithubConfig({
    repo: els.ghRepoInput.value.trim(),
    branch: els.ghBranchInput.value.trim() || "main",
    supabaseUrl,
    supabaseAnonKey,
    appwriteEndpoint,
    appwriteProjectId,
    oauthClientId: els.ghOAuthClientIdInput.value.trim(),
    oauthExchangeUrl: els.ghOAuthExchangeInput.value.trim(),
    token: "",
    user: null,
  });
  state.ghConfig = loadGithubConfig(state.repoCatalog.site || {});
  els.ghTokenInput.value = "";
  els.ghProfileCard.classList.add("hidden");
  updateAuthUI();
  showToast("Signed out of GitHub.", "info");
}

function bindEvents() {
  els.searchInput.addEventListener("input", (e) => {
    state.searchQuery = e.target.value;
    renderGrid();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "/" && document.activeElement.tagName !== "INPUT" && document.activeElement.tagName !== "TEXTAREA") {
      e.preventDefault();
      els.searchInput.focus();
    } else if (e.key === "Escape") {
      if (!els.viewerModal.classList.contains("hidden")) closeViewer();
      if (!els.uploadModal.classList.contains("hidden")) closeUploadModal();
      if (!els.githubModal.classList.contains("hidden")) closeGithubModal();
    }
  });

  els.categoryPills.addEventListener("click", (e) => {
    const btn = e.target.closest(".cat-pill");
    if (!btn) return;
    state.activeCategory = btn.dataset.cat;
    renderCategoryPills();
    renderGrid();
  });

  els.formatFilter.addEventListener("change", (e) => {
    state.activeFormat = e.target.value;
    renderGrid();
  });

  els.sortSelect.addEventListener("change", (e) => {
    state.sortBy = e.target.value;
    renderGrid();
  });

  els.clearFiltersBtn.addEventListener("click", () => {
    state.activeCategory = "all";
    state.activeFormat = "all";
    state.searchQuery = "";
    els.searchInput.value = "";
    els.formatFilter.value = "all";
    renderCategoryPills();
    renderGrid();
  });

  els.modelsGrid.addEventListener("click", (e) => {
    const tagBtn = e.target.closest(".tag-chip");
    if (tagBtn) {
      state.searchQuery = tagBtn.dataset.tag;
      els.searchInput.value = state.searchQuery;
      renderGrid();
      return;
    }

    const actionEl = e.target.closest("[data-action]");
    if (!actionEl) return;
    const { action, id } = actionEl.dataset;
    const model = state.models.find((m) => m.id === id);
    if (!model) return;

    if (action === "preview") openViewer(id);
    if (action === "download") downloadModel(model);
  });

  // Viewer controls
  els.closeViewerBtn.addEventListener("click", closeViewer);
  els.viewerModal.addEventListener("click", (e) => {
    if (e.target === els.viewerModal) closeViewer();
  });

  els.vpAutoRotate.addEventListener("click", () => {
    const active = els.vpAutoRotate.classList.toggle("active");
    mainViewport?.setAutoRotate(active);
  });

  els.vpWireframe.addEventListener("click", () => {
    const active = els.vpWireframe.classList.toggle("active");
    mainViewport?.setWireframe(active);
  });

  els.vpGrid.addEventListener("click", () => {
    const active = els.vpGrid.classList.toggle("active");
    mainViewport?.setGridVisible(active);
  });

  els.vpResetCam.addEventListener("click", () => mainViewport?.resetCamera());

  els.vpLighting.addEventListener("change", (e) => {
    mainViewport?.setLightingPreset(e.target.value);
  });

  els.vpAnimSelect.addEventListener("change", (e) => {
    mainViewport?.playAnimation(Number(e.target.value));
    els.vpAnimToggle.classList.add("active");
    els.vpAnimToggle.textContent = "⏸ Anim";
  });

  els.vpAnimToggle.addEventListener("click", () => {
    const playing = mainViewport?.toggleAnimation();
    els.vpAnimToggle.classList.toggle("active", playing);
    els.vpAnimToggle.textContent = playing ? "⏸ Anim" : "▶ Anim";
  });

  els.viewerDownloadBtn.addEventListener("click", () => {
    if (state.activeModel) downloadModel(state.activeModel);
  });

  els.viewerCopyLinkBtn.addEventListener("click", async () => {
    if (!state.activeModel) return;
    const url = `${window.location.origin}${window.location.pathname}#model=${encodeURIComponent(state.activeModel.id)}`;
    try {
      await navigator.clipboard.writeText(url);
      showToast("Direct link copied to clipboard!", "success");
    } catch {
      showToast(url, "info");
    }
  });

  els.viewerDeleteLocalBtn.addEventListener("click", async () => {
    if (!state.activeModel?.isLocal) return;
    const id = state.activeModel.id;
    await deleteLocalModel(id);
    state.localModels = await getAllLocalModels();
    rebuildCatalogState();
    closeViewer();
    renderAll();
    showToast("Removed local draft.", "info");
  });

  // Upload modal
  els.openUploadBtn.addEventListener("click", openUploadModal);
  els.emptyUploadBtn.addEventListener("click", openUploadModal);
  els.footerUploadLink.addEventListener("click", (e) => {
    e.preventDefault();
    openUploadModal();
  });
  els.closeUploadBtn.addEventListener("click", closeUploadModal);
  els.uploadModal.addEventListener("click", (e) => {
    if (e.target === els.uploadModal) closeUploadModal();
  });

  els.uploadLoginPromptBtn.addEventListener("click", handleNavbarGithubClick);
  els.uploadSwitchAccountBtn.addEventListener("click", openGithubModal);

  els.dropzonePrompt.addEventListener("click", () => els.modelFileInput.click());
  els.changeFileBtn.addEventListener("click", () => els.modelFileInput.click());
  els.modelFileInput.addEventListener("change", (e) => handleSelectedFile(e.target.files?.[0]));
  els.toggleUpload3dBtn.addEventListener("click", handleToggleUpload3dPreview);

  els.imageDropPrompt.addEventListener("click", () => els.customThumbInput.click());
  els.changeImageBtn.addEventListener("click", () => els.customThumbInput.click());
  els.customThumbInput.addEventListener("change", (e) => handleCustomThumbUpload(e.target.files?.[0]));

  els.imageDropzone.addEventListener("dragover", (e) => {
    e.preventDefault();
    els.imageDropzone.classList.add("dragover");
  });
  els.imageDropzone.addEventListener("dragleave", () => {
    els.imageDropzone.classList.remove("dragover");
  });
  els.imageDropzone.addEventListener("drop", (e) => {
    e.preventDefault();
    els.imageDropzone.classList.remove("dragover");
    handleCustomThumbUpload(e.dataTransfer.files?.[0]);
  });

  els.uploadDropzone.addEventListener("dragover", (e) => {
    e.preventDefault();
    els.uploadDropzone.classList.add("dragover");
  });
  els.uploadDropzone.addEventListener("dragleave", () => {
    els.uploadDropzone.classList.remove("dragover");
  });
  els.uploadDropzone.addEventListener("drop", (e) => {
    e.preventDefault();
    els.uploadDropzone.classList.remove("dragover");
    handleSelectedFile(e.dataTransfer.files?.[0]);
  });

  els.captureThumbBtn.addEventListener("click", captureUploadThumbnail);
  els.uploadForm.addEventListener("submit", handlePublishLocal);
  els.publishGithubBtn.addEventListener("click", handlePublishGithub);
  els.exportPackBtn.addEventListener("click", handleExportPack);

  // GitHub modal
  els.githubSettingsBtn.addEventListener("click", handleNavbarGithubClick);
  els.footerRepoLink.addEventListener("click", (e) => {
    e.preventDefault();
    handleNavbarGithubClick();
  });
  els.closeGithubBtn.addEventListener("click", closeGithubModal);
  els.closeGithubFooterBtn.addEventListener("click", closeGithubModal);
  els.githubModal.addEventListener("click", (e) => {
    if (e.target === els.githubModal) closeGithubModal();
  });

  els.ghOAuthBtn.addEventListener("click", handleContinueWithGithub);
  els.saveGhSettingsBtn.addEventListener("click", handleGithubSignInSave);
  els.ghSignOutBtn.addEventListener("click", handleGithubSignOut);
}

bindEvents();
loadData();
