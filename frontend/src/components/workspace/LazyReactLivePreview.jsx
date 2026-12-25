import React, { Suspense, lazy } from "react";

// Code-split entry point: @babel/standalone is ~3 MB, so it is only fetched
// when a React.js screen preview is actually rendered.
const Inner = lazy(() =>
  import("./ReactLivePreview").then((mod) => ({ default: mod.ReactLivePreview })),
);

export function LazyReactLivePreview(props) {
  return (
    <Suspense
      fallback={
        <div style={{ padding: 16, fontSize: 12, color: "var(--text-3)", display: "flex", alignItems: "center", gap: 8 }}>
          <span className="spin-ring" /> Loading live React preview…
        </div>
      }
    >
      <Inner {...props} />
    </Suspense>
  );
}
