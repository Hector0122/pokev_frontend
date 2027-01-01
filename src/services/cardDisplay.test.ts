import { cardLarge, cardThumb, filterCollection } from './cardDisplay';
import type { Card } from '../api/types';

const card = (overrides: Partial<Card>) =>
  ({
    pokemon: null,
    name: null,
    setName: '',
    cardNumber: '',
    rarity: null,
    cardType: null,
    ...overrides,
  } as Card);

describe('filterCollection', () => {
  const pikachu = card({ pokemon: { name: 'Pikachu' } as Card['pokemon'], setName: 'Celebraciones', cardNumber: '25' });
  const energia = card({ name: 'Energía Agua', setName: 'Escarlata y Púrpura', cardNumber: '3' });
  const cards = [pikachu, energia];

  it('sin búsqueda devuelve todo', () => {
    expect(filterCollection(cards, '  ')).toEqual(cards);
  });

  it('ignora acentos y mayúsculas', () => {
    expect(filterCollection(cards, 'ENERGIA')).toEqual([energia]);
    expect(filterCollection(cards, 'purpura')).toEqual([energia]);
  });

  it('cada palabra puede matchear un campo distinto', () => {
    expect(filterCollection(cards, 'pika 25')).toEqual([pikachu]);
    expect(filterCollection(cards, 'pika 3')).toEqual([]);
  });
});

describe('cardLarge', () => {
  it('pide el high.webp de TCGdex (el high.png guardado da 502 en muchas cartas) y deja igual las demás', () => {
    const base = 'https://assets.tcgdex.net/es/sv/sv03.5/189';
    expect(cardLarge({ imageUrl: `${base}/high.png`, pokemon: null })).toBe(`${base}/high.webp`);
    expect(cardLarge({ imageUrl: 'https://r2.example/foto.png', pokemon: null })).toBe('https://r2.example/foto.png');
    expect(cardLarge({ imageUrl: null, pokemon: null })).toBeNull();
  });
});

describe('cardThumb', () => {
  it('usa la versión chica de TCGdex y deja igual las demás imágenes', () => {
    const base = 'https://assets.tcgdex.net/es/swsh/swsh3/136';
    expect(cardThumb({ imageUrl: `${base}/high.png`, pokemon: null })).toBe(`${base}/low.webp`);
    expect(cardThumb({ imageUrl: 'https://r2.example/foto-escaneada.jpg', pokemon: null })).toBe(
      'https://r2.example/foto-escaneada.jpg',
    );
    expect(cardThumb({ imageUrl: null, pokemon: { spriteUrl: 'https://sprite.png' } as Card['pokemon'] })).toBe(
      'https://sprite.png',
    );
    expect(cardThumb({ imageUrl: null, pokemon: null })).toBeNull();
  });
});
