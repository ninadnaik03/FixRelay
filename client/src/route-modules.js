let documentationPromise;
let code0Promise;

export function loadDocumentation() {
  return documentationPromise ??= import('./Documentation.jsx');
}

export function loadCode0Usage() {
  return code0Promise ??= import('./docs/Code0Usage.jsx');
}
