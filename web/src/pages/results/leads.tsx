import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import Papa from 'papaparse';
import {
  ExternalLink,
  FileSpreadsheet,
  Filter,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  UserPlus,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { TableSkeleton } from '@/components/ui/skeleton';
import { Pagination } from '@/components/ui/pagination';
import { useToast } from '@/components/ui/toast';
import { api, ApiClientError } from '@/lib/api';
import { useCampaigns, useConversations, useCreateLead, useDeleteLead, useEmployees, useLeads, useUpdateLead } from '@/hooks/queries';
import { useRealtimeEvent } from '@/hooks/useRealtime';
import { formatDate, formatDateTime, formatDuration, titleCase } from '@/lib/utils';
import { LEAD_STATUSES, CALL_OUTCOMES, type Conversation, type Lead } from '@/types';

const LIMIT = 25;
const CALL_STATUSES = ['completed', 'failed', 'busy', 'no_answer', 'wrong_number', 'ringing'];

function formatIntent(value?: string | null): string {
  if (!value) return '';
  return value
    .replace(/webdevelopmentinquiry/i, 'Web development inquiry')
    .replace(/_/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2');
}

const LEAD_FIELDS = [
  { key: 'name', label: 'Name' },
  { key: 'phone', label: 'Phone *' },
  { key: 'company', label: 'Company' },
  { key: 'purpose', label: 'Purpose' },
  { key: 'location', label: 'Location' },
  { key: 'email', label: 'Email' },
  { key: 'custom_message', label: 'Custom message' },
];

const AUTO_MATCH: Record<string, string[]> = {
  name: ['name', 'full name', 'lead', 'customer', 'customer name'],
  phone: ['phone', 'mobile', 'number', 'phone number', 'contact', 'mobile number'],
  company: ['company', 'organisation', 'organization', 'business'],
  purpose: ['purpose', 'reason', 'interest', 'product'],
  location: ['location', 'city', 'area', 'region'],
  email: ['email', 'e-mail', 'email address'],
  custom_message: ['message', 'custom_message', 'notes', 'remark', 'remarks'],
};

export function LeadsPage() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { data: empData } = useEmployees();
  const { data: campData } = useCampaigns();
  const [viewMode, setViewMode] = useState<'conversations' | 'leads'>('conversations');
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [status, setStatus] = useState('');
  const [outcome, setOutcome] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [campaignId, setCampaignId] = useState('');
  const [selected, setSelected] = useState<Lead | null>(null);
  const [selectedConv, setSelectedConv] = useState<Conversation | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [analyzingId, setAnalyzingId] = useState<number | string | null>(null);
  const [deletingCallId, setDeletingCallId] = useState<string | null>(null);

  useRealtimeEvent(['call.analyzed', 'call.completed', 'call.failed'], () => {
    void queryClient.invalidateQueries({ queryKey: ['leads'] });
    void queryClient.invalidateQueries({ queryKey: ['conversations'] });
  });

  const runAiAnalysis = async (lead: Lead) => {
    setAnalyzingId(lead.id);
    try {
      const res = await api.post<{
        success: boolean;
        callId: string;
        lead?: Lead | null;
        analysis: {
          summary: string;
          sentiment: string;
          intent: string;
          outcome: string;
          leadStatus?: string;
          interest?: string | null;
          nextFollowup?: string | null;
          outcomeConfidence: number;
          outcomeReason: string;
          nextAction: string;
        };
      }>(`/leads/${lead.id}/analyze`);
      toast.success('AI updated Status, Outcome, Interest & Follow-up');
      const a = res.analysis;
      setSelected((prev) => prev && prev.id === lead.id ? {
        ...prev,
        status: res.lead?.status || a.leadStatus || prev.status,
        outcome: res.lead?.outcome || a.outcome,
        interest: res.lead?.interest ?? a.interest ?? prev.interest,
        next_followup: res.lead?.next_followup ?? a.nextFollowup ?? prev.next_followup,
        last_call_code: res.callId,
        last_call_summary: a.summary,
        last_call_sentiment: a.sentiment,
        last_call_intent: a.intent,
        last_call_outcome: a.outcome,
        last_call_confidence: a.outcomeConfidence,
        last_call_reason: a.outcomeReason,
        last_call_next_action: a.nextAction,
      } : prev);
      void queryClient.invalidateQueries({ queryKey: ['leads'] });
      void queryClient.invalidateQueries({ queryKey: ['conversations'] });
    } catch (err) {
      toast.error('Analysis failed', err instanceof ApiClientError ? err.message : '');
    } finally {
      setAnalyzingId(null);
    }
  };

  const runConversationAnalysis = async (conv: Conversation) => {
    setAnalyzingId(conv.call_id);
    try {
      const res = await api.post<{
        success: boolean;
        callId: string;
        lead?: Lead | null;
        analysis: {
          summary: string;
          sentiment: string;
          intent: string;
          outcome: string;
          leadStatus?: string;
          interest?: string | null;
          nextFollowup?: string | null;
          outcomeConfidence: number;
          outcomeReason: string;
          nextAction: string;
        };
      }>(`/conversations/${conv.call_id}/analyze`);
      toast.success(conv.lead_id ? 'AI updated call report & CRM fields' : 'AI call report updated');
      const a = res.analysis;
      setSelectedConv((prev) => prev && prev.call_id === conv.call_id ? {
        ...prev,
        outcome: a.outcome,
        sentiment: a.sentiment,
        intent: a.intent,
        summary: a.summary,
        outcome_confidence: a.outcomeConfidence,
        outcome_reason: a.outcomeReason,
        next_action: a.nextAction,
        lead_status: res.lead?.status || a.leadStatus || prev.lead_status,
        lead_interest: res.lead?.interest ?? a.interest ?? prev.lead_interest,
        lead_next_followup: res.lead?.next_followup ?? a.nextFollowup ?? prev.lead_next_followup,
      } : prev);
      void queryClient.invalidateQueries({ queryKey: ['conversations'] });
      void queryClient.invalidateQueries({ queryKey: ['leads'] });
    } catch (err) {
      toast.error('Analysis failed', err instanceof ApiClientError ? err.message : '');
    } finally {
      setAnalyzingId(null);
    }
  };

  const handleDeleteConversation = async (conv: Conversation) => {
    if (!confirm(`Delete conversation with ${conv.lead_name || conv.phone_number}? This removes its recording and transcript.`)) return;
    setDeletingCallId(conv.call_id);
    try {
      await api.del(`/conversations/${conv.call_id}`);
      toast.success('Conversation deleted');
      void queryClient.invalidateQueries({ queryKey: ['conversations'] });
      void queryClient.invalidateQueries({ queryKey: ['leads'] });
    } catch (err) {
      toast.error('Delete failed', err instanceof ApiClientError ? err.message : '');
    } finally {
      setDeletingCallId(null);
    }
  };

  useEffect(() => {
    const t = setTimeout(() => {
      setDebounced(search);
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [search]);

  const { data: convData, isLoading: convLoading } = useConversations({
    q: debounced,
    employee_id: employeeId,
    campaign_id: campaignId,
    outcome,
    status,
    limit: LIMIT,
    offset: (page - 1) * LIMIT,
  });

  const { data, isLoading } = useLeads({
    q: debounced,
    status: viewMode === 'leads' ? status : '',
    outcome,
    employee_id: employeeId,
    campaign_id: campaignId,
    limit: LIMIT,
    offset: (page - 1) * LIMIT,
  });

  const deleteLead = useDeleteLead();
  const updateLead = useUpdateLead();
  const conversations = convData?.conversations ?? [];
  const totalConversations = convData?.total ?? 0;
  const leads = data?.leads ?? [];
  const total = data?.total ?? 0;

  const statusOptions = viewMode === 'conversations' ? CALL_STATUSES : LEAD_STATUSES;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Leads & Results</h1>
          <p className="text-sm text-muted-foreground">
            {viewMode === 'conversations'
              ? `${totalConversations} conversation${totalConversations === 1 ? '' : 's'} synced from All Conversations`
              : `${total} unique lead${total === 1 ? '' : 's'} in your pipeline`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border bg-muted/40 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => { setViewMode('conversations'); setStatus(''); setPage(1); }}
              className={`rounded-md px-3 py-1.5 font-medium transition-colors cursor-pointer ${viewMode === 'conversations' ? 'bg-background text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground'
                }`}
            >
              All Conversations ({totalConversations})
            </button>
            <button
              type="button"
              onClick={() => { setViewMode('leads'); setStatus(''); setPage(1); }}
              className={`rounded-md px-3 py-1.5 font-medium transition-colors cursor-pointer ${viewMode === 'leads' ? 'bg-background text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground'
                }`}
            >
              Unique Leads ({total})
            </button>
          </div>
          <Button variant="outline" onClick={() => setImportOpen(true)}>
            <Upload className="h-4 w-4" /> Import CSV
          </Button>
          <Button onClick={() => setAddOpen(true)}>
            <UserPlus className="h-4 w-4" /> Add Lead
          </Button>
        </div>
      </div>

      <Card>
        <CardContent className="p-3.5 sm:p-4">
          <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="pl-9 w-full"
                placeholder="Search name, phone or company…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Select className="w-auto min-w-[130px]" value={employeeId} onChange={(e) => { setEmployeeId(e.target.value); setPage(1); }}>
                <option value="">All employees</option>
                {empData?.employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
              </Select>
              <Select className="w-auto min-w-[130px]" value={campaignId} onChange={(e) => { setCampaignId(e.target.value); setPage(1); }}>
                <option value="">All campaigns</option>
                {campData?.campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
              <Select className="w-auto min-w-[115px]" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
                <option value="">All statuses</option>
                {statusOptions.map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}
              </Select>
              <Select className="w-auto min-w-[125px]" value={outcome} onChange={(e) => { setOutcome(e.target.value); setPage(1); }}>
                <option value="">All outcomes</option>
                {CALL_OUTCOMES.map((o) => <option key={o} value={o}>{titleCase(o)}</option>)}
              </Select>
              {(status || outcome || employeeId || campaignId || search) ? (
                <Button variant="ghost" size="sm" onClick={() => { setStatus(''); setOutcome(''); setEmployeeId(''); setCampaignId(''); setSearch(''); }}>
                  <Filter className="h-3.5 w-3.5" /> Clear
                </Button>
              ) : null}
            </div>
          </div>
        </CardContent>
      </Card>

      {viewMode === 'conversations' ? (
        convLoading ? (
          <TableSkeleton rows={8} cols={8} />
        ) : conversations.length === 0 ? (
          <EmptyState
            icon={<FileSpreadsheet className="h-6 w-6" />}
            title="No conversations found"
            description={totalConversations === 0 ? 'Make a call or import leads to see call results here.' : 'Try changing your filters.'}
          />
        ) : (
          <Card>
            <CardContent className="p-2">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Phone</TableHead>
                    <TableHead>Employee</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Outcome</TableHead>
                    <TableHead>AI Report</TableHead>
                    <TableHead>Duration</TableHead>
                    <TableHead>Follow-up</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {conversations.map((c) => (
                    <TableRow key={c.call_id} className="cursor-pointer" onClick={() => setSelectedConv(c)}>
                      <TableCell className="font-medium">
                        <div>{c.lead_name || 'Unlisted caller'}</div>
                        {c.lead_company ? <div className="text-[11px] text-muted-foreground">{c.lead_company}</div> : null}
                      </TableCell>
                      <TableCell className="text-sm font-mono whitespace-nowrap">{c.phone_number}</TableCell>
                      <TableCell className="text-sm whitespace-nowrap">{c.employee_name || '—'}</TableCell>
                      <TableCell><StatusBadge status={c.lead_status || c.status} /></TableCell>
                      <TableCell className="text-sm">
                        {c.outcome ? <StatusBadge status={c.outcome} /> : '—'}
                      </TableCell>
                      <TableCell className="max-w-[260px]">
                        {c.summary ? (
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-1.5">
                              <Badge variant={c.sentiment === 'positive' ? 'success' : c.sentiment === 'negative' ? 'destructive' : 'secondary'} className="text-[10px] py-0 px-1.5">
                                {c.sentiment || 'neutral'}
                              </Badge>
                              {c.intent ? (
                                <span className="truncate text-[10px] text-muted-foreground">{formatIntent(c.intent)}</span>
                              ) : null}
                            </div>
                            <p className="line-clamp-1 text-xs text-muted-foreground">{c.summary}</p>
                          </div>
                        ) : c.duration > 0 ? (
                          <Button
                            variant="outline"
                            size="sm"
                            loading={analyzingId === c.call_id}
                            onClick={(e) => { e.stopPropagation(); void runConversationAnalysis(c); }}
                            className="h-7 gap-1 text-[11px]"
                          >
                            <Sparkles className="h-3 w-3" /> Analyze
                          </Button>
                        ) : (
                          <span className="text-xs text-muted-foreground">No transcript</span>
                        )}
                      </TableCell>
                      <TableCell className="text-sm whitespace-nowrap">{formatDuration(c.duration)}</TableCell>
                      <TableCell className="text-sm text-muted-foreground whitespace-nowrap">
                        <div className="space-y-0.5">
                          {c.lead_interest ? (
                            <Badge
                              variant={c.lead_interest === 'Hot' ? 'destructive' : c.lead_interest === 'Warm' ? 'warning' : 'secondary'}
                              className="text-[10px] py-0 px-1.5"
                            >
                              {c.lead_interest}
                            </Badge>
                          ) : null}
                          <div>{c.lead_next_followup ? formatDate(c.lead_next_followup) : '—'}</div>
                        </div>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground whitespace-nowrap">{formatDateTime(c.created_at)}</TableCell>
                      <TableCell className="text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        <Button
                          variant="ghost"
                          size="icon"
                          title="View AI Report"
                          onClick={() => setSelectedConv(c)}
                        >
                          <Sparkles className="h-4 w-4 text-primary" />
                        </Button>
                        <Link
                          to={`/results/conversations/${c.call_id}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md hover:bg-muted text-muted-foreground hover:text-foreground"
                          title="Open transcript"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </Link>
                        <Button
                          variant="ghost"
                          size="icon"
                          disabled={deletingCallId === c.call_id}
                          onClick={() => void handleDeleteConversation(c)}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <div className="p-3">
                <Pagination page={page} limit={LIMIT} total={totalConversations} onPageChange={setPage} />
              </div>
            </CardContent>
          </Card>
        )
      ) : isLoading ? (
        <TableSkeleton rows={8} cols={7} />
      ) : leads.length === 0 ? (
        <EmptyState
          icon={<FileSpreadsheet className="h-6 w-6" />}
          title="No leads found"
          description={total === 0 ? 'Import a CSV or add your first lead to get started.' : 'Try changing your filters.'}
          actionLabel={total === 0 ? 'Import CSV' : undefined}
          onAction={total === 0 ? () => setImportOpen(true) : undefined}
        />
      ) : (
        <Card>
          <CardContent className="p-2">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Phone</TableHead>
                  <TableHead>Employee</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Outcome</TableHead>
                  <TableHead>AI Report</TableHead>
                  <TableHead>Calls</TableHead>
                  <TableHead>Follow-up</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {leads.map((l) => (
                  <TableRow key={l.id} className="cursor-pointer" onClick={() => setSelected(l)}>
                    <TableCell className="font-medium">
                      <div>{l.name || 'Unlisted caller'}</div>
                      {l.company ? <div className="text-[11px] text-muted-foreground">{l.company}</div> : null}
                    </TableCell>
                    <TableCell className="text-sm font-mono">{l.phone}</TableCell>
                    <TableCell className="text-sm">{l.employee_name || '—'}</TableCell>
                    <TableCell><StatusBadge status={l.status} /></TableCell>
                    <TableCell className="text-sm">
                      {l.last_call_outcome || l.outcome ? (
                        <StatusBadge status={l.last_call_outcome || l.outcome || undefined} />
                      ) : '—'}
                    </TableCell>
                    <TableCell className="max-w-[260px]">
                      {l.last_call_summary ? (
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-1.5">
                            <Badge variant={l.last_call_sentiment === 'positive' ? 'success' : l.last_call_sentiment === 'negative' ? 'destructive' : 'secondary'} className="text-[10px] py-0 px-1.5">
                              {l.last_call_sentiment || 'neutral'}
                            </Badge>
                            {l.last_call_duration ? (
                              <span className="text-[10px] text-muted-foreground">{formatDuration(l.last_call_duration)}</span>
                            ) : null}
                          </div>
                          <p className="line-clamp-1 text-xs text-muted-foreground">{l.last_call_summary}</p>
                        </div>
                      ) : (l.total_calls ?? 0) > 0 ? (
                        <Button
                          variant="outline"
                          size="sm"
                          loading={analyzingId === l.id}
                          onClick={(e) => { e.stopPropagation(); void runAiAnalysis(l); }}
                          className="h-7 gap-1 text-[11px]"
                        >
                          <Sparkles className="h-3 w-3" /> Analyze
                        </Button>
                      ) : (
                        <span className="text-xs text-muted-foreground">No calls yet</span>
                      )}
                    </TableCell>
                    <TableCell className="text-sm font-medium">{l.total_calls ?? 0}</TableCell>
                    <TableCell className="text-sm text-muted-foreground whitespace-nowrap">
                      <div className="space-y-0.5">
                        {l.interest ? (
                          <Badge
                            variant={l.interest === 'Hot' ? 'destructive' : l.interest === 'Warm' ? 'warning' : 'secondary'}
                            className="text-[10px] py-0 px-1.5"
                          >
                            {l.interest}
                          </Badge>
                        ) : null}
                        <div>{l.next_followup ? formatDate(l.next_followup) : '—'}</div>
                      </div>
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                      <Button
                        variant="ghost"
                        size="icon"
                        title="View AI Report"
                        onClick={() => setSelected(l)}
                      >
                        <Sparkles className="h-4 w-4 text-primary" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={async () => {
                          if (!confirm(`Delete lead ${l.name || l.phone}?`)) return;
                          await deleteLead.mutateAsync(l.id);
                          toast.success('Lead deleted');
                        }}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <div className="p-3">
              <Pagination page={page} limit={LIMIT} total={total} onPageChange={setPage} />
            </div>
          </CardContent>
        </Card>
      )}

      {/* Conversation detail */}
      <Dialog open={!!selectedConv} onOpenChange={(o) => !o && setSelectedConv(null)}>
        {selectedConv ? (
          <>
            <DialogHeader>
              <DialogTitle>{selectedConv.lead_name || selectedConv.phone_number}</DialogTitle>
            </DialogHeader>
            <DialogContent className="space-y-4">
              {selectedConv.lead_id ? (
                <>
                  <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                    <span>CRM fields (auto-decided by <strong className="text-primary">AI</strong>, editable)</span>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label>Status</Label>
                      <Select
                        value={selectedConv.lead_status ?? 'new'}
                        onChange={(e) => setSelectedConv({ ...selectedConv, lead_status: e.target.value })}
                      >
                        {LEAD_STATUSES.map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label>Outcome</Label>
                      <Select
                        value={selectedConv.outcome ?? ''}
                        onChange={(e) => setSelectedConv({ ...selectedConv, outcome: e.target.value })}
                      >
                        <option value="">—</option>
                        {CALL_OUTCOMES.map((o) => <option key={o} value={o}>{titleCase(o)}</option>)}
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label>Interest</Label>
                      <Select
                        value={selectedConv.lead_interest ?? ''}
                        onChange={(e) => setSelectedConv({ ...selectedConv, lead_interest: e.target.value })}
                      >
                        <option value="">—</option>
                        <option>Hot</option>
                        <option>Warm</option>
                        <option>Cold</option>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label>Next follow-up</Label>
                      <Input
                        type="date"
                        value={selectedConv.lead_next_followup ? selectedConv.lead_next_followup.slice(0, 10) : ''}
                        onChange={(e) => setSelectedConv({ ...selectedConv, lead_next_followup: e.target.value })}
                      />
                    </div>
                  </div>
                </>
              ) : (
                <div className="rounded-lg border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                  Standalone conversation (not linked to a CRM lead). Outcome & analysis are auto-decided by <strong className="text-foreground">AI</strong>.
                </div>
              )}

              <div className="rounded-xl border border-primary/20 bg-primary/5 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-primary">
                    <Sparkles className="h-3.5 w-3.5" /> AI Call Report
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Link
                      to={`/results/conversations/${selectedConv.call_id}`}
                      className="inline-flex items-center gap-1 rounded-md border bg-background px-2 py-1 text-[11px] font-medium hover:bg-muted"
                    >
                      Transcript <ExternalLink className="h-3 w-3" />
                    </Link>
                    <Button
                      variant="outline"
                      size="sm"
                      loading={analyzingId === selectedConv.call_id}
                      onClick={() => void runConversationAnalysis(selectedConv)}
                      className="h-6 gap-1 px-2 text-[11px]"
                    >
                      <RefreshCw className="h-3 w-3" /> Re-analyze
                    </Button>
                  </div>
                </div>
                {selectedConv.summary ? (
                  <div className="space-y-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={selectedConv.sentiment === 'positive' ? 'success' : selectedConv.sentiment === 'negative' ? 'destructive' : 'secondary'}>
                        Sentiment: {selectedConv.sentiment || 'neutral'}
                      </Badge>
                      {selectedConv.intent ? (
                        <Badge variant="outline">Intent: {formatIntent(selectedConv.intent)}</Badge>
                      ) : null}
                      {selectedConv.outcome_confidence != null ? (
                        <span className="text-muted-foreground">Confidence: {Math.round(Number(selectedConv.outcome_confidence) * 100)}%</span>
                      ) : null}
                    </div>
                    <p className="text-foreground leading-relaxed">{selectedConv.summary}</p>
                    {selectedConv.outcome_reason ? (
                      <p className="text-muted-foreground"><span className="font-semibold text-foreground">Reason:</span> {selectedConv.outcome_reason}</p>
                    ) : null}
                    {selectedConv.next_action ? (
                      <p className="text-emerald-700 dark:text-emerald-300"><span className="font-semibold">Next action:</span> {selectedConv.next_action}</p>
                    ) : null}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">No AI analysis report yet. Complete a call or click Re-analyze.</p>
                )}
              </div>

              <div className="grid gap-2 rounded-lg border p-3 text-sm">
                <Row label="Phone" value={selectedConv.phone_number} />
                <Row label="Employee" value={selectedConv.employee_name || '—'} />
                <Row label="Call status" value={titleCase(selectedConv.status)} />
                <Row label="Duration" value={formatDuration(selectedConv.duration)} />
                <Row label="Date" value={formatDateTime(selectedConv.created_at)} />
                <Row label="Call ID" value={selectedConv.call_id} />
              </div>
            </DialogContent>
            {selectedConv.lead_id ? (
              <DialogFooter>
                <Button
                  onClick={async () => {
                    try {
                      await updateLead.mutateAsync({
                        id: selectedConv.lead_id!,
                        payload: {
                          status: selectedConv.lead_status || 'contacted',
                          outcome: selectedConv.outcome || null,
                          interest: selectedConv.lead_interest || null,
                          next_followup: selectedConv.lead_next_followup ? selectedConv.lead_next_followup.slice(0, 10) : null,
                        },
                      });
                      void queryClient.invalidateQueries({ queryKey: ['conversations'] });
                      toast.success('Lead updated');
                      setSelectedConv(null);
                    } catch (err) {
                      toast.error('Update failed', err instanceof ApiClientError ? err.message : '');
                    }
                  }}
                >
                  Save changes
                </Button>
              </DialogFooter>
            ) : null}
          </>
        ) : null}
      </Dialog>

      {/* Lead detail */}
      <Dialog open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        {selected ? (
          <>
            <DialogHeader>
              <DialogTitle>{selected.name || selected.phone}</DialogTitle>
            </DialogHeader>
            <DialogContent className="space-y-4">
              <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                <span>CRM fields (auto-decided by <strong className="text-primary">AI</strong>, editable)</span>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Status</Label>
                  <Select
                    value={selected.status ?? ''}
                    onChange={(e) => setSelected({ ...selected, status: e.target.value })}
                  >
                    {LEAD_STATUSES.map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Outcome</Label>
                  <Select value={selected.outcome ?? ''} onChange={(e) => setSelected({ ...selected, outcome: e.target.value })}>
                    <option value="">—</option>
                    {CALL_OUTCOMES.map((o) => <option key={o} value={o}>{titleCase(o)}</option>)}
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Interest</Label>
                  <Select value={selected.interest ?? ''} onChange={(e) => setSelected({ ...selected, interest: e.target.value })}>
                    <option value="">—</option>
                    <option>Hot</option>
                    <option>Warm</option>
                    <option>Cold</option>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Next follow-up</Label>
                  <Input
                    type="date"
                    value={selected.next_followup ? selected.next_followup.slice(0, 10) : ''}
                    onChange={(e) => setSelected({ ...selected, next_followup: e.target.value })}
                  />
                </div>
              </div>
              <div className="rounded-xl border border-primary/20 bg-primary/5 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-primary">
                    <Sparkles className="h-3.5 w-3.5" /> AI Call Report
                  </div>
                  <div className="flex items-center gap-1.5">
                    {selected.last_call_code ? (
                      <Link
                        to={`/results/conversations/${selected.last_call_code}`}
                        className="inline-flex items-center gap-1 rounded-md border bg-background px-2 py-1 text-[11px] font-medium hover:bg-muted"
                      >
                        Transcript <ExternalLink className="h-3 w-3" />
                      </Link>
                    ) : null}
                    {(selected.total_calls ?? 0) > 0 ? (
                      <Button
                        variant="outline"
                        size="sm"
                        loading={analyzingId === selected.id}
                        onClick={() => runAiAnalysis(selected)}
                        className="h-6 gap-1 px-2 text-[11px]"
                      >
                        <RefreshCw className="h-3 w-3" /> Re-analyze
                      </Button>
                    ) : null}
                  </div>
                </div>
                {selected.last_call_summary ? (
                  <div className="space-y-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={selected.last_call_sentiment === 'positive' ? 'success' : selected.last_call_sentiment === 'negative' ? 'destructive' : 'secondary'}>
                        Sentiment: {selected.last_call_sentiment || 'neutral'}
                      </Badge>
                      {selected.last_call_intent ? (
                        <Badge variant="outline">
                          Intent: {formatIntent(selected.last_call_intent)}
                        </Badge>
                      ) : null}
                      {selected.last_call_confidence != null ? (
                        <span className="text-muted-foreground">Confidence: {Math.round(Number(selected.last_call_confidence) * 100)}%</span>
                      ) : null}
                    </div>
                    <p className="text-foreground leading-relaxed">{selected.last_call_summary}</p>
                    {selected.last_call_reason ? (
                      <p className="text-muted-foreground"><span className="font-semibold text-foreground">Reason:</span> {selected.last_call_reason}</p>
                    ) : null}
                    {selected.last_call_next_action ? (
                      <p className="text-emerald-700 dark:text-emerald-300"><span className="font-semibold">Next action:</span> {selected.last_call_next_action}</p>
                    ) : null}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">No AI analysis report yet. Complete a call or click Re-analyze.</p>
                )}
              </div>

              <div className="grid gap-2 rounded-lg border p-3 text-sm">
                <Row label="Phone" value={selected.phone} />
                <Row label="Company" value={selected.company || '—'} />
                <Row label="Location" value={selected.location || '—'} />
                <Row label="Email" value={selected.email || '—'} />
                <Row label="Created" value={formatDateTime(selected.created_at)} />
                <Row label="Total calls" value={String(selected.total_calls ?? 0)} />
                {selected.last_call_duration ? <Row label="Last call duration" value={formatDuration(selected.last_call_duration)} /> : null}
              </div>
            </DialogContent>
            <DialogFooter>
              <Button
                onClick={async () => {
                  try {
                    await updateLead.mutateAsync({
                      id: selected.id,
                      payload: {
                        status: selected.status,
                        outcome: selected.outcome,
                        interest: selected.interest,
                        next_followup: selected.next_followup ? selected.next_followup.slice(0, 10) : null,
                      },
                    });
                    void queryClient.invalidateQueries({ queryKey: ['conversations'] });
                    toast.success('Lead updated');
                    setSelected(null);
                  } catch (err) {
                    toast.error('Update failed', err instanceof ApiClientError ? err.message : '');
                  }
                }}
              >
                Save changes
              </Button>
            </DialogFooter>
          </>
        ) : null}
      </Dialog>

      <ImportLeadsDialog open={importOpen} onOpenChange={setImportOpen} />
      <AddLeadDialog open={addOpen} onOpenChange={setAddOpen} />
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium">{value}</span>
    </div>
  );
}

function AddLeadDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const toast = useToast();
  const create = useCreateLead();
  const [form, setForm] = useState({ name: '', phone: '', company: '', purpose: '', location: '', email: '', custom_message: '' });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogHeader>
        <DialogTitle>Add a lead</DialogTitle>
      </DialogHeader>
      <DialogContent className="grid gap-3 sm:grid-cols-2">
        <Field label="Name" value={form.name} onChange={(v) => setForm({ ...form, name: v })} />
        <Field label="Phone *" value={form.phone} onChange={(v) => setForm({ ...form, phone: v })} />
        <Field label="Company" value={form.company} onChange={(v) => setForm({ ...form, company: v })} />
        <Field label="Location" value={form.location} onChange={(v) => setForm({ ...form, location: v })} />
        <Field label="Email" value={form.email} onChange={(v) => setForm({ ...form, email: v })} />
        <Field label="Purpose" value={form.purpose} onChange={(v) => setForm({ ...form, purpose: v })} />
      </DialogContent>
      <DialogFooter>
        <Button
          loading={create.isPending}
          disabled={!form.phone.trim()}
          onClick={async () => {
            try {
              const res = await create.mutateAsync(form);
              toast.success(res.updated ? 'Existing lead updated' : 'Lead added');
              setForm({ name: '', phone: '', company: '', purpose: '', location: '', email: '', custom_message: '' });
              onOpenChange(false);
            } catch (err) {
              toast.error('Could not add lead', err instanceof ApiClientError ? err.message : '');
            }
          }}
        >
          <Plus className="h-4 w-4" /> Add lead
        </Button>
      </DialogFooter>
    </Dialog>
  );
}

function Field({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <Input value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

function ImportLeadsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const { data: empData } = useEmployees();
  const [file, setFile] = useState<File | null>(null);
  const [headers, setHeaders] = useState<string[]>([]);
  const [preview, setPreview] = useState<Record<string, string>[]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [employeeId, setEmployeeId] = useState('');
  const [saving, setSaving] = useState(false);

  const reset = () => {
    setFile(null);
    setHeaders([]);
    setPreview([]);
    setMapping({});
    setEmployeeId('');
  };

  const onFile = (f: File) => {
    setFile(f);
    Papa.parse<Record<string, string>>(f, {
      header: true,
      skipEmptyLines: true,
      complete: (res) => {
        const cols = res.meta.fields ?? [];
        setHeaders(cols);
        setPreview(res.data.slice(0, 5));
        const auto: Record<string, string> = {};
        for (const field of LEAD_FIELDS) {
          const match = cols.find((c) => AUTO_MATCH[field.key]?.includes(c.toLowerCase().trim()));
          if (match) auto[field.key] = match;
        }
        setMapping(auto);
      },
    });
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) reset(); onOpenChange(v); }} className="max-w-2xl">
      <DialogHeader>
        <DialogTitle>Import leads from CSV</DialogTitle>
      </DialogHeader>
      <DialogContent className="space-y-4">
        <button
          onClick={() => fileRef.current?.click()}
          className="flex w-full flex-col items-center gap-2 rounded-xl border border-dashed p-8 text-sm text-muted-foreground hover:border-primary hover:text-primary"
        >
          <Upload className="h-6 w-6" />
          {file ? file.name : 'Click to select a CSV file'}
        </button>
        <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />

        {headers.length > 0 ? (
          <>
            <div className="grid gap-2 sm:grid-cols-2">
              {LEAD_FIELDS.map((f) => (
                <div key={f.key} className="flex items-center gap-2">
                  <span className="w-28 text-xs text-muted-foreground">{f.label}</span>
                  <Select value={mapping[f.key] ?? ''} onChange={(e) => setMapping((m) => ({ ...m, [f.key]: e.target.value }))}>
                    <option value="">— skip —</option>
                    {headers.map((h) => <option key={h} value={h}>{h}</option>)}
                  </Select>
                </div>
              ))}
            </div>
            <div className="space-y-1.5">
              <Label>Assign to employee (optional)</Label>
              <Select value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}>
                <option value="">Unassigned</option>
                {empData?.employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
              </Select>
            </div>
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full text-xs">
                <thead className="bg-muted">
                  <tr>{headers.slice(0, 5).map((h) => <th key={h} className="px-2 py-1.5 text-left font-medium">{h}</th>)}</tr>
                </thead>
                <tbody>
                  {preview.map((row, i) => (
                    <tr key={i} className="border-t">
                      {headers.slice(0, 5).map((h) => <td key={h} className="max-w-[140px] truncate px-2 py-1.5 text-muted-foreground">{row[h]}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : null}
      </DialogContent>
      <DialogFooter>
        <Button
          loading={saving}
          disabled={!file || !mapping.phone}
          onClick={async () => {
            if (!file) return;
            setSaving(true);
            try {
              const fd = new FormData();
              fd.append('file', file);
              fd.append('mapping', JSON.stringify(mapping));
              if (employeeId) fd.append('employee_id', employeeId);
              const res = await api.upload<{ success: boolean; imported: number; skipped: number; total: number }>('/leads/import', fd);
              toast.success(`${res.imported} leads imported`, res.skipped ? `${res.skipped} skipped` : undefined);
              reset();
              onOpenChange(false);
            } catch (err) {
              toast.error('Import failed', err instanceof ApiClientError ? err.message : '');
            } finally {
              setSaving(false);
            }
          }}
        >
          Import leads
        </Button>
      </DialogFooter>
    </Dialog>
  );
}