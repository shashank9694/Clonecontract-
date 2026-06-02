import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism';
import { useState } from 'react';
import toast from 'react-hot-toast';

export default function CodeViewer({ code, language = 'solidity', title, downloadName }) {
  const [copied, setCopied] = useState(false);

  const copyToClipboard = async () => {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    toast.success('Copied to clipboard!');
    setTimeout(() => setCopied(false), 2000);
  };

  const downloadFile = () => {
    const blob = new Blob([code], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = downloadName || 'contract.sol';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="rounded-xl overflow-hidden border border-dark-600">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-2 bg-dark-700 border-b border-dark-600">
        <div className="flex items-center gap-2">
          <div className="flex gap-1.5">
            <div className="w-3 h-3 rounded-full bg-red-500/70" />
            <div className="w-3 h-3 rounded-full bg-yellow-500/70" />
            <div className="w-3 h-3 rounded-full bg-green-500/70" />
          </div>
          {title && <span className="text-sm text-slate-400 ml-2">{title}</span>}
        </div>
        <div className="flex items-center gap-2">
          {downloadName && (
            <button
              onClick={downloadFile}
              className="text-xs text-slate-400 hover:text-slate-200 px-2 py-1 rounded hover:bg-dark-600 transition-colors"
            >
              Download
            </button>
          )}
          <button
            onClick={copyToClipboard}
            className="text-xs text-slate-400 hover:text-slate-200 px-2 py-1 rounded hover:bg-dark-600 transition-colors"
          >
            {copied ? '✓ Copied' : 'Copy'}
          </button>
        </div>
      </div>

      {/* Code */}
      <SyntaxHighlighter
        language={language}
        style={vscDarkPlus}
        customStyle={{ margin: 0, borderRadius: 0, background: '#0a0a0f', fontSize: '13px', maxHeight: '500px' }}
        showLineNumbers
      >
        {code}
      </SyntaxHighlighter>
    </div>
  );
}
