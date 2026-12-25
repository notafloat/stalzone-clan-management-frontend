import { PlayerTags } from "@/components/members/PlayerTags";
import { Icon } from "@/components/ui/Icon";
import { STAR_FILLED } from "@/components/ui/icons";
import { RANK_BY_ID } from "@/lib/members/members";
import type { Lineup, Squad } from "@/lib/squads/lineup";
import type { FindMember } from "./squad-member";

const HEAD = "bg-surface-container text-on-surface";
/** The squad of the player who is looking. */
const ME_HEAD = "bg-primary-container text-on-primary-container";

type Props = {
  lineup: Lineup;
  me: string;
  memberOf: FindMember;
};

const hasPlayer = (squad: Squad, name: string) => squad.players.includes(name);
const squadCount = ({ players, size }: Squad) => `${players.length}/${size}`;

const CARD = "overflow-hidden rounded-md bg-surface-container-low";
const CARD_HEAD = "flex h-10 items-center justify-between gap-2 px-3";
const CARD_TITLE = "text-title-small";
const CARD_COUNT = "flex-none font-mono text-label-medium";
const CARD_ROW =
  "-mt-px flex min-h-9 min-w-0 items-center gap-2 border-t border-solid border-outline-variant/50 px-3 text-body-medium";
const PLACE = "flex-none font-mono text-body-small text-on-surface-variant";

function PlayerName({
  name,
  memberOf,
  isLeader = false,
}: {
  name: string;
  memberOf: FindMember;
  /** The first in a squad leads it. */
  isLeader?: boolean;
}) {
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 py-1">
      {isLeader && (
        <span title="Лидер отряда" className="inline-flex">
          <Icon path={STAR_FILLED} size={14} />
          <span className="sr-only">Лидер отряда</span>
        </span>
      )}
      <span className="max-w-full truncate">{name}</span>
      <PlayerTags tags={memberOf(name)?.tags ?? []} />
    </span>
  );
}

export function LineupDesktop({ lineup, me, memberOf }: Props) {
  const filled = lineup.squads.filter(({ players }) => players.length > 0);
  const empty = lineup.squads.filter(({ players }) => players.length === 0);
  const { absentReason, absentNo } = lineup;

  return (
    <div className="flex flex-col gap-3">
      {filled.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {filled.map((squad) => (
            <section
              key={squad.id}
              data-squad={squad.name}
              className={`${CARD} min-w-0 flex-[1_1_170px]`}
            >
              <div
                className={`${CARD_HEAD} ${hasPlayer(squad, me) ? ME_HEAD : HEAD}`}
              >
                <h2 className={`${CARD_TITLE} truncate`}>{squad.name}</h2>
                <span className={CARD_COUNT}>{squadCount(squad)}</span>
              </div>
              {squad.players.map((player, i) => (
                <div
                  key={player}
                  className={`${CARD_ROW} ${player === me ? "bg-mine font-bold" : ""}`}
                >
                  <span className={`w-3.5 ${PLACE}`}>{i + 1}</span>
                  <PlayerName
                    name={player}
                    memberOf={memberOf}
                    isLeader={i === 0}
                  />
                </div>
              ))}
            </section>
          ))}
        </div>
      )}

      {empty.length > 0 && (
        <div className="text-body-medium text-on-surface-variant">
          {filled.length > 0 ? "Пустые" : "Все отряды пока пустые"}:{" "}
          {empty.map(({ name }) => name).join(", ")}
        </div>
      )}

      {(absentReason.length > 0 || absentNo.length > 0) && (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,320px),1fr))] items-start gap-2">
          {absentReason.length > 0 && (
            <section className={CARD}>
              <div className={`${CARD_HEAD} ${HEAD}`}>
                <h2 className={CARD_TITLE}>Отсутствуют по причине</h2>
                <span className={CARD_COUNT}>{absentReason.length}</span>
              </div>
              {absentReason.map(({ name, reason }) => (
                <div key={name} className={CARD_ROW}>
                  <span className="max-w-[45%] flex-none truncate">{name}</span>
                  <span
                    title={reason}
                    className={`min-w-0 truncate ${reason ? "text-on-surface-variant" : "text-outline"}`}
                  >
                    {reason || "—"}
                  </span>
                </div>
              ))}
            </section>
          )}
          {absentNo.length > 0 && (
            <section className={CARD}>
              <div className={`${CARD_HEAD} ${HEAD}`}>
                <h2 className={CARD_TITLE}>Отсутствуют без причины</h2>
                <span className={CARD_COUNT}>{absentNo.length}</span>
              </div>
              <div className="grid grid-cols-2">
                {absentNo.map((name) => (
                  <span key={name} className={CARD_ROW}>
                    <span className="truncate">{name}</span>
                  </span>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

function MobileSection({
  title,
  count,
  headClass,
  children,
}: {
  title: string;
  count: string | number;
  headClass: string;
  children: React.ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-md bg-surface-container-low">
      <div
        className={`flex h-11 items-center justify-between px-4 ${headClass}`}
      >
        <h2 className={CARD_TITLE}>{title}</h2>
        <span className={CARD_COUNT}>{count}</span>
      </div>
      {children}
    </section>
  );
}

function MySquad({ lineup, me, memberOf }: Props) {
  const squad = lineup.squads.find((candidate) => hasPlayer(candidate, me));
  const title = squad
    ? squad.name
    : lineup.absentReason.some(({ name }) => name === me)
      ? "Отсутствуете по причине"
      : lineup.absentNo.includes(me)
        ? "Отсутствуете без причины"
        : "Вы не в отряде";

  return (
    <section className={CARD}>
      <div className={`px-4 py-3 ${squad ? ME_HEAD : HEAD}`}>
        <div className="text-label-medium">Ваш отряд</div>
        <div className="flex items-baseline justify-between gap-2.5">
          <h2 className="text-title-large">{title}</h2>
          {squad && (
            <span className="font-mono text-label-large">
              {squad.players.length} из {squad.size}
            </span>
          )}
        </div>
      </div>
      {squad?.players.map((player, i) => {
        const member = memberOf(player);
        return (
          <div
            key={player}
            className="flex min-h-12 items-center gap-3 border-t border-solid border-outline-variant/50 px-4"
          >
            <span className={`w-3 ${PLACE}`}>{i + 1}</span>
            <span
              className="h-4.5 w-1 rounded-xs"
              style={{
                backgroundColor: member
                  ? RANK_BY_ID[member.rank]?.color
                  : "transparent",
              }}
            />
            <span
              className={`min-w-0 flex-1 text-body-large ${player === me ? "font-bold" : "font-medium"}`}
            >
              <PlayerName
                name={player}
                memberOf={memberOf}
                isLeader={i === 0}
              />
            </span>
            <span className="text-label-medium text-on-surface-variant">
              {player === me ? "вы" : member ? "" : "гость"}
            </span>
          </div>
        );
      })}
    </section>
  );
}

export function LineupMobile(props: Props) {
  const { lineup, me, memberOf } = props;
  const filled = lineup.squads.filter(({ players }) => players.length > 0);
  const empty = lineup.squads.filter(({ players }) => players.length === 0);
  const NAME_CELL =
    "-mt-px flex min-h-10 min-w-0 items-center gap-2 border-t border-solid border-outline-variant/50 px-4 text-body-medium";

  return (
    <>
      <MySquad {...props} />
      <h2 className="mt-1.5 text-title-medium">Все отряды</h2>
      {filled.map((squad) => (
        <MobileSection
          key={squad.id}
          title={squad.name}
          count={squadCount(squad)}
          headClass={hasPlayer(squad, me) ? ME_HEAD : HEAD}
        >
          <div className="grid grid-cols-2">
            {squad.players.map((player, i) => (
              <span
                key={player}
                className={`${NAME_CELL} ${player === me ? "font-bold" : ""}`}
              >
                <span className={PLACE}>{i + 1}</span>
                <PlayerName
                  name={player}
                  memberOf={memberOf}
                  isLeader={i === 0}
                />
              </span>
            ))}
          </div>
        </MobileSection>
      ))}
      {empty.length > 0 && (
        <div className="text-body-medium text-on-surface-variant">
          Пустые: {empty.map(({ name }) => name).join(", ")}
        </div>
      )}
      <MobileSection
        title="По причине"
        count={lineup.absentReason.length}
        headClass="bg-success-container text-on-success-container"
      >
        {lineup.absentReason.map(({ name, reason }) => (
          <div
            key={name}
            className="-mt-px flex justify-between gap-3 border-t border-solid border-outline-variant/50 px-4 py-3 text-body-medium"
          >
            <span>{name}</span>
            <span
              className={reason ? "text-on-surface-variant" : "text-outline"}
            >
              {reason || "—"}
            </span>
          </div>
        ))}
      </MobileSection>
      <MobileSection
        title="Без причины"
        count={lineup.absentNo.length}
        headClass="bg-error-container text-on-error-container"
      >
        <div className="grid grid-cols-2">
          {lineup.absentNo.map((name) => (
            <span key={name} className={NAME_CELL}>
              <span className="truncate">{name}</span>
            </span>
          ))}
        </div>
      </MobileSection>
    </>
  );
}
