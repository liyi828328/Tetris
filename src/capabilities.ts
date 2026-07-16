export function supportsWebGL2(doc: Document): boolean {
  try {
    const canvas = doc.createElement('canvas');
    return canvas.getContext('webgl2') !== null;
  } catch {
    return false;
  }
}
