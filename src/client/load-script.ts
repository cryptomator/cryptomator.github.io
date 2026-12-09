const loads = new Map<string, Promise<void>>();

/** Loads an external classic script once per document. A failed load is forgotten, so the next call tries again. */
export function loadScript(src: string): Promise<void> {
  let load = loads.get(src);
  if (!load) {
    load = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = src;
      script.addEventListener('load', () => resolve());
      script.addEventListener('error', () => {
        loads.delete(src);
        script.remove();
        reject(new Error(`Loading ${src} failed`));
      });
      document.head.append(script);
    });
    loads.set(src, load);
  }
  return load;
}
