import { io } from "next/cache";
import { getCurrentProfileResult } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import type {
  ResourceContentType,
  ResourceItem,
  ResourceSection,
  ResourceType,
  SectionIconKey,
} from "@/types/nirman";

export interface AdminResourcesData {
  configured: boolean;
  authenticated: boolean;
  isAdmin: boolean;
  sections: ResourceSection[];
  items: ResourceItem[];
  loadError?: string | null;
}

const PAGE_SIZE = 500;

export async function getAdminResourcesData(): Promise<AdminResourcesData> {
  if (!isSupabaseConfigured()) {
    return {
      configured: false,
      authenticated: false,
      isAdmin: false,
      sections: [],
      items: [],
      loadError: "Supabase is not configured.",
    };
  }

  await io();
  const profileRes = await getCurrentProfileResult();

  if (!profileRes.authenticated) {
    return {
      configured: true,
      authenticated: false,
      isAdmin: false,
      sections: [],
      items: [],
    };
  }

  if (profileRes.profile.role !== "admin") {
    return {
      configured: true,
      authenticated: true,
      isAdmin: false,
      sections: [],
      items: [],
    };
  }

  const supabase = await createClient();
  const errors: string[] = [];

  const [secRes, planIdsRes, preIdsRes, reflIdsRes] = await Promise.all([
    supabase
      .from("resource_sections")
      .select("id, slug, name_en, name_hi, name_mr, icon, sort_order, is_active")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase.from("plan_items").select("resource_id"),
    supabase.from("preworkshop_items").select("resource_id"),
    supabase.from("reflections").select("resource_id"),
  ]);

  if (secRes.error) {
    console.error("[admin-resources] Failed to load resource_sections:", secRes.error);
    errors.push(`Sections: ${secRes.error.message} (${secRes.error.code ?? "error"})`);
  }
  if (planIdsRes.error) {
    console.error("[admin-resources] Failed to load plan_items:", planIdsRes.error);
    errors.push(`Plan usage check: ${planIdsRes.error.message}`);
  }
  if (preIdsRes.error) {
    console.error("[admin-resources] Failed to load preworkshop_items:", preIdsRes.error);
    errors.push(`Pre-workshop usage check: ${preIdsRes.error.message}`);
  }
  if (reflIdsRes.error) {
    console.error("[admin-resources] Failed to load reflections:", reflIdsRes.error);
    errors.push(`Reflections usage check: ${reflIdsRes.error.message}`);
  }

  // Page through all resources so large catalogs never truncate silently at 1000 rows
  const allRows: {
    id: string;
    section_id: string;
    content_type: string;
    title: string;
    link: string | null;
    instructions: string | null;
    is_archived: boolean;
  }[] = [];

  let offset = 0;
  while (true) {
    const { data, error } = await supabase
      .from("resources")
      .select("id, section_id, content_type, title, link, instructions, is_archived")
      .order("title", { ascending: true })
      .range(offset, offset + PAGE_SIZE - 1);

    if (error) {
      console.error("[admin-resources] Failed to load resources:", error);
      errors.push(`Resources: ${error.message} (${error.code ?? "error"})`);
      break;
    }

    const batch = data ?? [];
    allRows.push(...batch);
    if (batch.length < PAGE_SIZE) break;
    offset += PAGE_SIZE;
  }

  const usedIds = new Set<string>();
  for (const r of planIdsRes.data ?? []) usedIds.add(r.resource_id);
  for (const r of preIdsRes.data ?? []) usedIds.add(r.resource_id);
  for (const r of reflIdsRes.data ?? []) usedIds.add(r.resource_id);

  const sections: ResourceSection[] = (secRes.data ?? []).map((s) => ({
    id: s.id,
    slug: s.slug,
    nameEn: s.name_en,
    nameHi: s.name_hi ?? null,
    nameMr: s.name_mr ?? null,
    icon: s.icon as SectionIconKey,
    sortOrder: s.sort_order ?? 0,
    isActive: Boolean(s.is_active),
  }));

  const sectionMap = new Map(sections.map((s) => [s.id, s]));

  const items: ResourceItem[] = allRows.map((r) => {
    const sec = sectionMap.get(r.section_id);
    return {
      id: r.id,
      type: (sec?.slug as ResourceType) || "article",
      sectionId: r.section_id,
      sectionName: sec?.nameEn ?? "Resource",
      sectionIcon: sec?.icon ?? "leaf",
      contentType: (r.content_type as ResourceContentType) ?? "link",
      instructions: r.instructions ?? null,
      isArchived: Boolean(r.is_archived),
      isUsed: usedIds.has(r.id),
      title: r.title,
      link: r.link ?? null,
    };
  });

  return {
    configured: true,
    authenticated: true,
    isAdmin: true,
    sections,
    items,
    loadError: errors.length > 0 ? errors.join(" • ") : null,
  };
}
