import { useCallback, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { NEW_BATTLE_SCORE, parseBattleScore, type BattleScore } from '../services/games';

const KEY = 'pokev.battle.score';

/** Marcador de la Batalla guardado en el teléfono (sobrevive a cerrar la app). Null mientras se lee. */
export function useBattleScore() {
  const [score, setScore] = useState<BattleScore | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => setScore(parseBattleScore(raw)))
      .catch(() => setScore(NEW_BATTLE_SCORE));
  }, []);

  const save = useCallback((next: BattleScore) => {
    setScore(next);
    AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
  }, []);

  return { score, save };
}
