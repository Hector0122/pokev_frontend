import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, {
  BounceIn,
  FadeOutUp,
  withSpring,
  withTiming,
  ZoomIn,
  type EntryExitAnimationFunction,
} from 'react-native-reanimated';
import { useTheme } from '../theme/ThemeContext';
import * as tokens from '../theme/tokens';
import { useDiscoveredPokemon } from '../hooks/queries/usePokemon';
import { useRecord } from '../hooks/useRecord';
import { catchPoints, pickHole, popDuration } from '../services/games';
import { buzz } from '../services/haptics';
import { playCry, playSfx } from '../services/sound';
import ScreenHeader from '../components/ScreenHeader';
import Confetti from '../components/Confetti';
import Button from '../components/Button';
import EmptyState from '../components/EmptyState';
import LoadingSpinner from '../components/LoadingSpinner';
import Pokeball from '../components/Pokeball';
import type { Pokemon } from '../api/types';

const DURATION = 30_000;
const HOLES = 9;
const COLUMNS = 3;
const GOLDEN_CHANCE = 0.12;
const GRASS = '#5DBB4F';
const GRASS_DARK = '#3E8E3A';
const HOLE = '#4A3423';
const GOLD = '#FFCB05';
const WHITE = '#FFFFFF';

interface Mole {
  key: number;
  hole: number;
  pokemon: Pokemon;
  golden: boolean;
  until: number;
  caught: boolean;
}

/** ¡Atrápalo! — 30 segundos; los Pokémon de la colección se asoman entre la hierba y hay que tocarlos rápido. */
export default function CatchGameScreen() {
  const { colors, spacing, radius, type, fontFamily } = useTheme();
  const { width } = useWindowDimensions();
  const query = useDiscoveredPokemon();
  const pokemon = useMemo(() => (query.data ?? []).filter((p) => p.spriteUrl), [query.data]);

  const [phase, setPhase] = useState<'ready' | 'countdown' | 'playing' | 'done'>('ready');
  const [count, setCount] = useState(3);
  const [moles, setMoles] = useState<Mole[]>([]);
  const [timeLeft, setTimeLeft] = useState(DURATION);
  const [score, setScore] = useState(0);
  const [caught, setCaught] = useState<Pokemon[]>([]);
  const { best, submit } = useRecord('catch');
  const [record, setRecord] = useState(false);
  const startedAt = useRef(0);
  const nextKey = useRef(0);

  // Cuenta regresiva 3, 2, 1, ¡Ya!
  useEffect(() => {
    if (phase !== 'countdown') return;
    if (count === 0) {
      playSfx('go');
      startedAt.current = Date.now();
      setPhase('playing');
      return;
    }
    playSfx('tap');
    const id = setTimeout(() => setCount((c) => c - 1), 800);
    return () => clearTimeout(id);
  }, [phase, count]);

  // Bucle del juego: cada 100ms se quitan los que se escondieron y quizá se asoma otro.
  useEffect(() => {
    if (phase !== 'playing') return;
    const id = setInterval(() => {
      const now = Date.now();
      const elapsed = now - startedAt.current;
      if (elapsed >= DURATION) {
        setMoles([]);
        setTimeLeft(0);
        setPhase('done');
        return;
      }
      setTimeLeft(DURATION - elapsed);
      setMoles((prev) => {
        const alive = prev.filter((m) => m.until > now);
        const waiting = alive.filter((m) => !m.caught).length;
        const maxAtOnce = elapsed > DURATION / 2 ? 2 : 1; // la segunda mitad, de a dos
        if (waiting >= maxAtOnce || Math.random() > 0.3) return alive.length === prev.length ? prev : alive;
        const hole = pickHole(HOLES, alive.map((m) => m.hole));
        if (hole === null) return alive;
        return [
          ...alive,
          {
            key: nextKey.current++,
            hole,
            pokemon: pokemon[Math.floor(Math.random() * pokemon.length)],
            golden: Math.random() < GOLDEN_CHANCE,
            until: now + popDuration(elapsed, DURATION),
            caught: false,
          },
        ];
      });
    }, 100);
    return () => clearInterval(id);
  }, [phase, pokemon]);

  // Fin del juego: fanfarria y récord.
  useEffect(() => {
    if (phase !== 'done') return;
    playSfx('win');
    buzz('win');
    setRecord(submit(score));
    // Solo al terminar; score ya es el final.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  function start() {
    setScore(0);
    setCaught([]);
    setMoles([]);
    setTimeLeft(DURATION);
    setRecord(false);
    setCount(3);
    setPhase('countdown');
  }

  function catchMole(mole: Mole) {
    if (mole.caught || phase !== 'playing') return;
    setMoles((prev) => prev.map((m) => (m.key === mole.key ? { ...m, caught: true, until: Date.now() + 600 } : m)));
    setScore((s) => s + catchPoints(mole.golden));
    setCaught((list) => [...list, mole.pokemon]);
    playSfx(mole.golden ? 'match' : 'pop');
    if (mole.golden) playCry(mole.pokemon.id);
    buzz();
  }

  const header = (
    <ScreenHeader
      title="¡Atrápalo!"
      right={<Text style={{ ...type.h2, fontFamily: fontFamily.display, color: colors.text }}>⭐ {score}</Text>}
    />
  );

  if (query.isLoading) {
    return (
      <SafeAreaView style={[styles.flex1, { backgroundColor: colors.background }]}>
        {header}
        <View style={[styles.flex1, styles.center]}>
          <LoadingSpinner />
        </View>
      </SafeAreaView>
    );
  }

  if (!pokemon.length) {
    return (
      <SafeAreaView style={[styles.flex1, { backgroundColor: colors.background }]}>
        {header}
        <EmptyState icon="🎯" title="¡No hay Pokémon que atrapar!" description="Agreguen cartas de Pokémon para jugar." />
      </SafeAreaView>
    );
  }

  const fieldWidth = Math.min(width - spacing.lg * 2, 420);
  const cell = fieldWidth / COLUMNS;
  const holeSize = cell * 0.78;
  const secondsLeft = Math.ceil(timeLeft / 1000);
  const hurry = phase === 'playing' && secondsLeft <= 5;

  // Asomarse: sube desde el fondo del hoyo (no desde el borde de la pantalla, que se comería su tiempo visible).
  const popIn: EntryExitAnimationFunction = () => {
    'worklet';
    return {
      initialValues: { transform: [{ translateY: holeSize }] },
      animations: { transform: [{ translateY: withSpring(0, { damping: 11, stiffness: 260 }) }] },
    };
  };
  const hide: EntryExitAnimationFunction = () => {
    'worklet';
    return {
      initialValues: { transform: [{ translateY: 0 }] },
      animations: { transform: [{ translateY: withTiming(holeSize, { duration: 160 }) }] },
    };
  };

  return (
    <SafeAreaView style={[styles.flex1, { backgroundColor: colors.background }]}>
      {header}
      <ScrollView contentContainerStyle={[styles.center, { padding: spacing.lg, gap: spacing.md }]}>
        {/* Barra de tiempo */}
        <View style={[styles.timeBar, { width: fieldWidth, borderRadius: radius.pill, backgroundColor: colors.border }]}>
          <View
            style={[
              styles.timeFill,
              { width: `${(timeLeft / DURATION) * 100}%`, borderRadius: radius.pill },
              hurry ? styles.hurry : null,
            ]}
          />
          <Text style={[styles.timeText, { ...type.caption }]}>⏱ {secondsLeft}s</Text>
        </View>

        {/* Campo de hierba con 9 hoyos */}
        <View style={[styles.field, { width: fieldWidth, borderRadius: radius.xl }]}>
          {Array.from({ length: HOLES }, (_, hole) => {
            const mole = moles.find((m) => m.hole === hole);
            return (
              <View key={hole} style={[styles.center, { width: cell, height: cell }]}>
                <View style={[styles.hole, { width: holeSize, height: holeSize, borderRadius: holeSize / 2 }]}>
                  {mole ? (
                    <Animated.View
                      key={`${mole.key}-${mole.caught}`}
                      entering={mole.caught ? ZoomIn : popIn}
                      exiting={mole.caught ? FadeOutUp : hide}
                      style={[StyleSheet.absoluteFill, styles.center]}
                    >
                      {mole.caught ? (
                        <>
                          <Pokeball size={holeSize * 0.55} />
                          <Text style={[styles.points, { fontFamily: fontFamily.display }]}>+{catchPoints(mole.golden)}</Text>
                        </>
                      ) : (
                        <Pressable onPress={() => catchMole(mole)} hitSlop={12} style={[StyleSheet.absoluteFill, styles.center]}>
                          {mole.golden ? (
                            <View style={[styles.glow, { width: holeSize, height: holeSize, borderRadius: holeSize / 2 }]} />
                          ) : null}
                          <Image
                            source={{ uri: mole.pokemon.spriteUrl! }}
                            style={{ width: holeSize * 1.05, height: holeSize * 1.05 }}
                            resizeMode="contain"
                          />
                          {mole.golden ? <Text style={styles.sparkle}>✨</Text> : null}
                        </Pressable>
                      )}
                    </Animated.View>
                  ) : null}
                </View>
                <View pointerEvents="none" style={styles.bush}>
                  <Text style={{ fontSize: cell * 0.28 }}>🌿🌿</Text>
                </View>
              </View>
            );
          })}

          {/* Superpuestos sobre el campo: inicio, cuenta regresiva */}
          {phase === 'ready' ? (
            <View style={[StyleSheet.absoluteFill, styles.center, styles.overlay, { gap: spacing.md, borderRadius: radius.xl }]}>
              <Animated.View entering={BounceIn}>
                <Pokeball size={90} />
              </Animated.View>
              <Text style={[styles.overlayText, styles.textCenter, { ...type.h2 }]}>
                ¡Tocá a los Pokémon antes de que se escondan!{'\n'}✨ Los dorados valen 3
              </Text>
              <Button title="¡A atrapar!" onPress={start} />
            </View>
          ) : null}
          {phase === 'countdown' ? (
            <View style={[StyleSheet.absoluteFill, styles.center, styles.overlay, { borderRadius: radius.xl }]}>
              <Animated.Text key={count} entering={ZoomIn} style={[styles.countdown, { fontFamily: fontFamily.display }]}>
                {count === 0 ? '¡Ya!' : count}
              </Animated.Text>
            </View>
          ) : null}
        </View>

        {phase === 'done' ? (
          <Animated.View entering={BounceIn} style={[styles.center, styles.stretch, { gap: spacing.sm }]}>
            <Text style={[styles.textCenter, { ...type.display, fontFamily: fontFamily.display, color: colors.text }]}>
              ¡{score} {score === 1 ? 'punto' : 'puntos'}! 🎯
            </Text>
            <Text style={{ ...type.h2, color: colors.textSecondary }}>
              Atrapaste {caught.length} Pokémon
            </Text>
            {record ? <Text style={[styles.record, { ...type.h1, fontFamily: fontFamily.display }]}>🏆 ¡Nuevo récord!</Text> : null}
            {/* Los que atrapó, para presumir */}
            <View style={[styles.caughtRow, { gap: spacing.xxs }]}>
              {caught.map((p, i) => (
                <Animated.Image
                  key={i}
                  entering={ZoomIn.delay(Math.min(i, 30) * 60)}
                  source={{ uri: p.spriteUrl! }}
                  style={styles.caughtSprite}
                  resizeMode="contain"
                />
              ))}
            </View>
            <Button title="¡Otra vez!" onPress={start} style={styles.stretch} />
          </Animated.View>
        ) : best !== null ? (
          <Text style={{ ...type.body, color: colors.textSecondary }}>🏆 Récord: {best}</Text>
        ) : null}
      </ScrollView>
      {phase === 'done' ? <Confetti /> : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
  stretch: { alignSelf: 'stretch' },
  textCenter: { textAlign: 'center' },
  timeBar: { height: 26, overflow: 'hidden', justifyContent: 'center' },
  timeFill: { ...StyleSheet.absoluteFill, backgroundColor: '#2FBF71' },
  hurry: { backgroundColor: '#EE1C25' },
  timeText: { textAlign: 'center', color: WHITE, fontWeight: '800' },
  field: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    backgroundColor: GRASS,
    borderWidth: 4,
    borderColor: GRASS_DARK,
    overflow: 'hidden',
  },
  hole: { backgroundColor: HOLE, overflow: 'hidden', borderWidth: 3, borderColor: GRASS_DARK },
  bush: { position: 'absolute', bottom: 2 },
  glow: { position: 'absolute', backgroundColor: GOLD, opacity: 0.85 },
  sparkle: { position: 'absolute', top: 2, right: 6, fontSize: 22 },
  points: { position: 'absolute', top: 0, color: GOLD, fontSize: 24, fontWeight: '900' },
  overlay: { backgroundColor: '#000000AA', padding: tokens.spacing.xl },
  overlayText: { color: WHITE },
  countdown: { fontSize: 96, color: WHITE, fontWeight: '900' },
  record: { color: GOLD },
  caughtRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
  caughtSprite: { width: 44, height: 44 },
});
