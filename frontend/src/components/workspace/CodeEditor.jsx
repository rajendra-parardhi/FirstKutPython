import React, { useEffect, useRef } from "react";
import Editor from "@monaco-editor/react";
import { completionItemsFor } from "../../targets";

// Monaco editor with per-target completion providers (Dart widget snippets /
// RN primitives / React hooks+JSX) plus Monaco's built-in word-based suggestions.
export function CodeEditor({ value, onChange, language = "plaintext", target = "flutter", height = "100%", readOnly = false }) {
  const providerRef = useRef(null);
  const monacoRef = useRef(null);

  const registerProviders = (monaco) => {
    if (!monaco) return;
    if (providerRef.current) {
      try { providerRef.current.dispose(); } catch { /* ignore */ }
      providerRef.current = null;
    }
    const langs = target === "flutter" ? ["dart"] : ["javascript"];
    const items = completionItemsFor(target, monaco);
    const disposables = langs.map((lang) =>
      monaco.languages.registerCompletionItemProvider(lang, {
        triggerCharacters: [".", "<", " ", "(", ":"],
        provideCompletionItems: (model, position) => {
          const word = model.getWordUntilPosition(position);
          const range = {
            startLineNumber: position.lineNumber,
            endLineNumber: position.lineNumber,
            startColumn: word.startColumn,
            endColumn: word.endColumn,
          };
          return { suggestions: items.map((item) => ({ ...item, range })) };
        },
      }),
    );
    providerRef.current = { dispose: () => disposables.forEach((d) => d.dispose()) };
  };

  useEffect(() => {
    if (monacoRef.current) registerProviders(monacoRef.current);
    return () => {
      if (providerRef.current) {
        try { providerRef.current.dispose(); } catch { /* ignore */ }
        providerRef.current = null;
      }
    };
    // Re-register whenever the target changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);

  const monacoTheme = document.documentElement.getAttribute("data-theme") === "light" ? "light" : "vs-dark";

  return (
    <Editor
      height={height}
      language={language}
      theme={monacoTheme}
      value={value}
      onChange={(next) => onChange?.(next ?? "")}
      loading={<div style={{ padding: 16, color: "var(--text-3)", fontSize: 12 }}>Loading editor…</div>}
      onMount={(editor, monaco) => {
        monacoRef.current = monaco;
        registerProviders(monaco);
      }}
      options={{
        readOnly,
        minimap: { enabled: false },
        fontSize: 13,
        lineHeight: 20,
        fontFamily: "'JetBrains Mono', 'Fira Code', Consolas, monospace",
        tabSize: 2,
        insertSpaces: true,
        automaticLayout: true,
        scrollBeyondLastLine: false,
        smoothScrolling: true,
        padding: { top: 12, bottom: 12 },
        wordBasedSuggestions: "all",
        quickSuggestions: { other: true, comments: false, strings: false },
        suggestOnTriggerCharacters: true,
        fixedOverflowWidgets: true,
        renderWhitespace: "selection",
        scrollbar: { verticalScrollbarSize: 8, horizontalScrollbarSize: 8 },
      }}
    />
  );
}
