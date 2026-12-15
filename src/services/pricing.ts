import {
  DEFAULT_FABRIC_COLOR,
  type ConfiguratorConfiguration,
  type TentSizeId,
} from "../types/configurator";

export const PRICING_RULES = {
  basePrices: {
    "5x5": 15000,
    "6.5x6.5": 22000,
    "8x8": 30000,
  } satisfies Record<TentSizeId, number>,
  defaultPanelColor: DEFAULT_FABRIC_COLOR,
  customPanelColorPerPanel: 500,
  textDesign: 750,
  uploadedImage: 1000,
} as const;

export interface PriceBreakdown {
  basePrice: number;
  customPanelColorCount: number;
  customPanelColorCharge: number;
  textDesignCount: number;
  textDesignCharge: number;
  imageDesignCount: number;
  imageDesignCharge: number;
  customizationTotal: number;
  total: number;
}

export function calculatePrice(configuration: ConfiguratorConfiguration): PriceBreakdown {
  const customPanelColorCount = Object.values(configuration.panelColors)
    .filter((color) => color.toLowerCase() !== PRICING_RULES.defaultPanelColor.toLowerCase())
    .length;
  const designs = Object.values(configuration.panelDesigns).flat();
  const textDesignCount = designs.filter((design) => design.type === "text").length;
  const imageDesignCount = designs.filter((design) => design.type === "image").length;
  const basePrice = PRICING_RULES.basePrices[configuration.selectedSize];
  const customPanelColorCharge = customPanelColorCount * PRICING_RULES.customPanelColorPerPanel;
  const textDesignCharge = textDesignCount * PRICING_RULES.textDesign;
  const imageDesignCharge = imageDesignCount * PRICING_RULES.uploadedImage;
  const customizationTotal = customPanelColorCharge + textDesignCharge + imageDesignCharge;

  return {
    basePrice,
    customPanelColorCount,
    customPanelColorCharge,
    textDesignCount,
    textDesignCharge,
    imageDesignCount,
    imageDesignCharge,
    customizationTotal,
    total: basePrice + customizationTotal,
  };
}

export function formatINR(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}
