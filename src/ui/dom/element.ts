// A tag element with className as its class.
export function createElement<K extends keyof HTMLElementTagNameMap>(
  document: Document,
  tag: K,
  className: string,
): HTMLElementTagNameMap[K] {
  const created = document.createElement(tag);
  created.className = className;
  return created;
}

// createElement bound to document, for a view that builds many elements.
export function elementsOf(document: Document) {
  return <K extends keyof HTMLElementTagNameMap>(tag: K, className: string) =>
    createElement(document, tag, className);
}
