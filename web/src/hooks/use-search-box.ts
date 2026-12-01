"use client";

import { useEffect, useState } from "react";
import { useDebounced } from "@/hooks/use-debounced";

/**
 * The text in a list's search box, sent on to the list (the address) once typing pauses.
 * A change from outside (Back, "Reset filters") shows in the box.
 */
export function useSearchBox(value: string, onCommit: (value: string) => void) {
  const [text, setText] = useState(value);
  const [shown, setShown] = useState(value);
  const settled = useDebounced(text.trim());

  if (shown !== value) {
    setShown(value);
    setText(value);
  }

  useEffect(() => {
    if (settled !== value) onCommit(settled);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settled]);

  return [text, setText] as const;
}
