import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { BounceIn } from 'react-native-reanimated';
import { useTheme } from '../theme/ThemeContext';
import { useCards } from '../hooks/queries/useCards';
import { useRecord } from '../hooks/useRecord';
import { cardArtwork } from '../services/cardDisplay';
import { buildMemoryDeck } from '../services/games';
import { buzz } from '../services/haptics';
import { playCry, playSfx } from '../services/sound';
import ScreenHeader from '../components/ScreenHeader';
import FlipCard from '../components/FlipCard';
import Confetti from '../components/Confetti';
import Button from '../components/Button';
import EmptyState from '../components/EmptyState';
import LoadingSpinner from '../components/LoadingSpinner';
import type { Card } from '../api/types';

const COLUMNS = 4;

/** Memorama — 6 parejas de nuestras cartas boca abajo; encontrá las iguales. */
export default function MemoryGameScreen() {
  const { colors, spacing, type, fontFamily } = useTheme();
  const { width } = useWindowDimensions();
  const cardsQuery = useCards();
  const withArt = useMemo(() => (cardsQuery.data ?? []).filter((c) => cardArtwork(c)), [cardsQuery.data]);

  const [deck, setDeck] = useState<{ key: string; item: Card }[] | null>(null);
  const [open, setOpen] = useState<number[]>([]);
  const [matched, setMatched] = useState<Set<string>>(new Set());
  const [moves, setMoves] = useState(0);
  const [record, setRecord] = useState(false);
  const { best, submit } = useRecord('memory', 'low');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    if (!deck && withArt.length) setDeck(buildMemoryDeck(withArt));
  }, [deck, withArt]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const done = !!deck && matched.size * 2 === deck.length;
  const cardWidth = (width - spacing.lg * 2 - spacing.sm * (COLUMNS - 1)) / COLUMNS;

  function flip(index: number) {
    if (!deck || open.length === 2 || open.includes(index) || matched.has(deck[index].item.id)) return;
    playSfx('flip');
    buzz();
    const next = [...open, index];
    setOpen(next);
    if (next.length < 2) return;
    setMoves(moves + 1);
    const [a, b] = next.map((i) => deck[i].item);
    if (a.id === b.id) {
      const all = new Set(matched).add(a.id);
      setMatched(all);
      setOpen([]);
      if (all.size * 2 === deck.length) {
        setRecord(submit(moves + 1));
        playSfx('win');
        buzz('win');
      } else {
        playSfx('match');
        if (a.pokemon) playCry(a.pokemon.id);
      }
    } else {
      // Se dejan ver un momento antes de voltearlas de nuevo.
      timer.current = setTimeout(() => setOpen([]), 1000);
    }
  }

  function restart() {
    clearTimeout(timer.current);
    setOpen([]);
    setMatched(new Set());
    setMoves(0);
    setRecord(false);
    setDeck(buildMemoryDeck(withArt));
  }

  const header = (
    <ScreenHeader title="Memorama" right={<Text style={{ ...type.h2, color: colors.text }}>👆 {moves}</Text>} />
  );

  if (cardsQuery.isLoading) {
    return (
      <SafeAreaView style={[styles.flex1, { backgroundColor: colors.background }]}>
        {header}
        <View style={[styles.flex1, styles.center]}>
          <LoadingSpinner />
        </View>
      </SafeAreaView>
    );
  }

  if (!deck) {
    return (
      <SafeAreaView style={[styles.flex1, { backgroundColor: colors.background }]}>
        {header}
        <EmptyState icon="🧠" title="¡Necesitamos más cartas!" description="Con al menos 3 cartas con foto ya podemos jugar." />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.flex1, { backgroundColor: colors.background }]}>
      {header}
      <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg }}>
        <Text style={[styles.textCenter, { ...type.body, color: colors.textSecondary }]}>
          Encontrá las parejas · {matched.size}/{deck.length / 2}
          {best !== null ? `  ·  🏆 ${best} intentos` : ''}
        </Text>
        <View style={[styles.grid, { gap: spacing.sm }]}>
          {deck.map((tile, i) => {
            const isMatched = matched.has(tile.item.id);
            return (
              <Pressable key={tile.key} onPress={() => flip(i)} style={isMatched ? styles.matched : null}>
                <FlipCard
                  imageUri={cardArtwork(tile.item)}
                  flipped={isMatched || open.includes(i)}
                  width={cardWidth}
                  rarity={isMatched ? tile.item.rarity : null}
                />
              </Pressable>
            );
          })}
        </View>
        {done ? (
          <Animated.View entering={BounceIn} style={[styles.center, { gap: spacing.md }]}>
            <Text style={[styles.textCenter, { ...type.display, fontFamily: fontFamily.display, color: colors.text }]}>
              ¡Lo lograste! 🏆
            </Text>
            <Text style={{ ...type.body, color: colors.textSecondary }}>En {moves} intentos</Text>
            {record ? <Text style={[styles.record, { ...type.h1, fontFamily: fontFamily.display }]}>🏆 ¡Nuevo récord!</Text> : null}
            <Button title="Jugar otra vez" onPress={restart} style={styles.stretch} />
          </Animated.View>
        ) : null}
      </ScrollView>
      {done ? <Confetti /> : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  matched: { opacity: 0.85 },
  record: { color: '#E8B923' },
  textCenter: { textAlign: 'center' },
  stretch: { alignSelf: 'stretch' },
});
