import React, { useEffect, useMemo, useState } from "react";
// @babel/standalone ships a UMD/CJS build; Vite's dev optimizer may expose it
// as a namespace with a `default` wrapper, while the production bundle may
// expose it directly. Resolve whichever shape has `transform`.
import * as BabelNS from "@babel/standalone";

const Babel = BabelNS?.transform ? BabelNS : (BabelNS?.default?.transform ? BabelNS.default : BabelNS?.default?.default);

// Live editable preview for React.js screen code.
// Compiles JSX in the parent (Babel standalone) and renders the component
// inside a sandboxed iframe using the React 18 UMD builds loaded from a CDN.
const REACT_CDN = "https://unpkg.com/react@18.3.1/umd/react.development.js";
const REACT_DOM_CDN = "https://unpkg.com/react-dom@18.3.1/umd/react-dom.development.js";

const PREVIEW_CSS = `
  html, body { margin: 0; padding: 0; background: #ffffff; }
  body { font-family: system-ui, -apple-system, 'Segoe UI', sans-serif; }
  #root { min-height: 100vh; }
  .preview-error {
    margin: 12px; padding: 12px; border-radius: 8px;
    background: #1f1115; color: #fca5a5; border: 1px solid #7f1d1d;
    font: 12px/1.5 ui-monospace, SFMono-Regular, Menlo, monospace;
    white-space: pre-wrap; word-break: break-word;
  }
`;

function compileJsx(source) {
  return Babel.transform(source, {
    filename: "Screen.tsx",
    presets: [
      ["env", { modules: "commonjs", targets: { chrome: "90" } }],
      ["react", { runtime: "classic" }],
      // Allow TypeScript-ish output from the model (interfaces/annotations)
      // even though the target file is .jsx.
      ["typescript", { isTSX: true, allExtensions: true }],
    ],
  }).code;
}

function buildSrcDoc(compiled) {
  // Escape "<" so a literal "</script>" in user code cannot close the tag.
  const safeCode = JSON.stringify(compiled).replace(/</g, "\\u003c");
  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <style>${PREVIEW_CSS}</style>
</head>
<body>
  <div id="root"></div>
  <script src="${REACT_CDN}"></script>
  <script src="${REACT_DOM_CDN}"></script>
  <script>
    (function () {
      var root = document.getElementById('root');
      function fail(message) {
        var pre = document.createElement('pre');
        pre.className = 'preview-error';
        pre.textContent = String(message);
        root.innerHTML = '';
        root.appendChild(pre);
      }
      try {
        var React = window.React;
        var ReactDOM = window.ReactDOM;
        if (!React || !ReactDOM) {
          fail('React preview libraries failed to load (network/CDN unavailable).');
          return;
        }
        var module = { exports: {} };
        var exports = module.exports;
        var require = function (name) {
          if (name === 'react') return React;
          if (name === 'react-dom') return ReactDOM;
          if (name === 'react-dom/client') {
            return { createRoot: function (el) { return ReactDOM.createRoot(el); } };
          }
          throw new Error('Unsupported import in live preview: ' + name);
        };
        var code = ${safeCode};
        (new Function('module', 'exports', 'require', 'React', code))(module, exports, require, React);
        var Component = module.exports && (module.exports.default || module.exports);
        var isComponent = typeof Component === 'function' || (Component && typeof Component === 'object' && Component.$$typeof);
        if (!isComponent) {
          throw new Error('No default component export found in this file.');
        }
        ReactDOM.createRoot(root).render(React.createElement(Component));
      } catch (err) {
        fail((err && (err.stack || err.message)) || err);
      }
    })();
  </script>
</body>
</html>`;
}

export function ReactLivePreview({ code, height = "100%" }) {
  const [debounced, setDebounced] = useState(code || "");

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(code || ""), 350);
    return () => clearTimeout(timer);
  }, [code]);

  const { srcDoc, compileError } = useMemo(() => {
    if (!(debounced || "").trim()) return { srcDoc: null, compileError: null };
    try {
      return { srcDoc: buildSrcDoc(compileJsx(debounced)), compileError: null };
    } catch (err) {
      return { srcDoc: null, compileError: err.message || String(err) };
    }
  }, [debounced]);

  if (!(debounced || "").trim()) {
    return (
      <div style={{ padding: 16, fontSize: 12, color: "var(--text-3)" }}>
        No code to preview yet.
      </div>
    );
  }

  if (compileError) {
    return (
      <div className="preview-error" style={{ margin: 12, padding: 12, borderRadius: 8, border: "1px solid var(--danger)", color: "var(--danger)", background: "var(--bg)", fontFamily: "monospace", fontSize: 12, whiteSpace: "pre-wrap" }}>
        JSX compile error:{"\n"}{compileError}
      </div>
    );
  }

  return (
    <iframe
      title="Live React Preview"
      srcDoc={srcDoc}
      sandbox="allow-scripts"
      style={{
        width: "100%",
        height,
        minHeight: 320,
        border: "none",
        background: "#ffffff",
        display: "block",
      }}
    />
  );
}
