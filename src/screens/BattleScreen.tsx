import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { BounceIn, ZoomIn } from 'react-native-reanimated';
import { useQueryClient } from '@tanstack/react-query';
import { useTheme } from '../theme/ThemeContext';
import * as tokens from '../theme/tokens';
import { cardTcgQuery, useCards } from '../hooks/queries/useCards';
import { useTrainers } from '../hooks/queries/useTrainers';
import { useBattleScore } from '../hooks/useBattleScore';
import { cardLarge, cardTitle } from '../services/cardDisplay';
import { strongestAttack } from '../services/tcgdex';
import { battleWinner, dealBattle, fitGrid, fitPair, NEW_BATTLE_SCORE, scoreRound } from '../services/games';
import { buzz } from '../services/haptics';
import { playCry, playSfx } from '../services/sound';
import GameLayout from '../components/GameLayout';
import FlipCard, { CARD_RATIO } from '../components/FlipCard';
import Confetti from '../components/Confetti';
import Button from '../components/Button';
import EmptyState from '../components/EmptyState';
import LoadingSpinner from '../components/LoadingSpinner';
import type { Card, TrainerRole } from '../api/types';

interface Drawn {
  card: Card;
  attackName: string;
  damage: number;
  hp: number;
}

const SIDES: TrainerRole[] = ['DAD', 'KID'];
const SIDE_COLOR: Record<TrainerRole, string> = { DAD: '#3B4CCA', KID: '#D9480F' };
const GOLD = '#E8B923';
const WHITE = '#FFFFFF';
const TCGDEX_WAIT = 3000; // si TCGdex no contesta se juega con lo que tenga guardado la carta
const STATS = { width: 140, height: 118 }; // espacio para nombre, ataque y HP junto a cada carta
const SIDE_FRAME = 2 * (3 + tokens.spacing.xs); // borde + relleno del marco de cada jugador

const other = (role: TrainerRole): TrainerRole => (role === 'DAD' ? 'KID' : 'DAD');

/**
 * Batalla papá vs hijo — se reparten hasta 6 cartas boca abajo y cada quien
 * escoge la suya, por turnos; gana el ataque más fuerte (empate → más HP). Qué
 * carta hay en cada lugar se decide al repartir y ya no cambia. HP y ataques
 * salen de TCGdex (las cartas guardadas casi nunca los tienen cargados).
 */
export default function BattleScreen() {
  const { colors, spacing, radius, type, fontFamily } = useTheme();
  const queryClient = useQueryClient();
  const cardsQuery = useCards();
  const trainers = useTrainers().data ?? [];
  const pokemonCards = useMemo(() => (cardsQuery.data ?? []).filter((c) => c.pokemon), [cardsQuery.data]);

  const { score, save } = useBattleScore();
  const [table, setTable] = useState<Drawn[] | null>(null);
  const [picks, setPicks] = useState<Partial<Record<TrainerRole, number>>>({});
  const [flipped, setFlipped] = useState(false);
  const [result, setResult] = useState<TrainerRole | 'tie' | null>(null);
  const [showTable, setShowTable] = useState(false);

  const nameOf = (role: TrainerRole) => trainers.find((t) => t.role === role)?.name ?? (role === 'DAD' ? 'Papá' : 'Hijo');

  const load = useCallback(
    async (card: Card): Promise<Drawn> => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const giveUp = new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), TCGDEX_WAIT);
      });
      const detail = await Promise.race([queryClient.fetchQuery(cardTcgQuery(card)), giveUp]).catch(() => null);
      clearTimeout(timer);
      const attack = strongestAttack(detail?.attacks ?? card.attacks ?? undefined);
      return {
        card,
        attackName: attack?.name ?? 'Placaje',
        damage: attack?.damage ?? 0,
        hp: detail?.hp ?? card.hp ?? 0,
      };
    },
    [queryClient],
  );

  // Repartir: se cargan los ataques de una vez, para que voltear no tenga espera.
  useEffect(() => {
    if (table || pokemonCards.length < 2) return;
    let alive = true;
    dealBattle(pokemonCards, load).then((dealt) => {
      if (alive) setTable(dealt);
    });
    return () => {
      alive = false;
    };
  }, [table, pokemonCards, load]);

  const dad = table && picks.DAD !== undefined ? table[picks.DAD] : null;
  const kid = table && picks.KID !== undefined ? table[picks.KID] : null;
  const starts = score?.starts ?? 'DAD';
  const turn = dad && kid ? null : picks[starts] === undefined ? starts : other(starts);

  function pick(index: number) {
    if (!turn || Object.values(picks).includes(index)) return;
    playSfx('tap');
    buzz();
    setPicks({ ...picks, [turn]: index });
  }

  // Ya escogieron los dos: un momento de suspenso, se voltean y luego se anuncia al ganador.
  useEffect(() => {
    if (!dad || !kid || flipped) return;
    const timer = setTimeout(() => {
      playSfx('flip');
      setFlipped(true);
    }, 700);
    return () => clearTimeout(timer);
  }, [dad, kid, flipped]);

  useEffect(() => {
    if (!dad || !kid || !flipped || result || !score) return;
    const timer = setTimeout(() => {
      const winner = battleWinner(dad, kid);
      const outcome = winner === 'a' ? 'DAD' : winner === 'b' ? 'KID' : 'tie';
      setResult(outcome);
      save(scoreRound(score, outcome));
      playSfx(outcome === 'tie' ? 'wrong' : 'win');
      buzz('win');
      const champion = (outcome === 'DAD' ? dad : outcome === 'KID' ? kid : null)?.card.pokemon?.id;
      if (champion) setTimeout(() => playCry(champion), 700); // después de la fanfarria
    }, 900);
    return () => clearTimeout(timer);
  }, [dad, kid, flipped, result, score, save]);

  function nextRound() {
    playSfx('tap');
    setTable(null);
    setPicks({});
    setFlipped(false);
    setResult(null);
    setShowTable(false);
  }

  function confirmReset() {
    Alert.alert('Reiniciar marcador', '¿Seguro que quieren empezar de cero? Se borran las victorias de los dos.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Reiniciar', style: 'destructive', onPress: () => save({ ...NEW_BATTLE_SCORE, starts }) },
    ]);
  }

  if (!cardsQuery.isLoading && pokemonCards.length < 2) {
    return (
      <GameLayout title="Batalla">
        <EmptyState icon="⚔️" title="¡Casi listos para pelear!" description="Agreguen al menos 2 cartas de Pokémon para jugar." />
      </GameLayout>
    );
  }

  if (!table || !score) {
    return (
      <GameLayout title="Batalla">
        <LoadingSpinner />
        <Text style={{ ...type.body, color: colors.textSecondary }}>Repartiendo las cartas…</Text>
      </GameLayout>
    );
  }

  const leader = score.DAD === score.KID ? null : score.DAD > score.KID ? 'DAD' : 'KID';
  const scoreboard = (
    <View style={[styles.row, { gap: spacing.xs }]}>
      {SIDES.map((role) => (
        <View
          key={role}
          accessible
          accessibilityLabel={`${nameOf(role)}: ${score[role]}${leader === role ? ', va ganando' : ''}`}
          style={[
            styles.scoreBox,
            { borderRadius: radius.md, borderColor: SIDE_COLOR[role] },
            turn === role ? { backgroundColor: SIDE_COLOR[role] } : null,
          ]}
        >
          <Text numberOfLines={1} style={[styles.shrink, { ...type.h2, color: turn === role ? WHITE : colors.text }]}>
            {leader === role ? '👑 ' : ''}
            {nameOf(role)}
          </Text>
          <Text style={{ ...type.h1, fontFamily: fontFamily.display, color: turn === role ? WHITE : colors.text }}>
            {score[role]}
          </Text>
        </View>
      ))}
    </View>
  );

  const dueling = !turn && !showTable;
  const headline = turn
    ? `¡${nameOf(turn)}, escoge una carta!`
    : showTable
      ? '¿Y si hubiera agarrado esa? 👀'
      : result === 'tie'
        ? table.some((spot) => spot.damage > 0)
          ? '¡Empate!'
          : 'Empate: sin internet no se ven los ataques'
        : result
          ? `¡Gana ${nameOf(result)}!`
          : '¡A pelear! ⚔️';

  return (
    <GameLayout
      title="Batalla"
      right={
        score.DAD + score.KID > 0 ? (
          <Pressable onPress={confirmReset} hitSlop={12} accessibilityRole="button" accessibilityLabel="Reiniciar marcador">
            <Text style={styles.reset}>🔄</Text>
          </Pressable>
        ) : null
      }
      top={
        <View style={{ gap: spacing.xs }}>
          {scoreboard}
          <Animated.Text
            key={headline}
            entering={BounceIn}
            numberOfLines={1}
            adjustsFontSizeToFit
            style={[
              styles.textCenter,
              { ...type.h1, fontFamily: fontFamily.display, color: turn ? SIDE_COLOR[turn] : colors.text },
            ]}
          >
            {headline}
          </Animated.Text>
        </View>
      }
      bottom={
        turn ? null : (
          <View style={[styles.row, { gap: spacing.xs }]}>
            {table.length > 2 ? (
              <Button
                title={showTable ? '⚔️ La pelea' : '👀 Las demás'}
                variant="ghost"
                onPress={() => {
                  playSfx('flip');
                  setShowTable(!showTable);
                }}
                disabled={!result}
                style={styles.button}
              />
            ) : null}
            <Button title="Otra ronda" onPress={nextRound} disabled={!result} style={styles.button} />
          </View>
        )
      }
      overlay={dueling && result && result !== 'tie' ? <Confetti key={`${score.DAD}-${score.KID}`} /> : null}
    >
      {(area) => {
        if (dueling) {
          const { stacked, cardWidth } = fitPair({
            ...area,
            ratio: CARD_RATIO,
            gap: spacing.xs,
            frame: SIDE_FRAME,
            textWidth: STATS.width,
            textHeight: STATS.height,
          });
          return (
            <View key="pelea" style={[stacked ? null : styles.row, { ...area, gap: spacing.xs }]}>
              {SIDES.map((role) => {
                const mine = (role === 'DAD' ? dad : kid)!;
                return (
                  <View
                    key={role}
                    style={[
                      styles.side,
                      stacked ? styles.row : null,
                      result === role ? styles.winner : null,
                      { borderRadius: radius.lg },
                    ]}
                  >
                    <FlipCard imageUri={cardLarge(mine.card)} flipped={flipped} width={cardWidth} />
                    <View style={[styles.stats, stacked ? { width: STATS.width } : { height: STATS.height }]}>
                      <Text numberOfLines={1} style={[styles.sideName, { ...type.bodySm, backgroundColor: SIDE_COLOR[role] }]}>
                        {nameOf(role)}
                      </Text>
                      {flipped ? (
                        <>
                          <Text numberOfLines={1} style={[styles.capitalize, { ...type.bodySm, color: colors.text }]}>
                            {cardTitle(mine.card)}
                          </Text>
                          <Animated.Text
                            entering={ZoomIn.delay(500)}
                            style={{ ...type.h1, fontFamily: fontFamily.display, color: colors.danger }}
                          >
                            ⚔️ {mine.damage}
                          </Animated.Text>
                          <Text numberOfLines={1} style={{ ...type.caption, color: colors.textSecondary }}>
                            {mine.attackName}
                          </Text>
                          <Text style={{ ...type.caption, color: colors.textSecondary }}>❤️ {mine.hp} HP</Text>
                        </>
                      ) : null}
                    </View>
                  </View>
                );
              })}
              <View pointerEvents="none" style={styles.vsWrap}>
                <View style={[styles.vs, { backgroundColor: colors.danger }]}>
                  <Text style={[styles.vsText, { fontFamily: fontFamily.display }]}>VS</Text>
                </View>
              </View>
            </View>
          );
        }

        const grid = fitGrid({ count: table.length, ...area, ratio: CARD_RATIO, gap: spacing.xs });
        return (
          <View key="mesa" style={[styles.table, { gap: spacing.xs, width: grid.columns * (grid.cellWidth + spacing.xs) - spacing.xs }]}>
            {table.map((spot, i) => {
              const owner = SIDES.find((role) => picks[role] === i);
              return (
                <Pressable
                  key={spot.card.id}
                  onPress={() => pick(i)}
                  disabled={!turn || !!owner}
                  accessibilityRole="button"
                  accessibilityLabel={owner ? `Carta ${i + 1}, de ${nameOf(owner)}` : `Carta ${i + 1}`}
                  style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.95 : 1 }] })}
                >
                  <FlipCard imageUri={cardLarge(spot.card)} flipped={showTable} width={grid.cellWidth} />
                  {owner ? (
                    <View
                      pointerEvents="none"
                      style={[StyleSheet.absoluteFill, styles.taken, { borderColor: SIDE_COLOR[owner], borderRadius: radius.sm }]}
                    >
                      <Text numberOfLines={1} style={[styles.sideName, { ...type.bodySm, backgroundColor: SIDE_COLOR[owner] }]}>
                        {nameOf(owner)}
                      </Text>
                    </View>
                  ) : null}
                  {showTable ? (
                    <View pointerEvents="none" style={styles.damage}>
                      <Text style={[styles.damageText, { ...type.h2, fontFamily: fontFamily.display }]}>⚔️ {spot.damage}</Text>
                    </View>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        );
      }}
    </GameLayout>
  );
}

const styles = StyleSheet.create({
  button: { flex: 1 },
  row: { flexDirection: 'row' },
  shrink: { flexShrink: 1 },
  textCenter: { textAlign: 'center' },
  capitalize: { textTransform: 'capitalize' },
  reset: { fontSize: 24 },
  scoreBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 2,
    paddingHorizontal: tokens.spacing.sm,
    paddingVertical: tokens.spacing.xxs,
  },
  table: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
  taken: { borderWidth: 5, alignItems: 'center', justifyContent: 'center' },
  sideName: {
    color: WHITE,
    fontWeight: '800',
    borderRadius: tokens.radius.xs,
    overflow: 'hidden',
    paddingHorizontal: tokens.spacing.xs,
    paddingVertical: 2,
  },
  damage: { position: 'absolute', left: 0, right: 0, bottom: 4, alignItems: 'center' },
  damageText: { color: WHITE, backgroundColor: '#000000BB', borderRadius: tokens.radius.sm, overflow: 'hidden', paddingHorizontal: tokens.spacing.xs },
  side: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: 'transparent',
    padding: tokens.spacing.xs,
  },
  winner: { borderColor: GOLD, backgroundColor: GOLD + '22' },
  stats: { alignItems: 'center', justifyContent: 'center', gap: 2 },
  vsWrap: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' },
  vs: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: GOLD },
  vsText: { color: WHITE, fontSize: 18, fontWeight: '900' },
});
