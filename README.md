# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend updating the configuration to enable type-aware lint rules:

```js
export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...

      // Remove tseslint.configs.recommended and replace with this
      tseslint.configs.recommendedTypeChecked,
      // Alternatively, use this for stricter rules
      tseslint.configs.strictTypeChecked,
      // Optionally, add this for stylistic rules
      tseslint.configs.stylisticTypeChecked,

      // Other configs...
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])

```

You can also install [eslint-plugin-react-x](https://npmx.dev/package/eslint-plugin-react-x) and [eslint-plugin-react-dom](https://npmx.dev/package/eslint-plugin-react-dom) for React-specific lint rules:

```js
// eslint.config.js
import reactX from 'eslint-plugin-react-x'
import reactDom from 'eslint-plugin-react-dom'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...
      // Enable lint rules for React
      reactX.configs['recommended-typescript'],
      // Enable lint rules for React DOM
      reactDom.configs.recommended,
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])

```

## Panelized tent models

Run `python scripts/panelize_models.py` to regenerate the panel-ready GLBs in
`public/models/panelized/`. The source models in `public/models/` are read-only
inputs and are not overwritten.

Each generated model has separate `Panel_Front`, `Panel_Back`, `Panel_Right`,
`Panel_Left`, and `Panel_Roof` nodes. Directions use the model's local axes:
front `+Z`, back `-Z`, right `+X`, and left `-X`; the roof node contains all
four roof facets. `TEXCOORD_0` and original material data remain in the model
files, while `TEXCOORD_1` contains non-overlapping design regions. The
configurator uses each material's `panelId` metadata to apply independent fabric
colors and artwork. Its canvas texture uses `TEXCOORD_1`; metal materials are
left unchanged.

Panel colors, text, and uploaded images are stored together in shared application
state. The 2D editor and 3D preview use the same per-panel designs. The viewer
draws each panel's background color and artwork into a canvas texture sampled
with `TEXCOORD_1`. All four roof facets share the Roof design, while the metal
frame keeps its original material. Uploaded images and designs remain local to
the current browser session.
