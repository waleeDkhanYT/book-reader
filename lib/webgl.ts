/**
 * Checks whether WebGL 2 is supported in the current browser environment.
 */
export function isWebGL2Supported(): boolean {
  if (typeof window === 'undefined') {
    return true;
  }
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGL2RenderingContext && canvas.getContext('webgl2')
    );
  } catch {
    return false;
  }
}
