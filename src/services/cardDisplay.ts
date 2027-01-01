import type { Card } from '../api/types';
import { normalizeForSearch } from './pokeapi';

/** Título visible de una carta: la especie si es de Pokémon, si no el nombre impreso (Entrenador/Energía). */
export function cardTitle(card: Pick<Card, 'pokemon' | 'name'>): string {
  return card.pokemon?.name ?? card.name ?? 'Carta';
}

export function cardArtwork(card: Pick<Card, 'imageUrl' | 'pokemon'>): string | null {
  return card.imageUrl ?? card.pokemon?.spriteUrl ?? null;
}

/**
 * Para miniaturas (grilla, inicio, memorama): las cartas agregadas desde el
 * Buscador guardan el `high.png` de TCGdex (~600px, cientos de KB); TCGdex
 * también sirve `low.webp` (~245px, ~10× más liviano), como ya usan Buscador y Expansiones.
 */
export function cardThumb(card: Pick<Card, 'imageUrl' | 'pokemon'>): string | null {
  return cardArtwork(card)?.replace(/\/high\.png$/, '/low.webp') ?? null;
}

/**
 * Foto de TCGdex para verla grande: `high.webp` tiene la misma resolución que el
 * `high.png` guardado, pesa ~5× menos y abre siempre (el `.png` da 502 en muchas cartas).
 */
export function largePhotoUrl(url: string): string {
  return url.replace(/\/high\.png$/, '/high.webp');
}

/** Para verla grande (detalle, visor, juegos, widget). */
export function cardLarge(card: Pick<Card, 'imageUrl' | 'pokemon'>): string | null {
  const artwork = cardArtwork(card);
  return artwork && largePhotoUrl(artwork);
}

/**
 * "¿Ya la tenemos?" para una carta del catálogo TCGdex: por `tcgdexId` si la
 * guardamos con él, si no por nombre + número (las cartas viejas tienen la
 * expansión como texto libre, no como id).
 */
export function ownedMatcher(
  cards: Pick<Card, 'pokemon' | 'name' | 'cardNumber' | 'tcgdexId'>[],
): (tcgCard: { id: string; name: string; localId: string }) => boolean {
  const keys = new Set<string>();
  for (const card of cards) {
    keys.add(`${normalizeForSearch(cardTitle(card))}__${card.cardNumber.trim()}`);
    if (card.tcgdexId) keys.add(card.tcgdexId);
  }
  return (tcgCard) =>
    keys.has(tcgCard.id) || keys.has(`${normalizeForSearch(tcgCard.name)}__${tcgCard.localId.trim()}`);
}

/** Emoji para cartas sin Pokémon (no tienen tipo del que sacar color/icono). */
export function categoryIcon(category: string | null | undefined): string {
  return category === 'Energía' ? '⚡' : '🎒';
}

/**
 * Filtro del buscador de "Mi colección": cada palabra tiene que aparecer en
 * algún campo (nombre, expansión, número, rareza, tipo), sin importar acentos
 * ni mayúsculas — "pika 25" encuentra a Pikachu #25.
 */
export function filterCollection<
  T extends Pick<Card, 'pokemon' | 'name' | 'setName' | 'cardNumber' | 'rarity' | 'cardType'>,
>(cards: T[], query: string): T[] {
  const words = normalizeForSearch(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return cards;
  return cards.filter((card) => {
    const haystack = normalizeForSearch(
      [cardTitle(card), card.name, card.setName, card.cardNumber, card.rarity, card.cardType]
        .filter(Boolean)
        .join(' '),
    );
    return words.every((word) => haystack.includes(word));
  });
}
