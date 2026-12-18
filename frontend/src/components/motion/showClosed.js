// Lets any screen announce a close; ClosedShowcase (mounted once) listens.
let listener = null;

export function showClosed(id) {
  listener?.(id);
}

export function showClosedListener(fn) {
  listener = fn;
  return () => { if (listener === fn) listener = null; };
}
