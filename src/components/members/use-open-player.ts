import { useSearchParams } from "next/navigation";
import { useRef } from "react";

const PARAM = "player";

function addressWith(name: string | null) {
  const params = new URLSearchParams(window.location.search);
  if (name === null) params.delete(PARAM);
  else params.set(PARAM, name);
  return params.size > 0 ? `?${params}` : window.location.pathname;
}

/**
 * The player whose sheet is open is in the address, so it can be sent to someone else. A modal
 * sheet is also a step in the history: the way back closes it. One beside the table isn't, or
 * closing it would scroll the table back to where it was opened.
 */
export function useOpenPlayer(isModal: boolean) {
  const name = useSearchParams().get(PARAM);
  const hasStep = useRef(false);

  function open(next: string) {
    if (name === null && isModal) {
      window.history.pushState(null, "", addressWith(next));
      hasStep.current = true;
    } else {
      window.history.replaceState(null, "", addressWith(next));
    }
  }

  function close() {
    if (hasStep.current) window.history.back();
    else window.history.replaceState(null, "", addressWith(null));
    hasStep.current = false;
  }

  return { name, open, close };
}
