import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import useTenant from "../../hooks/useTenant";
import useAuth from "../../hooks/useAuth";
import { resolveBranding, shouldUseWorkspaceBranding } from "../../branding/identity";

export default function SiteIdentityEffects() {
  const { activeTenant, activeMembership, loading } = useTenant();
  const { currentUser } = useAuth();
  const { pathname } = useLocation();
  const tenantBranding = !loading && activeMembership?.tenantId === activeTenant?.id && shouldUseWorkspaceBranding(pathname, Boolean(currentUser)) ? activeTenant?.branding : null;
  useEffect(() => {
    const theme = resolveBranding(tenantBranding);
    document.title = theme.title;
    document.querySelector('meta[name="description"]')?.setAttribute("content", theme.description);
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme.sidebar);
    const icon = document.querySelector('link[rel="icon"]') as HTMLLinkElement | null;
    if (icon) {
      icon.href = theme.favicon;
      if (theme.favicon.endsWith(".svg")) icon.type = "image/svg+xml";
      else icon.removeAttribute("type");
    }
    const style = document.documentElement.style;
    for (const [key, value] of Object.entries({
      primary: theme.primary, secondary: theme.sidebar, accent: theme.accent,
      "on-primary": theme.onPrimary, link: theme.link, hover: theme.hover,
    })) style.setProperty(`--brand-${key}`, value);
    return () => {
      for (const key of ["primary", "secondary", "accent", "on-primary", "link", "hover"]) style.removeProperty(`--brand-${key}`);
    };
  }, [tenantBranding]);
  return null;
}
