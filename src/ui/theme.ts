import { useColorScheme } from 'react-native';

/**
 * Region colors: Paul Tol's "light" scheme, designed to stay distinguishable with common forms
 * of color blindness, plus two extra tints for 10×10 and 11×11. Region borders are always drawn
 * thick, and pattern mode adds a texture per region, so color is never the only cue.
 */
export const REGION_COLORS = [
  '#77AADD',
  '#EE8866',
  '#EEDD88',
  '#FFAABB',
  '#99DDFF',
  '#44BB99',
  '#BBCC33',
  '#DDDDDD',
  '#AAAA00',
  '#CCBBEE',
  '#E2B88E',
] as const;

export interface Theme {
  dark: boolean;
  background: string;
  surface: string;
  text: string;
  textMuted: string;
  accent: string;
  accentText: string;
  border: string;
  /** Dim the pastel regions a little on dark backgrounds. */
  boardDim: number;
  gridLine: string;
  regionBorder: string;
  mark: string;
  /** Star fill and outline. The outline keeps gold stars readable on every region color. */
  star: string;
  starOutline: string;
  conflict: string;
  pattern: string;
}

const light: Theme = {
  dark: false,
  background: '#F6F4EF',
  surface: '#FFFFFF',
  text: '#1D1B16',
  textMuted: '#6B665C',
  accent: '#3B5BDB',
  accentText: '#FFFFFF',
  border: '#E2DED5',
  boardDim: 0,
  gridLine: 'rgba(29,27,22,0.16)',
  regionBorder: '#1D1B16',
  mark: '#1D1B16',
  star: '#FFC21A',
  starOutline: '#1D1B16',
  conflict: '#D62828',
  pattern: 'rgba(29,27,22,0.28)',
};

const dark: Theme = {
  dark: true,
  background: '#14130F',
  surface: '#22201B',
  text: '#F2EFE8',
  textMuted: '#A8A296',
  accent: '#91A7FF',
  accentText: '#10162E',
  border: '#36332C',
  boardDim: 0.14,
  gridLine: 'rgba(0,0,0,0.22)',
  regionBorder: '#0B0A08',
  mark: '#14130F',
  star: '#FFC21A',
  starOutline: '#0B0A08',
  conflict: '#C81E1E',
  pattern: 'rgba(0,0,0,0.3)',
};

export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? dark : light;
}
