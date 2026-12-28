"use server";

import { revalidatePath } from "next/cache";
import { getCurrentProfileResult } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import type { ResourceContentType, SectionIconKey } from "@/types/nirman";

const ALLOWED_ICONS: SectionIconKey[] = [
  "book",
  "movie",
  "article",
  "video",
  "question",
  "action",
  "compass",
  "heart",
  "leaf",
  "lightbulb",
  "users",
  "sparkles",
];

const ALLOWED_CONTENT_TYPES: ResourceContentType[] = ["action", "question", "link"];

export interface ResourceActionResult {
  ok: boolean;
  error?: string;
  message?: string;
  archived?: boolean;
}

function makeSlug(name: string): string {
  const base = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return base || `section-${Date.now().toString(36)}`;
}

function validateHttpsLink(raw: string | null | undefined): {
  ok: true;
  value: string | null;
} | {
  ok: false;
  error: string;
} {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return { ok: true, value: null };
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") {
      return { ok: false, error: "Link must start with https://" };
    }
    return { ok: true, value: parsed.toString() };
  } catch {
    return { ok: false, error: "Please enter a valid https:// link." };
  }
}

async function requireAdmin() {
  if (!isSupabaseConfigured()) {
    return { ok: false as const, error: "Supabase is not configured." };
  }
  const profileRes = await getCurrentProfileResult();
  if (!profileRes.authenticated || profileRes.profile.role !== "admin") {
    return { ok: false as const, error: "Admin access is required." };
  }
  const supabase = await createClient();
  return { ok: true as const, supabase };
}

function revalidateAllResourcePaths() {
  revalidatePath("/admin/resources");
  revalidatePath("/admin");
  revalidatePath("/");
  revalidatePath("/calendar");
  revalidatePath("/journey");
  revalidatePath("/reflections");
}

export async function createSectionAction(input: {
  nameEn: string;
  nameHi?: string | null;
  nameMr?: string | null;
  icon: SectionIconKey;
}): Promise<ResourceActionResult> {
  const nameEn = input.nameEn.trim();
  if (!nameEn || nameEn.length > 60) {
    return { ok: false, error: "Section name (English) must be 1–60 characters." };
  }
  if (!ALLOWED_ICONS.includes(input.icon)) {
    return { ok: false, error: "Please choose a valid icon." };
  }

  const auth = await requireAdmin();
  if (!auth.ok) return { ok: false, error: auth.error };

  const { data: existing } = await auth.supabase
    .from("resource_sections")
    .select("sort_order")
    .order("sort_order", { ascending: false })
    .limit(1);

  const nextOrder = ((existing?.[0]?.sort_order as number | undefined) ?? 0) + 1;
  const slug = `${makeSlug(nameEn)}-${Math.random().toString(36).slice(2, 6)}`;

  const { error } = await auth.supabase.from("resource_sections").insert({
    slug,
    name_en: nameEn,
    name_hi: input.nameHi?.trim() || null,
    name_mr: input.nameMr?.trim() || null,
    icon: input.icon,
    sort_order: nextOrder,
    is_active: true,
  });

  if (error) {
    if (error.code === "23505") {
      return { ok: false, error: "A section with this name already exists." };
    }
    console.error("[resources] createSectionAction failed:", error);
    return { ok: false, error: error.message || "Could not create section." };
  }

  revalidateAllResourcePaths();
  return { ok: true };
}

export async function updateSectionAction(input: {
  id: string;
  nameEn: string;
  nameHi?: string | null;
  nameMr?: string | null;
  icon: SectionIconKey;
  isActive: boolean;
}): Promise<ResourceActionResult> {
  const nameEn = input.nameEn.trim();
  if (!input.id) return { ok: false, error: "Section ID is required." };
  if (!nameEn || nameEn.length > 60) {
    return { ok: false, error: "Section name (English) must be 1–60 characters." };
  }
  if (!ALLOWED_ICONS.includes(input.icon)) {
    return { ok: false, error: "Please choose a valid icon." };
  }

  const auth = await requireAdmin();
  if (!auth.ok) return { ok: false, error: auth.error };

  const { error } = await auth.supabase
    .from("resource_sections")
    .update({
      name_en: nameEn,
      name_hi: input.nameHi?.trim() || null,
      name_mr: input.nameMr?.trim() || null,
      icon: input.icon,
      is_active: input.isActive,
      updated_at: new Date().toISOString(),
    })
    .eq("id", input.id);

  if (error) {
    if (error.code === "23505") {
      return { ok: false, error: "A section with this name already exists." };
    }
    console.error("[resources] updateSectionAction failed:", error);
    return { ok: false, error: error.message || "Could not update section." };
  }

  revalidateAllResourcePaths();
  return { ok: true };
}

export async function reorderSectionsAction(
  orderedIds: string[]
): Promise<ResourceActionResult> {
  if (orderedIds.length === 0) return { ok: true };
  const auth = await requireAdmin();
  if (!auth.ok) return { ok: false, error: auth.error };

  for (let i = 0; i < orderedIds.length; i += 1) {
    const { error } = await auth.supabase
      .from("resource_sections")
      .update({ sort_order: i + 1, updated_at: new Date().toISOString() })
      .eq("id", orderedIds[i]);
    if (error) {
      return { ok: false, error: "Could not reorder sections." };
    }
  }

  revalidateAllResourcePaths();
  return { ok: true };
}

export async function saveResourceItemAction(input: {
  id?: string | null;
  sectionId: string;
  contentType: ResourceContentType;
  title: string;
  link?: string | null;
  instructions?: string | null;
}): Promise<ResourceActionResult> {
  const title = input.title.trim();
  if (!input.sectionId) return { ok: false, error: "Please choose a section." };
  if (!ALLOWED_CONTENT_TYPES.includes(input.contentType)) {
    return { ok: false, error: "Invalid content type." };
  }
  if (!title) {
    return {
      ok: false,
      error:
        input.contentType === "question"
          ? "Please enter the question text."
          : "Please enter a title.",
    };
  }

  let cleanLink: string | null = null;
  if (input.contentType === "link") {
    const checked = validateHttpsLink(input.link);
    if (!checked.ok) return { ok: false, error: checked.error };
    cleanLink = checked.value;
  }

  const cleanInstructions =
    input.contentType === "action" ? input.instructions?.trim() || null : null;

  const auth = await requireAdmin();
  if (!auth.ok) return { ok: false, error: auth.error };

  if (input.id) {
    const { error } = await auth.supabase
      .from("resources")
      .update({
        section_id: input.sectionId,
        content_type: input.contentType,
        title,
        link: cleanLink,
        instructions: cleanInstructions,
        updated_at: new Date().toISOString(),
      })
      .eq("id", input.id);

    if (error) {
      if (error.message?.includes("USED_RESOURCE_TYPE_LOCKED")) {
        return {
          ok: false,
          error:
            "This item is already used by youths, so its content type cannot be changed.",
        };
      }
      if (error.code === "23505") {
        return { ok: false, error: "An item with this title already exists in that section." };
      }
      return { ok: false, error: "Could not update resource item." };
    }
  } else {
    const { error } = await auth.supabase.from("resources").insert({
      section_id: input.sectionId,
      content_type: input.contentType,
      title,
      link: cleanLink,
      instructions: cleanInstructions,
      is_archived: false,
    });

    if (error) {
      if (error.code === "23505") {
        return { ok: false, error: "An item with this title already exists in that section." };
      }
      return { ok: false, error: "Could not create resource item." };
    }
  }

  revalidateAllResourcePaths();
  return { ok: true };
}

export async function removeResourceItemAction(
  resourceId: string
): Promise<ResourceActionResult> {
  if (!resourceId) return { ok: false, error: "Resource ID is required." };
  const auth = await requireAdmin();
  if (!auth.ok) return { ok: false, error: auth.error };

  const { data: isUsed, error: usedErr } = await auth.supabase.rpc(
    "is_resource_used",
    { p_resource_id: resourceId }
  );

  if (usedErr) {
    return { ok: false, error: "Could not check whether this item is in use." };
  }

  if (isUsed) {
    const { error } = await auth.supabase
      .from("resources")
      .update({ is_archived: true, updated_at: new Date().toISOString() })
      .eq("id", resourceId);
    if (error) {
      return { ok: false, error: "Could not archive this item." };
    }
    revalidateAllResourcePaths();
    return {
      ok: true,
      archived: true,
      message: "Item is in use by youths — archived so their history stays intact.",
    };
  }

  const { error } = await auth.supabase
    .from("resources")
    .delete()
    .eq("id", resourceId);

  if (error) {
    return { ok: false, error: "Could not delete this item." };
  }

  revalidateAllResourcePaths();
  return {
    ok: true,
    archived: false,
    message: "Unused item deleted permanently.",
  };
}

export async function bulkImportResourcesAction(
  rows: {
    sectionName: string;
    contentType: ResourceContentType;
    title: string;
    linkOrInstructions: string;
  }[]
): Promise<ResourceActionResult> {
  if (!rows || rows.length === 0) {
    return { ok: false, error: "No rows found to import." };
  }
  const auth = await requireAdmin();
  if (!auth.ok) return { ok: false, error: auth.error };

  const { data: sections, error: secErr } = await auth.supabase
    .from("resource_sections")
    .select("id, slug, name_en");

  if (secErr || !sections) {
    return { ok: false, error: "Could not load sections." };
  }

  const byKey = new Map<string, string>();
  for (const s of sections) {
    byKey.set(s.slug.toLowerCase(), s.id);
    byKey.set(s.name_en.trim().toLowerCase(), s.id);
  }

  const toInsert: {
    section_id: string;
    content_type: ResourceContentType;
    title: string;
    link: string | null;
    instructions: string | null;
  }[] = [];

  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    const secId = byKey.get(row.sectionName.trim().toLowerCase());
    if (!secId) {
      return {
        ok: false,
        error: `Row ${i + 1}: unknown section "${row.sectionName}". Create it first.`,
      };
    }
    const title = row.title.trim();
    if (!title) {
      return { ok: false, error: `Row ${i + 1}: title is required.` };
    }
    if (!ALLOWED_CONTENT_TYPES.includes(row.contentType)) {
      return {
        ok: false,
        error: `Row ${i + 1}: content_type must be action, question, or link.`,
      };
    }

    let link: string | null = null;
    let instructions: string | null = null;
    if (row.contentType === "link" && row.linkOrInstructions.trim()) {
      const checked = validateHttpsLink(row.linkOrInstructions);
      if (!checked.ok) {
        return { ok: false, error: `Row ${i + 1}: ${checked.error}` };
      }
      link = checked.value;
    } else if (row.contentType === "action" && row.linkOrInstructions.trim()) {
      instructions = row.linkOrInstructions.trim();
    }

    toInsert.push({
      section_id: secId,
      content_type: row.contentType,
      title,
      link,
      instructions,
    });
  }

  const { error } = await auth.supabase.from("resources").insert(toInsert);
  if (error) {
    if (error.code === "23505") {
      return {
        ok: false,
        error: "Import stopped: one or more items already exist in the same section.",
      };
    }
    return { ok: false, error: "Could not import CSV items." };
  }

  revalidateAllResourcePaths();
  return {
    ok: true,
    message: `Imported ${toInsert.length} items successfully.`,
  };
}
