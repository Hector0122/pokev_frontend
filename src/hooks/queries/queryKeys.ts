/** Claves de TanStack Query — una sola fuente de verdad para invalidar en el lugar correcto. */
export const queryKeys = {
  trainers: ['trainers'] as const,
  trainer: (role: string) => ['trainers', role] as const,
  cards: ['cards'] as const,
  card: (id: string) => ['cards', id] as const,
  cardStats: ['cards', 'stats'] as const,
  /** Fuera de ['cards'] a propósito: invalidar la colección no debe volver a pedir precios a TCGdex. */
  cardTcg: (lookup: string) => ['cardTcg', lookup] as const,
  discoveredPokemon: ['pokemon'] as const,
  pokemon: (id: number) => ['pokemon', id] as const,
  achievements: ['achievements'] as const,
  /** Búsquedas del catálogo TCGdex (Buscador) — cacheadas por nombre + expansión. */
  tcgSearch: (name: string, setId: string) => ['tcgSearch', name, setId] as const,
};
