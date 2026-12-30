import { useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  BookOpenText,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileText,
  GraduationCap,
  HelpCircle,
  Loader2,
  MessageSquareQuote,
  Plus,
  Rocket,
  ScrollText,
  Send,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select } from '@/components/ui/select';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { Tabs, TabsTrigger } from '@/components/ui/tabs';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import { api, ApiClientError } from '@/lib/api';
import { qk, useEmployee, useEmployees } from '@/hooks/queries';
import { useRealtimeEvent } from '@/hooks/useRealtime';
import { cn, formatDateTime } from '@/lib/utils';
import type { AIEmployee } from '@/types';

export function TrainingPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const { data: empData, isLoading: empLoading } = useEmployees();
  const employees = empData?.employees ?? [];

  const paramEmp = params.get('employee');
  const employee = paramEmp
    ? (employees.find((e) => String(e.id) === String(paramEmp)) ?? employees[0])
    : employees[0];
  const employeeId = employee ? employee.id : null;

  const { data: detailData, isLoading: detailLoading, refetch } = useEmployee(employeeId);
  const detail = detailData?.employee;

  const [tab, setTab] = useState('knowledge');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);

  // Real-time refresh whenever training data changes from any tab/user
  useRealtimeEvent('employee.trained', (evt) => {
    if (!employeeId || String(evt.id) === String(employeeId)) {
      setLastSyncedAt(new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
      void refetch();
    }
  });

  if (empLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  if (employees.length === 0) {
    return (
      <div className="space-y-4">
        <div>
          <h1 className="text-xl font-bold">Training Center</h1>
          <p className="text-sm text-muted-foreground">Add knowledge, FAQs and scripts to teach your AI employee.</p>
        </div>
        <EmptyState
          icon={<GraduationCap className="h-6 w-6" />}
          title="No employees to train"
          description="Create an AI employee first, then come back to build its knowledge base."
          actionLabel="Create employee"
          onAction={() => navigate('/employees/new')}
        />
      </div>
    );
  }

  if (detailLoading || !detail) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  const kCount = detail.knowledge?.length ?? 0;
  const fCount = detail.faqs?.length ?? 0;
  const sCount = detail.scripts?.length ?? 0;
  const eCount = detail.examples?.length ?? 0;
  const dCount = detail.docs?.length ?? 0;
  const hasInst = Boolean(detail.instructions?.trim());

  const checks = [
    { key: 'knowledge', label: 'Knowledge', count: kCount, done: kCount > 0 },
    { key: 'faqs', label: 'FAQs', count: fCount, done: fCount > 0 },
    { key: 'scripts', label: 'Scripts', count: sCount, done: sCount > 0 },
    { key: 'examples', label: 'Examples', count: eCount, done: eCount > 0 },
    { key: 'instructions', label: 'Instructions', count: hasInst ? 1 : 0, done: hasInst },
    { key: 'documents', label: 'Documents', count: dCount, done: dCount > 0 },
  ];
  const readyPct = Math.round((checks.filter((c) => c.done).length / checks.length) * 100);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate('/employees')}
          className="gap-2 text-xs text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Employees
        </Button>
        <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
          Live Sync Active{lastSyncedAt ? ` · updated ${lastSyncedAt}` : ''}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Training Center</h1>
          <p className="text-sm text-muted-foreground">
            Changes sync live to your next AI call — teach facts, FAQs, scripts, and test immediately.
          </p>
        </div>
        <Button
          loading={publishing}
          onClick={async () => {
            if (!employeeId) return;
            setPublishing(true);
            try {
              const res = await api.post<{ success: boolean; version: number }>(`/employees/${employeeId}/train/publish`);
              toast.success(`Training published as v${res.version}`);
              await refetch();
            } catch (err) {
              toast.error('Publish failed', err instanceof ApiClientError ? err.message : '');
            } finally {
              setPublishing(false);
            }
          }}
        >
          <Rocket className="h-4 w-4" /> Publish Training
        </Button>
      </div>

      {/* Employee Selector + Readiness Overview */}
      <Card className="border-primary/20 bg-gradient-to-br from-primary/5 via-card to-card">
        <CardContent className="p-4 sm:p-5 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
                <GraduationCap className="h-5 w-5" />
              </div>
              <div className="min-w-0 space-y-0.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-base font-bold text-foreground tracking-tight">{detail.name}</h2>
                  <StatusBadge status={detail.status} />
                  <Badge variant="outline" className="text-[11px]">{detail.language || 'Telugu'}</Badge>
                </div>
                <p className="text-xs text-muted-foreground truncate">{detail.role}</p>
                <VersionInfo detail={detail} />
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-border/50">
              <Label className="text-xs font-medium text-muted-foreground whitespace-nowrap">Training employee</Label>
              <div className="w-48 sm:w-56">
                <Select
                  className="w-full h-9 text-xs font-semibold"
                  value={String(employeeId ?? '')}
                  onChange={(e) => setParams({ employee: e.target.value })}
                >
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
          </div>

          {/* Readiness Progress + Quick Jump Pills */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-muted-foreground">Training readiness</span>
              <span className="font-bold text-primary tabular-nums">{readyPct}% complete</span>
            </div>
            <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
              <div className="h-full rounded-full bg-primary transition-all duration-500" style={{ width: `${readyPct}%` }} />
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 pt-1">
              {checks.map((c) => (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => setTab(c.key)}
                  className={cn(
                    'flex items-center justify-between rounded-lg border px-2.5 py-2 text-left text-xs transition-all hover:border-primary/50',
                    tab === c.key ? 'border-primary bg-background shadow-xs ring-1 ring-primary/20' : 'bg-background/70'
                  )}
                >
                  <span className="flex items-center gap-1.5 font-medium truncate">
                    <CheckCircle2 className={cn('h-3.5 w-3.5 shrink-0', c.done ? 'text-emerald-500' : 'text-muted-foreground/30')} />
                    {c.label}
                  </span>
                  <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-bold tabular-nums">{c.count}</span>
                </button>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      <Tabs>
        <TabsTrigger active={tab === 'knowledge'} onClick={() => setTab('knowledge')} count={kCount}>
          <BookOpenText className="h-4 w-4" /> Knowledge
        </TabsTrigger>
        <TabsTrigger active={tab === 'faqs'} onClick={() => setTab('faqs')} count={fCount}>
          <HelpCircle className="h-4 w-4" /> FAQs
        </TabsTrigger>
        <TabsTrigger active={tab === 'scripts'} onClick={() => setTab('scripts')} count={sCount}>
          <ScrollText className="h-4 w-4" /> Scripts
        </TabsTrigger>
        <TabsTrigger active={tab === 'examples'} onClick={() => setTab('examples')} count={eCount}>
          <MessageSquareQuote className="h-4 w-4" /> Examples
        </TabsTrigger>
        <TabsTrigger active={tab === 'instructions'} onClick={() => setTab('instructions')}>
          Instructions
        </TabsTrigger>
        <TabsTrigger active={tab === 'documents'} onClick={() => setTab('documents')} count={dCount}>
          <FileText className="h-4 w-4" /> Documents
        </TabsTrigger>
      </Tabs>

      {tab === 'knowledge' ? <KnowledgeTab employee={detail} onChanged={refetch} /> : null}
      {tab === 'faqs' ? <FaqsTab employee={detail} onChanged={refetch} /> : null}
      {tab === 'scripts' ? <ScriptsTab employee={detail} onChanged={refetch} /> : null}
      {tab === 'examples' ? <ExamplesTab employee={detail} onChanged={refetch} /> : null}
      {tab === 'instructions' ? <InstructionsTab employee={detail} onChanged={refetch} /> : null}
      {tab === 'documents' ? <DocumentsTab employee={detail} onChanged={refetch} /> : null}

      {/* Real-time sandbox tester directly inside Training Center */}
      <LiveTrainingTester employee={detail} />
    </div>
  );
}

function LiveTrainingTester({ employee }: { employee: AIEmployee }) {
  const toast = useToast();
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [reply, setReply] = useState<{ text: string; voiceUrl?: string | null; asked: string } | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const testNow = async () => {
    const q = question.trim();
    if (!q) return;
    setLoading(true);
    try {
      const res = await api.post<{ success: boolean; response: string; voiceUrl?: string | null }>(
        `/employees/${employee.id}/test`,
        { message: q }
      );
      setReply({ asked: q, text: res.response, voiceUrl: res.voiceUrl });
      if (res.voiceUrl && audioRef.current) {
        audioRef.current.src = res.voiceUrl;
        void audioRef.current.play().catch(() => {});
      }
    } catch (err) {
      toast.error('Test failed', err instanceof ApiClientError ? err.message : '');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="border-indigo-500/20 bg-gradient-to-br from-indigo-500/5 via-card to-card">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Sparkles className="h-4 w-4 text-primary" /> Live Test Your Training
        </CardTitle>
        <CardDescription className="text-xs">
          Ask any question to hear how <span className="font-semibold text-foreground">{employee.name}</span> responds in real time using your saved knowledge, FAQs, scripts &amp; live web search.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-col sm:flex-row gap-2">
          <Input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void testNow()}
            placeholder="e.g. మీ ఫీజు ఎంత? or 30-40k లో కారు వస్తుందా?"
            className="flex-1 bg-background"
          />
          <Button onClick={testNow} disabled={!question.trim() || loading} className="gap-1.5 shrink-0">
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            Test Reply
          </Button>
        </div>

        {reply ? (
          <div className="rounded-xl border bg-background p-3.5 space-y-2">
            <p className="text-xs text-muted-foreground"><span className="font-semibold text-foreground">You asked:</span> {reply.asked}</p>
            <p className="text-sm font-medium text-foreground leading-relaxed">{reply.text}</p>
            {reply.voiceUrl ? (
              <div className="flex items-center gap-2 pt-1">
                <Volume2 className="h-4 w-4 text-primary shrink-0" />
                <audio ref={audioRef} controls src={reply.voiceUrl} className="h-8 w-full max-w-sm" />
              </div>
            ) : null}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

function VersionInfo({ detail }: { detail: AIEmployee }) {
  const v = detail.versions?.[0];
  return (
    <div className="flex items-center gap-2 text-xs text-muted-foreground flex-wrap">
      <span className="inline-flex items-center gap-1 rounded bg-background/80 border px-1.5 py-0.5 text-[11px] font-medium text-foreground">
        Version v{v?.version ?? 1}
        {v?.is_published ? <span className="text-emerald-600 dark:text-emerald-400">· published</span> : null}
      </span>
      <span className="text-[11px]">Last updated {formatDateTime(detail.training_updated_at ?? detail.updated_at)}</span>
    </div>
  );
}

interface TabProps {
  employee: AIEmployee;
  onChanged: () => void;
}

function useTrain() {
  const toast = useToast();
  const qc = useQueryClient();
  const run = async (employeeId: number, type: string, payload: Record<string, unknown>) => {
    try {
      await api.post(`/employees/${employeeId}/train`, { type, payload });
      qc.invalidateQueries({ queryKey: qk.employees });
      return true;
    } catch (err) {
      toast.error('Request failed', err instanceof ApiClientError ? err.message : '');
      return false;
    }
  };
  const remove = async (employeeId: number, kind: string, id: number) => {
    if (!confirm('Delete this training item?')) return false;
    try {
      await api.post(`/employees/${employeeId}/train`, { type: 'delete', payload: { kind, id } });
      toast.success('Deleted');
      return true;
    } catch (err) {
      toast.error('Delete failed', err instanceof ApiClientError ? err.message : '');
      return false;
    }
  };
  return { run, remove };
}

function KnowledgeTab({ employee, onChanged }: TabProps) {
  const toast = useToast();
  const { run, remove } = useTrain();
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!content.trim()) return;
    setSaving(true);
    const ok = await run(employee.id, 'knowledge', { title: title.trim() || 'Knowledge', content: content.trim() });
    if (ok) {
      toast.success('Knowledge added — live immediately');
      setTitle('');
      setContent('');
      onChanged();
    }
    setSaving(false);
  };

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Card>
        <CardHeader><CardTitle>Add knowledge</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-1.5">
            <Label>Title</Label>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Pricing & Offers" />
          </div>
          <div className="space-y-1.5">
            <Label>Content</Label>
            <Textarea rows={5} value={content} onChange={(e) => setContent(e.target.value)} placeholder="Describe product details, pricing, timings, policies…" />
          </div>
          <Button className="w-full" loading={saving} disabled={!content.trim()} onClick={save}>
            <Plus className="h-4 w-4" /> Add knowledge
          </Button>
        </CardContent>
      </Card>
      <Card className="lg:col-span-2">
        <CardHeader><CardTitle>Knowledge base ({employee.knowledge?.length ?? 0})</CardTitle></CardHeader>
        <CardContent className="space-y-2.5">
          {!employee.knowledge || employee.knowledge.length === 0 ? (
            <div className="rounded-xl border border-dashed py-10 px-4 text-center space-y-1.5">
              <BookOpenText className="mx-auto h-6 w-6 text-muted-foreground/60" />
              <p className="text-sm font-medium text-foreground">No knowledge entries yet</p>
              <p className="text-xs text-muted-foreground">Add pricing, service coverage, or company facts so the AI never guesses.</p>
            </div>
          ) : (
            employee.knowledge.map((k) => (
              <div key={k.id} className="flex items-start justify-between gap-3 rounded-xl border bg-muted/15 p-3.5 hover:border-primary/40 transition-colors">
                <div className="min-w-0">
                  <p className="font-semibold text-sm">{k.title}</p>
                  <p className="mt-1 whitespace-pre-wrap text-xs text-muted-foreground leading-relaxed">{k.content}</p>
                </div>
                <Button variant="ghost" size="icon" onClick={async () => { if (await remove(employee.id, 'knowledge', k.id)) onChanged(); }}>
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function FaqsTab({ employee, onChanged }: TabProps) {
  const toast = useToast();
  const { run, remove } = useTrain();
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!question.trim()) return;
    setSaving(true);
    const ok = await run(employee.id, 'faq', { question: question.trim(), answer: answer.trim() });
    if (ok) {
      toast.success('FAQ added — live immediately');
      setQuestion('');
      setAnswer('');
      onChanged();
    }
    setSaving(false);
  };

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Card>
        <CardHeader><CardTitle>Add FAQ</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-1.5">
            <Label>Question</Label>
            <Input value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="e.g. What are your office hours?" />
          </div>
          <div className="space-y-1.5">
            <Label>Answer</Label>
            <Textarea rows={4} value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="Exact grounded answer the AI should give…" />
          </div>
          <Button className="w-full" loading={saving} disabled={!question.trim()} onClick={save}>
            <Plus className="h-4 w-4" /> Add FAQ
          </Button>
        </CardContent>
      </Card>
      <Card className="lg:col-span-2">
        <CardHeader><CardTitle>Frequently asked questions ({employee.faqs?.length ?? 0})</CardTitle></CardHeader>
        <CardContent className="space-y-2.5">
          {!employee.faqs || employee.faqs.length === 0 ? (
            <p className="rounded-xl border border-dashed py-10 text-center text-sm text-muted-foreground">No FAQs yet. Add the questions your customers ask most.</p>
          ) : (
            employee.faqs.map((f) => (
              <div key={f.id} className="flex items-start justify-between gap-3 rounded-xl border bg-muted/15 p-3.5">
                <div className="space-y-1">
                  <p className="font-semibold text-sm">Q: {f.question}</p>
                  {f.answer ? <p className="text-xs text-muted-foreground leading-relaxed">A: {f.answer}</p> : null}
                </div>
                <Button variant="ghost" size="icon" onClick={async () => { if (await remove(employee.id, 'faq', f.id)) onChanged(); }}>
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function ScriptsTab({ employee, onChanged }: TabProps) {
  const toast = useToast();
  const { run, remove } = useTrain();
  const [name, setName] = useState('');
  const [content, setContent] = useState('');
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!content.trim()) return;
    setSaving(true);
    const ok = await run(employee.id, 'script', { name: name.trim() || 'Script', content: content.trim() });
    if (ok) {
      toast.success('Script added — live immediately');
      setName('');
      setContent('');
      onChanged();
    }
    setSaving(false);
  };

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Card>
        <CardHeader><CardTitle>Add script</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-1.5">
            <Label>Script name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Call Script (5-Step)" />
          </div>
          <div className="space-y-1.5">
            <Label>Script content</Label>
            <Textarea rows={6} value={content} onChange={(e) => setContent(e.target.value)} placeholder="Paste the sales script the AI should follow…" />
          </div>
          <Button className="w-full" loading={saving} disabled={!content.trim()} onClick={save}>
            <Plus className="h-4 w-4" /> Add script
          </Button>
        </CardContent>
      </Card>
      <Card className="lg:col-span-2">
        <CardHeader><CardTitle>Sales scripts ({employee.scripts?.length ?? 0})</CardTitle></CardHeader>
        <CardContent className="space-y-2.5">
          {!employee.scripts || employee.scripts.length === 0 ? (
            <p className="rounded-xl border border-dashed py-10 text-center text-sm text-muted-foreground">No scripts yet. Guide the AI with proven conversation flows.</p>
          ) : (
            employee.scripts.map((s) => {
              const isExpanded = expandedId === s.id || /5-step|call script/i.test(s.name || '');
              return (
                <div key={s.id} className="rounded-xl border bg-muted/15 p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setExpandedId(expandedId === s.id ? null : s.id)}
                      className="flex items-center gap-2 text-left font-semibold text-sm hover:text-primary"
                    >
                      {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                      {s.name}
                    </button>
                    <Button variant="ghost" size="icon" onClick={async () => { if (await remove(employee.id, 'script', s.id)) onChanged(); }}>
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                  <p className={cn('text-xs whitespace-pre-wrap text-muted-foreground leading-relaxed', !isExpanded && 'line-clamp-3')}>
                    {s.content}
                  </p>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function ExamplesTab({ employee, onChanged }: TabProps) {
  const toast = useToast();
  const { run, remove } = useTrain();
  const [customerText, setCustomerText] = useState('');
  const [idealResponse, setIdealResponse] = useState('');
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!customerText.trim()) return;
    setSaving(true);
    const ok = await run(employee.id, 'example', { customer_text: customerText.trim(), ideal_response: idealResponse.trim() });
    if (ok) {
      toast.success('Example added — live immediately');
      setCustomerText('');
      setIdealResponse('');
      onChanged();
    }
    setSaving(false);
  };

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Card>
        <CardHeader><CardTitle>Add example</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-1.5">
            <Label>Customer says</Label>
            <Textarea rows={3} value={customerText} onChange={(e) => setCustomerText(e.target.value)} placeholder="e.g. నాకు ధర వివరాలు కావాలి" />
          </div>
          <div className="space-y-1.5">
            <Label>Ideal AI response</Label>
            <Textarea rows={4} value={idealResponse} onChange={(e) => setIdealResponse(e.target.value)} placeholder="The response you want in this situation…" />
          </div>
          <Button className="w-full" loading={saving} disabled={!customerText.trim()} onClick={save}>
            <Plus className="h-4 w-4" /> Add example
          </Button>
        </CardContent>
      </Card>
      <Card className="lg:col-span-2">
        <CardHeader><CardTitle>Conversation examples ({employee.examples?.length ?? 0})</CardTitle></CardHeader>
        <CardContent className="space-y-2.5">
          {!employee.examples || employee.examples.length === 0 ? (
            <p className="rounded-xl border border-dashed py-10 text-center text-sm text-muted-foreground">No training examples yet. Show the AI how to handle tough turns.</p>
          ) : (
            employee.examples.map((ex) => (
              <div key={ex.id} className="space-y-1.5 rounded-xl border bg-muted/15 p-3.5 text-sm">
                <p><span className="font-semibold">Customer: </span>{ex.customer_text}</p>
                <p className="text-muted-foreground"><span className="font-semibold text-foreground">AI: </span>{ex.ideal_response}</p>
                <div className="flex justify-end">
                  <Button variant="ghost" size="sm" onClick={async () => { if (await remove(employee.id, 'example', ex.id)) onChanged(); }}>
                    <Trash2 className="h-3.5 w-3.5 text-destructive" /> Remove
                  </Button>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function InstructionsTab({ employee, onChanged }: TabProps) {
  const toast = useToast();
  const { run } = useTrain();
  const [instructions, setInstructions] = useState(employee.instructions ?? '');
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    const ok = await run(employee.id, 'instructions', { instructions });
    if (ok) {
      toast.success('Instructions saved — live immediately');
      onChanged();
    }
    setSaving(false);
  };

  return (
    <Card>
      <CardHeader><CardTitle>Custom instructions</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-muted-foreground">
          These rules are injected into the employee&apos;s system prompt and applied on every live call.
        </p>
        <Textarea
          rows={8}
          value={instructions}
          onChange={(e) => setInstructions(e.target.value)}
          placeholder="Speak naturally like a real Telugu advisor. Ask one question at a time. Never agree to unrealistic prices…"
        />
        <Button loading={saving} onClick={save} disabled={!instructions.trim()}>
          Save instructions
        </Button>
      </CardContent>
    </Card>
  );
}

function DocumentsTab({ employee, onChanged }: TabProps) {
  const toast = useToast();
  const { remove } = useTrain();
  const fileRef = useRef<HTMLInputElement>(null);
  const [saving, setSaving] = useState(false);

  const onFile = async (f: File) => {
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('file', f);
      const res = await api.upload<{ success: boolean; document: { id: number; name: string; status: string } }>(
        `/employees/${employee.id}/documents`,
        fd,
      );
      toast.success('Document uploaded', res.document.name);
      onChanged();
    } catch (err) {
      toast.error('Upload failed', err instanceof ApiClientError ? err.message : '');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Card>
        <CardHeader><CardTitle>Upload document</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <button
            onClick={() => fileRef.current?.click()}
            className="flex w-full flex-col items-center gap-2 rounded-xl border border-dashed p-8 text-sm text-muted-foreground hover:border-primary hover:text-primary transition-colors"
          >
            <Upload className="h-6 w-6" />
            {saving ? 'Uploading…' : 'Choose a PDF or document'}
          </button>
          <input ref={fileRef} type="file" accept=".pdf,.txt,.doc,.docx,.md" className="hidden" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
          <p className="text-xs text-muted-foreground">PDFs, text files and docs. Up to 10MB.</p>
        </CardContent>
      </Card>
      <Card className="lg:col-span-2">
        <CardHeader><CardTitle>Knowledge sources ({employee.docs?.length ?? 0})</CardTitle></CardHeader>
        <CardContent className="space-y-2.5">
          {!employee.docs || employee.docs.length === 0 ? (
            <div className="flex items-center justify-center gap-2 rounded-xl border border-dashed py-10 text-sm text-muted-foreground">
              <FileText className="h-5 w-5" /> No documents uploaded yet.
            </div>
          ) : (
            employee.docs.map((d) => (
              <div key={d.id} className="flex items-center gap-3 rounded-xl border bg-muted/15 p-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                  <FileText className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{d.name}</p>
                  <p className="text-xs text-muted-foreground">{d.file_type ?? 'file'} · added {formatDateTime(d.created_at)}</p>
                </div>
                <StatusBadge status={d.status ?? 'ready'} />
                <Button variant="ghost" size="icon" onClick={async () => { if (await remove(employee.id, 'doc', d.id)) onChanged(); }}>
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
