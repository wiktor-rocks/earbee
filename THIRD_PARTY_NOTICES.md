# Third-party software

EarBee itself is MIT-licensed (see [LICENSE](LICENSE)). It is built on, and its releases include, the following. Each keeps its own licence.

| What                                                                                                                                | Used for                                        | Licence                                                              | Where                                                                                                                                                                                      |
| ----------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [Signalsmith Stretch](https://signalsmith-audio.co.uk/code/stretch/) 1.3.2, by Signalsmith Audio                                    | Changing speed and pitch                        | MIT                                                                  | Copied into `src/vendor/signalsmith-stretch/`, with one fix and one addition, mixing the stems (both described in its README.md there)                                                     |
| [Mediabunny](https://mediabunny.dev), by Vanilagy                                                                                   | Reading media files; decoding audio and video   | MPL-2.0                                                              | Used unmodified, from npm; its source is at <https://github.com/Vanilagy/mediabunny>                                                                                                       |
| [wavesurfer.js](https://wavesurfer.xyz), by katspaugh and contributors                                                              | The waveform                                    | BSD-3-Clause                                                         | Unmodified, from npm                                                                                                                                                                       |
| [Beat This!](https://github.com/CPJKU/beat_this), by Francesco Foscarin, Jan Schlüter and Gerhard Widmer (JKU Linz)                 | Finding beats and downbeats                     | MIT                                                                  | The `small0` model weights, exported to ONNX as `models/beat-this-small.onnx` (`scripts/export-beat-model.py`); the pre- and post-processing ported to JS in `src/core/`                   |
| [ONNX Runtime](https://onnxruntime.ai), by Microsoft                                                                                | Running the beat and stem models                | MIT                                                                  | Unmodified, from npm (`onnxruntime-node`); the releases include its native library for their system                                                                                        |
| [Microsoft Visual C++ runtime](https://learn.microsoft.com/cpp/windows/latest-supported-vc-redist), by Microsoft                    | What ONNX Runtime needs on Windows              | Microsoft's licence terms for Visual Studio's distributable code     | Windows only: `msvcp140.dll`, `vcruntime140.dll` and three more, unmodified, next to ONNX Runtime's files (`scripts/after-pack.cjs`), from Visual Studio's redistributable files           |
| [Righteous](https://fonts.google.com/specimen/Righteous), by Astigmatic                                                             | The logo and headings                           | SIL Open Font License 1.1                                            | From npm (`@fontsource/righteous`); also in `site/fonts/`                                                                                                                                  |
| [Nunito](https://github.com/googlefonts/nunito), by the Nunito Project Authors                                                      | Everything else                                 | SIL Open Font License 1.1                                            | From npm (`@fontsource-variable/nunito`); also in `site/fonts/`                                                                                                                            |
| [Electron](https://www.electronjs.org), with Chromium and Node.js                                                                   | The app around the page                         | MIT (Chromium and Node.js under their own licences)                  | The releases include Electron's `LICENSE` and `LICENSES.chromium.html`                                                                                                                     |
| [electron-updater](https://github.com/electron-userland/electron-builder), by the electron-builder contributors                     | Updating the Windows installer and the AppImage | MIT                                                                  | Unmodified, from npm                                                                                                                                                                       |
| [yt-dlp](https://github.com/yt-dlp/yt-dlp)                                                                                          | Downloading and searching (From YouTube…)       | The Unlicense                                                        | Not included: EarBee downloads it from yt-dlp's GitHub releases on first use and checks its SHA-256                                                                                        |
| [Demucs](https://github.com/adefossez/demucs) v4 (`htdemucs_6s`), by Alexandre Défossez, Simon Rouard and Francisco Massa (Meta AI) | Separating a song into stems                    | Code: MIT. **The weights: unclear, likely CC BY-NC 4.0** (see below) | Not included: EarBee downloads the model (exported to ONNX by `scripts/export-stem-model.py`) on first use, from [EarBee/models](https://github.com/EarBee/models), and checks its SHA-256 |

**The stem model's licence.** Demucs's code is MIT, but its author writes that the licence of its trained weights "is not clear", and that the six-stem model EarBee uses "was trained only on Meta internal dataset, which likely means CC-NC-BY license is applicable, as it was the case for all models released by FAIR" (Demucs's README, "License"). So the model is treated as free for non-commercial use, with credit to Demucs and Meta. It isn't part of EarBee and isn't covered by EarBee's MIT licence: it's a separate download, from [EarBee/models](https://github.com/EarBee/models), whose README says the same.

## The licence texts

This file and EarBee's `LICENSE` are inside every release, in the app's `resources/app.asar`. So are the licence texts of Mediabunny, wavesurfer.js, electron-updater and the two fonts, each in its package's folder under `node_modules/`. Those of Electron and Chromium are next to the app. The ones that don't come with their packages are here.

**Signalsmith Stretch** (and Signalsmith Linear, which it's built with), **Beat This!** and **ONNX Runtime** are under the MIT License:

```text
Signalsmith Stretch:  Copyright (c) 2022 Geraint Luff / Signalsmith Audio Ltd.
Signalsmith Linear:   Copyright (c) 2025 Signalsmith Audio
Beat This!:           Copyright (c) 2024 Institute of Computational Perception, JKU Linz, Austria
ONNX Runtime:         Copyright (c) Microsoft Corporation

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

ONNX Runtime is itself built on other open-source software, listed with its licences in its [ThirdPartyNotices.txt](https://github.com/microsoft/onnxruntime/blob/v1.30.0/ThirdPartyNotices.txt).
