/**
 * Flujos de los minijuegos de punta a punta en la pantalla: tocar → cambia el
 * juego → suena → el récord queda guardado en el teléfono. (No hay E2E en el
 * proyecto; esto es lo más cercano sin dispositivo.)
 */
import React from 'react';
import { Alert, Dimensions, NativeModules, StyleSheet } from 'react-native';
import ReactTestRenderer, { act, type ReactTestInstance } from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import BattleScreen from './BattleScreen';
import CatchGameScreen from './CatchGameScreen';
import PuzzleGameScreen from './PuzzleGameScreen';
import MemoryGameScreen from './MemoryGameScreen';
import GamesScreen from './GamesScreen';
import ValueGameScreen from './ValueGameScreen';
import WhoGameScreen from './WhoGameScreen';
import FlipCard from '../components/FlipCard';
import { playSfx, setMuted } from '../services/sound';

const SPRITE = 'https://img/pikachu.png';
const mon = (id: number, name: string) => ({ id, name, primaryType: 'Eléctrico', secondaryType: null, spriteUrl: SPRITE });
const plainCards = ['a', 'b', 'c'].map((id) => ({ id, imageUrl: `https://img/${id}.png`, pokemon: null, rarity: null }));
const mockCardUri = (id: string) => `https://img/${id}.png`;
let mockPokemon = [mon(25, 'pikachu')];
let mockCards: unknown[] = plainCards;
const mockNavigate = jest.fn();

jest.mock('../hooks/queries/usePokemon', () => ({
  useDiscoveredPokemon: () => ({ data: mockPokemon, isLoading: false }),
}));
const mockFetchCard = jest.fn();
jest.mock('../hooks/queries/useCards', () => ({
  useCards: () => ({ data: mockCards, isLoading: false }),
  cardTcgQuery: (card: { id: string }) => ({ queryKey: ['tcg', card.id], queryFn: () => mockFetchCard(card) }),
}));
jest.mock('../hooks/queries/useTrainers', () => ({
  useTrainers: () => ({
    data: [
      { role: 'DAD', name: 'Ash' },
      { role: 'KID', name: 'Brock' },
    ],
  }),
}));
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
  mockPokemon = [mon(25, 'pikachu')];
  mockCards = plainCards;
  Dimensions.set({ window: PORTRAIT });
});
afterEach(() => {
  act(() => mounted?.unmount());
  mounted = undefined;
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const PORTRAIT = { width: 360, height: 800, scale: 1, fontScale: 1 };
const LANDSCAPE = { width: 800, height: 360, scale: 1, fontScale: 1 };

/** Jest no calcula medidas: se le avisa al tablero cuánto espacio libre tiene, como haría el teléfono. */
function layout(screen: ReactTestRenderer.ReactTestRenderer, width = 336, height = 600) {
  const board = screen.root.findAll((n) => typeof n.type === 'string' && n.props.onLayout)[0];
  act(() => board?.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width, height } } }));
}

function rotate(screen: ReactTestRenderer.ReactTestRenderer, to: 'landscape' | 'portrait') {
  act(() => Dimensions.set({ window: to === 'landscape' ? LANDSCAPE : PORTRAIT }));
  if (to === 'landscape') layout(screen, 556, 330);
  else layout(screen);
}

let mounted: ReactTestRenderer.ReactTestRenderer | undefined;
async function render(element: React.ReactElement) {
  let renderer!: ReactTestRenderer.ReactTestRenderer;
  await act(async () => {
    renderer = ReactTestRenderer.create(element);
  });
  mounted = renderer;
  layout(renderer);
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

  it('girar a media partida conserva puntos y tiempo, y acomoda los 12 hoyos en 4×3', async () => {
    jest.spyOn(Math, 'random').mockReturnValue(0.2);
    const screen = await render(<CatchGameScreen />);
    const holes = () =>
      screen.root
        .findAll((n) => typeof n.type === 'string' && !!n.props.style)
        .map((n) => StyleSheet.flatten(n.props.style))
        .filter((style) => style.position === 'absolute' && style.left !== undefined && style.top !== undefined && style.bottom === undefined && style.alignItems);
    const columns = () => new Set(holes().map((h) => h.left)).size;
    expect(holes()).toHaveLength(12);
    expect(columns()).toBe(3);

    press(screen.root.findByProps({ title: '¡A atrapar!' }));
    for (let i = 0; i < 4; i++) advance(800);
    advance(100);
    press(screen.root.findAll((n) => n.props.source?.uri === SPRITE)[0]);
    advance(9900);
    expect(text(screen)).toContain('⏱ 20s');

    rotate(screen, 'landscape');
    expect(columns()).toBe(4);
    expect(text(screen)).toContain('⭐ 1');
    expect(text(screen)).toContain('⏱ 20s');
    expect(screen.root.findAllByProps({ title: '¡A atrapar!' })).toHaveLength(0); // no volvió al inicio

    advance(21_000);
    expect(text(screen)).toContain('punto! 🎯');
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

  it('girar conserva las piezas acomodadas y el tiempo, y agranda la carta sin deformarla', async () => {
    const screen = await render(<PuzzleGameScreen />);
    press(order(screen).find(({ piece }) => piece === 0)!.node);
    press(order(screen)[0].node);
    advance(5000);
    const before = order(screen).map(({ piece }) => piece);
    expect(before[0]).toBe(0);
    expect(text(screen)).toContain('⏱ 5s');

    rotate(screen, 'landscape');
    expect(order(screen).map(({ piece }) => piece)).toEqual(before);
    expect(text(screen)).toContain('⏱ 5s');
    const { width, height } = order(screen)[0].node.props.style;
    expect(height / width).toBeCloseTo(1.4);
    expect(height).toBeGreaterThan(320); // llena los 330 de alto

    rotate(screen, 'portrait');
    expect(order(screen).map(({ piece }) => piece)).toEqual(before);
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

    for (const uri of plainCards.map((c) => c.imageUrl)) {
      const pair = tiles().filter((t) => t.props.imageUri === uri);
      press(pair[0]);
      press(pair[1]);
    }

    expect(text(screen)).toContain('¡Lo lograste!');
    expect(text(screen)).toContain('En 4 intentos');
    expect(await AsyncStorage.getItem('pokev.record.memory')).toBe('4');
  });

  it('girar conserva las cartas, las volteadas y los intentos', async () => {
    const screen = await render(<MemoryGameScreen />);
    const tiles = () => screen.root.findAllByType(FlipCard);
    const state = () => tiles().map((t) => [t.props.imageUri, t.props.flipped]);
    const uri = mockCardUri('a');
    tiles().filter((t) => t.props.imageUri === uri).forEach(press); // una pareja hecha
    press(tiles().find((t) => !t.props.flipped)!); // y una abierta
    const before = state();
    const width = tiles()[0].props.width;
    expect(before.filter(([, flipped]) => flipped)).toHaveLength(3);

    rotate(screen, 'landscape');
    expect(state()).toEqual(before);
    expect(tiles()[0].props.width).not.toBe(width); // sí se reacomodó
    expect(text(screen)).toContain('👆 1');
    expect(text(screen)).toContain('1/3');

    rotate(screen, 'portrait');
    expect(state()).toEqual(before);
    expect(tiles()[0].props.width).toBe(width);
  });
});

describe('Batalla', () => {
  // 8 cartas: los ataques salen de TCGdex; "p0" y "p1" no tienen ataque con daño.
  const fighters = Array.from({ length: 8 }, (_, i) => ({
    id: `p${i}`,
    imageUrl: mockCardUri(`p${i}`),
    pokemon: mon(i + 1, `mon${i}`),
    attacks: null,
    hp: null,
  }));
  const damageOf = (uri: string) => Number(uri.match(/p(\d)/)![1]) * 10;

  beforeEach(() => {
    mockCards = fighters;
    mockFetchCard.mockReset();
    mockFetchCard.mockImplementation(async (card: { id: string }) => {
      const damage = Number(card.id[1]) >= 2 ? Number(card.id[1]) * 10 : undefined;
      return { hp: 60, attacks: [{ name: 'Golpe', damage }] };
    });
  });

  async function open() {
    const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
    const screen = await render(
      <QueryClientProvider client={client}>
        <BattleScreen />
      </QueryClientProvider>,
    );
    await act(async () => {
      await jest.advanceTimersByTimeAsync(0);
    });
    layout(screen);
    return screen;
  }
  type Screen = Awaited<ReturnType<typeof open>>;
  const spots = (screen: Screen) => screen.root.findAllByType(FlipCard);
  const uris = (screen: Screen) => spots(screen).map((s) => s.props.imageUri as string);
  const wait = (ms: number) =>
    act(async () => {
      await jest.advanceTimersByTimeAsync(ms);
    });
  async function playRound(screen: Screen, first: number, second: number) {
    press(spots(screen)[first]);
    press(spots(screen)[second]);
    await wait(700); // se voltean
    await wait(900); // se anuncia
  }

  it('reparte 6 boca abajo, todas con ataque; por turnos y sin tomar la misma', async () => {
    const screen = await open();
    expect(spots(screen)).toHaveLength(6);
    expect(spots(screen).every((s) => !s.props.flipped)).toBe(true);
    expect(uris(screen).every((uri) => damageOf(uri) > 0)).toBe(true);

    expect(text(screen)).toContain('¡Ash, escoge una carta!');
    press(spots(screen)[2]);
    expect(text(screen)).toContain('¡Brock, escoge una carta!');

    press(spots(screen)[2]); // la de Ash: no pasa nada, sigue el turno de Brock
    expect(text(screen)).toContain('¡Brock, escoge una carta!');
    press(spots(screen)[4]);
    expect(text(screen)).toContain('¡A pelear!');
  });

  it('la carta de cada lugar se decide al repartir y no cambia: sale justo la que se tocó', async () => {
    const screen = await open();
    const dealt = uris(screen);
    const asked = mockFetchCard.mock.calls.length;

    press(spots(screen)[5]);
    expect(uris(screen)).toEqual(dealt); // tocar no cambia la mesa
    press(spots(screen)[1]);
    expect(uris(screen)).toEqual([dealt[5], dealt[1]]); // Ash y Brock, lo que tocó cada quien
    await wait(700);
    expect(spots(screen).every((s) => s.props.flipped)).toBe(true);
    await wait(900);
    const winner = damageOf(dealt[5]) > damageOf(dealt[1]) ? 'Ash' : 'Brock';
    expect(text(screen)).toContain(`¡Gana ${winner}!`);
    expect(mockFetchCard).toHaveBeenCalledTimes(asked); // voltear no pidió nada a la red

    press(screen.root.findByProps({ title: '👀 Las demás' }));
    expect(uris(screen)).toEqual(dealt); // las demás eran las mismas desde el principio
    expect(spots(screen).every((s) => s.props.flipped)).toBe(true);
  });

  it('guarda el marcador, alterna quién empieza, y sigue ahí al volver a entrar', async () => {
    const screen = await open();
    const dealt = uris(screen);
    const best = dealt.indexOf([...dealt].sort((a, b) => damageOf(b) - damageOf(a))[0]);
    await playRound(screen, best === 0 ? 1 : 0, best); // gana Brock, que va segundo
    expect(text(screen)).toContain('¡Gana Brock!');
    press(screen.root.findByProps({ title: 'Otra ronda' }));
    await wait(0);
    expect(text(screen)).toContain('¡Brock, escoge una carta!'); // ahora empieza él
    act(() => screen.unmount());

    const again = await open();
    expect(JSON.parse((await AsyncStorage.getItem('pokev.battle.score'))!)).toEqual({ DAD: 0, KID: 1, starts: 'KID' });
    expect(text(again)).toContain('👑 Brock1');
    expect(text(again)).toContain('¡Brock, escoge una carta!');
  });

  it('reiniciar el marcador pide confirmación', async () => {
    await AsyncStorage.setItem('pokev.battle.score', '{"DAD":4,"KID":2,"starts":"DAD"}');
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const screen = await open();
    expect(text(screen)).toContain('👑 Ash4');

    press(screen.root.findAllByProps({ accessibilityLabel: 'Reiniciar marcador' })[0]);
    expect(text(screen)).toContain('👑 Ash4'); // todavía no borra nada
    act(() => alert.mock.calls[0][2]!.find((b) => b.text === 'Reiniciar')!.onPress!());
    expect(text(screen)).not.toContain('👑');
    expect(JSON.parse((await AsyncStorage.getItem('pokev.battle.score'))!)).toMatchObject({ DAD: 0, KID: 0 });
  });

  it('si TCGdex nunca contesta, a los 3 segundos se juega igual', async () => {
    mockFetchCard.mockImplementation(() => new Promise(() => {}));
    const screen = await open();
    expect(text(screen)).toContain('Repartiendo');
    await wait(3000);
    layout(screen);
    expect(spots(screen)).toHaveLength(6);
    await playRound(screen, 0, 1);
    expect(text(screen)).toContain('Empate');
    expect(screen.root.findByProps({ title: 'Otra ronda' }).props.disabled).toBe(false);
  });
});

describe('¿Quién es ese Pokémon?', () => {
  it('responder bien suma a la racha y deja seguir', async () => {
    mockPokemon = [mon(1, 'uno'), mon(2, 'dos'), mon(3, 'tres')];
    const screen = await render(<WhoGameScreen />);
    act(() => screen.root.findByProps({ title: '🔊 Pista: escucha su grito' }).props.onPress());
    const cry = play.mock.calls.map(([uri]) => uri).find((uri) => uri.includes('cries'))!;
    const answer = mockPokemon[Number(cry.match(/(\d+)\.ogg/)![1]) - 1].name;

    press(screen.root.findAll((n) => n.props.children === answer)[0]);
    expect(text(screen)).toContain(`¡Es ${answer}!`);
    expect(text(screen)).toContain('🔥 1');
    press(screen.root.findByProps({ title: 'Siguiente' }));
    expect(text(screen)).toContain('¿Quién es ese Pokémon?');
  });
});

describe('¿Cuál vale más?', () => {
  it('no enseña precios hasta escoger; acertar guarda la racha', async () => {
    mockCards = [5, 9].map((marketPrice) => ({
      id: `v${marketPrice}`,
      name: `carta${marketPrice}`,
      imageUrl: mockCardUri(`v${marketPrice}`),
      pokemon: null,
      marketPrice,
      marketPriceCurrency: 'USD',
    }));
    const screen = await render(<ValueGameScreen />);
    expect(text(screen)).not.toContain('$');
    expect(screen.root.findByProps({ title: 'Otra ronda' }).props.disabled).toBe(true);

    press(screen.root.findAll((n) => n.props.children === 'carta9')[0]);
    expect(text(screen)).toContain('👑 $9.00');
    expect(await AsyncStorage.getItem('pokev.record.value-streak')).toBe('1');
    expect(screen.root.findByProps({ title: 'Otra ronda' }).props.disabled).toBe(false);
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
