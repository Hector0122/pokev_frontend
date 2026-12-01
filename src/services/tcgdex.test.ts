import { accentVariants, pickPrice, searchCards, storedPrice, tcgdexIdCandidates } from './tcgdex';
import { albumValue, cardOfTheDay } from '../screens/HomeScreen';
import type { Card } from '../api/types';

describe('accentVariants', () => {
  it('genera una tilde por vocal', () => {
    expect(accentVariants('energia')).toContain('energía');
    expect(accentVariants('investigacion')).toContain('investigación');
  });

  it('no inventa variantes si ya trae tildes', () => {
    expect(accentVariants('Energía')).toEqual([]);
  });
});

describe('pickPrice', () => {
  it('prefiere el precio de mercado normal de TCGplayer', () => {
    expect(
      pickPrice({
        tcgplayer: { unit: 'USD', normal: { marketPrice: 0.26 }, 'reverse-holofoil': { marketPrice: 0.4 } },
        cardmarket: { unit: 'EUR', trend: 0.14 },
      }),
    ).toEqual({ amount: 0.26, currency: 'USD' });
  });

  it('usa el holo si no hay normal', () => {
    expect(pickPrice({ tcgplayer: { unit: 'USD', holofoil: { marketPrice: 12.5 } } })).toEqual({
      amount: 12.5,
      currency: 'USD',
    });
  });

  it('cae a Cardmarket en EUR y devuelve null sin datos', () => {
    expect(pickPrice({ cardmarket: { unit: 'EUR', trend: 0, avg: 0.8 } })).toEqual({ amount: 0.8, currency: 'EUR' });
    expect(pickPrice(undefined)).toBeNull();
  });
});

describe('tcgdexIdCandidates', () => {
  const sets = [{ id: 'sv01', name: 'Escarlata y Púrpura' }];

  it('usa el tcgdexId guardado si existe', () => {
    expect(tcgdexIdCandidates({ tcgdexId: 'cel25-5', setName: 'x', cardNumber: '5' }, sets)).toEqual(['cel25-5']);
  });

  it('deriva el id del nombre de expansión, con y sin ceros', () => {
    expect(tcgdexIdCandidates({ setName: 'escarlata y púrpura ', cardNumber: '5' }, sets)).toEqual([
      'sv01-5',
      'sv01-005',
    ]);
  });

  it('no adivina si la expansión no existe', () => {
    expect(tcgdexIdCandidates({ setName: 'Inventada', cardNumber: '5' }, sets)).toEqual([]);
  });
});

describe('home', () => {
  const card = (id: string, quantity = 1) => ({ id, quantity } as Card);

  it('suma USD × cantidad y elige la más valiosa', () => {
    const cards = [card('a', 2), card('b'), card('c'), card('d')];
    const { totalUsd, top } = albumValue(cards, [
      { amount: 1.5, currency: 'USD' },
      { amount: 10, currency: 'USD' },
      { amount: 50, currency: 'EUR' },
      null,
    ]);
    expect(totalUsd).toBe(13);
    expect(top?.card.id).toBe('b');
  });

  it('carta del día estable durante el día', () => {
    const cards = ['a', 'b', 'c'];
    expect(cardOfTheDay(cards, new Date('2026-11-21T08:00:00Z'))).toBe(
      cardOfTheDay(cards, new Date('2026-11-21T20:00:00Z')),
    );
    expect(cardOfTheDay([])).toBeNull();
  });
});

describe('searchCards', () => {
  const pikachu = { id: 'base1-58', localId: '58', name: 'Pikachu' };
  const ok = (body: unknown) => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body) } as Response);
  let fetchMock: jest.Mock;

  beforeEach(() => {
    fetchMock = jest.fn();
    globalThis.fetch = fetchMock as unknown as typeof fetch;
  });

  it('le pasa la señal de cancelación al fetch', async () => {
    fetchMock.mockReturnValue(ok([pikachu]));
    const controller = new AbortController();
    await expect(searchCards({ name: 'pika' }, controller.signal)).resolves.toEqual([pikachu]);
    expect(fetchMock.mock.calls[0][1]).toEqual({ signal: controller.signal });
  });

  it('sin resultados prueba con tildes y una variante que falla no tumba la búsqueda', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.includes('name=energ%C3%ADa')) return ok([{ id: 'sv1-3', localId: '3', name: 'Energía' }]);
      if (url.includes('%C3%A9')) return Promise.reject(new Error('red caída')); // "énergia"
      return ok([]);
    });
    await expect(searchCards({ name: 'energia' })).resolves.toEqual([{ id: 'sv1-3', localId: '3', name: 'Energía' }]);
  });

  it('cancelada mientras prueba tildes: falla (no devuelve [] que pisaría la búsqueda nueva)', async () => {
    const controller = new AbortController();
    fetchMock.mockImplementation((url: string) => {
      if (!url.includes('%C3')) return ok([]); // la búsqueda sin tildes no encuentra nada
      controller.abort(); // el usuario siguió escribiendo
      return Promise.reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }));
    });
    await expect(searchCards({ name: 'energia' }, controller.signal)).rejects.toThrow('Aborted');
  });
});

describe('fetchSetsList', () => {
  const sets = [{ id: 'sv01', name: 'Escarlata y Púrpura' }];

  it('una sola descarga aunque la pidan muchas cartas a la vez, y reintenta si falló', async () => {
    await jest.isolateModulesAsync(async () => {
      const { fetchSetsList } = require('./tcgdex') as typeof import('./tcgdex');
      const fetchMock = jest
        .fn()
        .mockResolvedValueOnce({ ok: false, status: 503 })
        .mockResolvedValue({ ok: true, status: 200, json: () => Promise.resolve(sets) });
      globalThis.fetch = fetchMock as unknown as typeof fetch;

      await expect(fetchSetsList()).rejects.toThrow('503');
      const all = await Promise.all(Array.from({ length: 20 }, () => fetchSetsList()));
      expect(all.every((list) => list === all[0])).toBe(true);
      expect(fetchMock).toHaveBeenCalledTimes(2); // el fallo + una sola descarga para las 20
    });
  });
});

describe('storedPrice', () => {
  it('arma el precio guardado por el backend; sin precio o backend viejo → null', () => {
    expect(storedPrice({ marketPrice: 3.5, marketPriceCurrency: 'EUR' })).toEqual({ amount: 3.5, currency: 'EUR' });
    expect(storedPrice({ marketPrice: 0, marketPriceCurrency: 'USD' })).toEqual({ amount: 0, currency: 'USD' });
    expect(storedPrice({ marketPrice: null, marketPriceCurrency: null })).toBeNull();
    expect(storedPrice({})).toBeNull(); // backend sin la migración todavía
  });
});
