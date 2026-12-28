function isVideoId(value: string) {
  return /^[\w-]{11}$/.test(value);
}

export function youtubeWatchUrl(url: URL): string | null {
  const host = url.hostname.toLowerCase().replace(/^www\./, "").replace(/^m\./, "");
  if (host === "youtu.be") {
    const id = url.pathname.split("/").filter(Boolean)[0] ?? "";
    return isVideoId(id) ? `https://www.youtube.com/watch?v=${id}` : null;
  }
  if (host !== "youtube.com" && host !== "music.youtube.com" && host !== "youtube-nocookie.com") {
    return null;
  }
  const queryId = url.searchParams.get("v") ?? "";
  if (isVideoId(queryId)) return `https://www.youtube.com/watch?v=${queryId}`;
  const parts = url.pathname.split("/").filter(Boolean);
  const marker = parts[0];
  const id = parts[1] ?? "";
  if ((marker === "shorts" || marker === "embed" || marker === "live" || marker === "v") && isVideoId(id)) {
    return `https://www.youtube.com/watch?v=${id}`;
  }
  return null;
}

export function recipeSourceUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2000) return null;
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }
  if ((url.protocol !== "http:" && url.protocol !== "https:") || url.username || url.password) return null;
  return youtubeWatchUrl(url) ?? url.toString();
}

export function youtubeEmbedUrl(raw: string): string | null {
  try {
    const watch = youtubeWatchUrl(new URL(raw));
    if (!watch) return null;
    const id = new URL(watch).searchParams.get("v");
    return id ? `https://www.youtube-nocookie.com/embed/${id}` : null;
  } catch {
    return null;
  }
}
