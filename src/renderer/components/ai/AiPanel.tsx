/**
 * AI tools panel — every action goes through the sidecar's provider
 * abstraction (window.api.sidecar.aiChat). Ollama (local) is the default so
 * the app stays offline; OpenAI/Anthropic are BYO-key, injected by the main
 * process. The panel only ever sends the *kept* transcript text: excluded
 * words are edits the user already made and shouldn't leak into summaries.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { EdlWord } from '../../../shared/types/edl';
import './AiPanel.css';

interface AiPanelProps {
  words: EdlWord[];
  onClose: () => void;
}

type ProviderId = 'ollama' | 'openai' | 'anthropic';

const CLOUD_DEFAULT_MODELS: Record<Exclude<ProviderId, 'ollama'>, string> = {
  openai: 'gpt-4o-mini',
  anthropic: 'claude-haiku-4-5-20251001',
};

const PROMPTS = {
  summary:
    'Summarize this transcript in one tight paragraph, then 3-5 bullet key points. ' +
    'Plain text only.',
  chapters:
    'Propose 4-8 chapter titles for this transcript. One per line, formatted as ' +
    '"MM:SS Title" using the approximate time each topic starts. No other text.',
  titles:
    'Suggest 5 compelling episode/video titles for this transcript. One per line, ' +
    'no numbering, no other text.',
} as const;

type ActionId = keyof typeof PROMPTS;

const ACTION_LABELS: Record<ActionId, string> = {
  summary: 'Summarize',
  chapters: 'Chapter titles',
  titles: 'Title ideas',
};

/** Kept words with minute markers so the model can anchor chapter times. */
function transcriptForPrompt(words: EdlWord[]): string {
  const parts: string[] = [];
  let lastMarker = -1;
  for (const w of words) {
    if (w.excluded) continue;
    const minute = Math.floor(w.start / 60);
    if (minute > lastMarker) {
      lastMarker = minute;
      parts.push(`\n[${minute}:00]`);
    }
    parts.push(w.word);
  }
  return parts.join(' ').trim();
}

const AiPanel: React.FC<AiPanelProps> = ({ words, onClose }) => {
  const [provider, setProvider] = useState<ProviderId>('ollama');
  const [model, setModel] = useState('llama3.1:8b');
  const [ollamaModels, setOllamaModels] = useState<string[]>([]);
  const [ollamaError, setOllamaError] = useState<string | null>(null);
  const [busy, setBusy] = useState<ActionId | null>(null);
  const [output, setOutput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    window.api.sidecar
      .ollamaModels()
      .then((res) => {
        setOllamaModels(res.models);
        setOllamaError(res.error ?? null);
        if (res.models.length > 0 && !res.models.includes('llama3.1:8b')) {
          setModel(res.models[0]);
        }
      })
      .catch((e) => setOllamaError(e instanceof Error ? e.message : String(e)));
  }, []);

  const switchProvider = useCallback((next: ProviderId) => {
    setProvider(next);
    if (next === 'ollama') {
      setModel(ollamaModels[0] ?? 'llama3.1:8b');
    } else {
      setModel(CLOUD_DEFAULT_MODELS[next]);
    }
  }, [ollamaModels]);

  const runAction = useCallback(
    async (action: ActionId) => {
      setBusy(action);
      setError(null);
      setCopied(false);
      try {
        const transcript = transcriptForPrompt(words);
        if (!transcript) throw new Error('transcript is empty');
        const res = await window.api.sidecar.aiChat({
          provider,
          model,
          messages: [
            { role: 'system', content: 'You are an assistant for a podcast/video editor.' },
            { role: 'user', content: `${PROMPTS[action]}\n\nTranscript:\n${transcript}` },
          ],
        });
        setOutput(res.content.trim());
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        setBusy(null);
      }
    },
    [words, provider, model]
  );

  const copyOutput = useCallback(async () => {
    await navigator.clipboard.writeText(output);
    setCopied(true);
  }, [output]);

  return (
    <div className="ai-panel" data-testid="ai-panel">
      <div className="ai-panel-header">
        <h3>AI Tools</h3>
        <button className="close" onClick={onClose} aria-label="Close AI panel">✕</button>
      </div>

      <div className="ai-panel-config">
        <label>
          Provider
          <select
            value={provider}
            onChange={(e) => switchProvider(e.target.value as ProviderId)}
          >
            <option value="ollama">Ollama (local)</option>
            <option value="openai">OpenAI (API key)</option>
            <option value="anthropic">Anthropic (API key)</option>
          </select>
        </label>
        <label>
          Model
          {provider === 'ollama' && ollamaModels.length > 0 ? (
            <select value={model} onChange={(e) => setModel(e.target.value)}>
              {ollamaModels.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          ) : (
            <input value={model} onChange={(e) => setModel(e.target.value)} />
          )}
        </label>
      </div>

      {provider === 'ollama' && ollamaError && (
        <p className="ai-panel-warning">
          Ollama unreachable ({ollamaError}). Start Ollama or pick a cloud provider.
        </p>
      )}

      <div className="ai-panel-actions">
        {(Object.keys(PROMPTS) as ActionId[]).map((action) => (
          <button
            key={action}
            onClick={() => runAction(action)}
            disabled={busy !== null || words.length === 0}
          >
            {busy === action ? 'Working…' : ACTION_LABELS[action]}
          </button>
        ))}
      </div>

      {error && <p className="ai-panel-error">Error: {error}</p>}

      {output && (
        <div className="ai-panel-output">
          <pre>{output}</pre>
          <button onClick={copyOutput}>{copied ? 'Copied ✓' : 'Copy'}</button>
        </div>
      )}
    </div>
  );
};

export default AiPanel;
