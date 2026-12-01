import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { searchCards } from '../../services/tcgdex';
import { queryKeys } from './queryKeys';

/** Mínimo de letras para buscar por nombre — con 2 ("pi") TCGdex devuelve cientos de cartas que nadie quiere. */
export const MIN_SEARCH_LENGTH = 3;

const SEARCH_STALE_MS = 24 * 60 * 60 * 1000; // el catálogo cambia con cada expansión, no de un minuto a otro
const SEARCH_GC_MS = 30 * 60 * 1000;

/**
 * Búsqueda en el catálogo TCGdex (Buscador). Con TanStack Query:
 * - caché: borrar una letra y volver a escribirla no vuelve a la red;
 * - cancelación: la búsqueda vieja se aborta (`signal`) y nunca pisa a la nueva;
 * - `keepPreviousData`: mientras llega lo nuevo se siguen viendo los resultados anteriores, sin parpadeo.
 */
export function useTcgSearch(name: string, setId: string | null) {
  const trimmed = name.trim();
  const effectiveName = trimmed.length >= MIN_SEARCH_LENGTH ? trimmed : '';
  return useQuery({
    queryKey: queryKeys.tcgSearch(effectiveName.toLowerCase(), setId ?? ''),
    queryFn: ({ signal }) =>
      searchCards({ name: effectiveName || undefined, setId: setId ?? undefined }, signal),
    enabled: !!effectiveName || !!setId,
    staleTime: SEARCH_STALE_MS,
    gcTime: SEARCH_GC_MS,
    placeholderData: keepPreviousData,
  });
}
