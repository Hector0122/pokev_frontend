import { NativeModules } from 'react-native';

/** Módulo nativo propio (android/.../sound/SoundModule.kt). En iOS no existe → silencio. */
const native = NativeModules.PokevSound as { play(uri: string, volume: number): void } | undefined;

export type Sfx = 'tap' | 'flip' | 'correct' | 'wrong' | 'match' | 'win' | 'pop' | 'go';

/** Efecto 8-bit de res/raw (generados con scripts/gen_sounds.py). */
export function playSfx(name: Sfx) {
  native?.play(`raw:sfx_${name}`, 0.7);
}

/** Grito oficial del Pokémon (repo de PokeAPI; `id` = número de Pokédex). */
export function cryUrl(pokemonId: number) {
  return `https://raw.githubusercontent.com/PokeAPI/cries/main/cries/pokemon/latest/${pokemonId}.ogg`;
}

export function playCry(pokemonId: number) {
  native?.play(cryUrl(pokemonId), 0.5);
}
