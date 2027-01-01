import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useNavigation } from '@react-navigation/native';
import { useTheme } from '../theme/ThemeContext';
import { playSfx, setMuted, useMuted } from '../services/sound';
import type { MainTabNavigationProp } from '../navigation/types';

const WHITE = '#FFFFFF';

const GAMES: {
  route: 'GameBattle' | 'GameValue' | 'GameWho' | 'GameMemory' | 'GamePuzzle' | 'GameCatch' | 'Sets';
  emoji: string;
  title: string;
  description: string;
  color: string;
}[] = [
  {
    route: 'GameCatch',
    emoji: '🎯',
    title: '¡Atrápalo!',
    description: '¡Rápido! Toca a los Pokémon antes de que se escondan en la hierba.',
    color: '#2FA84F',
  },
  {
    route: 'GameBattle',
    emoji: '⚔️',
    title: 'Batalla papá vs hijo',
    description: 'Cada uno escoge una carta boca abajo. ¡Gana el ataque más fuerte!',
    color: '#EE1C25',
  },
  {
    route: 'GameWho',
    emoji: '❓',
    title: '¿Quién es ese Pokémon?',
    description: 'Mira la sombra, escucha su grito y adivina quién es.',
    color: '#3B4CCA',
  },
  {
    route: 'GameMemory',
    emoji: '🧠',
    title: 'Memorama',
    description: 'Voltea las cartas y encuentra las parejas iguales.',
    color: '#9B59D0',
  },
  {
    route: 'GamePuzzle',
    emoji: '🧩',
    title: 'Rompecabezas',
    description: 'Arma una de nuestras cartas en 6 u 8 piezas. ¡Contra reloj!',
    color: '#00A6A6',
  },
  {
    route: 'GameValue',
    emoji: '💰',
    title: '¿Cuál vale más?',
    description: 'Salen dos de nuestras cartas. ¿Adivinas cuál cuesta más?',
    color: '#D4A017',
  },
  {
    route: 'Sets',
    emoji: '📚',
    title: 'Explorar expansiones',
    description: 'Todas las expansiones, con nuestras cartas brillando adentro.',
    color: '#2FBF71',
  },
];

/** Tab "Jugar" — los minijuegos con nuestras propias cartas, y Expansiones para explorar. */
export default function GamesScreen() {
  const { colors, spacing, radius, type, fontFamily, elevation } = useTheme();
  const navigation = useNavigation<MainTabNavigationProp<'Jugar'>>();
  const muted = useMuted();

  return (
    <SafeAreaView style={[styles.flex1, { backgroundColor: colors.background }]} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.huge }}>
        <View style={styles.row}>
          <Text style={[styles.flex1, { ...type.display, fontFamily: fontFamily.display, color: colors.text }]}>
            ¡A jugar! 🎮
          </Text>
          <Pressable
            onPress={() => setMuted(!muted)}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={muted ? 'Activar sonido' : 'Silenciar'}
            style={[styles.sound, { backgroundColor: colors.cardBg, ...elevation.sm }]}
          >
            <Text style={styles.soundIcon}>{muted ? '🔇' : '🔊'}</Text>
          </Pressable>
        </View>
        {GAMES.map((game, i) => (
          <Animated.View key={game.route} entering={FadeInDown.delay(i * 70)}>
            <Pressable
              onPress={() => {
                playSfx('tap');
                navigation.navigate(game.route);
              }}
              style={({ pressed }) => [
                styles.row,
                {
                  gap: spacing.md,
                  padding: spacing.lg,
                  borderRadius: radius.xl,
                  backgroundColor: game.color,
                  transform: [{ scale: pressed ? 0.96 : 1 }],
                  ...elevation.sm,
                },
              ]}
            >
              <View style={styles.badge}>
                <Text style={styles.emoji}>{game.emoji}</Text>
              </View>
              <View style={[styles.flex1, { gap: spacing.xxs }]}>
                <Text style={[styles.white, { ...type.h2 }]}>{game.title}</Text>
                <Text style={[styles.white, styles.soft, { ...type.bodySm }]}>{game.description}</Text>
              </View>
              <Text style={[styles.white, styles.arrow]}>›</Text>
            </Pressable>
          </Animated.View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
  badge: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#FFFFFF33',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emoji: { fontSize: 36 },
  white: { color: WHITE },
  soft: { opacity: 0.9 },
  arrow: { fontSize: 32, fontWeight: '700' },
  sound: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  soundIcon: { fontSize: 24 },
});
