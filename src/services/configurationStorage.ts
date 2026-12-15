import {
  PANEL_DESIGN_AREA,
  type ConfiguratorConfiguration,
  type DesignElement,
  type ImageDesignElement,
  type PanelColors,
  type PanelDesigns,
  type PanelId,
  type TextDesignElement,
  type TentSizeId,
} from "../types/configurator";

export const CONFIGURATION_STORAGE_KEY = "tent-configurator";

type StoredImageDesign = Omit<ImageDesignElement, "imageElement">;
type StoredDesignElement = TextDesignElement | StoredImageDesign;

export interface SavedConfiguration {
  version: 1;
  selectedSize: TentSizeId;
  globalColor: string;
  panelColors: PanelColors;
  panelDesigns: Record<PanelId, StoredDesignElement[]>;
}

const panelIds: PanelId[] = ["front", "back", "left", "right", "roof"];
const tentSizes: TentSizeId[] = ["5x5", "6.5x6.5", "8x8"];
const fontFamilies = ["Arial", "Georgia", "Courier New"];
const colorPattern = /^#[\da-f]{6}$/i;
const imageDataPattern = /^data:image\/(?:png|jpeg|svg\+xml);base64,/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isValidBounds(value: Record<string, unknown>) {
  const { x, y, width, height } = value;
  if (!isFiniteNumber(x) || !isFiniteNumber(y)
    || !isFiniteNumber(width) || !isFiniteNumber(height)) {
    return false;
  }

  return width > 0
    && height > 0
    && x >= PANEL_DESIGN_AREA.x
    && y >= PANEL_DESIGN_AREA.y
    && x + width <= PANEL_DESIGN_AREA.x + PANEL_DESIGN_AREA.width
    && y + height <= PANEL_DESIGN_AREA.y + PANEL_DESIGN_AREA.height;
}

function isTextDesign(value: unknown): value is TextDesignElement {
  if (!isRecord(value)) return false;

  return value.type === "text"
    && typeof value.id === "string"
    && typeof value.text === "string"
    && isValidBounds(value)
    && colorPattern.test(String(value.color))
    && isFiniteNumber(value.fontSize)
    && value.fontSize >= 12
    && value.fontSize <= 100
    && typeof value.fontFamily === "string"
    && fontFamilies.includes(value.fontFamily)
    && typeof value.bold === "boolean"
    && typeof value.italic === "boolean";
}

function isImageDesign(value: unknown): value is StoredImageDesign {
  if (!isRecord(value)) return false;

  return value.type === "image"
    && typeof value.id === "string"
    && typeof value.fileName === "string"
    && typeof value.src === "string"
    && imageDataPattern.test(value.src)
    && isValidBounds(value)
    && isFiniteNumber(value.aspectRatio)
    && value.aspectRatio > 0;
}

function isPanelColors(value: unknown): value is PanelColors {
  if (!isRecord(value)) return false;
  return panelIds.every((panelId) => {
    const color = value[panelId];
    return typeof color === "string" && colorPattern.test(color);
  });
}

function isPanelDesigns(value: unknown): value is SavedConfiguration["panelDesigns"] {
  if (!isRecord(value)) return false;
  return panelIds.every((panelId) => {
    const designs = value[panelId];
    return Array.isArray(designs)
      && designs.every((design) => isTextDesign(design) || isImageDesign(design));
  });
}

function isSavedConfiguration(value: unknown): value is SavedConfiguration {
  return isRecord(value)
    && value.version === 1
    && typeof value.selectedSize === "string"
    && tentSizes.includes(value.selectedSize as TentSizeId)
    && typeof value.globalColor === "string"
    && colorPattern.test(value.globalColor)
    && isPanelColors(value.panelColors)
    && isPanelDesigns(value.panelDesigns);
}

function serializeDesign(design: DesignElement): StoredDesignElement {
  if (design.type === "text") return { ...design };

  const {
    id,
    type,
    fileName,
    src,
    x,
    y,
    width,
    height,
    aspectRatio,
  } = design;
  return { id, type, fileName, src, x, y, width, height, aspectRatio };
}

function serializePanel(panelDesigns: PanelDesigns, panelId: PanelId) {
  return panelDesigns[panelId].map(serializeDesign);
}

export function createSavedConfiguration(
  configuration: ConfiguratorConfiguration,
): SavedConfiguration {
  return {
    version: 1,
    selectedSize: configuration.selectedSize,
    globalColor: configuration.globalColor,
    panelColors: { ...configuration.panelColors },
    panelDesigns: {
      front: serializePanel(configuration.panelDesigns, "front"),
      back: serializePanel(configuration.panelDesigns, "back"),
      left: serializePanel(configuration.panelDesigns, "left"),
      right: serializePanel(configuration.panelDesigns, "right"),
      roof: serializePanel(configuration.panelDesigns, "roof"),
    },
  };
}

export function readSavedConfiguration(): {
  configuration: SavedConfiguration | null;
  error: string | null;
} {
  let savedJson: string | null;
  try {
    savedJson = window.localStorage.getItem(CONFIGURATION_STORAGE_KEY);
  } catch {
    return {
      configuration: null,
      error: "This browser could not read saved configurations.",
    };
  }

  if (!savedJson) return { configuration: null, error: null };

  let parsed: unknown;
  try {
    parsed = JSON.parse(savedJson);
  } catch {
    const clearError = clearSavedConfiguration();
    return {
      configuration: null,
      error: clearError
        ? `Saved configuration was invalid. ${clearError}`
        : "Saved configuration was invalid; default settings were loaded.",
    };
  }

  if (isSavedConfiguration(parsed)) {
    return { configuration: parsed, error: null };
  }

  const clearError = clearSavedConfiguration();
  return {
    configuration: null,
    error: clearError
      ? `Saved configuration was invalid. ${clearError}`
      : "Saved configuration was invalid; default settings were loaded.",
  };
}

async function restoreDesign(design: StoredDesignElement): Promise<DesignElement> {
  if (design.type === "text") return design;

  const imageElement = new Image();
  imageElement.src = design.src;
  try {
    await imageElement.decode();
  } catch {
    throw new Error(`Could not restore the uploaded image "${design.fileName}".`);
  }

  return { ...design, imageElement };
}

async function restorePanel(designs: StoredDesignElement[]) {
  return Promise.all(designs.map(restoreDesign));
}

export async function restoreSavedConfiguration(
  saved: SavedConfiguration,
): Promise<ConfiguratorConfiguration> {
  const panelDesigns: PanelDesigns = {
    front: await restorePanel(saved.panelDesigns.front),
    back: await restorePanel(saved.panelDesigns.back),
    left: await restorePanel(saved.panelDesigns.left),
    right: await restorePanel(saved.panelDesigns.right),
    roof: await restorePanel(saved.panelDesigns.roof),
  };

  return {
    selectedSize: saved.selectedSize,
    globalColor: saved.globalColor,
    panelColors: { ...saved.panelColors },
    panelDesigns,
  };
}

export function writeSavedConfiguration(serialized: string): string | null {
  try {
    window.localStorage.setItem(CONFIGURATION_STORAGE_KEY, serialized);
    return null;
  } catch {
    return "Could not save your design in this browser. Check available storage space.";
  }
}

export function clearSavedConfiguration(): string | null {
  try {
    window.localStorage.removeItem(CONFIGURATION_STORAGE_KEY);
    return null;
  } catch {
    return "Could not clear the saved configuration from this browser.";
  }
}
