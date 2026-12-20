"use client";

import { useState } from "react";
import { button } from "@/components/ui/styles";

export type CharacterOption = {
  id: string;
  name: string;
  description: string;
  isAllowed: boolean;
};

export function CharacterPicker({
  characters,
  initialId,
  returnTo,
}: {
  characters: CharacterOption[];
  initialId?: string;
  returnTo: string;
}) {
  const eligible = characters.filter(({ isAllowed }) => isAllowed);
  const [selectedId, setSelectedId] = useState(
    eligible.find(({ id }) => id === initialId)?.id ?? eligible[0]?.id,
  );
  const selected = eligible.find(({ id }) => id === selectedId);

  return (
    <form
      action="/api/auth/character"
      method="post"
      className="flex flex-col gap-4.5"
    >
      <input type="hidden" name="returnTo" value={returnTo} />
      <input type="hidden" name="character" value={selectedId ?? ""} />
      <div className="flex flex-col gap-2">
        {characters.map((character) => (
          <CharacterButton
            key={character.id}
            character={character}
            selected={character.id === selectedId}
            onSelect={() => setSelectedId(character.id)}
          />
        ))}
      </div>
      <button disabled={!selected} className={button("filled", "large")}>
        {selected
          ? `Продолжить как ${selected.name}`
          : "Нет персонажей в клане [MOZG]"}
      </button>
    </form>
  );
}

function CharacterButton({
  character: { name, description, isAllowed },
  selected,
  onSelect,
}: {
  character: CharacterOption;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={!isAllowed}
      onClick={onSelect}
      className={`grid cursor-pointer grid-cols-[20px_minmax(0,1fr)_auto] items-center gap-3 rounded-md border border-solid state-layer px-3.5 py-3 text-left disabled:cursor-not-allowed disabled:opacity-60 ${
        selected
          ? "border-primary bg-surface-container-high"
          : "border-outline-variant bg-surface-container-low"
      }`}
    >
      <span
        className={`grid size-4.5 place-items-center rounded-full border-2 border-solid ${
          selected ? "border-primary" : "border-outline"
        }`}
      >
        <span
          className={`size-2 rounded-full ${selected ? "bg-primary" : "bg-transparent"}`}
        />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-title-medium">{name}</span>
        <span className="mt-0.5 block text-body-small text-on-surface-variant">
          {description}
        </span>
      </span>
      {!isAllowed && (
        <span className="rounded-full bg-surface-container-highest px-2 py-0.5 text-label-medium whitespace-nowrap text-on-surface-variant">
          нет доступа
        </span>
      )}
    </button>
  );
}
