import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme/ThemeContext';
import { typeInfo } from '../services/pokemonTypes';
import { cardThumb, cardTitle, categoryIcon } from '../services/cardDisplay';
import { useCardTcg } from '../hooks/queries/useCards';
import RareShine, { shineKind } from './RareShine';
import type { Card } from '../api/types';

const GOLD = '#E8B923';

interface Props {
  card: Card;
  onPress: () => void;
}

/**
 * Tarjeta de la grilla de "Mi colección" (§5) — imagen prominente, poco
 * texto, favorita marcada con ❤️ si alguien la marcó (§11).
 */
export default function CardTile({ card, onPress }: Props) {
  const { colors, spacing, radius, type, fontFamily, elevation } = useTheme();
  const artwork = cardThumb(card);
  const info = card.pokemon
    ? typeInfo(card.pokemon.primaryType)
    : { ...typeInfo('desconocido'), icon: categoryIcon(card.category) };
  const isFavorite = card.favoritedBy.length > 0;
  // Rareza y acabados reales de TCGdex (mismo request cacheado que el precio); si no, la rareza guardada.
  const tcg = useCardTcg(card).data;
  const rarity = tcg?.rarity ?? card.rarity;
  const kind = shineKind(rarity, tcg?.variants?.holo, tcg?.variants?.reverse);
  const isTopTier = kind === 'rainbow' || kind === 'fullart';

  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.tile,
        isTopTier ? styles.goldBorder : styles.border,
        {
          backgroundColor: colors.cardBg,
          borderRadius: radius.md,
          borderColor: isTopTier ? GOLD : colors.border,
          ...elevation.sm,
        },
      ]}
    >
      <View style={[styles.artworkWrap, { backgroundColor: info.color + '22' }]}>
        {artwork ? (
          <Image source={{ uri: artwork }} style={styles.artwork} resizeMode="contain" resizeMethod="resize" />
        ) : (
          <Text style={styles.artworkIcon}>{info.icon}</Text>
        )}
        <RareShine rarity={rarity} holo={tcg?.variants?.holo} reverse={tcg?.variants?.reverse} />
        {isFavorite ? (
          <Text style={[styles.favoriteBadge, { top: spacing.xxs, right: spacing.xxs }]}>❤️</Text>
        ) : null}
        {card.quantity > 1 ? (
          <View
            style={[
              styles.quantityBadge,
              {
                bottom: spacing.xxs,
                right: spacing.xxs,
                backgroundColor: colors.overlay,
                borderRadius: radius.pill,
                paddingHorizontal: spacing.xs,
              },
            ]}
          >
            <Text style={[styles.whiteText, { ...type.caption }]}>x{card.quantity}</Text>
          </View>
        ) : null}
      </View>
      <View style={[styles.footer, { padding: spacing.sm }]}>
        <Text numberOfLines={1} style={[styles.bold, { ...type.bodySm, color: colors.text }]}>
          {cardTitle(card)}
        </Text>
        <Text numberOfLines={1} style={{ ...type.caption, color: colors.textSecondary, fontFamily: fontFamily.mono }}>
          {card.setName} · #{card.cardNumber}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: { flex: 1, overflow: 'hidden' },
  border: { borderWidth: 1 },
  goldBorder: { borderWidth: 2 },
  artworkWrap: { aspectRatio: 1, alignItems: 'center', justifyContent: 'center' },
  artwork: { width: '80%', height: '80%' },
  artworkIcon: { fontSize: 40 },
  favoriteBadge: { position: 'absolute', fontSize: 18 },
  quantityBadge: { position: 'absolute', paddingVertical: 2 },
  whiteText: { color: '#FFFFFF' },
  bold: { fontWeight: '600' },
  footer: { gap: 2 },
});
