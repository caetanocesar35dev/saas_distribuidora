-- A plataforma redefine a senha de quem perdeu o acesso ao e-mail; a pessoa troca no 1º login (decidido pelo usuário, 2026-12-14).

-- AlterTable
ALTER TABLE "tb_users" ADD COLUMN     "mustChangePassword" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "th_user_history" ADD COLUMN     "mustChangePassword" BOOLEAN NOT NULL DEFAULT false;

