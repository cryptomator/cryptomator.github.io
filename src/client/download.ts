export type MacArchitecture = 'apple-silicon' | 'intel' | 'unknown';
export type LinuxArchitecture = 'x86_64' | 'aarch64' | 'unknown';

/** Whether the current Mac runs Apple Silicon or Intel, from the WebGL renderer: Apple Silicon Macs have Apple GPUs. */
export function detectMacArchitecture(): MacArchitecture {
  if (navigator.appVersion.indexOf('Mac') === -1) {
    return 'unknown';
  }
  try {
    const canvas = document.createElement('canvas');
    const gl = (canvas.getContext('webgl') || canvas.getContext('experimental-webgl')) as WebGLRenderingContext | null;
    if (!gl) {
      return 'unknown';
    }
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
    if (debugInfo) {
      const renderer = String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) || '').toLowerCase();
      if (renderer.includes('apple')) {
        return 'apple-silicon';
      }
      if (renderer.includes('intel') || renderer.includes('amd') || renderer.includes('radeon')) {
        return 'intel';
      }
    }
  } catch {
    // detection failed, fall through to unknown
  }
  return 'unknown';
}

export function detectLinuxArchitecture(): LinuxArchitecture {
  const platform = navigator.platform.toLowerCase();
  if (!platform.includes('linux')) {
    return 'unknown';
  }
  if (platform.includes('aarch64') || platform.includes('arm')) {
    return 'aarch64';
  }
  // x86_64, x86-64, amd64 and anything else: most Linux desktops are x86_64
  return 'x86_64';
}

export function guessDownloadTab(locationHash: string): string {
  if (['#win', '#mac', '#linux', '#android', '#ios'].includes(locationHash)) {
    return locationHash;
  } else if (navigator.appVersion.indexOf('iPhone') !== -1 || navigator.appVersion.indexOf('iPad') !== -1 || navigator.appVersion.indexOf('iPod') !== -1) {
    return '#ios';
  } else if (navigator.appVersion.indexOf('Android') !== -1) {
    return '#android';
  } else if (navigator.appVersion.indexOf('Linux') !== -1 || navigator.appVersion.indexOf('X11') !== -1) {
    return '#linux';
  } else if (navigator.appVersion.indexOf('Mac') !== -1) {
    return '#mac';
  } else {
    return '#win';
  }
}
