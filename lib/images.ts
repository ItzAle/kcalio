import type { SupabaseClient } from "@supabase/supabase-js";

const BUCKET = "recetas";
const PUBLIC_MARKER = `/storage/v1/object/public/${BUCKET}/`;

export const RECIPE_IMAGE_ACCEPT = "image/jpeg,image/png,image/webp";
const RECIPE_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const RECIPE_IMAGE_MAX_BYTES = 4 * 1024 * 1024;

export function isRecipeImage(file: File) {
  return RECIPE_IMAGE_TYPES.has(file.type) && file.size > 0 && file.size <= RECIPE_IMAGE_MAX_BYTES;
}

export async function uploadRecipeImage(
  supabase: SupabaseClient,
  userId: string,
  file: File,
): Promise<{ url: string | null; error: string | null }> {
  if (!isRecipeImage(file)) return { url: null, error: "invalid" };
  const extension = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const path = `${userId}/${crypto.randomUUID()}.${extension}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, {
    contentType: file.type,
    cacheControl: "3600",
    upsert: false,
  });
  if (error) return { url: null, error: error.message };
  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
  return { url: data.publicUrl, error: null };
}

export async function deleteRecipeImage(supabase: SupabaseClient, userId: string, url: string | null) {
  if (!url) return;
  const index = url.indexOf(PUBLIC_MARKER);
  if (index < 0) return;
  const path = decodeURIComponent(url.slice(index + PUBLIC_MARKER.length).split("?")[0] ?? "");
  if (!path.startsWith(`${userId}/`)) return;
  await supabase.storage.from(BUCKET).remove([path]);
}
