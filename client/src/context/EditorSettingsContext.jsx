
import {
  createContext,
  useContext,
  useEffect,
  useState,
} from "react";

const EditorSettingsContext = createContext(null);

const STORAGE_KEY = "codetogether-editor-settings";

const DEFAULT_SETTINGS = {
  fontSize: 14,
  fontFamily: "Consolas",
  tabSize: 2,
  wordWrap: "on",
  minimap: true,
  lineNumbers: true,
};

const FONT_FAMILIES = [
  "Consolas",
  "Courier New",
  "Monaco",
  "monospace",
];

function getSavedSettings() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);

    if (!saved) return DEFAULT_SETTINGS;

    const parsed = JSON.parse(saved);

    return {
      fontSize: [12, 13, 14, 15, 16, 18, 20].includes(
        parsed.fontSize
      )
        ? parsed.fontSize
        : DEFAULT_SETTINGS.fontSize,

      fontFamily: FONT_FAMILIES.includes(parsed.fontFamily)
        ? parsed.fontFamily
        : DEFAULT_SETTINGS.fontFamily,

      tabSize: [2, 4, 8].includes(parsed.tabSize)
        ? parsed.tabSize
        : DEFAULT_SETTINGS.tabSize,

      wordWrap: ["on", "off"].includes(parsed.wordWrap)
        ? parsed.wordWrap
        : DEFAULT_SETTINGS.wordWrap,

      minimap:
        typeof parsed.minimap === "boolean"
          ? parsed.minimap
          : DEFAULT_SETTINGS.minimap,

      lineNumbers:
        typeof parsed.lineNumbers === "boolean"
          ? parsed.lineNumbers
          : DEFAULT_SETTINGS.lineNumbers,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function EditorSettingsProvider({ children }) {
  const [settings, setSettings] = useState(getSavedSettings);

  useEffect(() => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(settings)
    );
  }, [settings]);

  const updateSetting = (key, value) => {
    setSettings((current) => ({
      ...current,
      [key]: value,
    }));
  };

  const resetSettings = () => {
    setSettings({ ...DEFAULT_SETTINGS });
  };

  return (
    <EditorSettingsContext.Provider
      value={{
        settings,
        updateSetting,
        resetSettings,
      }}
    >
      {children}
    </EditorSettingsContext.Provider>
  );
}

export function useEditorSettings() {
  const context = useContext(EditorSettingsContext);

  if (!context) {
    throw new Error(
      "useEditorSettings must be used within EditorSettingsProvider"
    );
  }

  return context;
}
