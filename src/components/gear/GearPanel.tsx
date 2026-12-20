import { Panel, PanelAsideText } from "@/components/clan/Panel";
import { isConfirmed, type PlayerGear } from "@/lib/gear/gear";
import { GearActions } from "./GearActions";
import { GearList } from "./GearList";

type Player = { uuid: string; name: string };

/** `editable` are the players whose gear this viewer may change. */
export function GearPanel({
  player,
  gear,
  editable,
}: {
  player: Player;
  gear: PlayerGear[];
  editable: Player[];
}) {
  const canEdit = editable.some(({ uuid }) => uuid === player.uuid);
  const hints = [
    canEdit &&
      "Броню и оружие, с которыми игрок ходил в операции, сайт находит сам раз в сутки. Остальное добавьте скриншотом или вручную.",
    !gear.every(isConfirmed) &&
      "«Не подтверждено» — предмет видели только в операции, с тех пор его могли продать или переделать.",
    canEdit &&
      !gear.every(isConfirmed) &&
      "Нажмите на предмет, чтобы подтвердить его или убрать.",
  ].filter(Boolean);

  return (
    <div id="gear" className="scroll-mt-20">
      <Panel
        title="Снаряжение"
        aside={
          canEdit ? (
            <GearActions player={player} gear={gear} editable={editable} />
          ) : (
            <PanelAsideText>{gear.length}</PanelAsideText>
          )
        }
        className=""
      >
        <div className="flex flex-col gap-4 px-4 pb-4">
          <GearList player={player} gear={gear} canEdit={canEdit} />
          {gear.length === 0 && (
            <div className="text-body-medium text-on-surface-variant">
              Данных пока нет
            </div>
          )}
          {hints.length > 0 && (
            <div className="text-body-small text-on-surface-variant">
              {hints.join(" ")}
            </div>
          )}
        </div>
      </Panel>
    </div>
  );
}
