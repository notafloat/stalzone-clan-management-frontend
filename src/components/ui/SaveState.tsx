import type { SaveStatus } from "@/lib/use-save-queue";
import { Snackbar } from "./Snackbar";

/** While changes are being saved, and if they couldn't be. */
export function SaveState({ status }: { status: SaveStatus }) {
  if (status === "idle") return null;
  const hasFailed = status === "failed";
  return (
    <Snackbar isError={hasFailed}>
      {hasFailed ? "Не удалось сохранить. Обновите страницу" : "Сохранение…"}
    </Snackbar>
  );
}
