import useTenant from "../../hooks/useTenant";
import { safeBrandAsset } from "../../branding/identity";
import Logo from "./Logo";

export default function PortalBrand({ portal, showTenant = true }: { portal: string; showTenant?: boolean }) {
  const { activeTenant, activeMembership, loading } = useTenant();
  const tenant = !loading && activeMembership?.tenantId === activeTenant?.id ? activeTenant : null;
  const branding = showTenant ? tenant?.branding : null;
  const logo = safeBrandAsset(branding?.logoUrl ?? (showTenant ? tenant?.logoUrl : undefined));
  const name = branding?.siteName?.trim() || (logo ? tenant?.name : undefined);
  return (
    <div className="min-w-0">
      <Logo variant="dark" compact tagline={portal} />
      {(logo || name) && (
        <div className="mt-4 flex min-w-0 items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3 py-2">
          {logo && <img key={logo} src={logo} alt="" className="h-8 w-8 shrink-0 rounded-md bg-white object-contain" onError={event => { event.currentTarget.style.display = "none"; }} />}
          <span className="min-w-0 truncate text-xs font-medium text-slate-200" title={name}>{name || "Institution workspace"}</span>
        </div>
      )}
    </div>
  );
}
