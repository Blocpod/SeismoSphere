# Copyright and third-party notices

Copyright © 2026 Blocpod. All rights reserved in original copyrightable project materials owned by Blocpod. See [LICENSE](LICENSE).

The proprietary notice does not replace or override third-party licenses. Downloaded libraries and datasets remain separately licensed, including:

- **Three.js:** MIT; the setup script retains its license in `public/vendor/LICENSE-three.txt`.
- **QR Code Generator:** its upstream license is retained in `public/vendor/LICENSE-qrcode.txt`.
- **Flinn–Engdahl regionalization:** Young, Presgrave, Aichele, Wiens and Flinn (1996), *The Flinn–Engdahl Regionalisation Scheme, the 1995 revision*. The setup script builds a local index from checksum-verified [ObsPy 1.5.1 geodetics tables](https://github.com/obspy/obspy/tree/1.5.1/obspy/geodetics/data). See the [USGS overview](https://www.usgs.gov/programs/earthquake-hazards/science/flinn-engdahl-regions) for the grid's limitations. The original data remain separate from Blocpod's copyright.
- **Solar System Scope Earth imagery:** [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/), from [Solar System Scope](https://www.solarsystemscope.com/textures/). The application maps this imagery onto a 3D globe and combines it with illustrative lighting, cloud/night layers and research overlays. README screenshots depict those rendered compositions.
- **PB2002 plate boundaries:** ODC Attribution through [fraxen/tectonicplates](https://github.com/fraxen/tectonicplates). Cite Bird, P. (2003), *An updated digital model of plate boundaries*, G3, 4(3), 1027, doi:10.1029/2001GC000252.
- **Other scientific sources and runtime dependencies:** retain the source-specific terms and notices described in the [README credits](README.md#sources-and-credits), dependency distributions and documentation for Slab2, ETOPO, GEM faults, cratons, GNSS, station data and volcano reports. No ownership of these sources is claimed by Blocpod.

Public catalog observations, geological facts and third-party forecasting methodologies are not claimed as Blocpod copyright. Source-traced route records document provenance; they do not establish ownership of the source material or scientific validation.

- **cutde 26.3.6:** MIT, [cutde-org/cutde](https://github.com/cutde-org/cutde); triangular dislocation implementation based on Nikkhoo & Walter (2015). Its distribution retains the upstream license. The selected numerical reference fixture in `test/fixtures/cutde-halfspace.json` credits its pinned upstream commit and original MATLAB-result file checksum. Mako is separately licensed in its installed distribution.
