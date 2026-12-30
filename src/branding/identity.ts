export const MEDICAL_ELITES_BRAND = {
  name: "Medical Elites",
  tagline: "Learn · Practice · Excel",
  primary: "#0F766E",
  secondary: "#0C2340",
  accent: "#D4AF37",
  teal: "#0D9488",
  canvas: "#F8FAFC",
  emblem: "/brand/medical-elites-emblem.svg",
  favicon: "/favicon.svg",
  title: "Medical Elites | Medical Education & Learning Platform",
  description: "Medical Elites is a medical education and learning platform for students, tutors and health training institutions, combining digital learning, assessment, clinical training, commerce and AI.",
} as const;

export type TenantBranding = {
  logoUrl?: string; faviconUrl?: string; socialImageUrl?: string; defaultCourseImageUrl?: string;
  siteName?: string; tagline?: string; seoTitle?: string; seoDescription?: string;
  primaryColor?: string; secondaryColor?: string; accentColor?: string;
};

const hex = /^#[\da-f]{6}$/i;
export function brandColor(value: unknown, fallback: string): string {
  return typeof value === "string" && hex.test(value) ? value : fallback;
}

export function relativeLuminance(color: string) {
  const rgb = [1, 3, 5].map(index => parseInt(color.slice(index, index + 2), 16) / 255)
    .map(channel => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}

export function contrastRatio(a: string, b: string) {
  const values = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

export function readableForeground(background: string) {
  return contrastRatio(background, "#FFFFFF") >= 4.5 ? "#FFFFFF" : "#000000";
}

/** Darken light tenant colors only where the UI requires readable colored text. */
export function accessibleLink(color: string) {
  let result = color;
  while (contrastRatio(result, "#FFFFFF") < 5.0) {
    result = "#" + [1, 3, 5].map(index => Math.floor(parseInt(result.slice(index, index + 2), 16) * .85).toString(16).padStart(2, "0")).join("");
  }
  return result;
}

/** Stored branding is data. Do not allow executable CSS or URL schemes. */
export function safeBrandAsset(value: unknown): string | undefined {
  if (typeof value !== "string" || !value.trim()) return undefined;
  if (/^\/(?!\/)[\w./-]+(?:\?[^\s]*)?$/.test(value)) return value;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : undefined;
  } catch { return undefined; }
}

export function resolveBranding(branding?: TenantBranding | null) {
  const primary = brandColor(branding?.primaryColor, MEDICAL_ELITES_BRAND.primary);
  const secondary = brandColor(branding?.secondaryColor, MEDICAL_ELITES_BRAND.secondary);
  const accent = brandColor(branding?.accentColor, MEDICAL_ELITES_BRAND.accent);
  return {
    primary, secondary, accent,
    onPrimary: readableForeground(primary),
    hover: readableForeground(primary) === "#FFFFFF" ? "color-mix(in srgb, " + primary + " 90%, black)" : "color-mix(in srgb, " + primary + " 90%, white)",
    // Navigation is a consistently dark surface, including tenant-customized workspaces.
    sidebar: contrastRatio(secondary, "#FFFFFF") >= 7 ? secondary : MEDICAL_ELITES_BRAND.secondary,
    link: accessibleLink(primary),
    favicon: safeBrandAsset(branding?.faviconUrl) ?? MEDICAL_ELITES_BRAND.favicon,
    title: branding?.seoTitle?.trim() || MEDICAL_ELITES_BRAND.title,
    description: branding?.seoDescription?.trim() || MEDICAL_ELITES_BRAND.description,
  };
}

const publicRoutes = ["/about", "/courses", "/marketplace", "/testimonials", "/contact", "/privacy", "/terms", "/login", "/register", "/join", "/platform", "/founder", "/shared", "/share", "/store", "/open-live", "/unauthorized"];
export function shouldUseWorkspaceBranding(pathname: string, signedIn: boolean) {
  return signedIn && pathname !== "/" && !publicRoutes.some(prefix => pathname === prefix || pathname.startsWith(prefix + "/"));
}
