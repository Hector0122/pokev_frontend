import { useCallback, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { isNewRecord } from '../services/games';

/** Récord de un minijuego guardado en el teléfono (sobrevive a cerrar la app). */
export function useRecord(key: string, better: 'high' | 'low' = 'high') {
  const storageKey = `pokev.record.${key}`;
  const [best, setBest] = useState<number | null>(null);

  useEffect(() => {
    let alive = true;
    setBest(null);
    AsyncStorage.getItem(storageKey)
      .then((raw) => {
        if (alive && raw !== null && !Number.isNaN(Number(raw))) setBest(Number(raw));
      })
      .catch(() => {}); // sin récord guardado no pasa nada
    return () => {
      alive = false;
    };
  }, [storageKey]);

  /** Registra un resultado; devuelve true si es récord nuevo (y lo guarda). */
  const submit = useCallback(
    (value: number) => {
      if (!isNewRecord(best, value, better)) return false;
      setBest(value);
      AsyncStorage.setItem(storageKey, String(value)).catch(() => {});
      return true;
    },
    [best, better, storageKey],
  );

  return { best, submit };
}
