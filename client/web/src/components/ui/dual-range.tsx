// dual-range.tsx — accessible dual-range slider (search "Fee range", §6.1f).
// Two overlaid native <input type="range"> handles (one for min, one for max)
// over a filled track. No new dependency — native range inputs give keyboard +
// screen-reader support for free, and the filled segment is a plain
// absolutely-positioned div sized from the two values.
//
// Drag technique: each full-width range input is transparent except its thumb
// (pointer-events:auto on the ::thumb pseudo-element, none on the track), so
// the two handles are independently draggable while the track stays click-free.
// A <style> block is required because thumb pointer-events can't be set inline.
//
// Lives in components/ui/ because both the desktop sidebar (features/student/)
// and the mobile FilterSheet (components/) need it, and components/ must never
// import from features/ (AGENTS.md §6.4).
'use client';
import { T, C } from '@/lib/tokens';

const THUMB_STYLES = `
  .dual-range input[type=range] { pointer-events: none; -webkit-appearance: none; appearance: none; }
  .dual-range input[type=range]::-webkit-slider-thumb {
    pointer-events: auto; -webkit-appearance: none; appearance: none;
    width: 16px; height: 16px; border-radius: 9999px;
    background: #fff; border: 2px solid ${T.trust}; cursor: pointer; box-shadow: 0 1px 3px rgba(0,0,0,0.25);
  }
  .dual-range input[type=range]::-moz-range-thumb {
    pointer-events: auto; width: 16px; height: 16px; border-radius: 9999px;
    background: #fff; border: 2px solid ${T.trust}; cursor: pointer; box-shadow: 0 1px 3px rgba(0,0,0,0.25);
  }
`;

export const DualRange: React.FC<{
  min: number;
  max: number;
  step?: number;
  minVal: number;
  maxVal: number;
  onChange: (minVal: number, maxVal: number) => void;
  format?: (n: number) => string;
  ariaLabels?: { min?: string; max?: string };
}> = ({
  min,
  max,
  step = 1,
  minVal,
  maxVal,
  onChange,
  format,
  ariaLabels = {},
}) => {
  const pct = (v: number) => ((v - min) / (max - min)) * 100;

  const setMin = (v: number) => {
    const clamped = Math.min(v, maxVal - step);
    onChange(clamped, maxVal);
  };
  const setMax = (v: number) => {
    const clamped = Math.max(v, minVal + step);
    onChange(minVal, clamped);
  };

  return (
    <div>
      <style>{THUMB_STYLES}</style>
      <div className="dual-range relative h-8 flex items-center">
        {/* Track */}
        <div className="absolute inset-x-0 h-1.5 rounded-full" style={{ background: C.bubble }} />
        {/* Filled segment between the two handles */}
        <div
          className="absolute h-1.5 rounded-full"
          style={{
            background: T.trust,
            left: `${pct(minVal)}%`,
            right: `${100 - pct(maxVal)}%`,
          }}
        />
        {/* Min handle */}
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={minVal}
          onChange={(e) => setMin(Number(e.target.value))}
          aria-label={ariaLabels.min ?? 'Minimum fee'}
          className="absolute inset-x-0 h-8 bg-transparent cursor-pointer"
        />
        {/* Max handle (rendered on top so its thumb is draggable independently) */}
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={maxVal}
          onChange={(e) => setMax(Number(e.target.value))}
          aria-label={ariaLabels.max ?? 'Maximum fee'}
          className="absolute inset-x-0 h-8 bg-transparent cursor-pointer"
        />
      </div>
      <div className="flex items-center justify-between mt-1 text-xs" style={{ color: T.body }}>
        <span>{format ? format(minVal) : minVal}</span>
        <span>{format ? format(maxVal) : maxVal}</span>
      </div>
    </div>
  );
};
