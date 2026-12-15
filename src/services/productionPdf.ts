import { jsPDF } from "jspdf";
import { calculatePrice, formatINR } from "./pricing";
import {
  panelOptions,
  type ConfiguratorConfiguration,
  type DesignElement,
} from "../types/configurator";

const margin = 16;
const pageBottomMargin = 18;

function createRupeeSymbolImage() {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;

  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not prepare the PDF currency symbol.");

  context.font = '50px Arial, sans-serif';
  context.textBaseline = "alphabetic";
  context.fillStyle = "#242a31";
  context.fillText("₹", 2, 52);

  return canvas.toDataURL("image/png");
}

function getColorChannels(color: string) {
  const match = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(color);
  if (!match) return [0, 0, 0] as const;

  return [
    Number.parseInt(match[1], 16),
    Number.parseInt(match[2], 16),
    Number.parseInt(match[3], 16),
  ] as const;
}

function getDesignDetails(design: DesignElement) {
  if (design.type === "text") {
    const styles = [design.bold && "bold", design.italic && "italic"]
      .filter(Boolean)
      .join(", ");
    const styleText = styles ? `; ${styles}` : "";

    return [
      `Text: ${design.text}`,
      `Font: ${design.fontFamily}, ${design.fontSize}px, ${design.color}${styleText}`,
    ];
  }

  return [
    `Image / logo: ${design.fileName}`,
    `Design size: ${Math.round(design.width)} × ${Math.round(design.height)} px`,
    `Image aspect ratio: ${design.aspectRatio.toFixed(2)}:1`,
  ];
}

export function downloadProductionPdf(
  configuration: ConfiguratorConfiguration,
  previewImage?: string,
) {
  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const contentWidth = pageWidth - margin * 2;
  const price = calculatePrice(configuration);
  const rupeeSymbol = createRupeeSymbolImage();
  let y = 18;
  let previewIncluded = false;

  function ensureSpace(height: number) {
    if (y + height > pageHeight - pageBottomMargin) {
      pdf.addPage();
      y = 18;
    }
  }

  function addParagraph(
    text: string,
    options: { fontSize?: number; bold?: boolean; indent?: number; gapAfter?: number } = {},
  ) {
    const fontSize = options.fontSize ?? 10;
    const indent = options.indent ?? 0;
    const lineHeight = fontSize * 0.45;
    pdf.setFont("helvetica", options.bold ? "bold" : "normal");
    pdf.setFontSize(fontSize);
    const lines = pdf.splitTextToSize(text, contentWidth - indent);
    let lineIndex = 0;

    while (lineIndex < lines.length) {
      const availableLines = Math.floor((pageHeight - pageBottomMargin - y) / lineHeight);
      if (availableLines <= 0) {
        pdf.addPage();
        y = 18;
        continue;
      }

      const nextLineIndex = Math.min(lineIndex + availableLines, lines.length);
      const pageLines = lines.slice(lineIndex, nextLineIndex);
      pdf.text(pageLines, margin + indent, y);
      y += pageLines.length * lineHeight;
      lineIndex = nextLineIndex;

      if (lineIndex < lines.length) {
        pdf.addPage();
        y = 18;
      }
    }

    y += options.gapAfter ?? 1;
  }

  function addSectionTitle(title: string) {
    ensureSpace(11);
    y += 2;
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(13);
    pdf.setTextColor(36, 42, 49);
    pdf.text(title, margin, y);
    y += 6;
  }

  function addPriceLine(label: string, amount: number, bold = false) {
    const formattedAmount = formatINR(amount).replace(/[^\d,.-]/g, "");
    const fontSize = bold ? 11 : 10;
    const lineHeight = fontSize * 0.45;
    pdf.setFont("helvetica", bold ? "bold" : "normal");
    pdf.setFontSize(fontSize);
    pdf.setTextColor(36, 42, 49);
    const labelWidth = contentWidth - 38;
    const labelLines = pdf.splitTextToSize(label, labelWidth);
    const amountWidth = pdf.getTextWidth(formattedAmount);
    const symbolWidth = 3.6;
    const symbolGap = 1;
    const amountX = pageWidth - margin - amountWidth;
    const symbolX = amountX - symbolGap - symbolWidth;

    ensureSpace(Math.max(labelLines.length * lineHeight, 5) + 2);
    pdf.text(labelLines, margin, y);
    pdf.addImage(rupeeSymbol, "PNG", symbolX, y - 3.1, symbolWidth, 3.6);
    pdf.text(formattedAmount, amountX, y);
    y += Math.max(labelLines.length * lineHeight, 5) + 2;
  }

  pdf.setProperties({
    title: "Tent Production Summary",
    subject: "Tent configuration and pricing",
  });
  pdf.setTextColor(36, 42, 49);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(22);
  pdf.text("Tent Production Summary", margin, y);
  y += 8;

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  pdf.setTextColor(92, 102, 108);
  pdf.text(`Generated: ${new Date().toLocaleString("en-IN")}`, margin, y);
  y += 7;

  if (previewImage) {
    try {
      const imageDimensions = pdf.getImageProperties(previewImage);
      const previewWidth = Math.min(115, contentWidth);
      const previewHeight = previewWidth * imageDimensions.height / imageDimensions.width;
      addSectionTitle("3D tent preview");
      ensureSpace(previewHeight + 3);
      pdf.addImage(previewImage, "PNG", margin, y, previewWidth, previewHeight);
      y += previewHeight + 2;
      previewIncluded = true;
    } catch {
      // The report remains useful when the WebGL canvas cannot be embedded.
    }
  }

  addSectionTitle("Configuration");
  addParagraph(`Selected tent size: ${configuration.selectedSize.replace("x", " × ")} ft`);
  addParagraph(`Global fabric color: ${configuration.globalColor.toUpperCase()}`);

  addSectionTitle("Panel colors");
  panelOptions.forEach((panel) => {
    const color = configuration.panelColors[panel.id];
    const channels = getColorChannels(color);
    ensureSpace(7);
    pdf.setFillColor(channels[0], channels[1], channels[2]);
    pdf.rect(margin, y - 3.5, 4, 4, "F");
    addParagraph(`${panel.label}: ${color.toUpperCase()}`, { indent: 7 });
  });

  addSectionTitle("Panel artwork");
  const hasArtwork = panelOptions.some(
    (panel) => configuration.panelDesigns[panel.id].length > 0,
  );
  if (!hasArtwork) {
    addParagraph("No panel artwork added.");
  } else {
    panelOptions.forEach((panel) => {
      const designs = configuration.panelDesigns[panel.id];
      addParagraph(panel.label, { fontSize: 11, bold: true, gapAfter: 1 });
      if (designs.length === 0) {
        addParagraph("No artwork", { indent: 4, gapAfter: 2 });
        return;
      }

      designs.forEach((design, index) => {
        addParagraph(`Design ${index + 1}`, { bold: true, indent: 4, gapAfter: 1 });
        getDesignDetails(design).forEach((detail) => {
          addParagraph(detail, { indent: 8, gapAfter: 1 });
        });
      });
      y += 1;
    });
  }

  addSectionTitle("Pricing breakdown");
  addPriceLine("Base price", price.basePrice);
  addPriceLine(
    `Panel color charges · ${price.customPanelColorCount} ${price.customPanelColorCount === 1 ? "panel" : "panels"}`,
    price.customPanelColorCharge,
  );
  addPriceLine(
    `Text design charges · ${price.textDesignCount} ${price.textDesignCount === 1 ? "item" : "items"}`,
    price.textDesignCharge,
  );
  addPriceLine(
    `Uploaded image charges · ${price.imageDesignCount} ${price.imageDesignCount === 1 ? "item" : "items"}`,
    price.imageDesignCharge,
  );
  addPriceLine("Final estimated total", price.total, true);

  const pageCount = pdf.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    pdf.setPage(page);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8);
    pdf.setTextColor(115, 123, 128);
    pdf.text(`Page ${page} of ${pageCount}`, pageWidth - margin, pageHeight - 8, {
      align: "right",
    });
  }

  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  pdf.save(`tent-production-summary-${configuration.selectedSize}-${timestamp}.pdf`);
  return { previewIncluded };
}
