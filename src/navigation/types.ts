import type { CompositeNavigationProp, NavigatorScreenParams } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

// Pokédex/Favoritos/Logros dejaron de ser tabs propias — redundantes con
// Colección (ver conversación): el Pokémon (evoluciones, etc.) se ve
// tocando una carta en Colección → CardDetail → PokemonDetail, y favoritas
// se ve con el ❤️ en la miniatura de cada carta. Pokedex/AchievementsScreen
// siguen en src/screens/ por si se reactivan, pero ya no están en la
// navegación. FavoritesScreen (Favoritas §11 + Cartas especiales §12) sí
// volvió — como pantalla del stack, no como tab, alcanzable desde un botón
// en el header de Colección (ver `Special` abajo).
export type MainTabParamList = {
  Inicio: undefined;
  Coleccion: undefined;
  Buscador: undefined;
  Jugar: undefined;
};

export type RootStackParamList = {
  Main: NavigatorScreenParams<MainTabParamList>;
  CardDetail: { cardId: string };
  PokemonDetail: { pokemonId: number };
  /** Favoritas (§11) + Cartas especiales (§12) — `FavoritesScreen`, ver nota arriba. */
  Special: undefined;
  /**
   * Params opcionales: llegar desde el Buscador (§7, "agregar esta carta")
   * precarga el paso de datos con lo que ya sabemos del catálogo TCGdex, en
   * vez de que el usuario lo tipee de nuevo.
   */
  AddCard:
    | {
        prefillPokemonName?: string;
        /** Pokédex nacional (de TCGdex): si viene, la especie se elige sola sin buscar por nombre. */
        prefillPokemonId?: number;
        prefillSetName?: string;
        prefillCardNumber?: string;
        prefillImageUrl?: string;
        /** Nombre impreso en la carta ("Investigación de Profesores"). */
        prefillCardName?: string;
        /** "Pokémon" | "Entrenador" | "Energía" — si no es Pokémon se salta elegir especie. */
        prefillCategory?: string;
        prefillTcgdexId?: string;
        prefillRarity?: string;
      }
    | undefined;
  EditCard: { cardId: string };
  /** "¡Abrir carta!" tras guardar una — se cierra sola y vuelve a la pantalla de origen. */
  CardReveal: { cardId: string; headline: string };
  /** Minijuegos (se llega desde la tab Jugar). */
  GameValue: undefined;
  GameWho: undefined;
  GameBattle: undefined;
  GameMemory: undefined;
  GamePuzzle: undefined;
  GameCatch: undefined;
  /** Expansiones: todas, y una en detalle con sus cartas. */
  Sets: undefined;
  SetDetail: { setId: string; setName: string };
};

/**
 * Navegación desde una pantalla-tab hacia rutas del stack raíz (CardDetail,
 * PokemonDetail, AddCard, EditCard) — todas alcanzables desde cualquier tab
 * (§4, §8, §9).
 */
export type MainTabNavigationProp<T extends keyof MainTabParamList> = CompositeNavigationProp<
  BottomTabNavigationProp<MainTabParamList, T>,
  NativeStackNavigationProp<RootStackParamList>
>;
