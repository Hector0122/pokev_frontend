import React, { useCallback, useDeferredValue, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTheme } from '../theme/ThemeContext';
import { useCards } from '../hooks/queries/useCards';
import { useTileWidth } from '../hooks/useTileWidth';
import CardTile from '../components/CardTile';
import EmptyState from '../components/EmptyState';
import AppIcon from '../components/AppIcon';
import AddCardFab from '../components/AddCardFab';
import QueryState from '../components/QueryState';
import { filterCollection } from '../services/cardDisplay';
import type { Card } from '../api/types';
import type { MainTabNavigationProp } from '../navigation/types';

const COLUMNS = 3;

/** "Mi colección" (§5) — exclusivamente las cartas que realmente tenemos. */
export default function CollectionScreen() {
  const { colors, spacing, radius, type, fontFamily } = useTheme();
  const navigation = useNavigation<MainTabNavigationProp<'Coleccion'>>();
  const cardsQuery = useCards();

  // Buscador local: la colección ya está en memoria, filtrar no toca la red.
  // useDeferredValue deja que el input responda primero y la grilla se actualice después.
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const allCards = cardsQuery.data;
  const visibleCards = useMemo(() => filterCollection(allCards ?? [], deferredQuery), [allCards, deferredQuery]);
  const hasCards = !!allCards && allCards.length > 0;

  const tileWidth = useTileWidth(COLUMNS);
  const renderItem = useCallback(
    ({ item }: { item: Card }) => (
      <CardTile card={item} width={tileWidth} onPress={() => navigation.navigate('CardDetail', { cardId: item.id })} />
    ),
    [navigation, tileWidth],
  );

  return (
    <SafeAreaView style={[styles.flex1, { backgroundColor: colors.background }]} edges={['top', 'left', 'right']}>
      <View style={[styles.headerRow, { padding: spacing.lg, paddingBottom: spacing.sm }]}>
        <Text style={{ ...type.display, fontFamily: fontFamily.display, color: colors.text }}>Mi colección</Text>
        <View style={[styles.headerRow, { gap: spacing.md }]}>
          <Pressable onPress={() => navigation.navigate('Sets')} hitSlop={12}>
            <Text style={styles.headerEmoji}>📚</Text>
          </Pressable>
          <Pressable onPress={() => navigation.navigate('Special')} hitSlop={12}>
            <AppIcon name="corazon" size={32} />
          </Pressable>
        </View>
      </View>

      {hasCards ? (
        <View style={[styles.searchBox, { marginHorizontal: spacing.lg, gap: spacing.xs }]}>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={`Buscar en mis ${allCards.length} cartas…`}
            placeholderTextColor={colors.textMuted}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
            clearButtonMode="never"
            style={[
              styles.searchInput,
              {
                ...type.body,
                color: colors.text,
                backgroundColor: colors.inputBg,
                borderColor: colors.border,
                borderRadius: radius.sm,
                paddingHorizontal: spacing.sm,
              },
            ]}
          />
          {query ? (
            <Pressable
              onPress={() => setQuery('')}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel="Borrar búsqueda"
              style={[styles.clearButton, { right: spacing.sm }]}
            >
              <Text style={{ ...type.body, color: colors.textSecondary }}>✕</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      <QueryState isLoading={cardsQuery.isLoading} error={cardsQuery.error} onRetry={() => cardsQuery.refetch()}>
        {hasCards ? (
          <FlatList
            data={visibleCards}
            keyExtractor={(card) => card.id}
            numColumns={COLUMNS}
            columnWrapperStyle={{ gap: spacing.sm }}
            contentContainerStyle={{ padding: spacing.lg, gap: spacing.sm, paddingBottom: spacing.huge }}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            renderItem={renderItem}
            ListEmptyComponent={
              <EmptyState
                icon={<AppIcon name="psyduck" size={72} />}
                title={`No tenemos cartas de "${deferredQuery.trim()}"`}
                description="Prueba con otro nombre, expansión o número."
              />
            }
          />
        ) : (
          <EmptyState
            icon={<AppIcon name="bulbasour" size={72} />}
            title="Todavía no tenemos cartas"
            description="Agreguemos la primera carta de nuestro álbum."
          />
        )}
      </QueryState>
      <AddCardFab />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerEmoji: { fontSize: 28 },
  searchBox: { justifyContent: 'center' },
  searchInput: { borderWidth: 1, paddingVertical: 10, paddingRight: 36 },
  clearButton: { position: 'absolute' },
});
