'use client';
// flow-guide.tsx — the little AARVETHU flow guide: one SVG character with a
// prop per console (student, guide, college, admin, support). Visual guidance
// only — no paragraphs, just the character and a 2–3 word label.

export type FlowScene = 'student' | 'college' | 'guide' | 'admin' | 'support';

const LABELS: Record<FlowScene, string> = {
  student: 'Your journey',
  college: 'Your campus',
  guide: 'Guide desk',
  admin: 'Moderation desk',
  support: 'Support hub',
};

function SceneProp({ scene }: { scene: FlowScene }) {
  if (scene === 'student') {
    return (
      <g>
        <rect x="74" y="52" width="26" height="19" rx="4" className="fill-sky-400" />
        <path d="M83 52v19" className="stroke-white/70" strokeWidth="2" />
        <path d="M88 58h8M88 63h6" className="stroke-white/80" strokeWidth="2" strokeLinecap="round" />
      </g>
    );
  }
  if (scene === 'college') {
    return (
      <g>
        <rect x="72" y="50" width="28" height="22" rx="3" className="fill-emerald-400" />
        <path d="M72 50l14-8 14 8Z" className="fill-emerald-500" />
        <path d="M82 72V60m8 12V60" className="stroke-white" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M78 55h4m8 0h4" className="stroke-white/80" strokeWidth="2" strokeLinecap="round" />
      </g>
    );
  }
  if (scene === 'guide') {
    return (
      <g>
        <path d="M88 44c-8 0-14 6-14 14 0 10 14 23 14 23s14-13 14-23c0-8-6-14-14-14Z" className="fill-amber-400" />
        <circle cx="88" cy="58" r="5" className="fill-white" />
      </g>
    );
  }
  if (scene === 'admin') {
    return (
      <g>
        <path d="M88 45l14 5v10c0 8-6 12-14 15-8-3-14-7-14-15V50l14-5Z" className="fill-violet-400" />
        <path d="m81 60 5 5 9-10" className="stroke-white" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    );
  }
  return (
    <g>
      <path d="M72 47h28a4 4 0 0 1 4 4v13a4 4 0 0 1-4 4H88l-6 7v-7h-10a4 4 0 0 1-4-4V51a4 4 0 0 1 4-4Z" className="fill-rose-400" />
      <path d="M86 64c3-2 5-4 3.5-6.5-1.2-2-3.4-1.4-4.5.5-1.1-1.9-3.3-2.5-4.5-.5C79 60 81 62 86 64Z" className="fill-white" />
    </g>
  );
}

export function FlowGuide({
  scene,
  compact = false,
  className = '',
}: {
  scene: FlowScene;
  compact?: boolean;
  className?: string;
}) {
  const label = LABELS[scene];
  return (
    <div
      className={`flow-guide inline-flex items-center gap-3 rounded-2xl border border-lumina-border bg-lumina-card px-3 py-2 ${className}`}
      data-flow-scene={scene}
    >
      <svg
        viewBox="0 0 112 96"
        role="img"
        aria-label={label}
        className={compact ? 'h-11 w-11 shrink-0' : 'h-16 w-16 shrink-0 sm:h-[72px] sm:w-[72px]'}
      >
        <title>{label}</title>

        {/* ground shadow */}
        <ellipse cx="40" cy="84" rx="24" ry="5" className="fill-black/10" />

        {/* legs */}
        <rect x="28" y="66" width="11" height="17" rx="5.5" className="fill-lumina-card stroke-lumina-border" strokeWidth="2" />
        <rect x="44" y="66" width="11" height="17" rx="5.5" className="fill-lumina-card stroke-lumina-border" strokeWidth="2" />

        {/* head + body */}
        <circle cx="40" cy="42" r="26" className="fill-lumina-card stroke-lumina-border" strokeWidth="2.5" />

        {/* sprout */}
        <path d="M40 16c0-6 4-10 11-10-1 6-5 10-11 10Z" className="fill-emerald-400" />
        <path d="M40 16c0-5-4-9-10-9 1 6 5 9 10 9Z" className="fill-emerald-500" />
        <path d="M40 15v10" className="stroke-emerald-500" strokeWidth="2" strokeLinecap="round" />

        {/* eyes */}
        <circle cx="31" cy="40" r="3.2" className="fill-lumina-foreground" />
        <circle cx="49" cy="40" r="3.2" className="fill-lumina-foreground" />
        <circle cx="32" cy="39" r="1" className="fill-white" />
        <circle cx="50" cy="39" r="1" className="fill-white" />

        {/* cheeks + smile */}
        <ellipse cx="25" cy="49" rx="4" ry="2.4" className="fill-rose-300" opacity="0.85" />
        <ellipse cx="55" cy="49" rx="4" ry="2.4" className="fill-rose-300" opacity="0.85" />
        <path d="M34 49c2 4 10 4 12 0" className="stroke-lumina-foreground" strokeWidth="2.2" fill="none" strokeLinecap="round" />

        {/* arms */}
        <path d="M15 50c-4 2-6 6-4 10" className="stroke-lumina-border" strokeWidth="4" fill="none" strokeLinecap="round" />
        <path d="M65 50c4 1 6 5 4 9" className="stroke-lumina-border" strokeWidth="4" fill="none" strokeLinecap="round" />

        {/* sparkles */}
        <path d="M14 17l1.5 4 4 1.5-4 1.5L14 28l-1.5-4-4-1.5 4-1.5L14 17Z" className="fill-amber-300" />
        <circle cx="68" cy="14" r="2.2" className="fill-sky-300" />

        <SceneProp scene={scene} />
      </svg>

      {!compact && (
        <span className="text-[11px] font-semibold uppercase tracking-wide text-lumina-muted-foreground">
          {label}
        </span>
      )}
    </div>
  );
}
