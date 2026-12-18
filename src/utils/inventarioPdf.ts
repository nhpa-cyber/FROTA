import { jsPDF } from 'jspdf';
import { InventarioCategoria, InventarioUnidade } from '../types/fleet';

export interface InventarioPdfItem {
  id: string;
  descricao: string;
  categoria: InventarioCategoria;
  codigo: string;
  localizacao: string;
  quantidade: number;
  unidade: InventarioUnidade;
  estoqueMinimo: number;
  observacoes: string;
  fotoDataUrl?: string;
  updatedAtIso?: string;
}

export interface InventarioPdfBoxSummary {
  nome: string;
  resumo: string;
  totalItens: number;
  totalUnidades: number;
}

export interface InventarioPdfReportConfig {
  titulo: string;
  responsavel: string;
  unidadeFilial: string;
  dataLevantamento: string;
  observacoesGerais: string;
  resumoTitulo?: string;
  resumoInicial?: string;
  boxSummaries?: InventarioPdfBoxSummary[];
  incluirFotos: boolean;
  agruparPorCategoria: boolean;
}

interface PreparedImage {
  dataUrl: string;
  width: number;
  height: number;
}

function formatBrDate(isoDate?: string): string {
  if (!isoDate) return new Date().toLocaleDateString('pt-BR');
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (match) return `${match[3]}/${match[2]}/${match[1]}`;
  const d = new Date(isoDate);
  if (!Number.isNaN(d.getTime())) return d.toLocaleDateString('pt-BR');
  return isoDate;
}

function getStockStatusLabel(quantidade: number, estoqueMinimo: number): {
  label: string;
  rgb: [number, number, number];
} {
  if (quantidade <= 0) {
    return { label: 'Zerado', rgb: [190, 18, 60] };
  }
  if (estoqueMinimo > 0 && quantidade <= estoqueMinimo) {
    return { label: 'Estoque Baixo', rgb: [180, 83, 9] };
  }
  return { label: 'Disponível', rgb: [4, 120, 87] };
}

async function prepareImageForPdf(dataUrl: string): Promise<PreparedImage | null> {
  if (!dataUrl || !dataUrl.startsWith('data:image/')) return null;

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const w = img.naturalWidth || 800;
        const h = img.naturalHeight || 600;
        const maxDim = 900;
        const scale = Math.min(1, maxDim / Math.max(w, h));
        const targetW = Math.max(1, Math.round(w * scale));
        const targetH = Math.max(1, Math.round(h * scale));

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);

        resolve({
          dataUrl: canvas.toDataURL('image/jpeg', 0.85),
          width: targetW,
          height: targetH,
        });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

function sanitizeFileName(raw: string): string {
  const clean = raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
  return clean || 'levantamento_inventario';
}

function parseSummaryLine(line: string): { label: string; qty: string | null } {
  const pipeIdx = line.lastIndexOf('|');
  if (pipeIdx > 0) {
    const label = line.slice(0, pipeIdx).trim();
    const qty = line.slice(pipeIdx + 1).trim();
    if (label && qty) return { label, qty };
  }
  const numMatch = /^(.*?)\s+(\d+)\s*$/.exec(line);
  if (numMatch) {
    return { label: numMatch[1].trim(), qty: numMatch[2] };
  }
  return { label: line, qty: null };
}

export async function generateInventarioPdf(
  items: InventarioPdfItem[],
  config: InventarioPdfReportConfig
): Promise<void> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const usableWidth = pageWidth - marginX * 2;
  const bottomLimit = pageHeight - 18;

  const preparedImages = new Map<string, PreparedImage>();
  if (config.incluirFotos) {
    await Promise.all(
      items.map(async (item) => {
        if (!item.fotoDataUrl) return;
        const prepared = await prepareImageForPdf(item.fotoDataUrl);
        if (prepared) preparedImages.set(item.id, prepared);
      })
    );
  }

  const totalUnits = items.reduce((sum, item) => sum + (Number(item.quantidade) || 0), 0);
  const categoriesCount = new Set(items.map((i) => i.categoria)).size;
  const titulo = config.titulo.trim() || 'Levantamento de Estoque e Inventário';
  const dataFmt = formatBrDate(config.dataLevantamento);

  const drawContinuedHeader = (): number => {
    doc.setFillColor(241, 245, 249);
    doc.rect(marginX, 11, usableWidth, 8, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(1, 36, 153);
    doc.text(titulo, marginX + 3, 16.2);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.text(`Data: ${dataFmt}`, pageWidth - marginX - 3, 16.2, { align: 'right' });
    return 24;
  };

  const drawMainHeader = (): number => {
    doc.setFillColor(1, 36, 153);
    doc.roundedRect(marginX, 12, usableWidth, 23, 2.5, 2.5, 'F');

    doc.setTextColor(147, 197, 253);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.text('PAU BRASIL — GESTÃO DE FROTAS E OFICINA', marginX + 5, 18.5);

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    const titleLines = doc.splitTextToSize(titulo, usableWidth - 10);
    doc.text(titleLines[0] || titulo, marginX + 5, 25.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(219, 234, 254);
    doc.text(
      `Data: ${dataFmt}   ·   ${items.length} item(ns)   ·   ${totalUnits} unidade(s)   ·   ${categoriesCount} categoria(s)`,
      marginX + 5,
      31.2
    );

    let y = 39;

    const unidadeTrim = config.unidadeFilial.trim();
    const respTrim = config.responsavel.trim();
    const hasTopLine = Boolean(unidadeTrim) || Boolean(respTrim);
    const obsLines = config.observacoesGerais.trim()
      ? doc.splitTextToSize(`Observações: ${config.observacoesGerais.trim()}`, usableWidth - 8)
      : [];

    const boxSummaries = config.boxSummaries ?? [];

    if (boxSummaries.length > 0) {
      if (hasTopLine || obsLines.length > 0) {
        const obsH = obsLines.length > 0 ? obsLines.length * 4 + 3 : 0;
        const metaH = (hasTopLine ? 9 : 2) + obsH;
        doc.setFillColor(238, 244, 252);
        doc.setDrawColor(203, 213, 225);
        doc.roundedRect(marginX, y, usableWidth, metaH, 2, 2, 'FD');

        let metaY = y + 6;
        if (hasTopLine) {
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(8.2);
          doc.setTextColor(1, 36, 153);
          if (unidadeTrim && respTrim) {
            doc.text(`Unidade: ${unidadeTrim}`, marginX + 4, metaY);
            doc.text(`Responsável: ${respTrim}`, marginX + usableWidth / 2, metaY);
          } else if (unidadeTrim) {
            doc.text(`Unidade: ${unidadeTrim}`, marginX + 4, metaY);
          } else if (respTrim) {
            doc.text(`Responsável: ${respTrim}`, marginX + 4, metaY);
          }
          metaY += 5;
        }
        if (obsLines.length > 0) {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8);
          doc.setTextColor(51, 65, 85);
          doc.text(obsLines, marginX + 4, metaY);
        }
        y += metaH + 4;
      }

      // Box Summaries Title Bar
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(2, 49, 204);
      doc.text((config.resumoTitulo ?? 'RESUMO POR CAIXA:').trim(), marginX, y + 3.5);
      y += 6;

      for (const box of boxSummaries) {
        const bodyText = box.resumo.trim() || 'Sem descrição preenchida para esta caixa.';
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.3);
        const textLines = doc.splitTextToSize(bodyText, usableWidth - 10);
        const boxCardH = 8.5 + textLines.length * 4.2 + 3;

        if (y + boxCardH > bottomLimit) {
          doc.addPage();
          y = drawContinuedHeader();
        }

        doc.setFillColor(248, 250, 252);
        doc.setDrawColor(203, 213, 225);
        doc.roundedRect(marginX, y, usableWidth, boxCardH, 2, 2, 'FD');

        // Top strip of box card
        doc.setFillColor(238, 244, 252);
        doc.rect(marginX + 0.3, y + 0.3, usableWidth - 0.6, 6.8, 'F');
        doc.setDrawColor(226, 232, 240);
        doc.line(marginX, y + 7.1, marginX + usableWidth, y + 7.1);

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.8);
        doc.setTextColor(1, 36, 153);
        doc.text(box.nome, marginX + 4, y + 4.9);

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.8);
        doc.setTextColor(2, 49, 204);
        doc.text(
          `${box.totalItens} foto(s)/item(ns) · ${box.totalUnidades} un`,
          marginX + usableWidth - 4,
          y + 4.9,
          { align: 'right' }
        );

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.3);
        doc.setTextColor(30, 41, 59);
        doc.text(textLines, marginX + 4, y + 11.2);

        y += boxCardH + 3.5;
      }

      y += 2;
      return y;
    }

    const resumoLines = (config.resumoInicial ?? '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    if (hasTopLine || obsLines.length > 0 || resumoLines.length > 0) {
      const resumoTitle = (config.resumoTitulo ?? 'RESUMO DO LEVANTAMENTO:').trim();
      const topLineHeight = hasTopLine ? 9 : 2;
      const obsHeight = obsLines.length > 0 ? obsLines.length * 4 + 3 : 0;

      const totalSummaryRows = Math.ceil(resumoLines.length / 2);
      const maxRowsFirstBox = Math.floor((bottomLimit - y - topLineHeight - obsHeight - 10) / 5.4);
      const rowsInFirstBox = Math.min(totalSummaryRows, Math.max(0, maxRowsFirstBox));
      const summarySectionH =
        resumoLines.length > 0 ? 7 + rowsInFirstBox * 5.4 + 2 : 0;
      const firstBoxHeight = topLineHeight + summarySectionH + (totalSummaryRows <= rowsInFirstBox ? obsHeight : 0) + 2;

      doc.setFillColor(238, 244, 252);
      doc.setDrawColor(203, 213, 225);
      doc.roundedRect(marginX, y, usableWidth, firstBoxHeight, 2, 2, 'FD');

      let innerY = y + 6;
      if (hasTopLine) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.2);
        doc.setTextColor(1, 36, 153);
        if (unidadeTrim && respTrim) {
          doc.text(`Unidade: ${unidadeTrim}`, marginX + 4, innerY);
          doc.text(`Responsável: ${respTrim}`, marginX + usableWidth / 2, innerY);
        } else if (unidadeTrim) {
          doc.text(`Unidade: ${unidadeTrim}`, marginX + 4, innerY);
        } else if (respTrim) {
          doc.text(`Responsável: ${respTrim}`, marginX + 4, innerY);
        }
        innerY += 4.5;
      }

      if (resumoLines.length > 0) {
        if (hasTopLine) {
          doc.setDrawColor(203, 213, 225);
          doc.line(marginX + 4, innerY - 1.5, marginX + usableWidth - 4, innerY - 1.5);
        }

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.8);
        doc.setTextColor(2, 49, 204);
        doc.text(resumoTitle, marginX + 4, innerY + 2.5);
        innerY += 6.5;

        const colHalfW = (usableWidth - 14) / 2;
        const firstBoxItemLimit = rowsInFirstBox * 2;
        const firstBatch = resumoLines.slice(0, firstBoxItemLimit);

        firstBatch.forEach((line, idx) => {
          const col = idx % 2;
          const row = Math.floor(idx / 2);
          const cellX = marginX + 4 + col * (colHalfW + 6);
          const cellY = innerY + row * 5.4;

          const parsed = parseSummaryLine(line);
          const labelMaxW = parsed.qty ? colHalfW - 18 : colHalfW - 2;
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8.1);
          const wrapped = doc.splitTextToSize(`• ${parsed.label}`, labelMaxW);
          let labelText = wrapped[0] || `• ${parsed.label}`;
          if (wrapped.length > 1) {
            labelText = `${labelText.slice(0, Math.max(4, labelText.length - 3))}...`;
          }
          doc.setTextColor(30, 41, 59);
          doc.text(labelText, cellX, cellY);

          if (parsed.qty) {
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(8.3);
            doc.setTextColor(1, 36, 153);
            doc.text(parsed.qty, cellX + colHalfW, cellY, { align: 'right' });
          }
        });

        innerY += rowsInFirstBox * 5.4 + 1.5;
      }

      if (totalSummaryRows <= rowsInFirstBox && obsLines.length > 0) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(51, 65, 85);
        doc.text(obsLines, marginX + 4, innerY + 1);
      }

      y += firstBoxHeight + 5;

      if (totalSummaryRows > rowsInFirstBox) {
        const remainingLines = resumoLines.slice(rowsInFirstBox * 2);
        const colHalfW = (usableWidth - 14) / 2;
        doc.addPage();
        y = drawContinuedHeader();

        const remRows = Math.ceil(remainingLines.length / 2);
        const remBoxH = 8 + remRows * 5.4 + obsHeight;
        doc.setFillColor(238, 244, 252);
        doc.setDrawColor(203, 213, 225);
        doc.roundedRect(marginX, y, usableWidth, remBoxH, 2, 2, 'FD');

        let remY = y + 6;
        remainingLines.forEach((line, idx) => {
          const col = idx % 2;
          const row = Math.floor(idx / 2);
          const cellX = marginX + 4 + col * (colHalfW + 6);
          const cellY = remY + row * 5.4;
          const parsed = parseSummaryLine(line);
          const labelMaxW = parsed.qty ? colHalfW - 18 : colHalfW - 2;
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8.1);
          const wrapped = doc.splitTextToSize(`• ${parsed.label}`, labelMaxW);
          let labelText = wrapped[0] || `• ${parsed.label}`;
          if (wrapped.length > 1) {
            labelText = `${labelText.slice(0, Math.max(4, labelText.length - 3))}...`;
          }
          doc.setTextColor(30, 41, 59);
          doc.text(labelText, cellX, cellY);
          if (parsed.qty) {
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(8.3);
            doc.setTextColor(1, 36, 153);
            doc.text(parsed.qty, cellX + colHalfW, cellY, { align: 'right' });
          }
        });
        remY += remRows * 5.4 + 2;
        if (obsLines.length > 0) {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8);
          doc.setTextColor(51, 65, 85);
          doc.text(obsLines, marginX + 4, remY);
        }
        y += remBoxH + 5;
      }
    }

    return y;
  };

  let cursorY = drawMainHeader();

  const ensureSpace = (neededHeight: number) => {
    if (cursorY + neededHeight > bottomLimit) {
      doc.addPage();
      cursorY = drawContinuedHeader();
    }
  };

  // Group items if requested
  const groups: { label: string; entries: InventarioPdfItem[] }[] = [];
  if (config.agruparPorCategoria) {
    const byCat = new Map<string, InventarioPdfItem[]>();
    for (const item of items) {
      const list = byCat.get(item.categoria) ?? [];
      list.push(item);
      byCat.set(item.categoria, list);
    }
    for (const [cat, entries] of byCat.entries()) {
      groups.push({ label: cat, entries });
    }
  } else {
    groups.push({ label: 'Itens do Levantamento', entries: items });
  }

  let globalIndex = 0;

  for (const group of groups) {
    const groupUnits = group.entries.reduce((s, e) => s + (Number(e.quantidade) || 0), 0);
    ensureSpace(14);

    // Category / Group Header
    doc.setFillColor(2, 49, 204);
    doc.roundedRect(marginX, cursorY, usableWidth, 7.5, 1.5, 1.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(255, 255, 255);
    doc.text(group.label, marginX + 3.5, cursorY + 5.1);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(219, 234, 254);
    doc.text(
      `${group.entries.length} item(ns) · ${groupUnits} unidade(s)`,
      pageWidth - marginX - 3.5,
      cursorY + 5.1,
      { align: 'right' }
    );
    cursorY += 10.5;

    if (config.incluirFotos) {
      // 2-column visual card layout
      const colGap = 5;
      const cardWidth = (usableWidth - colGap) / 2;
      const photoHeight = 38;

      for (let i = 0; i < group.entries.length; i += 2) {
        const pair = [group.entries[i], group.entries[i + 1]].filter(
          (x): x is InventarioPdfItem => Boolean(x)
        );

        const metrics = pair.map((item) => {
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(9.5);
          const descLines = doc.splitTextToSize(item.descricao || 'Item sem descrição', cardWidth - 7);
          const clampedDesc = descLines.slice(0, 2);

          const metaParts: string[] = [item.categoria];
          if (item.codigo) metaParts.push(`Cód: ${item.codigo}`);
          if (item.localizacao) metaParts.push(item.localizacao);
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7.5);
          const metaLines = doc.splitTextToSize(metaParts.join(' · '), cardWidth - 7).slice(0, 2);

          const obsLines = item.observacoes.trim()
            ? doc.splitTextToSize(item.observacoes.trim(), cardWidth - 7).slice(0, 2)
            : [];

          const bodyHeight =
            4 +
            clampedDesc.length * 4.2 +
            1.5 +
            metaLines.length * 3.4 +
            (obsLines.length > 0 ? 1.5 + obsLines.length * 3.4 : 0) +
            10;

          return {
            item,
            clampedDesc,
            metaLines,
            obsLines,
            totalHeight: photoHeight + bodyHeight,
          };
        });

        const rowHeight = Math.max(...metrics.map((m) => m.totalHeight));
        ensureSpace(rowHeight + 4);

        metrics.forEach((m, colIdx) => {
          globalIndex += 1;
          const x = marginX + colIdx * (cardWidth + colGap);
          const y = cursorY;

          // Card outline
          doc.setFillColor(255, 255, 255);
          doc.setDrawColor(203, 213, 225);
          doc.roundedRect(x, y, cardWidth, rowHeight, 2, 2, 'FD');

          // Photo box
          doc.setFillColor(248, 250, 252);
          doc.rect(x + 0.4, y + 0.4, cardWidth - 0.8, photoHeight, 'F');

          const img = preparedImages.get(m.item.id);
          if (img) {
            const maxW = cardWidth - 2;
            const maxH = photoHeight - 2;
            const ratio = Math.min(maxW / img.width, maxH / img.height);
            const drawW = img.width * ratio;
            const drawH = img.height * ratio;
            const imgX = x + (cardWidth - drawW) / 2;
            const imgY = y + (photoHeight - drawH) / 2;
            doc.addImage(img.dataUrl, 'JPEG', imgX, imgY, drawW, drawH);
          } else {
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(8);
            doc.setTextColor(148, 163, 184);
            doc.text('Sem foto anexada', x + cardWidth / 2, y + photoHeight / 2 + 1, {
              align: 'center',
            });
          }

          // Item index badge
          doc.setFillColor(1, 36, 153);
          doc.roundedRect(x + 2.5, y + 2.5, 9, 4.8, 1, 1, 'F');
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(7.2);
          doc.setTextColor(255, 255, 255);
          doc.text(`#${globalIndex}`, x + 7, y + 5.9, { align: 'center' });

          // Divider below photo
          doc.setDrawColor(226, 232, 240);
          doc.line(x, y + photoHeight, x + cardWidth, y + photoHeight);

          // Text content
          let textY = y + photoHeight + 4.8;
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(9.5);
          doc.setTextColor(1, 36, 153);
          doc.text(m.clampedDesc, x + 3.5, textY);
          textY += m.clampedDesc.length * 4.2 + 1.2;

          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7.5);
          doc.setTextColor(71, 85, 105);
          doc.text(m.metaLines, x + 3.5, textY);
          textY += m.metaLines.length * 3.4;

          if (m.obsLines.length > 0) {
            textY += 1.5;
            doc.setTextColor(51, 65, 85);
            doc.text(m.obsLines, x + 3.5, textY);
          }

          // Footer strip inside card
          const footerTop = y + rowHeight - 8.5;
          doc.setFillColor(248, 250, 252);
          doc.rect(x + 0.4, footerTop, cardWidth - 0.8, 8.1, 'F');
          doc.setDrawColor(226, 232, 240);
          doc.line(x, footerTop, x + cardWidth, footerTop);

          doc.setFont('helvetica', 'bold');
          doc.setFontSize(9);
          doc.setTextColor(2, 49, 204);
          doc.text(
            `Qtd: ${m.item.quantidade} ${m.item.unidade}`,
            x + 3.5,
            footerTop + 5.4
          );

          const status = getStockStatusLabel(m.item.quantidade, m.item.estoqueMinimo);
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(7.8);
          doc.setTextColor(status.rgb[0], status.rgb[1], status.rgb[2]);
          doc.text(status.label, x + cardWidth - 3.5, footerTop + 5.4, { align: 'right' });
        });

        cursorY += rowHeight + 4.5;
      }
    } else {
      // Compact table layout without photos
      const colWidths = [9, 64, 34, 33, 22, 20];
      const drawTableHeader = () => {
        ensureSpace(9);
        doc.setFillColor(241, 245, 249);
        doc.setDrawColor(203, 213, 225);
        doc.rect(marginX, cursorY, usableWidth, 7, 'FD');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.8);
        doc.setTextColor(15, 23, 42);
        const headers = ['#', 'Descrição / Observações', 'Localização', 'Código', 'Qtd.', 'Situação'];
        let hx = marginX;
        headers.forEach((h, idx) => {
          const align = idx === 4 ? 'right' : 'left';
          const tx = align === 'right' ? hx + colWidths[idx] - 2 : hx + 2;
          doc.text(h, tx, cursorY + 4.7, { align });
          hx += colWidths[idx];
        });
        cursorY += 7;
      };

      drawTableHeader();

      for (const item of group.entries) {
        globalIndex += 1;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.2);
        const descLines = doc.splitTextToSize(item.descricao || 'Item sem descrição', colWidths[1] - 4);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.2);
        const obsLines = item.observacoes.trim()
          ? doc.splitTextToSize(item.observacoes.trim(), colWidths[1] - 4).slice(0, 2)
          : [];
        const locLines = doc.splitTextToSize(item.localizacao || '—', colWidths[2] - 4).slice(0, 2);

        const rowH = Math.max(
          8,
          descLines.length * 3.8 + (obsLines.length > 0 ? obsLines.length * 3.2 + 1 : 0) + 3.5,
          locLines.length * 3.5 + 3.5
        );

        if (cursorY + rowH > bottomLimit) {
          doc.addPage();
          cursorY = drawContinuedHeader();
          drawTableHeader();
        }

        doc.setFillColor(globalIndex % 2 === 0 ? 248 : 255, globalIndex % 2 === 0 ? 250 : 255, globalIndex % 2 === 0 ? 252 : 255);
        doc.setDrawColor(226, 232, 240);
        doc.rect(marginX, cursorY, usableWidth, rowH, 'FD');

        let cx = marginX;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.8);
        doc.setTextColor(71, 85, 105);
        doc.text(String(globalIndex), cx + 2, cursorY + 4.8);
        cx += colWidths[0];

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.2);
        doc.setTextColor(1, 36, 153);
        doc.text(descLines, cx + 2, cursorY + 4.6);
        if (obsLines.length > 0) {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7.2);
          doc.setTextColor(71, 85, 105);
          doc.text(obsLines, cx + 2, cursorY + 4.6 + descLines.length * 3.8 + 0.5);
        }
        cx += colWidths[1];

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.6);
        doc.setTextColor(51, 65, 85);
        doc.text(locLines, cx + 2, cursorY + 4.8);
        cx += colWidths[2];

        doc.text(item.codigo || '—', cx + 2, cursorY + 4.8);
        cx += colWidths[3];

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.2);
        doc.setTextColor(2, 49, 204);
        doc.text(`${item.quantidade} ${item.unidade}`, cx + colWidths[4] - 2, cursorY + 4.8, {
          align: 'right',
        });
        cx += colWidths[4];

        const status = getStockStatusLabel(item.quantidade, item.estoqueMinimo);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.4);
        doc.setTextColor(status.rgb[0], status.rgb[1], status.rgb[2]);
        doc.text(status.label, cx + 2, cursorY + 4.8);

        cursorY += rowH;
      }

      cursorY += 5;
    }
  }

  // Signature block on final page
  ensureSpace(24);
  cursorY += 4;
  const sigW = (usableWidth - 16) / 2;
  doc.setDrawColor(148, 163, 184);
  doc.line(marginX, cursorY + 10, marginX + sigW, cursorY + 10);
  doc.line(marginX + sigW + 16, cursorY + 10, marginX + sigW * 2 + 16, cursorY + 10);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Responsável: ${config.responsavel.trim() || '____________________________'}`,
    marginX + sigW / 2,
    cursorY + 14.5,
    { align: 'center' }
  );
  doc.text('Conferência / Gestão de Frota', marginX + sigW + 16 + sigW / 2, cursorY + 14.5, {
    align: 'center',
  });

  // Page numbers footer across all pages
  const pageCount = doc.getNumberOfPages();
  const generatedStamp = `${new Date().toLocaleDateString('pt-BR')} ${new Date().toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  })}`;

  for (let p = 1; p <= pageCount; p += 1) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.line(marginX, pageHeight - 13, pageWidth - marginX, pageHeight - 13);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(`Pau Brasil — Levantamento de Inventário · Emitido em ${generatedStamp}`, marginX, pageHeight - 8.5);
    doc.text(`Página ${p} de ${pageCount}`, pageWidth - marginX, pageHeight - 8.5, {
      align: 'right',
    });
  }

  const fileName = `${sanitizeFileName(titulo)}_${new Date().toISOString().slice(0, 10)}.pdf`;
  doc.save(fileName);
}
