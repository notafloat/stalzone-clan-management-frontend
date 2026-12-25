"use client";

import { useEffect, useState } from "react";
import {
  BACKPACK,
  DOWNLOAD,
  LOGOUT,
  PALETTE,
  SETTINGS,
  SWITCH_ACCOUNT,
} from "@/components/ui/icons";
import { Menu, MenuItem } from "@/components/ui/Menu";
import { showInstallPrompt, useInstallOption } from "@/lib/install-prompt";
import { playerPath } from "@/lib/members/members";
import { ColorsSheet } from "./ColorsSheet";
import { rememberSettingsAccess } from "./settings-access";
import { useOtherTheme } from "./ThemeToggle";

export function AccountMenu({
  name,
  rankLabel,
  rankBadge,
  clanLabel,
  sessionTimeLeft,
  canOpenSettings,
}: {
  name: string;
  rankLabel: string;
  rankBadge: string;
  clanLabel: string;
  sessionTimeLeft: string;
  canOpenSettings: boolean;
}) {
  const [showAppleHint, setShowAppleHint] = useState(false);
  const [showColors, setShowColors] = useState(false);
  const installOption = useInstallOption();
  const otherTheme = useOtherTheme();

  useEffect(() => rememberSettingsAccess(canOpenSettings), [canOpenSettings]);

  return (
    <>
      <Menu
        label={`Аккаунт: ${name}`}
        buttonClassName="state-layer flex h-10 flex-none cursor-pointer items-center gap-2.5 rounded-full border-0 bg-transparent p-1 text-left text-on-surface large:pr-3"
        button={
          <>
            <span
              className={`grid size-8 flex-none place-items-center rounded-full text-label-large ${rankBadge}`}
            >
              {name.charAt(0).toUpperCase()}
            </span>
            <span className="max-w-40 max-large:hidden">
              <span className="block truncate text-label-large leading-4">
                {name}
              </span>
              <span className="block text-body-small leading-4 text-on-surface-variant">
                {rankLabel}
              </span>
            </span>
          </>
        }
        header={
          <div className="border-b border-solid border-outline-variant px-4 py-3">
            <div className="truncate text-title-medium">{name}</div>
            <div className="text-body-medium text-on-surface-variant">
              {rankLabel} · {clanLabel}
            </div>
            <div className="mt-1 text-body-small text-on-surface-variant">
              Вход через EXBO, до выхода {sessionTimeLeft}
            </div>
          </div>
        }
      >
        {canOpenSettings && (
          <MenuItem icon={SETTINGS} href="/admin">
            Настройки клана
          </MenuItem>
        )}
        <MenuItem icon={BACKPACK} href={`${playerPath(name)}#gear`}>
          Моё снаряжение
        </MenuItem>
        <MenuItem icon={otherTheme.icon} onClick={otherTheme.choose}>
          {otherTheme.label}
        </MenuItem>
        <MenuItem icon={PALETTE} onClick={() => setShowColors(true)}>
          Цвета сайта
        </MenuItem>
        {installOption && (
          <MenuItem
            icon={DOWNLOAD}
            keepOpen={installOption === "apple"}
            onClick={() => {
              if (installOption === "prompt") void showInstallPrompt();
              else setShowAppleHint(!showAppleHint);
            }}
          >
            Установить приложение
            {installOption === "apple" && showAppleHint && (
              <span className="block text-body-small text-on-surface-variant">
                В Safari нажмите «Поделиться», затем «На экран „Домой“».
              </span>
            )}
          </MenuItem>
        )}
        <MenuItem icon={SWITCH_ACCOUNT} href="/characters">
          Сменить персонажа
        </MenuItem>
        <form action="/api/auth/logout" method="post">
          <MenuItem icon={LOGOUT}>Выйти</MenuItem>
        </form>
      </Menu>
      {showColors && <ColorsSheet onClose={() => setShowColors(false)} />}
    </>
  );
}
