import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  Building,
  Check,
  CreditCard,
  Crown,
  ExternalLink,
  FileText,
  History,
  Mail,
  PhoneCall,
  Plus,
  Printer,
  Receipt,
  RotateCw,
  Search,
  Settings,
  ShieldCheck,
  Timer,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import { ApiClientError } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useBilling, useCreateOrder, useEmployees, useVerifyPayment } from '@/hooks/queries';
import { cn, formatCurrencyINR, formatDateTime, formatDuration, titleCase } from '@/lib/utils';
import type { BillingPackage } from '@/types';

function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window !== 'undefined' && (window as unknown as { Razorpay?: unknown }).Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

type BillingTab = 'overview' | 'credits' | 'transactions' | 'usage' | 'gst';

interface TabItem {
  key: BillingTab;
  label: string;
  count?: number;
}

export function BillingPage() {
  const toast = useToast();
  const navigate = useNavigate();
  const { user, setWallet } = useAuth();
  const { data, isLoading, isFetching, refetch } = useBilling();
  const { data: empData } = useEmployees();
  const createOrder = useCreateOrder();
  const verifyPayment = useVerifyPayment();

  const [activeTab, setActiveTab] = useState<BillingTab>('overview');
  const [buying, setBuying] = useState<string | null>(null);
  const [txFilter, setTxFilter] = useState<'all' | 'calls' | 'recharges' | 'other'>('all');
  const [txSearch, setTxSearch] = useState('');

  // Keep hook order stable even while billing data is still loading.
  const spentThisMonth = useMemo(() => {
    if (!data?.billing) return 0;
    if (data.billing.monthUsage?.credits_consumed != null) {
      return Number(data.billing.monthUsage.credits_consumed || 0);
    }
    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);
    return data.billing.transactions
      .filter((t) => t.type === 'debit' && new Date(t.created_at).getTime() >= monthStart.getTime())
      .reduce((sum, t) => sum + Number(t.amount || 0), 0);
  }, [data?.billing]);

  const txFiltered = useMemo(() => {
    const list = data?.billing?.transactions ?? [];
    const q = txSearch.trim().toLowerCase();
    return list.filter((t) => {
      const isCall = /^call-/i.test(String(t.reference || '')) || /live call|call\s+call-/i.test(String(t.description || ''));
      const isRecharge = t.type === 'credit';
      if (txFilter === 'calls' && !isCall) return false;
      if (txFilter === 'recharges' && !isRecharge) return false;
      if (txFilter === 'other' && (isCall || isRecharge)) return false;
      if (q) {
        const hay = `${t.reference || ''} ${t.description || ''} ${t.type || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data?.billing?.transactions, txFilter, txSearch]);

  if (isLoading || !data) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-16 w-full rounded-xl" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
        <Skeleton className="h-80 w-full" />
      </div>
    );
  }

  const b = data.billing;
  const balance = Number(b.wallet.balance ?? 0);
  const isLowBalance = balance < 100;

  // Derived statistics matching Outpero specification
  const talkTimeValueMin = Math.max(0, Math.floor(balance / 3.5));
  const talkTimePremiumMin = Math.max(0, Math.floor(balance / 6.8));

  const now = new Date();
  const currentMonthName = now.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });

  // Calculate live employees. Previously fell back to a hardcoded 4 when the
  // list was empty, so a brand new org saw "4 of 4 employees live".
  const employeesList = empData?.employees ?? [];
  const totalEmployeesCount = employeesList.length;
  const liveEmployeesCount = employeesList.filter((e) => Boolean(e.assigned_number)).length;

  // Month spend calculation. The backend previously returned an all-time
  // SUM(credits_used) with no date filter, so this was labelled "spent in
  const tabs: TabItem[] = [
    { key: 'overview', label: 'Overview' },
    { key: 'credits', label: 'Credits' },
    { key: 'transactions', label: 'Transactions', count: b.transactions.length },
    { key: 'usage', label: 'Usage' },
    { key: 'gst', label: 'GST' },
  ];

  const buy = async (pkg: BillingPackage) => {
    setBuying(pkg.key);
    try {
      const order = await createOrder.mutateAsync({ packageKey: pkg.key, amount: pkg.price, credits: pkg.credits });

      const loaded = await loadRazorpayScript();
      if (!loaded) throw new Error('Could not load the Razorpay checkout script. Check your connection and retry.');

      // The payment id and signature are only produced by the gateway's checkout
      // handler. Verifying without them cannot succeed, so the real checkout has
      // to run before credits can be granted.
      const result = await new Promise<{ paymentId: string; signature: string }>((resolve, reject) => {
        const options = {
          key: order.order.keyId,
          amount: Math.round(order.order.amount * 100),
          currency: order.order.currency || 'INR',
          name: 'Telugu AI Calling Platform',
          description: `${pkg.credits.toLocaleString('en-IN')} credits`,
          order_id: order.order.orderId,
          prefill: { name: user?.name || '', email: user?.email || '' },
          theme: { color: '#7c3aed' },
          modal: { ondismiss: () => reject(new Error('Payment cancelled')) },
          handler: (response: { razorpay_payment_id: string; razorpay_signature: string }) => {
            resolve({ paymentId: response.razorpay_payment_id, signature: response.razorpay_signature });
          },
        };
        const rzp = new (window as unknown as { Razorpay: new (o: unknown) => { open: () => void } }).Razorpay(options);
        rzp.open();
      });

      const verified = await verifyPayment.mutateAsync({
        orderId: order.order.orderId,
        paymentId: result.paymentId,
        paymentRecordId: order.order.paymentId,
        signature: result.signature,
        credits: order.order.credits,
      });
      await refetch();
      setWallet({ ...b.wallet, balance: verified.walletBalance ?? b.wallet.balance });
      toast.success(`${pkg.credits.toLocaleString('en-IN')} credits added`, `Payment for ${pkg.name} package verified successfully.`);
    } catch (err) {
      const message = err instanceof ApiClientError || err instanceof Error ? err.message : 'Payment could not be completed.';
      toast.error('Purchase failed', message);
      refetch();
    } finally {
      setBuying(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner: Finish setting up your AI employee */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3.5 rounded-xl border border-amber-200/90 bg-amber-50/70 p-4 dark:border-amber-900/40 dark:bg-amber-950/20 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200">
            <PhoneCall className="h-4 w-4" />
          </div>
          <div>
            <p className="text-sm font-semibold text-foreground">Finish setting up your AI employee</p>
            <p className="text-xs text-muted-foreground">About three minutes, and free to build and test.</p>
          </div>
        </div>
        <Button
          onClick={() => navigate('/employees')}
          className="h-8 shrink-0 rounded-lg bg-[#d97706] px-4 text-xs font-semibold text-white shadow-xs hover:bg-[#b45309]"
        >
          Continue
        </Button>
      </div>

      {/* Header: Billing & Credits with Refresh */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-purple-600 dark:text-purple-400">
            Billing
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Credits &amp; billing</h1>
          <p className="text-sm text-muted-foreground">
            Everything runs on credits · 1 credit = ₹1 · they never expire
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => refetch()}
          disabled={isFetching}
          className="gap-2 rounded-lg text-xs font-medium self-start sm:self-center"
        >
          <RotateCw className={cn('h-3.5 w-3.5', isFetching && 'animate-spin')} />
          Refresh
        </Button>
      </div>

      {/* Tabs Navigation: Overview | Credits | Transactions | Usage | GST */}
      <div className="border-b border-border">
        <div className="flex flex-wrap gap-2 -mb-px">
          {tabs.map((tab) => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={cn(
                  'inline-flex items-center gap-2 border-b-2 px-3.5 py-2.5 text-sm font-medium transition-colors focus-visible:outline-hidden',
                  active
                    ? 'border-primary text-foreground'
                    : 'border-transparent text-muted-foreground hover:text-foreground'
                )}
              >
                {tab.label}
                {typeof tab.count === 'number' && tab.count > 0 ? (
                  <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
                    {tab.count}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* 5 KPI Cards Grid */}
          <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
            {/* Card 1: Credits balance */}
            <Card className="flex flex-col justify-between border-primary/20 bg-gradient-to-br from-primary/5 via-card to-card p-4">
              <div>
                <p className="text-xs font-medium text-muted-foreground">Credits balance</p>
                <div className="mt-1 flex items-baseline gap-2">
                  <p className="text-2xl font-bold tracking-tight text-foreground">
                    ₹{balance.toFixed(2)}
                  </p>
                </div>
                <div className="mt-1 flex items-center gap-1.5">
                  <span
                    className={cn(
                      'inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-semibold',
                      isLowBalance
                        ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                        : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                    )}
                  >
                    {isLowBalance ? 'Low balance' : 'Active balance'}
                  </span>
                  <span className="text-[11px] text-muted-foreground">· Never expires</span>
                </div>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setActiveTab('credits')}
                className="mt-3 h-7 w-full rounded-md text-xs font-medium border-primary/30 hover:bg-primary/5"
              >
                <Plus className="mr-1 h-3 w-3" /> Add credits
              </Button>
            </Card>

            {/* Card 2: Talk time remaining */}
            <Card className="flex flex-col justify-between p-4">
              <div>
                <p className="text-xs font-medium text-muted-foreground">Talk time remaining</p>
                <p className="mt-1 text-2xl font-bold tracking-tight text-foreground">
                  {talkTimeValueMin} min
                </p>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                {talkTimePremiumMin} min on Premium
              </p>
            </Card>

            {/* Card 3: Estimated runway */}
            <Card className="flex flex-col justify-between p-4">
              <div>
                <p className="text-xs font-medium text-muted-foreground">Estimated runway</p>
                <p className="mt-1 text-2xl font-bold tracking-tight text-foreground">—</p>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">not enough usage to estimate</p>
            </Card>

            {/* Card 4: Spent in [Month Year] */}
            <Card className="flex flex-col justify-between p-4">
              <div>
                <p className="text-xs font-medium text-muted-foreground">Spent in {currentMonthName}</p>
                <p className="mt-1 text-2xl font-bold tracking-tight text-foreground">
                  ₹{Math.round(spentThisMonth)}
                </p>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                {b.usage.calls ?? 0} calls · {b.usage.minutes ?? 0} min
              </p>
            </Card>

            {/* Card 5: Employees live */}
            <Card className="flex flex-col justify-between p-4">
              <div>
                <p className="text-xs font-medium text-muted-foreground">Employees live</p>
                <p className="mt-1 text-2xl font-bold tracking-tight text-foreground">
                  {liveEmployeesCount} of {totalEmployeesCount}
                </p>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">with a number, taking real calls</p>
            </Card>
          </div>

          {/* What calls cost */}
          <div>
            <h2 className="text-base font-bold tracking-tight text-foreground mb-3">What calls cost</h2>
            <div className="grid gap-4 lg:grid-cols-3">
              {/* Talk time card (spans 2 columns) */}
              <Card className="lg:col-span-2">
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">Talk time</CardTitle>
                  <CardDescription className="text-xs">
                    Charged per minute, by the voice each employee uses — set on its Voice tab
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {/* Value */}
                    <div className="rounded-xl border border-border/80 bg-muted/20 p-4 space-y-1">
                      <p className="text-2xl font-bold tracking-tight text-foreground">
                        ₹3.5<span className="text-xs font-normal text-muted-foreground">/min</span>
                      </p>
                      <p className="text-xs font-semibold text-foreground">Value</p>
                      <p className="text-xs text-muted-foreground">Everyday calling</p>
                    </div>

                    {/* Standard */}
                    <div className="rounded-xl border border-border/80 bg-muted/20 p-4 space-y-1">
                      <p className="text-2xl font-bold tracking-tight text-foreground">
                        ₹5<span className="text-xs font-normal text-muted-foreground">/min</span>
                      </p>
                      <p className="text-xs font-semibold text-foreground">Standard</p>
                      <p className="text-xs text-muted-foreground">More natural</p>
                    </div>

                    {/* Premium */}
                    <div className="relative rounded-xl border border-purple-500/40 bg-purple-500/5 p-4 space-y-1">
                      <span className="absolute top-2.5 right-2.5 rounded bg-purple-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-purple-600 dark:text-purple-400">
                        Most lifelike
                      </span>
                      <p className="text-2xl font-bold tracking-tight text-purple-600 dark:text-purple-400">
                        ₹6.8<span className="text-xs font-normal text-muted-foreground">/min</span>
                      </p>
                      <p className="text-xs font-semibold text-foreground">Premium</p>
                      <p className="text-xs text-muted-foreground">Highest naturalness</p>
                    </div>
                  </div>

                  {/* Footnotes & Rules */}
                  <div className="rounded-lg bg-muted/40 p-3.5 space-y-1 text-xs text-muted-foreground">
                    <p className="font-medium text-foreground">
                      Nobody picks up? You pay ₹0. Ringing, busy and unanswered calls cost nothing at all.
                    </p>
                    <p>
                      Billed in 30-second blocks. A call under 30 seconds costs half a minute; a 40-second call costs one minute.
                    </p>
                  </div>
                </CardContent>
              </Card>

              {/* A phone number card */}
              <Card className="flex flex-col justify-between">
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">A phone number</CardTitle>
                  <CardDescription className="text-xs">
                    One per employee that takes real calls · renews monthly
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div>
                    <p className="text-3xl font-extrabold text-foreground">
                      ₹649<span className="text-sm font-normal text-muted-foreground">/mo</span>
                    </p>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    Building, training and testing an employee are free. AI actions — drafting a script, a suggestion, a chat rehearsal — cost about ₹0.2 each, and only when you actually use one.
                  </p>
                </CardContent>
                <CardFooter className="pt-0">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => navigate('/phone-numbers')}
                    className="w-full text-xs font-medium h-8"
                  >
                    Manage phone numbers <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                  </Button>
                </CardFooter>
              </Card>
            </div>
          </div>

          {/* Enterprise Volume Calling Callout */}
          <div className="rounded-xl border border-border bg-gradient-to-r from-card via-muted/20 to-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-semibold text-primary">
                  Enterprise
                </span>
                <h3 className="text-sm font-semibold text-foreground">Calling at volume?</h3>
              </div>
              <p className="text-xs text-muted-foreground max-w-xl">
                Per-minute rates below the ones above, more simultaneous calls, and a named contact.
              </p>
            </div>
            <a
              href="mailto:custom@outpero.com?subject=Volume%20pricing%20enquiry"
              className="inline-flex items-center gap-1.5 rounded-lg border bg-background px-3.5 py-2 text-xs font-medium text-foreground hover:bg-muted transition-colors shrink-0 shadow-xs"
            >
              <Mail className="h-3.5 w-3.5 text-primary" />
              custom@outpero.com
            </a>
          </div>
        </div>
      )}

      {/* TAB 2: CREDITS (BUY CREDITS) */}
      {activeTab === 'credits' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-foreground">Buy credits</h2>
              <p className="text-xs text-muted-foreground">
                Track usage and top up your credit wallet. All credit top-ups are added immediately.
              </p>
            </div>
            <div className="rounded-lg bg-muted/60 px-3 py-1 text-xs text-muted-foreground">
              Current balance: <span className="font-semibold text-foreground">₹{balance.toFixed(2)}</span>
            </div>
          </div>

          <div className="grid gap-4 pt-3 sm:grid-cols-2 lg:grid-cols-4">
            {b.pricing.packages.map((pkg) => {
              const isGrowth = pkg.key === 'growth';
              const isEnterprise = pkg.key === 'enterprise';
              return (
                <Card
                  key={pkg.key}
                  className={cn(
                    'relative flex flex-col justify-between overflow-visible transition-all hover:border-primary/50',
                    isGrowth ? 'border-primary/50 shadow-sm ring-1 ring-primary/20' : ''
                  )}
                >
                  {isGrowth && (
                    <div className="absolute -top-3 left-1/2 -translate-x-1/2 z-10 whitespace-nowrap rounded-full bg-primary px-3 py-0.5 text-[10px] font-bold uppercase tracking-wide text-primary-foreground shadow-sm">
                      Most Popular
                    </div>
                  )}
                  <CardHeader className="pb-3 pt-6">
                    <div className="flex items-center gap-2">
                      {isEnterprise ? (
                        <Crown className="h-4 w-4 text-primary" />
                      ) : (
                        <CreditCard className="h-4 w-4 text-muted-foreground" />
                      )}
                      <CardTitle className="text-base">{pkg.name}</CardTitle>
                    </div>
                    <p className="text-2xl font-bold tracking-tight text-foreground">
                      {formatCurrencyINR(pkg.price)}
                    </p>
                    <p className="text-xs text-muted-foreground font-medium">
                      {pkg.credits.toLocaleString('en-IN')} credits
                    </p>
                  </CardHeader>
                  <CardContent className="text-xs text-muted-foreground pb-4">
                    <p>
                      ~{Math.round(pkg.credits / Math.max(1, b.pricing.creditPerMinute)).toLocaleString('en-IN')} minutes of AI calling at {formatCurrencyINR(b.pricing.creditPerMinute)}/minute.
                    </p>
                  </CardContent>
                  <CardFooter className="pt-0">
                    <Button
                      className="w-full text-xs font-semibold h-9"
                      variant={isGrowth ? 'default' : 'outline'}
                      loading={buying === pkg.key}
                      onClick={() => buy(pkg)}
                    >
                      <Plus className="mr-1.5 h-3.5 w-3.5" /> Buy {pkg.credits.toLocaleString('en-IN')} credits
                    </Button>
                  </CardFooter>
                </Card>
              );
            })}
          </div>

          <div className="rounded-xl border border-border/80 bg-muted/20 p-4 text-xs text-muted-foreground flex items-center gap-3">
            <ShieldCheck className="h-5 w-5 text-primary shrink-0" />
            <p>
              Payments are processed securely by our backend payment provider. Pricing is managed by your administrator.
            </p>
          </div>
        </div>
      )}

      {/* TAB 3: TRANSACTIONS & PAYMENTS */}
      {activeTab === 'transactions' && (() => {
        const totalCreditsIn = b.transactions.filter((t) => t.type === 'credit').reduce((s, t) => s + Number(t.amount || 0), 0);
        const totalDebitsOut = b.transactions.filter((t) => t.type === 'debit').reduce((s, t) => s + Number(t.amount || 0), 0);
        const callDebitsCount = b.transactions.filter((t) => /^call-/i.test(String(t.reference || '')) || /call/i.test(String(t.description || ''))).length;
        return (
          <div className="space-y-5">
            {/* Summary strip */}
            <div className="grid gap-3 sm:grid-cols-3">
              <Card className="p-4">
                <p className="text-xs text-muted-foreground">Total credits added</p>
                <p className="mt-1 text-xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">+₹{totalCreditsIn.toFixed(2)}</p>
              </Card>
              <Card className="p-4">
                <p className="text-xs text-muted-foreground">Total deducted (calls &amp; fees)</p>
                <p className="mt-1 text-xl font-bold text-foreground tabular-nums">−₹{totalDebitsOut.toFixed(2)}</p>
              </Card>
              <Card className="p-4">
                <p className="text-xs text-muted-foreground">Call deductions logged</p>
                <p className="mt-1 text-xl font-bold text-foreground tabular-nums">{callDebitsCount} calls</p>
              </Card>
            </div>

            {/* Credit Transactions Table */}
            <Card>
              <CardHeader className="pb-3 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div>
                    <CardTitle className="flex items-center gap-2 text-base">
                      <History className="h-4 w-4 text-primary" /> Transactions ({txFiltered.length})
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Every call deduction shows exact duration, per-minute rate, credits cut, and remaining balance.
                    </CardDescription>
                  </div>
                  <div className="relative w-full sm:w-64">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      className="h-8 pl-8 text-xs"
                      placeholder="Search call ID or description…"
                      value={txSearch}
                      onChange={(e) => setTxSearch(e.target.value)}
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(['all', 'calls', 'recharges', 'other'] as const).map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setTxFilter(k)}
                      className={cn(
                        'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                        txFilter === k
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'bg-background text-muted-foreground hover:text-foreground'
                      )}
                    >
                      {k === 'all' ? 'All' : k === 'calls' ? 'Call deductions' : k === 'recharges' ? 'Recharges' : 'Other'}
                    </button>
                  ))}
                </div>
              </CardHeader>
              <CardContent className="p-0">
                {txFiltered.length > 0 ? (
                  <Table>
                    <TableHeader>
                      <TableRow className="hover:bg-transparent">
                        <TableHead className="w-[100px]">Type</TableHead>
                        <TableHead>Credits</TableHead>
                        <TableHead>Balance after</TableHead>
                        <TableHead>Details / Call</TableHead>
                        <TableHead className="text-right">Date</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {txFiltered.map((t) => {
                        const isCallRef = /^call-/i.test(String(t.reference || ''));
                        return (
                          <TableRow key={t.id}>
                            <TableCell>
                              <StatusBadge status={t.type === 'credit' ? 'paid' : 'debit'} />
                            </TableCell>
                            <TableCell
                              className={cn(
                                'font-bold text-sm tabular-nums whitespace-nowrap',
                                t.type === 'credit' ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                              )}
                            >
                              {t.type === 'credit' ? '+' : '−'}₹{Number(t.amount || 0).toFixed(2)}
                            </TableCell>
                            <TableCell className="text-sm font-mono tabular-nums text-muted-foreground whitespace-nowrap">
                              ₹{Number(t.balance_after || 0).toFixed(2)}
                            </TableCell>
                            <TableCell className="text-xs max-w-[360px]">
                              <p className="text-foreground leading-snug">{t.description || t.reference || '—'}</p>
                              {isCallRef ? (
                                <Link
                                  to={`/results/conversations/${t.reference}`}
                                  className="mt-0.5 inline-flex items-center gap-1 font-mono text-[11px] text-primary hover:underline"
                                >
                                  {t.reference} <ExternalLink className="h-3 w-3" />
                                </Link>
                              ) : t.reference ? (
                                <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">{t.reference}</p>
                              ) : null}
                            </TableCell>
                            <TableCell className="text-right text-xs text-muted-foreground whitespace-nowrap">
                              {formatDateTime(t.created_at)}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                ) : (
                  <div className="flex flex-col items-center justify-center py-12 text-center">
                    <Check className="h-8 w-8 text-muted-foreground" />
                    <p className="mt-2 text-sm font-medium">No matching transactions</p>
                    <p className="text-xs text-muted-foreground">Try changing the filter or make a test call.</p>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Online Payments Table */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Receipt className="h-4 w-4 text-primary" /> Payments
                </CardTitle>
                <CardDescription className="text-xs">
                  History of online checkout orders and provider reconciliation.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                {b.payments.length > 0 ? (
                  <Table>
                    <TableHeader>
                      <TableRow className="hover:bg-transparent">
                        <TableHead>Reference</TableHead>
                        <TableHead>Amount</TableHead>
                        <TableHead>Provider</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Date</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {b.payments.map((p) => (
                        <TableRow key={p.id}>
                          <TableCell className="font-mono text-xs font-medium">{p.reference || `pay_${p.id}`}</TableCell>
                          <TableCell className="font-semibold text-sm">{formatCurrencyINR(p.amount)}</TableCell>
                          <TableCell className="text-xs text-muted-foreground">{titleCase(p.provider)}</TableCell>
                          <TableCell><StatusBadge status={p.status} /></TableCell>
                          <TableCell className="text-right text-xs text-muted-foreground">{formatDateTime(p.created_at)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                ) : (
                  <div className="flex flex-col items-center justify-center py-10 text-center">
                    <p className="text-sm font-medium">No online payments yet</p>
                    <p className="text-xs text-muted-foreground">Top-up payment invoices will be listed here.</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        );
      })()}

      {/* TAB 4: USAGE */}
      {activeTab === 'usage' && (() => {
        const byDay = b.usageByDay ?? [];
        const byEmp = b.usageByEmployee ?? [];
        const recent = b.recentCallsUsage ?? [];
        const maxDaySpend = Math.max(1, ...byDay.map((d) => Number(d.credits_consumed || 0)));
        const maxEmpSpend = Math.max(1, ...byEmp.map((e) => Number(e.credits_consumed || 0)));
        return (
          <div className="space-y-5">
            <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
              <Card className="p-4">
                <p className="text-xs font-medium text-muted-foreground">Current balance</p>
                <p className="mt-1 text-2xl font-bold tabular-nums">₹{balance.toFixed(2)}</p>
              </Card>
              <Card className="p-4">
                <p className="text-xs font-medium text-muted-foreground">Completed calls</p>
                <p className="mt-1 text-2xl font-bold tabular-nums">{b.usage.calls ?? 0}</p>
              </Card>
              <Card className="p-4">
                <p className="text-xs font-medium text-muted-foreground">Minutes used</p>
                <p className="mt-1 text-2xl font-bold tabular-nums">{b.usage.minutes ?? 0} min</p>
              </Card>
              <Card className="p-4">
                <p className="text-xs font-medium text-muted-foreground">Total credits used</p>
                <p className="mt-1 text-2xl font-bold tabular-nums">₹{Number(b.usage.credits_consumed ?? 0).toFixed(2)}</p>
              </Card>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              {/* 14-day spend chart */}
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base flex items-center gap-2">
                    <BarChart3 className="h-4 w-4 text-primary" /> Daily Spend (Last 14 Days)
                  </CardTitle>
                  <CardDescription className="text-xs">Live credits deducted per day across completed calls.</CardDescription>
                </CardHeader>
                <CardContent>
                  {byDay.length === 0 ? (
                    <p className="py-10 text-center text-xs text-muted-foreground">No call usage in the last 14 days.</p>
                  ) : (
                    <div className="flex items-end gap-2 h-40 pt-4">
                      {byDay.map((d) => {
                        const pct = Math.max(8, Math.round((Number(d.credits_consumed || 0) / maxDaySpend) * 100));
                        return (
                          <div key={d.day} className="flex-1 flex flex-col items-center gap-1 group min-w-0">
                            <span className="text-[10px] font-semibold text-foreground tabular-nums opacity-80">
                              ₹{Math.round(Number(d.credits_consumed || 0))}
                            </span>
                            <div
                              title={`${d.day}: ${d.calls} calls · ${d.minutes}m · ₹${d.credits_consumed}`}
                              className="w-full max-w-[36px] rounded-t-md bg-primary/80 group-hover:bg-primary transition-all"
                              style={{ height: `${pct}%` }}
                            />
                            <span className="text-[10px] text-muted-foreground truncate w-full text-center">
                              {d.day.slice(5)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Per-employee breakdown */}
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base flex items-center gap-2">
                    <Timer className="h-4 w-4 text-primary" /> Usage by AI Employee
                  </CardTitle>
                  <CardDescription className="text-xs">Which AI employees drive your calling minutes and spend.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {byEmp.length === 0 ? (
                    <p className="py-10 text-center text-xs text-muted-foreground">No completed calls yet.</p>
                  ) : (
                    byEmp.slice(0, 8).map((emp) => {
                      const pct = Math.max(4, Math.round((Number(emp.credits_consumed || 0) / maxEmpSpend) * 100));
                      return (
                        <div key={`${emp.id ?? 'none'}-${emp.name}`} className="space-y-1">
                          <div className="flex items-center justify-between text-xs gap-2">
                            <span className="font-semibold truncate">{emp.name}</span>
                            <span className="text-muted-foreground whitespace-nowrap tabular-nums">
                              {emp.calls} calls · {emp.minutes}m · <strong className="text-foreground">₹{Number(emp.credits_consumed || 0).toFixed(2)}</strong>
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-muted overflow-hidden">
                            <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Recent billed calls */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Recent Billed Calls</CardTitle>
                <CardDescription className="text-xs">Each completed call billed in 30-second blocks. Unanswered calls cost ₹0.</CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                {recent.length === 0 ? (
                  <p className="py-10 text-center text-xs text-muted-foreground">No billed calls yet.</p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Employee</TableHead>
                        <TableHead>Lead / Phone</TableHead>
                        <TableHead>Duration</TableHead>
                        <TableHead>Outcome</TableHead>
                        <TableHead>Credits Cut</TableHead>
                        <TableHead className="text-right">Date</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {recent.map((c) => (
                        <TableRow key={c.call_id} className="cursor-pointer" onClick={() => navigate(`/results/conversations/${c.call_id}`)}>
                          <TableCell className="text-sm font-medium">{c.employee_name || '—'}</TableCell>
                          <TableCell className="text-xs">
                            <p className="font-medium text-foreground">{c.lead_name || 'Unlisted caller'}</p>
                            <p className="font-mono text-muted-foreground">{c.phone_number}</p>
                          </TableCell>
                          <TableCell className="text-xs tabular-nums">{formatDuration(c.duration)}</TableCell>
                          <TableCell><StatusBadge status={c.outcome || undefined} /></TableCell>
                          <TableCell className="text-sm font-bold text-rose-600 dark:text-rose-400 tabular-nums">
                            −₹{Number(c.credits_used || 0).toFixed(2)}
                          </TableCell>
                          <TableCell className="text-right text-xs text-muted-foreground whitespace-nowrap">{formatDateTime(c.created_at)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </div>
        );
      })()}

      {/* TAB 5: GST & TAX DETAILS */}
      {activeTab === 'gst' && (() => {
        const gs = b.billingSettings ?? {};
        const legalName = gs.legal_name || b.organizationName || 'Not configured';
        const gstin = gs.gstin || 'Not set';
        const state = gs.billing_state || 'Telangana';
        const address = gs.billing_address || 'Add your registered business address in Billing Settings.';
        const taxMode = gs.tax_mode || 'intra';
        const totalPaid = b.payments.filter((p) => p.status === 'paid').reduce((s, p) => s + Number(p.amount || 0), 0);
        const basis = totalPaid > 0 ? totalPaid : spentThisMonth;
        const taxableValue = basis / 1.18;
        const gstAmount = basis - taxableValue;
        const halfGst = gstAmount / 2;
        return (
          <div className="space-y-5">
            <Card>
              <CardHeader className="pb-3 flex-row flex-wrap items-start justify-between gap-3">
                <div>
                  <CardTitle className="text-base flex items-center gap-2">
                    <Building className="h-4 w-4 text-primary" /> GST &amp; Tax Information
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Used on every downloadable GST-compliant tax invoice (SAC 998411 · Telecommunication &amp; AI Calling Services).
                  </CardDescription>
                </div>
                <div className="flex gap-2 print:hidden">
                  <Button variant="outline" size="sm" onClick={() => navigate('/settings/billing')} className="h-8 gap-1.5 text-xs">
                    <Settings className="h-3.5 w-3.5" /> Edit GST Details
                  </Button>
                  <Button size="sm" onClick={() => window.print()} className="h-8 gap-1.5 text-xs">
                    <Printer className="h-3.5 w-3.5" /> Print Summary
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-xl border bg-muted/15 p-3.5 space-y-1">
                    <p className="text-[11px] text-muted-foreground">Legal Business Name</p>
                    <p className="text-sm font-semibold text-foreground">{legalName}</p>
                  </div>
                  <div className="rounded-xl border bg-muted/15 p-3.5 space-y-1">
                    <p className="text-[11px] text-muted-foreground">GSTIN / Tax ID</p>
                    <p className="text-sm font-semibold font-mono text-foreground">{gstin}</p>
                  </div>
                  <div className="rounded-xl border bg-muted/15 p-3.5 space-y-1">
                    <p className="text-[11px] text-muted-foreground">Place of Supply (State)</p>
                    <p className="text-sm font-semibold text-foreground">{state}</p>
                  </div>
                  <div className="rounded-xl border bg-muted/15 p-3.5 space-y-1">
                    <p className="text-[11px] text-muted-foreground">SAC Code / Rate</p>
                    <p className="text-sm font-semibold text-foreground">{gs.sac_code || '998411'} · 18% GST</p>
                  </div>
                </div>

                <div className="rounded-xl border p-3.5 text-xs">
                  <p className="text-muted-foreground mb-0.5">Registered Billing Address</p>
                  <p className="font-medium text-foreground">{address}</p>
                </div>

                {/* Live 18% GST Breakdown */}
                <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <p className="text-sm font-bold text-foreground">
                      GST Tax Breakdown ({totalPaid > 0 ? 'Based on Paid Invoices' : `Based on ${currentMonthName} Usage`})
                    </p>
                    <Badge variant="outline">{taxMode === 'inter' ? 'Inter-State (IGST 18%)' : 'Intra-State (CGST 9% + SGST 9%)'}</Badge>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-4 text-xs">
                    <div className="rounded-lg bg-background p-3 border">
                      <p className="text-muted-foreground">Taxable Value</p>
                      <p className="mt-1 text-base font-bold tabular-nums">₹{taxableValue.toFixed(2)}</p>
                    </div>
                    {taxMode === 'inter' ? (
                      <div className="rounded-lg bg-background p-3 border sm:col-span-2">
                        <p className="text-muted-foreground">IGST (18%)</p>
                        <p className="mt-1 text-base font-bold tabular-nums">₹{gstAmount.toFixed(2)}</p>
                      </div>
                    ) : (
                      <>
                        <div className="rounded-lg bg-background p-3 border">
                          <p className="text-muted-foreground">CGST (9%)</p>
                          <p className="mt-1 text-base font-bold tabular-nums">₹{halfGst.toFixed(2)}</p>
                        </div>
                        <div className="rounded-lg bg-background p-3 border">
                          <p className="text-muted-foreground">SGST (9%)</p>
                          <p className="mt-1 text-base font-bold tabular-nums">₹{halfGst.toFixed(2)}</p>
                        </div>
                      </>
                    )}
                    <div className="rounded-lg bg-background p-3 border border-primary/30">
                      <p className="text-muted-foreground">Total (Incl. GST)</p>
                      <p className="mt-1 text-base font-bold text-primary tabular-nums">₹{basis.toFixed(2)}</p>
                    </div>
                  </div>
                </div>

                <div className="rounded-lg bg-muted/40 p-4 space-y-1.5 text-xs text-muted-foreground">
                  <p className="font-semibold text-foreground flex items-center gap-1.5">
                    <FileText className="h-3.5 w-3.5 text-primary" /> Tax Invoicing Policy
                  </p>
                  <p>
                    All credit purchases include applicable Indian GST (18%). Configure your GSTIN and billing state in Settings → Billing to claim full Input Tax Credit (ITC).
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>
        );
      })()}
    </div>
  );
}