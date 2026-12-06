import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useParams } from 'react-router-dom';
import { Plus, Save, Settings as SettingsIcon, Trash2, X } from 'lucide-react';
import { PageTransition } from '@/components/common/PageTransition';
import { PageHeader } from '@/components/common/PageHeader';
import { GlassCard } from '@/components/ui/GlassCard';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Field } from '@/components/ui/Field';
import { Toggle } from '@/components/ui/Toggle';
import { ColorInput } from '@/components/ui/ColorInput';
import { Skeleton } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/toast';
import { ChannelPicker, MultiPicker, RolePicker } from '@/components/common/Pickers';
import { PremiumGate, PremiumTag } from '@/components/common/PremiumGate';
import { useConfig, useUpdateConfig, type ConfigPatch, type ServerConfig, type WarnThreshold } from '@/hooks/useFeatures';
import { useCommands } from '@/hooks/useCommands';
import { extractApiError } from '@/lib/api';

const LANGUAGES = [
  { value: 'en', label: 'English' },
  { value: 'es', label: 'Español' },
  { value: 'fr', label: 'Français' },
  { value: 'de', label: 'Deutsch' },
  { value: 'pt', label: 'Português' },
];

type Draft = Omit<ServerConfig, 'premium'>;

function Section({ title, description, tag, children }: { title: string; description: string; tag?: ReactNode; children: ReactNode }) {
  return (
    <section className="grid gap-4 border-b py-8 first:pt-0 last:border-0 lg:grid-cols-[16rem_1fr] lg:gap-10">
      <div>
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          {title} {tag}
        </h2>
        <p className="mt-1 text-sm text-ink-muted">{description}</p>
      </div>
      <GlassCard className="divide-y px-5">{children}</GlassCard>
    </section>
  );
}

const num = (v: string, min: number, max: number) => Math.min(max, Math.max(min, Number(v.replace(/[^0-9]/g, '')) || 0));

const ACTIONS = [
  { value: 'timeout', label: 'Timeout' },
  { value: 'kick', label: 'Kick' },
  { value: 'ban', label: 'Ban' },
];

function WarnThresholds({ value, onChange }: { value: WarnThreshold[]; onChange: (v: WarnThreshold[]) => void }) {
  const update = (i: number, patch: Partial<WarnThreshold>) => onChange(value.map((t, j) => (j === i ? { ...t, ...patch } : t)));
  return (
    <div className="space-y-2">
      {value.length === 0 && <p className="text-sm text-ink-muted">No automatic punishments.</p>}
      {value.map((t, i) => (
        <div key={i} className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-ink-muted">At</span>
          <Input className="w-16 text-center" value={t.count} onChange={(e) => update(i, { count: num(e.target.value, 1, 50) })} />
          <span className="text-sm text-ink-muted">warnings</span>
          <Select value={t.action} onChange={(v) => update(i, { action: v as WarnThreshold['action'] })} options={ACTIONS} className="w-32" />
          {t.action === 'timeout' && (
            <>
              <span className="text-sm text-ink-muted">for</span>
              <Input
                className="w-20 text-center"
                value={t.durationMinutes}
                onChange={(e) => update(i, { durationMinutes: num(e.target.value, 1, 40320) })}
              />
              <span className="text-sm text-ink-muted">min</span>
            </>
          )}
          <Button variant="ghost" size="icon" aria-label="Remove" onClick={() => onChange(value.filter((_, j) => j !== i))}>
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      ))}
      {value.length < 10 && (
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            const next = Math.max(0, ...value.map((t) => t.count)) + 1;
            onChange([...value, { count: Math.min(50, next || 3), action: 'timeout', durationMinutes: 60 }]);
          }}
        >
          <Plus className="h-3.5 w-3.5" /> Add rule
        </Button>
      )}
    </div>
  );
}

function CommandPicker({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const { data } = useCommands();
  const names = (data?.commands ?? []).map((c) => c.name);
  return (
    <div className="space-y-2">
      {value.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {value.map((n) => (
            <span key={n} className="inline-flex items-center gap-1 rounded-md border bg-surface-raised px-2 py-1 font-mono text-xs">
              /{n}
              <button type="button" onClick={() => onChange(value.filter((v) => v !== n))} className="text-ink-faint hover:text-ink" aria-label={`Re-enable /${n}`}>
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}
      <Select
        value=""
        onChange={(n) => n && !value.includes(n) && onChange([...value, n])}
        className="w-full sm:w-60"
        options={[{ value: '', label: 'Disable a command…' }, ...names.filter((n) => !value.includes(n)).map((n) => ({ value: n, label: `/${n}` }))]}
      />
    </div>
  );
}

/** Only the fields that changed, grouped by section — so saving never overwrites other tabs. */
function diff(base: Draft, draft: Draft): ConfigPatch {
  const out: Record<string, Record<string, unknown>> = {};
  for (const section of Object.keys(draft) as (keyof Draft)[]) {
    for (const [k, v] of Object.entries(draft[section])) {
      if (JSON.stringify((base[section] as Record<string, unknown>)[k]) !== JSON.stringify(v)) (out[section] ??= {})[k] = v;
    }
  }
  return out as ConfigPatch;
}

export default function Settings() {
  const { guildId = '' } = useParams();
  const { data, isLoading } = useConfig(guildId);
  const update = useUpdateConfig(guildId);
  const toast = useToast();
  const [draft, setDraft] = useState<Draft | null>(null);

  useEffect(() => {
    if (data) {
      const { premium: _premium, ...rest } = data;
      setDraft(rest);
    }
  }, [data]);

  const changes = useMemo(() => (data && draft ? diff(data, draft) : {}), [data, draft]);
  const dirty = Object.keys(changes).length > 0;

  const set = <S extends keyof Draft>(section: S, patch: Partial<Draft[S]>) =>
    setDraft((d) => (d ? { ...d, [section]: { ...d[section], ...patch } } : d));

  const save = async () => {
    try {
      await update.mutateAsync(changes);
      toast('Settings saved');
    } catch (err) {
      toast(extractApiError(err).message, 'error');
    }
  };

  return (
    <PageTransition>
      <PageHeader
        title="Settings"
        description="Everything that applies to the whole server."
        icon={SettingsIcon}
        actions={
          <Button onClick={save} loading={update.isPending} disabled={!dirty}>
            <Save className="h-4 w-4" /> {dirty ? 'Save changes' : 'Saved'}
          </Button>
        }
      />

      {isLoading || !draft || !data ? (
        <div className="space-y-4">
          <Skeleton className="h-40 rounded-xl" />
          <Skeleton className="h-40 rounded-xl" />
        </div>
      ) : (
        <div>
          <Section title="General" description="Basics for how the bot works here.">
            <Field label="Command prefix" hint="For legacy text commands.">
              <Input
                value={draft.general.prefix}
                maxLength={5}
                onChange={(e) => set('general', { prefix: e.target.value })}
                className="w-24 text-center font-mono"
              />
            </Field>
            <Field label="Language" hint="Language for bot responses.">
              <Select value={draft.general.language} onChange={(v) => set('general', { language: v })} options={LANGUAGES} className="w-48" />
            </Field>
            <Field label="Embed colour" hint="Accent colour on the bot's messages.">
              <ColorInput value={draft.general.embedColor} onChange={(v) => set('general', { embedColor: v })} />
            </Field>
            <Field label="Autorole" hint="Given to every new member.">
              <RolePicker guildId={guildId} value={draft.general.autoRoleId} onChange={(v) => set('general', { autoRoleId: v })} placeholder="Off" />
            </Field>
          </Section>

          <Section title="Moderation" description="How punishments are handled and recorded.">
            <Field label="Mod log channel" hint="Every ban, kick, timeout and warn is posted here.">
              <ChannelPicker guildId={guildId} value={draft.moderation.logChannelId} onChange={(v) => set('moderation', { logChannelId: v })} />
            </Field>
            <Field label="DM members when punished" hint="Tell them what happened and why.">
              <Toggle checked={draft.moderation.dmOnAction} onChange={(v) => set('moderation', { dmOnAction: v })} aria-label="DM members when punished" />
            </Field>
            <Field label="Mute role" hint="Optional role used for mutes.">
              <RolePicker guildId={guildId} value={draft.moderation.muteRoleId} onChange={(v) => set('moderation', { muteRoleId: v })} />
            </Field>
            <Field label="Default timeout" hint="Used by /timeout when no duration is given (minutes).">
              <Input
                className="w-24 text-center"
                value={draft.moderation.defaultTimeoutMinutes}
                onChange={(e) => set('moderation', { defaultTimeoutMinutes: num(e.target.value, 1, 40320) })}
              />
            </Field>
            <Field label="Warnings expire after" hint="Days before a warning stops counting. 0 = never.">
              <Input
                className="w-24 text-center"
                value={draft.moderation.warnExpiryDays}
                onChange={(e) => set('moderation', { warnExpiryDays: num(e.target.value, 0, 365) })}
              />
            </Field>
            <Field label="Protected roles" hint="Members with these roles can't be warned, timed out, kicked or banned by the bot." stacked>
              <MultiPicker
                guildId={guildId}
                kind="role"
                value={draft.moderation.protectedRoleIds}
                onChange={(v) => set('moderation', { protectedRoleIds: v })}
                addLabel="Add a role…"
              />
            </Field>
            <Field label="Auto-punish on warnings" hint="Applied automatically when a member reaches this many active warnings." stacked>
              <WarnThresholds value={draft.moderation.warnThresholds} onChange={(v) => set('moderation', { warnThresholds: v })} />
            </Field>
          </Section>

          <Section title="Members & joins" description="Extra roles and checks for people joining.">
            <Field label="Extra autoroles" hint="Given to every new member, on top of the autorole above." stacked>
              <MultiPicker
                guildId={guildId}
                kind="role"
                value={draft.members.extraAutoRoleIds}
                onChange={(v) => set('members', { extraAutoRoleIds: v.slice(0, 10) })}
                addLabel="Add a role…"
              />
            </Field>
            <Field label="Bot role" hint="Given to bots when they're added.">
              <RolePicker guildId={guildId} value={draft.members.botAutoRoleId} onChange={(v) => set('members', { botAutoRoleId: v })} placeholder="Off" />
            </Field>
            <Field label="Minimum account age" hint="Days old an account must be. 0 = off.">
              <Input
                className="w-24 text-center"
                value={draft.members.minAccountAgeDays}
                onChange={(e) => set('members', { minAccountAgeDays: num(e.target.value, 0, 365) })}
              />
            </Field>
            <Field label="Too-new accounts" hint="Kick them, or just post a note in the mod log.">
              <Select
                value={draft.members.accountAgeAction}
                onChange={(v) => set('members', { accountAgeAction: v as 'kick' | 'log' })}
                options={[
                  { value: 'log', label: 'Log only' },
                  { value: 'kick', label: 'Kick' },
                ]}
                className="w-40"
              />
            </Field>
          </Section>

          <Section title="Commands" description="Control how and where slash commands can be used.">
            <Field label="Private replies" hint="Only the person who ran a command sees the bot's reply.">
              <Toggle
                checked={draft.commands.ephemeralReplies}
                onChange={(v) => set('commands', { ephemeralReplies: v })}
                aria-label="Private replies"
              />
            </Field>
            <Field label="Command cooldown" hint="Seconds between commands per member. Managers skip it. 0 = off.">
              <Input
                className="w-24 text-center"
                value={draft.commands.cooldownSeconds}
                onChange={(e) => set('commands', { cooldownSeconds: num(e.target.value, 0, 300) })}
              />
            </Field>
            <Field label="Blocked channels" hint="Commands can't be used here (managers can still use them)." stacked>
              <MultiPicker
                guildId={guildId}
                kind="channel"
                value={draft.commands.blockedChannelIds}
                onChange={(v) => set('commands', { blockedChannelIds: v })}
                addLabel="Add a channel…"
              />
            </Field>
            <Field label="Disabled commands" hint="Turned off for everyone except administrators." stacked>
              <CommandPicker value={draft.commands.disabled} onChange={(v) => set('commands', { disabled: v })} />
            </Field>
          </Section>

          <Section
            title="Server logs"
            description="Pick where the bot reports what happens in your server. Leave a channel off to skip that log."
          >
            <Field label="Message log" hint="Deleted and edited messages.">
              <ChannelPicker guildId={guildId} value={draft.logging.messageLogChannelId} onChange={(v) => set('logging', { messageLogChannelId: v })} />
            </Field>
            <Field label="Member log" hint="Role changes, nicknames, bans and unbans.">
              <ChannelPicker guildId={guildId} value={draft.logging.memberLogChannelId} onChange={(v) => set('logging', { memberLogChannelId: v })} />
            </Field>
            <Field label="Join & leave log" hint="Who joined or left, with account age.">
              <ChannelPicker guildId={guildId} value={draft.logging.joinLeaveChannelId} onChange={(v) => set('logging', { joinLeaveChannelId: v })} />
            </Field>
          </Section>

          <Section
            title="Bot branding"
            description="Make Nexus look like your own bot in this server."
            tag={<PremiumTag />}
          >
            <PremiumGate premium={data.premium} note="Custom branding needs Premium">
              <div className="divide-y">
                <Field label="Bot nickname" hint="Shown instead of “Nexus Service”. Permanent.">
                  <Input
                    value={draft.branding.nickname ?? ''}
                    maxLength={32}
                    placeholder="Nexus Service"
                    onChange={(e) => set('branding', { nickname: e.target.value || null })}
                    className="w-full sm:w-60"
                  />
                </Field>
                <Field label="Embed footer" hint="Shown under the bot's messages, logs and level-ups.">
                  <Input
                    value={draft.branding.footerText ?? ''}
                    maxLength={100}
                    placeholder="Powered by your server"
                    onChange={(e) => set('branding', { footerText: e.target.value || null })}
                    className="w-full sm:w-60"
                  />
                </Field>
              </div>
            </PremiumGate>
          </Section>
        </div>
      )}
    </PageTransition>
  );
}
