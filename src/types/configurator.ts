export type PanelId = "front" | "back" | "left" | "right" | "roof";

export type PanelColors = Record<PanelId, string>;
export type TentSizeId = "5x5" | "6.5x6.5" | "8x8";

export type DesignFontFamily = "Arial" | "Georgia" | "Courier New";

export interface TextDesignElement {
  id: string;
  type: "text";
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  fontSize: number;
  fontFamily: DesignFontFamily;
  bold: boolean;
  italic: boolean;
}

export interface ImageDesignElement {
  id: string;
  type: "image";
  fileName: string;
  src: string;
  imageElement: HTMLImageElement;
  x: number;
  y: number;
  width: number;
  height: number;
  aspectRatio: number;
}

export type DesignElement = TextDesignElement | ImageDesignElement;
export type PanelDesigns = Record<PanelId, DesignElement[]>;

export interface ConfiguratorConfiguration {
  selectedSize: TentSizeId;
  globalColor: string;
  panelColors: PanelColors;
  panelDesigns: PanelDesigns;
}

export const DEFAULT_FABRIC_COLOR = "#F7F7F4";

export const PANEL_DESIGN_WIDTH = 1000;
export const PANEL_DESIGN_HEIGHT = 600;
export const PANEL_DESIGN_AREA = { x: 24, y: 24, width: 952, height: 552 };

export const panelOptions: { id: PanelId; label: string }[] = [
  { id: "front", label: "Front" },
  { id: "back", label: "Back" },
  { id: "left", label: "Left" },
  { id: "right", label: "Right" },
  { id: "roof", label: "Roof" },
];

export function createEmptyPanelDesigns(): PanelDesigns {
  return {
    front: [],
    back: [],
    left: [],
    right: [],
    roof: [],
  };
}
