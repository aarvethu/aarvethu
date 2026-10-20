/** Brand.tsx — single source for the AARVETHU logo on mobile. Swapping or
 * repositioning the logo everywhere = editing this one file / one require.
 * The PNG is a transparency copy of client/web/src/assets/logo.webp. */
import React from 'react';
import {Image, StyleSheet, Text, View, type ImageSourcePropType, type StyleProp, type ViewStyle} from 'react-native';
import {T} from './tokens';

/** The one logo asset reference. Replace this require to rebrand every surface. */
export const BRAND_LOGO: ImageSourcePropType = require('@mobile/assets/logo.png');

/** logo.png intrinsic ratio (w/h) — used to keep width proportional to height. */
export const BRAND_LOGO_RATIO = 1093 / 300;

export type LogoAlign = 'left' | 'center' | 'right';
export type LogoSize = 'sm' | 'md' | 'lg' | 'hero';

/** height in display points per preset (RN is @2x/@3x density-independent). */
export const LOGO_HEIGHTS: Record<LogoSize, number> = {sm: 24, md: 32, lg: 44, hero: 96};

/**
 * BrandLogo — a proportional <Image/> of BRAND_LOGO.
 * Control the logo's height + horizontal alignment via props; any extra
 * visual/position control (margins, top offsets, opacity) goes through `style`.
 */
export function BrandLogo({size = 'md', align = 'center', style}: {size?: LogoSize | number; align?: LogoAlign; style?: StyleProp<ViewStyle>}) {
  const height = typeof size === 'number' ? size : LOGO_HEIGHTS[size];
  return (
    <View style={[styles.row, align === 'left' && styles.left, align === 'center' && styles.center, align === 'right' && styles.right, style]}>
      <Image source={BRAND_LOGO} style={{height, width: height * BRAND_LOGO_RATIO}} resizeMode="contain" accessibilityRole="image" accessibilityLabel="AARVETHU" />
    </View>
  );
}

/** BrandWordmark — text-only fallback wordmark (used where an image cannot
 * render, e.g. extremely constrained space). */
export function BrandWordmark({size = 15}: {size?: number}) {
  return <Text style={[styles.wordmark, {fontSize: size}]}>AARVETHU</Text>;
}

const styles = StyleSheet.create({
  row: {alignSelf: 'stretch'},
  left: {alignItems: 'flex-start'},
  center: {alignItems: 'center'},
  right: {alignItems: 'flex-end'},
  wordmark: {fontWeight: '800', letterSpacing: 1.5, color: T.trust},
});