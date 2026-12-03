import { gradeColor, type Artefact } from "@/lib/gear/gear";

export function Artefacts({ artefacts }: { artefacts: Artefact[] }) {
  return artefacts.map(({ name, level, grade }, index) => (
    <div
      key={index}
      data-artefact={name}
      className="mt-1 flex items-center gap-1.75 text-[13px] text-ink-soft"
    >
      <span
        className="size-1.5 flex-none rounded-full"
        style={{ backgroundColor: gradeColor(grade) }}
      />
      <span className="min-w-0 flex-1 truncate">{name}</span>
      <span className="flex-none font-jetbrains-mono text-[12px]">
        +{level}
      </span>
    </div>
  ));
}
