"use client";

import { PageHeader } from "@/components/app/common";
import { PageGuard } from "@/components/app/guards";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useStore } from "@/lib/session/context";
import { CategoriesManager } from "./categories-manager";
import { ChannelsManager } from "./channels-manager";
import { LowStockSettingsPanel } from "./low-stock-settings";
import { SuppliersManager } from "./suppliers-manager";

/**
 * Configurações (gerente e dono): as listas que valem para todas as lojas da empresa e o aviso de
 * estoque baixo desta loja. Os dados da loja ficam em Lojas e os da conta em Minha conta.
 */
export function SettingsView() {
  const { companyId, storeId } = useStore();
  return (
    <div>
      <PageHeader
        title="Configurações"
        description="Listas usadas em todas as lojas da empresa e o aviso de estoque baixo."
        help="gestao-configuracoes"
      />
      <PageGuard min="MANAGER">
        <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
          <Card role="region" aria-labelledby="config-origens">
            <CardHeader>
              <CardTitle id="config-origens" role="heading" aria-level={2}>
                Origens da venda
              </CardTitle>
              <CardDescription>
                De onde vêm as vendas (balcão, WhatsApp, iFood...). A padrão já vem marcada no
                fechamento da venda.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ChannelsManager companyId={companyId} />
            </CardContent>
          </Card>
          <Card role="region" aria-labelledby="config-categorias">
            <CardHeader>
              <CardTitle id="config-categorias" role="heading" aria-level={2}>
                Categorias de produto
              </CardTitle>
              <CardDescription>
                Servem para filtrar os produtos e ver o faturamento por categoria no painel.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <CategoriesManager companyId={companyId} />
            </CardContent>
          </Card>
          <Card role="region" aria-labelledby="config-fornecedores">
            <CardHeader>
              <CardTitle id="config-fornecedores" role="heading" aria-level={2}>
                Fornecedores
              </CardTitle>
              <CardDescription>
                Com quem a loja troca vasilhames, com CNPJ, telefone e contato. Escolha o
                fornecedor ao enviar ou receber vasilhames para ver o saldo de cascos com cada um.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <SuppliersManager companyId={companyId} />
            </CardContent>
          </Card>
          <Card role="region" aria-labelledby="config-estoque-baixo">
            <CardHeader>
              <CardTitle id="config-estoque-baixo" role="heading" aria-level={2}>
                Estoque baixo
              </CardTitle>
              <CardDescription>
                Desta loja. O mínimo de cada produto fica em Estoque › menu do produto › Estoque
                mínimo.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <LowStockSettingsPanel storeId={storeId} />
            </CardContent>
          </Card>
        </div>
      </PageGuard>
    </div>
  );
}
