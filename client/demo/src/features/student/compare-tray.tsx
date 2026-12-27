// CompareSelectionTray + CompareBottomBar — responsive builder controls (§6.1s).
'use client';

import { useMemo, useState, type CSSProperties } from 'react';
import Image from 'next/image';
import { Btn } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { StudentCard } from '@/components/ui/student-card';
import { StudentSkeleton } from '@/components/ui/student-feedback';
import type { CollegeDetail } from '@/hooks/use-college-detail';
import { collegeImage } from '@/lib/campus-photo';
import { BOTTOM_NAV, SAFE_BOTTOM } from '@/lib/tokens';

type CompareSelectionTrayProps = {
  selectedIds: string[];
  colleges: CollegeDetail[];
  onRemove: (id: string) => void;
  onChoose: () => void;
  onCompare: () => void;
  compact?: boolean;
};

type SelectionSlotProps = {
  id?: string;
  college?: CollegeDetail;
  onRemove: (id: string) => void;
  onChoose: () => void;
  compact?: boolean;
};

function trayCopy(count: number) {
  if (count === 0) {
    return {
      title: 'Build your college comparison',
      message:
        "Choose at least 2 colleges. We'll compare fees, ratings, placements, accreditation and hostel availability.",
      hint: 'Select 2 to start · add up to 5',
    };
  }
  if (count === 1) {
    return {
      title: 'Great—choose one more college.',
      message: 'One more choice unlocks the side-by-side comparison.',
      hint: 'Select 1 more · add up to 5',
    };
  }
  return {
    title: 'Your comparison is ready.',
    message: 'You can add up to 5 colleges.',
    hint: `${count} of 5 colleges selected`,
  };
}

function compareLabel(count: number): string {
  if (count === 0) return 'Choose 2 colleges';
  if (count === 1) return 'Select 1 more';
  return `Compare ${count} colleges`;
}

function SelectionSlot({ id, college, onRemove, onChoose, compact = false }: SelectionSlotProps) {
  if (!id) {
    return (
      <button
        type="button"
        onClick={onChoose}
        className={`flex w-full items-center justify-center gap-1.5 rounded-2xl border border-dashed border-lumina-border px-2 text-xs font-semibold text-lumina-muted-foreground hover:border-lumina-primary hover:text-lumina-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lumina-primary ${compact ? 'min-h-[52px]' : 'min-h-[58px]'}`}
      >
        <I.Plus size={15} /> Choose college
      </button>
    );
  }

  if (!college) return <StudentSkeleton className="h-[58px] rounded-2xl" />;

  return (
    <div className={`flex items-center gap-2 rounded-2xl bg-lumina-secondary/55 p-2 ${compact ? 'min-h-[52px]' : 'min-h-[58px]'}`}>
      <div className={`relative shrink-0 overflow-hidden rounded-xl ${compact ? 'h-8 w-8' : 'h-10 w-10'}`}>
        <Image
          src={collegeImage(college.id, college.image_url)}
          alt=""
          fill
          sizes={compact ? '32px' : '40px'}
          className="object-cover"
        />
      </div>
      <span
        className="min-w-0 flex-1 truncate text-xs font-semibold text-lumina-foreground"
        title={college.name}
      >
        {college.name}
      </span>
      <button
        type="button"
        onClick={() => onRemove(id)}
        aria-label={`Remove ${college.name} from comparison`}
        className={`flex shrink-0 items-center justify-center rounded-full text-lumina-muted-foreground hover:bg-lumina-muted hover:text-lumina-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lumina-primary ${compact ? 'h-8 w-8' : 'h-9 w-9'}`}
      >
        <I.X size={14} />
      </button>
    </div>
  );
}

export function CompareSelectionTray({
  selectedIds,
  colleges,
  onRemove,
  onChoose,
  onCompare,
  compact = false,
}: CompareSelectionTrayProps) {
  const [optionalExpanded, setOptionalExpanded] = useState(false);
  const collegeMap = useMemo(
    () => new Map(colleges.map((college) => [college.id, college])),
    [colleges],
  );
  const copy = trayCopy(selectedIds.length);
  const primaryIds = [selectedIds[0], selectedIds[1]];
  const optionalSelectionCount = Math.max(0, selectedIds.length - 2);
  const showOptional = optionalExpanded || optionalSelectionCount > 0;

  if (compact) {
    const compactIds = selectedIds.length >= 2
      ? selectedIds
      : [selectedIds[0], selectedIds[1]];
    const compactMessage = selectedIds.length === 0
      ? 'Pick two colleges to unlock side-by-side results.'
      : selectedIds.length === 1
        ? 'One more college is needed to compare.'
        : 'Ready to compare. You can still add up to 5.';

    return (
      <StudentCard className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-lumina-foreground">Your comparison</h2>
            <p className="mt-0.5 text-xs text-lumina-muted-foreground">{compactMessage}</p>
          </div>
          <span className="shrink-0 rounded-full bg-lumina-primary/10 px-2.5 py-1 text-[11px] font-semibold text-lumina-primary">
            {selectedIds.length}/5
          </span>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {compactIds.map((id, index) => (
            <SelectionSlot
              key={id || `compact-${index}`}
              id={id}
              college={id ? collegeMap.get(id) : undefined}
              onRemove={onRemove}
              onChoose={onChoose}
              compact
            />
          ))}
        </div>
        <p className="sr-only" role="status" aria-live="polite">
          {selectedIds.length} of 5 colleges selected
        </p>
      </StudentCard>
    );
  }

  return (
    <StudentCard className="p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold">
            {copy.title}
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-lumina-muted-foreground">{copy.message}</p>
        </div>
        <span className="shrink-0 rounded-full bg-lumina-primary/10 px-2.5 py-1 text-[11px] font-semibold text-lumina-primary">
          {selectedIds.length}/5
        </span>
      </div>

      <div className="mt-4 grid gap-2">
        {primaryIds.map((id, index) => (
          <SelectionSlot
            key={id || `primary-${index}`}
            id={id}
            college={id ? collegeMap.get(id) : undefined}
            onRemove={onRemove}
            onChoose={onChoose}
          />
        ))}
      </div>

      <button
        type="button"
        onClick={() => {
          if (optionalSelectionCount === 0) setOptionalExpanded((value) => !value);
        }}
        aria-expanded={showOptional}
        className="mt-3 min-h-[32px] rounded-full bg-lumina-muted px-3 text-[11px] font-semibold text-lumina-muted-foreground hover:text-lumina-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lumina-primary"
      >
        {optionalSelectionCount > 0
          ? `${optionalSelectionCount} of 3 optional selected`
          : showOptional
            ? 'Hide optional slots'
            : '+3 optional'}
      </button>

      {showOptional ? (
        <div className="mt-3 grid gap-2">
          {[0, 1, 2].map((index) => {
            const id = selectedIds[index + 2];
            return (
              <SelectionSlot
                key={id || `optional-${index}`}
                id={id}
                college={id ? collegeMap.get(id) : undefined}
                onRemove={onRemove}
                onChoose={onChoose}
              />
            );
          })}
        </div>
      ) : null}

      <p className="mt-4 text-xs font-medium text-lumina-muted-foreground" role="status" aria-live="polite">
        {selectedIds.length} of 5 colleges selected
      </p>
      <p className="mt-1 text-[11px] text-lumina-muted-foreground">{copy.hint}</p>

      <Btn
        tone="trust"
        full
        className="mt-4"
        disabled={selectedIds.length < 2}
        onClick={onCompare}
      >
        {compareLabel(selectedIds.length)}
      </Btn>
    </StudentCard>
  );
}

export function CompareBottomBar({
  count,
  onCompare,
}: {
  count: number;
  onCompare: () => void;
}) {
  const style = {
    '--compare-bottom': `calc(${BOTTOM_NAV} + ${SAFE_BOTTOM} + 12px)`,
  } as CSSProperties;

  const message = count === 0 ? 'Choose 2 colleges to compare' : count === 1 ? 'Select 1 more' : 'Ready to compare';

  return (
    <div
      className="fixed bottom-[var(--compare-bottom)] left-3 right-3 z-20 flex items-center gap-3 rounded-2xl border border-lumina-border bg-lumina-card p-3 shadow-[var(--lumina-card-shadow)] md:bottom-4 md:left-auto md:right-4 md:w-[420px] lg:hidden"
      style={style}
    >
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-lumina-foreground">{count} selected</p>
        <p className="truncate text-[11px] text-lumina-muted-foreground">{message}</p>
      </div>
      <Btn tone="trust" disabled={count < 2} onClick={onCompare}>
        {compareLabel(count)}
      </Btn>
    </div>
  );
}
