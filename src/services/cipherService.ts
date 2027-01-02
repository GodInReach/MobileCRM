/* eslint-disable no-bitwise */
import CryptoJS from 'crypto-js';
import { ENV } from '../config/env';

// Polyfill WordArray.random for React Native where native crypto module may not be present
if (typeof CryptoJS !== 'undefined' && CryptoJS.lib && CryptoJS.lib.WordArray) {
  const originalRandom = CryptoJS.lib.WordArray.random;
  (CryptoJS.lib.WordArray as any).random = function (nBytes: number) {
    try {
      return originalRandom.call(CryptoJS.lib.WordArray, nBytes);
    } catch {
      const words: number[] = [];
      for (let i = 0; i < nBytes; i += 4) {
        words.push((Math.random() * 0x100000000) | 0);
      }
      return new (CryptoJS.lib.WordArray as any).init(words, nBytes);
    }
  };
}

const SECRET_KEY = ENV.CIPHER_SECRET_KEY;

export const cipherService = {
  encrypt(text: string): string {
    return CryptoJS.AES.encrypt(text, SECRET_KEY).toString();
  },
  decrypt(ciphertext: string): string {
    const bytes = CryptoJS.AES.decrypt(ciphertext, SECRET_KEY);
    return bytes.toString(CryptoJS.enc.Utf8);
  },
};

export default cipherService;
