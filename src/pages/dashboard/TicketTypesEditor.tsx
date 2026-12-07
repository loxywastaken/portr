import { useState } from 'react';
import { ArrowDown, ArrowUp, ChevronDown, Plus, Trash2 } from 'lucide-react';
import { GlassCard } from '@/components/ui/GlassCard';
import { Select } from '@/components/ui/Select';
import { Input, Textarea } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import type { TicketButtonStyle, TicketType } from '@/hooks/useTickets';
import { cn } from '@/lib/utils';

interface Option {
  value: string;
  label: string;
}

type Preset = Omit<TicketType, 'id' | 'supportRoleId' | 'categoryId'>;

/** Ready-made ticket kinds staff can add with one click. */
const PRESETS: Preset[] = [
  { label: 'Support', emoji: '🛠️', description: 'General help with the server.', style: 'primary', namePrefix: 'support', welcomeMessage: '' },
  { label: 'Bug report', emoji: '🐛', description: 'Something is broken? Tell us what happened.', style: 'secondary', namePrefix: 'bug', welcomeMessage: 'Thanks for the report! Please describe the bug, what you expected, and steps to reproduce it. Screenshots help a lot.' },
  { label: 'Report a member', emoji: '🚨', description: 'Report rule-breaking behaviour.', style: 'danger', namePrefix: 'report', welcomeMessage: 'Please share who you are reporting, what happened, and any screenshots or message links as proof.' },
  { label: 'Question', emoji: '💬', description: 'Ask the staff team anything.', style: 'secondary', namePrefix: 'question', welcomeMessage: '' },
  { label: 'Appeal', emoji: '⚖️', description: 'Appeal a warning, mute or other punishment.', style: 'secondary', namePrefix: 'appeal', welcomeMessage: 'Tell us which punishment you are appealing and why it should be reconsidered.' },
  { label: 'Partnership', emoji: '🤝', description: 'Partner with our community.', style: 'success', namePrefix: 'partner', welcomeMessage: 'Share your server link, member count and what kind of partnership you have in mind.' },
  { label: 'Purchase help', emoji: '💳', description: 'Questions about a purchase or perks.', style: 'success', namePrefix: 'purchase', welcomeMessage: '' },
];

const STYLE_OPTS: Array<{ value: TicketButtonStyle; label: string }> = [
  { value: 'primary', label: 'Blurple' },
  { value: 'secondary', label: 'Grey' },
  { value: 'success', label: 'Green' },
  { value: 'danger', label: 'Red' },
];

const STYLE_SWATCH: Record<TicketButtonStyle, string> = {
  primary: 'bg-[#5865F2] text-white',
  secondary: 'bg-[#4E5058] text-white',
  success: 'bg-[#248046] text-white',
  danger: 'bg-[#DA373C] text-white',
};

function makeId(label: string, taken: Set<string>): string {
  const base = label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 20) || 'type';
  let id = base;
  let n = 2;
  while (taken.has(id)) id = `${base}${n++}`;
  return id;
}

export function TicketTypesEditor({
  types,
  onChange,
  max,
  roleOpts,
  categoryOpts,
}: {
  types: TicketType[];
  onChange: (types: TicketType[]) => void;
  max: number;
  roleOpts: Option[];
  categoryOpts: Option[];
}) {
  const [open, setOpen] = useState<string | null>(null);
  const taken = new Set(types.map((t) => t.id));
  const full = types.length >= max;

  const add = (p: Preset) => {
    if (full) return;
    const id = makeId(p.label, taken);
    onChange([...types, { ...p, id, supportRoleId: null, categoryId: null }]);
    setOpen(id);
  };
  const update = (id: string, patch: Partial<TicketType>) =>
    onChange(types.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  const remove = (id: string) => onChange(types.filter((t) => t.id !== id));
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= types.length) return;
    const next = [...types];
    [next[i], next[j]] = [next[j]!, next[i]!];
    onChange(next);
  };

  const unusedPresets = PRESETS.filter((p) => !types.some((t) => t.label.toLowerCase() === p.label.toLowerCase()));

  return (
    <GlassCard className="p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">Ticket types</h2>
          <p className="mt-0.5 text-xs text-ink-faint">
            Each type becomes its own button on the panel — e.g. Support, Bug report, Report a member. Members can have one
            open ticket per type. Leave empty for a single “Open a ticket” button.
          </p>
        </div>
        <Badge>
          {types.length}/{max}
        </Badge>
      </div>

      {/* Live button preview */}
      {types.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-2 rounded-xl border border-white/10 bg-black/20 p-3">
          {types.map((t) => (
            <span key={t.id} className={cn('inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium', STYLE_SWATCH[t.style])}>
              {t.emoji && <span>{t.emoji}</span>}
              {t.label || 'Untitled'}
            </span>
          ))}
        </div>
      )}

      <div className="mt-4 grid gap-2">
        {types.map((t, i) => {
          const expanded = open === t.id;
          return (
            <div key={t.id} className="rounded-xl border border-white/10 bg-white/[0.02]">
              <div className="flex items-center gap-2 px-3 py-2">
                <button
                  type="button"
                  onClick={() => setOpen(expanded ? null : t.id)}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                >
                  <ChevronDown className={cn('h-4 w-4 shrink-0 text-ink-faint transition-transform', expanded && 'rotate-180')} />
                  <span className="w-6 shrink-0 text-center">{t.emoji || '🎫'}</span>
                  <span className="truncate text-sm font-medium">{t.label || 'Untitled'}</span>
                  <span className="hidden truncate font-mono text-xs text-ink-faint sm:inline">#{t.namePrefix || 'ticket'}-1</span>
                </button>
                <div className="flex shrink-0 items-center gap-1">
                  <IconBtn label="Move up" disabled={i === 0} onClick={() => move(i, -1)}>
                    <ArrowUp className="h-3.5 w-3.5" />
                  </IconBtn>
                  <IconBtn label="Move down" disabled={i === types.length - 1} onClick={() => move(i, 1)}>
                    <ArrowDown className="h-3.5 w-3.5" />
                  </IconBtn>
                  <IconBtn label="Remove type" danger onClick={() => remove(t.id)}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </IconBtn>
                </div>
              </div>

              {expanded && (
                <div className="grid gap-3 border-t border-white/10 p-3 sm:grid-cols-2">
                  <Labeled label="Button label">
                    <div className="flex gap-2">
                      <Input value={t.emoji} maxLength={64} onChange={(e) => update(t.id, { emoji: e.target.value })} className="w-16 text-center" placeholder="🎫" aria-label="Emoji" />
                      <Input value={t.label} maxLength={80} onChange={(e) => update(t.id, { label: e.target.value })} className="flex-1" placeholder="Support" />
                    </div>
                  </Labeled>
                  <Labeled label="Button colour">
                    <Select value={t.style} onChange={(v) => update(t.id, { style: v as TicketButtonStyle })} options={STYLE_OPTS} />
                  </Labeled>
                  <Labeled label="Panel description" hint="Listed under the panel text. Optional.">
                    <Input value={t.description} maxLength={200} onChange={(e) => update(t.id, { description: e.target.value })} placeholder="General help with the server." />
                  </Labeled>
                  <Labeled label="Channel name" hint={`Tickets are named #${t.namePrefix || 'ticket'}-12`}>
                    <Input
                      value={t.namePrefix}
                      maxLength={20}
                      onChange={(e) => update(t.id, { namePrefix: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') })}
                      placeholder="ticket"
                    />
                  </Labeled>
                  <Labeled label="Extra staff role" hint="Also gets access, on top of the main support role.">
                    <Select value={t.supportRoleId ?? ''} onChange={(v) => update(t.id, { supportRoleId: v || null })} options={roleOpts} />
                  </Labeled>
                  <Labeled label="Category" hint="Overrides the main ticket category.">
                    <Select value={t.categoryId ?? ''} onChange={(v) => update(t.id, { categoryId: v || null })} options={categoryOpts} />
                  </Labeled>
                  <div className="sm:col-span-2">
                    <Labeled label="Welcome message" hint="Leave blank to use the main welcome message.">
                      <Textarea value={t.welcomeMessage} maxLength={1000} onChange={(e) => update(t.id, { welcomeMessage: e.target.value })} className="min-h-[72px]" />
                    </Labeled>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="mt-4">
        <div className="text-xs font-medium text-ink-muted">{full ? `You've reached the limit of ${max} types.` : 'Add a type'}</div>
        <div className="mt-2 flex flex-wrap gap-2">
          {unusedPresets.map((p) => (
            <button
              key={p.label}
              type="button"
              disabled={full}
              onClick={() => add(p)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-xs text-ink-muted transition hover:border-white/20 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
            >
              <span>{p.emoji}</span> {p.label}
            </button>
          ))}
          <button
            type="button"
            disabled={full}
            onClick={() => add({ label: 'New type', emoji: '🎫', description: '', style: 'primary', namePrefix: 'ticket', welcomeMessage: '' })}
            className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-white/20 px-2.5 py-1.5 text-xs text-ink-muted transition hover:border-white/40 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Plus className="h-3.5 w-3.5" /> Custom
          </button>
        </div>
      </div>
    </GlassCard>
  );
}

function Labeled({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-xs font-medium text-ink-muted">{label}</span>
      <div className="mt-1">{children}</div>
      {hint && <span className="mt-1 block text-[11px] text-ink-faint">{hint}</span>}
    </label>
  );
}

function IconBtn({
  label,
  onClick,
  disabled,
  danger,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'grid h-7 w-7 place-items-center rounded-lg bg-white/[0.05] text-ink-muted transition hover:bg-white/[0.1] hover:text-ink disabled:opacity-30',
        danger && 'hover:bg-red-500/15 hover:text-red-300',
      )}
    >
      {children}
    </button>
  );
}
