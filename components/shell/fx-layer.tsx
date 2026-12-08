/** CRT screen effects. Visibility is controlled entirely by CSS (data-fx and media queries). */
export function FxLayer() {
  return (
    <>
      <div aria-hidden="true" className="fx-layer fx-scanlines" />
      <div aria-hidden="true" className="fx-layer fx-vignette" />
      <div aria-hidden="true" className="fx-layer overflow-hidden">
        <div className="fx-roll" />
      </div>
    </>
  );
}
