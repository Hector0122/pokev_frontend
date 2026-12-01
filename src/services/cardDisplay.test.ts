import { filterCollection } from './cardDisplay';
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
