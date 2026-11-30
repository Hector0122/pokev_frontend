import React, { useEffect, useMemo } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

const EMOJIS = ['🎉', '✨', '⭐', '🌟', '💫', '🎊'];
const PAPER = ['#EE1C25', '#FFCB05', '#3B4CCA', '#2FBF71', '#F95587', '#00A6A6', '#9B59D0'];
const COUNT = 60;
const BURST = 12;

type PieceProps = { kind: 'emoji' | 'paper'; look: string; x: number; delay: number; size: number; sway: number; height: number };

/** Una pieza = su propio shared value (como `Sparkle` en ImageViewerModal), si no caerían todas sincronizadas. */
function Piece({ kind, look, x, delay, size, sway, height }: PieceProps) {
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.value = withDelay(delay, withTiming(1, { duration: 2600, easing: Easing.out(Easing.quad) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const style = useAnimatedStyle(() => ({
    opacity: progress.value === 0 ? 0 : 1 - progress.value * 0.6,
    transform: [
      { translateY: -40 + progress.value * (height + 80) },
      { translateX: Math.sin(progress.value * 12) * sway }, // se mece como papel al caer
      { rotate: `${progress.value * 720}deg` },
    ],
  }));
  return (
    <Animated.View style={[styles.piece, { left: x }, style]}>
      {kind === 'emoji' ? (
        <Text style={{ fontSize: size }}>{look}</Text>
      ) : (
        <View style={[styles.paper, { width: size * 0.5, height: size * 0.9, backgroundColor: look }]} />
      )}
    </Animated.View>
  );
}

/** Estrellas que salen disparadas desde el centro al principio. */
function BurstStar({ angle, cx, cy }: { angle: number; cx: number; cy: number }) {
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.value = withTiming(1, { duration: 900, easing: Easing.out(Easing.cubic) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const style = useAnimatedStyle(() => ({
    opacity: 1 - progress.value,
    transform: [
      { translateX: Math.cos(angle) * 160 * progress.value },
      { translateY: Math.sin(angle) * 160 * progress.value },
      { scale: 0.6 + progress.value * 1.2 },
    ],
  }));
  return (
    <Animated.View style={[styles.piece, { left: cx - 18, top: cy - 18 }, style]}>
      <Text style={styles.star}>⭐</Text>
    </Animated.View>
  );
}

/** Fiesta de una sola pasada: explosión de estrellas + lluvia de confeti y papelitos. Se monta cuando hay algo que celebrar. */
export default function Confetti() {
  const { width, height } = useWindowDimensions();
  const pieces = useMemo(
    () =>
      Array.from({ length: COUNT }, (_, i) => {
        const paper = i % 2 === 0;
        return {
          kind: (paper ? 'paper' : 'emoji') as PieceProps['kind'],
          look: paper ? PAPER[i % PAPER.length] : EMOJIS[i % EMOJIS.length],
          x: Math.random() * (width - 24),
          delay: Math.random() * 900,
          size: 18 + Math.random() * 16,
          sway: 10 + Math.random() * 25,
        };
      }),
    [width],
  );
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {Array.from({ length: BURST }, (_, i) => (
        <BurstStar key={`b${i}`} angle={(i / BURST) * Math.PI * 2} cx={width / 2} cy={height * 0.4} />
      ))}
      {pieces.map((p, i) => (
        <Piece key={i} {...p} height={height} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  piece: { position: 'absolute', top: 0 },
  star: { fontSize: 36 },
  paper: { borderRadius: 2 },
});
