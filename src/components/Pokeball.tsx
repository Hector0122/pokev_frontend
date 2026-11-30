import React from 'react';
import { StyleSheet, View } from 'react-native';

const RED = '#EE1C25';
const DARK = '#1B1B2F';
const WHITE = '#FFFFFF';

/** Pokébola hecha con Views (sin assets): mitad roja, mitad blanca, banda y botón. */
export default function Pokeball({ size }: { size: number }) {
  const band = Math.max(2, size * 0.08);
  const button = size * 0.32;
  return (
    <View style={[styles.ball, { width: size, height: size, borderRadius: size / 2, borderWidth: band * 0.8 }]}>
      <View style={[styles.top, { height: size / 2 }]} />
      <View style={[styles.band, { height: band, marginTop: -band / 2 }]} />
      <View
        style={[
          styles.button,
          {
            width: button,
            height: button,
            borderRadius: button / 2,
            borderWidth: band,
            top: (size - button) / 2 - band * 0.8,
            left: (size - button) / 2 - band * 0.8,
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  ball: { overflow: 'hidden', backgroundColor: WHITE, borderColor: DARK },
  top: { backgroundColor: RED },
  band: { backgroundColor: DARK },
  button: { position: 'absolute', backgroundColor: WHITE, borderColor: DARK },
});
