import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Box, Check, ChevronDown, FileDown, RotateCcw, Ruler } from "lucide-react";
import TentViewer from "./three/TentViewer";
import PanelDesignEditor from "./editor/PanelDesignEditor";
import PricingSummary from "./components/PricingSummary";
import MockShopifyPanel from "./components/MockShopifyPanel";
import MockEnquiryForm from "./components/MockEnquiryForm";
import {
  DEFAULT_FABRIC_COLOR,
  createEmptyPanelDesigns,
  panelOptions,
  type ConfiguratorConfiguration,
  type PanelColors,
  type PanelDesigns,
  type PanelId,
  type TentSizeId,
} from "./types/configurator";
import {
  clearSavedConfiguration,
  createSavedConfiguration,
  readSavedConfiguration,
  restoreSavedConfiguration,
  writeSavedConfiguration,
} from "./services/configurationStorage";
import "./App.css";

const tentSizes = [
  { id: "5x5", label: "5 × 5 ft", modelUrl: "/models/panelized/Tent_5_5_panels.glb" },
  { id: "6.5x6.5", label: "6.5 × 6.5 ft", modelUrl: "/models/panelized/Tent_6_5_6_5_panels.glb" },
  { id: "8x8", label: "8 × 8 ft", modelUrl: "/models/panelized/Tent_8_8_panels.glb" },
] as const;

const colorSwatches = [
  { name: "Snow", value: "#F7F7F4" },
  { name: "Ocean", value: "#2457A6" },
  { name: "Forest", value: "#28634B" },
  { name: "Crimson", value: "#B9383B" },
  { name: "Charcoal", value: "#34383D" },
];

const defaultPanelColors: PanelColors = {
  front: DEFAULT_FABRIC_COLOR,
  back: DEFAULT_FABRIC_COLOR,
  left: DEFAULT_FABRIC_COLOR,
  right: DEFAULT_FABRIC_COLOR,
  roof: DEFAULT_FABRIC_COLOR,
};

const defaultTentSize: TentSizeId = "6.5x6.5";
const defaultGlobalColor = DEFAULT_FABRIC_COLOR;

function createDefaultConfiguration(): ConfiguratorConfiguration {
  return {
    selectedSize: defaultTentSize,
    globalColor: defaultGlobalColor,
    panelColors: { ...defaultPanelColors },
    panelDesigns: createEmptyPanelDesigns(),
  };
}

function App() {
  const [selectedSize, setSelectedSize] = useState<TentSizeId>(defaultTentSize);
  const [globalColor, setGlobalColor] = useState(defaultGlobalColor);
  const [panelColors, setPanelColors] = useState<PanelColors>(defaultPanelColors);
  const [panelDesigns, setPanelDesigns] = useState<PanelDesigns>(createEmptyPanelDesigns);
  const [selectedPanel, setSelectedPanel] = useState<PanelId>("front");
  const [configurationReady, setConfigurationReady] = useState(false);
  const [storageMessage, setStorageMessage] = useState("");
  const [pdfMessage, setPdfMessage] = useState("");
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const lastSavedSignature = useRef<string | null>(null);
  const previewCardRef = useRef<HTMLDivElement>(null);
  const selectedTent = tentSizes.find((tent) => tent.id === selectedSize) ?? tentSizes[1];
  const selectedPanelColor = panelColors[selectedPanel];
  const currentConfiguration: ConfiguratorConfiguration = {
    selectedSize,
    globalColor,
    panelColors,
    panelDesigns,
  };

  useEffect(() => {
    let cancelled = false;

    async function restoreConfiguration() {
      const saved = readSavedConfiguration();
      if (!saved.configuration) {
        lastSavedSignature.current = JSON.stringify(
          createSavedConfiguration(createDefaultConfiguration()),
        );
        if (saved.error) setStorageMessage(saved.error);
        setConfigurationReady(true);
        return;
      }

      try {
        const restored = await restoreSavedConfiguration(saved.configuration);
        if (cancelled) return;

        setSelectedSize(restored.selectedSize);
        setGlobalColor(restored.globalColor);
        setPanelColors(restored.panelColors);
        setPanelDesigns(restored.panelDesigns);
        lastSavedSignature.current = JSON.stringify(createSavedConfiguration(restored));
        setStorageMessage("");
        setConfigurationReady(true);
      } catch (error) {
        if (cancelled) return;

        const clearError = clearSavedConfiguration();
        const message = error instanceof Error
          ? error.message
          : "An uploaded image could not be restored.";
        lastSavedSignature.current = JSON.stringify(
          createSavedConfiguration(createDefaultConfiguration()),
        );
        setStorageMessage(`${message} Default settings were loaded.${clearError ? ` ${clearError}` : ""}`);
        setConfigurationReady(true);
      }
    }

    void restoreConfiguration();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!configurationReady) return;

    const configuration: ConfiguratorConfiguration = {
      selectedSize,
      globalColor,
      panelColors,
      panelDesigns,
    };
    const serialized = JSON.stringify(createSavedConfiguration(configuration));
    if (serialized === lastSavedSignature.current) return;

    const error = writeSavedConfiguration(serialized);
    if (error) {
      queueMicrotask(() => setStorageMessage(error));
      return;
    }

    lastSavedSignature.current = serialized;
    queueMicrotask(() => setStorageMessage(""));
  }, [configurationReady, globalColor, panelColors, panelDesigns, selectedSize]);

  function applyColorToAllPanels(color: string) {
    setGlobalColor(color);
    setPanelColors({
      front: color,
      back: color,
      left: color,
      right: color,
      roof: color,
    });
  }

  function updateSelectedPanelColor(color: string) {
    setPanelColors((currentColors) => ({
      ...currentColors,
      [selectedPanel]: color,
    }));
  }

  function resetConfiguration() {
    const defaults = createDefaultConfiguration();
    const clearError = clearSavedConfiguration();
    lastSavedSignature.current = JSON.stringify(createSavedConfiguration(defaults));
    setSelectedSize(defaults.selectedSize);
    setGlobalColor(defaults.globalColor);
    setPanelColors(defaults.panelColors);
    setPanelDesigns(defaults.panelDesigns);
    setSelectedPanel("front");
    setStorageMessage(clearError ?? "");
  }

  async function handleDownloadProductionPdf() {
    setPdfMessage("");
    setIsGeneratingPdf(true);
    const canvas = previewCardRef.current?.querySelector("canvas");
    let previewImage: string | undefined;

    if (canvas && !previewCardRef.current?.querySelector(".model-loading")) {
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      });

      try {
        const image = canvas.toDataURL("image/png");
        if (image.length > 5000) previewImage = image;
      } catch {
        previewImage = undefined;
      }
    }

    try {
      const { downloadProductionPdf } = await import("./services/productionPdf");
      const result = downloadProductionPdf(currentConfiguration, previewImage);
      setPdfMessage(
        result.previewIncluded
          ? "Production PDF downloaded with the 3D preview."
          : "Production PDF downloaded without the 3D preview.",
      );
    } catch (error) {
      setPdfMessage(error instanceof Error ? error.message : "Could not generate the production PDF.");
    } finally {
      setIsGeneratingPdf(false);
    }
  }

  if (!configurationReady) {
    return (
      <div className="configuration-loading" role="status" aria-live="polite">
        Restoring your saved tent design…
      </div>
    );
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="TentStudio home">
          <span className="brand-mark"><Box size={19} strokeWidth={2.2} /></span>
          <span>Tent<span className="brand-light">Studio</span></span>
        </a>
        <span className="topbar-caption">CUSTOM CANOPY CONFIGURATOR</span>
        <div className="topbar-actions">
          <span className="topbar-status"><span /> 3D PREVIEW</span>
          <button
            type="button"
            className="production-pdf-button"
            onClick={handleDownloadProductionPdf}
            disabled={isGeneratingPdf}
          >
            <FileDown size={16} />
            {isGeneratingPdf ? "Preparing PDF…" : "Download Production PDF"}
          </button>
        </div>
      </header>
      {pdfMessage && (
        <p className="pdf-export-message" role="status" aria-live="polite">
          {pdfMessage}
        </p>
      )}

      <main className="configurator">
        <aside className="sidebar">
          <div className="sidebar-heading">
            <p className="eyebrow">MAKE IT YOURS</p>
            <h1>Build your canopy</h1>
            <p className="intro">Choose a size and fabric color to get started.</p>
          </div>

          <section className="control-section">
            <div className="section-title">
              <span className="section-icon"><Ruler size={17} /></span>
              <div>
                <h2>Tent size</h2>
                <p>Select your footprint</p>
              </div>
            </div>
            <label className="select-wrap">
              <span className="visually-hidden">Tent size</span>
              <select
                value={selectedSize}
                onChange={(event) => setSelectedSize(event.target.value as TentSizeId)}
              >
                {tentSizes.map((tent) => (
                  <option key={tent.id} value={tent.id}>{tent.label}</option>
                ))}
              </select>
              <ChevronDown size={16} aria-hidden="true" />
            </label>
            <p className="field-note">Sizes currently available: 5 × 5, 6.5 × 6.5, and 8 × 8 ft.</p>
          </section>

          <section className="control-section color-section">
            <div className="section-title">
              <span className="section-icon palette-icon" aria-hidden="true" />
              <div>
                <h2>Fabric color</h2>
                <p>Apply one color to every panel</p>
              </div>
            </div>
            <div className="swatch-list" role="group" aria-label="Fabric color presets">
              {colorSwatches.map((swatch) => (
                <button
                  type="button"
                  key={swatch.value}
                  className={`color-swatch${globalColor.toLowerCase() === swatch.value.toLowerCase() ? " active" : ""}`}
                  style={{ "--swatch-color": swatch.value } as CSSProperties}
                  onClick={() => applyColorToAllPanels(swatch.value)}
                  aria-label={swatch.name}
                  aria-pressed={globalColor.toLowerCase() === swatch.value.toLowerCase()}
                >
                  {globalColor.toLowerCase() === swatch.value.toLowerCase() && <Check size={14} />}
                </button>
              ))}
              <label className="custom-color" title="Choose a custom fabric color">
                <input
                  type="color"
                  value={globalColor}
                  onChange={(event) => applyColorToAllPanels(event.target.value)}
                  aria-label="Choose a custom fabric color"
                />
                <span>+</span>
              </label>
            </div>
            <div className="color-value">
              <span>Global color</span>
              <span><i style={{ backgroundColor: globalColor }} />{globalColor.toUpperCase()}</span>
            </div>
          </section>

          <section className="control-section panel-section">
            <div className="section-title panel-section-title">
              <span className="section-icon"><Box size={17} /></span>
              <div>
                <h2>Panel Customization</h2>
                <p>Choose a panel to color individually</p>
              </div>
            </div>
            <div className="panel-choice-grid" role="group" aria-label="Tent panels">
              {panelOptions.map((panel) => (
                <button
                  type="button"
                  key={panel.id}
                  className={`panel-choice${selectedPanel === panel.id ? " selected" : ""}`}
                  onClick={() => setSelectedPanel(panel.id)}
                  aria-pressed={selectedPanel === panel.id}
                >
                  <i style={{ backgroundColor: panelColors[panel.id] }} />
                  <span>{panel.label}</span>
                </button>
              ))}
            </div>
            <div className="panel-color-heading">
              <span>{panelOptions.find((panel) => panel.id === selectedPanel)?.label} color</span>
              <button type="button" className="reset-colors" onClick={resetConfiguration}>
                <RotateCcw size={12} />
                Reset
              </button>
            </div>
            <div className="swatch-list panel-swatches" role="group" aria-label={`${selectedPanel} color presets`}>
              {colorSwatches.map((swatch) => (
                <button
                  type="button"
                  key={swatch.value}
                  className={`color-swatch${selectedPanelColor.toLowerCase() === swatch.value.toLowerCase() ? " active" : ""}`}
                  style={{ "--swatch-color": swatch.value } as CSSProperties}
                  onClick={() => updateSelectedPanelColor(swatch.value)}
                  aria-label={swatch.name}
                  aria-pressed={selectedPanelColor.toLowerCase() === swatch.value.toLowerCase()}
                >
                  {selectedPanelColor.toLowerCase() === swatch.value.toLowerCase() && <Check size={14} />}
                </button>
              ))}
              <label className="custom-color" title={`Choose a custom ${selectedPanel} color`}>
                <input
                  type="color"
                  value={selectedPanelColor}
                  onChange={(event) => updateSelectedPanelColor(event.target.value)}
                  aria-label={`Choose a custom ${selectedPanel} color`}
                />
                <span>+</span>
              </label>
            </div>
            <div className="color-value">
              <span>Selected color</span>
              <span><i style={{ backgroundColor: selectedPanelColor }} />{selectedPanelColor.toUpperCase()}</span>
            </div>
          </section>

          <div className="sidebar-note">
            <span className="note-dot" />
            <p>Each panel color is independent. Metal frame parts keep their original finish.</p>
          </div>
          {storageMessage && (
            <p className="storage-message" role="status" aria-live="polite">
              {storageMessage}
            </p>
          )}

          <div className="sidebar-bottom">
            <span className="step-count">01 <i /> 03</span>
            <span>MODEL PREVIEW</span>
          </div>
        </aside>

        <section className="preview-panel" aria-label="3D tent preview">
          <div className="preview-toolbar">
            <div>
              <p className="eyebrow">LIVE CONFIGURATION</p>
              <h2>{selectedTent.label} canopy tent</h2>
            </div>
            <span className="drag-hint"><span className="drag-icon">↻</span> Drag to rotate</span>
          </div>

          <div className="preview-card" ref={previewCardRef}>
            <TentViewer
              modelUrl={selectedTent.modelUrl}
              panelColors={panelColors}
              panelDesigns={panelDesigns}
            />
            <div className="model-badge"><span /> MODEL PREVIEW</div>
            <div className="size-tag"><Ruler size={14} /> {selectedTent.label}</div>
          </div>

          <footer className="preview-footer">
            <span><i /> Interactive model</span>
            <span>Scroll to zoom <b>·</b> Drag to orbit <b>·</b> Right-click to pan</span>
          </footer>

          <PanelDesignEditor
            selectedPanel={selectedPanel}
            onSelectPanel={setSelectedPanel}
            panelDesigns={panelDesigns}
            onPanelDesignsChange={setPanelDesigns}
          />

          <section className="commerce-section" aria-label="Pricing and integrations">
            <PricingSummary configuration={currentConfiguration} />
            <div className="mock-integration-grid">
              <MockShopifyPanel configuration={currentConfiguration} />
              <MockEnquiryForm configuration={currentConfiguration} />
            </div>
          </section>
        </section>
      </main>
    </div>
  );
}

export default App;
