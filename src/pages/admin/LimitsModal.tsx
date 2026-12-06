import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, extractApiError } from '@/lib/api';
import { useToast } from '@/components/ui/toast';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { cn } from '@/lib/utils';

export type LimitKey = 'levelRewards' | 'roleMenus' | 'rolesPerMenu';
export type LimitInfo = { custom: number | null; default: number; effective: number };
export type GuildLimits = Record<LimitKey, LimitInfo>;

/** Must match CUSTOM_LIMIT_MAX on the API. */
export const LIMIT_META: Record<LimitKey, { label: string; hint: string; min: number; max: number; presets: number[] }> = {
  levelRewards: {
    label: 'Level role rewards',
    hint: 'Rewards the server can add on its Leveling page.',
    min: 0,
    max: 100,
    presets: [5, 10, 25, 50, 100],
  },
  roleMenus: {
    label: 'Role menus',
    hint: 'Self-assign role menus the server can post.',
    min: 0,
    max: 100,
    presets: [3, 5, 10, 25, 50],
  },
  rolesPerMenu: {
    label: 'Roles per menu',
    hint: 'Buttons on one menu. Discord allows at most 25.',
    min: 1,
    max: 25,
    presets: [5, 10, 15, 20, 25],
  },
};

const KEYS = Object.keys(LIMIT_META) as LimitKey[];

interface Props {
  guild: { id: string; name: string; premium: boolean; limits: GuildLimits } | null;
  onClose: () => void;
}

/**
 * Edit a server's custom limits. Each limit is either "Default" (follows the
 * server's Free/Premium plan) or a custom number.
 */
export function LimitsModal({ guild, onClose }: Props) {
  const toast = useToast();
  const qc = useQueryClient();
  // '' = use the default; otherwise the custom number as typed.
  const [values, setValues] = useState<Record<LimitKey, string>>({ levelRewards: '', roleMenus: '', rolesPerMenu: '' });

  useEffect(() => {
    if (!guild) return;
    const next = {} as Record<LimitKey, string>;
    for (const k of KEYS) next[k] = guild.limits[k].custom === null ? '' : String(guild.limits[k].custom);
    setValues(next);
  }, [guild]);

  const save = useMutation({
    mutationFn: (body: Partial<Record<LimitKey, number | null>>) =>
      api.put(`/admin/guilds/${guild!.id}/limits`, body).then((r) => r.data),
    onSuccess: () => {
      toast(`Limits saved for ${guild!.name}.`, 'success');
      void qc.invalidateQueries({ queryKey: ['admin', 'guilds'] });
      onClose();
    },
    onError: (err) => toast(extractApiError(err).message, 'error'),
  });

  const onSave = () => {
    if (!guild) return;
    const body: Partial<Record<LimitKey, number | null>> = {};
    for (const k of KEYS) {
      const raw = values[k].trim();
      const next = raw === '' ? null : Number(raw);
      const meta = LIMIT_META[k];
      if (next !== null && (!Number.isInteger(next) || next < meta.min || next > meta.max)) {
        toast(`${meta.label}: enter a whole number from ${meta.min} to ${meta.max}, or leave it on Default.`, 'error');
        return;
      }
      if (next !== guild.limits[k].custom) body[k] = next;
    }
    if (Object.keys(body).length === 0) {
      onClose();
      return;
    }
    save.mutate(body);
  };

  const anyCustom = KEYS.some((k) => values[k] !== '');

  return (
    <Modal
      open={!!guild}
      onClose={onClose}
      title={guild ? `Limits for ${guild.name}` : ''}
      description={`Leave a limit on Default to follow the server's ${guild?.premium ? 'Premium' : 'Free'} plan.`}
      footer={
        <>
          {anyCustom && (
            <Button
              variant="ghost"
              onClick={() => setValues({ levelRewards: '', roleMenus: '', rolesPerMenu: '' })}
            >
              All to default
            </Button>
          )}
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={save.isPending} onClick={onSave}>
            Save
          </Button>
        </>
      }
    >
      {guild && (
        <div className="divide-y divide-white/[0.06]">
          {KEYS.map((k) => {
            const meta = LIMIT_META[k];
            const value = values[k];
            const isDefault = value === '';
            const set = (v: string) => setValues((prev) => ({ ...prev, [k]: v }));
            return (
              <div key={k} className="py-4 first:pt-0 last:pb-0">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="text-sm font-medium">{meta.label}</div>
                    <div className="mt-0.5 text-xs text-ink-faint">{meta.hint}</div>
                  </div>
                  <Input
                    className="w-24 shrink-0 text-right"
                    inputMode="numeric"
                    placeholder={String(guild.limits[k].default)}
                    value={value}
                    onChange={(e) => set(e.target.value.replace(/[^0-9]/g, ''))}
                    onKeyDown={(e) => e.key === 'Enter' && onSave()}
                    aria-label={meta.label}
                  />
                </div>
                <div className="mt-2.5 flex flex-wrap justify-end gap-1.5">
                  <Chip active={isDefault} onClick={() => set('')}>
                    Default ({guild.limits[k].default})
                  </Chip>
                  {meta.presets.map((n) => (
                    <Chip key={n} active={value === String(n)} onClick={() => set(String(n))}>
                      {n}
                    </Chip>
                  ))}
                </div>
              </div>
            );
          })}
          <p className="pt-4 text-xs text-ink-faint">
            Lowering a limit keeps what the server already has, but they can&apos;t add more until they&apos;re under it.
          </p>
        </div>
      )}
    </Modal>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'rounded-lg border px-2.5 py-1 text-xs tabular-nums transition-colors',
        active ? 'border-white/40 bg-white/10 text-white' : 'text-ink-muted hover:text-ink',
      )}
    >
      {children}
    </button>
  );
}
