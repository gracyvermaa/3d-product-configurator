import type { ConfiguratorConfiguration } from "../types/configurator";
import {
  calculatePrice,
  type PriceBreakdown,
} from "./pricing";
import {
  createMockConfigurationSnapshot,
  type MockConfigurationSnapshot,
} from "./mockConfiguration";

export interface EnquiryDetails {
  name: string;
  email: string;
  phone: string;
}

export interface MockCrmResponse {
  enquiryId: string;
  estimatedPrice: number;
  priceBreakdown: PriceBreakdown;
  received: {
    customer: EnquiryDetails;
    configuration: MockConfigurationSnapshot;
  };
}

let nextEnquiryNumber = 1;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateEnquiry(details: EnquiryDetails) {
  if (!details.name.trim()) throw new Error("Enter your name.");
  if (!emailPattern.test(details.email.trim())) throw new Error("Enter a valid email address.");

  const phoneDigits = details.phone.replace(/\D/g, "");
  if (phoneDigits.length < 7 || phoneDigits.length > 15) {
    throw new Error("Enter a phone number with 7 to 15 digits.");
  }
}

function simulateRequest() {
  return new Promise<void>((resolve) => {
    window.setTimeout(resolve, 300);
  });
}

export async function createMockEnquiry(
  details: EnquiryDetails,
  configuration: ConfiguratorConfiguration,
): Promise<MockCrmResponse> {
  validateEnquiry(details);
  await simulateRequest();

  const priceBreakdown = calculatePrice(configuration);
  const enquiryId = `MOCK-ENQ-${String(nextEnquiryNumber).padStart(4, "0")}`;
  nextEnquiryNumber += 1;

  return {
    enquiryId,
    estimatedPrice: priceBreakdown.total,
    priceBreakdown,
    received: {
      customer: {
        name: details.name.trim(),
        email: details.email.trim(),
        phone: details.phone.trim(),
      },
      configuration: createMockConfigurationSnapshot(configuration),
    },
  };
}
