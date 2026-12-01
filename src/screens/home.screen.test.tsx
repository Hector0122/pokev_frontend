/** Inicio: el valor del álbum sale del precio guardado en cada carta — sin pedir nada a TCGdex. */
import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import HomeScreen from './HomeScreen';
import type { Card } from '../api/types';

const mockCards = [
  { id: 'a', quantity: 2, marketPrice: 1.5, marketPriceCurrency: 'USD' as const, marketPriceAt: '2026-12-01T10:00:00Z' },
  { id: 'b', quantity: 1, marketPrice: 10, marketPriceCurrency: 'USD' as const, marketPriceAt: '2026-12-01T10:00:00Z' },
  { id: 'c', quantity: 1, marketPrice: 50, marketPriceCurrency: 'EUR' as const, marketPriceAt: '2026-12-01T10:00:00Z' },
].map((c) => ({ pokemon: null, name: 'Carta', imageUrl: null, favoritedBy: [], setName: 'Base', cardNumber: '1', ...c }));
let mockData: Partial<Card>[] = mockCards as Partial<Card>[];

jest.mock('../hooks/queries/useCards', () => ({
  useCards: () => ({ data: mockData, isLoading: false }),
  useCardStats: () => ({ data: { totalCards: 4, discoveredPokemonCount: 0, favoriteCardCount: 0, nextMilestone: null } }),
}));
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: jest.fn() }),
}));
jest.mock('react-native-safe-area-context', () => {
  const { View } = require('react-native');
  return { SafeAreaView: View };
});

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

async function render() {
  let renderer!: ReactTestRenderer.ReactTestRenderer;
  await act(async () => {
    renderer = ReactTestRenderer.create(<HomeScreen />);
  });
  return renderer;
}

it('suma el valor con los precios guardados y no pide nada a TCGdex', async () => {
  const fetchSpy = jest.spyOn(globalThis, 'fetch');
  mockData = mockCards as Partial<Card>[];
  const screen = await render();
  expect(text(screen)).toContain('$13.00'); // 1.5×2 + 10; los EUR no se suman
  expect(text(screen)).not.toContain('Preguntando precios');
  expect(fetchSpy).not.toHaveBeenCalled();
  fetchSpy.mockRestore();
});

it('avisa mientras el backend todavía no consultó algún precio', async () => {
  mockData = [...mockCards, { ...mockCards[0], id: 'd', marketPrice: null, marketPriceCurrency: null, marketPriceAt: null }];
  const screen = await render();
  expect(text(screen)).toContain('Preguntando precios');
});
