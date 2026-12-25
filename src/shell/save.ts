/** The map as ordinary files a person can keep. */
import devanagari from '@fontsource/gotu/files/gotu-devanagari-400-normal.woff2?inline';
import latin from '@fontsource/gotu/files/gotu-latin-400-normal.woff2?inline';

/** A file carries its own letters, so that it looks the same wherever it is opened. */
export async function svgFile(draw: (fonts: string) => string): Promise<Blob> {
  const face = (src: string, range: string) => `@font-face{font-family:Gotu;src:url(${src}) format('woff2');unicode-range:${range}}`;
  return new Blob([draw(face(devanagari, 'U+0900-097F,U+200C-200D,U+25CC') + face(latin, 'U+0000-00FF,U+2018-201D'))], { type: 'image/svg+xml' });
}

/** A4 at 300 dots to the inch. */
export async function pngFile(svg: Blob): Promise<Blob> {
  const url = URL.createObjectURL(svg), img = new Image();
  try {
    img.src = url;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = 2480;
    c.height = 3508;
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    return await new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('no picture'))), 'image/png'));
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function saveFile(file: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
