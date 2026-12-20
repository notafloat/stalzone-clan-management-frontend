import {
  useLayoutEffect,
  useRef,
  type KeyboardEvent,
  type PointerEvent,
  type SyntheticEvent,
} from "react";

/**
 * Opens a `<dialog>` over the page while its component is on the screen. The browser keeps the
 * focus inside it and gives it back afterwards. Spread the result on the element.
 */
export function useModalDialog(onClose: () => void, keepOpen = false) {
  const ref = useRef<HTMLDialogElement>(null);

  // A layout effect is also undone when the router hides the page, and the dialog of a hidden
  // page would leave the next one inert.
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    // The dialog itself gets the focus: a field would open the keyboard of a phone.
    dialog.autofocus = true;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return {
    ref,
    onCancel(event: SyntheticEvent) {
      // Choosing no file also sends this event, from the file input.
      if (event.target !== event.currentTarget) return;
      event.preventDefault();
      if (!keepOpen) onClose();
    },
    onKeyDown(event: KeyboardEvent) {
      // The browser closes a dialog at the second Escape, whatever `onCancel` says.
      if (event.key === "Escape" && keepOpen) event.preventDefault();
    },
    onPointerDown(event: PointerEvent) {
      const isBackdrop = event.target === event.currentTarget;
      if (isBackdrop && !keepOpen) onClose();
    },
  };
}
