// "Show button names": tool buttons show only icons (with a tooltip) unless
// this setting is on (see the settings window).
import { useSettings } from "../../state/settings-context";

export const useShowLabels = () => useSettings().settings.labels;
