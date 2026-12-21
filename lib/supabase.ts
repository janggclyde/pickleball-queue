import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export const AVATAR_BUCKET =
  process.env.SUPABASE_AVATAR_BUCKET || "player-avatars";
export const AD_BANNER_BUCKET =
  process.env.SUPABASE_AD_BUCKET || "ad-banners";

let cachedClient: SupabaseClient | null = null;
let bucketEnsured = false;
let adBucketEnsured = false;

export function isSupabaseStorageConfigured(): boolean {
  return Boolean(
    process.env.SUPABASE_URL?.trim() &&
      process.env.SUPABASE_SERVICE_ROLE_KEY?.trim(),
  );
}

export function getSupabaseAdmin(): SupabaseClient {
  const url = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) {
    throw new Error(
      "Supabase storage is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.",
    );
  }
  if (!cachedClient) {
    cachedClient = createClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }
  return cachedClient;
}

export async function ensureAvatarBucketExists(): Promise<void> {
  if (bucketEnsured) return;
  const supabase = getSupabaseAdmin();
  const { data: buckets, error } = await supabase.storage.listBuckets();
  if (error) {
    throw new Error(`Failed to check Supabase storage buckets: ${error.message}`);
  }
  const exists = buckets?.some((b) => b.name === AVATAR_BUCKET);
  if (!exists) {
    const { error: createErr } = await supabase.storage.createBucket(
      AVATAR_BUCKET,
      {
        public: true,
        fileSizeLimit: 8 * 1024 * 1024,
        allowedMimeTypes: ["image/png", "image/jpeg", "image/webp"],
      },
    );
    if (createErr && !createErr.message.toLowerCase().includes("already exists")) {
      throw new Error(`Failed to create avatar bucket: ${createErr.message}`);
    }
  }
  bucketEnsured = true;
}

export async function uploadPlayerAvatar(params: {
  organizationId: string;
  playerId: string;
  buffer: Buffer;
  contentType: string;
  previousPath?: string | null;
}): Promise<{ publicUrl: string; storagePath: string }> {
  await ensureAvatarBucketExists();
  const supabase = getSupabaseAdmin();

  const ext =
    params.contentType === "image/webp"
      ? "webp"
      : params.contentType === "image/jpeg"
        ? "jpg"
        : "png";
  const storagePath = `${params.organizationId}/${params.playerId}_${Date.now()}.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from(AVATAR_BUCKET)
    .upload(storagePath, params.buffer, {
      contentType: params.contentType,
      upsert: true,
    });

  if (uploadError) {
    throw new Error(`Avatar upload failed: ${uploadError.message}`);
  }

  if (params.previousPath && params.previousPath !== storagePath) {
    await supabase.storage
      .from(AVATAR_BUCKET)
      .remove([params.previousPath])
      .catch(() => {});
  }

  const {
    data: { publicUrl },
  } = supabase.storage.from(AVATAR_BUCKET).getPublicUrl(storagePath);

  return { publicUrl, storagePath };
}

export async function ensureAdBannerBucketExists(): Promise<void> {
  if (adBucketEnsured) return;
  const supabase = getSupabaseAdmin();
  const { data: buckets, error } = await supabase.storage.listBuckets();
  if (error) {
    throw new Error(
      `Failed to check Supabase storage buckets: ${error.message}`,
    );
  }
  const exists = buckets?.some((b) => b.name === AD_BANNER_BUCKET);
  if (!exists) {
    const { error: createErr } = await supabase.storage.createBucket(
      AD_BANNER_BUCKET,
      {
        public: true,
        fileSizeLimit: 5 * 1024 * 1024,
        allowedMimeTypes: [
          "image/png",
          "image/jpeg",
          "image/webp",
          "image/gif",
        ],
      },
    );
    if (
      createErr &&
      !createErr.message.toLowerCase().includes("already exists")
    ) {
      throw new Error(`Failed to create ad banner bucket: ${createErr.message}`);
    }
  }
  adBucketEnsured = true;
}

export async function uploadAdBanner(params: {
  variant: "desktop" | "mobile";
  buffer: Buffer;
  contentType: string;
}): Promise<{ publicUrl: string; storagePath: string }> {
  await ensureAdBannerBucketExists();
  const supabase = getSupabaseAdmin();

  const ext =
    params.contentType === "image/webp"
      ? "webp"
      : params.contentType === "image/jpeg"
        ? "jpg"
        : params.contentType === "image/gif"
          ? "gif"
          : "png";
  const randomSuffix = Math.random().toString(36).slice(2, 10);
  const storagePath = `${params.variant}/${Date.now()}_${randomSuffix}.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from(AD_BANNER_BUCKET)
    .upload(storagePath, params.buffer, {
      contentType: params.contentType,
      upsert: false,
    });

  if (uploadError) {
    throw new Error(`Ad banner upload failed: ${uploadError.message}`);
  }

  const {
    data: { publicUrl },
  } = supabase.storage.from(AD_BANNER_BUCKET).getPublicUrl(storagePath);

  return { publicUrl, storagePath };
}

export async function removeAdBannerFiles(
  paths: Array<string | null | undefined>,
): Promise<void> {
  const validPaths = paths.filter(
    (p): p is string => typeof p === "string" && p.trim().length > 0,
  );
  if (validPaths.length === 0 || !isSupabaseStorageConfigured()) return;

  await getSupabaseAdmin()
    .storage.from(AD_BANNER_BUCKET)
    .remove(validPaths)
    .catch(() => {});
}
