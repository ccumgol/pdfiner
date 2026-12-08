// Picture marks show their asset by URL; the workspace provides the map.
import { createContext, useContext } from "react";
import type { Asset } from "../../state/useWorkspace";

export const AssetsContext = createContext<ReadonlyMap<string, Asset>>(new Map());

export const useAssets = () => useContext(AssetsContext);
