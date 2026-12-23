import { receiptHtml, type PaperWidth, type Receipt } from "@/lib/receipt";

/**
 * Impressão do cupom pelo navegador: usa a impressora instalada no computador, como qualquer outra.
 * Para sair sem a janela de impressão, o Chrome abre com `--kiosk-printing` (ver a Central de Dúvidas).
 */

/** Preferências deste computador (a impressora é de cada máquina, não da conta). */
export interface PrintSettings {
  /** Largura da bobina, em mm. */
  width: PaperWidth;
  /** Imprime sozinho ao concluir a venda. */
  autoPrint: boolean;
  /** Página do tamanho do cupom; desligado = o tamanho de papel configurado na impressora. */
  fitPage: boolean;
}

export const DEFAULT_PRINT_SETTINGS: PrintSettings = {
  width: 80,
  autoPrint: false,
  fitPage: true,
};

const KEY = "impressao-cupom";

/** Lê o que estava salvo, ignorando o que não vale. */
export function parsePrintSettings(raw: string | null): PrintSettings {
  let saved: Partial<PrintSettings> = {};
  try {
    const value: unknown = raw ? JSON.parse(raw) : null;
    if (value && typeof value === "object") saved = value;
  } catch {
    // texto inválido: fica o padrão
  }
  return {
    width: saved.width === 58 ? 58 : DEFAULT_PRINT_SETTINGS.width,
    autoPrint: saved.autoPrint === true,
    fitPage: saved.fitPage !== false,
  };
}

export function loadPrintSettings(): PrintSettings {
  try {
    return parsePrintSettings(localStorage.getItem(KEY));
  } catch {
    return DEFAULT_PRINT_SETTINGS;
  }
}

export function savePrintSettings(settings: PrintSettings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // sem armazenamento: vale só nesta visita
  }
}

const PX_PER_MM = 96 / 25.4;

/**
 * Altura da página para o conteúdo (px), em mm, com uma folga para a guilhotina. Nunca menor que a
 * largura da bobina: página mais larga que alta o navegador trata como paisagem e imprime o cupom
 * deitado (acontecia com o recibo de fiado, que é curto).
 */
export function pageHeightMm(contentPx: number, widthMm: number): number {
  return Math.max(widthMm + 10, Math.ceil(contentPx / PX_PER_MM) + 4);
}

/**
 * Imprime uma página pronta (relatório em A4, com o próprio `@page`) num quadro escondido. O
 * navegador abre a janela de impressão, que também deixa salvar em PDF.
 */
export function printHtml(html: string) {
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.dataset.report = "true";
  Object.assign(frame.style, {
    position: "fixed",
    left: "-10000px",
    top: "0",
    width: "210mm",
    height: "10px",
    border: "0",
  });
  frame.srcdoc = html;
  frame.onload = () => {
    const win = frame.contentWindow;
    if (!win) return frame.remove();
    const cleanUp = () => frame.remove();
    win.addEventListener("afterprint", () => setTimeout(cleanUp, 500));
    setTimeout(cleanUp, 120_000);
    win.focus();
    win.print();
  };
  document.body.appendChild(frame);
}

/** Abre a impressão só do cupom, num quadro escondido (a tela do sistema não sai no papel). */
export function printReceipt(receipt: Receipt, settings: PrintSettings = loadPrintSettings()) {
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.dataset.receipt = "true";
  Object.assign(frame.style, {
    position: "fixed",
    left: "-10000px",
    top: "0",
    width: `${settings.width}mm`,
    height: "10px",
    border: "0",
  });
  frame.srcdoc = receiptHtml(receipt, settings.width);
  frame.onload = () => {
    const win = frame.contentWindow;
    const doc = frame.contentDocument;
    if (!win || !doc) return frame.remove();
    if (settings.fitPage) {
      const style = doc.createElement("style");
      style.textContent = `@page { size: ${settings.width}mm ${pageHeightMm(doc.body.scrollHeight, settings.width)}mm; margin: 0; }`;
      doc.head.appendChild(style);
    }
    const cleanUp = () => frame.remove();
    win.addEventListener("afterprint", () => setTimeout(cleanUp, 500));
    // Se o navegador não avisar o fim da impressão, o quadro não fica para sempre.
    setTimeout(cleanUp, 120_000);
    win.focus();
    win.print();
  };
  document.body.appendChild(frame);
}
