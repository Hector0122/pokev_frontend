import { useSyncExternalStore } from 'react';
import { NativeModules } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

/** Módulo nativo propio (android/.../sound/SoundModule.kt). En iOS no existe → silencio. Se lee al usarlo (los tests lo espían). */
const native = () =>
  NativeModules.PokevSound as { play(uri: string, volume: number): void; preload?(names: string[]): void } | undefined;

export type Sfx = 'tap' | 'flip' | 'correct' | 'wrong' | 'match' | 'win' | 'pop' | 'go';
const ALL_SFX: Sfx[] = ['tap', 'flip', 'correct', 'wrong', 'match', 'win', 'pop', 'go'];
const MUTED_KEY = 'pokev.sound.muted';

// Se cargan al abrir la app: así el primer "pop" de ¡Atrápalo! no llega tarde.
native()?.preload?.(ALL_SFX.map((name) => `sfx_${name}`));

let muted = false;
const listeners = new Set<() => void>();
function applyMuted(value: boolean) {
  muted = value;
  listeners.forEach((listener) => listener());
}
AsyncStorage.getItem(MUTED_KEY)
  .then((raw) => applyMuted(raw === '1'))
  .catch(() => {});

export function setMuted(value: boolean) {
  applyMuted(value);
  AsyncStorage.setItem(MUTED_KEY, value ? '1' : '0').catch(() => {});
}

/** Para el botón 🔊/🔇: se re-renderiza al cambiar. */
export function useMuted(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => muted,
  );
}

/** Efecto 8-bit de res/raw (generados con scripts/gen_sounds.py). */
export function playSfx(name: Sfx) {
  if (!muted) native()?.play(`raw:sfx_${name}`, 0.7);
}

/** Grito oficial del Pokémon (repo de PokeAPI; `id` = número de Pokédex). */
export function cryUrl(pokemonId: number) {
  return `https://raw.githubusercontent.com/PokeAPI/cries/main/cries/pokemon/latest/${pokemonId}.ogg`;
}

export function playCry(pokemonId: number) {
  if (!muted) native()?.play(cryUrl(pokemonId), 0.5);
}
