import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  Image,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTheme } from '../theme/ThemeContext';
import { useCards } from '../hooks/queries/useCards';
import { MIN_SEARCH_LENGTH, useTcgSearch } from '../hooks/queries/useTcgSearch';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { useTileWidth } from '../hooks/useTileWidth';
import { normalizeForSearch } from '../services/pokeapi';
import {
  cardImageUrl,
  fetchCardDetail,
  getSetsMap,
  setIdFromCardId,
  type TcgCardDetail,
  type TcgCardSummary,
  type TcgSet,
} from '../services/tcgdex';
import { ownedMatcher } from '../services/cardDisplay';
import AppIcon from '../components/AppIcon';
import ImageViewerModal from '../components/ImageViewerModal';
import CardImage from '../components/CardImage';
import LoadingSpinner from '../components/LoadingSpinner';
import Button from '../components/Button';
import TextField from '../components/TextField';
import type { MainTabNavigationProp } from '../navigation/types';

const MIN_TILE_WIDTH = 96;
const SEARCH_DEBOUNCE_MS = 300;
const EMPTY_RESULTS: TcgCardSummary[] = [];

/**
 * Buscador de cartas (§7) — buscar un Pokémon y ver TODAS las cartas
 * disponibles de ese Pokémon, las tengamos o no ("esto permite descubrir
 * cartas nuevas sin convertirlas en objetivos obligatorios"). Catálogo vía
 * TCGdex (ver services/tcgdex.ts) — PokeAPI da datos de especie, no cartas.
 */
export default function SearchScreen() {
  const { colors, spacing, radius, type, fontFamily } = useTheme();
  const navigation = useNavigation<MainTabNavigationProp<'Buscador'>>();
  const ownedCardsQuery = useCards();

  const [query, setQuery] = useState('');
  const [setsMap, setSetsMap] = useState<Map<string, TcgSet>>(new Map());

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<TcgCardDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [viewerVisible, setViewerVisible] = useState(false);

  const [selectedSetId, setSelectedSetId] = useState<string | null>(null);
  const [setPickerOpen, setSetPickerOpen] = useState(false);
  const [setPickerQuery, setSetPickerQuery] = useState('');

  useEffect(() => {
    getSetsMap()
      .then(setSetsMap)
      .catch(() => {
        // Sin el mapa de sets igual mostramos resultados, solo sin agrupar por nombre de expansión.
      });
  }, []);

  // Escribir solo actualiza `query` (barato); la búsqueda usa el valor ya asentado.
  const debouncedQuery = useDebouncedValue(query, SEARCH_DEBOUNCE_MS);
  const search = useTcgSearch(debouncedQuery, selectedSetId);
  const trimmedQuery = debouncedQuery.trim();
  const hasSearch = trimmedQuery.length >= MIN_SEARCH_LENGTH || !!selectedSetId;
  // Si se borró la búsqueda, `keepPreviousData` seguiría mostrando lo anterior: lo vaciamos a mano.
  const results = hasSearch ? search.data ?? EMPTY_RESULTS : EMPTY_RESULTS;
  const isSearching = hasSearch && search.isFetching;
  const searchError = hasSearch && search.isError ? 'No pudimos buscar cartas. Revisa tu conexión.' : null;

  // Las cartas de una misma expansión van juntas, en el orden en que llegó cada expansión.
  const cards = useMemo(() => {
    const bySet = new Map<string, TcgCardSummary[]>();
    for (const card of results) {
      const setId = setIdFromCardId(card.id);
      const list = bySet.get(setId);
      if (list) list.push(card);
      else bySet.set(setId, [card]);
    }
    return Array.from(bySet.values()).flat();
  }, [results]);

  // Heurística "ya la tenemos" — ver ownedMatcher (compartida con Expansiones).
  const isOwned = useMemo(() => ownedMatcher(ownedCardsQuery.data ?? []), [ownedCardsQuery.data]);

  // useCallback: la lista memoizada no se vuelve a dibujar por cada letra que se escribe.
  const openCard = useCallback(async (card: TcgCardSummary) => {
    setSelectedId(card.id);
    setSelectedDetail(null);
    setDetailError(null);
    setDetailLoading(true);
    try {
      const detail = await fetchCardDetail(card.id);
      setSelectedDetail(detail);
    } catch {
      setDetailError('No pudimos cargar esta carta. Intenta de nuevo.');
    } finally {
      setDetailLoading(false);
    }
  }, []);

  const setsList = useMemo(
    () => Array.from(setsMap.values()).sort((a, b) => a.name.localeCompare(b.name)),
    [setsMap],
  );
  const filteredSetsList = useMemo(() => {
    const normalizedQuery = normalizeForSearch(setPickerQuery.trim());
    if (!normalizedQuery) return setsList;
    return setsList.filter((set) => normalizeForSearch(set.name).includes(normalizedQuery));
  }, [setsList, setPickerQuery]);
  const selectedSetName = selectedSetId ? setsMap.get(selectedSetId)?.name ?? selectedSetId : 'Todas las expansiones';

  function closeDetail() {
    setSelectedId(null);
    setSelectedDetail(null);
    setDetailError(null);
  }

  function goAddThisCard() {
    if (!selectedDetail) return;
    navigation.navigate('AddCard', {
      // El nombre de la carta puede traer sufijos TCG ("Pikachu Vuelo V",
      // "Pikachu ex") que no matchean con el nombre de la especie en
      // PokeAPI — usamos lo que el usuario efectivamente tipeó para buscar.
      prefillPokemonName: query.trim(),
      prefillPokemonId: selectedDetail.dexId?.[0],
      prefillSetName: selectedDetail.set.name,
      prefillCardNumber: selectedDetail.localId,
      prefillImageUrl: selectedDetail.image ? cardImageUrl(selectedDetail.image, 'high', 'png') : undefined,
      prefillCardName: selectedDetail.name,
      prefillCategory: selectedDetail.category,
      prefillTcgdexId: selectedDetail.id,
      prefillRarity: selectedDetail.rarity,
    });
    closeDetail();
  }

  return (
    <SafeAreaView style={[styles.flex1, { backgroundColor: colors.background }]} edges={['top', 'left', 'right']}>
      <View style={{ padding: spacing.lg, paddingBottom: spacing.sm, gap: spacing.md }}>
        <View style={styles.titleRow}>
          <Text style={{ ...type.display, fontFamily: fontFamily.display, color: colors.text }}>Buscador</Text>
          {/* Spinner al lado del título: avisa que está buscando sin empujar la lista hacia abajo. */}
          {isSearching ? <LoadingSpinner size={28} /> : null}
        </View>
        <TextField
          label="¿Qué Pokémon buscamos?"
          value={query}
          onChangeText={setQuery}
          placeholder="Ej. Pikachu"
          autoFocus
        />
        <Pressable
          onPress={() => {
            setSetPickerQuery('');
            setSetPickerOpen(true);
          }}
          style={[
            styles.setPickerTrigger,
            {
              borderRadius: radius.sm,
              backgroundColor: colors.inputBg,
              borderColor: colors.border,
              paddingHorizontal: spacing.sm,
            },
          ]}
        >
          <Text style={{ ...type.body, color: colors.text }}>{selectedSetName}</Text>
        </Pressable>
      </View>

      {searchError ? (
        <Text style={{ ...type.bodySm, color: colors.danger, paddingHorizontal: spacing.lg }}>{searchError}</Text>
      ) : null}

      {!isSearching && hasSearch && !search.isPlaceholderData && results.length === 0 && !searchError ? (
        <View style={[styles.emptyState, { padding: spacing.xxl, gap: spacing.sm }]}>
          <AppIcon name="psyduck" size={72} />
          <Text style={[styles.textCenter, { ...type.h1, color: colors.text }]}>
            {trimmedQuery.length >= MIN_SEARCH_LENGTH
              ? `No encontramos cartas de "${trimmedQuery}"`
              : `No encontramos cartas de ${selectedSetName}`}
          </Text>
        </View>
      ) : (
        <SearchResultsList cards={cards} setsMap={setsMap} isOwned={isOwned} onOpenCard={openCard} />
      )}

      <Modal visible={!!selectedId} transparent animationType="fade" onRequestClose={closeDetail}>
        <Pressable
          onPress={closeDetail}
          style={[styles.emptyState, { backgroundColor: colors.overlay, padding: spacing.xl }]}
        >
          <Pressable
            onPress={() => {}}
            style={[
              styles.modalCard,
              {
                backgroundColor: colors.surface,
                borderRadius: radius.xl,
                padding: spacing.xl,
                gap: spacing.sm,
              },
            ]}
          >
            {detailLoading ? <LoadingSpinner size={40} /> : null}
            {detailError ? <Text style={{ ...type.bodySm, color: colors.danger }}>{detailError}</Text> : null}
            {selectedDetail ? (
              <>
                {selectedDetail.image ? (
                  <Pressable onPress={() => setViewerVisible(true)}>
                    <CardImage
                      uri={cardImageUrl(selectedDetail.image, 'high')}
                      style={styles.detailImage}
                    />
                  </Pressable>
                ) : null}
                <Text style={[styles.textCenter, { ...type.h1, color: colors.text }]}>{selectedDetail.name}</Text>
                <Text style={[styles.textCenter, { ...type.bodySm, color: colors.textSecondary }]}>
                  {selectedDetail.set.name} · #{selectedDetail.localId}
                  {selectedDetail.rarity ? ` · ${selectedDetail.rarity}` : ''}
                </Text>
                {isOwned(selectedDetail) ? (
                  <Text style={[styles.bold, { ...type.bodySm, color: colors.primary }]}>✓ Ya la tenemos</Text>
                ) : (
                  <Button
                    title="Agregar esta carta"
                    icon={<AppIcon name="pokebola" size={20} />}
                    onPress={goAddThisCard}
                    style={[styles.stretchTop, { marginTop: spacing.xs }]}
                  />
                )}
              </>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>

      <ImageViewerModal
        visible={viewerVisible}
        imageUri={selectedDetail?.image ? cardImageUrl(selectedDetail.image, 'high') : null}
        onClose={() => setViewerVisible(false)}
        rarity={selectedDetail?.rarity}
        holoVariant={selectedDetail?.variants?.holo}
        reverseHolo={selectedDetail?.variants?.reverse}
      />

      <Modal
        visible={setPickerOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setSetPickerOpen(false)}
      >
        <Pressable
          onPress={() => setSetPickerOpen(false)}
          style={[styles.emptyState, { backgroundColor: colors.overlay, padding: spacing.xl }]}
        >
          <Pressable
            onPress={() => {}}
            style={[
              styles.setPickerModal,
              { backgroundColor: colors.surface, borderRadius: radius.xl, padding: spacing.lg },
            ]}
          >
            <Text style={{ ...type.h1, color: colors.text, marginBottom: spacing.sm }}>Expansión</Text>
            <TextField
              label="Buscar expansión"
              value={setPickerQuery}
              onChangeText={setSetPickerQuery}
              placeholder="Ej. Heroes Ascendentes"
              autoFocus
              style={{ marginBottom: spacing.sm }}
            />
            <FlatList
              data={filteredSetsList}
              keyExtractor={(set) => set.id}
              ListHeaderComponent={
                setPickerQuery.trim() ? null : (
                  <SetPickerRow
                    name="Todas las expansiones"
                    selected={!selectedSetId}
                    onPress={() => {
                      setSelectedSetId(null);
                      setSetPickerOpen(false);
                    }}
                  />
                )
              }
              renderItem={({ item }) => (
                <SetPickerRow
                  name={item.name}
                  logo={item.logo}
                  selected={selectedSetId === item.id}
                  onPress={() => {
                    setSelectedSetId(item.id);
                    setSetPickerOpen(false);
                  }}
                />
              )}
            />
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

/**
 * Cuadrícula de resultados, memoizada: mientras se escribe, la pantalla re-renderiza
 * por cada letra pero esta lista solo cuando cambian los resultados.
 */
const SearchResultsList = memo(function SearchResultsListInner({
  cards,
  setsMap,
  isOwned,
  onOpenCard,
}: {
  cards: TcgCardSummary[];
  setsMap: Map<string, TcgSet>;
  isOwned: (card: TcgCardSummary) => boolean;
  onOpenCard: (card: TcgCardSummary) => void;
}) {
  const { colors, spacing, type } = useTheme();
  const { width: windowWidth } = useWindowDimensions();
  // Las que quepan de al menos MIN_TILE_WIDTH; lo que sobra se reparte entre todas.
  const numColumns = Math.max(
    Math.floor((windowWidth - spacing.lg * 2 + spacing.sm) / (MIN_TILE_WIDTH + spacing.sm)),
    2,
  );
  const tileWidth = useTileWidth(numColumns);

  const renderItem = useCallback(
    ({ item: card }: { item: TcgCardSummary }) => {
      const setId = setIdFromCardId(card.id);
      return (
        <SearchCardTile
          card={card}
          setName={setsMap.get(setId)?.name ?? setId}
          width={tileWidth}
          owned={isOwned(card)}
          onPress={onOpenCard}
        />
      );
    },
    [setsMap, tileWidth, isOwned, onOpenCard],
  );

  return (
    <FlatList
      key={numColumns} // FlatList no permite cambiar las columnas de una lista ya montada
      style={styles.flex1}
      data={cards}
      numColumns={numColumns}
      keyExtractor={(card) => card.id}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      initialNumToRender={6}
      maxToRenderPerBatch={6}
      windowSize={7}
      removeClippedSubviews
      columnWrapperStyle={{ gap: spacing.sm }}
      contentContainerStyle={[
        styles.scrollContent,
        cards.length === 0 ? styles.justifyCenter : styles.justifyStart,
        { padding: spacing.lg, gap: spacing.sm, paddingBottom: spacing.huge },
      ]}
      renderItem={renderItem}
      ListEmptyComponent={
        <View style={[styles.centered, { gap: spacing.sm }]}>
          <AppIcon name="ditto" size={96} />
          <Text style={[styles.textCenter, { ...type.body, color: colors.textSecondary }]}>
            Escribe al menos {MIN_SEARCH_LENGTH} letras del nombre de un Pokémon o elige una expansión para ver sus
            cartas.
          </Text>
        </View>
      }
    />
  );
});

const SearchCardTile = memo(function SearchCardTileInner({
  card,
  setName,
  width,
  owned,
  onPress,
}: {
  card: TcgCardSummary;
  setName: string;
  width: number;
  owned: boolean;
  onPress: (card: TcgCardSummary) => void;
}) {
  const { colors, spacing, radius, type } = useTheme();
  // Tamaño de `caption` con la letra normal: la de ancho fijo no cabe y parte las palabras ("Celebrac-iones").
  const small = { ...type.bodySm, fontSize: type.caption.fontSize, lineHeight: type.caption.lineHeight };
  return (
    <Pressable
      onPress={() => onPress(card)}
      style={[
        styles.cardTile,
        {
          width,
          borderRadius: radius.md,
          backgroundColor: colors.cardBg,
          borderColor: colors.border,
          gap: spacing.xxs,
        },
      ]}
    >
      <View style={styles.relative}>
        {card.image ? (
          <CardImage
            small
            uri={cardImageUrl(card.image)}
            style={[styles.cardImage, { borderRadius: radius.sm }]}
          />
        ) : (
          <View
            style={[
              styles.cardImage,
              styles.centerBoth,
              { borderRadius: radius.sm, backgroundColor: colors.surfaceAlt },
            ]}
          >
            <AppIcon name="pokebola" size={40} />
          </View>
        )}
        {owned ? (
          <View
            style={[
              styles.ownedBadge,
              styles.centerBoth,
              {
                top: spacing.xxs,
                right: spacing.xxs,
                borderRadius: radius.pill,
                backgroundColor: colors.primary,
              },
            ]}
          >
            <Text style={styles.ownedBadgeCheck}>✓</Text>
          </View>
        ) : null}
      </View>
      <Text numberOfLines={1} style={[styles.bold, { ...small, color: colors.text }]}>
        {card.name}
      </Text>
      {/* Completo, sin cortar: hay expansiones que solo se distinguen por el final del nombre. */}
      <Text android_hyphenationFrequency="full" style={{ ...small, color: colors.textSecondary }}>
        {setName}
      </Text>
      <Text style={{ ...small, color: colors.textSecondary }}>#{card.localId}</Text>
    </Pressable>
  );
});

function SetPickerRow({
  name,
  logo,
  selected,
  onPress,
}: {
  name: string;
  logo?: string;
  selected: boolean;
  onPress: () => void;
}) {
  const { colors, spacing, radius, type } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.setPickerRow,
        {
          gap: spacing.sm,
          paddingVertical: spacing.sm,
          borderRadius: radius.sm,
          backgroundColor: selected ? colors.surfaceAlt : 'transparent',
          paddingHorizontal: spacing.sm,
        },
      ]}
    >
      {logo ? (
        <Image source={{ uri: `${logo}.png` }} style={styles.setPickerLogo} resizeMode="contain" />
      ) : (
        <View style={styles.setPickerLogo} />
      )}
      <Text style={{ ...type.body, color: colors.text, flexShrink: 1 }}>{name}</Text>
      {selected ? <Text style={{ color: colors.primary }}>✓</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  centered: { alignItems: 'center' },
  centerBoth: { alignItems: 'center', justifyContent: 'center' },
  textCenter: { textAlign: 'center' },
  emptyState: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  scrollContent: { flexGrow: 1 },
  justifyCenter: { justifyContent: 'center' },
  justifyStart: { justifyContent: 'flex-start' },
  cardTile: { borderWidth: 1, padding: 6 },
  relative: { position: 'relative' },
  cardImage: { width: '100%', aspectRatio: 2.5 / 3.5 },
  ownedBadge: { position: 'absolute', width: 24, height: 24 },
  ownedBadgeCheck: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  bold: { fontWeight: '600' },
  modalCard: { alignItems: 'center', maxWidth: 360, width: '100%' },
  detailImage: { width: 220, height: 300 },
  stretchTop: { alignSelf: 'stretch' },
  setPickerTrigger: { borderWidth: 1, paddingVertical: 10 },
  setPickerModal: { maxWidth: 420, width: '100%', maxHeight: '70%' },
  setPickerRow: { flexDirection: 'row', alignItems: 'center' },
  setPickerLogo: { width: 32, height: 22 },
});
