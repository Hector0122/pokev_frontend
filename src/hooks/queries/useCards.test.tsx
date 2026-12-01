import React from 'react';
import { Text } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { pendingPricesInterval, useCard } from './useCards';
import { queryKeys } from './queryKeys';
import { fetchCard } from '../../api/cards';
import type { Card } from '../../api/types';

jest.mock('../../api/cards', () => ({ ...jest.requireActual('../../api/cards'), fetchCard: jest.fn() }));

function Probe({ id }: { id: string }) {
  const query = useCard(id);
  return <Text>{query.isLoading ? 'cargando' : query.data?.setName ?? 'nada'}</Text>;
}

it('abrir una carta que ya está en la colección la muestra al instante y luego trae el detalle', async () => {
  let resolveDetail!: (card: unknown) => void;
  (fetchCard as jest.Mock).mockReturnValue(new Promise((resolve) => (resolveDetail = resolve)));
  const client = new QueryClient();
  client.setQueryData(queryKeys.cards, [{ id: 'c1', setName: 'Celebraciones' }]);

  let screen!: ReactTestRenderer.ReactTestRenderer;
  await act(async () => {
    screen = ReactTestRenderer.create(
      <QueryClientProvider client={client}>
        <Probe id="c1" />
      </QueryClientProvider>,
    );
  });
  expect(screen.root.findByType(Text).props.children).toBe('Celebraciones'); // sin spinner
  expect(fetchCard).toHaveBeenCalledWith('c1'); // pero igual pide el detalle completo

  const shown = () => screen.root.findByType(Text).props.children;
  await act(async () => resolveDetail({ id: 'c1', setName: 'Celebraciones (detalle)' }));
  // TanStack Query avisa con setTimeout: se espera a que llegue (con tope, para no colgarse).
  for (let i = 0; i < 50 && shown() !== 'Celebraciones (detalle)'; i++) {
    await act(() => new Promise<void>((resolve) => setTimeout(resolve, 10)));
  }
  expect(shown()).toBe('Celebraciones (detalle)');

  act(() => screen.unmount());
  client.clear(); // sin esto el timer de limpieza de la caché deja a Jest colgado
});

describe('pendingPricesInterval', () => {
  const card = (marketPriceAt: string | null | undefined) => ({ marketPriceAt }) as Card;

  it('vuelve a preguntar solo mientras haya precios sin consultar, y con tope', () => {
    expect(pendingPricesInterval([card('2026-12-01'), card(null)], 1)).toBe(5000);
    expect(pendingPricesInterval([card(null)], 20)).toBe(false); // tope: TCGdex caído
    expect(pendingPricesInterval([card('2026-12-01')], 1)).toBe(false);
    expect(pendingPricesInterval([card(undefined)], 1)).toBe(false); // backend viejo: no sondear
    expect(pendingPricesInterval(undefined, 0)).toBe(false);
  });
});
