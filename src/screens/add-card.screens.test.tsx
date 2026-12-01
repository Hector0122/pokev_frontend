/**
 * Agregar carta: desde el Buscador la especie se elige sola con el número de
 * Pokédex de la carta, y la animación de "abrir carta" vuelve a la pantalla de
 * origen (no a Inicio) una sola vez.
 */
import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import AddCardScreen from './AddCardScreen';
import CardRevealScreen from './CardRevealScreen';
import { fetchPokemonDetails, searchPokemonSpecies } from '../services/pokeapi';

jest.mock('../services/pokeapi', () => ({
  ...jest.requireActual('../services/pokeapi'),
  searchPokemonSpecies: jest.fn(() => Promise.resolve([])),
  fetchPokemonDetails: jest.fn(),
}));
jest.mock('../hooks/queries/useTrainers', () => ({ useTrainers: () => ({ data: [] }) }));
jest.mock('../hooks/queries/usePokemon', () => ({
  useDiscoveredPokemon: () => ({ data: [] }),
  useEnrichPokemon: () => ({ mutate: jest.fn() }),
}));
jest.mock('../hooks/queries/useCards', () => ({
  useCreateCard: () => ({ mutateAsync: jest.fn() }),
  useCard: () => ({ data: undefined }),
  useCardPrice: () => ({ data: undefined }),
}));
jest.mock('../services/haptics', () => ({ buzz: jest.fn() }));
jest.mock('../components/FlipCard', () => () => null);
jest.mock('../components/Confetti', () => () => null);
jest.mock('../components/CardFieldsForm', () => ({
  __esModule: true,
  ...jest.requireActual('../components/CardFieldsForm'),
  default: () => null,
}));
jest.mock('react-native-safe-area-context', () => {
  const { View } = require('react-native');
  return { SafeAreaView: View };
});

const details = fetchPokemonDetails as jest.Mock;
const speciesSearch = searchPokemonSpecies as jest.Mock;

async function render(element: React.ReactElement) {
  const client = new QueryClient();
  let renderer!: ReactTestRenderer.ReactTestRenderer;
  await act(async () => {
    renderer = ReactTestRenderer.create(<QueryClientProvider client={client}>{element}</QueryClientProvider>);
  });
  return renderer;
}

function text(renderer: ReactTestRenderer.ReactTestRenderer): string {
  return JSON.stringify(renderer.toJSON());
}

describe('AddCard desde el Buscador', () => {
  beforeEach(() => {
    details.mockReset();
    speciesSearch.mockClear();
  });

  it('con el número de Pokédex elige la especie sola aunque lo buscado no sea el nombre exacto', async () => {
    details.mockResolvedValue({ id: 25, name: 'pikachu', evolutionChain: [], spriteUrl: null });
    const navigation = { goBack: jest.fn(), replace: jest.fn() } as any;
    const route = {
      params: { prefillPokemonName: 'pika', prefillPokemonId: 25, prefillSetName: 'Base', prefillCardNumber: '58' },
    } as any;

    const r = await render(<AddCardScreen navigation={navigation} route={route} />);

    expect(details).toHaveBeenCalledWith(25);
    expect(speciesSearch).not.toHaveBeenCalled();
    expect(text(r)).not.toContain('¿Qué Pokémon es?');
    expect(text(r)).toContain('pikachu');
  });

  it('sin número de Pokédex (foto escaneada) sigue buscando por nombre', async () => {
    const navigation = { goBack: jest.fn(), replace: jest.fn() } as any;
    const route = { params: { prefillPokemonName: 'pika' } } as any;

    await render(<AddCardScreen navigation={navigation} route={route} />);

    expect(speciesSearch).toHaveBeenCalledWith('pika');
    expect(details).not.toHaveBeenCalled();
  });
});

describe('CardReveal', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const route = { params: { cardId: 'c1', headline: '¡Carta nueva!' } } as any;

  it('tocar vuelve a la pantalla de origen y el cierre automático ya no navega otra vez', async () => {
    const navigation = { goBack: jest.fn(), navigate: jest.fn() } as any;
    const r = await render(<CardRevealScreen navigation={navigation} route={route} />);

    await act(async () => {
      r.root.findAll((n) => typeof n.props.onPress === 'function')[0].props.onPress();
    });
    await act(async () => {
      jest.advanceTimersByTime(10_000);
    });

    expect(navigation.goBack).toHaveBeenCalledTimes(1);
    expect(navigation.navigate).not.toHaveBeenCalled();
  });

  it('sin tocar se cierra sola volviendo atrás', async () => {
    const navigation = { goBack: jest.fn(), navigate: jest.fn() } as any;
    await render(<CardRevealScreen navigation={navigation} route={route} />);

    await act(async () => {
      jest.advanceTimersByTime(5500);
    });

    expect(navigation.goBack).toHaveBeenCalledTimes(1);
    expect(navigation.navigate).not.toHaveBeenCalled();
  });
});
