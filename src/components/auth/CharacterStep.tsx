import { redirect } from "next/navigation";
import { loginPath, requireSession, safeReturnTo } from "@/lib/auth/session";
import { Icon } from "@/components/ui/Icon";
import { ARROW_BACK } from "@/components/ui/icons";
import { button } from "@/components/ui/styles";
import { isAllowedClan, RANK_BY_ID } from "@/lib/members/members";
import { getCharacters, type Character } from "@/lib/stalzone/characters";
import { StalzoneError } from "@/lib/stalzone/client";
import { CharacterPicker, type CharacterOption } from "./CharacterPicker";

export type CharacterSearchParams = Promise<{ returnTo?: string }>;

function toOption({ information, clan }: Character): CharacterOption {
  const rank = clan?.member.rank;
  return {
    id: information.id,
    name: information.name,
    description: clan
      ? `[${clan.info.tag}] ${clan.info.name} · ${RANK_BY_ID[clan.member.rank]?.label ?? rank}`
      : "без клана",
    isAllowed: isAllowedClan(clan?.info.id),
  };
}

export async function CharacterStep({
  searchParams,
}: {
  searchParams: CharacterSearchParams;
}) {
  const returnTo = safeReturnTo((await searchParams).returnTo);
  const session = await requireSession(returnTo);

  const characters = await getCharacters(session.accessToken).catch(
    (error): never => {
      if (error instanceof StalzoneError && error.status === 401) {
        redirect(loginPath(returnTo));
      }
      throw error;
    },
  );

  return (
    <div className="flex w-full max-w-110 flex-col gap-4.5">
      <form action="/api/auth/logout" method="post" className="self-start">
        <button className={`${button("text", "small")} -ml-3.5`}>
          <Icon path={ARROW_BACK} size={18} />
          Другой аккаунт
        </button>
      </form>
      <div>
        <h1 className="text-headline-medium">Выберите персонажа</h1>
        <p className="mt-3 text-body-large text-on-surface-variant">
          Войти можно персонажем из клана [MOZG].
        </p>
      </div>
      <CharacterPicker
        characters={characters.map(toOption)}
        initialId={session.characterId}
        returnTo={returnTo}
      />
      <p className="text-body-small text-on-surface-variant">
        Вход действует 30 дней. Клан проверяется при каждом открытии страницы —
        если игрок покинет клан, доступ закроется сам.
      </p>
    </div>
  );
}
