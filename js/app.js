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
import {
  fetchSupabaseCatalog,
  fetchSupabaseLikes,
  toggleModelLike,
  uploadModelToHuggingFace,
  uploadThumbnailToHuggingFace,
  updateCloudModel,
  deleteCloudModel,
} from "./supabase-db.js";

const ADMIN_HANDLES = new Set(["jainarham873-glitch"]);
const BASE_PAGE_TITLE = "3D Heaven (3DHeaven) — Free Community 3D Models, GLB & Asset Vault";

const state = {
  repoCatalog: { site: {}, categories: [], models: [] },
  cloudCategories: [],
  cloudModels: [],
  cloudLoaded: false,
  likeCounts: {},
  likedModelIds: new Set(),
  localModels: [],
  categories: [],
  models: [],
  activeCategory: "all",
  activeFormat: "all",
  sortBy: "newest",
  searchQuery: "",
  hasSupabaseSession: false,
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
  editingModelId: null,
  editThumbDataUrl: null,
  editThumbExt: "png",
};

let mainViewport = null;
let uploadViewport = null;

// DOM references
const els = {
  searchForm: document.getElementById("searchForm"),
  searchInput: document.getElementById("searchInput"),
  searchBtn: document.getElementById("searchBtn"),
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
  viewerLikeBtn: document.getElementById("viewerLikeBtn"),
  viewerCopyLinkBtn: document.getElementById("viewerCopyLinkBtn"),
  viewerEditBtn: document.getElementById("viewerEditBtn"),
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

  // GitHub Login & Profile Modal
  githubModal: document.getElementById("githubModal"),
  githubModalTitle: document.getElementById("githubModalTitle"),
  githubModalSubtitle: document.getElementById("githubModalSubtitle"),
  githubSettingsBtn: document.getElementById("githubSettingsBtn"),
  footerRepoLink: document.getElementById("footerRepoLink"),
  closeGithubBtn: document.getElementById("closeGithubBtn"),
  closeGithubFooterBtn: document.getElementById("closeGithubFooterBtn"),
  ghProfileCard: document.getElementById("ghProfileCard"),
  ghModalAvatar: document.getElementById("ghModalAvatar"),
  ghModalName: document.getElementById("ghModalName"),
  ghModalHandle: document.getElementById("ghModalHandle"),
  ghSignOutBtn: document.getElementById("ghSignOutBtn"),
  ghOauthHero: document.getElementById("ghOauthHero"),
  ghOAuthBtn: document.getElementById("ghOAuthBtn"),
  ghOAuthStatusNote: document.getElementById("ghOAuthStatusNote"),
  userUploadsSection: document.getElementById("userUploadsSection"),
  userUploadsCount: document.getElementById("userUploadsCount"),
  userUploadsList: document.getElementById("userUploadsList"),

  // Admin Edit Model Modal
  editModelModal: document.getElementById("editModelModal"),
  editModelForm: document.getElementById("editModelForm"),
  closeEditModalBtn: document.getElementById("closeEditModalBtn"),
  cancelEditModelBtn: document.getElementById("cancelEditModelBtn"),
  editTitle: document.getElementById("editTitle"),
  editCategory: document.getElementById("editCategory"),
  editCustomCategory: document.getElementById("editCustomCategory"),
  editAuthor: document.getElementById("editAuthor"),
  editLicense: document.getElementById("editLicense"),
  editTags: document.getElementById("editTags"),
  editDescription: document.getElementById("editDescription"),
  editThumbPreview: document.getElementById("editThumbPreview"),
  editThumbInput: document.getElementById("editThumbInput"),
  editThumbPickBtn: document.getElementById("editThumbPickBtn"),
  editThumbStatus: document.getElementById("editThumbStatus"),
  editDeleteModelBtn: document.getElementById("editDeleteModelBtn"),
  saveEditModelBtn: document.getElementById("saveEditModelBtn"),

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
  return Boolean((state.ghConfig.token || state.hasSupabaseSession) && state.ghConfig.user?.login);
}

function isAdminUser() {
  return isSignedIn() && ADMIN_HANDLES.has((state.ghConfig.user?.login || "").toLowerCase());
}

function canDeleteModel(model) {
  if (!model) return false;
  if (model.isLocal) return true;
  if (!isSignedIn()) return false;
  if (isAdminUser()) return true;
  if (!model.isCloud) return false;
  const currentId = state.ghConfig.user?.id;
  if (currentId && model.userId) return model.userId === currentId;
  const author = (model.author || "").toLowerCase().replace(/^@/, "");
  const login = (state.ghConfig.user?.login || "").toLowerCase();
  return Boolean(login && author === login);
}

function canEditModel(model) {
  return Boolean(model && model.isCloud && isAdminUser());
}

function formatLicenseLabel(license) {
  if (!license || license === "CC-BY-4.0" || license === "MIT") {
    return "Free for all";
  }
  return license;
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
    els.uploadRepoTarget.textContent = state.repoCatalog.site?.hfUploadEnabled
      ? "3DHeaven Community Vault"
      : state.ghConfig.repo || "Community Library";

    els.upAuthor.value = `@${user.login}`;
  } else {
    els.repoBadgeText.textContent = "Login with GitHub";
    els.ghNavAvatarWrap.classList.add("hidden");
    els.ghNavIcon.classList.remove("hidden");

    els.uploadAuthGate.classList.remove("hidden");
    els.uploadSignedBar.classList.add("hidden");
    els.upAuthor.value = "";
  }
  if (state.models.length > 0) {
    renderGrid();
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
  const initialQuery = urlParams.get("q");
  if (initialQuery) {
    state.searchQuery = initialQuery;
    els.searchInput.value = initialQuery;
  }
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
      const [supaSession, cloudData] = await Promise.all([
        initSupabaseAuth({
          supabaseUrl: state.ghConfig.supabaseUrl,
          supabaseAnonKey: state.ghConfig.supabaseAnonKey,
          onSession: async ({ event, token, user, hasSupabaseSession }) => {
            if (event === "SIGNED_OUT") {
              state.hasSupabaseSession = false;
              state.likedModelIds = new Set();
              saveGithubConfig({ ...state.ghConfig, token: "", user: null });
              state.ghConfig = loadGithubConfig(state.repoCatalog.site || {});
              updateAuthUI();
              return;
            }
            state.hasSupabaseSession = Boolean(hasSupabaseSession);
            if (token || user) {
              const resolvedUser = user || (token ? await fetchGithubUser(token).catch(() => null) : null);
              if (resolvedUser) {
                saveGithubConfig({
                  ...state.ghConfig,
                  token: token || state.ghConfig.token,
                  user: resolvedUser,
                });
                state.ghConfig = loadGithubConfig(state.repoCatalog.site || {});
                if (resolvedUser.id) {
                  const freshLikes = await fetchSupabaseLikes({
                    supabaseUrl: state.ghConfig.supabaseUrl,
                    supabaseAnonKey: state.ghConfig.supabaseAnonKey,
                    currentUserId: resolvedUser.id,
                  });
                  state.likeCounts = freshLikes.likeCounts || state.likeCounts;
                  state.likedModelIds = new Set(freshLikes.likedIds || []);
                }
                updateAuthUI();
                if (token) showToast(`Signed in with GitHub as @${resolvedUser.login}!`, "success");
              }
            }
          },
        }),
        fetchSupabaseCatalog({
          supabaseUrl: state.ghConfig.supabaseUrl,
          supabaseAnonKey: state.ghConfig.supabaseAnonKey,
          currentUserId: state.ghConfig.user?.id || "",
        }),
      ]);

      state.cloudCategories = cloudData?.categories || [];
      state.cloudModels = cloudData?.models || [];
      state.cloudLoaded = Boolean(cloudData?.ok);
      state.likeCounts = cloudData?.likeCounts || {};
      state.likedModelIds = new Set(cloudData?.likedIds || []);

      if (supaSession?.hasSupabaseSession) {
        state.hasSupabaseSession = true;
        const resolvedUser =
          supaSession.user ||
          (supaSession.token ? await fetchGithubUser(supaSession.token).catch(() => null) : null);
        if (resolvedUser) {
          saveGithubConfig({
            ...state.ghConfig,
            token: supaSession.token || state.ghConfig.token,
            user: resolvedUser,
          });
          state.ghConfig = loadGithubConfig(state.repoCatalog.site || {});
          if (resolvedUser.id && (!cloudData?.likedIds?.length)) {
            const freshLikes = await fetchSupabaseLikes({
              supabaseUrl: state.ghConfig.supabaseUrl,
              supabaseAnonKey: state.ghConfig.supabaseAnonKey,
              currentUserId: resolvedUser.id,
            });
            state.likeCounts = freshLikes.likeCounts || state.likeCounts;
            state.likedModelIds = new Set(freshLikes.likedIds || []);
          }
        }
      }
    } catch (err) {
      console.warn("Supabase init warning:", err);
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
  for (const cat of state.cloudCategories || []) {
    if (cat?.id && !catMap.has(cat.id)) {
      catMap.set(cat.id, { ...cat });
    }
  }

  for (const m of state.localModels) {
    if (m.category && !catMap.has(m.category)) {
      catMap.set(m.category, {
        id: m.category,
        name: m.customCategoryName || m.category,
      });
    }
  }

  const fallbackRepoModels =
    state.cloudLoaded && state.repoCatalog.site?.cloudCatalogPrimary
      ? []
      : state.repoCatalog.models || [];

  for (const m of [...(state.cloudModels || []), ...fallbackRepoModels]) {
    if (m.category && !catMap.has(m.category)) {
      catMap.set(m.category, {
        id: m.category,
        name: m.category,
      });
    }
  }

  state.categories = Array.from(catMap.values());
  const seen = new Set();
  const combined = [];
  for (const m of state.localModels.map((x) => ({ ...x, isLocal: true }))) {
    if (!seen.has(m.id)) { seen.add(m.id); combined.push(m); }
  }
  for (const m of (state.cloudModels || []).map((x) => ({ ...x, isLocal: false }))) {
    if (!seen.has(m.id)) { seen.add(m.id); combined.push(m); }
  }
  for (const m of fallbackRepoModels.map((x) => ({ ...x, isLocal: false }))) {
    if (!seen.has(m.id)) { seen.add(m.id); combined.push(m); }
  }
  state.models = combined;
}

function collapseRepeats(str) {
  return str.replace(/(.)\1+/g, "$1");
}

function editDistance(a, b) {
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > 2) return 3;
  const dp = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      if (a[i - 1] === b[j - 1]) {
        dp[j] = prev;
      } else {
        dp[j] = 1 + Math.min(prev, dp[j], dp[j - 1]);
      }
      prev = temp;
    }
  }
  return dp[n];
}

function matchesSearchQuery(model, rawQuery) {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;

  const cat = getCategoryInfo(model.category);
  const haystack = [
    model.title,
    model.author,
    model.description,
    model.format,
    cat.name,
    ...(model.tags || []),
  ]
    .join(" ")
    .toLowerCase();

  if (haystack.includes(q)) return true;

  const collapsedHaystack = collapseRepeats(haystack);
  const queryWords = q.split(/\s+/).filter(Boolean);
  const modelWords = haystack.split(/[^a-z0-9]+/).filter(Boolean);

  return queryWords.every((qw) => {
    if (haystack.includes(qw)) return true;
    const cqw = collapseRepeats(qw);
    if (cqw.length >= 2 && collapsedHaystack.includes(cqw)) return true;

    const maxDist = qw.length <= 3 ? 0 : qw.length <= 5 ? 1 : 2;
    return modelWords.some((mw) => {
      if (mw.includes(qw) || mw.includes(cqw)) return true;
      if (maxDist > 0 && (editDistance(qw, mw) <= maxDist || editDistance(cqw, collapseRepeats(mw)) <= maxDist)) {
        return true;
      }
      return false;
    });
  });
}

function getFilteredModels() {
  const list = state.models.filter((m) => {
    if (state.activeCategory !== "all" && m.category !== state.activeCategory) return false;
    if (state.activeFormat !== "all" && (m.format || "").toUpperCase() !== state.activeFormat) return false;
    if (!matchesSearchQuery(m, state.searchQuery)) return false;
    return true;
  });

  if (state.sortBy === "most-liked") {
    list.sort((a, b) => getLikeCount(b.id) - getLikeCount(a.id));
  } else if (state.sortBy === "name") {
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
              <span class="card-meta-right">
                <span>${model.triangles ? `${model.triangles.toLocaleString()} tris` : escapeHtml(cat.name)}</span>
                <button
                  type="button"
                  class="like-pill ${isModelLiked(model.id) ? "liked" : ""}"
                  data-action="like"
                  data-id="${escapeHtml(model.id)}"
                  aria-label="Like ${escapeHtml(model.title)}"
                >
                  ${isModelLiked(model.id) ? "♥" : "♡"} <span>${getLikeCount(model.id)}</span>
                </button>
              </span>
            </div>
            <div class="card-tags">${tagsHtml}</div>
            <div class="card-actions">
              <button type="button" class="btn btn-secondary" data-action="preview" data-id="${escapeHtml(model.id)}">
                ${previewable ? "Inspect 3D" : "Details"}
              </button>
              <button type="button" class="btn btn-primary" data-action="download" data-id="${escapeHtml(model.id)}">Download</button>
            </div>
            ${
              canEditModel(model) || canDeleteModel(model)
                ? `<div class="card-manage-row">
                     ${canEditModel(model) ? `<button type="button" class="btn btn-ghost btn-sm" data-action="edit" data-id="${escapeHtml(model.id)}">Edit</button>` : ""}
                     ${canDeleteModel(model) ? `<button type="button" class="btn btn-danger btn-sm" data-action="delete" data-id="${escapeHtml(model.id)}">Delete</button>` : ""}
                   </div>`
                : ""
            }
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
  const canDeleteCloud = canDeleteModel(model);
  const canEditCloud = canEditModel(model);

  els.viewerLocalBadge.classList.toggle("hidden", !model.isLocal);
  els.viewerEditBtn.classList.toggle("hidden", !canEditCloud);
  els.viewerDeleteLocalBtn.classList.toggle("hidden", !canDeleteCloud);
  els.viewerDeleteLocalBtn.textContent = model.isLocal ? "Remove Local Draft" : "Delete Model";

  els.viewerTags.innerHTML = (model.tags || [])
    .map((t) => `<span class="tag-chip">#${escapeHtml(t)}</span>`)
    .join("");

  els.statTriangles.textContent = model.triangles ? model.triangles.toLocaleString() : "—";
  els.statVertices.textContent = model.vertices ? model.vertices.toLocaleString() : "—";
  els.statMeshes.textContent = "—";
  els.statSize.textContent = formatBytes(model.sizeBytes);
  els.statLicense.textContent = formatLicenseLabel(model.license);
  els.statDate.textContent = model.createdAt || "—";

  els.vpAnimControls.classList.add("hidden");
  updateViewerLikeButton();
  els.viewerModal.classList.remove("hidden");
  document.title = `${model.title} — 3DHeaven`;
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
  document.title = BASE_PAGE_TITLE;
  if (window.location.hash.startsWith("#model=")) {
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
  }
}

function getLikeCount(modelId) {
  return Number(state.likeCounts[modelId] || 0);
}

function isModelLiked(modelId) {
  return state.likedModelIds.has(modelId);
}

function updateViewerLikeButton() {
  if (!state.activeModel || !els.viewerLikeBtn) return;
  const liked = isModelLiked(state.activeModel.id);
  const count = getLikeCount(state.activeModel.id);
  els.viewerLikeBtn.classList.toggle("liked", liked);
  els.viewerLikeBtn.textContent = `${liked ? "♥ Liked" : "♡ Like"} (${count})`;
}

async function handleToggleLike(model) {
  if (!model) return;
  if (!isSignedIn() || !state.hasSupabaseSession) {
    showToast("Sign in with GitHub to like models!", "info");
    openGithubModal();
    return;
  }
  if (model.isLocal || !model.isCloud) {
    showToast("Publish this model to receive community likes.", "info");
    return;
  }

  const nextLiked = !isModelLiked(model.id);
  const prevCount = getLikeCount(model.id);
  if (nextLiked) {
    state.likedModelIds.add(model.id);
    state.likeCounts[model.id] = prevCount + 1;
  } else {
    state.likedModelIds.delete(model.id);
    state.likeCounts[model.id] = Math.max(0, prevCount - 1);
  }

  renderGrid();
  updateViewerLikeButton();

  try {
    await toggleModelLike({
      supabaseUrl: state.ghConfig.supabaseUrl,
      supabaseAnonKey: state.ghConfig.supabaseAnonKey,
      modelId: model.id,
      like: nextLiked,
    });
  } catch (err) {
    if (nextLiked) {
      state.likedModelIds.delete(model.id);
    } else {
      state.likedModelIds.add(model.id);
    }
    state.likeCounts[model.id] = prevCount;
    renderGrid();
    updateViewerLikeButton();
    showToast(`Could not update like: ${err.message}`, "error");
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
  const author = state.ghConfig.user ? `@${state.ghConfig.user.login}` : els.upAuthor.value.trim();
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
    license: els.upLicense.value || "Free for all",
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
    showToast("Please sign in with GitHub to publish models.", "info");
    return;
  }

  const useHuggingFace = Boolean(
    state.repoCatalog.site?.hfUploadEnabled &&
    state.ghConfig.supabaseUrl &&
    state.ghConfig.supabaseAnonKey,
  );

  if (!useHuggingFace && !state.ghConfig.repo) {
    showToast("Repository is not configured.", "error");
    return;
  }

  try {
    const meta = buildModelMetadataFromForm();

    els.publishGithubBtn.disabled = true;
    els.publishGithubBtn.textContent = "Uploading...";

    if (useHuggingFace) {
      const published = await uploadModelToHuggingFace({
        supabaseUrl: state.ghConfig.supabaseUrl,
        supabaseAnonKey: state.ghConfig.supabaseAnonKey,
        modelEntry: meta,
        fileBuffer: state.uploadBuffer,
        thumbnailDataUrl: state.uploadThumbDataUrl,
        onProgress: (msg) => {
          els.publishGithubBtn.textContent = msg;
        },
      });

      state.cloudModels = [published, ...(state.cloudModels || [])];
      if (meta.customCategory) {
        state.cloudCategories = [...(state.cloudCategories || []), meta.customCategory];
      }
      rebuildCatalogState();
      state.activeCategory = published.category;
      renderAll();

      closeUploadModal();
      els.uploadForm.reset();
      updateAuthUI();
      resetUploadFile();
      showToast(`"${published.title}" is now live on 3DHeaven!`, "success");
      return;
    }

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
    showToast(`Upload failed: ${err.message}`, "error");
  } finally {
    els.publishGithubBtn.disabled = false;
    els.publishGithubBtn.textContent = "Publish Model";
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

async function handleDeleteModel(target) {
  if (!target || !canDeleteModel(target)) {
    showToast("You can only delete models you uploaded.", "error");
    return false;
  }

  const label = target.isLocal ? `Remove local draft "${target.title}"?` : `Delete "${target.title}" from 3DHeaven?`;
  if (!window.confirm(label)) return false;

  if (target.isLocal) {
    await deleteLocalModel(target.id);
    state.localModels = await getAllLocalModels();
    rebuildCatalogState();
    if (state.activeModel?.id === target.id) closeViewer();
    if (state.editingModelId === target.id) closeEditModal();
    renderAll();
    if (!els.githubModal.classList.contains("hidden") && state.ghConfig.user?.login) {
      renderUserUploads(state.ghConfig.user.login);
    }
    showToast("Removed local draft.", "info");
    return true;
  }

  if (target.isCloud) {
    try {
      await deleteCloudModel({
        supabaseUrl: state.ghConfig.supabaseUrl,
        supabaseAnonKey: state.ghConfig.supabaseAnonKey,
        modelId: target.id,
      });
      state.cloudModels = (state.cloudModels || []).filter((m) => m.id !== target.id);
      rebuildCatalogState();
      if (state.activeModel?.id === target.id) closeViewer();
      if (state.editingModelId === target.id) closeEditModal();
      renderAll();
      if (!els.githubModal.classList.contains("hidden") && state.ghConfig.user?.login) {
        renderUserUploads(state.ghConfig.user.login);
      }
      showToast(`Deleted "${target.title}" from 3DHeaven.`, "info");
      return true;
    } catch (err) {
      showToast(`Could not delete model: ${err.message}`, "error");
      return false;
    }
  }
  return false;
}

function openEditModal(modelId) {
  const model = state.models.find((m) => m.id === modelId);
  if (!model || !canEditModel(model)) {
    showToast("Only @jainarham873-glitch can edit models.", "error");
    return;
  }

  state.editingModelId = model.id;
  state.editThumbDataUrl = null;
  state.editThumbExt = "png";

  els.editCategory.innerHTML = state.categories
    .map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}</option>`)
    .join("");

  els.editTitle.value = model.title || "";
  els.editCategory.value = model.category || (state.categories[0]?.id || "props");
  els.editCustomCategory.value = "";
  els.editAuthor.value = model.author || "";
  els.editLicense.value = formatLicenseLabel(model.license);
  if (!els.editLicense.value) els.editLicense.value = "Free for all";
  els.editTags.value = (model.tags || []).join(", ");
  els.editDescription.value = model.description || "";
  els.editThumbPreview.src = model.thumbnailDataUrl || model.thumbnail || "assets/logo.jpg";
  els.editThumbInput.value = "";
  els.editThumbStatus.textContent = "Keeping current preview";
  els.editModelModal.classList.remove("hidden");
}

function closeEditModal() {
  state.editingModelId = null;
  state.editThumbDataUrl = null;
  els.editModelModal.classList.add("hidden");
}

async function handleSaveEditModel(e) {
  e.preventDefault();
  const model = state.models.find((m) => m.id === state.editingModelId);
  if (!model || !canEditModel(model)) return;

  const title = els.editTitle.value.trim();
  const author = els.editAuthor.value.trim();
  if (!title) {
    showToast("Title is required.", "error");
    return;
  }
  if (!author) {
    showToast("Creator is required.", "error");
    return;
  }

  const customName = els.editCustomCategory.value.trim();
  let categoryId = els.editCategory.value;
  let customCategory = null;
  if (customName) {
    categoryId = slugify(customName);
    customCategory = {
      id: categoryId,
      name: customName,
      description: `Community category: ${customName}`,
    };
  }

  const tags = els.editTags.value
    .split(",")
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);

  try {
    els.saveEditModelBtn.disabled = true;
    els.saveEditModelBtn.textContent = "Saving...";

    let thumbnailUrl = null;
    if (state.editThumbDataUrl) {
      thumbnailUrl = await uploadThumbnailToHuggingFace({
        supabaseUrl: state.ghConfig.supabaseUrl,
        supabaseAnonKey: state.ghConfig.supabaseAnonKey,
        modelId: model.id,
        thumbExt: state.editThumbExt || "png",
        thumbnailDataUrl: state.editThumbDataUrl,
        onProgress: (msg) => {
          els.saveEditModelBtn.textContent = msg;
        },
      });
    }

    const updated = await updateCloudModel({
      supabaseUrl: state.ghConfig.supabaseUrl,
      supabaseAnonKey: state.ghConfig.supabaseAnonKey,
      modelId: model.id,
      customCategory,
      updates: {
        title,
        category: categoryId,
        author,
        tags,
        description: els.editDescription.value.trim(),
        license: els.editLicense.value || "Free for all",
        thumbnailUrl,
      },
    });

    state.cloudModels = (state.cloudModels || []).map((m) => (m.id === updated.id ? updated : m));
    if (customCategory && !(state.cloudCategories || []).some((c) => c.id === customCategory.id)) {
      state.cloudCategories = [...(state.cloudCategories || []), customCategory];
    }
    rebuildCatalogState();
    renderAll();

    if (state.activeModel?.id === updated.id) {
      state.activeModel = updated;
      els.viewerTitle.textContent = updated.title;
      els.viewerAuthor.textContent = updated.author;
      els.viewerDescription.textContent = updated.description || "Community-contributed asset on 3DHeaven.";
      els.viewerCategoryBadge.textContent = getCategoryInfo(updated.category).name;
      els.statLicense.textContent = formatLicenseLabel(updated.license);
      els.viewerTags.innerHTML = (updated.tags || [])
        .map((t) => `<span class="tag-chip">#${escapeHtml(t)}</span>`)
        .join("");
    }

    if (!els.githubModal.classList.contains("hidden") && state.ghConfig.user?.login) {
      renderUserUploads(state.ghConfig.user.login);
    }

    closeEditModal();
    showToast(`Saved changes to "${updated.title}"!`, "success");
  } catch (err) {
    showToast(`Could not update model: ${err.message}`, "error");
  } finally {
    els.saveEditModelBtn.disabled = false;
    els.saveEditModelBtn.textContent = "Save Changes";
  }
}

function renderUserUploads(login) {
  const handle = (login || "").toLowerCase();
  const mine = state.models.filter((m) => {
    const author = (m.author || "").toLowerCase().replace(/^@/, "");
    return author === handle || Boolean(m.isLocal) || (m.userId && m.userId === state.ghConfig.user?.id);
  });

  els.userUploadsCount.textContent = String(mine.length);
  if (mine.length === 0) {
    els.userUploadsList.innerHTML = `
      <div class="user-uploads-empty">
        <span>You haven't uploaded any models yet.</span>
        <button type="button" class="btn btn-primary btn-sm" id="profileUploadBtn">Upload Model</button>
      </div>
    `;
    document.getElementById("profileUploadBtn")?.addEventListener("click", () => {
      closeGithubModal();
      openUploadModal();
    });
    return;
  }

  els.userUploadsList.innerHTML = mine
    .map((m) => {
      const cat = getCategoryInfo(m.category);
      const thumb = m.thumbnailDataUrl || m.thumbnail || "";
      return `
        <div class="user-upload-item">
          ${
            thumb
              ? `<img class="user-upload-thumb" src="${escapeHtml(thumb)}" alt="${escapeHtml(m.title)}" />`
              : `<div class="user-upload-thumb"></div>`
          }
          <div class="user-upload-info">
            <strong>${escapeHtml(m.title)}</strong>
            <span>${escapeHtml(cat.name)} • ${escapeHtml(m.format || "GLB")} • ${formatBytes(m.sizeBytes)}</span>
          </div>
          <div class="user-upload-actions">
            <button type="button" class="btn btn-secondary btn-sm" data-profile-inspect="${escapeHtml(m.id)}">
              Inspect
            </button>
            ${
              canEditModel(m)
                ? `<button type="button" class="btn btn-ghost btn-sm" data-profile-edit="${escapeHtml(m.id)}">Edit</button>`
                : ""
            }
            ${
              canDeleteModel(m)
                ? `<button type="button" class="btn btn-danger btn-sm" data-profile-delete="${escapeHtml(m.id)}">Delete</button>`
                : ""
            }
          </div>
        </div>
      `;
    })
    .join("");
}

function openGithubModal() {
  if (isSignedIn()) {
    els.githubModalTitle.textContent = "Your Profile";
    els.githubModalSubtitle.textContent = "Signed in with GitHub on 3DHeaven.";
    els.ghProfileCard.classList.remove("hidden");
    els.ghOauthHero.classList.add("hidden");
    els.userUploadsSection.classList.remove("hidden");
    els.ghModalAvatar.src = state.ghConfig.user.avatar_url;
    els.ghModalName.textContent = state.ghConfig.user.name;
    els.ghModalHandle.textContent = `@${state.ghConfig.user.login}`;
    renderUserUploads(state.ghConfig.user.login);
  } else {
    els.githubModalTitle.textContent = "Login with GitHub";
    els.githubModalSubtitle.textContent = "Sign in with your GitHub account to upload 3D models and files to 3DHeaven.";
    els.ghProfileCard.classList.add("hidden");
    els.ghOauthHero.classList.remove("hidden");
    els.userUploadsSection.classList.add("hidden");
    els.ghOAuthStatusNote.textContent = "Authorize with GitHub to upload models and manage your uploads.";
  }

  els.githubModal.classList.remove("hidden");
}

function closeGithubModal() {
  els.githubModal.classList.add("hidden");
}

async function handleContinueWithGithub() {
  const { supabaseUrl, supabaseAnonKey, appwriteEndpoint, appwriteProjectId, oauthClientId, oauthExchangeUrl } =
    state.ghConfig;

  if (supabaseUrl && supabaseAnonKey) {
    try {
      await startSupabaseGithubOAuth({ supabaseUrl, supabaseAnonKey });
    } catch (err) {
      showToast(`GitHub login failed: ${err.message}`, "error");
    }
    return;
  }

  if (appwriteEndpoint && appwriteProjectId) {
    try {
      await startAppwriteGithubOAuth({ endpoint: appwriteEndpoint, projectId: appwriteProjectId });
    } catch (err) {
      showToast(`GitHub login failed: ${err.message}`, "error");
    }
    return;
  }

  if (oauthClientId && oauthExchangeUrl) {
    try {
      const result = await startGithubOAuth({ clientId: oauthClientId, scope: "public_repo", preferPopup: true });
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

  showToast("GitHub OAuth is not configured on this site yet.", "error");
}

function handleNavbarGithubClick() {
  if (!isSignedIn() && hasOAuthConfigured()) {
    handleContinueWithGithub();
    return;
  }
  openGithubModal();
}

async function handleGithubSignOut() {
  const { supabaseUrl, supabaseAnonKey, appwriteEndpoint, appwriteProjectId } = state.ghConfig;

  await Promise.all([
    signOutSupabase({ supabaseUrl, supabaseAnonKey }),
    signOutAppwrite({ endpoint: appwriteEndpoint, projectId: appwriteProjectId }),
  ]);

  saveGithubConfig({
    ...state.ghConfig,
    token: "",
    user: null,
  });
  state.hasSupabaseSession = false;
  state.likedModelIds = new Set();
  state.ghConfig = loadGithubConfig(state.repoCatalog.site || {});
  updateAuthUI();
  closeGithubModal();
  showToast("Logged out of GitHub.", "info");
}

function bindEvents() {
  els.searchForm.addEventListener("submit", (e) => {
    e.preventDefault();
    state.searchQuery = els.searchInput.value;
    renderGrid();
  });

  els.searchInput.addEventListener("input", (e) => {
    state.searchQuery = e.target.value;
    renderGrid();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "/" && document.activeElement.tagName !== "INPUT" && document.activeElement.tagName !== "TEXTAREA") {
      e.preventDefault();
      els.searchInput.focus();
    } else if (e.key === "Escape") {
      if (!els.editModelModal.classList.contains("hidden")) closeEditModal();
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
    if (action === "like") handleToggleLike(model);
    if (action === "edit") openEditModal(id);
    if (action === "delete") handleDeleteModel(model);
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

  els.viewerLikeBtn.addEventListener("click", () => {
    if (state.activeModel) handleToggleLike(state.activeModel);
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

  els.viewerEditBtn.addEventListener("click", () => {
    if (state.activeModel) openEditModal(state.activeModel.id);
  });

  els.viewerDeleteLocalBtn.addEventListener("click", async () => {
    if (!state.activeModel) return;
    await handleDeleteModel(state.activeModel);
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
  els.ghSignOutBtn.addEventListener("click", handleGithubSignOut);
  els.userUploadsList.addEventListener("click", async (e) => {
    const inspectBtn = e.target.closest("[data-profile-inspect]");
    if (inspectBtn) {
      const id = inspectBtn.dataset.profileInspect;
      closeGithubModal();
      openViewer(id);
      return;
    }
    const editBtn = e.target.closest("[data-profile-edit]");
    if (editBtn) {
      openEditModal(editBtn.dataset.profileEdit);
      return;
    }
    const deleteBtn = e.target.closest("[data-profile-delete]");
    if (deleteBtn) {
      const target = state.models.find((m) => m.id === deleteBtn.dataset.profileDelete);
      if (target) await handleDeleteModel(target);
    }
  });

  // Admin Edit Model modal
  els.closeEditModalBtn.addEventListener("click", closeEditModal);
  els.cancelEditModelBtn.addEventListener("click", closeEditModal);
  els.editModelModal.addEventListener("click", (e) => {
    if (e.target === els.editModelModal) closeEditModal();
  });
  els.editThumbPickBtn.addEventListener("click", () => els.editThumbInput.click());
  els.editThumbInput.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const extMatch = file.name.split(".").pop()?.toLowerCase();
    const ext = ["png", "jpg", "jpeg", "webp"].includes(extMatch) ? (extMatch === "jpeg" ? "jpg" : extMatch) : "png";
    const reader = new FileReader();
    reader.onload = () => {
      state.editThumbDataUrl = reader.result;
      state.editThumbExt = ext;
      els.editThumbPreview.src = reader.result;
      els.editThumbStatus.textContent = `${file.name} (${formatBytes(file.size)})`;
    };
    reader.readAsDataURL(file);
  });
  els.editDeleteModelBtn.addEventListener("click", async () => {
    const target = state.models.find((m) => m.id === state.editingModelId);
    if (target) await handleDeleteModel(target);
  });
  els.editModelForm.addEventListener("submit", handleSaveEditModel);
}

bindEvents();
loadData();
