// "Show button names": tool buttons show only icons (with a tooltip) unless
// this is on. Remembered between runs.
import { createContext, useCallback, useContext, useState } from "react";

const STORAGE_KEY = "pdfiner.showLabels";

export const LabelsContext = createContext(false);
export const useShowLabels = () => useContext(LabelsContext);

export function useLabelsSetting() {
  const [on, setOn] = useState(() => localStorage.getItem(STORAGE_KEY) === "on");
  const toggle = useCallback(() => {
    setOn((was) => {
      localStorage.setItem(STORAGE_KEY, was ? "off" : "on");
      return !was;
    });
  }, []);
  return { on, toggle };
}
