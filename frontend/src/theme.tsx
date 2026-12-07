import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

type Theme = 'dark' | 'light';

interface ThemeContextValue {
  theme: Theme;
  toggle: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({ theme: 'dark', toggle: () => undefined });

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(() => {
    try {
      return localStorage.getItem('safesense-theme') === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem('safesense-theme', theme);
    } catch {
      /* ignore storage failures */
    }
  }, [theme]);

  const toggle = useCallback(() => {
    setTheme((current) => (current === 'dark' ? 'light' : 'dark'));
  }, []);

  const value = useMemo(() => ({ theme, toggle }), [theme, toggle]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}

export interface ChartPalette {
  axis: string;
  grid: string;
  tooltipBg: string;
  tooltipBorder: string;
  tooltipText: string;
  heartRate: string;
  temperature: string;
  alerts: string;
  anomalies: string;
}

export function useChartPalette(): ChartPalette {
  const { theme } = useTheme();
  return theme === 'dark'
    ? {
        axis: '#7c8ba1',
        grid: '#1e293b',
        tooltipBg: '#0f172a',
        tooltipBorder: '#273449',
        tooltipText: '#e2e8f0',
        heartRate: '#22d3ee',
        temperature: '#fb923c',
        alerts: '#f43f5e',
        anomalies: '#fbbf24',
      }
    : {
        axis: '#64748b',
        grid: '#e2e8f0',
        tooltipBg: '#ffffff',
        tooltipBorder: '#e2e8f0',
        tooltipText: '#0f172a',
        heartRate: '#0891b2',
        temperature: '#ea580c',
        alerts: '#e11d48',
        anomalies: '#d97706',
      };
}
