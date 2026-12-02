/**
 * React Native Crypto Polyfill
 * Provides getRandomValues implementation when native crypto module is unavailable.
 */
if (typeof global !== 'undefined') {
  const getRandomValues = function <T extends ArrayBufferView | null>(
    array: T,
  ): T {
    if (array) {
      const uint8Array = new Uint8Array(
        array.buffer,
        array.byteOffset,
        array.byteLength,
      );
      for (let i = 0; i < uint8Array.length; i++) {
        uint8Array[i] = Math.floor(Math.random() * 256);
      }
    }
    return array;
  };

  if (!global.crypto) {
    (global as any).crypto = { getRandomValues };
  } else if (!global.crypto.getRandomValues) {
    (global.crypto as any).getRandomValues = getRandomValues;
  }

  if (typeof window !== 'undefined') {
    if (!window.crypto) {
      (window as any).crypto = (global as any).crypto;
    }
  }
}
