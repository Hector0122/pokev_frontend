import { useWindowDimensions } from 'react-native';
import { useTheme } from '../theme/ThemeContext';

/**
 * Ancho de cada casilla en una cuadrícula de `columns` (margen `lg`, separación `sm`).
 * Fijo y no `flex: 1`: con flex, la última fila incompleta se estira a todo el ancho.
 */
export function useTileWidth(columns: number): number {
  const { width } = useWindowDimensions();
  const { spacing } = useTheme();
  return (width - spacing.lg * 2 - spacing.sm * (columns - 1)) / columns;
}
