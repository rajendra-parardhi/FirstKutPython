// Compile targets (v1): Flutter, bare React Native, React.js.
// HTML is an internal companion artifact only — never a user-facing target.
export const TARGETS = [
  { id: "flutter", label: "Flutter", badge: "Dart", lang: "dart", ext: ".dart", hint: "Compile-ready widget" },
  { id: "react_native", label: "React Native", badge: "RN", lang: "javascript", ext: ".js", hint: "Bare RN primitives" },
  { id: "react_js", label: "React.js", badge: "React", lang: "javascript", ext: ".jsx", hint: "JSX component + live preview" },
];

export const DEFAULT_TARGET = "flutter";

export function getTarget(id) {
  return TARGETS.find((t) => t.id === id) || TARGETS[0];
}

// Map a project file path to a Monaco language id (for syntax highlighting).
export function languageForPath(path = "") {
  const p = path.toLowerCase();
  if (p.endsWith(".dart")) return "dart";
  if (p.endsWith(".jsx") || p.endsWith(".tsx") || p.endsWith(".js") || p.endsWith(".ts")) return "javascript";
  if (p.endsWith(".json")) return "json";
  if (p.endsWith(".yaml") || p.endsWith(".yml")) return "yaml";
  if (p.endsWith(".html")) return "html";
  if (p.endsWith(".css")) return "css";
  if (p.endsWith(".md")) return "markdown";
  if (p.endsWith(".xml")) return "xml";
  return "plaintext";
}

// Completion providers per target (auto-suggestions in the editor).
// Each entry: { label, kind, detail, insertText } — insertText may use
// Monaco snippet syntax (${1:...}).
const SNIPPETS = {
  flutter: [
    { label: "stless", kind: "snippet", detail: "StatelessWidget", insertText: "class ${1:MyWidget} extends StatelessWidget {\n  const ${1:MyWidget}({super.key});\n\n  @override\n  Widget build(BuildContext context) {\n    return ${2:Container()};\n  }\n}" },
    { label: "stful", kind: "snippet", detail: "StatefulWidget", insertText: "class ${1:MyWidget} extends StatefulWidget {\n  const ${1:MyWidget}({super.key});\n\n  @override\n  State<${1:MyWidget}> createState() => _${1:MyWidget}State();\n}\n\nclass _${1:MyWidget}State extends State<${1:MyWidget}> {\n  @override\n  Widget build(BuildContext context) {\n    return ${2:Container()};\n  }\n}" },
    { label: "build", kind: "snippet", detail: "build method", insertText: "@override\nWidget build(BuildContext context) {\n  return ${1:Container()};\n}" },
    { label: "column", kind: "snippet", detail: "Column", insertText: "Column(\n  children: [\n    ${1}\n  ],\n)" },
    { label: "row", kind: "snippet", detail: "Row", insertText: "Row(\n  children: [\n    ${1}\n  ],\n)" },
    { label: "stack", kind: "snippet", detail: "Stack", insertText: "Stack(\n  children: [\n    ${1}\n  ],\n)" },
    { label: "container", kind: "snippet", detail: "Container", insertText: "Container(\n  padding: const EdgeInsets.all(${1:16}),\n  child: ${2:const SizedBox()},\n)" },
    { label: "text", kind: "snippet", detail: "Text", insertText: "Text('${1:Label}', style: TextStyle(fontSize: ${2:16}))" },
    { label: "materialapp", kind: "snippet", detail: "MaterialApp", insertText: "MaterialApp(\n  title: '${1:App}',\n  theme: appTheme,\n  home: const ${2:Home()},\n)" },
    { label: "scaffold", kind: "snippet", detail: "Scaffold", insertText: "Scaffold(\n  body: ${1:Container()},\n)" },
    { label: "edgeinsets", kind: "snippet", detail: "EdgeInsets", insertText: "EdgeInsets.all(${1:16})" },
    { label: "inkwell", kind: "snippet", detail: "InkWell", insertText: "InkWell(\n  onTap: () {},\n  child: ${1:const SizedBox()},\n)" },
  ],
  react_native: [
    { label: "rnfc", kind: "snippet", detail: "React Native component", insertText: "import React from 'react';\nimport {View, Text, StyleSheet} from 'react-native';\n\nexport default function ${1:MyScreen}() {\n  return (\n    <View style={styles.container}>\n      <Text>${2:Hello}</Text>\n    </View>\n  );\n}\n\nconst styles = StyleSheet.create({\n  container: {flex: 1, backgroundColor: '#ffffff'},\n});" },
    { label: "view", kind: "snippet", detail: "View", insertText: "<View style={styles.${1:container}}>${2}</View>" },
    { label: "text", kind: "snippet", detail: "Text", insertText: "<Text style={styles.${1:text}}>${2:Label}</Text>" },
    { label: "touchable", kind: "snippet", detail: "TouchableOpacity", insertText: "<TouchableOpacity onPress={() => {}}>\n  <Text>${1:Press}</Text>\n</TouchableOpacity>" },
    { label: "scrollview", kind: "snippet", detail: "ScrollView", insertText: "<ScrollView contentContainerStyle={styles.${1:content}}>\n  ${2}\n</ScrollView>" },
    { label: "sheet", kind: "snippet", detail: "StyleSheet.create", insertText: "const styles = StyleSheet.create({\n  ${1:container}: {},\n});" },
    { label: "usestate", kind: "snippet", detail: "useState", insertText: "const [${1:state}, set${2:State}] = useState(${3:null});" },
    { label: "useeffect", kind: "snippet", detail: "useEffect", insertText: "useEffect(() => {\n  ${1}\n}, []);" },
  ],
  react_js: [
    { label: "rfc", kind: "snippet", detail: "React component", insertText: "import React from 'react';\n\nexport default function ${1:MyComponent}() {\n  return (\n    <div>\n      ${2}\n    </div>\n  );\n}" },
    { label: "usestate", kind: "snippet", detail: "useState", insertText: "const [${1:state}, set${2:State}] = useState(${3:null});" },
    { label: "useeffect", kind: "snippet", detail: "useEffect", insertText: "useEffect(() => {\n  ${1}\n}, []);" },
    { label: "usememo", kind: "snippet", detail: "useMemo", insertText: "const ${1:value} = useMemo(() => ${2:compute()}, [${3}]);" },
    { label: "classname", kind: "snippet", detail: "className", insertText: "className=\"${1}\"" },
    { label: "onclick", kind: "snippet", detail: "onClick handler", insertText: "onClick={() => ${1}}" },
  ],
};

const KEYWORDS = {
  flutter: ["import", "class", "extends", "StatelessWidget", "StatefulWidget", "Widget", "build", "BuildContext", "Container", "Column", "Row", "Stack", "Text", "TextStyle", "Padding", "EdgeInsets", "Scaffold", "MaterialApp", "AppBar", "ListView", "InkWell", "GestureDetector", "SizedBox", "Expanded", "Center", "Align", "Colors", "ThemeData", "Color"],
  javascript: ["import", "export", "default", "function", "const", "let", "return", "useState", "useEffect", "useMemo", "useRef", "useCallback", "className", "style", "View", "Text", "TouchableOpacity", "ScrollView", "StyleSheet", "SafeAreaView", "FlatList", "Image", "Pressable"],
};

export function completionItemsFor(targetId, monaco) {
  const snippets = SNIPPETS[targetId] || SNIPPETS.flutter;
  const keywords = KEYWORDS[targetId === "flutter" ? "flutter" : "javascript"] || [];
  return [
    ...snippets.map((s) => ({
      label: s.label,
      kind: monaco.languages.CompletionItemKind.Snippet,
      detail: s.detail,
      insertText: s.insertText,
      insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
      documentation: s.detail,
    })),
    ...keywords.map((kw) => ({
      label: kw,
      kind: monaco.languages.CompletionItemKind.Keyword,
      insertText: kw,
      detail: "keyword",
    })),
  ];
}
