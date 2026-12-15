import type { ConfiguratorConfiguration } from "../types/configurator";
import { calculatePrice, formatINR, PRICING_RULES } from "../services/pricing";

interface PricingSummaryProps {
  configuration: ConfiguratorConfiguration;
}

function PricingSummary({ configuration }: PricingSummaryProps) {
  const price = calculatePrice(configuration);
  const tentSizeLabel = configuration.selectedSize.replace("x", " × ");

  return (
    <section className="pricing-card" aria-labelledby="pricing-title">
      <div className="pricing-heading">
        <div>
          <p className="eyebrow">YOUR ESTIMATE</p>
          <h2 id="pricing-title">Price summary</h2>
        </div>
        <strong className="pricing-total" aria-live="polite">{formatINR(price.total)}</strong>
      </div>

      <dl className="pricing-lines">
        <div className="pricing-line">
          <dt>Base price · {tentSizeLabel} ft</dt>
          <dd>{formatINR(price.basePrice)}</dd>
        </div>
        <div className="pricing-line">
          <dt>Custom panel colors · {price.customPanelColorCount}</dt>
          <dd>{formatINR(price.customPanelColorCharge)}</dd>
        </div>
        <div className="pricing-line">
          <dt>Text designs · {price.textDesignCount}</dt>
          <dd>{formatINR(price.textDesignCharge)}</dd>
        </div>
        <div className="pricing-line">
          <dt>Uploaded images / logos · {price.imageDesignCount}</dt>
          <dd>{formatINR(price.imageDesignCharge)}</dd>
        </div>
        <div className="pricing-line pricing-subtotal">
          <dt>Customization charges</dt>
          <dd>{formatINR(price.customizationTotal)}</dd>
        </div>
        <div className="pricing-line pricing-grand-total">
          <dt>Total price</dt>
          <dd>{formatINR(price.total)}</dd>
        </div>
      </dl>

      <p className="pricing-note">
        Estimate only: ₹{PRICING_RULES.customPanelColorPerPanel.toLocaleString("en-IN")} per
        non-default panel color, ₹{PRICING_RULES.textDesign.toLocaleString("en-IN")} per text
        object, and ₹{PRICING_RULES.uploadedImage.toLocaleString("en-IN")} per image or logo.
      </p>
    </section>
  );
}

export default PricingSummary;
