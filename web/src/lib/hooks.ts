"use client";

import { useEffect } from "react";

/** Corre una carga asíncrona al montar y cada vez que cambia la función (useCallback con sus dependencias). */
export function useLoader(load: () => Promise<unknown>) {
  useEffect(() => {
    void load();
  }, [load]);
}
