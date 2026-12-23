"use client";
import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Property } from "@/data/properties";
import { getSupabaseClient } from "@/lib/supabase/client";
import { propertyFromDatabase, type PropertyDatabaseRow } from "@/lib/supabase/properties";

export type BrandSettings = {
  brandName: string; brandSubtitle: string; brandMark: string; heroTitle: string; heroAccent: string;
  heroDescription: string; heroImage: string; advisorImage: string; siteDescription: string; contactName: string; contactRole: string;
  phone: string; whatsappPhone: string; colors: { forest: string; gold: string; ink: string; paper: string };
} & LegalSettings;
/** Legal identity of whoever runs the site (data controller under Ley 1581 and provider under Ley 1480). */
export type LegalSettings = {
  legalName?: string; legalIdType?: string; legalId?: string; legalAddress?: string; legalCity?: string; legalEmail?: string; legalProfession?: string;
};
export const defaultBrandSettings: BrandSettings = {
  brandName: "Prediato", brandSubtitle: "Real Estate", brandMark: "P",
  heroTitle: "El lugar donde", heroAccent: "todo comienza.", heroDescription: "Hogares con sentido. Inversiones con futuro.\nEncuentra tu próximo capítulo.", heroImage: "", advisorImage: "https://images.unsplash.com/photo-1560250097-0b93528c311a?auto=format&fit=crop&w=1100&q=85", siteDescription: "Inmuebles en Colombia con informe técnico y financiero: catastro, entorno, norma urbana y cuota en un solo lugar.",
  contactName: "Equipo Prediato", contactRole: "Asesoría inmobiliaria", phone: "+57 312 537 2457", whatsappPhone: "573125372457",
  colors: { forest: "#10251b", gold: "#b99a5d", ink: "#171a17", paper: "#f8f7f3" },
};
export type SearchFilters = { query: string; codeQuery: string; category: string; type: string; minPrice: number; maxPrice: number; bedrooms: number; bathrooms: number; minArea: number; maxArea: number; sortBy: "recommended" | "price-asc" | "price-desc" | "area-desc" };
type SiteOrganization = { id: string; slug: string; name: string; billing_status: string };
type AppContextValue = { organization: SiteOrganization | null; siteUnavailable: boolean; filters: SearchFilters; setFilters: (next: Partial<SearchFilters>) => void; visibleProperties: Property[]; allProperties: Property[]; contentLoaded: boolean; favorites: string[]; toggleFavorite: (id: string) => void; settings: BrandSettings; reloadContent: () => Promise<void>; setSettings: (settings: BrandSettings) => void };
export const defaultSearchFilters: SearchFilters = { query: "", codeQuery: "", category: "Todas", type: "Todos", minPrice: 0, maxPrice: 1500000000, bedrooms: 0, bathrooms: 0, minArea: 0, maxArea: 1000, sortBy: "recommended" };
const AppContext = createContext<AppContextValue | null>(null);
export function AppProvider({ children }: { children: ReactNode }) {
  const [filters, update] = useState(defaultSearchFilters);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [allProperties, setAllProperties] = useState<Property[]>([]);
  const [settings, setSettings] = useState(defaultBrandSettings);
  const [clientReady, setClientReady] = useState(false);
  const [contentLoaded, setContentLoaded] = useState(false);
  const [organization, setOrganization] = useState<SiteOrganization | null>(null);
  const [siteUnavailable, setSiteUnavailable] = useState(false);
  useEffect(() => { try { setFavorites(JSON.parse(localStorage.getItem("dbre-favorites") || "[]")); } catch { setFavorites([]); } setClientReady(true); }, []);
  const setFilters = (next: Partial<SearchFilters>) => update(current => ({ ...current, ...next }));
  const toggleFavorite = (id: string) => setFavorites(current => { const next = current.includes(id) ? current.filter(item => item !== id) : [...current, id]; localStorage.setItem("dbre-favorites", JSON.stringify(next)); return next; });
  const reloadContent = async () => {
    const supabase = getSupabaseClient();
    if (!supabase) { setContentLoaded(true); return; }
    try {
      // Each host serves one organization: custom domain, "<slug>.<platform domain>" or the default one.
      const { data: resolved, error: resolveError } = await supabase.rpc("resolve_public_organization", { p_host: window.location.hostname });
      const org = (Array.isArray(resolved) ? resolved[0] : resolved) as SiteOrganization | undefined;
      if (resolveError || !org) throw new Error(resolveError?.message || "No se encontró la inmobiliaria de este sitio.");
      setOrganization(org);
      if (org.billing_status !== "active" && org.billing_status !== "past_due") {
        setSiteUnavailable(true);
        setAllProperties([]);
        return;
      }
      setSiteUnavailable(false);
      const [listingsResult, settingsResult] = await Promise.all([
        supabase.from("properties").select("*").eq("organization_id", org.id).eq("is_published", true).order("updated_at", { ascending: false }),
        supabase.from("site_settings").select("data").eq("organization_id", org.id).eq("id", "brand").maybeSingle(),
      ]);
      if (!listingsResult.error && listingsResult.data) setAllProperties((listingsResult.data as unknown as PropertyDatabaseRow[]).map(propertyFromDatabase));
      else if (listingsResult.error) console.error("No se pudo cargar el catálogo de Supabase", listingsResult.error.message);
      if (!settingsResult.error && settingsResult.data?.data) setSettings({ ...defaultBrandSettings, ...(settingsResult.data.data as Partial<BrandSettings>), colors: { ...defaultBrandSettings.colors, ...((settingsResult.data.data as Partial<BrandSettings>).colors || {}) } });
    } catch (error) { console.error("No se pudo cargar el contenido publicado", error); }
    finally { setContentLoaded(true); }
  };
  useEffect(() => { if (clientReady) void reloadContent(); }, [clientReady]);
  useEffect(() => {
    document.documentElement.style.setProperty("--forest", settings.colors.forest);
    document.documentElement.style.setProperty("--gold", settings.colors.gold);
    document.documentElement.style.setProperty("--gold-light", settings.colors.gold);
    document.documentElement.style.setProperty("--ink", settings.colors.ink);
    document.documentElement.style.setProperty("--paper", settings.colors.paper);
    document.title = `${settings.brandName} | ${settings.brandSubtitle}`;
    document.querySelector('meta[name="description"]')?.setAttribute("content", settings.siteDescription);
  }, [settings]);
  const visibleProperties = useMemo(() => allProperties.filter(p => {
    const q = filters.query.trim().toLowerCase();
    const code = filters.codeQuery.trim().toLowerCase();
    const searchable = `${p.name} ${p.code || ""} ${p.databaseId || ""} ${p.slug} ${p.location} ${p.municipality} ${p.department}`.toLowerCase();
    const categoryMatch = filters.category === "Todas" || filters.category === "Warm" && ["Carmen de Apicalá", "Ricaurte"].includes(p.municipality) || p.categories?.includes(filters.category as "Buy" | "Rent" | "Projects" | "Commercial");
    return (!q || searchable.includes(q)) && (!code || `${p.code || ""} ${p.databaseId || ""}`.toLowerCase().includes(code)) && categoryMatch && (filters.type === "Todos" || p.type === filters.type) && p.price >= filters.minPrice && p.price <= filters.maxPrice && p.bedrooms >= filters.bedrooms && p.bathrooms >= filters.bathrooms && p.area >= filters.minArea && p.area <= filters.maxArea;
  }).sort((a, b) => {
    if (filters.sortBy === "price-asc") return a.price - b.price;
    if (filters.sortBy === "price-desc") return b.price - a.price;
    if (filters.sortBy === "area-desc") return b.area - a.area;
    return Number(Boolean(b.featured)) - Number(Boolean(a.featured));
  }), [filters, allProperties]);
  const pathname = usePathname();
  const platformRoute = /^\/(admin|login|auth|onboarding|billing-locked)(\/|$)/.test(pathname || "");
  return <AppContext.Provider value={{ organization, siteUnavailable, filters, setFilters, visibleProperties, allProperties, contentLoaded, favorites, toggleFavorite, settings, reloadContent, setSettings }}>
    {siteUnavailable && !platformRoute
      ? <main className="site-unavailable" role="alert"><h1>Sitio temporalmente no disponible</h1><p>El catálogo de {organization?.name || "esta inmobiliaria"} está fuera de línea por el momento. Vuelve a intentarlo más tarde.</p></main>
      : children}
  </AppContext.Provider>;
}
export function usePropertyApp() { const value = useContext(AppContext); if (!value) throw new Error("usePropertyApp debe usarse dentro de AppProvider"); return value; }
