/**
 * Fotos y datos que faltan: abrir la ficha de una carta o de un Pokémon → qué se
 * ve cuando la foto no carga o cuando el Pokémon se guardó sin conexión. Solo se
 * simula `fetch`; pantallas, hooks y cliente HTTP son los reales.
 */
import React from 'react';
import { Image } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import CardDetailScreen from './CardDetailScreen';
import PokemonDetailScreen from './PokemonDetailScreen';
import PuzzleGameScreen from './PuzzleGameScreen';
import CardImage from '../components/CardImage';
import ImageViewerModal from '../components/ImageViewerModal';
import { API_BASE_URL } from '../config';

jest.mock('react-native-safe-area-context', () => {
  const { View } = require('react-native');
  return { SafeAreaView: View, useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }) };
});
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ goBack: jest.fn(), setOptions: jest.fn() }),
}));

const POKEAPI = 'https://pokeapi.co/api/v2';
const TCGDEX_PHOTO = 'https://assets.tcgdex.net/es/sv/sv03.5/189';
/** Como lo deja guardar una carta sin conexión a PokeAPI: solo lo mínimo. */
const incomplete = {
  id: 76, name: 'golem', primaryType: 'desconocido', secondaryType: null, region: null, heightCm: null, weightHg: null,
  spriteUrl: null, description: null, evolvesFromId: null, evolvesFrom: null, evolvesTo: [],
};
const complete = {
  ...incomplete, primaryType: 'Roca', region: 'Kanto', heightCm: 140, weightHg: 3000, description: 'Rueda por las montañas.',
  evolvesFromId: 75, evolvesFrom: { ...incomplete, id: 75, name: 'graveler' },
};
const card = {
  id: 'c1', name: 'Golem', category: 'Pokémon', setName: '151', cardNumber: '076', rarity: null, cardType: null, hp: null,
  attacks: null, quantity: 1, imageUrl: `${TCGDEX_PHOTO}/high.png`, favoritedBy: [], pokemon: incomplete, tcgdexId: null,
};

let online: boolean;
let saved: typeof incomplete | typeof complete;
const calls: string[] = [];
let renderer: ReactTestRenderer.ReactTestRenderer;
let client: QueryClient;

beforeEach(() => {
  online = true;
  saved = incomplete;
  calls.length = 0;
  globalThis.fetch = jest.fn(async (url: string, init?: RequestInit) => {
    calls.push(`${init?.method ?? 'GET'} ${url}`);
    let body: unknown = [];
    if (url.startsWith(POKEAPI)) {
      if (!online) throw new TypeError('Network request failed');
      body = url.endsWith('/pokemon/76')
        ? { id: 76, name: 'golem', height: 14, weight: 3000, types: [{ slot: 1, type: { name: 'rock' } }] }
        : { flavor_text_entries: [], generation: { name: 'generation-i' }, evolution_chain: null, evolves_from_species: null };
    } else if (url === `${API_BASE_URL}/pokemon/76`) {
      if (init?.method === 'PATCH') saved = complete;
      body = saved;
    } else if (url === `${API_BASE_URL}/cards/c1`) body = card;
    else if (url === `${API_BASE_URL}/cards`) body = [card];
    return { ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) };
  }) as unknown as typeof fetch;
});
afterEach(async () => {
  await act(async () => renderer.unmount());
  client.clear();
});

async function render(element: React.ReactElement) {
  client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { gcTime: 0 } } });
  await act(async () => {
    renderer = ReactTestRenderer.create(<QueryClientProvider client={client}>{element}</QueryClientProvider>);
  });
  // Varias peticiones encadenadas: unas vueltas para que lleguen todas a la pantalla.
  for (let i = 0; i < 6; i++) await act(async () => new Promise<void>((r) => setTimeout(r, 0)));
}
const text = () => JSON.stringify(renderer.toJSON());
const props = (params: object) => ({ navigation: { goBack: jest.fn(), navigate: jest.fn() }, route: { params } }) as any;

describe('Ficha del Pokémon', () => {
  it('si se guardó sin conexión, trae lo que falta, lo guarda en el servidor y lo muestra', async () => {
    await render(<PokemonDetailScreen {...props({ pokemonId: 76 })} />);
    expect(calls.filter((c) => c.startsWith('PATCH'))).toEqual([`PATCH ${API_BASE_URL}/pokemon/76`]);
    const patch = (fetch as jest.Mock).mock.calls.find(([, init]) => init?.method === 'PATCH');
    expect(JSON.parse(patch[1].body)).toMatchObject({ name: 'golem', primaryType: 'Roca', region: 'Kanto', heightCm: 140, weightHg: 3000 });
    expect(text()).toContain('1.4 m');
    expect(text()).toContain('graveler');
  });

  it('si sigue sin conexión, no deja una caja vacía ni dice que no evoluciona', async () => {
    online = false;
    await render(<PokemonDetailScreen {...props({ pokemonId: 76 })} />);
    expect(calls.some((c) => c.startsWith('PATCH'))).toBe(false);
    expect(text()).not.toMatch(/Región|Altura|Peso|no evoluciona/);
    expect(text()).toContain('Todavía no tenemos sus evoluciones.');
    const boxes = renderer.root.findAll((n) => (n.type as unknown) === 'View' && n.props.style?.elevation && n.children.length === 0);
    expect(boxes).toHaveLength(0);
  });

  it('si ya está completo no vuelve a pedir nada a PokeAPI', async () => {
    saved = complete;
    await render(<PokemonDetailScreen {...props({ pokemonId: 76 })} />);
    expect(calls).toEqual([`GET ${API_BASE_URL}/pokemon/76`]);
  });
});

describe('Foto de la carta', () => {
  const photos = () => renderer.root.findAllByType(Image).map((i) => i.props.source.uri).filter((uri) => uri?.startsWith(TCGDEX_PHOTO));

  it('el detalle y el visor piden high.webp, y si falla lo dicen en lugar de quedar en blanco', async () => {
    await render(<CardDetailScreen {...props({ cardId: 'c1' })} />);
    expect(photos()).toEqual([`${TCGDEX_PHOTO}/high.webp`]);
    expect(renderer.root.findByType(ImageViewerModal).props.imageUri).toBe(`${TCGDEX_PHOTO}/high.webp`);

    await act(async () => renderer.root.findByType(CardImage).findByType(Image).props.onError());
    expect(photos()).toEqual([]);
    expect(text()).toContain('No se pudo cargar la foto');
  });

  it('al cambiar de carta se vuelve a intentar', async () => {
    await render(<CardImage uri="https://x/1.webp" />);
    await act(async () => renderer.root.findByType(Image).props.onError());
    expect(renderer.root.findAllByType(Image)).toHaveLength(0);
    await act(async () =>
      renderer.update(<QueryClientProvider client={client}><CardImage uri="https://x/2.webp" /></QueryClientProvider>),
    );
    expect(renderer.root.findByType(Image).props.source.uri).toBe('https://x/2.webp');
  });

  it('el Rompecabezas sin foto ofrece otra carta', async () => {
    await render(<PuzzleGameScreen />);
    await act(async () => renderer.root.findAllByType(Image).find((i) => i.props.onError)!.props.onError());
    expect(text()).toContain('No se pudo cargar la foto');
    await act(async () => renderer.root.findByProps({ title: 'Otra carta' }).props.onPress());
    expect(text()).toContain('Toca una pieza');
  });
});
