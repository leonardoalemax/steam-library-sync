const SHORT_PLATFORM_NAMES: Record<string, string> = {
  'sony playstation': 'PS1',
  'sony playstation 2': 'PS2',
  'sony playstation 3': 'PS3',
  'sony psp': 'PSP',
  'sony playstation portable': 'PSP',
  'nintendo gamecube': 'GameCube',
  'nintendo wii': 'Wii',
  'nintendo entertainment system': 'NES',
  'super nintendo entertainment system': 'SNES',
  'nintendo 64': 'N64',
  'nintendo game boy': 'Game Boy',
  'nintendo game boy color': 'GBC',
  'nintendo game boy advance': 'GBA',
};

export function shortPlatformName(platform: string): string {
  return SHORT_PLATFORM_NAMES[platform.trim().toLowerCase()] ?? platform;
}
