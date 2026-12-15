import { Component, Suspense, useEffect, useMemo, useState, type ReactNode } from "react";
import { Canvas } from "@react-three/fiber";
import { Bounds, ContactShadows, OrbitControls, useGLTF, useProgress } from "@react-three/drei";
import { RotateCcw } from "lucide-react";
import * as THREE from "three";
import type { PanelColors, PanelDesigns, PanelId } from "../types/configurator";
import { createPanelTexture, drawPanelTexture, findPanelUvRegions } from "./panelTextures";

interface TentViewerProps {
  modelUrl: string;
  panelColors: PanelColors;
  panelDesigns: PanelDesigns;
}

interface ModelErrorBoundaryProps {
  children: ReactNode;
  onError: (message: string) => void;
}

interface ModelErrorBoundaryState {
  hasError: boolean;
}

class ModelErrorBoundary extends Component<ModelErrorBoundaryProps, ModelErrorBoundaryState> {
  state: ModelErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ModelErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    this.props.onError(error.message);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="model-error" role="alert">
          <strong>Couldn’t load this tent model</strong>
          <span>Check that the model file is available, then choose another size.</span>
        </div>
      );
    }

    return this.props.children;
  }
}

function TentModel({
  modelUrl,
  panelColors,
  panelDesigns,
  onLoaded,
}: TentViewerProps & { onLoaded: (url: string) => void }) {
  const { scene } = useGLTF(modelUrl);
  const { modelScene, panelUvRegions } = useMemo(() => {
    const clone = scene.clone(true);
    clone.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.material = Array.isArray(object.material)
          ? object.material.map((material) => material.clone())
          : object.material.clone();
      }
    });
    return { modelScene: clone, panelUvRegions: findPanelUvRegions(clone) };
  }, [scene]);
  const [panelTexture] = useState(createPanelTexture);

  useEffect(() => {
    let frame = 0;
    frame = requestAnimationFrame(() => {
      drawPanelTexture(
        panelTexture.context,
        panelUvRegions,
        panelColors,
        panelDesigns,
        panelTexture.canvas.width,
        panelTexture.canvas.height,
      );
      panelTexture.texture.needsUpdate = true;
    });

    return () => cancelAnimationFrame(frame);
  }, [panelColors, panelDesigns, panelTexture, panelUvRegions]);

  useEffect(() => {
    modelScene.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;

      const materials = Array.isArray(object.material) ? object.material : [object.material];
      materials.forEach((material) => {
        if (!(material instanceof THREE.MeshStandardMaterial)) return;
        const panelId = material.userData.panelId;
        if (!isPanelId(panelId)) return;

        material.map = panelTexture.texture;
        material.color.set("#FFFFFF");
        material.needsUpdate = true;
      });
    });
  }, [modelScene, panelTexture]);

  useEffect(() => () => {
    modelScene.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;

      const materials = Array.isArray(object.material) ? object.material : [object.material];
      materials.forEach((material) => {
        material.dispose();
      });
    });
  }, [modelScene]);

  useEffect(() => () => panelTexture.texture.dispose(), [panelTexture]);

  useEffect(() => {
    onLoaded(modelUrl);
  }, [modelUrl, onLoaded]);

  return (
    <Bounds fit clip observe margin={1.35}>
      <primitive object={modelScene} />
    </Bounds>
  );
}

function isPanelId(value: unknown): value is PanelId {
  return value === "front" || value === "back" || value === "left"
    || value === "right" || value === "roof";
}

function LoadingIndicator({ progress }: { progress: number }) {
  return (
    <div className="model-loading" role="status" aria-live="polite">
      <span className="loading-spinner" />
      <strong>Preparing your tent</strong>
      <span>{Math.round(progress)}%</span>
    </div>
  );
}

function TentViewer({ modelUrl, panelColors, panelDesigns }: TentViewerProps) {
  const { progress } = useProgress();
  const [loadedModelUrl, setLoadedModelUrl] = useState<string | null>(null);
  const [canvasKey, setCanvasKey] = useState(0);
  const isLoading = loadedModelUrl !== modelUrl;

  return (
    <div className="viewer-stage">
      <ModelErrorBoundary
        key={modelUrl}
        onError={() => setLoadedModelUrl(modelUrl)}
      >
        <Canvas
          key={canvasKey}
          camera={{ position: [3.8, 2.8, 4.4], fov: 36 }}
          dpr={[1, 2]}
          gl={{ antialias: true, alpha: false, preserveDrawingBuffer: true }}
        >
          <color attach="background" args={["#f5f6f7"]} />
          <ambientLight intensity={1.65} />
          <directionalLight position={[4, 7, 5]} intensity={2.4} castShadow />
          <directionalLight position={[-4, 3, -3]} intensity={0.75} />
          <Suspense fallback={null}>
            <TentModel
              modelUrl={modelUrl}
              panelColors={panelColors}
              panelDesigns={panelDesigns}
              onLoaded={setLoadedModelUrl}
            />
            <ContactShadows position={[0, 0, 0]} opacity={0.25} scale={5} blur={2.4} far={4} />
          </Suspense>
          <OrbitControls
            makeDefault
            enableDamping
            minDistance={0.8}
            maxDistance={12}
            maxPolarAngle={Math.PI / 2 - 0.02}
          />
        </Canvas>
      </ModelErrorBoundary>
      {isLoading && <LoadingIndicator progress={progress} />}
      <button
        type="button"
        className="reset-view"
        onClick={() => setCanvasKey((key) => key + 1)}
        aria-label="Reset 3D view"
      >
        <RotateCcw size={15} />
        <span>Reset view</span>
      </button>
    </div>
  );
}

export default TentViewer;
