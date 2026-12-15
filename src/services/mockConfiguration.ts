import type {
  ConfiguratorConfiguration,
  DesignFontFamily,
  DesignElement,
  PanelColors,
  PanelId,
  TentSizeId,
} from "../types/configurator";

type MockDesignSnapshot =
  | {
    type: "text";
    text: string;
    color: string;
    fontFamily: DesignFontFamily;
    fontSize: number;
    bold: boolean;
    italic: boolean;
    x: number;
    y: number;
    width: number;
    height: number;
  }
  | {
    type: "image";
    fileName: string;
    aspectRatio: number;
    x: number;
    y: number;
    width: number;
    height: number;
  };

export interface MockConfigurationSnapshot {
  selectedSize: TentSizeId;
  globalColor: string;
  panelColors: PanelColors;
  panelDesigns: Record<PanelId, MockDesignSnapshot[]>;
}

function createDesignSnapshot(design: DesignElement): MockDesignSnapshot {
  if (design.type === "text") {
    return {
      type: "text",
      text: design.text,
      color: design.color,
      fontFamily: design.fontFamily,
      fontSize: design.fontSize,
      bold: design.bold,
      italic: design.italic,
      x: design.x,
      y: design.y,
      width: design.width,
      height: design.height,
    };
  }

  return {
    type: "image",
    fileName: design.fileName,
    aspectRatio: design.aspectRatio,
    x: design.x,
    y: design.y,
    width: design.width,
    height: design.height,
  };
}

export function createMockConfigurationSnapshot(
  configuration: ConfiguratorConfiguration,
): MockConfigurationSnapshot {
  return {
    selectedSize: configuration.selectedSize,
    globalColor: configuration.globalColor,
    panelColors: { ...configuration.panelColors },
    panelDesigns: {
      front: configuration.panelDesigns.front.map(createDesignSnapshot),
      back: configuration.panelDesigns.back.map(createDesignSnapshot),
      left: configuration.panelDesigns.left.map(createDesignSnapshot),
      right: configuration.panelDesigns.right.map(createDesignSnapshot),
      roof: configuration.panelDesigns.roof.map(createDesignSnapshot),
    },
  };
}
