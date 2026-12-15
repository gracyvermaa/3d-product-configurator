import type { ConfiguratorConfiguration, TentSizeId } from "../types/configurator";
import { calculatePrice, PRICING_RULES, type PriceBreakdown } from "./pricing";
import {
  createMockConfigurationSnapshot,
  type MockConfigurationSnapshot,
} from "./mockConfiguration";

export interface MockTentProduct {
  id: string;
  size: TentSizeId;
  title: string;
  description: string;
  basePrice: number;
}

export interface MockCartItem {
  id: string;
  product: MockTentProduct;
  quantity: 1;
  price: number;
  priceBreakdown: PriceBreakdown;
  configuration: MockConfigurationSnapshot;
}

const mockProducts: MockTentProduct[] = [
  {
    id: "tent-5x5",
    size: "5x5",
    title: "Custom canopy tent 5 × 5 ft",
    description: "Compact canopy for small events and outdoor spaces.",
    basePrice: PRICING_RULES.basePrices["5x5"],
  },
  {
    id: "tent-6-5x6-5",
    size: "6.5x6.5",
    title: "Custom canopy tent 6.5 × 6.5 ft",
    description: "Versatile canopy for everyday events and markets.",
    basePrice: PRICING_RULES.basePrices["6.5x6.5"],
  },
  {
    id: "tent-8x8",
    size: "8x8",
    title: "Custom canopy tent 8 × 8 ft",
    description: "Spacious canopy for larger events and gatherings.",
    basePrice: PRICING_RULES.basePrices["8x8"],
  },
];

function simulateRequest() {
  return new Promise<void>((resolve) => {
    window.setTimeout(resolve, 250);
  });
}

export async function fetchAvailableTentProducts(): Promise<MockTentProduct[]> {
  await simulateRequest();
  return mockProducts.map((product) => ({ ...product }));
}

export async function fetchTentProductDetails(size: TentSizeId): Promise<MockTentProduct> {
  await simulateRequest();
  const product = mockProducts.find((item) => item.size === size);
  if (!product) throw new Error("That tent size is not available in the mock catalog.");
  return { ...product };
}

export async function createMockCartItem(
  configuration: ConfiguratorConfiguration,
): Promise<MockCartItem> {
  await simulateRequest();
  const product = await fetchTentProductDetails(configuration.selectedSize);
  const priceBreakdown = calculatePrice(configuration);

  return {
    id: `MOCK-CART-${Date.now()}`,
    product,
    quantity: 1,
    price: priceBreakdown.total,
    priceBreakdown,
    configuration: createMockConfigurationSnapshot(configuration),
  };
}
