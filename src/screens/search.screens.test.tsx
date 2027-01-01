/**
 * Buscador y "Mi colección": escribir en la pantalla → qué búsquedas salen a la
 * red (debounce, mínimo de letras, caché, cancelación) y qué cartas se ven.
 */
import React from 'react';
import { Dimensions, FlatList, StyleSheet } from 'react-native';
import ReactTestRenderer, { act, type ReactTestInstance } from 'react-test-renderer';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import SearchScreen from './SearchScreen';
import CollectionScreen from './CollectionScreen';
import CardTile from '../components/CardTile';
import { getSetsMap, searchCards } from '../services/tcgdex';
import { spacing } from '../theme/tokens';
import type { Card } from '../api/types';

let mockCollection = [
  { id: 'c1', pokemon: { id: 25, name: 'Pikachu', primaryType: 'Eléctrico' }, name: null, setName: 'Celebraciones', cardNumber: '25' },
  { id: 'c2', pokemon: { id: 4, name: 'Charmander', primaryType: 'Fuego' }, name: null, setName: 'Base', cardNumber: '46' },
  { id: 'c3', pokemon: null, name: 'Energía Agua', category: 'Energía', setName: 'Escarlata y Púrpura', cardNumber: '3' },
].map((c) => ({ imageUrl: null, rarity: null, cardType: null, quantity: 1, favoritedBy: [], ...c }));

jest.mock('../services/tcgdex', () => ({
  ...jest.requireActual('../services/tcgdex'),
  searchCards: jest.fn(),
  getSetsMap: jest.fn(() => Promise.resolve(new Map())),
}));
jest.mock('../hooks/queries/useCards', () => ({
  useCards: () => ({ data: mockCollection, isLoading: false, error: null, refetch: jest.fn() }),
  useCardTcg: () => ({ data: undefined }),
}));
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn() }),
}));
jest.mock('react-native-safe-area-context', () => {
  const { View } = require('react-native');
  return { SafeAreaView: View };
});

const search = searchCards as jest.Mock;
const card = (id: string, name: string) => ({ id, localId: id.split('-')[1], name });

beforeEach(() => {
  jest.useFakeTimers();
  search.mockReset();
});
afterEach(() => jest.useRealTimers());

async function render(element: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  let renderer!: ReactTestRenderer.ReactTestRenderer;
  await act(async () => {
    renderer = ReactTestRenderer.create(<QueryClientProvider client={client}>{element}</QueryClientProvider>);
  });
  return renderer;
}

function text(renderer: ReactTestRenderer.ReactTestRenderer): string {
  const out: string[] = [];
  const walk = (node: unknown): void => {
    if (typeof node === 'string') out.push(node);
    else if (Array.isArray(node)) node.forEach(walk);
    else if (node && typeof node === 'object' && 'children' in node) walk((node as { children: unknown }).children);
  };
  walk(renderer.toJSON());
  return out.join(' ');
}

/** Pasa el tiempo y deja que TanStack Query entregue los resultados. */
async function wait(ms: number) {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
  // TanStack Query avisa con setTimeout(0): unas vueltas para que la respuesta llegue a la pantalla.
  for (let i = 0; i < 3; i++) {
    await act(async () => {
      jest.advanceTimersByTime(0);
    });
  }
}

describe('Buscador', () => {
  const input = (r: ReactTestRenderer.ReactTestRenderer): ReactTestInstance =>
    r.root.findAll((n) => n.props.placeholder === 'Ej. Pikachu' && n.props.onChangeText)[0];
  const type = (r: ReactTestRenderer.ReactTestRenderer, value: string) => act(() => input(r).props.onChangeText(value));

  it('espera a que dejes de escribir, pide 3 letras y muestra los resultados', async () => {
    search.mockResolvedValue([card('base1-58', 'Pikachu')]);
    const screen = await render(<SearchScreen />);

    type(screen, 'pi');
    await wait(400);
    expect(search).not.toHaveBeenCalled(); // con 2 letras no busca

    type(screen, 'pik');
    type(screen, 'pika');
    type(screen, 'pikachu');
    await wait(299);
    expect(search).not.toHaveBeenCalled(); // todavía escribiendo
    await wait(1);
    expect(search).toHaveBeenCalledTimes(1); // una sola búsqueda por la palabra final
    expect(search.mock.calls[0][0]).toEqual({ name: 'pikachu', setId: undefined });
    expect(text(screen)).toContain('Pikachu base1 # 58');
  });

  it('volver a una búsqueda ya hecha no sale a la red', async () => {
    search.mockImplementation(({ name }) => Promise.resolve([card(`x-${name.length}`, name)]));
    const screen = await render(<SearchScreen />);
    for (const word of ['pikachu', 'charmander', 'pikachu']) {
      type(screen, word);
      await wait(300);
    }
    expect(search).toHaveBeenCalledTimes(2);
  });

  it('una búsqueda vieja se cancela al escribir otra y no pisa la nueva', async () => {
    search.mockImplementationOnce(
      (_params, signal: AbortSignal) =>
        new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(new Error('cancelada')))),
    );
    search.mockResolvedValueOnce([card('base1-46', 'Charmander')]);
    const screen = await render(<SearchScreen />);

    type(screen, 'pikachu');
    await wait(300);
    type(screen, 'charmander');
    await wait(300);

    const firstSignal: AbortSignal = search.mock.calls[0][1];
    expect(firstSignal.aborted).toBe(true);
    expect(text(screen)).toContain('Charmander base1 # 46');
    expect(text(screen)).not.toContain('No pudimos buscar');
  });

  it('una sola cuadrícula: cada carta dice su expansión completa y las de la misma expansión van juntas', async () => {
    const largo = 'Kit de Entrenador HeatGold & SoulSilver (Gyarados)';
    (getSetsMap as jest.Mock).mockResolvedValueOnce(
      new Map([
        ['base1', { id: 'base1', name: 'Base' }],
        ['tk-hs-g', { id: 'tk-hs-g', name: largo }],
      ]),
    );
    search.mockResolvedValue([
      card('base1-58', 'Pikachu'),
      card('tk-hs-g-3', 'Pikachu Gordo'),
      card('base1-60', 'Pikachu Dos'),
    ].map((c) => ({ ...c, localId: c.id.split('-').pop()! })));
    const screen = await render(<SearchScreen />);
    type(screen, 'pikachu');
    await wait(300);

    const list = screen.root.findByType(FlatList);
    expect(list.props.data.map((c: { id: string }) => c.id)).toEqual(['base1-58', 'base1-60', 'tk-hs-g-3']);
    expect(text(screen)).toContain(`Pikachu Gordo ${largo} # 3`);
    // Dos expansiones que solo cambian al final no se pueden cortar con "…".
    const label = screen.root.findAll((n) => (n.type as unknown) === 'Text' && n.props.children === largo)[0];
    expect(label.props.numberOfLines).toBeUndefined();
  });

  it('si falla la red lo dice', async () => {
    search.mockRejectedValue(new Error('sin red'));
    const screen = await render(<SearchScreen />);
    type(screen, 'pikachu');
    await wait(300);
    expect(text(screen)).toContain('No pudimos buscar cartas');
  });
});

describe('Mi colección', () => {
  it.each([1, 2, 3, 4, 5])('con %i cartas, todas miden lo mismo en cualquier ancho', async (count) => {
    const all = mockCollection;
    mockCollection = Array.from({ length: count }, (_, i) => ({ ...all[0], id: `n${i}` }));
    for (const width of [320, 360, 411, 600, 800]) {
      const window = { width, height: 800, scale: 2, fontScale: 1 };
      act(() => Dimensions.set({ window, screen: window }));
      const screen = await render(<CollectionScreen />);
      const widths = screen.root.findAllByType(CardTile).map((tile) => {
        const style = StyleSheet.flatten(tile.findAll((n) => typeof n.type === 'string')[0].props.style);
        expect(style.flex).toBeUndefined(); // con flex la última fila se estira
        return style.width;
      });
      expect(widths).toHaveLength(count);
      expect(new Set(widths).size).toBe(1);
      expect(widths[0] * 3 + spacing.sm * 2 + spacing.lg * 2).toBeCloseTo(width); // tres llenan justo la fila
      act(() => screen.unmount());
    }
    mockCollection = all;
  });

  const input = (r: ReactTestRenderer.ReactTestRenderer): ReactTestInstance =>
    r.root.findAll((n) => typeof n.props.placeholder === 'string' && n.props.placeholder.startsWith('Buscar en mis'))[0];
  const visible = (r: ReactTestRenderer.ReactTestRenderer) =>
    r.root.findAllByType(CardTile).map((t) => (t.props.card as Card).id);

  it('filtra sin red, ignora acentos, combina palabras y el ✕ lo limpia', async () => {
    const screen = await render(<CollectionScreen />);
    expect(input(screen).props.placeholder).toBe('Buscar en mis 3 cartas…');
    expect(visible(screen)).toEqual(['c1', 'c2', 'c3']);

    await act(async () => input(screen).props.onChangeText('ENERGIA'));
    expect(visible(screen)).toEqual(['c3']);

    await act(async () => input(screen).props.onChangeText('char 46'));
    expect(visible(screen)).toEqual(['c2']);

    await act(async () => input(screen).props.onChangeText('mewtwo'));
    expect(visible(screen)).toEqual([]);
    expect(text(screen)).toContain('No tenemos cartas de "mewtwo"');

    await act(async () => screen.root.findByProps({ accessibilityLabel: 'Borrar búsqueda' }).props.onPress());
    expect(visible(screen)).toEqual(['c1', 'c2', 'c3']);
    expect(search).not.toHaveBeenCalled();
  });
});
