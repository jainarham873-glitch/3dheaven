const API_BASE = "https://api.github.com";

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function utf8ToBase64(str) {
  const bytes = new TextEncoder().encode(str);
  return arrayBufferToBase64(bytes.buffer);
}

function dataUrlToBase64(dataUrl) {
  const idx = dataUrl.indexOf(",");
  return idx >= 0 ? dataUrl.slice(idx + 1) : dataUrl;
}

async function ghFetch(path, token, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(options.headers || {}),
    },
  });

  if (!res.ok) {
    let message = `GitHub API error (${res.status})`;
    try {
      const err = await res.json();
      if (err?.message) message = err.message;
    } catch {
      // ignore json parse failure
    }
    throw new Error(message);
  }
  return res.json();
}

export async function fetchGithubUser(token) {
  if (!token) throw new Error("Token is required to sign in with GitHub.");
  const user = await ghFetch("/user", token);
  return {
    login: user.login,
    name: user.name || user.login,
    avatar_url: user.avatar_url,
    html_url: user.html_url,
  };
}

const OAUTH_STATE_KEY = "3dheaven_oauth_state";
const OAUTH_MSG_TYPE = "3dheaven_github_oauth";

export function startGithubOAuth({ clientId, scope = "public_repo", preferPopup = true }) {
  if (!clientId) {
    throw new Error("GitHub OAuth Client ID is not configured yet.");
  }
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  const state = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  localStorage.setItem(OAUTH_STATE_KEY, state);

  const redirectUri = `${window.location.origin}${window.location.pathname}`;
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    scope,
    state,
  });
  const authUrl = `https://github.com/login/oauth/authorize?${params.toString()}`;

  if (preferPopup) {
    const width = 520;
    const height = 680;
    const left = Math.round(window.screenX + (window.outerWidth - width) / 2);
    const top = Math.round(window.screenY + (window.outerHeight - height) / 2);
    const popup = window.open(
      authUrl,
      "3dheaven_github_oauth",
      `width=${width},height=${height},left=${left},top=${top},resizable=yes,scrollbars=yes`,
    );
    if (popup) {
      return new Promise((resolve, reject) => {
        const cleanup = () => {
          window.removeEventListener("message", onMessage);
          clearInterval(pollTimer);
        };
        const onMessage = (event) => {
          if (event.origin !== window.location.origin) return;
          if (!event.data || event.data.type !== OAUTH_MSG_TYPE) return;
          cleanup();
          if (event.data.error) {
            reject(new Error(event.data.error));
          } else {
            resolve({ token: event.data.token, user: event.data.user });
          }
        };
        const pollTimer = setInterval(() => {
          if (popup.closed) {
            cleanup();
            resolve(null);
          }
        }, 400);
        window.addEventListener("message", onMessage);
      });
    }
  }

  window.location.assign(authUrl);
  return null;
}

export async function consumeGithubOAuthCallback(exchangeUrl) {
  const params = new URLSearchParams(window.location.search);
  const code = params.get("code");
  const state = params.get("state");
  const error = params.get("error_description") || params.get("error");

  if (!code && !error) return null;

  const isPopup = Boolean(window.opener && !window.opener.closed && window.name === "3dheaven_github_oauth");

  // Clean query params from URL immediately
  const cleanUrl = `${window.location.pathname}${window.location.hash}`;
  window.history.replaceState(null, "", cleanUrl);

  try {
    if (error) {
      throw new Error(error);
    }

    const savedState = localStorage.getItem(OAUTH_STATE_KEY);
    localStorage.removeItem(OAUTH_STATE_KEY);
    if (savedState && state !== savedState) {
      throw new Error("OAuth state mismatch. Please try signing in again.");
    }

    if (!exchangeUrl) {
      throw new Error("GitHub OAuth exchange endpoint URL is not configured.");
    }

    const res = await fetch(exchangeUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ code }),
    });

    if (!res.ok) {
      throw new Error(`OAuth exchange failed (${res.status})`);
    }

    const data = await res.json();
    if (data.error || !data.access_token) {
      throw new Error(data.error_description || data.error || "No access token returned by OAuth server.");
    }

    const user = await fetchGithubUser(data.access_token);
    const payload = { token: data.access_token, user };

    if (isPopup) {
      window.opener.postMessage({ type: OAUTH_MSG_TYPE, ...payload }, window.location.origin);
      window.close();
    }
    return payload;
  } catch (err) {
    if (isPopup) {
      window.opener.postMessage({ type: OAUTH_MSG_TYPE, error: err.message }, window.location.origin);
      window.close();
    }
    throw err;
  }
}

async function waitForForkBranch(forkRepo, branch, token) {
  for (let i = 0; i < 8; i++) {
    try {
      return await ghFetch(`/repos/${forkRepo}/git/ref/heads/${branch}`, token);
    } catch {
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
  throw new Error("Timed out waiting for GitHub fork to initialize.");
}

export async function publishModelToGithub({
  repo,
  branch = "main",
  token,
  modelEntry,
  fileBuffer,
  thumbnailDataUrl,
  onProgress = () => {},
}) {
  if (!repo || !repo.includes("/")) {
    throw new Error("Please configure a valid GitHub repository (owner/repo).");
  }
  if (!token) {
    throw new Error("Please sign in with GitHub first.");
  }
  if (fileBuffer && fileBuffer.byteLength > 25 * 1024 * 1024) {
    throw new Error(
      "File exceeds GitHub's ~25 MB browser API upload limit. Compress/optimize the model (e.g. Draco GLB) under 25 MB or push via Git.",
    );
  }

  onProgress("Verifying GitHub session...");
  const [viewer, upstreamRepo] = await Promise.all([
    ghFetch("/user", token),
    ghFetch(`/repos/${repo}`, token),
  ]);

  const canPushDirectly = Boolean(upstreamRepo.permissions?.push);
  let targetRepo = repo;
  let targetBranch = branch || upstreamRepo.default_branch || "main";
  let prBranch = null;

  if (!canPushDirectly) {
    onProgress("Creating fork for Pull Request...");
    const fork = await ghFetch(`/repos/${repo}/forks`, token, { method: "POST" });
    targetRepo = fork.full_name;
    const baseBranch = upstreamRepo.default_branch || targetBranch;
    const baseRef = await waitForForkBranch(targetRepo, baseBranch, token);
    prBranch = `add-model-${modelEntry.id}-${Date.now().toString(36)}`;
    await ghFetch(`/repos/${targetRepo}/git/refs`, token, {
      method: "POST",
      body: JSON.stringify({
        ref: `refs/heads/${prBranch}`,
        sha: baseRef.object.sha,
      }),
    });
    targetBranch = prBranch;
  }

  onProgress("Syncing catalog.json...");
  const refData = await ghFetch(`/repos/${targetRepo}/git/ref/heads/${targetBranch}`, token);
  const baseCommitSha = refData.object.sha;
  const baseCommit = await ghFetch(`/repos/${targetRepo}/git/commits/${baseCommitSha}`, token);

  const catalogRes = await ghFetch(
    `/repos/${repo}/contents/data/catalog.json?ref=${encodeURIComponent(branch || upstreamRepo.default_branch)}`,
    token,
  );
  const decodedCatalog = new TextDecoder().decode(
    Uint8Array.from(atob(catalogRes.content.replace(/\n/g, "")), (c) => c.charCodeAt(0)),
  );
  const catalog = JSON.parse(decodedCatalog);

  if (modelEntry.customCategory && !catalog.categories.some((c) => c.id === modelEntry.category)) {
    catalog.categories.push(modelEntry.customCategory);
  }

  const cleanEntry = {
    id: modelEntry.id,
    title: modelEntry.title,
    category: modelEntry.category,
    author: modelEntry.author || `@${viewer.login}`,
    description: modelEntry.description,
    tags: modelEntry.tags,
    format: modelEntry.format,
    file: modelEntry.file,
    ...(thumbnailDataUrl && modelEntry.thumbnail ? { thumbnail: modelEntry.thumbnail } : {}),
    sizeBytes: modelEntry.sizeBytes,
    triangles: modelEntry.triangles,
    vertices: modelEntry.vertices,
    license: modelEntry.license,
    createdAt: modelEntry.createdAt,
  };

  catalog.models = [cleanEntry, ...catalog.models.filter((m) => m.id !== cleanEntry.id)];

  onProgress("Uploading file & catalog...");
  const [modelBlob, catalogBlob, thumbBlob] = await Promise.all([
    ghFetch(`/repos/${targetRepo}/git/blobs`, token, {
      method: "POST",
      body: JSON.stringify({ content: arrayBufferToBase64(fileBuffer), encoding: "base64" }),
    }),
    ghFetch(`/repos/${targetRepo}/git/blobs`, token, {
      method: "POST",
      body: JSON.stringify({
        content: utf8ToBase64(`${JSON.stringify(catalog, null, 2)}\n`),
        encoding: "base64",
      }),
    }),
    thumbnailDataUrl
      ? ghFetch(`/repos/${targetRepo}/git/blobs`, token, {
          method: "POST",
          body: JSON.stringify({ content: dataUrlToBase64(thumbnailDataUrl), encoding: "base64" }),
        })
      : Promise.resolve(null),
  ]);

  const treeItems = [
    { path: cleanEntry.file, mode: "100644", type: "blob", sha: modelBlob.sha },
    { path: "data/catalog.json", mode: "100644", type: "blob", sha: catalogBlob.sha },
  ];
  if (thumbBlob && cleanEntry.thumbnail) {
    treeItems.push({ path: cleanEntry.thumbnail, mode: "100644", type: "blob", sha: thumbBlob.sha });
  }

  onProgress("Committing to GitHub...");
  const tree = await ghFetch(`/repos/${targetRepo}/git/trees`, token, {
    method: "POST",
    body: JSON.stringify({ base_tree: baseCommit.tree.sha, tree: treeItems }),
  });

  const commit = await ghFetch(`/repos/${targetRepo}/git/commits`, token, {
    method: "POST",
    body: JSON.stringify({
      message: `Add 3D asset: ${cleanEntry.title} (${cleanEntry.category})`,
      tree: tree.sha,
      parents: [baseCommitSha],
    }),
  });

  await ghFetch(`/repos/${targetRepo}/git/refs/heads/${targetBranch}`, token, {
    method: "PATCH",
    body: JSON.stringify({ sha: commit.sha }),
  });

  if (!canPushDirectly) {
    onProgress("Opening Pull Request...");
    const pr = await ghFetch(`/repos/${repo}/pulls`, token, {
      method: "POST",
      body: JSON.stringify({
        title: `Add 3D asset: ${cleanEntry.title}`,
        head: `${viewer.login}:${prBranch}`,
        base: branch || upstreamRepo.default_branch || "main",
        body: [
          `### 3DHeaven Community Submission`,
          `- **Title:** ${cleanEntry.title}`,
          `- **Category:** \`${cleanEntry.category}\``,
          `- **Author:** ${cleanEntry.author} (@${viewer.login})`,
          `- **Format:** ${cleanEntry.format}`,
          `- **License:** ${cleanEntry.license}`,
          `- **Triangles:** ${cleanEntry.triangles ? cleanEntry.triangles.toLocaleString() : "N/A"}`,
          ``,
          cleanEntry.description || "",
        ].join("\n"),
      }),
    });
    return { mode: "pr", url: pr.html_url, commitUrl: commit.html_url };
  }

  return {
    mode: "commit",
    url: `https://github.com/${repo}/commit/${commit.sha}`,
  };
}

export function buildGithubIssueSubmissionUrl(repo, modelEntry) {
  if (!repo || !repo.includes("/")) return null;
  const title = encodeURIComponent(`[Model Submission] ${modelEntry.title}`);
  const entryJson = JSON.stringify(modelEntry, null, 2);
  const body = encodeURIComponent(
    [
      `### Model Details`,
      `- **Title:** ${modelEntry.title}`,
      `- **Category:** ${modelEntry.category}`,
      `- **Author:** ${modelEntry.author}`,
      `- **Format:** ${modelEntry.format}`,
      `- **License:** ${modelEntry.license}`,
      `- **Description:** ${modelEntry.description || "N/A"}`,
      ``,
      `### Catalog Entry JSON`,
      "```json",
      entryJson,
      "```",
      ``,
      `> Attach your \`${modelEntry.id}.${modelEntry.format.toLowerCase()}\` file in this issue so it can be merged into 3DHeaven.`,
    ].join("\n"),
  );
  return `https://github.com/${repo}/issues/new?title=${title}&body=${body}`;
}
