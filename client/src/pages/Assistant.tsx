import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUp,
  Bot,
  CheckCircle2,
  Info,
  Loader2,
  RefreshCw,
  Sparkles,
  User,
  Zap,
} from 'lucide-react';
import { api } from '../lib/api';
import { cn, renderMarkdownBlocks } from '../lib/format';
import { useFetch } from '../lib/useFetch';
import type { ChatMessage, Insight } from '../lib/types';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  LoadingBlock,
  PageHeader,
  useToast,
} from '../components/ui';

const SUGGESTIONS = [
  'Which students are unallocated and why?',
  'Summarise the current examination plan.',
  'How can I improve hall utilisation?',
  'Is any invigilator short of coverage?',
  'Are there any scheduling conflicts?',
];

function InlineText({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return (
    <>
      {parts.map((part, index) =>
        part.startsWith('**') && part.endsWith('**') ? (
          <strong key={index} className="font-semibold text-mist-100">
            {part.slice(2, -2)}
          </strong>
        ) : (
          <span key={index}>{part}</span>
        ),
      )}
    </>
  );
}

function Markdown({ text }: { text: string }) {
  return (
    <div className="space-y-1.5">
      {renderMarkdownBlocks(text).map((block, index) => {
        if (block.type === 'heading') {
          return (
            <p key={index} className="font-display text-[13px] font-semibold text-mist-100">
              {block.content}
            </p>
          );
        }
        if (block.type === 'bullet') {
          return (
            <p key={index} className="flex gap-2 text-[12.5px] leading-relaxed text-mist-300">
              <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-violet-400" />
              <span>
                <InlineText text={block.content} />
              </span>
            </p>
          );
        }
        if (!block.content) return <div key={index} className="h-1" />;
        return (
          <p key={index} className="text-[12.5px] leading-relaxed text-mist-300">
            <InlineText text={block.content} />
          </p>
        );
      })}
    </div>
  );
}

export function Assistant() {
  const status = useFetch<any>(() => api.aiStatus(), []);
  const insights = useFetch<{ insights: Insight[]; mode: string }>(() => api.insights(), []);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [mode, setMode] = useState<'gemini' | 'local'>('local');
  const [notice, setNotice] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const toast = useToast();

  useEffect(() => {
    if (status.data?.mode) setMode(status.data.mode);
  }, [status.data]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, sending]);

  async function send(question: string) {
    const trimmed = question.trim();
    if (!trimmed || sending) return;
    const next: ChatMessage[] = [...messages, { role: 'user', content: trimmed }];
    setMessages(next);
    setInput('');
    setSending(true);
    setNotice(null);
    try {
      const result = await api.chat(next);
      setMessages([...next, { role: 'assistant', content: result.reply }]);
      setMode(result.mode === 'gemini' ? 'gemini' : 'local');
      setNotice(result.notice ?? null);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'The assistant could not answer';
      setMessages([...next, { role: 'assistant', content: `I could not answer that: ${message}` }]);
      toast.push(message, 'error');
    } finally {
      setSending(false);
    }
  }

  const configured = status.data?.configured as boolean | undefined;

  return (
    <div>
      <PageHeader
        eyebrow="Intelligence"
        title="AI examination assistant"
        subtitle="Ask questions about your live examination data. The assistant explains and advises — it never overrides a validated seat allocation."
        actions={
          <>
            <Badge tone={mode === 'gemini' ? 'mint' : 'amber'}>
              {mode === 'gemini' ? 'Gemini connected' : 'Local analyst mode'}
            </Badge>
            {messages.length > 0 ? (
              <Button
                icon={<RefreshCw className="h-4 w-4" />}
                onClick={() => {
                  setMessages([]);
                  setNotice(null);
                }}
              >
                New conversation
              </Button>
            ) : null}
          </>
        }
      />

      <div className="grid gap-4 xl:grid-cols-[1fr_340px]">
        <Card className="flex h-[calc(100vh-230px)] min-h-[520px] flex-col overflow-hidden">
          <div className="flex items-center gap-2.5 border-b border-white/[0.06] px-4 py-3">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-violet-500/25 bg-violet-500/10 text-violet-400">
              <Sparkles className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[12.5px] font-semibold text-mist-100">ExamFlow Assistant</p>
              <p className="truncate text-[10.5px] text-mist-500">
                {status.data?.model ?? 'ExamFlow Local Analyst'} · data-grounded, read-only
              </p>
            </div>
            <span
              className={cn(
                'h-1.5 w-1.5 rounded-full',
                mode === 'gemini' ? 'bg-mint-400 animate-pulse-ring' : 'bg-amber-400',
              )}
            />
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
            {messages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center text-center">
                <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-violet-500/20 bg-violet-500/[0.07]">
                  <Bot className="h-5 w-5 text-violet-400" />
                </div>
                <p className="font-display text-[15px] font-semibold text-mist-100">Ask about your examination plan</p>
                <p className="mt-1.5 max-w-md text-[12px] leading-relaxed text-mist-400">
                  The assistant reads your students, halls, allocations and duty roster. Answers cite exact figures from
                  the database — never invented numbers.
                </p>
                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  {SUGGESTIONS.map((suggestion) => (
                    <button
                      key={suggestion}
                      onClick={() => send(suggestion)}
                      className="rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-[11.5px] text-mist-300 transition hover:border-violet-500/40 hover:text-mist-100"
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((message, index) => (
                <div
                  key={index}
                  className={cn('flex gap-2.5', message.role === 'user' ? 'justify-end' : 'justify-start')}
                >
                  {message.role === 'assistant' ? (
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-violet-500/25 bg-violet-500/10 text-violet-400">
                      <Sparkles className="h-3.5 w-3.5" />
                    </span>
                  ) : null}
                  <div
                    className={cn(
                      'max-w-[85%] rounded-2xl px-3.5 py-2.5',
                      message.role === 'user'
                        ? 'rounded-br-md bg-violet-500 text-white'
                        : 'rounded-bl-md border border-white/[0.07] bg-white/[0.03]',
                    )}
                  >
                    {message.role === 'user' ? (
                      <p className="whitespace-pre-wrap text-[12.5px] leading-relaxed">{message.content}</p>
                    ) : (
                      <Markdown text={message.content} />
                    )}
                  </div>
                  {message.role === 'user' ? (
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-mist-300">
                      <User className="h-3.5 w-3.5" />
                    </span>
                  ) : null}
                </div>
              ))
            )}
            {sending ? (
              <div className="flex items-center gap-2 text-[11.5px] text-mist-400">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-violet-500/25 bg-violet-500/10 text-violet-400">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                </span>
                Analysing your examination data…
              </div>
            ) : null}
            <div ref={endRef} />
          </div>

          {notice ? (
            <div className="mx-4 mb-2 flex items-start gap-2 rounded-xl border border-amber-400/25 bg-amber-400/[0.06] px-3 py-2 text-[11px] leading-relaxed text-amber-400">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{notice}</span>
            </div>
          ) : null}

          <form
            onSubmit={(event) => {
              event.preventDefault();
              void send(input);
            }}
            className="border-t border-white/[0.06] p-3"
          >
            <div className="flex items-end gap-2">
              <textarea
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey) {
                    event.preventDefault();
                    void send(input);
                  }
                }}
                rows={1}
                placeholder="Ask about allocations, capacity, conflicts or duties…"
                className="input max-h-32 min-h-[42px] resize-none py-2.5"
                aria-label="Message the assistant"
              />
              <Button type="submit" variant="primary" loading={sending} disabled={!input.trim()} className="h-[42px] px-3">
                <ArrowUp className="h-4 w-4" />
              </Button>
            </div>
            <p className="mt-1.5 px-1 text-[10px] text-mist-500">
              Shift + Enter for a new line. The assistant cannot modify allocations — the deterministic engine stays
              authoritative.
            </p>
          </form>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader
              title="Planning issues"
              subtitle="Deterministic diagnostics from your live data"
              icon={<Zap className="h-4 w-4" />}
              action={<Badge tone="muted">{insights.data?.insights.length ?? 0}</Badge>}
            />
            {insights.loading && !insights.data ? (
              <LoadingBlock rows={4} label="Scanning…" />
            ) : (
              <div className="space-y-2 px-4 pb-4 pt-3">
                {(insights.data?.insights ?? []).map((insight) => (
                  <div key={insight.id} className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
                    <div className="flex items-start gap-2">
                      <span className="mt-0.5 shrink-0">
                        {insight.severity === 'critical' ? (
                          <AlertTriangle className="h-3.5 w-3.5 text-rose-400" />
                        ) : insight.severity === 'warning' ? (
                          <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                        ) : insight.severity === 'ok' ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-mint-400" />
                        ) : (
                          <Info className="h-3.5 w-3.5 text-cyan-300" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <p className="text-[12px] font-medium leading-snug text-mist-100">{insight.title}</p>
                        <p className="mt-0.5 text-[11px] leading-relaxed text-mist-400">{insight.detail}</p>
                        <p className="mt-1 text-[10.5px] leading-relaxed text-violet-300">{insight.action}</p>
                      </div>
                    </div>
                  </div>
                ))}
                {(insights.data?.insights ?? []).length === 0 ? (
                  <p className="py-4 text-center text-[11.5px] text-mist-500">No issues detected.</p>
                ) : null}
              </div>
            )}
          </Card>

          <Card>
            <CardHeader title="Integration" subtitle="How the assistant is wired" icon={<Bot className="h-4 w-4" />} />
            <div className="space-y-2.5 px-4 pb-4 pt-3 text-[11.5px] leading-relaxed text-mist-400">
              <div className="flex items-start gap-2">
                <span
                  className={cn(
                    'mt-1 h-1.5 w-1.5 shrink-0 rounded-full',
                    configured ? 'bg-mint-400' : 'bg-amber-400',
                  )}
                />
                <p>
                  {configured
                    ? 'A Gemini API key is configured on the server. Requests are proxied through the ExamFlow backend, so the key never reaches the browser.'
                    : 'No Gemini API key is configured. The assistant runs in local analyst mode using deterministic reasoning over the same live data, so the platform stays fully functional.'}
                </p>
              </div>
              <div className="flex items-start gap-2">
                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-violet-400" />
                <p>
                  The assistant is read-only. It cannot write seats, override constraints or bypass validation — every
                  allocation still comes from the deterministic engine.
                </p>
              </div>
              {!configured ? (
                <div className="rounded-lg border border-white/[0.07] bg-ink-900/60 px-2.5 py-2 font-mono text-[10.5px] text-mist-300">
                  GEMINI_API_KEY=your-key-here
                </div>
              ) : null}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
