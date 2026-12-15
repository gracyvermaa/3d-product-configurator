import * as THREE from "three";
import {
  PANEL_DESIGN_AREA,
  type DesignElement,
  type PanelColors,
  type PanelDesigns,
  type PanelId,
  type TextDesignElement,
} from "../types/configurator";

export interface UvRegion {
  minU: number;
  maxU: number;
  minV: number;
  maxV: number;
}

export type PanelUvRegions = Record<PanelId, UvRegion[]>;

const TEXTURE_SIZE = 2048;
const ROOF_FACET_COUNT = 4;

function isPanelId(value: unknown): value is PanelId {
  return value === "front" || value === "back" || value === "left"
    || value === "right" || value === "roof";
}

function getUvBounds(attribute: THREE.BufferAttribute | THREE.InterleavedBufferAttribute): UvRegion {
  const bounds: UvRegion = {
    minU: Infinity,
    maxU: -Infinity,
    minV: Infinity,
    maxV: -Infinity,
  };

  for (let index = 0; index < attribute.count; index += 1) {
    const u = attribute.getX(index);
    const v = attribute.getY(index);
    bounds.minU = Math.min(bounds.minU, u);
    bounds.maxU = Math.max(bounds.maxU, u);
    bounds.minV = Math.min(bounds.minV, v);
    bounds.maxV = Math.max(bounds.maxV, v);
  }

  return bounds;
}

function getConnectedUvRegions(geometry: THREE.BufferGeometry): UvRegion[] {
  const uv = geometry.getAttribute("uv1");
  const index = geometry.index;
  if (!uv || !index || index.count % 3 !== 0) {
    throw new Error("A roof panel is missing indexed TEXCOORD_1 geometry.");
  }

  const parents = Array.from({ length: uv.count }, (_, vertex) => vertex);

  function findRoot(vertex: number): number {
    while (parents[vertex] !== vertex) {
      parents[vertex] = parents[parents[vertex]];
      vertex = parents[vertex];
    }
    return vertex;
  }

  function joinVertices(first: number, second: number) {
    const firstRoot = findRoot(first);
    const secondRoot = findRoot(second);
    if (firstRoot !== secondRoot) parents[secondRoot] = firstRoot;
  }

  for (let triangle = 0; triangle < index.count; triangle += 3) {
    const first = index.getX(triangle);
    const second = index.getX(triangle + 1);
    const third = index.getX(triangle + 2);
    joinVertices(first, second);
    joinVertices(second, third);
  }

  const regions = new Map<number, UvRegion>();
  for (let triangle = 0; triangle < index.count; triangle += 3) {
    for (let corner = 0; corner < 3; corner += 1) {
      const vertex = index.getX(triangle + corner);
      const root = findRoot(vertex);
      const u = uv.getX(vertex);
      const v = uv.getY(vertex);
      const bounds = regions.get(root) ?? {
        minU: Infinity,
        maxU: -Infinity,
        minV: Infinity,
        maxV: -Infinity,
      };
      bounds.minU = Math.min(bounds.minU, u);
      bounds.maxU = Math.max(bounds.maxU, u);
      bounds.minV = Math.min(bounds.minV, v);
      bounds.maxV = Math.max(bounds.maxV, v);
      regions.set(root, bounds);
    }
  }

  return [...regions.values()].sort((first, second) => first.minU - second.minU);
}

function unionRegions(regions: UvRegion[]): UvRegion {
  return regions.reduce<UvRegion>((combined, region) => ({
    minU: Math.min(combined.minU, region.minU),
    maxU: Math.max(combined.maxU, region.maxU),
    minV: Math.min(combined.minV, region.minV),
    maxV: Math.max(combined.maxV, region.maxV),
  }), {
    minU: Infinity,
    maxU: -Infinity,
    minV: Infinity,
    maxV: -Infinity,
  });
}

export function findPanelUvRegions(root: THREE.Object3D): PanelUvRegions {
  const sideRegions: Record<Exclude<PanelId, "roof">, UvRegion[]> = {
    front: [],
    back: [],
    left: [],
    right: [],
  };
  const roofRegionSets: UvRegion[][] = [];

  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;

    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      const panelId = material.userData.panelId;
      if (!isPanelId(panelId)) continue;

      const uv = object.geometry.getAttribute("uv1");
      if (!uv) {
        throw new Error(`The ${panelId} panel is missing TEXCOORD_1.`);
      }

      if (panelId === "roof") {
        const regions = getConnectedUvRegions(object.geometry);
        if (regions.length !== ROOF_FACET_COUNT) {
          throw new Error(`The roof should contain four UV facets, but found ${regions.length}.`);
        }
        roofRegionSets.push(regions);
      } else {
        sideRegions[panelId].push(getUvBounds(uv));
      }
    }
  });

  const roofRegions = Array.from({ length: ROOF_FACET_COUNT }, (_, facet) => (
    unionRegions(roofRegionSets.map((regions) => regions[facet]))
  ));
  const panelRegions: PanelUvRegions = {
    front: [unionRegions(sideRegions.front)],
    back: [unionRegions(sideRegions.back)],
    left: [unionRegions(sideRegions.left)],
    right: [unionRegions(sideRegions.right)],
    roof: roofRegions,
  };

  for (const [panelId, regions] of Object.entries(panelRegions)) {
    if (regions.length === 0 || regions.some((region) => !Number.isFinite(region.minU))) {
      throw new Error(`Could not find design UV coordinates for the ${panelId} panel.`);
    }
  }

  return panelRegions;
}

function getCanvasRegion(region: UvRegion, width: number, height: number) {
  const left = region.minU * width;
  const top = (1 - region.maxV) * height;
  return {
    x: left,
    y: top,
    width: (region.maxU - region.minU) * width,
    height: (region.maxV - region.minV) * height,
  };
}

function wrapText(context: CanvasRenderingContext2D, text: string, maxWidth: number) {
  const lines: string[] = [];

  for (const paragraph of text.split(/\r?\n/)) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    let line = "";

    for (const word of words) {
      if (context.measureText(word).width > maxWidth) {
        if (line) lines.push(line);
        let part = "";
        for (const character of Array.from(word)) {
          if (part && context.measureText(part + character).width > maxWidth) {
            lines.push(part);
            part = character;
          } else {
            part += character;
          }
        }
        line = part;
        continue;
      }

      const candidate = line ? `${line} ${word}` : word;
      if (line && context.measureText(candidate).width > maxWidth) {
        lines.push(line);
        line = word;
      } else {
        line = candidate;
      }
    }

    if (line || words.length === 0) lines.push(line);
  }

  return lines;
}

function drawText(
  context: CanvasRenderingContext2D,
  design: TextDesignElement,
  region: ReturnType<typeof getCanvasRegion>,
) {
  const scaleX = region.width / PANEL_DESIGN_AREA.width;
  const scaleY = region.height / PANEL_DESIGN_AREA.height;
  const x = region.x + (design.x - PANEL_DESIGN_AREA.x) * scaleX;
  const y = region.y + (design.y - PANEL_DESIGN_AREA.y) * scaleY;
  const width = design.width * scaleX;
  const height = design.height * scaleY;
  const fontSize = design.fontSize * scaleY;
  const fontStyle = `${design.italic ? "italic " : ""}${design.bold ? "bold " : ""}`;
  const lineHeight = fontSize * 1.15;

  context.save();
  context.beginPath();
  context.rect(x, y, width, height);
  context.clip();
  context.font = `${fontStyle}${fontSize}px "${design.fontFamily}"`;
  const lines = wrapText(context, design.text, width);
  const firstLineY = y + (height - lines.length * lineHeight) / 2 + lineHeight / 2;
  context.textBaseline = "middle";
  context.textAlign = "center";
  context.fillStyle = design.color;
  lines.forEach((line, index) => {
    context.fillText(line, x + width / 2, firstLineY + index * lineHeight);
  });
  context.restore();
}

function drawDesign(
  context: CanvasRenderingContext2D,
  design: DesignElement,
  region: ReturnType<typeof getCanvasRegion>,
) {
  if (design.type === "text") {
    drawText(context, design, region);
    return;
  }

  if (!design.imageElement.complete || design.imageElement.naturalWidth === 0) {
    throw new Error(`The uploaded image "${design.fileName}" is not ready to render.`);
  }

  const scaleX = region.width / PANEL_DESIGN_AREA.width;
  const scaleY = region.height / PANEL_DESIGN_AREA.height;
  const width = design.width * scaleX;
  const height = design.height * scaleY;
  const aspectCorrectedWidth = height * design.aspectRatio;
  const x = region.x + (design.x - PANEL_DESIGN_AREA.x) * scaleX + (width - aspectCorrectedWidth) / 2;
  const y = region.y + (design.y - PANEL_DESIGN_AREA.y) * scaleY;

  context.save();
  context.beginPath();
  context.rect(region.x, region.y, region.width, region.height);
  context.clip();
  context.drawImage(design.imageElement, x, y, aspectCorrectedWidth, height);
  context.restore();
}

export function drawPanelTexture(
  context: CanvasRenderingContext2D,
  regions: PanelUvRegions,
  panelColors: PanelColors,
  panelDesigns: PanelDesigns,
  width: number,
  height: number,
) {
  context.clearRect(0, 0, width, height);
  context.fillStyle = "#FFFFFF";
  context.fillRect(0, 0, width, height);

  for (const panelId of Object.keys(regions) as PanelId[]) {
    for (const uvRegion of regions[panelId]) {
      const region = getCanvasRegion(uvRegion, width, height);
      context.fillStyle = panelColors[panelId];
      context.fillRect(region.x, region.y, region.width, region.height);
      context.save();
      context.beginPath();
      context.rect(region.x, region.y, region.width, region.height);
      context.clip();
      panelDesigns[panelId].forEach((design) => drawDesign(context, design, region));
      context.restore();
    }
  }
}

export function createPanelTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = TEXTURE_SIZE;
  canvas.height = TEXTURE_SIZE;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not create the design texture canvas.");
  const texture = new THREE.CanvasTexture(canvas);
  texture.channel = 1;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.flipY = true;
  texture.needsUpdate = true;
  return { canvas, context, texture };
}
