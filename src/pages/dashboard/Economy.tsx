import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useParams } from 'react-router-dom';
import { Coins, Save } from 'lucide-react';
import { PageTransition } from '@/components/common/PageTransition';
import { PageHeader } from '@/components/common/PageHeader';
import { GlassCard } from '@/components/ui/GlassCard';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Field } from '@/components/ui/Field';
import { Toggle } from '@/components/ui/Toggle';
import { Select } from '@/components/ui/Select';
import { Skeleton } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/toast';
import { AmountList } from '@/components/common/AmountList';
import { useAdjustBalance, useEconomy, useUpdateEconomy, type EconomySettings } from '@/hooks/useFeatures';
import { extractApiError } from '@/lib/api';
import { formatNumber, initialsOf } from '@/lib/utils';

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-3 text-sm font-semibold">{title}</h2>
      {children}
    </section>
  );
}

const num = (v: string, min: number, max: number) => Math.min(max, Math.max(min, Number(v.replace(/[^0-9]/g, '')) || 0));

function NumberField({
  label,
  hint,
  value,
  onChange,
  min = 0,
  max,
  suffix,
}: {
  label: string;
  hint?: string;
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max: number;
  suffix?: string;
}) {
  return (
    <Field label={label} hint={hint}>
      <div className="flex items-center gap-2">
        <Input className="w-28 text-center" value={value} onChange={(e) => onChange(num(e.target.value, min, max))} />
        {suffix && <span className="text-xs text-ink-faint">{suffix}</span>}
      </div>
    </Field>
  );
}

export default function Economy() {
  const { guildId = '' } = useParams();
  const { data, isLoading } = useEconomy(guildId);
  const update = useUpdateEconomy(guildId);
  const adjust = useAdjustBalance(guildId);
  const toast = useToast();
  const [draft, setDraft] = useState<EconomySettings | null>(null);
  const [adj, setAdj] = useState({ userId: '', mode: 'give' as 'give' | 'take' | 'set', amount: 100 });

  useEffect(() => {
    if (data) setDraft(data.settings);
  }, [data]);

  const changes = useMemo(() => {
    if (!data || !draft) return {};
    const out: Partial<EconomySettings> = {};
    for (const k of Object.keys(draft) as (keyof EconomySettings)[]) {
      if (JSON.stringify(draft[k]) !== JSON.stringify(data.settings[k])) (out as Record<string, unknown>)[k] = draft[k];
    }
    return out;
  }, [data, draft]);
  const dirty = Object.keys(changes).length > 0;
  const set = (patch: Partial<EconomySettings>) => setDraft((d) => (d ? { ...d, ...patch } : d));

  const save = async () => {
    try {
      await update.mutateAsync(changes);
      toast('Economy saved');
    } catch (err) {
      toast(extractApiError(err).message, 'error');
    }
  };

  const runAdjust = async () => {
    if (!/^\d{16,20}$/.test(adj.userId.trim())) {
      toast('Enter a valid Discord user ID', 'error');
      return;
    }
    try {
      const res = await adjust.mutateAsync({ ...adj, userId: adj.userId.trim() });
      toast(`New balance: ${formatNumber(res.balance)}`);
    } catch (err) {
      toast(extractApiError(err).message, 'error');
    }
  };

  const cur = draft ? `${draft.currencyEmoji} ${draft.currencyName}` : '';

  return (
    <PageTransition>
      <PageHeader
        title="Economy"
        description="A server currency members earn by chatting, levelling up, daily claims and role income."
        icon={Coins}
        actions={
          <Button onClick={save} loading={update.isPending} disabled={!dirty}>
            <Save className="h-4 w-4" /> {dirty ? 'Save changes' : 'Saved'}
          </Button>
        }
      />

      {isLoading || !draft || !data ? (
        <Skeleton className="h-96 rounded-xl" />
      ) : (
        <div className="grid gap-8 xl:grid-cols-[1fr_22rem]">
          <div className="space-y-8">
            <Card title="Basics">
              <GlassCard className="divide-y px-5">
                <Field label="Economy" hint="Turns on /balance, /daily, /weekly, /collect, /pay and /richest.">
                  <Toggle checked={draft.enabled} onChange={(v) => set({ enabled: v })} aria-label="Economy enabled" />
                </Field>
                <Field label="Currency name">
                  <Input className="w-40" value={draft.currencyName} maxLength={32} onChange={(e) => set({ currencyName: e.target.value })} />
                </Field>
                <Field label="Currency emoji" hint="Any emoji, or a custom one like <:coin:123…>.">
                  <Input className="w-40" value={draft.currencyEmoji} maxLength={64} onChange={(e) => set({ currencyEmoji: e.target.value })} />
                </Field>
                <NumberField label="Starting balance" hint="What new members start with." value={draft.startingBalance} max={1000000} onChange={(v) => set({ startingBalance: v })} suffix={cur} />
                <NumberField label="Max /pay amount" hint="Most one /pay can send. 0 = no limit." value={draft.maxPayAmount} max={100000000} onChange={(v) => set({ maxPayAmount: v })} suffix={cur} />
              </GlassCard>
            </Card>

            <Card title="Earning">
              <GlassCard className="divide-y px-5">
                <Field label="Per message" hint="A random amount in this range. 0 to 0 = off.">
                  <div className="flex items-center gap-2">
                    <Input className="w-20 text-center" value={draft.messageMin} onChange={(e) => set({ messageMin: num(e.target.value, 0, 10000) })} />
                    <span className="text-ink-faint">to</span>
                    <Input className="w-20 text-center" value={draft.messageMax} onChange={(e) => set({ messageMax: num(e.target.value, 0, 10000) })} />
                  </div>
                </Field>
                <NumberField label="Message cooldown" value={draft.messageCooldownSeconds} max={3600} onChange={(v) => set({ messageCooldownSeconds: v })} suffix="seconds" />
                <NumberField label="/daily reward" hint="0 = off." value={draft.dailyAmount} max={1000000} onChange={(v) => set({ dailyAmount: v })} suffix={cur} />
                <NumberField label="/weekly reward" hint="0 = off." value={draft.weeklyAmount} max={10000000} onChange={(v) => set({ weeklyAmount: v })} suffix={cur} />
                <NumberField
                  label="Per level-up"
                  hint="Paid for every level gained. Set coins for specific levels on the Leveling page."
                  value={draft.levelUpCoins}
                  max={1000000}
                  onChange={(v) => set({ levelUpCoins: v })}
                  suffix={cur}
                />
              </GlassCard>
            </Card>

            <Card title="Role income">
              <GlassCard className="divide-y px-5">
                <Field label="Income per /collect" hint="Members get the amount for every listed role they have. All matching roles add up." stacked>
                  <AmountList
                    guildId={guildId}
                    value={draft.roleIncome.map((r) => ({ id: r.roleId, amount: r.amount }))}
                    onChange={(v) => set({ roleIncome: v.map((r) => ({ roleId: r.id, amount: r.amount })) })}
                    unit={draft.currencyName}
                    max={1000000}
                    defaultAmount={100}
                  />
                </Field>
                <NumberField label="Collect every" value={draft.collectIntervalHours} min={1} max={168} onChange={(v) => set({ collectIntervalHours: v })} suffix="hours" />
              </GlassCard>
            </Card>

            <Card title="Adjust a balance">
              <GlassCard className="flex flex-wrap items-center gap-2 p-5">
                <Input
                  className="w-52"
                  placeholder="User ID"
                  value={adj.userId}
                  onChange={(e) => setAdj((a) => ({ ...a, userId: e.target.value.replace(/[^0-9]/g, '') }))}
                />
                <Select
                  value={adj.mode}
                  onChange={(v) => setAdj((a) => ({ ...a, mode: v as typeof a.mode }))}
                  options={[
                    { value: 'give', label: 'Give' },
                    { value: 'take', label: 'Take' },
                    { value: 'set', label: 'Set to' },
                  ]}
                  className="w-28"
                />
                <Input className="w-28 text-center" value={adj.amount} onChange={(e) => setAdj((a) => ({ ...a, amount: num(e.target.value, 0, 100000000) }))} />
                <Button variant="secondary" onClick={runAdjust} loading={adjust.isPending}>
                  Apply
                </Button>
              </GlassCard>
            </Card>
          </div>

          <Card title="Richest members">
            <GlassCard className="divide-y">
              {(data.leaderboard ?? []).length === 0 && <p className="p-5 text-sm text-ink-muted">No one has any {draft.currencyName} yet.</p>}
              {(data.leaderboard ?? []).map((u) => (
                <div key={u.userId} className="flex items-center gap-3 px-4 py-2.5">
                  <span className="w-6 text-right text-xs text-ink-faint">{u.rank}</span>
                  {u.avatar ? (
                    <img src={u.avatar} alt="" className="h-7 w-7 rounded-full" />
                  ) : (
                    <div className="grid h-7 w-7 place-items-center rounded-full bg-white/10 text-[10px] font-semibold">{initialsOf(u.name)}</div>
                  )}
                  <span className="min-w-0 flex-1 truncate text-sm">{u.name}</span>
                  <span className="text-right text-xs font-medium">
                    {draft.currencyEmoji} {formatNumber(u.balance)}
                  </span>
                </div>
              ))}
            </GlassCard>
          </Card>
        </div>
      )}
    </PageTransition>
  );
}
