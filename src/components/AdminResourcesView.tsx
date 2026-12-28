"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import {
  bulkImportResourcesAction,
  createSectionAction,
  removeResourceItemAction,
  reorderSectionsAction,
  saveResourceItemAction,
  updateSectionAction,
} from "@/app/actions/resources";
import {
  CloseIcon,
  PlusIcon,
  SearchIcon,
  TrashIcon,
} from "@/components/Icons";
import {
  ResourceSectionIcon,
  SECTION_ICON_OPTIONS,
} from "@/components/ResourceSectionIcon";
import type {
  ResourceContentType,
  ResourceItem,
  ResourceSection,
  SectionIconKey,
} from "@/types/nirman";

interface AdminResourcesViewProps {
  sections: ResourceSection[];
  items: ResourceItem[];
  loadError?: string | null;
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function AdminResourcesView({
  sections,
  items,
  loadError = null,
}: AdminResourcesViewProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  // Section modal state
  const [sectionModal, setSectionModal] = useState<ResourceSection | "new" | null>(null);
  const [secNameEn, setSecNameEn] = useState("");
  const [secNameHi, setSecNameHi] = useState("");
  const [secNameMr, setSecNameMr] = useState("");
  const [secIcon, setSecIcon] = useState<SectionIconKey>("leaf");
  const [secActive, setSecActive] = useState(true);

  // Item filter & modal state
  const [filterSectionId, setFilterSectionId] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [itemModal, setItemModal] = useState<ResourceItem | "new" | null>(null);
  const [itemSectionId, setItemSectionId] = useState(sections[0]?.id ?? "");
  const [itemContentType, setItemContentType] = useState<ResourceContentType>("link");
  const [itemTitle, setItemTitle] = useState("");
  const [itemLink, setItemLink] = useState("");
  const [itemInstructions, setItemInstructions] = useState("");

  // CSV bulk import state
  const [showImport, setShowImport] = useState(false);
  const [csvText, setCsvText] = useState("");

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (filterSectionId !== "all" && item.sectionId !== filterSectionId) return false;
      if (q && !item.title.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [items, filterSectionId, search]);

  function openNewSection() {
    setSecNameEn("");
    setSecNameHi("");
    setSecNameMr("");
    setSecIcon("leaf");
    setSecActive(true);
    setSectionModal("new");
  }

  function openEditSection(sec: ResourceSection) {
    setSecNameEn(sec.nameEn);
    setSecNameHi(sec.nameHi ?? "");
    setSecNameMr(sec.nameMr ?? "");
    setSecIcon(sec.icon);
    setSecActive(sec.isActive);
    setSectionModal(sec);
  }

  function handleSaveSection(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res =
        sectionModal === "new"
          ? await createSectionAction({
              nameEn: secNameEn,
              nameHi: secNameHi || null,
              nameMr: secNameMr || null,
              icon: secIcon,
            })
          : sectionModal
          ? await updateSectionAction({
              id: sectionModal.id,
              nameEn: secNameEn,
              nameHi: secNameHi || null,
              nameMr: secNameMr || null,
              icon: secIcon,
              isActive: secActive,
            })
          : { ok: false, error: "Invalid section" };

      if (!res.ok) {
        setFeedback({ type: "err", text: res.error ?? "Could not save section." });
        return;
      }
      setSectionModal(null);
      setFeedback({ type: "ok", text: "Section saved." });
      router.refresh();
    });
  }

  function handleMoveSection(index: number, dir: -1 | 1) {
    const target = index + dir;
    if (target < 0 || target >= sections.length) return;
    const next = [...sections];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    setFeedback(null);
    startTransition(async () => {
      const res = await reorderSectionsAction(next.map((s) => s.id));
      if (!res.ok) {
        setFeedback({ type: "err", text: res.error ?? "Could not reorder sections." });
        return;
      }
      router.refresh();
    });
  }

  function openNewItem() {
    setItemSectionId(
      filterSectionId !== "all" ? filterSectionId : sections[0]?.id ?? ""
    );
    setItemContentType("link");
    setItemTitle("");
    setItemLink("");
    setItemInstructions("");
    setItemModal("new");
  }

  function openEditItem(item: ResourceItem) {
    setItemSectionId(item.sectionId ?? sections[0]?.id ?? "");
    setItemContentType(item.contentType ?? "link");
    setItemTitle(item.title);
    setItemLink(item.link ?? "");
    setItemInstructions(item.instructions ?? "");
    setItemModal(item);
  }

  function handleSaveItem(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await saveResourceItemAction({
        id: itemModal && itemModal !== "new" ? itemModal.id : null,
        sectionId: itemSectionId,
        contentType: itemContentType,
        title: itemTitle,
        link: itemContentType === "link" ? itemLink || null : null,
        instructions: itemContentType === "action" ? itemInstructions || null : null,
      });
      if (!res.ok) {
        setFeedback({ type: "err", text: res.error ?? "Could not save item." });
        return;
      }
      setItemModal(null);
      setFeedback({ type: "ok", text: "Resource item saved." });
      router.refresh();
    });
  }

  function handleRemoveItem(item: ResourceItem) {
    setFeedback(null);
    startTransition(async () => {
      const res = await removeResourceItemAction(item.id);
      if (!res.ok) {
        setFeedback({ type: "err", text: res.error ?? "Could not remove item." });
        return;
      }
      setFeedback({
        type: "ok",
        text: res.message ?? "Item removed.",
      });
      router.refresh();
    });
  }

  function handleImportCsv() {
    setFeedback(null);
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) {
      setFeedback({ type: "err", text: "Paste CSV rows first." });
      return;
    }

    const firstCols = parseCsvLine(lines[0]).map((c) => c.toLowerCase());
    const startIdx =
      firstCols[0] === "section" || firstCols[0] === "type" ? 1 : 0;

    const parsedRows = lines.slice(startIdx).map((line) => {
      const cols = parseCsvLine(line);
      // Support both: section,content_type,title,link_or_instructions
      // and legacy: type,title,link
      if (cols.length >= 3 && ["action", "question", "link"].includes((cols[1] ?? "").toLowerCase())) {
        return {
          sectionName: cols[0] ?? "",
          contentType: (cols[1] ?? "link").toLowerCase() as ResourceContentType,
          title: cols[2] ?? "",
          linkOrInstructions: cols[3] ?? "",
        };
      }
      return {
        sectionName: cols[0] ?? "",
        contentType: "link" as ResourceContentType,
        title: cols[1] ?? "",
        linkOrInstructions: cols[2] ?? "",
      };
    });

    startTransition(async () => {
      const res = await bulkImportResourcesAction(parsedRows);
      if (!res.ok) {
        setFeedback({ type: "err", text: res.error ?? "Import failed." });
        return;
      }
      setCsvText("");
      setShowImport(false);
      setFeedback({ type: "ok", text: res.message ?? "CSV imported." });
      router.refresh();
    });
  }

  const editingItemLocked =
    itemModal !== null && itemModal !== "new" && Boolean(itemModal.isUsed);

  return (
    <div className="px-4 md:px-6 lg:px-8 py-4 lg:py-6 space-y-5">
      {loadError && (
        <div
          role="alert"
          className="rounded-2xl border border-pending/50 bg-pending-soft px-3.5 py-2.5 text-xs font-semibold text-pending"
        >
          Failed to load resources: {loadError}
        </div>
      )}
      {feedback && (
        <div
          className={`rounded-2xl border px-3.5 py-2.5 text-xs font-semibold ${
            feedback.type === "ok"
              ? "bg-leaf-pale border-leaf-light text-leaf-dark"
              : "bg-pending-soft border-pending/40 text-pending"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* 1. Sections manager */}
      <section className="rounded-3xl bg-card border border-line p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-serif text-base font-bold text-mud">Sections</h2>
            <p className="text-[11px] text-ink-muted">
              Add, rename, reorder, or hide sections. Hidden sections stay readable for existing youth history.
            </p>
          </div>
          <button
            type="button"
            onClick={openNewSection}
            className="tap-scale inline-flex items-center gap-1 rounded-xl bg-leaf hover:bg-leaf-dark px-3 py-2 text-xs font-bold text-cream cursor-pointer shrink-0"
          >
            <PlusIcon className="h-3.5 w-3.5" />
            Add Section
          </button>
        </div>

        <div className="space-y-2">
          {sections.map((sec, idx) => (
            <div
              key={sec.id}
              className={`rounded-2xl border p-3 flex items-center justify-between gap-3 ${
                sec.isActive
                  ? "bg-cream border-line"
                  : "bg-cream/55 border-dashed border-line opacity-75"
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-leaf-pale text-leaf-dark">
                  <ResourceSectionIcon icon={sec.icon} className="h-4.5 w-4.5" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-mud truncate">
                    {sec.nameEn}
                    {!sec.isActive && (
                      <span className="ml-2 rounded-full bg-cream-dark px-2 py-0.5 text-[10px] font-bold text-ink-muted">
                        Hidden
                      </span>
                    )}
                  </p>
                  <p className="text-[11px] text-ink-muted truncate">
                    {[sec.nameHi, sec.nameMr].filter(Boolean).join(" • ") || "No translations"}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  disabled={isPending || idx === 0}
                  onClick={() => handleMoveSection(idx, -1)}
                  className="rounded-lg bg-card border border-line px-2 py-1 text-[11px] font-bold text-mud disabled:opacity-40 cursor-pointer"
                >
                  ↑
                </button>
                <button
                  type="button"
                  disabled={isPending || idx === sections.length - 1}
                  onClick={() => handleMoveSection(idx, 1)}
                  className="rounded-lg bg-card border border-line px-2 py-1 text-[11px] font-bold text-mud disabled:opacity-40 cursor-pointer"
                >
                  ↓
                </button>
                <button
                  type="button"
                  onClick={() => openEditSection(sec)}
                  className="rounded-lg bg-card border border-line px-2.5 py-1 text-[11px] font-bold text-leaf-dark hover:bg-leaf-pale cursor-pointer"
                >
                  Edit
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 2. Items manager */}
      <section className="rounded-3xl bg-card border border-line p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-serif text-base font-bold text-mud">
              Resource Items ({filteredItems.length})
            </h2>
            <p className="text-[11px] text-ink-muted">
              Used items are archived on remove so youth history stays intact.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowImport((v) => !v)}
              className="tap-scale rounded-xl bg-cream border border-line px-3 py-2 text-xs font-bold text-mud hover:border-leaf-light cursor-pointer"
            >
              Bulk CSV Import
            </button>
            <button
              type="button"
              disabled={sections.length === 0}
              onClick={openNewItem}
              className="tap-scale inline-flex items-center gap-1 rounded-xl bg-leaf hover:bg-leaf-dark px-3 py-2 text-xs font-bold text-cream disabled:opacity-50 cursor-pointer"
            >
              <PlusIcon className="h-3.5 w-3.5" />
              Add Item
            </button>
          </div>
        </div>

        {showImport && (
          <div className="rounded-2xl bg-cream border border-line p-3 space-y-2">
            <p className="text-[11px] text-ink-muted">
              Format: <code>section,content_type,title,link_or_instructions</code> (or legacy <code>type,title,link</code>).
              content_type can be <code>action</code>, <code>question</code>, or <code>link</code>.
            </p>
            <textarea
              rows={5}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder={"Book,link,Wings of Fire,https://example.com\nReflection,question,What value mattered most this month?,"}
              className="w-full rounded-xl bg-card border border-line p-2.5 text-xs text-ink font-mono focus:outline-none focus:ring-2 focus:ring-leaf"
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isPending}
                onClick={handleImportCsv}
                className="rounded-xl bg-leaf px-3.5 py-2 text-xs font-bold text-cream disabled:opacity-50 cursor-pointer"
              >
                Import Rows
              </button>
              <button
                type="button"
                onClick={() => setShowImport(false)}
                className="rounded-xl bg-card border border-line px-3 py-2 text-xs font-bold text-mud cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <SearchIcon className="h-4 w-4 text-mud-soft absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search items..."
              className="w-full rounded-2xl bg-cream border border-line pl-9 pr-3 py-2 text-xs text-ink focus:outline-none focus:ring-2 focus:ring-leaf"
            />
          </div>
          <select
            value={filterSectionId}
            onChange={(e) => setFilterSectionId(e.target.value)}
            className="rounded-2xl bg-cream border border-line px-3 py-2 text-xs font-bold text-mud focus:outline-none focus:ring-2 focus:ring-leaf"
          >
            <option value="all">All sections</option>
            {sections.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nameEn}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-2 max-h-[540px] overflow-y-auto pr-0.5">
          {filteredItems.length === 0 ? (
            <p className="py-6 text-center text-xs text-ink-muted">
              No matching resource items found.
            </p>
          ) : (
            filteredItems.map((item) => (
              <div
                key={item.id}
                className={`rounded-2xl border p-3 flex items-center justify-between gap-3 ${
                  item.isArchived
                    ? "bg-cream/55 border-dashed border-line opacity-70"
                    : "bg-cream border-line"
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-leaf-pale text-leaf-dark">
                    <ResourceSectionIcon icon={item.sectionIcon} className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-mud-soft">
                      {item.sectionName} • {item.contentType ?? "link"}
                      {item.isArchived ? " • Archived" : ""}
                      {item.isUsed ? " • In use" : ""}
                    </p>
                    <p className="text-xs font-bold text-mud truncate">
                      {item.title}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEditItem(item)}
                    className="rounded-lg bg-card border border-line px-2.5 py-1 text-[11px] font-bold text-leaf-dark hover:bg-leaf-pale cursor-pointer"
                  >
                    Edit
                  </button>
                  {!item.isArchived && (
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handleRemoveItem(item)}
                      title={item.isUsed ? "Archive item" : "Delete unused item"}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-card border border-line text-mud hover:bg-pending-soft hover:text-pending cursor-pointer"
                    >
                      <TrashIcon className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Section Modal */}
      {sectionModal && (
        <div
          className="fixed inset-0 z-50 flex items-end md:items-center md:p-4 justify-center bg-black/45"
          role="dialog"
          aria-modal="true"
          onClick={() => !isPending && setSectionModal(null)}
        >
          <form
            onSubmit={handleSaveSection}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[430px] md:max-w-md rounded-t-3xl md:rounded-3xl bg-card border border-line p-5 pb-7 shadow-2xl space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-lg font-bold text-mud">
                {sectionModal === "new" ? "Add Section" : "Edit Section"}
              </h3>
              <button
                type="button"
                onClick={() => setSectionModal(null)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-cream text-mud cursor-pointer"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>

            <input
              type="text"
              required
              value={secNameEn}
              onChange={(e) => setSecNameEn(e.target.value)}
              placeholder="Section name (English)"
              className="w-full rounded-xl bg-cream border border-line px-3 py-2 text-xs text-ink"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={secNameHi}
                onChange={(e) => setSecNameHi(e.target.value)}
                placeholder="Hindi (optional)"
                className="w-full rounded-xl bg-cream border border-line px-3 py-2 text-xs text-ink"
              />
              <input
                type="text"
                value={secNameMr}
                onChange={(e) => setSecNameMr(e.target.value)}
                placeholder="Marathi (optional)"
                className="w-full rounded-xl bg-cream border border-line px-3 py-2 text-xs text-ink"
              />
            </div>

            <div>
              <p className="text-[10.5px] font-bold uppercase tracking-wider text-mud-soft mb-1.5">
                Icon
              </p>
              <div className="grid grid-cols-6 gap-1.5">
                {SECTION_ICON_OPTIONS.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setSecIcon(opt.key)}
                    title={opt.label}
                    className={`h-9 rounded-xl border flex items-center justify-center cursor-pointer ${
                      secIcon === opt.key
                        ? "bg-leaf text-cream border-leaf"
                        : "bg-cream text-mud border-line"
                    }`}
                  >
                    <ResourceSectionIcon icon={opt.key} className="h-4 w-4" />
                  </button>
                ))}
              </div>
            </div>

            {sectionModal !== "new" && (
              <label className="flex items-center gap-2 text-xs font-semibold text-mud cursor-pointer">
                <input
                  type="checkbox"
                  checked={secActive}
                  onChange={(e) => setSecActive(e.target.checked)}
                />
                Visible to youths (active)
              </label>
            )}

            <button
              type="submit"
              disabled={isPending}
              className="w-full rounded-2xl bg-leaf hover:bg-leaf-dark py-2.5 text-sm font-bold text-cream disabled:opacity-60 cursor-pointer"
            >
              {isPending ? "Saving..." : "Save Section"}
            </button>
          </form>
        </div>
      )}

      {/* Item Modal */}
      {itemModal && (
        <div
          className="fixed inset-0 z-50 flex items-end md:items-center md:p-4 justify-center bg-black/45"
          role="dialog"
          aria-modal="true"
          onClick={() => !isPending && setItemModal(null)}
        >
          <form
            onSubmit={handleSaveItem}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[430px] md:max-w-md rounded-t-3xl md:rounded-3xl bg-card border border-line p-5 pb-7 shadow-2xl space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-lg font-bold text-mud">
                {itemModal === "new" ? "Add Resource Item" : "Edit Resource Item"}
              </h3>
              <button
                type="button"
                onClick={() => setItemModal(null)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-cream text-mud cursor-pointer"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>

            <select
              value={itemSectionId}
              onChange={(e) => setItemSectionId(e.target.value)}
              className="w-full rounded-xl bg-cream border border-line px-3 py-2 text-xs font-bold text-mud"
            >
              {sections.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nameEn}
                </option>
              ))}
            </select>

            <div>
              <select
                value={itemContentType}
                disabled={editingItemLocked}
                onChange={(e) =>
                  setItemContentType(e.target.value as ResourceContentType)
                }
                className="w-full rounded-xl bg-cream border border-line px-3 py-2 text-xs font-bold text-mud disabled:opacity-60"
              >
                <option value="link">Link (title + optional https link)</option>
                <option value="action">Action (title + optional instructions)</option>
                <option value="question">Question (question text only)</option>
              </select>
              {editingItemLocked && (
                <p className="mt-1 text-[10.5px] text-ink-muted">
                  Content type is locked because youths already use this item.
                </p>
              )}
            </div>

            <input
              type="text"
              required
              value={itemTitle}
              onChange={(e) => setItemTitle(e.target.value)}
              placeholder={
                itemContentType === "question" ? "Question text" : "Title"
              }
              className="w-full rounded-xl bg-cream border border-line px-3 py-2 text-xs text-ink"
            />

            {itemContentType === "link" && (
              <input
                type="url"
                value={itemLink}
                onChange={(e) => setItemLink(e.target.value)}
                placeholder="https://... (optional)"
                className="w-full rounded-xl bg-cream border border-line px-3 py-2 text-xs text-ink"
              />
            )}

            {itemContentType === "action" && (
              <textarea
                rows={3}
                value={itemInstructions}
                onChange={(e) => setItemInstructions(e.target.value)}
                placeholder="Instructions (optional)"
                className="w-full rounded-xl bg-cream border border-line p-2.5 text-xs text-ink"
              />
            )}

            <button
              type="submit"
              disabled={isPending}
              className="w-full rounded-2xl bg-leaf hover:bg-leaf-dark py-2.5 text-sm font-bold text-cream disabled:opacity-60 cursor-pointer"
            >
              {isPending ? "Saving..." : "Save Item"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
