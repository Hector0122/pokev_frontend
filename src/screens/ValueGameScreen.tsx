import React, { useEffect, useMemo, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { BounceIn, FadeInDown } from 'react-native-reanimated';
import { useTheme } from '../theme/ThemeContext';
import * as tokens from '../theme/tokens';
import { useCards } from '../hooks/queries/useCards';
import { useRecord } from '../hooks/useRecord';
import { cardLarge, cardTitle } from '../services/cardDisplay';
import { formatPrice, storedPrice, type CardPrice } from '../services/tcgdex';
import { fitPair, pickValuePair } from '../services/games';
import { buzz } from '../services/haptics';
import { playSfx } from '../services/sound';
import GameLayout from '../components/GameLayout';
import { CARD_RATIO } from '../components/FlipCard';
import Confetti from '../components/Confetti';
import Button from '../components/Button';
import EmptyState from '../components/EmptyState';
import LoadingSpinner from '../components/LoadingSpinner';
import type { Card } from '../api/types';

const FRAME = 2 * (4 + tokens.spacing.xs); // borde + relleno de cada carta
const LABEL = { width: 130, height: 60 }; // espacio para el nombre y el precio

type Priced = { card: Card; price: CardPrice; amount: number };

/** "¿Cuál vale más?" — dos cartas propias con precio en USD; adivina cuál cuesta más. */
export default function ValueGameScreen() {
  const { colors, spacing, radius, type, fontFamily, elevation } = useTheme();
  const cardsQuery = useCards();
  const all = useMemo(() => cardsQuery.data ?? [], [cardsQuery.data]);
  const loading = cardsQuery.isLoading;

  // Precio guardado por el backend; solo USD, para comparar peras con peras.
  const priced: Priced[] = useMemo(
    () =>
      all.flatMap((card) => {
        const price = storedPrice(card);
        return price?.currency === 'USD' ? [{ card, price, amount: price.amount }] : [];
      }),
    [all],
  );

  const [pair, setPair] = useState<[Priced, Priced] | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [streak, setStreak] = useState(0);
  const { best, submit } = useRecord('value-streak');

  useEffect(() => {
    if (!pair && !loading) setPair(pickValuePair(priced));
  }, [pair, loading, priced]);

  const winnerId = pair ? (pair[0].amount > pair[1].amount ? pair[0].card.id : pair[1].card.id) : null;
  const correct = chosen !== null && chosen === winnerId;

  function choose(id: string) {
    if (chosen) return;
    setChosen(id);
    if (id === winnerId) {
      playSfx('correct');
      buzz('win');
      setStreak(streak + 1);
      submit(streak + 1);
    } else {
      playSfx('wrong');
      buzz();
      setStreak(0);
    }
  }

  function nextRound() {
    playSfx('flip');
    setChosen(null);
    setPair(pickValuePair(priced));
  }

  const layout = {
    title: '¿Cuál vale más?',
    right: <Text style={{ ...type.h2, color: colors.text }}>🔥 {streak}</Text>,
  };

  if (loading && !pair) {
    return (
      <GameLayout {...layout}>
        <LoadingSpinner />
        <Text style={{ ...type.body, color: colors.textSecondary }}>Preguntando precios…</Text>
      </GameLayout>
    );
  }

  if (!pair) {
    return (
      <GameLayout {...layout}>
        <EmptyState
          icon="💰"
          title="¡Necesitamos más cartas con precio!"
          description="Cuando tengamos al menos 2 cartas con precio distinto, podemos jugar."
        />
      </GameLayout>
    );
  }

  return (
    <GameLayout
      {...layout}
      top={
        <Animated.Text
          key={chosen ? 'a' : 'q'}
          entering={chosen ? BounceIn : undefined}
          numberOfLines={1}
          adjustsFontSizeToFit
          style={[styles.textCenter, { ...type.h1, color: colors.text }, chosen ? { fontFamily: fontFamily.display } : null]}
        >
          {chosen ? (correct ? '¡Correcto! 🎉' : '¡Uy, casi! 😅') : 'Toca la que crees que vale más 💰'}
        </Animated.Text>
      }
      bottom={
        // Siempre visible (apagado antes de escoger) para que las cartas no cambien de tamaño al responder.
        <View style={{ gap: spacing.xs }}>
          <Button title="Otra ronda" onPress={nextRound} disabled={!chosen} />
          {best !== null ? (
            <Text style={[styles.textCenter, { ...type.caption, color: colors.textSecondary }]}>Mejor racha: {best} 🔥</Text>
          ) : null}
        </View>
      }
      overlay={correct ? <Confetti key={streak} /> : null}
    >
      {(area) => {
        const { stacked, cardWidth } = fitPair({
          ...area,
          ratio: CARD_RATIO,
          gap: spacing.sm,
          frame: FRAME,
          textWidth: LABEL.width,
          textHeight: LABEL.height,
        });
        return (
          <View style={[stacked ? null : styles.row, { ...area, gap: spacing.sm }]}>
            {pair.map(({ card, price }, i) => {
              const isWinner = chosen !== null && card.id === winnerId;
              const isWrongPick = chosen === card.id && !correct;
              return (
                <Animated.View key={card.id} entering={FadeInDown.delay(i * 120)} style={styles.flex1}>
                  <Pressable
                    onPress={() => choose(card.id)}
                    style={[
                      styles.option,
                      stacked ? styles.row : null,
                      {
                        borderRadius: radius.lg,
                        backgroundColor: colors.cardBg,
                        borderColor: isWinner ? colors.success : isWrongPick ? colors.danger : colors.border,
                        ...elevation.sm,
                      },
                    ]}
                  >
                    {cardLarge(card) ? (
                      <Image
                        source={{ uri: cardLarge(card)! }}
                        style={{ width: cardWidth, height: cardWidth * CARD_RATIO }}
                        resizeMode="contain"
                      />
                    ) : null}
                    <View style={[styles.label, stacked ? { width: LABEL.width } : { height: LABEL.height }]}>
                      <Text numberOfLines={stacked ? 2 : 1} style={[styles.capitalize, styles.textCenter, { ...type.body, color: colors.text }]}>
                        {cardTitle(card)}
                      </Text>
                      <Text
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        style={{ ...type.h2, fontFamily: fontFamily.display, color: isWinner ? colors.success : colors.text }}
                      >
                        {chosen ? `${isWinner ? '👑 ' : ''}${formatPrice(price)}` : '❓❓❓'}
                      </Text>
                    </View>
                  </Pressable>
                </Animated.View>
              );
            })}
          </View>
        );
      }}
    </GameLayout>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  row: { flexDirection: 'row' },
  option: { flex: 1, alignItems: 'center', justifyContent: 'center', borderWidth: 4, padding: tokens.spacing.xs },
  label: { alignItems: 'center', justifyContent: 'center', gap: tokens.spacing.xxs },
  textCenter: { textAlign: 'center' },
  capitalize: { textTransform: 'capitalize' },
});
