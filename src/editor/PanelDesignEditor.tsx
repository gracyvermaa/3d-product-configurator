import { useRef, useState, type ChangeEvent, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { Check, ImagePlus, Plus, Trash2, X } from "lucide-react";
import {
  PANEL_DESIGN_AREA,
  PANEL_DESIGN_HEIGHT,
  PANEL_DESIGN_WIDTH,
  panelOptions,
  type DesignElement,
  type ImageDesignElement,
  type PanelDesigns,
  type PanelId,
  type TextDesignElement,
} from "../types/configurator";

type InteractionMode = "move" | "resize";

interface PointerInteraction {
  id: string;
  mode: InteractionMode;
  startClientX: number;
  startClientY: number;
  startX: number;
  startY: number;
  startWidth: number;
  startHeight: number;
}

interface PanelDesignEditorProps {
  selectedPanel: PanelId;
  onSelectPanel: (panel: PanelId) => void;
  panelDesigns: PanelDesigns;
  onPanelDesignsChange: (update: (current: PanelDesigns) => PanelDesigns) => void;
}

const CANVAS_WIDTH = PANEL_DESIGN_WIDTH;
const CANVAS_HEIGHT = PANEL_DESIGN_HEIGHT;
const PANEL_AREA = PANEL_DESIGN_AREA;
const MIN_TEXT_WIDTH = 90;
const MIN_TEXT_HEIGHT = 42;
const MIN_IMAGE_WIDTH = 40;
const MAX_UPLOAD_SIZE = 10 * 1024 * 1024;
const FONT_FAMILIES = ["Arial", "Georgia", "Courier New"] as const;
const ALLOWED_EXTENSIONS = /\.(png|jpe?g|svg)$/i;
const ALLOWED_TYPES = new Set(["image/png", "image/jpeg", "image/svg+xml"]);

function createId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function isFontFamily(value: string): value is (typeof FONT_FAMILIES)[number] {
  return FONT_FAMILIES.some((fontFamily) => fontFamily === value);
}

function PanelDesignEditor({
  selectedPanel,
  onSelectPanel,
  panelDesigns,
  onPanelDesignsChange,
}: PanelDesignEditorProps) {
  const [selectedElementId, setSelectedElementId] = useState<string | null>(null);
  const [uploadMessage, setUploadMessage] = useState<{ panel: PanelId; text: string } | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const interactionRef = useRef<PointerInteraction | null>(null);
  const designs = panelDesigns[selectedPanel];
  const selectedElement = designs.find((design) => design.id === selectedElementId) ?? null;

  function updateCurrentDesigns(update: (current: DesignElement[]) => DesignElement[]) {
    onPanelDesignsChange((current) => ({
      ...current,
      [selectedPanel]: update(current[selectedPanel]),
    }));
  }

  function updateElement(
    id: string,
    changes: Partial<Pick<DesignElement, "x" | "y" | "width" | "height">>,
  ) {
    updateCurrentDesigns((current) =>
      current.map((design) => (design.id === id ? { ...design, ...changes } : design)),
    );
  }

  function updateSelectedText(changes: Partial<TextDesignElement>) {
    if (selectedElement?.type !== "text") return;

    updateCurrentDesigns((current) =>
      current.map((design) => (
        design.id === selectedElement.id && design.type === "text"
          ? { ...design, ...changes }
          : design
      )),
    );
  }

  function showMessage(text: string) {
    setUploadMessage({ panel: selectedPanel, text });
  }

  function addText() {
    const textDesign: TextDesignElement = {
      id: createId(),
      type: "text",
      text: "Your text",
      x: 350,
      y: 245,
      width: 300,
      height: 100,
      color: "#24312B",
      fontSize: 48,
      fontFamily: "Arial",
      bold: false,
      italic: false,
    };
    updateCurrentDesigns((current) => [...current, textDesign]);
    setSelectedElementId(textDesign.id);
    setUploadMessage(null);
  }

  function addImage(file: File) {
    const extensionIsAllowed = ALLOWED_EXTENSIONS.test(file.name);
    const typeIsAllowed = ALLOWED_TYPES.has(file.type);

    if (!extensionIsAllowed || (file.type && !typeIsAllowed)) {
      showMessage("Choose a PNG, JPG, JPEG, or SVG image.");
      return;
    }

    if (file.size > MAX_UPLOAD_SIZE) {
      showMessage("Choose an image smaller than 10 MB.");
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => showMessage("This image could not be read. Try another file.");
    reader.onload = () => {
      if (typeof reader.result !== "string") {
        showMessage("This image could not be read. Try another file.");
        return;
      }

      const imageSource = reader.result;
      const image = new Image();
      image.onerror = () => showMessage("This image could not be opened. Try another file.");
      image.onload = () => {
        const aspectRatio = image.naturalWidth / image.naturalHeight;
        if (!Number.isFinite(aspectRatio) || aspectRatio <= 0) {
          showMessage("This image has invalid dimensions. Try another file.");
          return;
        }

        let width = Math.min(320, PANEL_AREA.width * 0.7);
        let height = width / aspectRatio;
        const maxHeight = PANEL_AREA.height * 0.7;
        if (height > maxHeight) {
          height = maxHeight;
          width = height * aspectRatio;
        }

        const imageDesign: ImageDesignElement = {
          id: createId(),
          type: "image",
          fileName: file.name,
          src: imageSource,
          imageElement: image,
          x: PANEL_AREA.x + (PANEL_AREA.width - width) / 2,
          y: PANEL_AREA.y + (PANEL_AREA.height - height) / 2,
          width,
          height,
          aspectRatio,
        };
        updateCurrentDesigns((current) => [...current, imageDesign]);
        setSelectedElementId(imageDesign.id);
        showMessage(`${file.name} added to ${panelOptions.find((panel) => panel.id === selectedPanel)?.label}.`);
      };
      image.src = imageSource;
    };
    reader.readAsDataURL(file);
  }

  function handleImageUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (file) addImage(file);
  }

  function startInteraction(
    event: ReactPointerEvent<SVGGElement | SVGCircleElement>,
    design: DesignElement,
    mode: InteractionMode,
  ) {
    event.preventDefault();
    event.stopPropagation();
    setSelectedElementId(design.id);
    setUploadMessage(null);
    interactionRef.current = {
      id: design.id,
      mode,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startX: design.x,
      startY: design.y,
      startWidth: design.width,
      startHeight: design.height,
    };
    svgRef.current?.setPointerCapture(event.pointerId);
  }

  function handleCanvasPointerMove(event: ReactPointerEvent<SVGSVGElement>) {
    const interaction = interactionRef.current;
    const svg = svgRef.current;
    if (!interaction || !svg) return;

    const bounds = svg.getBoundingClientRect();
    const deltaX = (event.clientX - interaction.startClientX) * CANVAS_WIDTH / bounds.width;
    const deltaY = (event.clientY - interaction.startClientY) * CANVAS_HEIGHT / bounds.height;
    const design = designs.find((item) => item.id === interaction.id);
    if (!design) return;

    if (interaction.mode === "move") {
      updateElement(design.id, {
        x: Math.max(PANEL_AREA.x, Math.min(PANEL_AREA.x + PANEL_AREA.width - design.width, interaction.startX + deltaX)),
        y: Math.max(PANEL_AREA.y, Math.min(PANEL_AREA.y + PANEL_AREA.height - design.height, interaction.startY + deltaY)),
      });
      return;
    }

    const maxWidth = PANEL_AREA.x + PANEL_AREA.width - interaction.startX;
    const maxHeight = PANEL_AREA.y + PANEL_AREA.height - interaction.startY;
    if (design.type === "image") {
      const widthFromHeight = (interaction.startHeight + deltaY) * design.aspectRatio;
      const nextWidth = Math.max(
        MIN_IMAGE_WIDTH,
        Math.min(maxWidth, maxHeight * design.aspectRatio, Math.abs(deltaX) > Math.abs(deltaY * design.aspectRatio)
          ? interaction.startWidth + deltaX
          : widthFromHeight),
      );
      updateElement(design.id, { width: nextWidth, height: nextWidth / design.aspectRatio });
      return;
    }

    updateElement(design.id, {
      width: Math.max(MIN_TEXT_WIDTH, Math.min(maxWidth, interaction.startWidth + deltaX)),
      height: Math.max(MIN_TEXT_HEIGHT, Math.min(maxHeight, interaction.startHeight + deltaY)),
    });
  }

  function deleteSelectedElement() {
    if (!selectedElementId) return;
    updateCurrentDesigns((current) => current.filter((design) => design.id !== selectedElementId));
    setSelectedElementId(null);
  }

  function clearCurrentPanel() {
    updateCurrentDesigns(() => []);
    setSelectedElementId(null);
    setUploadMessage(null);
  }

  function handleCanvasKeyDown(event: KeyboardEvent<SVGSVGElement>) {
    if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      deleteSelectedElement();
    }
  }

  function selectPanel(panel: PanelId) {
    interactionRef.current = null;
    setSelectedElementId(null);
    onSelectPanel(panel);
  }

  return (
    <section className="design-editor" aria-labelledby="design-editor-title">
      <div className="design-editor-heading">
        <div>
          <p className="eyebrow">CUSTOM ARTWORK</p>
          <h2 id="design-editor-title">2D Design Editor</h2>
          <p className="design-editor-description">Add text and logos to each panel. Designs stay separate by panel.</p>
        </div>
        <span className="editing-panel-label">
          Editing: {panelOptions.find((panel) => panel.id === selectedPanel)?.label}
        </span>
      </div>

      <div className="editor-panel-tabs" role="group" aria-label="Select panel to design">
        {panelOptions.map((panel) => (
          <button
            type="button"
            key={panel.id}
            className={`editor-panel-tab${selectedPanel === panel.id ? " selected" : ""}`}
            onClick={() => selectPanel(panel.id)}
            aria-pressed={selectedPanel === panel.id}
          >
            {panel.label}
            {panelDesigns[panel.id].length > 0 && (
              <span className="design-count">{panelDesigns[panel.id].length}</span>
            )}
          </button>
        ))}
      </div>

      <div className="editor-toolbar">
        <div className="editor-actions">
          <button type="button" className="editor-tool-button primary" onClick={addText}>
            <Plus size={15} />
            Add text
          </button>
          <label className="editor-tool-button upload-button">
            <ImagePlus size={15} />
            Add image
            <input
              type="file"
              accept=".png,.jpg,.jpeg,.svg,image/png,image/jpeg,image/svg+xml"
              onChange={handleImageUpload}
              aria-label="Upload an image or logo"
            />
          </label>
        </div>
        <div className="editor-actions">
          <button
            type="button"
            className="editor-tool-button"
            onClick={deleteSelectedElement}
            disabled={!selectedElement}
          >
            <Trash2 size={14} />
            Delete
          </button>
          <button
            type="button"
            className="editor-tool-button icon-tool-button"
            onClick={() => setSelectedElementId(null)}
            disabled={!selectedElement}
            aria-label="Deselect object"
            title="Deselect object"
          >
            <X size={15} />
          </button>
          <button
            type="button"
            className="editor-tool-button clear-panel-button"
            onClick={clearCurrentPanel}
            disabled={designs.length === 0}
          >
            Clear panel
          </button>
        </div>
      </div>

      {selectedElement?.type === "text" && (
        <div className="text-properties" aria-label="Selected text properties">
          <label className="text-content-field">
            <span>Text</span>
            <textarea
              rows={2}
              value={selectedElement.text}
              onChange={(event) => updateSelectedText({ text: event.target.value })}
              aria-label="Edit selected text"
            />
          </label>
          <label className="editor-field font-size-field">
            <span>Size</span>
            <input
              type="number"
              min="12"
              max="100"
              value={selectedElement.fontSize}
              onChange={(event) => {
                const fontSize = Number(event.target.value);
                if (fontSize >= 12 && fontSize <= 100) updateSelectedText({ fontSize });
              }}
              aria-label="Text font size"
            />
          </label>
          <label className="editor-field font-family-field">
            <span>Font</span>
            <select
              value={selectedElement.fontFamily}
              onChange={(event) => {
                if (isFontFamily(event.target.value)) {
                  updateSelectedText({ fontFamily: event.target.value });
                }
              }}
              aria-label="Text font family"
            >
              <option value="Arial">Sans serif</option>
              <option value="Georgia">Serif</option>
              <option value="Courier New">Monospace</option>
            </select>
          </label>
          <label className="editor-field text-color-field">
            <span>Color</span>
            <input
              type="color"
              value={selectedElement.color}
              onChange={(event) => updateSelectedText({ color: event.target.value })}
              aria-label="Text color"
            />
          </label>
          <label className="font-toggle">
            <input
              type="checkbox"
              checked={selectedElement.bold}
              onChange={(event) => updateSelectedText({ bold: event.target.checked })}
            />
            <strong>B</strong>
            <span className="visually-hidden">Bold text</span>
          </label>
          <label className="font-toggle italic-toggle">
            <input
              type="checkbox"
              checked={selectedElement.italic}
              onChange={(event) => updateSelectedText({ italic: event.target.checked })}
            />
            <em>I</em>
            <span className="visually-hidden">Italic text</span>
          </label>
        </div>
      )}

      {selectedElement?.type === "image" && (
        <p className="selection-hint">
          <Check size={14} />
          {selectedElement.fileName} selected. Drag the corner handle to resize.
        </p>
      )}

      <div className="design-canvas-frame">
        <svg
          ref={svgRef}
          className="design-canvas"
          viewBox={`0 0 ${CANVAS_WIDTH} ${CANVAS_HEIGHT}`}
          role="application"
          aria-label={`${panelOptions.find((panel) => panel.id === selectedPanel)?.label} panel design canvas`}
          tabIndex={0}
          onPointerDown={() => {
            setSelectedElementId(null);
            setUploadMessage(null);
          }}
          onPointerMove={handleCanvasPointerMove}
          onPointerUp={() => { interactionRef.current = null; }}
          onPointerCancel={() => { interactionRef.current = null; }}
          onLostPointerCapture={() => { interactionRef.current = null; }}
          onKeyDown={handleCanvasKeyDown}
        >
          <rect width={CANVAS_WIDTH} height={CANVAS_HEIGHT} fill="#f2f4f3" pointerEvents="none" />
          <rect
            x={PANEL_AREA.x}
            y={PANEL_AREA.y}
            width={PANEL_AREA.width}
            height={PANEL_AREA.height}
            rx="8"
            fill="#fff"
            stroke="#cfd8d3"
            strokeWidth="2"
            pointerEvents="none"
          />
          {designs.map((design) => (
            <g
              key={design.id}
              className="design-object"
              onPointerDown={(event) => startInteraction(event, design, "move")}
            >
              {design.type === "text" ? (
                <foreignObject
                  x={design.x}
                  y={design.y}
                  width={design.width}
                  height={design.height}
                  pointerEvents="all"
                >
                  <div
                    className="canvas-text"
                    style={{
                      color: design.color,
                      fontFamily: design.fontFamily,
                      fontSize: `${design.fontSize}px`,
                      fontWeight: design.bold ? 700 : 400,
                      fontStyle: design.italic ? "italic" : "normal",
                    }}
                  >
                    {design.text}
                  </div>
                </foreignObject>
              ) : (
                <image
                  href={design.src}
                  x={design.x}
                  y={design.y}
                  width={design.width}
                  height={design.height}
                  preserveAspectRatio="none"
                  aria-label={design.fileName}
                />
              )}
              {selectedElementId === design.id && (
                <>
                  <rect
                    x={design.x}
                    y={design.y}
                    width={design.width}
                    height={design.height}
                    rx="3"
                    className="object-selection"
                    pointerEvents="none"
                  />
                  <circle
                    cx={design.x + design.width}
                    cy={design.y + design.height}
                    r="11"
                    className="object-resize-handle"
                    onPointerDown={(event) => startInteraction(event, design, "resize")}
                    aria-label={`Resize ${design.type}`}
                  />
                </>
              )}
            </g>
          ))}
          {designs.length === 0 && (
            <text
              x={CANVAS_WIDTH / 2}
              y={CANVAS_HEIGHT / 2}
              textAnchor="middle"
              className="canvas-empty-message"
              pointerEvents="none"
            >
              Add text or an image to start designing this panel
            </text>
          )}
        </svg>
      </div>
      <div className="canvas-footer">
        <span>Design area</span>
        <span>Click to select · Drag to move · Drag corner to resize</span>
      </div>
      <p className="editor-message" role="status" aria-live="polite">
        {uploadMessage?.panel === selectedPanel
          ? uploadMessage.text
          : selectedElement
            ? `${selectedElement.type === "text" ? "Text" : "Image"} selected`
            : "Select an object to edit it."}
      </p>
    </section>
  );
}

export default PanelDesignEditor;
