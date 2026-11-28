const backendOrigin =
  process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:4000";

export function vehiclePhotoUrl(value: string) {
  const source = value.trim();
  if (!source || source.startsWith("//") || source.includes("\\")) return "";
  if (source.startsWith("/") && !source.startsWith("/uploads/")) return source;

  try {
    const url = source.startsWith("/uploads/") ? new URL(source, backendOrigin) : new URL(source);
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : "";
  } catch {
    return "";
  }
}
