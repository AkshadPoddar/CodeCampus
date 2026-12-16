import Editor, { loader } from '@monaco-editor/react';
import { useEffect, useRef, useState } from 'react';
import * as monaco from 'monaco-editor/esm/vs/editor/editor.api.js';
import 'monaco-editor/esm/vs/base/browser/ui/codicons/codiconStyles.js';
import 'monaco-editor/esm/vs/editor/browser/coreCommands.js';
import 'monaco-editor/esm/vs/editor/contrib/bracketMatching/browser/bracketMatching.js';
import 'monaco-editor/esm/vs/editor/contrib/clipboard/browser/clipboard.js';
import 'monaco-editor/esm/vs/editor/contrib/comment/browser/comment.js';
import 'monaco-editor/esm/vs/editor/contrib/contextmenu/browser/contextmenu.js';
import 'monaco-editor/esm/vs/editor/contrib/find/browser/findController.js';
import 'monaco-editor/esm/vs/editor/contrib/folding/browser/folding.js';
import 'monaco-editor/esm/vs/editor/contrib/indentation/browser/indentation.js';
import 'monaco-editor/esm/vs/editor/contrib/toggleTabFocusMode/browser/toggleTabFocusMode.js';
import 'monaco-editor/esm/vs/basic-languages/java/java.contribution.js';
import EditorWorker from 'monaco-editor/esm/vs/editor/editor.worker.js?worker';

globalThis.MonacoEnvironment = { getWorker: () => new EditorWorker() };
loader.config({ monaco });
monaco.editor.defineTheme('codecampus-dark', {
  base: 'vs-dark', inherit: true, rules: [],
  colors: { 'editor.background': '#0c1712', 'editorLineNumber.foreground': '#86a796', 'editor.lineHighlightBackground': '#15271e' },
});

export function EditorLoading() {
  return <p role="status" className="judge-editor-state">Loading Java editor…</p>;
}

export default function MonacoEditor({ code, fontSize, changeCode, run, submit }) {
  const [failed, setFailed] = useState(false);
  const commands = useRef({ run, submit });
  useEffect(() => { commands.current = { run, submit }; }, [run, submit]);
  useEffect(() => {
    let mounted = true;
    void loader.init().catch(() => { if (mounted) setFailed(true); });
    return () => { mounted = false; };
  }, []);

  if (failed) return <>
    <p role="alert">The Java editor could not load. You can continue editing in the text area.</p>
    <textarea aria-label="Java source code" className="judge-source-fallback" value={code} onChange={(event) => changeCode(event.target.value)} />
  </>;

  return <Editor language="java" theme="codecampus-dark" value={code} onChange={(value) => changeCode(value ?? '')}
    loading={<EditorLoading />} options={{
      ariaLabel: 'Java source code', fontSize, minimap: { enabled: false }, automaticLayout: true,
      tabSize: 2, insertSpaces: true, bracketPairColorization: { enabled: true }, scrollBeyondLastLine: false, wordWrap: 'on',
    }} onMount={(editor) => {
      editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => commands.current.run());
      editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.Enter, () => commands.current.submit());
    }} />;
}
