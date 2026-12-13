import { getSupabaseClient } from "./supabase-auth.js";

async function getClient(supabaseUrl, supabaseAnonKey) {
  if (!supabaseUrl || !supabaseAnonKey) return null;
  return getSupabaseClient(supabaseUrl, supabaseAnonKey);
}

const LEGACY_LICENSES = new Set(["CC-BY-4.0", "MIT"]);

function normalizeLicense(value) {
  return !value || LEGACY_LICENSES.has(value) ? "Free for all" : value;
}

function mapCloudRow(r) {
  return {
    id: r.id,
    title: r.title,
    category: r.category,
    author: r.author,
    userId: r.user_id,
    description: r.description,
    tags: r.tags || [],
    format: r.format,
    file: r.file_url,
    thumbnail: r.thumbnail_url,
    sizeBytes: Number(r.size_bytes || 0),
    triangles: Number(r.triangles || 0),
    vertices: Number(r.vertices || 0),
    license: normalizeLicense(r.license),
    createdAt: r.created_at,
    isCloud: true,
  };
}

export async function fetchSupabaseCatalog({ supabaseUrl, supabaseAnonKey, currentUserId = "" }) {
  const supabase = await getClient(supabaseUrl, supabaseAnonKey);
  if (!supabase) return { categories: [], models: [], likeCounts: {}, likedIds: [], ok: false };

  try {
    const [{ data: cats }, { data: rows, error }, { data: likeRows }] = await Promise.all([
      supabase.from("categories").select("id, name, description"),
      supabase.from("models").select("*").order("inserted_at", { ascending: false }),
      supabase.from("model_likes").select("model_id, user_id"),
    ]);

    if (error) return { categories: [], models: [], likeCounts: {}, likedIds: [], ok: false };

    const likeCounts = {};
    const likedIds = [];
    for (const lr of likeRows || []) {
      if (!lr?.model_id) continue;
      likeCounts[lr.model_id] = (likeCounts[lr.model_id] || 0) + 1;
      if (currentUserId && lr.user_id === currentUserId) {
        likedIds.push(lr.model_id);
      }
    }

    return {
      categories: cats || [],
      models: (rows || []).map(mapCloudRow),
      likeCounts,
      likedIds,
      ok: true,
    };
  } catch {
    return { categories: [], models: [], likeCounts: {}, likedIds: [], ok: false };
  }
}

export async function fetchSupabaseLikes({ supabaseUrl, supabaseAnonKey, currentUserId = "" }) {
  const supabase = await getClient(supabaseUrl, supabaseAnonKey);
  if (!supabase) return { likeCounts: {}, likedIds: [] };

  try {
    const { data: likeRows, error } = await supabase.from("model_likes").select("model_id, user_id");
    if (error) return { likeCounts: {}, likedIds: [] };

    const likeCounts = {};
    const likedIds = [];
    for (const lr of likeRows || []) {
      if (!lr?.model_id) continue;
      likeCounts[lr.model_id] = (likeCounts[lr.model_id] || 0) + 1;
      if (currentUserId && lr.user_id === currentUserId) {
        likedIds.push(lr.model_id);
      }
    }
    return { likeCounts, likedIds };
  } catch {
    return { likeCounts: {}, likedIds: [] };
  }
}

export async function toggleModelLike({ supabaseUrl, supabaseAnonKey, modelId, like }) {
  const supabase = await getClient(supabaseUrl, supabaseAnonKey);
  if (!supabase) throw new Error("Supabase is not configured.");

  const { data: sessionData } = await supabase.auth.getSession();
  const userId = sessionData?.session?.user?.id;
  if (!userId) throw new Error("Please sign in with GitHub to like models.");

  if (like) {
    const { error } = await supabase
      .from("model_likes")
      .upsert({ model_id: modelId, user_id: userId }, { onConflict: "model_id,user_id" });
    if (error) throw new Error(error.message);
  } else {
    const { error } = await supabase
      .from("model_likes")
      .delete()
      .eq("model_id", modelId)
      .eq("user_id", userId);
    if (error) throw new Error(error.message);
  }
}

async function sha256Hex(buffer) {
  const hash = await crypto.subtle.digest("SHA-256", buffer);
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join("");
}

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function dataUrlToArrayBuffer(dataUrl) {
  const idx = dataUrl.indexOf(",");
  const b64 = idx >= 0 ? dataUrl.slice(idx + 1) : dataUrl;
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

export async function uploadModelToHuggingFace({
  supabaseUrl,
  supabaseAnonKey,
  modelEntry,
  fileBuffer,
  thumbnailDataUrl,
  onProgress = () => {},
}) {
  const supabase = await getClient(supabaseUrl, supabaseAnonKey);
  if (!supabase) throw new Error("Supabase is not configured.");

  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData?.session?.access_token;
  if (!accessToken) {
    throw new Error("Please log in with GitHub first to upload.");
  }

  onProgress("Preparing file hashes...");
  const thumbBuffer = dataUrlToArrayBuffer(thumbnailDataUrl);
  const hfModelPath = `models/${modelEntry.id}/${modelEntry.fileName}`;
  const thumbExt = modelEntry.thumbnail.split(".").pop() || "png";
  const hfThumbPath = `thumbnails/${modelEntry.id}.${thumbExt}`;

  const [modelOid, thumbOid] = await Promise.all([
    sha256Hex(fileBuffer),
    sha256Hex(thumbBuffer),
  ]);

  const modelSample = arrayBufferToBase64(fileBuffer.slice(0, Math.min(512, fileBuffer.byteLength)));
  const thumbSample = arrayBufferToBase64(thumbBuffer.slice(0, Math.min(512, thumbBuffer.byteLength)));

  const fnUrl = `${supabaseUrl.replace(/\/$/, "")}/functions/v1/hf-upload`;
  const callEdge = async (payload) => {
    const res = await fetch(fnUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: supabaseAnonKey,
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || `Upload function failed (${res.status})`);
    return data;
  };

  onProgress("Preparing 3DHeaven upload...");
  const presign = await callEdge({
    action: "presign",
    files: [
      { path: hfModelPath, oid: modelOid, size: fileBuffer.byteLength, sample: modelSample },
      { path: hfThumbPath, oid: thumbOid, size: thumbBuffer.byteLength, sample: thumbSample },
    ],
  });

  const fileDescriptors = [
    { path: hfModelPath, oid: modelOid, size: fileBuffer.byteLength, buffer: fileBuffer },
    { path: hfThumbPath, oid: thumbOid, size: thumbBuffer.byteLength, buffer: thumbBuffer },
  ];

  const operations = [];
  for (const desc of fileDescriptors) {
    const modeInfo = presign.preupload?.find((p) => p.path === desc.path);
    if (modeInfo?.uploadMode === "lfs") {
      const lfsObj = presign.lfsObjects?.find((o) => o.oid === desc.oid);
      const uploadAction = lfsObj?.actions?.upload;
      if (uploadAction?.href) {
        const fileNameShort = desc.path.split("/").pop();
        const header = uploadAction.header || {};
        const chunkSize = Number(header.chunk_size || 0);

        if (chunkSize > 0) {
          const partKeys = Object.keys(header)
            .filter((k) => /^\d+$/.test(k))
            .sort((a, b) => Number(a) - Number(b));
          const parts = [];
          for (let i = 0; i < partKeys.length; i++) {
            const partKey = partKeys[i];
            const partNum = Number(partKey);
            const start = (partNum - 1) * chunkSize;
            const chunk = desc.buffer.slice(start, Math.min(start + chunkSize, desc.buffer.byteLength));
            onProgress(`Uploading ${fileNameShort} (${i + 1}/${partKeys.length})...`);
            const partRes = await fetch(header[partKey], {
              method: "PUT",
              body: chunk,
            });
            if (!partRes.ok) {
              throw new Error(`LFS part ${partNum} upload failed (${partRes.status})`);
            }
            const etag = partRes.headers.get("etag") || partRes.headers.get("ETag") || "";
            parts.push({ partNumber: partNum, etag });
          }

          onProgress(`Finalizing ${fileNameShort}...`);
          const completeRes = await fetch(uploadAction.href, {
            method: "POST",
            headers: {
              Accept: "application/vnd.git-lfs+json",
              "Content-Type": "application/vnd.git-lfs+json",
            },
            body: JSON.stringify({ oid: desc.oid, parts }),
          });
          if (!completeRes.ok) {
            throw new Error(`LFS multipart complete failed (${completeRes.status})`);
          }
        } else {
          onProgress(`Uploading ${fileNameShort} to 3DHeaven...`);
          const putRes = await fetch(uploadAction.href, {
            method: "PUT",
            headers: header,
            body: desc.buffer,
          });
          if (!putRes.ok) {
            throw new Error(`LFS storage upload failed (${putRes.status})`);
          }
        }

        if (lfsObj?.actions?.verify?.href) {
          await fetch(lfsObj.actions.verify.href, {
            method: "POST",
            headers: {
              "Content-Type": "application/vnd.git-lfs+json",
              ...(lfsObj.actions.verify.header || {}),
            },
            body: JSON.stringify({ oid: desc.oid, size: desc.size }),
          });
        }
      }
      operations.push(
        JSON.stringify({
          key: "lfsFile",
          value: { path: desc.path, algo: "sha256", oid: desc.oid, size: desc.size },
        }),
      );
    } else {
      operations.push(
        JSON.stringify({
          key: "file",
          value: {
            path: desc.path,
            encoding: "base64",
            content: arrayBufferToBase64(desc.buffer),
          },
        }),
      );
    }
  }

  onProgress("Saving to 3DHeaven database...");
  const result = await callEdge({
    action: "commit",
    operations,
    model: {
      ...modelEntry,
      hfModelPath,
      hfThumbPath,
    },
  });

  return mapCloudRow({ ...result.model, user_id: result.model.user_id });
}

export async function uploadThumbnailToHuggingFace({
  supabaseUrl,
  supabaseAnonKey,
  modelId,
  thumbExt = "png",
  thumbnailDataUrl,
  onProgress = () => {},
}) {
  const supabase = await getClient(supabaseUrl, supabaseAnonKey);
  if (!supabase) throw new Error("Supabase is not configured.");

  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData?.session?.access_token;
  if (!accessToken) throw new Error("Please log in with GitHub first.");

  onProgress("Uploading preview image...");
  const thumbBuffer = dataUrlToArrayBuffer(thumbnailDataUrl);
  const path = `thumbnails/${modelId}-${Date.now().toString(36)}.${thumbExt}`;
  const contentBase64 = arrayBufferToBase64(thumbBuffer);

  const fnUrl = `${supabaseUrl.replace(/\/$/, "")}/functions/v1/hf-upload`;
  const res = await fetch(fnUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: supabaseAnonKey,
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      action: "upload_thumb",
      path,
      contentBase64,
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || `Preview upload failed (${res.status})`);
  return data.thumbnailUrl;
}

export async function updateCloudModel({
  supabaseUrl,
  supabaseAnonKey,
  modelId,
  updates,
  customCategory = null,
}) {
  const supabase = await getClient(supabaseUrl, supabaseAnonKey);
  if (!supabase) throw new Error("Supabase is not configured.");

  if (customCategory?.id) {
    const { error: catErr } = await supabase
      .from("categories")
      .upsert(
        {
          id: customCategory.id,
          name: customCategory.name,
          description: customCategory.description || "",
        },
        { onConflict: "id" },
      );
    if (catErr) throw new Error(catErr.message);
  }

  const { data, error } = await supabase
    .from("models")
    .update({
      title: updates.title,
      category: updates.category,
      author: updates.author,
      tags: updates.tags,
      description: updates.description,
      license: updates.license || "CC0-1.0",
      ...(updates.thumbnailUrl ? { thumbnail_url: updates.thumbnailUrl } : {}),
    })
    .eq("id", modelId)
    .select()
    .single();

  if (error) throw new Error(error.message);
  return mapCloudRow(data);
}

export async function deleteCloudModel({ supabaseUrl, supabaseAnonKey, modelId }) {
  const supabase = await getClient(supabaseUrl, supabaseAnonKey);
  if (!supabase) throw new Error("Supabase is not configured.");
  const { error } = await supabase.from("models").delete().eq("id", modelId);
  if (error) throw new Error(error.message);
}
