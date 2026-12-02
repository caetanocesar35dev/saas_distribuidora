"use client";

import Link from "next/link";
import { Brand } from "@/components/app/brand";
import { LinkButton } from "@/components/app/link-button";
import { UserMenu } from "@/components/app/user-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { useMe } from "@/lib/session/queries";

/**
 * Moldura do portal do representante (`/representante`). Só entra quem a plataforma ligou a um
 * representante (`isRepresentative`); o backend também confere em cada rota.
 */
export function RepresentativeShell({ children }: { children: React.ReactNode }) {
  const me = useMe();

  return (
    <div className="min-h-screen bg-muted/40">
      <header className="flex items-center gap-2 border-b bg-background px-4 py-2">
        <Link href="/representante" aria-label="Início do portal">
          <Brand />
        </Link>
        <span className="hidden rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary sm:inline">
          Portal do representante
        </span>
        <div className="flex-1" />
        <UserMenu />
      </header>
      <main className="mx-auto max-w-5xl px-4 py-8">
        {me.isPending ? (
          <div className="space-y-4">
            <Skeleton className="h-8 w-64" />
            <Skeleton className="h-40 w-full" />
          </div>
        ) : me.data?.isRepresentative ? (
          children
        ) : (
          <div className="mx-auto flex max-w-md flex-col items-center gap-4 py-10 text-center">
            <h1 className="text-xl font-semibold">Área restrita</h1>
            <p className="text-sm text-muted-foreground">
              Esta área é só para os representantes do sistema. Se você é representante, peça o
              acesso à equipe da plataforma.
            </p>
            <LinkButton href="/selecionar?trocar=1">Voltar ao sistema</LinkButton>
          </div>
        )}
      </main>
    </div>
  );
}
