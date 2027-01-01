import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { BounceIn, ZoomIn } from 'react-native-reanimated';
import { useTheme } from '../theme/ThemeContext';
import { useDiscoveredPokemon } from '../hooks/queries/usePokemon';
import { buildWhoRound } from '../services/games';
import { buzz } from '../services/haptics';
import { playCry, playSfx } from '../services/sound';
import { typeInfo } from '../services/pokemonTypes';
import GameLayout from '../components/GameLayout';
import Confetti from '../components/Confetti';
import Button from '../components/Button';
import EmptyState from '../components/EmptyState';
import LoadingSpinner from '../components/LoadingSpinner';
import type { Pokemon } from '../api/types';

const WHITE = '#FFFFFF';

/** "¿Quién es ese Pokémon?" — la silueta de un Pokémon de nuestra colección y 3 opciones. */
export default function WhoGameScreen() {
  const { colors, spacing, radius, type, fontFamily } = useTheme();
  const { height } = useWindowDimensions();
  const query = useDiscoveredPokemon();
  const pokemon = useMemo(() => (query.data ?? []).filter((p) => p.spriteUrl), [query.data]);

  const [round, setRound] = useState<{ answer: Pokemon; options: Pokemon[] } | null>(null);
  const [chosen, setChosen] = useState<number | null>(null);
  const [streak, setStreak] = useState(0);

  useEffect(() => {
    if (!round && pokemon.length) setRound(buildWhoRound(pokemon));
  }, [round, pokemon]);

  const correct = chosen !== null && chosen === round?.answer.id;

  function choose(id: number) {
    if (chosen !== null || !round) return;
    setChosen(id);
    playCry(round.answer.id);
    if (id === round.answer.id) {
      playSfx('correct');
      buzz('win');
      setStreak((s) => s + 1);
    } else {
      playSfx('wrong');
      buzz();
      setStreak(0);
    }
  }

  function nextRound() {
    playSfx('tap');
    setChosen(null);
    setRound(buildWhoRound(pokemon, Math.random, round?.answer.id));
  }

  const layout = {
    title: '¿Quién es?',
    right: <Text style={{ ...type.h2, color: colors.text }}>🔥 {streak}</Text>,
  };

  if (query.isLoading) {
    return (
      <GameLayout {...layout}>
        <LoadingSpinner />
      </GameLayout>
    );
  }

  if (!round) {
    return (
      <GameLayout {...layout}>
        <EmptyState
          icon="❓"
          title="¡Necesitamos más Pokémon!"
          description="Cuando tengamos cartas de al menos 3 Pokémon distintos, podemos jugar."
        />
      </GameLayout>
    );
  }

  return (
    <GameLayout
      {...layout}
      bottom={
        <View style={{ gap: spacing.sm }}>
          <Animated.Text
            key={chosen === null ? 'q' : 'a'}
            entering={chosen === null ? undefined : BounceIn}
            numberOfLines={1}
            adjustsFontSizeToFit
            style={[styles.textCenter, styles.capitalize, { ...type.h1, fontFamily: fontFamily.display, color: colors.text }]}
          >
            {chosen === null ? '¿Quién es ese Pokémon?' : correct ? `¡Es ${round.answer.name}!` : `Era ${round.answer.name}`}
          </Animated.Text>
          {round.options.map((option) => {
            const isAnswer = chosen !== null && option.id === round.answer.id;
            const isWrongPick = chosen === option.id && !correct;
            return (
              <Pressable
                key={option.id}
                onPress={() => choose(option.id)}
                style={[
                  styles.option,
                  {
                    padding: height < 700 ? spacing.xs : spacing.md, // en teléfonos bajos, el espacio es para la imagen
                    borderRadius: radius.lg,
                    backgroundColor: isAnswer ? colors.success : isWrongPick ? colors.danger : colors.cardBg,
                    borderColor: colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.capitalize,
                    styles.textCenter,
                    { ...type.h2, color: isAnswer || isWrongPick ? WHITE : colors.text },
                  ]}
                >
                  {option.name}
                </Text>
              </Pressable>
            );
          })}
          {/* La pista y "Siguiente" ocupan el mismo lugar: la imagen no cambia de tamaño al responder. */}
          {chosen === null ? (
            <Button title="🔊 Pista: escucha su grito" variant="ghost" onPress={() => playCry(round.answer.id)} />
          ) : (
            <Button title="Siguiente" onPress={nextRound} />
          )}
        </View>
      }
      overlay={correct ? <Confetti key={streak} /> : null}
    >
      {(area) => {
        const sprite = Math.min(area.width, area.height) * 0.9;
        return (
          <View
            style={[
              styles.stage,
              {
                ...area,
                borderRadius: radius.xl,
                backgroundColor: chosen === null ? colors.accentSoft : typeInfo(round.answer.primaryType).color + '55',
              },
            ]}
          >
            <Text style={styles.rays}>{chosen === null ? '❔' : '✨'}</Text>
            {/* key distinta al revelar → ZoomIn de la imagen a color. */}
            <Animated.Image
              key={`${round.answer.id}-${chosen !== null}`}
              entering={ZoomIn}
              source={{ uri: round.answer.spriteUrl! }}
              // Sin responder: tintColor pinta todo pixel no transparente → silueta.
              style={[{ width: sprite, height: sprite }, chosen === null ? styles.silhouette : null]}
              resizeMode="contain"
            />
          </View>
        );
      }}
    </GameLayout>
  );
}

const styles = StyleSheet.create({
  stage: { alignItems: 'center', justifyContent: 'center' },
  silhouette: { tintColor: '#1B1B2F' },
  rays: { position: 'absolute', top: 12, right: 16, fontSize: 36 },
  option: { borderWidth: 1 },
  textCenter: { textAlign: 'center' },
  capitalize: { textTransform: 'capitalize' },
});
