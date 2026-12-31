import { fetchPokemonDetails } from './pokeapi';

const node = (id: number, ...evolves_to: unknown[]) => ({
  species: { name: `p${id}`, url: `https://pokeapi.co/api/v2/pokemon-species/${id}/` },
  evolves_to,
});

/** PokeAPI de mentira: `chain` es el árbol de /evolution-chain, o null si la especie no trae cadena. */
async function linksFor(chain: unknown) {
  globalThis.fetch = jest.fn(async (url: string) => {
    const body = url.includes('/evolution-chain/')
      ? { chain }
      : url.includes('/pokemon-species/')
        ? {
            flavor_text_entries: [],
            generation: { name: 'generation-i' },
            evolution_chain: chain ? { url: 'https://pokeapi.co/api/v2/evolution-chain/1/' } : null,
            evolves_from_species: null,
          }
        : { id: 1, name: 'p1', height: 1, weight: 1, types: [] };
    return { ok: true, status: 200, json: async () => body };
  }) as jest.Mock;
  const { evolutionChain } = await fetchPokemonDetails(1);
  return evolutionChain.map((step) => [step.id, step.evolvesFromId]);
}

describe('cadena evolutiva: de quién viene cada eslabón', () => {
  it('lineal: Pichu → Pikachu → Raichu', async () => {
    expect(await linksFor(node(172, node(25, node(26))))).toEqual([
      [172, null],
      [25, 172],
      [26, 25],
    ]);
  });

  it('ramificada en la primera etapa: todas las de Eevee vienen de Eevee', async () => {
    const evolutions = [134, 135, 136, 196, 197, 470, 471, 700];
    expect(await linksFor(node(133, ...evolutions.map((id) => node(id))))).toEqual([
      [133, null],
      ...evolutions.map((id) => [id, 133]),
    ]);
  });

  it('ramificada con más etapas: cada rama de Wurmple sigue a su propio capullo', async () => {
    expect(await linksFor(node(265, node(266, node(267)), node(268, node(269))))).toEqual([
      [265, null],
      [266, 265],
      [267, 266],
      [268, 265],
      [269, 268],
    ]);
  });

  it('sin evolución: un solo eslabón sin enlace, o ninguno si PokeAPI no trae cadena', async () => {
    expect(await linksFor(node(128))).toEqual([[128, null]]);
    expect(await linksFor(null)).toEqual([]);
  });
});
