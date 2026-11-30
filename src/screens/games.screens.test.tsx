/**
 * Flujos de los minijuegos de punta a punta en la pantalla: tocar → cambia el
 * juego → suena → el récord queda guardado en el teléfono. (No hay E2E en el
 * proyecto; esto es lo más cercano sin dispositivo.)
 */
import React from 'react';
import { NativeModules } from 'react-native';
import ReactTestRenderer, { act, type ReactTestInstance } from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import CatchGameScreen from './CatchGameScreen';
import PuzzleGameScreen from './PuzzleGameScreen';
import MemoryGameScreen from './MemoryGameScreen';
import GamesScreen from './GamesScreen';
import FlipCard from '../components/FlipCard';
import { playSfx, setMuted } from '../services/sound';

const SPRITE = 'https://img/pikachu.png';
const mockPokemon = [{ id: 25, name: 'pikachu', primaryType: 'Eléctrico', secondaryType: null, spriteUrl: SPRITE }];
const mockCards = ['a', 'b', 'c'].map((id) => ({ id, imageUrl: `https://img/${id}.png`, pokemon: null, rarity: null }));
const mockNavigate = jest.fn();

jest.mock('../hooks/queries/usePokemon', () => ({
  useDiscoveredPokemon: () => ({ data: mockPokemon, isLoading: false }),
}));
jest.mock('../hooks/queries/useCards', () => ({ useCards: () => ({ data: mockCards, isLoading: false }) }));
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ goBack: jest.fn(), navigate: mockNavigate }),
}));
jest.mock('react-native-safe-area-context', () => {
  const { View } = require('react-native');
  return { SafeAreaView: View };
});

const play = jest.fn();

beforeEach(async () => {
  jest.useFakeTimers();
  NativeModules.PokevSound = { play, preload: jest.fn() };
  play.mockClear();
  await AsyncStorage.clear();
  setMuted(false);
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

async function render(element: React.ReactElement) {
  let renderer!: ReactTestRenderer.ReactTestRenderer;
  await act(async () => {
    renderer = ReactTestRenderer.create(element);
  });
  return renderer;
}

/** Todo el texto visible, para buscar "¡Nuevo récord!" etc. */
function text(renderer: ReactTestRenderer.ReactTestRenderer): string {
  const out: string[] = [];
  const walk = (node: unknown): void => {
    if (typeof node === 'string') out.push(node);
    else if (Array.isArray(node)) node.forEach(walk);
    else if (node && typeof node === 'object' && 'children' in node) walk((node as { children: unknown }).children);
  };
  walk(renderer.toJSON());
  return out.join('');
}

/** Sube por el árbol hasta lo que se puede tocar. */
function press(node: ReactTestInstance) {
  let current: ReactTestInstance | null = node;
  while (current && !current.props.onPress) current = current.parent;
  if (!current) throw new Error('nada que tocar');
  act(() => current!.props.onPress());
}

const advance = (ms: number) => act(() => jest.advanceTimersByTime(ms));

describe('¡Atrápalo!', () => {
  it('cuenta regresiva → aparece un Pokémon → tocarlo suma, suena y al final guarda el récord', async () => {
    jest.spyOn(Math, 'random').mockReturnValue(0.2); // siempre se asoma uno, nunca dorado
    const screen = await render(<CatchGameScreen />);

    press(screen.root.findByProps({ title: '¡A atrapar!' }));
    for (let i = 0; i < 4; i++) advance(800); // 3, 2, 1, ¡Ya!
    expect(play).toHaveBeenCalledWith('raw:sfx_go', 0.7);

    advance(100);
    const mole = screen.root.findAll((n) => n.props.source?.uri === SPRITE)[0];
    press(mole);
    expect(text(screen)).toContain('⭐ 1');
    expect(play).toHaveBeenCalledWith('raw:sfx_pop', 0.7);

    advance(31_000);
    expect(text(screen)).toContain('punto! 🎯');
    expect(text(screen)).toContain('¡Nuevo récord!');
    expect(Number(await AsyncStorage.getItem('pokev.record.catch'))).toBeGreaterThanOrEqual(1);
  });
});

describe('Rompecabezas', () => {
  /** Pieza que hay en cada posición, leída de cómo está recortada la imagen. */
  function order(screen: ReactTestRenderer.ReactTestRenderer) {
    return screen.root
      .findAll((n) => typeof n.type === 'string' && n.props.resizeMode === 'stretch')
      .map((img) => {
        const { height, marginLeft, marginTop } = img.props.style;
        const col = marginLeft < 0 ? 1 : 0;
        const row = Math.round(-marginTop / (height / 3)); // 6 piezas = 3 filas
        return { piece: row * 2 + col, node: img };
      });
  }

  it('intercambiar piezas hasta armarla muestra el tiempo y guarda el récord', async () => {
    const screen = await render(<PuzzleGameScreen />);
    expect(order(screen).every(({ piece }, pos) => piece !== pos)).toBe(true);

    for (let pos = 0; pos < 6; pos++) {
      const current = order(screen);
      if (current[pos].piece === pos) continue;
      press(current.find(({ piece }) => piece === pos)!.node);
      press(current[pos].node);
    }

    expect(text(screen)).toContain('¡Armado en');
    expect(text(screen)).toContain('¡Nuevo récord!');
    expect(play).toHaveBeenCalledWith('raw:sfx_win', 0.7);
    expect(await AsyncStorage.getItem('pokev.record.puzzle-6')).not.toBeNull();
  });
});

describe('Memorama', () => {
  it('un error se voltea solo; encontrar todas las parejas gana y guarda los intentos', async () => {
    const screen = await render(<MemoryGameScreen />);
    const tiles = () => screen.root.findAllByType(FlipCard);
    expect(tiles()).toHaveLength(6);

    // Dos distintas: se ven un momento y se vuelven a tapar.
    const first = tiles()[0];
    const different = tiles().find((t) => t.props.imageUri !== first.props.imageUri)!;
    press(first);
    press(different);
    expect(tiles().filter((t) => t.props.flipped)).toHaveLength(2);
    advance(1000);
    expect(tiles().filter((t) => t.props.flipped)).toHaveLength(0);

    for (const uri of mockCards.map((c) => c.imageUrl)) {
      const pair = tiles().filter((t) => t.props.imageUri === uri);
      press(pair[0]);
      press(pair[1]);
    }

    expect(text(screen)).toContain('¡Lo lograste!');
    expect(text(screen)).toContain('En 4 intentos');
    expect(await AsyncStorage.getItem('pokev.record.memory')).toBe('4');
  });
});

describe('Silenciar', () => {
  it('el botón 🔊 apaga los sonidos y lo recuerda', async () => {
    const screen = await render(<GamesScreen />);
    press(screen.root.findByProps({ accessibilityLabel: 'Silenciar' }));
    await act(async () => {});
    expect(await AsyncStorage.getItem('pokev.sound.muted')).toBe('1');

    playSfx('win');
    press(screen.root.findAll((n) => n.props.children === 'Memorama')[0]); // tocar un juego también suena
    expect(mockNavigate).toHaveBeenCalledWith('GameMemory');
    expect(play).not.toHaveBeenCalled();
    expect(screen.root.findByProps({ accessibilityLabel: 'Activar sonido' })).toBeTruthy();
  });
});
