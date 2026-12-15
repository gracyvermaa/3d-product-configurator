# TentStudio — 3D Canopy Configurator

TentStudio is a browser-based configurator for custom canopy tents. Choose a tent size, customize each fabric panel, add artwork, and review the estimated price before downloading a production summary.

- **Live demo:** <https://3d-product-configurator-omega.vercel.app/>
- **GitHub repository:** <https://github.com/gracyvermaa/3d-product-configurator>

## Features

- Interactive 3D preview with orbit, zoom, and view reset controls.
- 5 × 5 ft, 6.5 × 6.5 ft, and 8 × 8 ft tent models.
- Global fabric colors and independent Front, Back, Left, Right, and Roof colors.
- 2D panel editor for text and uploaded PNG, JPG, JPEG, or SVG artwork.
- Shared panel designs that update the 3D preview.
- Automatic configuration saving and restoration with browser `localStorage`.
- Live INR pricing with a breakdown of the base price and customization charges.
- Local mock product/cart and customer enquiry flows.
- Production PDF download with configuration, artwork, pricing, and an optional 3D preview.

## Technologies

- React, TypeScript, and Vite
- Three.js, React Three Fiber, and Drei
- CSS and Lucide React
- jsPDF

## Run locally

Install dependencies:

```bash
npm install
```

Start the Vite development server:

```bash
npm run dev
```

Open the local URL printed by Vite (usually <http://localhost:5173/>).

Run the production build and linter:

```bash
npm run build
npm run lint
```

## Project structure

```text
public/
  models/
    Tent_5_5.glb
    Tent_6_5_6_5.glb
    Tent_8_8.glb
    panelized/                 # Panel-aware models used by the viewer
src/
  components/                  # Pricing and mock integration panels
  editor/                      # 2D panel design editor
  services/                    # Persistence, pricing, mock APIs, and PDF export
  three/                       # 3D viewer and panel texture generation
  types/                       # Shared configuration types
  App.tsx
  App.css
  main.tsx
```

The original GLB models are kept alongside the generated panelized models. The configurator preview loads the panelized models from `public/models/panelized/`.

## Embed the configurator

The live site can be embedded in another website with a responsive iframe. The example uses a taller viewport on small screens because the controls stack vertically.

```html
<div class="tentstudio-embed">
  <iframe
    src="https://3d-product-configurator-omega.vercel.app/"
    title="TentStudio custom canopy configurator"
    loading="lazy"
  ></iframe>
</div>

<style>
  .tentstudio-embed {
    width: 100%;
    height: 1100px;
  }

  .tentstudio-embed iframe {
    display: block;
    width: 100%;
    height: 100%;
    border: 0;
  }

  @media (max-width: 680px) {
    .tentstudio-embed {
      height: 2400px;
    }
  }
</style>
```

Adjust the heights to fit the host page. If the iframe is shorter than its content, visitors can scroll inside it.

## Local-only integrations and data

Shopify product, product-detail, and cart operations are mock services. The enquiry form returns a mock CRM response. Neither integration connects to an external service or sends customer data.

Tent settings and designs are stored in the visitor's browser using `localStorage`. Uploaded images stay local to the browser and are not uploaded to a server.
