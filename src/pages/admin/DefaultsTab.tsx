import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { RotateCcw, Save, Send } from 'lucide-react';
import { api, extractApiError } from '@/lib/api';
import { useToast } from '@/components/ui/toast';
import { GlassCard } from '@/components/ui/GlassCard';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Field } from '@/components/ui/Field';
import { Toggle } from '@/components/ui/Toggle';
import { Modal } from '@/components/ui/Modal';
import { Skeleton } from '@/components/ui/Skeleton';
import { formatRelativeTime } from '@/lib/utils';

/* ------------------------------------------------------------------ types -- */

export interface GlobalDefaults {
  leveling: {
    minXp: number;
    maxXp: number;
    cooldownSeconds: number;
    xpDifficulty: number;
    maxLevel: number;
    dailyXpCap: number;
    levelUpDm: boolean;
    levelUpMessage: string;
    rewardCoins: number;
  };
  economy: {
    enabled: boolean;
    currencyName: string;
    currencyEmoji: string;
    startingBalance: number;
    messageMin: number;
    messageMax: number;
    messageCooldownSeconds: number;
    dailyAmount: number;
    weeklyAmount: number;
    levelUpCoins: number;
    collectIntervalHours: number;
    maxPayAmount: number;
  };
  moderation: { warnExpiryDays: number; defaultTimeoutMinutes: number; dmOnAction: boolean };
  members: { minAccountAgeDays: number; accountAgeAction: 'kick' | 'log' };
  commands: { cooldownSeconds: number; ephemeralReplies: boolean };
}

type Section = keyof GlobalDefaults;

interface DefaultsResponse {
  defaults: GlobalDefaults;
  builtin: GlobalDefaults;
  updatedAt: string | null;
  updatedBy: string | null;
}

const SECTION_LABEL: Record<Section, string> = {
  leveling: 'Leveling',
  economy: 'Economy',
  moderation: 'Moderation',
  members: 'Members & joins',
  commands: 'Commands',
};

const DIFFICULTIES = [
  { value: '0.5', label: 'Very fast (×0.5)' },
  { value: '0.75', label: 'Fast (×0.75)' },
  { value: '1', label: 'Normal (×1)' },
  { value: '1.5', label: 'Slow (×1.5)' },
  { value: '2', label: 'Very slow (×2)' },
  { value: '3', label: 'Grind (×3)' },
];

/* ------------------------------------------------------------------- tab -- */

export function DefaultsTab() {
  const toast = useToast();
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ['admin', 'defaults'],
    queryFn: () => api.get<DefaultsResponse>('/admin/defaults').then((r) => r.data),
  });
  const [draft, setDraft] = useState<GlobalDefaults | null>(null);
  const [applying, setApplying] = useState<Section | null>(null);

  useEffect(() => {
    if (query.data) setDraft(structuredClone(query.data.defaults));
  }, [query.data]);

  const changes = useMemo(() => {
    const out: Partial<Record<Section, Record<string, unknown>>> = {};
    if (!draft || !query.data) return out;
    for (const s of Object.keys(draft) as Section[]) {
      for (const [k, v] of Object.entries(draft[s])) {
        if (JSON.stringify(v) !== JSON.stringify((query.data.defaults[s] as Record<string, unknown>)[k])) {
          (out[s] ??= {})[k] = v;
        }
      }
    }
    return out;
  }, [draft, query.data]);
  const dirty = Object.keys(changes).length > 0;

  const save = useMutation({
    mutationFn: () => api.patch<DefaultsResponse>('/admin/defaults', changes).then((r) => r.data),
    onSuccess: (data) => {
      qc.setQueryData(['admin', 'defaults'], data);
      toast('Bot-wide defaults saved.', 'success');
    },
    onError: (err) => toast(extractApiError(err).message, 'error'),
  });

  const apply = useMutation({
    mutationFn: (section: Section) =>
      api.post<{ modified: number }>('/admin/defaults/apply', { section }).then((r) => r.data),
    onSuccess: (data, section) => {
      setApplying(null);
      toast(`${SECTION_LABEL[section]} defaults applied to ${data.modified} server${data.modified === 1 ? '' : 's'}.`, 'success');
    },
    onError: (err) => toast(extractApiError(err).message, 'error'),
  });

  if (query.isLoading || !draft || !query.data) {
    return (
      <div className="space-y-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-48 w-full rounded-xl" />
        ))}
      </div>
    );
  }

  const builtin = query.data.builtin;
  const set = <S extends Section>(section: S, patch: Partial<GlobalDefaults[S]>) =>
    setDraft((d) => (d ? { ...d, [section]: { ...d[section], ...patch } } : d));
  const n = (v: string) => Math.max(0, Math.floor(Number(v.replace(/[^0-9]/g, '')) || 0));
  const reset = (section: Section) => setDraft((d) => (d ? { ...d, [section]: structuredClone(builtin[section]) } : d));

  const L = draft.leveling;
  const E = draft.economy;
  const M = draft.moderation;
  const J = draft.members;
  const C = draft.commands;

  return (
    <div className="space-y-6 pb-24">
      <GlassCard className="p-5 text-sm text-ink-muted">
        These are the starting values for every server. A server that hasn&apos;t changed a setting uses the value
        here, and new servers start with them. Once a server saves its own value, theirs wins — use{' '}
        <span className="text-ink">Apply to all servers</span> on a section to overwrite everyone.
        {query.data.updatedAt && (
          <span className="mt-2 block text-xs text-ink-faint">Last changed {formatRelativeTime(query.data.updatedAt)}</span>
        )}
      </GlassCard>

      <Card section="leveling" onApply={setApplying} onReset={reset}>
        <Field label="XP per message" hint="A random amount between these two.">
          <div className="flex items-center gap-2">
            <NumInput value={L.minXp} onChange={(v) => set('leveling', { minXp: n(v) })} />
            <span className="text-ink-faint">to</span>
            <NumInput value={L.maxXp} onChange={(v) => set('leveling', { maxXp: n(v) })} />
          </div>
        </Field>
        <Field label="XP cooldown" hint="Seconds between messages that earn XP.">
          <NumInput value={L.cooldownSeconds} onChange={(v) => set('leveling', { cooldownSeconds: n(v) })} suffix="sec" />
        </Field>
        <Field label="Levelling speed" hint="How much XP each level needs.">
          <Select
            value={String(L.xpDifficulty)}
            onChange={(v) => set('leveling', { xpDifficulty: Number(v) })}
            options={DIFFICULTIES.some((d) => d.value === String(L.xpDifficulty)) ? DIFFICULTIES : [...DIFFICULTIES, { value: String(L.xpDifficulty), label: `Custom (×${L.xpDifficulty})` }]}
            className="w-48"
          />
        </Field>
        <Field label="Max level" hint="0 = no cap.">
          <NumInput value={L.maxLevel} onChange={(v) => set('leveling', { maxLevel: n(v) })} />
        </Field>
        <Field label="Daily XP cap" hint="Most XP a member can earn per day. 0 = no cap.">
          <NumInput value={L.dailyXpCap} onChange={(v) => set('leveling', { dailyXpCap: n(v) })} />
        </Field>
        <Field label="Coins per role reward" hint="Pre-filled when a server adds a level role reward.">
          <NumInput value={L.rewardCoins} onChange={(v) => set('leveling', { rewardCoins: n(v) })} suffix="coins" />
        </Field>
        <Field label="DM on level-up" hint="Also DM members when they level up.">
          <Toggle checked={L.levelUpDm} onChange={(v) => set('leveling', { levelUpDm: v })} aria-label="DM on level-up" />
        </Field>
        <Field label="Level-up message" hint="{user} {username} {level} {server}" stacked>
          <Input value={L.levelUpMessage} maxLength={500} onChange={(e) => set('leveling', { levelUpMessage: e.target.value })} />
        </Field>
      </Card>

      <Card section="economy" onApply={setApplying} onReset={reset}>
        <Field label="Economy on by default" hint="Servers that never opened the Economy page get it switched on.">
          <Toggle checked={E.enabled} onChange={(v) => set('economy', { enabled: v })} aria-label="Economy on by default" />
        </Field>
        <Field label="Currency" hint="Emoji and name.">
          <div className="flex items-center gap-2">
            <Input className="w-20 text-center" value={E.currencyEmoji} maxLength={64} onChange={(e) => set('economy', { currencyEmoji: e.target.value })} />
            <Input className="w-36" value={E.currencyName} maxLength={32} onChange={(e) => set('economy', { currencyName: e.target.value })} />
          </div>
        </Field>
        <Field label="Starting balance" hint="Coins a member starts with.">
          <NumInput value={E.startingBalance} onChange={(v) => set('economy', { startingBalance: n(v) })} />
        </Field>
        <Field label="Coins per message" hint="Random amount between these two. 0 and 0 = off.">
          <div className="flex items-center gap-2">
            <NumInput value={E.messageMin} onChange={(v) => set('economy', { messageMin: n(v) })} />
            <span className="text-ink-faint">to</span>
            <NumInput value={E.messageMax} onChange={(v) => set('economy', { messageMax: n(v) })} />
          </div>
        </Field>
        <Field label="Message coin cooldown" hint="Seconds between paid messages.">
          <NumInput value={E.messageCooldownSeconds} onChange={(v) => set('economy', { messageCooldownSeconds: n(v) })} suffix="sec" />
        </Field>
        <Field label="/daily and /weekly" hint="Coins for each claim.">
          <div className="flex items-center gap-2">
            <NumInput value={E.dailyAmount} onChange={(v) => set('economy', { dailyAmount: n(v) })} />
            <NumInput value={E.weeklyAmount} onChange={(v) => set('economy', { weeklyAmount: n(v) })} />
          </div>
        </Field>
        <Field label="Coins per level gained" hint="Paid on every level-up.">
          <NumInput value={E.levelUpCoins} onChange={(v) => set('economy', { levelUpCoins: n(v) })} />
        </Field>
        <Field label="Role income interval" hint="Hours between /collect claims.">
          <NumInput value={E.collectIntervalHours} onChange={(v) => set('economy', { collectIntervalHours: Math.max(1, n(v)) })} suffix="hrs" />
        </Field>
        <Field label="Max /pay amount" hint="0 = no limit.">
          <NumInput value={E.maxPayAmount} onChange={(v) => set('economy', { maxPayAmount: n(v) })} />
        </Field>
      </Card>

      <Card section="moderation" onApply={setApplying} onReset={reset}>
        <Field label="DM members when punished">
          <Toggle checked={M.dmOnAction} onChange={(v) => set('moderation', { dmOnAction: v })} aria-label="DM members when punished" />
        </Field>
        <Field label="Default timeout length" hint="Used when /timeout has no duration.">
          <NumInput value={M.defaultTimeoutMinutes} onChange={(v) => set('moderation', { defaultTimeoutMinutes: Math.max(1, n(v)) })} suffix="min" />
        </Field>
        <Field label="Warnings expire after" hint="0 = never.">
          <NumInput value={M.warnExpiryDays} onChange={(v) => set('moderation', { warnExpiryDays: n(v) })} suffix="days" />
        </Field>
      </Card>

      <Card section="members" onApply={setApplying} onReset={reset}>
        <Field label="Minimum account age" hint="Newer accounts are flagged. 0 = off.">
          <NumInput value={J.minAccountAgeDays} onChange={(v) => set('members', { minAccountAgeDays: n(v) })} suffix="days" />
        </Field>
        <Field label="When an account is too new">
          <Select
            value={J.accountAgeAction}
            onChange={(v) => set('members', { accountAgeAction: v as 'kick' | 'log' })}
            options={[
              { value: 'log', label: 'Log it' },
              { value: 'kick', label: 'Kick them' },
            ]}
            className="w-40"
          />
        </Field>
      </Card>

      <Card section="commands" onApply={setApplying} onReset={reset}>
        <Field label="Command cooldown" hint="Seconds between commands per member. 0 = off.">
          <NumInput value={C.cooldownSeconds} onChange={(v) => set('commands', { cooldownSeconds: n(v) })} suffix="sec" />
        </Field>
        <Field label="Private replies" hint="Only the person who ran a command sees the reply.">
          <Toggle checked={C.ephemeralReplies} onChange={(v) => set('commands', { ephemeralReplies: v })} aria-label="Private replies" />
        </Field>
      </Card>

      {dirty && (
        <div className="fixed inset-x-0 bottom-4 z-40 flex justify-center px-4">
          <GlassCard className="flex items-center gap-3 px-4 py-3 shadow-xl">
            <span className="text-sm text-ink-muted">Unsaved changes</span>
            <Button variant="ghost" size="sm" onClick={() => setDraft(structuredClone(query.data!.defaults))}>
              Discard
            </Button>
            <Button size="sm" loading={save.isPending} onClick={() => save.mutate()}>
              <Save className="h-4 w-4" /> Save defaults
            </Button>
          </GlassCard>
        </div>
      )}

      <Modal
        open={!!applying}
        onClose={() => setApplying(null)}
        title={applying ? `Apply ${SECTION_LABEL[applying]} defaults to every server?` : ''}
        description={
          dirty
            ? 'Save your changes first — this pushes the saved defaults.'
            : "This overwrites what each server has saved for these settings. It can't be undone."
        }
        footer={
          <>
            <Button variant="ghost" onClick={() => setApplying(null)}>
              Cancel
            </Button>
            <Button disabled={dirty} loading={apply.isPending} onClick={() => applying && apply.mutate(applying)}>
              <Send className="h-4 w-4" /> Apply to all servers
            </Button>
          </>
        }
      >
        <span />
      </Modal>
    </div>
  );
}

/* ------------------------------------------------------------- building -- */

function Card({
  section,
  onApply,
  onReset,
  children,
}: {
  section: Section;
  onApply: (s: Section) => void;
  onReset: (s: Section) => void;
  children: ReactNode;
}) {
  return (
    <section>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-medium text-ink-muted">{SECTION_LABEL[section]}</h2>
        <div className="flex gap-1">
          <Button variant="ghost" size="sm" onClick={() => onReset(section)}>
            <RotateCcw className="h-3.5 w-3.5" /> Built-in values
          </Button>
          <Button variant="secondary" size="sm" onClick={() => onApply(section)}>
            <Send className="h-3.5 w-3.5" /> Apply to all servers
          </Button>
        </div>
      </div>
      <GlassCard className="divide-y px-5">{children}</GlassCard>
    </section>
  );
}

function NumInput({ value, onChange, suffix }: { value: number; onChange: (v: string) => void; suffix?: string }) {
  return (
    <div className="flex items-center gap-2">
      <Input className="w-24" inputMode="numeric" value={String(value)} onChange={(e) => onChange(e.target.value)} />
      {suffix && <span className="text-xs text-ink-faint">{suffix}</span>}
    </div>
  );
}
