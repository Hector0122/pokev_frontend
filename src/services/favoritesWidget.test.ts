import AsyncStorage from '@react-native-async-storage/async-storage';
import { requestWidgetUpdate } from 'react-native-android-widget';
import {
  cacheImage,
  pruneImageCache,
  readCachedImage,
  syncFavoritesWidget,
} from './favoritesWidget';
import { cardLarge } from './cardDisplay';
import type { Card } from '../api/types';

jest.mock('react-native-android-widget', () => ({
  requestWidgetUpdate: jest.fn(() => Promise.resolve()),
  FlexWidget: 'FlexWidget',
  ImageWidget: 'ImageWidget',
  OverlapWidget: 'OverlapWidget',
}));

const TCG = 'https://assets.tcgdex.net/es/sv/sv01/5';
const card = (id: string, imageUrl: string, favorite = true) =>
  ({
    id,
    imageUrl,
    pokemon: null,
    name: id,
    favoritedBy: favorite ? [{ cardId: id, trainerId: 't1' }] : [],
  }) as unknown as Card;

beforeEach(async () => {
  await AsyncStorage.clear();
  (requestWidgetUpdate as jest.Mock).mockClear();
});

describe('fotos del widget', () => {
  it('usa high.webp de TCGdex (misma resolución, mucho más liviana)', () => {
    expect(cardLarge({ imageUrl: `${TCG}/high.png`, pokemon: null })).toBe(`${TCG}/high.webp`);
    expect(cardLarge({ imageUrl: 'https://r2.example/scan.jpg', pokemon: null })).toBe('https://r2.example/scan.jpg');
    expect(cardLarge({ imageUrl: null, pokemon: null })).toBeNull();
  });

  it('una foto escaneada grande se guarda en pedazos que Android sí puede leer (<2 MB cada uno)', async () => {
    const big = 'data:image/jpeg;base64,' + 'A'.repeat(2_500_000);
    await cacheImage('https://r2/scan.jpg', big);

    const keys = await AsyncStorage.getAllKeys();
    const values = await AsyncStorage.getMany(keys);
    expect(Object.values(values).every((v) => (v ?? '').length <= 1_000_000)).toBe(true);
    expect(await readCachedImage('https://r2/scan.jpg')).toBe(big);
  });

  it('si falta un pedazo no devuelve una foto rota', async () => {
    await cacheImage('https://r2/scan.jpg', 'x'.repeat(2_100_000));
    await AsyncStorage.removeItem('favorite_widget_image_cache_v2:https://r2/scan.jpg#1');
    expect(await readCachedImage('https://r2/scan.jpg')).toBeNull();
  });

  it('no guarda fotos gigantes (se muestran desde la URL)', async () => {
    await cacheImage('https://r2/huge.jpg', 'x'.repeat(8_000_001));
    expect(await AsyncStorage.getAllKeys()).toEqual([]);
  });

  it('borra las fotos de cartas que ya no son favoritas y las del formato viejo', async () => {
    await cacheImage('https://keep.png', 'keep');
    await cacheImage('https://gone.png', 'gone');
    await AsyncStorage.setItem('favorite_widget_image_cache_v1:https://keep.png', 'viejo y enorme');
    await AsyncStorage.setItem('otra_cosa', 'no se toca');

    await pruneImageCache(['https://keep.png']);

    expect(await readCachedImage('https://keep.png')).toBe('keep');
    expect(await readCachedImage('https://gone.png')).toBeNull();
    expect((await AsyncStorage.getAllKeys()).sort()).toEqual([
      'favorite_widget_image_cache_v2:https://keep.png#0',
      'favorite_widget_image_cache_v2:https://keep.png#n',
      'otra_cosa',
    ]);
  });
});

describe('syncFavoritesWidget', () => {
  it('solo redibuja el widget cuando cambian las favoritas, y limpia fotos de las que dejaron de serlo', async () => {
    const pika = card('pika', `${TCG}/high.png`);
    const scan = card('scan', 'https://r2/scan.jpg');
    await syncFavoritesWidget([pika, scan, card('nofav', 'https://r2/x.jpg', false)]);
    expect(requestWidgetUpdate).toHaveBeenCalledTimes(1);

    await syncFavoritesWidget([pika, scan]); // la colección se re-pidió, mismas favoritas
    expect(requestWidgetUpdate).toHaveBeenCalledTimes(1);

    await cacheImage('https://r2/scan.jpg', 'foto');
    await syncFavoritesWidget([pika, { ...scan, favoritedBy: [] } as Card]); // desmarcó la escaneada
    expect(requestWidgetUpdate).toHaveBeenCalledTimes(2);
    expect(await readCachedImage('https://r2/scan.jpg')).toBeNull();

    const saved = JSON.parse((await AsyncStorage.getItem('favorite_cards_widget_cache_v1'))!);
    expect(saved).toEqual([{ id: 'pika', pokemonName: 'pika', imageUrl: `${TCG}/high.webp` }]);
  });
});
