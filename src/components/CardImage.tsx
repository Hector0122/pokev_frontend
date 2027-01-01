import React, { useState } from 'react';
import { Image, StyleSheet, Text, View, type ImageStyle, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '../theme/ThemeContext';

interface Props {
  uri: string;
  style?: StyleProp<ImageStyle>;
  resizeMode?: 'contain' | 'cover';
  /** Miniatura: el respaldo lleva solo el ícono, el texto no cabe. */
  small?: boolean;
  onFail?: () => void;
}

/** Foto de una carta: si no se puede cargar (sin internet, TCGdex caído) lo dice en lugar de dejar un hueco. */
export default function CardImage({ uri, style, resizeMode = 'contain', small, onFail }: Props) {
  const { colors, spacing, type } = useTheme();
  // Se guarda cuál falló, no un sí/no: al cambiar de carta se vuelve a intentar sola.
  const [failedUri, setFailedUri] = useState<string | null>(null);

  if (failedUri === uri) {
    return (
      <View
        accessible
        accessibilityLabel="No se pudo cargar la foto"
        style={[style as StyleProp<ViewStyle>, styles.fallback, { backgroundColor: colors.surfaceAlt, gap: spacing.xs }]}
      >
        <Text style={small ? styles.iconSmall : styles.icon}>🎴</Text>
        {small ? null : (
          <Text style={[styles.text, { ...type.bodySm, color: colors.textSecondary, paddingHorizontal: spacing.xs }]}>
            No se pudo cargar la foto
          </Text>
        )}
      </View>
    );
  }
  return (
    <Image
      source={{ uri }}
      style={style}
      resizeMode={resizeMode}
      // Las miniaturas se decodifican a su tamaño: menos memoria en las listas.
      resizeMethod={small ? 'resize' : 'auto'}
      onError={() => {
        setFailedUri(uri);
        onFail?.();
      }}
    />
  );
}

const styles = StyleSheet.create({
  fallback: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  icon: { fontSize: 40 },
  iconSmall: { fontSize: 24 },
  text: { textAlign: 'center' },
});
