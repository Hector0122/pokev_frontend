/**
 * Agregar carta → petición al backend: al elegir un Pokémon, PATCH /pokemon/:id
 * manda de quién viene cada eslabón. Solo se simula `fetch` (PokeAPI y
 * backend): pantalla, hooks y cliente HTTP son los reales.
 */
import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import AddCardScreen from './AddCardScreen';
import { API_BASE_URL } from '../config';

jest.mock('../components/CardFieldsForm', () => ({
  __esModule: true,
  ...jest.requireActual('../components/CardFieldsForm'),
  default: () => null,
}));
jest.mock('react-native-safe-area-context', () => {
  const { View } = require('react-native');
  return { SafeAreaView: View };
});

const POKEAPI = 'https://pokeapi.co/api/v2';
const species = (id: number, name: string) => ({ name, url: `${POKEAPI}/pokemon-species/${id}/` });

const POKEAPI_RESPONSES: Record<string, unknown> = {
  '/pokemon-species?limit=2000': { results: [species(25, 'pikachu'), species(26, 'raichu')] },
  '/pokemon/25': { id: 25, name: 'pikachu', height: 4, weight: 60, types: [{ slot: 1, type: { name: 'electric' } }] },
  '/pokemon-species/25': {
    flavor_text_entries: [],
    generation: { name: 'generation-i' },
    evolution_chain: { url: `${POKEAPI}/evolution-chain/10/` },
    evolves_from_species: species(172, 'pichu'),
  },
  '/evolution-chain/10/': {
    chain: {
      species: species(172, 'pichu'),
      evolves_to: [{ species: species(25, 'pikachu'), evolves_to: [{ species: species(26, 'raichu'), evolves_to: [] }] }],
    },
  },
};

it('al buscar y tocar Pikachu, la petición enlaza Pichu → Pikachu → Raichu', async () => {
  const fetchMock = jest.fn(async (url: string, init?: RequestInit) => {
    const body = url.startsWith(POKEAPI)
      ? POKEAPI_RESPONSES[url.slice(POKEAPI.length)]
      : init?.method === 'PATCH'
        ? { id: 25 }
        : [];
    return { ok: body !== undefined, status: 200, json: async () => body, text: async () => JSON.stringify(body) };
  });
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: 0 }, mutations: { gcTime: 0 } } });
  const navigation = { goBack: jest.fn(), replace: jest.fn() } as any;

  let r!: ReactTestRenderer.ReactTestRenderer;
  await act(async () => {
    r = ReactTestRenderer.create(
      <QueryClientProvider client={client}>
        <AddCardScreen navigation={navigation} route={{ params: undefined } as any} />
      </QueryClientProvider>,
    );
  });
  await act(async () => {
    r.root.findAll((n) => typeof n.props.onChangeText === 'function')[0].props.onChangeText('pika');
  });
  await act(async () => {
    r.root
      .findAll((n) => typeof n.props.onPress === 'function' && n.findAll((c) => c.props.children === 'pikachu').length > 0)
      .pop()!
      .props.onPress();
  });

  const patches = fetchMock.mock.calls.filter(([, init]) => init?.method === 'PATCH');
  expect(patches).toHaveLength(1);
  expect(patches[0][0]).toBe(`${API_BASE_URL}/pokemon/25`);
  const sent = JSON.parse(patches[0][1]!.body as string);
  expect(sent.evolvesFromId).toBe(172);
  expect(sent.evolutionChain).toEqual([
    { id: 172, name: 'pichu', spriteUrl: expect.any(String) }, // la primera no manda el campo
    { id: 25, name: 'pikachu', spriteUrl: expect.any(String), evolvesFromId: 172 },
    { id: 26, name: 'raichu', spriteUrl: expect.any(String), evolvesFromId: 25 },
  ]);

  await act(async () => r.unmount());
});
