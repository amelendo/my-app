// Sélecteur de thème : clair, sombre ou comme le système.
import type { ReactNode } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { Segmented } from "@/components/ui/segmented";
import { THEME_PREFS, themePrefLabel, type ThemePref } from "@/core/theme";
import { useTheme } from "@/hooks/useTheme";

const ICONS: Record<ThemePref, ReactNode> = {
  light: <Sun className="h-4 w-4" />,
  dark: <Moon className="h-4 w-4" />,
  system: <Monitor className="h-4 w-4" />,
};

export default function ThemeToggle() {
  const { pref, setPref } = useTheme();
  return (
    <Segmented<ThemePref>
      ariaLabel="Thème de l'interface"
      size="sm"
      className="w-auto bg-muted/70 [&>button]:min-h-9 [&>button]:min-w-9"
      value={pref}
      onChange={setPref}
      options={THEME_PREFS.map((value) => ({
        value,
        label: ICONS[value],
        title: `Thème ${themePrefLabel(value).toLowerCase()}`,
        ariaLabel: `Thème ${themePrefLabel(value).toLowerCase()}`,
      }))}
    />
  );
}
