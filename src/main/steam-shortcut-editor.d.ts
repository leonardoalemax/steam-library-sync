declare module 'steam-shortcut-editor' {
  export function parseFile(
    filePath: string,
    options: Record<string, unknown>,
    callback: (
      err: Error | null,
      obj: { shortcuts?: unknown[] },
      inputBuffer?: Buffer,
    ) => void,
  ): void;

  export function writeFile(
    filePath: string,
    obj: { shortcuts: unknown[] },
    callback: (err: Error | null) => void,
  ): void;

  export function parseBuffer(
    buffer: Buffer,
    options?: Record<string, unknown>,
  ): { shortcuts?: unknown[] };
  export function writeBuffer(obj: { shortcuts: unknown[] }): Buffer;
}
