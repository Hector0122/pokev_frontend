import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { BounceIn, LinearTransition } from 'react-native-reanimated';
import { useTheme } from '../theme/ThemeContext';
import * as tokens from '../theme/tokens';
import { useCards } from '../hooks/queries/useCards';
import { useRecord } from '../hooks/useRecord';
import { cardLarge } from '../services/cardDisplay';
import { fitGrid, isPuzzleSolved, scramblePuzzle, shuffle, swapPieces } from '../services/games';
import { buzz } from '../services/haptics';
import { playCry, playSfx } from '../services/sound';
import GameLayout from '../components/GameLayout';
import { CARD_RATIO } from '../components/FlipCard';
import Confetti from '../components/Confetti';
import Button from '../components/Button';
import EmptyState from '../components/EmptyState';
import LoadingSpinner from '../components/LoadingSpinner';
import type { Card } from '../api/types';

const COLUMNS = 2;
const SIZES = [6, 8] as const;
const GOLD = '#E8B923';
const THUMB = 60;
const WHITE = '#FFFFFF';

/** Rompecabezas — una de nuestras cartas en 6 u 8 piezas; toca dos piezas para cambiarlas de lugar. ¡Contra reloj! */
export default function PuzzleGameScreen() {
  const { colors, spacing, radius, type, fontFamily } = useTheme();
  const cardsQuery = useCards();
  // Solo cartas con foto propia: el sprite de respaldo es cuadrado y estirado a carta se deforma.
  const withArt = useMemo(() => (cardsQuery.data ?? []).filter((c) => c.imageUrl), [cardsQuery.data]);

  const [pieces, setPieces] = useState<(typeof SIZES)[number]>(6);
  const [card, setCard] = useState<Card | null>(null);
  const [order, setOrder] = useState<number[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [seconds, setSeconds] = useState(0);
  const { best, submit } = useRecord(`puzzle-${pieces}`, 'low');
  const [record, setRecord] = useState(false);
  const [photoFailed, setPhotoFailed] = useState(false);
  const lastCardId = useRef<string | undefined>(undefined);

  const solved = order.length > 0 && isPuzzleSolved(order);

  const start = useCallback(
    (size: number) => {
      // Evita repetir la misma carta dos veces seguidas si hay más.
      const pool = withArt.length > 1 ? withArt.filter((c) => c.id !== lastCardId.current) : withArt;
      const next = shuffle(pool)[0] ?? null;
      lastCardId.current = next?.id;
      setCard(next);
      setOrder(scramblePuzzle(size));
      setSelected(null);
      setStartedAt(null);
      setSeconds(0);
      setRecord(false);
      setPhotoFailed(false);
    },
    [withArt],
  );

  useEffect(() => {
    if (!card && withArt.length) start(pieces);
  }, [card, withArt, pieces, start]);

  // Cronómetro: arranca con el primer toque, se detiene al armarlo.
  useEffect(() => {
    if (startedAt === null || solved) return;
    const id = setInterval(() => setSeconds(Math.floor((Date.now() - startedAt) / 1000)), 250);
    return () => clearInterval(id);
  }, [startedAt, solved]);

  function tap(pos: number) {
    if (solved || order[pos] === pos) return; // las piezas bien puestas quedan fijas
    if (startedAt === null) setStartedAt(Date.now());
    if (selected === null) {
      playSfx('tap');
      setSelected(pos);
      return;
    }
    if (selected === pos) {
      setSelected(null);
      return;
    }
    const next = swapPieces(order, selected, pos);
    const placed = next.filter((p, i) => p === i).length - order.filter((p, i) => p === i).length;
    setOrder(next);
    setSelected(null);
    buzz();
    if (isPuzzleSolved(next)) {
      const total = Math.max(1, Math.floor((Date.now() - (startedAt ?? Date.now())) / 1000));
      setSeconds(total);
      setRecord(submit(total));
      playSfx('win');
      buzz('win');
      if (card?.pokemon) setTimeout(() => playCry(card.pokemon!.id), 900);
    } else {
      playSfx(placed > 0 ? 'match' : 'flip');
    }
  }

  function changeSize(size: (typeof SIZES)[number]) {
    if (size === pieces) return;
    playSfx('tap');
    setPieces(size);
    start(size);
  }

  const layout = {
    title: 'Rompecabezas',
    right: <Text style={{ ...type.h2, fontFamily: fontFamily.display, color: colors.text }}>⏱ {seconds}s</Text>,
  };

  if (cardsQuery.isLoading) {
    return (
      <GameLayout {...layout}>
        <LoadingSpinner />
      </GameLayout>
    );
  }

  if (!card) {
    return (
      <GameLayout {...layout}>
        <EmptyState icon="🧩" title="¡Necesitamos una carta!" description="Agreguen una carta con foto para armar el rompecabezas." />
      </GameLayout>
    );
  }

  // Sin foto no hay nada que armar.
  if (photoFailed) {
    return (
      <GameLayout {...layout}>
        <EmptyState
          icon="🎴"
          title="No se pudo cargar la foto"
          description="Intenta con otra carta."
          ctaLabel="Otra carta"
          onPressCta={() => start(pieces)}
        />
      </GameLayout>
    );
  }

  const rows = pieces / COLUMNS;
  const uri = cardLarge(card)!;

  return (
    <GameLayout
      {...layout}
      top={
        solved ? (
          <Animated.View entering={BounceIn} style={[styles.center, { gap: spacing.xs }]}>
            <Text style={[styles.textCenter, { ...type.h1, fontFamily: fontFamily.display, color: colors.text }]}>
              ¡Armado en {seconds}s! 🧩
            </Text>
            {record ? <Text style={{ ...type.h2, color: GOLD }}>🏆 ¡Nuevo récord!</Text> : null}
            <Button title="Otra carta" onPress={() => start(pieces)} style={styles.stretch} />
          </Animated.View>
        ) : (
          <View style={{ gap: spacing.xs }}>
            <View style={[styles.row, { gap: spacing.sm }]}>
              <Image
                source={{ uri }}
                style={[styles.thumb, { borderRadius: radius.sm }]}
                resizeMode="contain"
                onError={() => setPhotoFailed(true)}
              />
              <View style={[styles.chips, { gap: spacing.xs }]}>
                {SIZES.map((size) => (
                  <Pressable
                    key={size}
                    onPress={() => changeSize(size)}
                    style={[
                      styles.chip,
                      { borderRadius: radius.pill, borderColor: colors.border },
                      size === pieces ? { backgroundColor: colors.primary, borderColor: colors.primary } : null,
                    ]}
                  >
                    <Text numberOfLines={1} adjustsFontSizeToFit style={{ ...type.body, color: size === pieces ? WHITE : colors.text }}>
                      🧩 {size} piezas
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
            <Text style={[styles.textCenter, { ...type.body, color: colors.textSecondary }]}>
              {selected === null ? 'Toca una pieza y luego otra para cambiarlas' : 'Ahora toca dónde va 👉'}
              {best !== null ? `  ·  🏆 ${best}s` : ''}
            </Text>
          </View>
        )
      }
      overlay={solved ? <Confetti /> : null}
    >
      {(area) => {
        const { cellWidth: boardWidth, cellHeight: boardHeight } = fitGrid({ count: 1, ...area, ratio: CARD_RATIO });
        const pieceW = boardWidth / COLUMNS;
        const pieceH = boardHeight / rows;
        return (
          <View style={[styles.board, { width: boardWidth, height: boardHeight, borderRadius: radius.md }]}>
            {order.map((piece, pos) => {
              const row = Math.floor(piece / COLUMNS);
              const col = piece % COLUMNS;
              const inPlace = piece === pos;
              return (
                // key = la pieza, así LinearTransition anima el viaje al intercambiarlas.
                <Animated.View key={piece} layout={LinearTransition.springify()} style={{ width: pieceW, height: pieceH }}>
                  <Pressable onPress={() => tap(pos)} style={[styles.piece, { width: pieceW, height: pieceH }]}>
                    <Image
                      source={{ uri }}
                      resizeMode="stretch"
                      style={{ width: boardWidth, height: boardHeight, marginLeft: -col * pieceW, marginTop: -row * pieceH }}
                    />
                    {!solved ? (
                      <View
                        pointerEvents="none"
                        style={[
                          StyleSheet.absoluteFill,
                          styles.edge,
                          inPlace ? styles.edgeDone : null,
                          selected === pos ? styles.edgeSelected : null,
                        ]}
                      />
                    ) : null}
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
  center: { alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  chips: { flexShrink: 1 },
  chip: { borderWidth: 2, paddingHorizontal: tokens.spacing.sm, paddingVertical: tokens.spacing.xs },
  board: { flexDirection: 'row', flexWrap: 'wrap', overflow: 'hidden', backgroundColor: '#0002' },
  piece: { overflow: 'hidden' },
  edge: { borderWidth: 1, borderColor: '#FFFFFFAA' },
  edgeDone: { borderColor: 'transparent' },
  edgeSelected: { borderWidth: 4, borderColor: GOLD },
  thumb: { width: THUMB, height: THUMB * CARD_RATIO },
  textCenter: { textAlign: 'center' },
  stretch: { alignSelf: 'stretch' },
});
