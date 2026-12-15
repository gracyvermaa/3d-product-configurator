import { useState, type FormEvent } from "react";
import type { ConfiguratorConfiguration } from "../types/configurator";
import { formatINR } from "../services/pricing";
import {
  createMockEnquiry,
  type EnquiryDetails,
  type MockCrmResponse,
} from "../services/mockCrm";

interface MockEnquiryFormProps {
  configuration: ConfiguratorConfiguration;
}

const emptyForm: EnquiryDetails = {
  name: "",
  email: "",
  phone: "",
};

function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : "The mock enquiry could not be created.";
}

function MockEnquiryForm({ configuration }: MockEnquiryFormProps) {
  const [form, setForm] = useState<EnquiryDetails>(emptyForm);
  const [response, setResponse] = useState<MockCrmResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setResponse(null);
    setErrorMessage("");
    setIsSubmitting(true);

    try {
      setResponse(await createMockEnquiry(form, configuration));
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setIsSubmitting(false);
    }
  }

  function updateField(field: keyof EnquiryDetails, value: string) {
    setForm((currentForm) => ({ ...currentForm, [field]: value }));
  }

  return (
    <section className="integration-card" aria-labelledby="crm-title">
      <div className="integration-heading">
        <div>
          <p className="eyebrow">LOCAL DEMO</p>
          <h2 id="crm-title">Request an enquiry</h2>
        </div>
        <span className="integration-badge">Mock CRM</span>
      </div>
      <p className="integration-description">
        Submit your configuration for a local demo response. No customer data leaves this browser.
      </p>

      <form className="enquiry-form" onSubmit={handleSubmit}>
        <label>
          <span>Name</span>
          <input
            type="text"
            autoComplete="name"
            value={form.name}
            onChange={(event) => updateField("name", event.target.value)}
            required
          />
        </label>
        <label>
          <span>Email</span>
          <input
            type="email"
            autoComplete="email"
            value={form.email}
            onChange={(event) => updateField("email", event.target.value)}
            required
          />
        </label>
        <label>
          <span>Phone</span>
          <input
            type="tel"
            autoComplete="tel"
            value={form.phone}
            onChange={(event) => updateField("phone", event.target.value)}
            required
          />
        </label>
        <button type="submit" className="commerce-button commerce-button-primary" disabled={isSubmitting}>
          {isSubmitting ? "Creating mock enquiry…" : "Send mock enquiry"}
        </button>
      </form>

      {response && (
        <div className="integration-result" role="status">
          <strong>Mock enquiry created: {response.enquiryId}</strong>
          <span>Estimated price: {formatINR(response.estimatedPrice)}</span>
          <span>Size: {response.received.configuration.selectedSize}; panel designs included.</span>
        </div>
      )}

      {errorMessage && <p className="integration-error" role="alert">{errorMessage}</p>}
    </section>
  );
}

export default MockEnquiryForm;
