# Third-party notices

## ExifTool 13.64

XVSMDR bundles ExifTool by Phil Harvey for local metadata reading, writing and removal.

- Project: https://exiftool.org/
- Source: https://github.com/exiftool/exiftool
- Official distribution source: https://sourceforge.net/projects/exiftool/files/
- Windows distribution SHA-256: `72c29c44d1e860eebcaefa71692d979af9858fe9a6d7d791a5e7f1dac77804af`
- macOS/Perl distribution SHA-256: `dcb9f6be1f6705ee826a92d1522e3fec1d0b3749cdc061b03c46873d5fe204fc`

Copyright 2003-2026, Phil Harvey. ExifTool is free software and may be redistributed under the same terms as Perl itself, either the Perl Artistic License or the GNU General Public License. The app bundle includes a copy of the GPL v3 license text for the ExifTool distribution files licensed under GPL. The project source and distribution documentation are available from the links above.

- GNU GPL v3: https://www.gnu.org/licenses/gpl-3.0.html
- Perl Artistic License: https://dev.perl.org/licenses/artistic.html

ExifTool is a separate command-line process used by XVSMDR. XVSMDR does not modify ExifTool's source.

## Rust and JavaScript dependencies

This project uses the Rust and JavaScript packages listed in `src-tauri/Cargo.toml` and `package.json`. Their licenses and copyright notices remain those of their respective authors. Dependency versions are recorded in the build configuration and supply chain should be audited before redistributing a release.
