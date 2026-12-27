import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { AuthShell } from "@/components/auth/AuthShell";
import { GuestGate } from "@/components/map3d/GuestGate";
import { GuestWatch } from "@/components/map3d/GuestWatch";
import { Map3DPage } from "@/components/map3d/Map3DPage";
import { UnavailablePage } from "@/components/UnavailablePage";
import { getDb } from "@/lib/db/client";
import { getGuest, getMapVisitor } from "@/lib/map3d/access";
import { getMapManifest } from "@/lib/map3d/files";
import { guestLabel } from "@/lib/map3d/guests";
import { findOpenLink } from "@/lib/map3d/guests-store";
import { guestRoom } from "@/lib/map3d/rooms";

export const metadata: Metadata = {
  title: "3D-карта Бердовки: лобби",
  description: "Клан [MOZG] Zero Braincells приглашает в лобби на 3D-карте",
  robots: { index: false, follow: false },
};

type Params = Promise<{ token: string }>;

export default function Page({ params }: { params: Params }) {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-surface" />}>
      <Guest params={params} />
    </Suspense>
  );
}

async function Guest({ params }: { params: Params }) {
  await connection();
  if (await getMapVisitor()) redirect("/maps/3d");
  const { token } = await params;
  const guest = await getGuest();

  if (guest?.state === "admitted") {
    const manifest = await getMapManifest();
    return (
      <main className="flex min-h-dvh flex-col gap-4 p-4">
        {manifest ? (
          <Map3DPage
            manifest={manifest}
            rooms={[{ id: guestRoom(guest.linkId), label: "Лобби" }]}
            initialRoom={guestRoom(guest.linkId)}
            me={guestLabel(guest.name)}
            saves={null}
            canEdit={false}
            isGuest
          >
            <GuestWatch
              lobby={guest.linkName}
              state={guest.state}
              expiresAt={guest.expiresAt?.toISOString() ?? null}
            />
          </Map3DPage>
        ) : (
          <UnavailablePage
            title="3D-карта"
            message="Файлов карты на этом сервере пока нет."
          />
        )}
      </main>
    );
  }

  const db = getDb();
  const link = db && (await findOpenLink(db, token));
  const own = link && guest?.linkId === link.id ? guest : null;
  return (
    <AuthShell>
      <div className="flex flex-col gap-4">
        <GuestGate
          token={token}
          lobby={link?.name ?? null}
          state={link ? (own?.state ?? "new") : "link-closed"}
          name={own?.name ?? ""}
        />
        {own && (
          <GuestWatch lobby={own.linkName} state={own.state} expiresAt={null} />
        )}
      </div>
    </AuthShell>
  );
}
