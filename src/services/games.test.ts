import {
  battleWinner,
  buildMemoryDeck,
  buildWhoRound,
  CATCH_HOLES,
  catchGrid,
  catchPoints,
  dealBattle,
  fitGrid,
  fitPair,
  NEW_BATTLE_SCORE,
  parseBattleScore,
  pickHole,
  popDuration,
  isNewRecord,
  isPuzzleSolved,
  pickValuePair,
  scramblePuzzle,
  scoreRound,
  shuffle,
  swapPieces,
} from './games';
import { strongestAttack } from './tcgdex';
import { ownedMatcher } from './cardDisplay';
import { ownedCountBySet } from '../screens/SetsScreen';
import type { Card } from '../api/types';

// Generador determinista para que los tests no dependan del azar.
function seeded(seed = 1) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

describe('shuffle', () => {
  it('mantiene los mismos elementos', () => {
    expect(shuffle([1, 2, 3, 4, 5], seeded()).sort()).toEqual([1, 2, 3, 4, 5]);
  });
});

describe('pickValuePair', () => {
  it('nunca elige dos cartas con el mismo precio', () => {
    const pair = pickValuePair([{ amount: 1 }, { amount: 1 }, { amount: 5 }], seeded());
    expect(pair).not.toBeNull();
    expect(pair![0].amount).not.toBe(pair![1].amount);
  });

  it('null si todas valen lo mismo o hay menos de 2', () => {
    expect(pickValuePair([{ amount: 2 }, { amount: 2 }])).toBeNull();
    expect(pickValuePair([{ amount: 2 }])).toBeNull();
  });
});

describe('buildWhoRound', () => {
  const mons = [{ id: 1 }, { id: 4 }, { id: 7 }, { id: 25 }];

  it('3 opciones distintas que incluyen la respuesta', () => {
    const round = buildWhoRound(mons, seeded())!;
    expect(round.options).toHaveLength(3);
    expect(new Set(round.options.map((o) => o.id)).size).toBe(3);
    expect(round.options).toContainEqual(round.answer);
  });

  it('no repite la respuesta anterior', () => {
    for (let s = 1; s < 20; s++) {
      expect(buildWhoRound(mons, seeded(s), 25)!.answer.id).not.toBe(25);
    }
  });

  it('null con menos de 3 Pokémon', () => {
    expect(buildWhoRound(mons.slice(0, 2))).toBeNull();
  });
});

describe('battleWinner', () => {
  it('gana el ataque más fuerte, desempata el HP', () => {
    expect(battleWinner({ damage: 120, hp: 60 }, { damage: 30, hp: 300 })).toBe('a');
    expect(battleWinner({ damage: 50, hp: 60 }, { damage: 50, hp: 90 })).toBe('b');
    expect(battleWinner({ damage: 50, hp: 90 }, { damage: 50, hp: 90 })).toBe('tie');
  });
});

describe('strongestAttack', () => {
  it('entiende daño numérico y con modificador', () => {
    expect(
      strongestAttack([
        { name: 'Placaje', damage: 30 },
        { name: 'Rayo', damage: '120+' },
        { name: 'Gruñido' },
      ]),
    ).toEqual({ name: 'Rayo', damage: 120 });
    expect(strongestAttack(undefined)).toBeNull();
  });
});

describe('ownedMatcher', () => {
  const cards = [
    { tcgdexId: 'sv01-005', pokemon: null, name: 'Investigación de Profesores', cardNumber: '189' },
    { tcgdexId: null, pokemon: { name: 'Pikachu' }, name: null, cardNumber: '25' },
  ] as unknown as Card[];
  const isOwned = ownedMatcher(cards);

  it('reconoce por tcgdexId y por nombre + número', () => {
    expect(isOwned({ id: 'sv01-005', name: 'Otra', localId: '005' })).toBe(true);
    expect(isOwned({ id: 'xy-25', name: 'pikachu', localId: '25' })).toBe(true);
    expect(isOwned({ id: 'xy-26', name: 'Pikachu', localId: '26' })).toBe(false);
  });
});

describe('ownedCountBySet', () => {
  it('cuenta por tcgdexId y por nombre de expansión', () => {
    const sets = [{ id: 'sv01', name: 'Escarlata y Púrpura' }];
    const counts = ownedCountBySet(
      [
        { tcgdexId: 'sv01-005', setName: 'x' },
        { tcgdexId: null, setName: 'escarlata y púrpura' },
        { tcgdexId: null, setName: 'Inventada' },
      ],
      sets,
    );
    expect(counts.get('sv01')).toBe(2);
    expect(counts.size).toBe(1);
  });
});

describe('buildMemoryDeck', () => {
  it('cada carta aparece exactamente dos veces, sin repetir keys', () => {
    const deck = buildMemoryDeck([{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }], 3, seeded())!;
    expect(deck).toHaveLength(6);
    expect(new Set(deck.map((t) => t.key)).size).toBe(6);
    const counts = new Map<string, number>();
    deck.forEach((t) => counts.set(t.item.id, (counts.get(t.item.id) ?? 0) + 1));
    expect([...counts.values()]).toEqual([2, 2, 2]);
  });

  it('ignora duplicados y pide al menos 3 distintas', () => {
    expect(buildMemoryDeck([{ id: 1 }, { id: 1 }, { id: 2 }])).toBeNull();
    expect(buildMemoryDeck([{ id: 1 }, { id: 2 }, { id: 3 }], 6)).toHaveLength(6);
  });
});


describe('rompecabezas', () => {
  it('mezcla todas las piezas y ninguna arranca en su lugar', () => {
    for (const pieces of [6, 8]) {
      for (let seed = 1; seed < 40; seed++) {
        const order = scramblePuzzle(pieces, seeded(seed));
        expect([...order].sort()).toEqual(Array.from({ length: pieces }, (_, i) => i));
        expect(order.some((piece, pos) => piece === pos)).toBe(false);
      }
    }
  });

  it('intercambiar piezas hasta acomodarlas lo resuelve', () => {
    let order = scramblePuzzle(6, seeded(3));
    expect(isPuzzleSolved(order)).toBe(false);
    // Lo que haría el niño: llevar a cada posición la pieza que le toca.
    for (let pos = 0; pos < order.length; pos++) order = swapPieces(order, pos, order.indexOf(pos));
    expect(isPuzzleSolved(order)).toBe(true);
  });

  it('swapPieces no modifica el arreglo original', () => {
    const order = [1, 0, 2];
    expect(swapPieces(order, 0, 1)).toEqual([0, 1, 2]);
    expect(order).toEqual([1, 0, 2]);
  });
});

describe('¡Atrápalo!', () => {
  it('los Pokémon se asoman menos tiempo conforme avanza el juego', () => {
    expect(popDuration(0, 30000)).toBe(1500);
    expect(popDuration(15000, 30000)).toBe(1150);
    expect(popDuration(30000, 30000)).toBe(800);
    expect(popDuration(99999, 30000)).toBe(800);
  });

  it('pickHole nunca elige un hoyo ocupado', () => {
    for (let seed = 1; seed < 40; seed++) {
      const hole = pickHole(9, [0, 4, 8], seeded(seed))!;
      expect([0, 4, 8]).not.toContain(hole);
      expect(hole).toBeGreaterThanOrEqual(0);
      expect(hole).toBeLessThan(9);
    }
    expect(pickHole(2, [0, 1])).toBeNull();
  });

  it('un dorado vale 3 y uno normal 1', () => {
    expect(catchPoints(true)).toBe(3);
    expect(catchPoints(false)).toBe(1);
  });
});

describe('isNewRecord', () => {
  it('más es mejor: el primero cuenta solo si es mayor que 0', () => {
    expect(isNewRecord(null, 0, 'high')).toBe(false);
    expect(isNewRecord(null, 3, 'high')).toBe(true);
    expect(isNewRecord(5, 5, 'high')).toBe(false);
    expect(isNewRecord(5, 6, 'high')).toBe(true);
  });

  it('menos es mejor: el primero siempre es récord, empatar no', () => {
    expect(isNewRecord(null, 40, 'low')).toBe(true);
    expect(isNewRecord(20, 20, 'low')).toBe(false);
    expect(isNewRecord(20, 19, 'low')).toBe(true);
  });
});

it('scramblePuzzle con menos de 2 piezas no se cuelga', () => {
  expect(scramblePuzzle(1)).toEqual([0]);
});

// Área libre para el tablero (ya sin encabezado ni barras), en dp.
const AREAS = {
  'teléfono chico vertical': { width: 336, height: 480 },
  'teléfono chico horizontal': { width: 396, height: 316 },
  'teléfono alto (20:9) vertical': { width: 387, height: 740 },
  'teléfono alto (20:9) horizontal': { width: 627, height: 367 },
  'tableta vertical': { width: 776, height: 1080 },
  'tableta horizontal': { width: 1036, height: 730 },
};
const CARD = 1.4;

describe.each(Object.entries(AREAS))('acomodo en %s', (_name, area) => {
  it.each([1, 6, 10, 12])('fitGrid: %i cartas caben sin deformarse y no podrían ser más grandes', (count) => {
    const gap = 8;
    const grid = fitGrid({ count, ...area, ratio: CARD, gap });
    const used = (columns: number, w: number) => ({
      width: columns * w + gap * (columns - 1),
      height: Math.ceil(count / columns) * w * CARD + gap * (Math.ceil(count / columns) - 1),
    });
    expect(grid.columns * grid.rows).toBeGreaterThanOrEqual(count);
    expect(grid.cellHeight / grid.cellWidth).toBeCloseTo(CARD);
    expect(used(grid.columns, grid.cellWidth).width).toBeLessThanOrEqual(area.width);
    expect(used(grid.columns, grid.cellWidth).height).toBeLessThanOrEqual(area.height);
    // Con 1 dp más no cabrían, con ningún número de columnas.
    for (let columns = 1; columns <= count; columns++) {
      const bigger = used(columns, grid.cellWidth + 1);
      expect(bigger.width > area.width || bigger.height > area.height).toBe(true);
    }
  });

  it('catchGrid: 12 hoyos que cubren toda el área, 3×4 o 4×3, sin encimarse', () => {
    const grid = catchGrid(area.width, area.height);
    expect(grid.columns).toBe(area.width > area.height ? 4 : 3);
    expect(grid.cellWidth * grid.columns).toBeCloseTo(area.width);
    expect(grid.cellHeight * (CATCH_HOLES / grid.columns)).toBeCloseTo(area.height);
    expect(grid.holeWidth).toBeLessThan(grid.cellWidth);
    expect(grid.holeHeight).toBeLessThan(grid.cellHeight);
    expect(grid.holeHeight).toBeGreaterThan(48); // se puede tocar con el dedo
  });

  it('fitPair: las dos cartas y su texto caben', () => {
    const input = { ...area, ratio: CARD, gap: 8, frame: 22, textWidth: 140, textHeight: 100 };
    const { stacked, cardWidth } = fitPair(input);
    const h = cardWidth * CARD;
    expect(stacked ? cardWidth + 22 + 140 : (cardWidth + 22) * 2 + 8).toBeLessThanOrEqual(area.width);
    expect(stacked ? (h + 22) * 2 + 8 : h + 22 + 100).toBeLessThanOrEqual(area.height);
    expect(cardWidth).toBeGreaterThan(80);
  });
});

it('fitPair elige el acomodo que deja la carta más grande', () => {
  const rest = { ratio: CARD, gap: 8, frame: 22, textWidth: 140, textHeight: 100 };
  expect(fitPair({ width: 387, height: 740, ...rest }).stacked).toBe(true);
  expect(fitPair({ width: 1036, height: 730, ...rest }).stacked).toBe(false);
});

it('fitGrid sin espacio no da tamaños negativos', () => {
  expect(fitGrid({ count: 12, width: 0, height: 0, ratio: CARD, gap: 8 }).cellWidth).toBe(0);
});

describe('dealBattle', () => {
  const load = async (damage: number) => ({ damage, hp: 60 });

  it('reparte 6 y cambia las que no tienen ataque por otras que sí', async () => {
    for (let seed = 1; seed < 30; seed++) {
      const dealt = await dealBattle([0, 0, 0, 10, 20, 30, 40, 50, 60, 70, 80, 90], load, 6, seeded(seed));
      expect(dealt).toHaveLength(6);
      expect(dealt.every((f) => f.damage > 0)).toBe(true);
      expect(new Set(dealt.map((f) => f.damage)).size).toBe(6); // ninguna repetida
    }
  });

  it('con colección chica reparte menos, mínimo 2', async () => {
    expect(await dealBattle([10, 20, 30], load)).toHaveLength(3);
    expect(await dealBattle([0, 10], load)).toHaveLength(2);
  });

  it('si TCGdex no contesta juega con lo que hay y no espera otra tanda', async () => {
    const noData = jest.fn(async () => ({ damage: 0, hp: 0 }));
    expect(await dealBattle(Array.from({ length: 20 }, (_, i) => i), noData)).toHaveLength(6);
    expect(noData).toHaveBeenCalledTimes(6);
  });
});

describe('marcador de la batalla', () => {
  it('suma al ganador, el empate no suma, y siempre se alterna quién empieza', () => {
    const one = scoreRound(NEW_BATTLE_SCORE, 'KID');
    expect(one).toEqual({ DAD: 0, KID: 1, starts: 'KID' });
    expect(scoreRound(one, 'tie')).toEqual({ DAD: 0, KID: 1, starts: 'DAD' });
  });

  it('se recupera lo guardado; si falta o está dañado empieza de cero', () => {
    expect(parseBattleScore('{"DAD":3,"KID":5,"starts":"KID"}')).toEqual({ DAD: 3, KID: 5, starts: 'KID' });
    for (const bad of [null, '', 'x', 'null', '{"DAD":-1,"KID":2}', '{"DAD":"3","KID":2}']) {
      expect(parseBattleScore(bad)).toEqual(NEW_BATTLE_SCORE);
    }
  });
});
