const DB_NAME = "3dheaven_db";
const DB_VERSION = 1;
const MODELS_STORE = "local_models";
const THUMBS_STORE = "thumb_cache";
const GH_CONFIG_KEY = "3dheaven_github_config";

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(MODELS_STORE)) {
        db.createObjectStore(MODELS_STORE, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(THUMBS_STORE)) {
        db.createObjectStore(THUMBS_STORE, { keyPath: "key" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function getAllLocalModels() {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(MODELS_STORE, "readonly");
    const req = tx.objectStore(MODELS_STORE).getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

export async function saveLocalModel(record) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(MODELS_STORE, "readwrite");
    tx.objectStore(MODELS_STORE).put(record);
    tx.oncomplete = () => resolve(record);
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteLocalModel(id) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(MODELS_STORE, "readwrite");
    tx.objectStore(MODELS_STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getCachedThumbnail(key) {
  try {
    const db = await openDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(THUMBS_STORE, "readonly");
      const req = tx.objectStore(THUMBS_STORE).get(key);
      req.onsuccess = () => resolve(req.result?.dataUrl || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function setCachedThumbnail(key, dataUrl) {
  try {
    const db = await openDb();
    await new Promise((resolve) => {
      const tx = db.transaction(THUMBS_STORE, "readwrite");
      tx.objectStore(THUMBS_STORE).put({ key, dataUrl });
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Non-fatal cache write error
  }
}

export function detectGithubRepoFromLocation() {
  const host = window.location.hostname;
  if (!host.endsWith(".github.io")) return "";
  const owner = host.replace(/\.github\.io$/, "");
  const parts = window.location.pathname.split("/").filter(Boolean);
  const repo = parts.length > 0 ? parts[0] : `${owner}.github.io`;
  return `${owner}/${repo}`;
}

export function loadGithubConfig(siteConfig = {}) {
  const defaultRepo = typeof siteConfig === "string" ? siteConfig : siteConfig?.repo || "";
  const defaultSupabaseUrl = typeof siteConfig === "object" ? siteConfig?.supabaseUrl || "" : "";
  const defaultSupabaseAnonKey = typeof siteConfig === "object" ? siteConfig?.supabaseAnonKey || "" : "";
  const defaultAppwriteEndpoint =
    typeof siteConfig === "object"
      ? siteConfig?.appwriteEndpoint || "https://cloud.appwrite.io/v1"
      : "https://cloud.appwrite.io/v1";
  const defaultAppwriteProjectId = typeof siteConfig === "object" ? siteConfig?.appwriteProjectId || "" : "";
  const defaultClientId = typeof siteConfig === "object" ? siteConfig?.oauthClientId || "" : "";
  const defaultExchangeUrl = typeof siteConfig === "object" ? siteConfig?.oauthExchangeUrl || "" : "";
  try {
    const raw = localStorage.getItem(GH_CONFIG_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return {
      repo: parsed.repo || defaultRepo || detectGithubRepoFromLocation(),
      branch: parsed.branch || "main",
      supabaseUrl: parsed.supabaseUrl || defaultSupabaseUrl,
      supabaseAnonKey: parsed.supabaseAnonKey || defaultSupabaseAnonKey,
      appwriteEndpoint: parsed.appwriteEndpoint || defaultAppwriteEndpoint,
      appwriteProjectId: parsed.appwriteProjectId || defaultAppwriteProjectId,
      oauthClientId: parsed.oauthClientId || defaultClientId,
      oauthExchangeUrl: parsed.oauthExchangeUrl || defaultExchangeUrl,
      token: parsed.token || "",
      user: parsed.user || null,
    };
  } catch {
    return {
      repo: defaultRepo || detectGithubRepoFromLocation(),
      branch: "main",
      supabaseUrl: defaultSupabaseUrl,
      supabaseAnonKey: defaultSupabaseAnonKey,
      appwriteEndpoint: defaultAppwriteEndpoint,
      appwriteProjectId: defaultAppwriteProjectId,
      oauthClientId: defaultClientId,
      oauthExchangeUrl: defaultExchangeUrl,
      token: "",
      user: null,
    };
  }
}

export function saveGithubConfig(config) {
  localStorage.setItem(
    GH_CONFIG_KEY,
    JSON.stringify({
      repo: (config.repo || "").trim(),
      branch: (config.branch || "main").trim() || "main",
      supabaseUrl: (config.supabaseUrl || "").trim(),
      supabaseAnonKey: (config.supabaseAnonKey || "").trim(),
      appwriteEndpoint: (config.appwriteEndpoint || "https://cloud.appwrite.io/v1").trim(),
      appwriteProjectId: (config.appwriteProjectId || "").trim(),
      oauthClientId: (config.oauthClientId || "").trim(),
      oauthExchangeUrl: (config.oauthExchangeUrl || "").trim(),
      token: (config.token || "").trim(),
      user: config.user || null,
    }),
  );
}
