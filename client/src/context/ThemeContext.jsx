
import {
  createContext,
  useContext,
  useEffect,
  useState,
} from "react";

const ThemeContext = createContext(null);

const STORAGE_KEY = "codetogether-appearance";

const DEFAULT_PREFERENCES = {
  theme: "dark",
  accent: "purple",
  density: "comfortable",
};

function getSavedPreferences() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);

    if (!saved) return DEFAULT_PREFERENCES;

    const parsed = JSON.parse(saved);

    return {
      theme: ["dark", "light", "system"].includes(parsed.theme)
        ? parsed.theme
        : "dark",
      accent: ["purple", "blue", "green", "orange"].includes(parsed.accent)
        ? parsed.accent
        : "purple",
      density: ["comfortable", "compact"].includes(parsed.density)
        ? parsed.density
        : "comfortable",
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function ThemeProvider({ children }) {
  const [preferences, setPreferences] = useState(getSavedPreferences);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
  }, [preferences]);

  useEffect(() => {
    const root = document.documentElement;

    const applyTheme = () => {
      const systemPrefersDark = window.matchMedia(
        "(prefers-color-scheme: dark)"
      ).matches;

      const resolvedTheme =
        preferences.theme === "system"
          ? systemPrefersDark
            ? "dark"
            : "light"
          : preferences.theme;

      root.dataset.theme = resolvedTheme;
      root.dataset.accent = preferences.accent;
      root.dataset.density = preferences.density;

      root.style.colorScheme = resolvedTheme;
    };

    applyTheme();

    if (preferences.theme !== "system") return;

    const mediaQuery = window.matchMedia(
      "(prefers-color-scheme: dark)"
    );

    mediaQuery.addEventListener("change", applyTheme);

    return () => {
      mediaQuery.removeEventListener("change", applyTheme);
    };
  }, [preferences]);

  const updatePreference = (key, value) => {
    setPreferences((current) => ({
      ...current,
      [key]: value,
    }));
  };

  const value = {
    preferences,
    setTheme: (theme) => updatePreference("theme", theme),
    setAccent: (accent) => updatePreference("accent", accent),
    setDensity: (density) => updatePreference("density", density),
  };

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);

  if (!context) {
    throw new Error("useTheme must be used within ThemeProvider");
  }

  return context;
}
