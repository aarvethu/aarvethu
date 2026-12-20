import React, {useEffect, useRef} from 'react';
import {Animated, Pressable, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle} from 'react-native';
import {T} from './tokens';

const styles = StyleSheet.create({
  pillRow: {position: 'relative', flexDirection: 'row', borderRadius: 16, backgroundColor: T.surface, overflow: 'hidden'},
  pill: {position: 'absolute', top: 4, bottom: 4, left: 0, borderRadius: 12, backgroundColor: 'rgba(0, 82, 204, 0.10)'},
  tab: {flex: 1, alignItems: 'center', paddingVertical: 10, zIndex: 1},
  tabText: {fontSize: 13, fontWeight: '700'},
});

/** Duration scale for the motion tokens (ms). Reduced-motion honoured by callers via `reduced`. */
export const SPRING = {stiffness: 0.5, damping: 1} as const;

/**
 * SpringPressable — the shared touch primitive (Phase 4, user-directed
 * 2026-12-15). Press scales the content to 0.97 on a spring and eases back on
 * release; opacity dims slightly while pressed. Purely presentational: no
 * eligibility, pricing or trust logic lives here.
 */
export function SpringPressable({
  onPress,
  style,
  textStyle,
  label,
  disabled,
  accessibilityLabel,
  accessibilityRole = 'button',
  selected,
  reduced = false,
}: {
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  label: string;
  disabled?: boolean;
  accessibilityLabel?: string;
  accessibilityRole?: 'button' | 'tab';
  /** Tab strips only: exposes the active selection to assistive tech. */
  selected?: boolean;
  reduced?: boolean;
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const opacity = useRef(new Animated.Value(1)).current;
  const springTo = (toValue: number) =>
    reduced
      ? Animated.timing(scale, {toValue, duration: 0, useNativeDriver: true})
      : Animated.spring(scale, {toValue, speed: 40, bounciness: 6, useNativeDriver: true});

  return (
    <Pressable
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{disabled: !!disabled, selected: selected}}
      disabled={disabled}
      onPress={onPress}
      onPressIn={() => {
        springTo(0.97).start();
        Animated.timing(opacity, {toValue: 0.85, duration: reduced ? 0 : 90, useNativeDriver: true}).start();
      }}
      onPressOut={() => {
        springTo(1).start();
        Animated.timing(opacity, {toValue: 1, duration: reduced ? 0 : 120, useNativeDriver: true}).start();
      }}
      style={style}
    >
      <Animated.View style={{transform: [{scale}], opacity}}>
        <Text style={textStyle}>{label}</Text>
      </Animated.View>
    </Pressable>
  );
}

/**
 * SlidingTabPill — the mobile mirror of the web `SlidingTabStrip` (one pill that
 * glides between tabs on a spring). `tabs` are the ids; `labels` map id → text.
 */
export function SlidingTabPill({
  tabs,
  active,
  onChange,
  labels,
  reduced = false,
}: {
  tabs: readonly string[];
  active: string;
  onChange: (id: string) => void;
  labels: Record<string, string>;
  reduced?: boolean;
}) {
  const positions = useRef<Record<string, number>>({});
  const indicator = useRef(new Animated.Value(0)).current;
  const [width, setWidth] = React.useState(0);
  const count = Math.max(tabs.length, 1);

  useEffect(() => {
    const target = positions.current[active];
    if (target == null) {return;}
    if (reduced) {
      Animated.timing(indicator, {toValue: target, duration: 0, useNativeDriver: true}).start();
    } else {
      Animated.spring(indicator, {toValue: target, speed: 30, bounciness: 4, useNativeDriver: true}).start();
    }
  }, [active, count, reduced, indicator, width]);

  const tabWidth = width / count;
  return (
    <View
      onLayout={(e: {nativeEvent: {layout: {width: number}}}) => {
        setWidth(e.nativeEvent.layout.width);
        positions.current = Object.fromEntries(tabs.map((id, i) => [id, i * (e.nativeEvent.layout.width / count)]));
      }}
      style={[styles.pillRow]}
      accessibilityRole="tablist"
    >
      {width > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[styles.pill, {width: tabWidth, transform: [{translateX: indicator}]}]}
        />
      )}
      {tabs.map(id => {
        const isActive = id === active;
        return (
          <SpringPressable
            key={id}
            accessibilityRole="tab"
            selected={isActive}
            label={labels[id] ?? id}
            reduced={reduced}
            onPress={() => onChange(id)}
            style={[styles.tab]}
            textStyle={[styles.tabText, {color: isActive ? T.trust : T.muted}]}
          />
        );
      })}
    </View>
  );
}

/**
 * CountUp — the mobile mirror of the web `AnimatedNumber`. Animates from 0 to
 * `value` on mount/changes; renders the final value immediately under reduced
 * motion. Integer counts only (credit balances, lead counts).
 */
export function CountUp({value, reduced = false, style}: {value: number; reduced?: boolean; style?: StyleProp<TextStyle>}) {
  const anim = useRef(new Animated.Value(reduced ? value : 0)).current;
  const [display, setDisplay] = React.useState(reduced ? value : 0);
  useEffect(() => {
    const id = anim.addListener(({value: v}) => setDisplay(Math.round(v)));
    anim.setValue(0);
    if (reduced) {
      anim.setValue(value);
    } else {
      // A JS listener needs the JS driver; the value is a text readout, not a transform.
      Animated.spring(anim, {toValue: value, speed: 8, bounciness: 0, useNativeDriver: false}).start();
    }
    return () => anim.removeListener(id);
  }, [value, reduced, anim]);
  return <Text style={style}>{display.toLocaleString('en-IN')}</Text>;
}
