"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { createGroupAction } from "@/app/actions/community";
import {
  CheckIcon,
  ChevronRightIcon,
  CloseIcon,
  CommunityIcon,
  LockIcon,
  PlusIcon,
  SearchIcon,
} from "@/components/Icons";
import { useLanguage } from "@/components/LanguageProvider";
import { fmt } from "@/lib/i18n";
import type { BatchmateProfile, CommunityGroupSummary } from "@/types/nirman";

interface CommunityListViewProps {
  groups: CommunityGroupSummary[];
  batchmates: BatchmateProfile[];
  activeGroupId?: string;
  compact?: boolean;
}

function SmallAvatar({ person }: { person: BatchmateProfile }) {
  return (
    <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-cream border border-line overflow-hidden">
      {person.avatarUrl ? (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={person.avatarUrl}
          alt={person.fullName}
          className="h-full w-full object-cover"
        />
      ) : (
        <span className="font-serif text-xs font-bold text-mud">
          {person.initials}
        </span>
      )}
    </span>
  );
}

export function CommunityListView({
  groups,
  batchmates,
  activeGroupId,
  compact = false,
}: CommunityListViewProps) {
  const router = useRouter();
  const { t } = useLanguage();
  const [isPending, startTransition] = useTransition();
  const [showCreate, setShowCreate] = useState(false);
  const [groupName, setGroupName] = useState("");
  const [memberSearch, setMemberSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const filteredBatchmates = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return batchmates;
    return batchmates.filter(
      (b) =>
        b.fullName.toLowerCase().includes(q) ||
        (b.purpose ?? "").toLowerCase().includes(q)
    );
  }, [batchmates, memberSearch]);

  function toggleMember(uid: string) {
    setSelectedIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  }

  function handleCreate() {
    const clean = groupName.trim();
    if (clean.length < 2) {
      setError(t.community.errorGroupName);
      return;
    }
    setError(null);
    startTransition(async () => {
      const res = await createGroupAction({
        name: clean,
        memberIds: selectedIds,
      });
      if (!res.ok || !res.groupId) {
        setError(res.error ?? t.community.errorCreateGroup);
        return;
      }
      setShowCreate(false);
      setGroupName("");
      setMemberSearch("");
      setSelectedIds([]);
      router.push(`/community/${res.groupId}`);
    });
  }

  return (
    <div className={compact ? "p-3.5 space-y-3.5" : "px-4 md:px-6 lg:px-8 py-4 lg:py-6 space-y-4"}>
      {/* Privacy reminder */}
      <div className="rounded-2xl bg-leaf-pale/80 border border-leaf-light px-3.5 py-2.5 flex items-center gap-2 text-xs text-leaf-dark">
        <LockIcon className="h-4 w-4 shrink-0" />
        <span>{t.community.privacyNote}</span>
      </div>

      {/* Create Group Button */}
      <button
        type="button"
        onClick={() => {
          setError(null);
          setShowCreate(true);
        }}
        className="tap-scale w-full flex items-center justify-center gap-2 rounded-2xl bg-leaf hover:bg-leaf-dark text-cream py-3 text-sm font-bold shadow-[0_6px_16px_rgba(63,107,53,0.22)] cursor-pointer"
      >
        <PlusIcon className="h-4.5 w-4.5" />
        {t.community.createGroupBtn}
      </button>

      {/* Groups List */}
      <section className="space-y-2.5">
        <h2 className="font-serif text-base font-bold text-mud px-1">
          {t.community.yourGroups}
        </h2>

        {groups.length === 0 ? (
          <div className="rounded-3xl bg-card border border-dashed border-line p-6 text-center">
            <CommunityIcon className="mx-auto h-9 w-9 text-mud-soft opacity-60" />
            <p className="mt-2 font-serif text-sm font-bold text-mud">
              {t.community.emptyGroupsTitle}
            </p>
            <p className="mt-1 text-xs text-ink-muted">
              {t.community.emptyGroupsSub}
            </p>
          </div>
        ) : (
          <div className={compact ? "space-y-2" : "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-1 gap-2.5"}>
            {groups.map((group) => {
              const isActive = activeGroupId === group.id;
              return (
                <Link
                  key={group.id}
                  href={`/community/${group.id}`}
                  className={`tap-scale flex items-center justify-between gap-3 rounded-2xl border p-3.5 transition-colors ${
                    isActive
                      ? "bg-leaf-pale border-leaf"
                      : "bg-card border-line hover:border-leaf-light"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
                        isActive
                          ? "bg-leaf text-cream"
                          : "bg-leaf-pale text-leaf-dark"
                      }`}
                    >
                      <CommunityIcon className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="font-serif text-[15px] font-bold text-mud truncate">
                          {group.name}
                        </p>
                        {group.isCreator && (
                          <span className="rounded-full bg-cream-dark px-2 py-0.5 text-[9.5px] font-bold text-mud-soft shrink-0">
                            {t.community.creatorBadge}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-ink-muted">
                        {group.memberCount === 1
                          ? t.community.memberSingular
                          : fmt(t.community.membersCount, { count: group.memberCount })}
                      </p>
                    </div>
                  </div>
                  <ChevronRightIcon className="h-4.5 w-4.5 text-mud-soft shrink-0" />
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* Create Group Modal */}
      {showCreate && (
        <div
          className="fixed inset-0 z-50 flex items-end md:items-center md:p-4 justify-center bg-black/45"
          role="dialog"
          aria-modal="true"
          onClick={() => !isPending && setShowCreate(false)}
        >
          <div
            className="w-full max-w-[430px] md:max-w-lg max-h-[88dvh] overflow-y-auto rounded-t-3xl md:rounded-3xl bg-card border border-line p-5 pb-8 md:pb-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-lg font-bold text-mud">
                {t.community.createGroupTitle}
              </h3>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                aria-label={t.common.close}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-cream text-mud cursor-pointer"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label
                htmlFor="group-name"
                className="block text-[11px] font-bold uppercase tracking-wider text-mud-soft mb-1"
              >
                {t.community.groupNameLabel}
              </label>
              <input
                id="group-name"
                type="text"
                maxLength={60}
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                placeholder={t.community.groupNamePlaceholder}
                className="w-full rounded-2xl bg-cream border border-line px-3.5 py-2.5 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-leaf"
              />
            </div>

            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-mud-soft">
                {t.community.selectMembersLabel}
              </p>
              {batchmates.length === 0 ? (
                <p className="rounded-2xl bg-cream border border-dashed border-line p-3.5 text-xs text-ink-muted">
                  {t.community.noBatchmates}
                </p>
              ) : (
                <>
                  <div className="relative">
                    <SearchIcon className="h-4 w-4 text-mud-soft absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={memberSearch}
                      onChange={(e) => setMemberSearch(e.target.value)}
                      placeholder={t.community.searchBatchmatesPlaceholder}
                      className="w-full rounded-2xl bg-cream border border-line pl-9 pr-3 py-2 text-xs text-ink placeholder:text-ink-muted/60 focus:outline-none focus:ring-2 focus:ring-leaf"
                    />
                  </div>
                  {filteredBatchmates.length === 0 ? (
                    <p className="rounded-2xl bg-cream border border-dashed border-line p-3.5 text-xs text-ink-muted">
                      {t.community.noMatchingBatchmates}
                    </p>
                  ) : (
                    <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                      {filteredBatchmates.map((person) => {
                        const checked = selectedIds.includes(person.userId);
                        return (
                          <button
                            key={person.userId}
                            type="button"
                            onClick={() => toggleMember(person.userId)}
                            className={`w-full flex items-center justify-between gap-3 rounded-2xl border p-2.5 text-left transition-colors cursor-pointer ${
                              checked
                                ? "bg-leaf-pale border-leaf"
                                : "bg-cream border-line"
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <SmallAvatar person={person} />
                              <div className="min-w-0">
                                <span className="block text-sm font-semibold text-mud truncate">
                                  {person.fullName}
                                </span>
                                {person.purpose && (
                                  <span className="block text-[11px] italic text-ink-muted leading-snug line-clamp-1">
                                    {person.purpose}
                                  </span>
                                )}
                              </div>
                            </div>
                            <span
                              className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${
                                checked
                                  ? "bg-leaf border-leaf text-cream"
                                  : "border-line bg-card"
                              }`}
                            >
                              {checked && <CheckIcon className="h-3.5 w-3.5" />}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </div>

            {error && (
              <p className="rounded-xl bg-pending-soft border border-pending/40 px-3 py-2 text-xs font-semibold text-pending">
                {error}
              </p>
            )}

            <button
              type="button"
              disabled={isPending}
              onClick={handleCreate}
              className="tap-scale w-full rounded-2xl bg-leaf hover:bg-leaf-dark py-3 text-sm font-bold text-cream disabled:opacity-60 cursor-pointer"
            >
              {isPending ? t.community.creating : t.community.createBtn}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
