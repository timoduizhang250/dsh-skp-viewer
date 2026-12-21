# Third-Party Notices

`dsh-su-studio` is licensed under **AGPL-3.0-only**. The full project license is in
[`LICENSE`](LICENSE). This file records the third-party components distributed with the
plugin and the license texts that accompany them.

## Bundled Hew runtime

The plugin redistributes the following **unmodified official** Hew 1.5.2 Windows x64 files:

- `vendor/hew/win-x64/hew.exe`
- `vendor/hew/win-x64/hew-cli.exe`

- Project: Hew — <https://github.com/hew3d/hew>
- Release: <https://github.com/hew3d/hew/releases/tag/v1.5.2>
- Corresponding source for the binaries: <https://github.com/hew3d/hew/tree/v1.5.2>
- License: GNU Affero General Public License v3.0 only (`AGPL-3.0-only`), together with
  the Hew Plugin API Exception where applicable.
- Local copies: [`vendor/hew/win-x64/LICENSE`](vendor/hew/win-x64/LICENSE) and
  [`vendor/hew/win-x64/LICENSE-EXCEPTION`](vendor/hew/win-x64/LICENSE-EXCEPTION).

The plugin does not modify or repackage the Hew executables. The Simplified Chinese UI
overlay is a runtime script injected into Hew's WebView2 page.

## Bundled official Hew web viewer

The `.hew` sidebar preview redistributes the **unmodified official** Hew Viewer 1.5.2
web bundle from the `hew-viewer-v1.5.2.zip` release asset:

- `vendor/hew/viewer/hew-viewer.js`
- `vendor/hew/viewer/hew-viewer.wasm`

- Project / release / corresponding source: same Hew links as above (tag `v1.5.2`).
- License: AGPL-3.0-only, together with the Hew Plugin API Exception where applicable.
- Local copies: [`vendor/hew/viewer/LICENSE`](vendor/hew/viewer/LICENSE),
  [`vendor/hew/viewer/LICENSE-EXCEPTION`](vendor/hew/viewer/LICENSE-EXCEPTION),
  [`vendor/hew/viewer/README.txt`](vendor/hew/viewer/README.txt) and
  [`vendor/hew/viewer/THIRD-PARTY-NOTICES.txt`](vendor/hew/viewer/THIRD-PARTY-NOTICES.txt).

The files are served read-only from this plugin's host route to render local `.hew`
documents; they are not bundled into `lib/client.js` and are not modified.

## Simplified Chinese overlay

`src/hew-overlay-runtime.js`, `lib/hew-overlay.js`, `lib/hew-overlay-meta.json` and the
catalogs under `i18n/hew/` are distributed under AGPL-3.0-only. The English source
messages and the translation keys/templates derive from Hew 1.5.2 (AGPL-3.0-only);
the Simplified Chinese translations were produced for this project and are likewise
released under AGPL-3.0-only.

## Bundled 7-Zip

`vendor/7zip/7z.exe` and `vendor/7zip/7z.dll` are unmodified 7-Zip binaries by Igor Pavlov,
used only to extract files from a signature-verified official Hew installer.

- Project: 7-Zip — <https://www.7-zip.org/>
- Copyright: Igor Pavlov.
- License summary: 7z.dll is mainly GNU LGPL, with parts under LGPL + unRAR restriction,
  BSD 3-clause, and BSD 2-clause; other files are GNU LGPL.
- Full local notice: [`vendor/7zip/License.txt`](vendor/7zip/License.txt).

## JavaScript libraries bundled into `lib/client.js`

The browser bundle includes the following runtime libraries. Their full license texts are
kept in [`licenses/`](licenses/).

| Package | Version | License | Copyright / author | License text |
|---|---:|---|---|---|
| `openskp` | 1.11.0 | MIT | Copyright (c) 2024-2026 Ahsan Mehmood | [`licenses/openskp-LICENSE.txt`](licenses/openskp-LICENSE.txt) |
| `three` | 0.180.0 | MIT | Copyright © 2010-2025 three.js authors | [`licenses/three-LICENSE.txt`](licenses/three-LICENSE.txt) |
| `earcut` | 3.2.5 | ISC | Copyright (c) 2026, Mapbox | [`licenses/earcut-LICENSE.txt`](licenses/earcut-LICENSE.txt) |
| `fflate` | 0.8.4 | MIT | Copyright (c) 2026 Arjun Barrett | [`licenses/fflate-LICENSE.txt`](licenses/fflate-LICENSE.txt) |
| `flatbuffers` | 25.9.23 | Apache-2.0 | FlatBuffers authors | [`licenses/flatbuffers-LICENSE.txt`](licenses/flatbuffers-LICENSE.txt) |

`earcut`, `fflate` and `flatbuffers` are transitive dependencies of `openskp`.

## Development-only packages

The development dependencies are not included in the distributed plugin tarball:
`esbuild` (MIT), `playwright-core` (Apache-2.0), `react` (MIT), and `react-dom` (MIT).
They are installed through `npm ci` for building and testing. React is supplied by the
DSH host at runtime rather than bundled into `lib/client.js`.

## DeepSeek Harness

DeepSeek Harness itself is not included in this repository. The plugin only uses its
public client and host extension interfaces.
