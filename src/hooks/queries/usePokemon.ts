import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { enrichPokemon, fetchDiscoveredPokemon, fetchPokemon } from '../../api/pokemon';
import type { EnrichPokemonInput, Pokemon } from '../../api/types';
import { fetchPokemonDetails, toEnrichInput } from '../../services/pokeapi';
import { queryKeys } from './queryKeys';

/** "Nuestros Pokémon" (§10) — solo descubiertos, nunca la Pokédex completa. */
export function useDiscoveredPokemon() {
  return useQuery({ queryKey: queryKeys.discoveredPokemon, queryFn: fetchDiscoveredPokemon });
}

export function usePokemonDetail(id: number | undefined) {
  return useQuery({
    queryKey: queryKeys.pokemon(id ?? -1),
    queryFn: () => fetchPokemon(id as number),
    enabled: id !== undefined,
  });
}

/** Completa un Pokémon con datos de PokeAPI (§2 pokemon-sprites) — se llama al elegirlo en el picker. */
export function useEnrichPokemon() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: number; input: EnrichPokemonInput }) => enrichPokemon(id, input),
    onSuccess: (pokemon) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.pokemon(pokemon.id) });
      queryClient.invalidateQueries({ queryKey: queryKeys.discoveredPokemon });
    },
  });
}

/** La altura siempre viene de PokeAPI: si falta, el Pokémon se guardó solo con lo mínimo. */
export function isPokemonComplete(pokemon: Pokemon): boolean {
  return pokemon.heightCm !== null;
}

/**
 * Si al agregar la carta no se pudo traer la info del Pokémon (sin conexión), la
 * trae y la guarda al abrir su ficha. Si vuelve a fallar, se reintenta la próxima vez.
 */
export function useCompletePokemon(pokemon: Pokemon | undefined) {
  const queryClient = useQueryClient();
  const { mutateAsync: enrich } = useEnrichPokemon();
  const missingId = pokemon && !isPokemonComplete(pokemon) ? pokemon.id : null;
  useEffect(() => {
    if (missingId === null) return;
    fetchPokemonDetails(missingId)
      .then((details) => enrich({ id: missingId, input: toEnrichInput(details) }))
      // Las cartas traen el tipo de su Pokémon: que dejen de decir "Desconocido".
      .then(() => queryClient.invalidateQueries({ queryKey: queryKeys.cards }))
      .catch(() => {}); // sin conexión: la ficha se queda con lo que hay
  }, [missingId, enrich, queryClient]);
}
