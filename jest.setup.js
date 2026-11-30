/* eslint-env jest */
// react-native-reanimated 4.x + react-native-worklets (usados por el Button
// compartido de arcd_kit) necesitan un runtime JSI real que no existe en
// Jest — ni la variante ".native" ni el mock oficial de la librería
// (react-native-reanimated/mock) funcionan en esta combinación de
// versiones (reanimated 4.6 / worklets 0.12): ambas rutas terminan
// intentando crear un "shareable value" nativo y revientan. Se mockea acá
// directamente con lo mínimo que usa Button.tsx (Animated.createAnimatedComponent,
// useSharedValue, useAnimatedStyle, withSpring) — sin esto, cualquier árbol
// de componentes que renderice Button falla en test.
jest.mock('react-native-reanimated', () => {
  const { View, Text, Image } = require('react-native');
  // Animaciones de entrada (FadeInDown.delay(…), ZoomIn, …): encadenables y sin efecto.
  const entering = { delay: () => entering, springify: () => entering, duration: () => entering, damping: () => entering };
  return {
    __esModule: true,
    default: {
      createAnimatedComponent: (Component) => Component,
      View,
      Text,
      Image,
    },
    FadeInDown: entering,
    ZoomIn: entering,
    BounceIn: entering,
    LinearTransition: entering,
    SlideInDown: entering,
    SlideOutDown: entering,
    FadeOutUp: entering,
    useSharedValue: (initial) => ({ value: initial }),
    useAnimatedStyle: (factory) => factory(),
    withSpring: (toValue) => toValue,
    withTiming: (toValue) => toValue,
    withDelay: (_delay, value) => value,
    withRepeat: (value) => value,
    interpolate: () => 0,
    Easing: { bezier: () => (t) => t, linear: (t) => t, out: () => (t) => t, quad: (t) => t, cubic: (t) => t },
  };
});

// react-native-document-scanner-plugin (ver src/services/scan.ts) es un
// TurboModule — a diferencia de los módulos "legacy" (NativeModules.X, que
// simplemente devuelven undefined si no existen), TurboModuleRegistry.getEnforcing
// tira un invariant duro en Jest porque no hay runtime nativo. No lo usa
// ningún test hoy, solo hace falta que el módulo cargue sin explotar.
jest.mock('react-native-document-scanner-plugin', () => ({
  __esModule: true,
  default: { scanDocument: jest.fn() },
  ResponseType: { Base64: 'base64', ImageFilePath: 'imageFilePath' },
  ScanDocumentResponseStatus: { Success: 'success', Cancel: 'cancel' },
}));

// AsyncStorage en memoria (mock oficial de la librería) — récords y "silenciar".
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest'));
