declare module 'aes-js' {
  export const ModeOfOperation: {
    cbc: new (
      key: Uint8Array | number[],
      iv: Uint8Array | number[],
    ) => {
      decrypt(ciphertext: Uint8Array | number[]): Uint8Array;
    };
  };
}
