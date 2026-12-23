import { escapeHtml } from "@/lib/receipt";

/**
 * Peças dos relatórios para imprimir em A4 (Painel da empresa e Painel da plataforma). Quem chama
 * passa o texto por `escapeHtml`: `reportTable` e `reportCards` recebem os valores já escapados e só
 * escapam os títulos.
 */

const e = escapeHtml;

export function reportTable(
  headers: string[],
  rows: string[][],
  options: { total?: string[] } = {},
): string {
  const cell = (tag: "td" | "th", value: string, index: number) =>
    `<${tag}${index === 0 ? ' class="l"' : ""}>${value}</${tag}>`;
  const head = `<tr>${headers.map((h, i) => cell("th", e(h), i)).join("")}</tr>`;
  const body = rows.map((r) => `<tr>${r.map((v, i) => cell("td", v, i)).join("")}</tr>`).join("");
  const total = options.total
    ? `<tr class="total">${options.total.map((v, i) => cell("td", v, i)).join("")}</tr>`
    : "";
  return `<table><thead>${head}</thead><tbody>${body}${total}</tbody></table>`;
}

/** Quadros de números (4 por linha). `value` já vem escapado; `label` e `hint` são escapados aqui. */
export function reportCards(items: { label: string; value: string; hint?: string }[]): string {
  return `<div class="cards">${items
    .map(
      (i) =>
        `<div class="card"><div class="label">${e(i.label)}</div><div class="value">${i.value}</div>${
          i.hint ? `<div class="hint">${e(i.hint)}</div>` : ""
        }</div>`,
    )
    .join("")}</div>`;
}

export const reportNote = (text: string) => `<p class="note">${e(text)}</p>`;

export interface ReportPage {
  /** Título da aba / do arquivo, em texto puro. */
  title: string;
  /** Título no topo da página, em texto puro. */
  heading: string;
  /** Itens do cabeçalho, já em HTML (escapados por quem chama). */
  meta: string[];
  /** Corpo, já em HTML. */
  body: string;
  /** Rodapé, em texto puro. */
  footer: string;
}

export function reportPageHtml(page: ReportPage): string {
  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<title>${e(page.title)}</title>
<style>
@page { size: A4; margin: 14mm 12mm; }
* { box-sizing: border-box; }
body { margin: 0; color: #111; font: 11px/1.4 Arial, Helvetica, sans-serif; }
header { border-bottom: 2px solid #111; padding-bottom: 6px; margin-bottom: 10px; }
h1 { font-size: 18px; margin: 0 0 4px; }
h2 { font-size: 13px; margin: 16px 0 6px; break-after: avoid; }
h3 { font-size: 11px; margin: 10px 0 4px; break-after: avoid; }
.meta { display: flex; flex-wrap: wrap; gap: 4px 18px; color: #333; }
.meta b { color: #111; }
.cards { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; margin-bottom: 6px; }
.card { border: 1px solid #bbb; border-radius: 4px; padding: 5px 7px; break-inside: avoid; }
.label { color: #555; font-size: 10px; }
.value { font-size: 14px; font-weight: bold; }
.hint { color: #666; font-size: 9px; }
table { width: 100%; border-collapse: collapse; break-inside: auto; }
tr { break-inside: avoid; }
th, td { border-bottom: 1px solid #ddd; padding: 3px 5px; text-align: right; white-space: nowrap; }
th { background: #f2f2f2; font-size: 10px; }
.l { text-align: left; white-space: normal; }
.total td { font-weight: bold; border-top: 1.5px solid #111; }
.note { color: #444; font-size: 10px; margin: 4px 0 0; }
footer { margin-top: 18px; border-top: 1px solid #bbb; padding-top: 4px; color: #666; font-size: 9px; }
</style>
</head>
<body>
<header>
<h1>${e(page.heading)}</h1>
<div class="meta">
${page.meta.map((m) => `<span>${m}</span>`).join("\n")}
</div>
</header>
${page.body}
<footer>${e(page.footer)}</footer>
</body>
</html>`;
}
