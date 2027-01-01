import React, { useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeContext';
import * as tokens from '../theme/tokens';
import ScreenHeader from './ScreenHeader';

interface Props {
  title: string;
  /** A la derecha del título: marcador, tiempo, racha. */
  right?: React.ReactNode;
  /** Arriba del tablero (en horizontal, en el panel de la izquierda). */
  top?: React.ReactNode;
  /** Abajo del tablero (en horizontal, también en el panel). */
  bottom?: React.ReactNode;
  /** Encima de todo: confeti. */
  overlay?: React.ReactNode;
  /** El tablero. Como función recibe cuánto espacio libre hay, ya sin encabezado, notch ni barra de navegación. */
  children: React.ReactNode | ((area: { width: number; height: number }) => React.ReactNode);
}

/**
 * Pantalla de un juego: el tablero ocupa TODO lo que dejan el encabezado y los
 * controles, medido de verdad en vez de tamaños fijos. Al girar solo cambia la
 * dirección de los mismos elementos, así el tablero no se vuelve a montar.
 */
export default function GameLayout({ title, right, top, bottom, overlay, children }: Props) {
  const { colors, type } = useTheme();
  const { width, height } = useWindowDimensions();
  const landscape = width > height;
  const [area, setArea] = useState<{ width: number; height: number } | null>(null);

  return (
    <SafeAreaView style={[styles.fill, { backgroundColor: colors.background }]}>
      <View style={[styles.fill, landscape ? styles.row : null]}>
        <View style={landscape ? styles.panel : null}>
          <ScreenHeader title={landscape ? '' : title} right={right} />
          {landscape ? <Text style={[styles.controls, { ...type.h2, color: colors.text }]}>{title}</Text> : null}
          {top ? <View style={styles.controls}>{top}</View> : null}
          {landscape && bottom ? <View style={styles.controls}>{bottom}</View> : null}
        </View>
        <View style={[styles.fill, styles.board, landscape ? styles.boardLandscape : null]}>
          <View style={[styles.fill, styles.center]} onLayout={({ nativeEvent: { layout } }) => setArea({ width: layout.width, height: layout.height })}>
            {typeof children === 'function' ? area && children(area) : children}
          </View>
        </View>
        {!landscape && bottom ? <View style={styles.controls}>{bottom}</View> : null}
      </View>
      {overlay}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  row: { flexDirection: 'row' },
  panel: { width: 220 },
  controls: { paddingHorizontal: tokens.spacing.md, paddingBottom: tokens.spacing.sm },
  board: { paddingHorizontal: tokens.spacing.sm, paddingBottom: tokens.spacing.sm },
  boardLandscape: { paddingTop: tokens.spacing.sm },
  center: { alignItems: 'center', justifyContent: 'center' },
});
