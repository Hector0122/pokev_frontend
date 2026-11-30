import {
  battleWinner,
  buildMemoryDeck,
  buildWhoRound,
  catchPoints,
  pickHole,
  popDuration,
  isNewRecord,
  isPuzzleSolved,
  pickValuePair,
  scramblePuzzle,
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
