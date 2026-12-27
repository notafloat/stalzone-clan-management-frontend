import { MAX_PLAN_NAME_LENGTH, parseLayout, type Layout } from "./field";
import { parseRecording, type Recording } from "./recording";

/** What the clan keeps of the 3D map. */
export type SaveKind = "plan" | "recording";
export type SaveData = Layout | Recording;

/** Without its contents, which are only loaded when somebody opens it. */
export type SaveInfo = {
  id: string;
  kind: SaveKind;
  name: string;
  version: number;
  updatedBy: string;
  updatedAt: Date;
};

export type NewSave =
  | { kind: "plan"; name: string; data: Layout }
  | { kind: "recording"; name: string; data: Recording };

export const isSaveId = (value: unknown): value is string =>
  typeof value === "string" && /^[\w-]{1,60}$/.test(value);

/** Null if any of it isn't valid. */
export function parseSave(value: unknown): NewSave | null {
  const { kind, name, data } = (value ?? {}) as NewSave;
  if (typeof name !== "string") return null;
  const title = name.trim();
  if (!title || title.length > MAX_PLAN_NAME_LENGTH) return null;
  if (kind === "plan") {
    const layout = parseLayout({ ...(data as Layout), name: title });
    return layout && { kind, name: title, data: layout };
  }
  if (kind === "recording") {
    const recording = parseRecording(data);
    return recording && { kind, name: title, data: recording };
  }
  return null;
}
