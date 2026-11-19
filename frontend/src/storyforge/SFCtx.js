import { createContext, useContext } from "react";

/* Shared services + state for the StoryForge workspace (db, selection,
   modal/toast orchestration) so leaf components avoid deep prop drilling. */
export const SFCtx = createContext(null);

export function useSF() {
  return useContext(SFCtx);
}
