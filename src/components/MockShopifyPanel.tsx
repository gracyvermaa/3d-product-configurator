import { useState } from "react";
import type { ConfiguratorConfiguration } from "../types/configurator";
import { formatINR } from "../services/pricing";
import {
  createMockCartItem,
  fetchAvailableTentProducts,
  fetchTentProductDetails,
  type MockCartItem,
  type MockTentProduct,
} from "../services/mockShopify";

interface MockShopifyPanelProps {
  configuration: ConfiguratorConfiguration;
}

type ShopifyOperation = "idle" | "products" | "details" | "cart";

function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : "The mock Shopify request failed.";
}

function MockShopifyPanel({ configuration }: MockShopifyPanelProps) {
  const [products, setProducts] = useState<MockTentProduct[] | null>(null);
  const [productDetails, setProductDetails] = useState<MockTentProduct | null>(null);
  const [cartItem, setCartItem] = useState<MockCartItem | null>(null);
  const [operation, setOperation] = useState<ShopifyOperation>("idle");
  const [errorMessage, setErrorMessage] = useState("");
  const detailsMatchSize = productDetails?.size === configuration.selectedSize;

  async function loadProducts() {
    setOperation("products");
    setErrorMessage("");
    try {
      setProducts(await fetchAvailableTentProducts());
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setOperation("idle");
    }
  }

  async function loadProductDetails() {
    setOperation("details");
    setErrorMessage("");
    try {
      setProductDetails(await fetchTentProductDetails(configuration.selectedSize));
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setOperation("idle");
    }
  }

  async function addToCart() {
    setOperation("cart");
    setErrorMessage("");
    try {
      setCartItem(await createMockCartItem(configuration));
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setOperation("idle");
    }
  }

  return (
    <section className="integration-card" aria-labelledby="shopify-title">
      <div className="integration-heading">
        <div>
          <p className="eyebrow">LOCAL DEMO</p>
          <h2 id="shopify-title">Mock Shopify</h2>
        </div>
        <span className="integration-badge">No external API</span>
      </div>
      <p className="integration-description">
        Fetch the local tent catalog, inspect the selected size, and add this configuration to a mock cart.
      </p>

      <div className="integration-actions">
        <button
          type="button"
          className="commerce-button"
          onClick={loadProducts}
          disabled={operation !== "idle"}
        >
          {operation === "products" ? "Fetching products…" : "Fetch products"}
        </button>
        <button
          type="button"
          className="commerce-button"
          onClick={loadProductDetails}
          disabled={operation !== "idle" || !products}
        >
          {operation === "details" ? "Fetching details…" : `Fetch ${configuration.selectedSize} details`}
        </button>
      </div>

      {products && (
        <ul className="product-list" aria-label="Mock tent products">
          {products.map((product) => (
            <li key={product.id}>
              <span>{product.title}</span>
              <strong>{formatINR(product.basePrice)}</strong>
            </li>
          ))}
        </ul>
      )}

      {detailsMatchSize && productDetails && (
        <div className="product-details">
          <strong>{productDetails.title}</strong>
          <span>{productDetails.description}</span>
          <span>Base price: {formatINR(productDetails.basePrice)}</span>
        </div>
      )}

      <button
        type="button"
        className="commerce-button commerce-button-primary"
        onClick={addToCart}
        disabled={operation !== "idle" || !products || !detailsMatchSize}
      >
        {operation === "cart" ? "Adding to mock cart…" : "Add configuration to mock cart"}
      </button>

      {cartItem && (
        <div className="integration-result" role="status">
          <strong>Mock cart item created</strong>
          <span>{cartItem.product.title} · {formatINR(cartItem.price)}</span>
          <span>
            {Object.entries(cartItem.configuration.panelDesigns)
              .filter(([, designs]) => designs.length > 0)
              .map(([panel, designs]) => `${panel}: ${designs.length} design(s)`)
              .join(" · ") || "No panel artwork"}
          </span>
        </div>
      )}

      {errorMessage && <p className="integration-error" role="alert">{errorMessage}</p>}
      <p className="integration-note">This cart is temporary and exists only in this browser session.</p>
    </section>
  );
}

export default MockShopifyPanel;
