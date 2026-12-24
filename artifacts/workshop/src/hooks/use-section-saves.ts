import { createContext, useContext, useEffect } from "react";
export type Save = () => Promise<boolean>;
export const SectionSaves = createContext<Set<Save> | null>(null);
export function useSectionSave(save: Save) {
  const saves = useContext(SectionSaves);
  useEffect(() => {
    saves?.add(save);
    return () => {
      saves?.delete(save);
    };
  }, [saves, save]);
}
