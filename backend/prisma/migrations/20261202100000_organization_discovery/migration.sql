-- Como a distribuidora conheceu o sistema, respondido no cadastro (decidido pelo usuário, 2026-12-02).

-- AlterTable
ALTER TABLE "tb_organizations" ADD COLUMN     "discoveryDetail" TEXT,
ADD COLUMN     "discoverySource" TEXT;

-- AlterTable
ALTER TABLE "th_organization_history" ADD COLUMN     "discoveryDetail" TEXT,
ADD COLUMN     "discoverySource" TEXT;

