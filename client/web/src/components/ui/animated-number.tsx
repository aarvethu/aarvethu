'use client';
// animated-number.tsx — tabular-figure counter (user-directed 2026-12-14).
// One primitive for every "number that changed" readout: credit balances,
// settlement totals, analytics figures, search result counts. Motion is a
// motionValue so a 60fps count never re-renders the row, and the OS reduced
// -motion preference jumps straight to the final value.
import { useEffect } from 'react';
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'framer-motion';

export type AnimatedNumberProps = {
  value: number;
  /** Count duration in seconds (default 0.7). */
  duration?: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  locale?: string;
  className?: string;
  /** Accessible label; defaults to the plain formatted number. */
  ariaLabel?: string;
};

export function AnimatedNumber({
  value,
  duration = 0.7,
  decimals = 0,
  prefix = '',
  suffix = '',
  locale = 'en-IN',
  className = '',
  ariaLabel,
}: AnimatedNumberProps) {
  const reduceMotion = useReducedMotion();
  const current = useMotionValue(value);
  const format = (v: number) =>
    `${prefix}${v.toLocaleString(locale, { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}${suffix}`;
  const text = useTransform(current, (v) => format(v));

  useEffect(() => {
    if (reduceMotion) {
      current.set(value);
      return;
    }
    const controls = animate(current, value, {
      duration,
      ease: [0.16, 1, 0.3, 1],
    });
    return () => controls.stop();
  }, [value, duration, reduceMotion, current]);

  return (
    <motion.span className={`tabular-nums ${className}`.trim()} aria-label={ariaLabel ?? format(value)}>
      {text}
    </motion.span>
  );
}
