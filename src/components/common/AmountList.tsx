import { Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { useGuildRoles } from '@/hooks/useGuild';

export interface RoleAmount {
  id: string;
  amount: number;
}

/** A list of roles, each with a whole-number amount (XP bonus, income, …). */
export function AmountList({
  guildId,
  value,
  onChange,
  unit,
  max,
  defaultAmount,
  limit = 25,
}: {
  guildId: string;
  value: RoleAmount[];
  onChange: (v: RoleAmount[]) => void;
  unit: string;
  max: number;
  defaultAmount: number;
  limit?: number;
}) {
  const { data: roles = [] } = useGuildRoles(guildId);
  const clamp = (v: string) => Math.min(max, Math.max(1, Number(v.replace(/[^0-9]/g, '')) || 1));

  return (
    <div className="space-y-2">
      {value.map((m, i) => (
        <div key={m.id} className="flex items-center gap-2">
          <span className="min-w-0 flex-1 truncate text-sm">@ {roles.find((r) => r.id === m.id)?.name ?? 'deleted role'}</span>
          <Input
            className="w-24 text-center"
            value={m.amount}
            aria-label={`Amount (${unit})`}
            onChange={(e) => onChange(value.map((x, j) => (j === i ? { ...x, amount: clamp(e.target.value) } : x)))}
          />
          <span className="w-12 text-xs text-ink-faint">{unit}</span>
          <Button variant="ghost" size="icon" aria-label="Remove" onClick={() => onChange(value.filter((_, j) => j !== i))}>
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      ))}
      {value.length < limit && (
        <Select
          value=""
          onChange={(id) => id && onChange([...value, { id, amount: defaultAmount }])}
          className="w-full sm:w-60"
          options={[
            { value: '', label: 'Add a role…' },
            ...roles.filter((r) => !value.some((m) => m.id === r.id)).map((r) => ({ value: r.id, label: `@ ${r.name}` })),
          ]}
        />
      )}
    </div>
  );
}
