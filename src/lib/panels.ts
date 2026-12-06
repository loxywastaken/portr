/**
 * Info panels — rules, staff rules, role information and server information.
 *
 * Everything in this file is plain, dependency-free TypeScript so the bot can
 * import (or copy) it as-is: the generator builds a panel from a few answers
 * plus the guild's roles, and `buildMessages` turns a panel into Discord
 * message payloads that respect every embed limit.
 */

export type PanelKind = 'rules' | 'staff-rules' | 'roles' | 'server-info';
export type PanelLayout = 'single' | 'sections';
export type ServerNiche = 'community' | 'gaming' | 'development' | 'creator' | 'business';
export type PanelTone = 'professional' | 'friendly' | 'strict';

export interface PanelItem {
  id: string;
  /** Role this entry describes — rendered as a clickable role mention. */
  roleId: string | null;
  /** Shown as the column heading for inline items, or bolded when there is no role. */
  label: string;
  /** One line per sub-bullet. */
  text: string;
  /** Inline items are laid out in columns (up to three per row). */
  inline: boolean;
}

export interface PanelSection {
  id: string;
  emoji: string;
  heading: string;
  /** Rendered as a block quote under the heading (e.g. "Studio Roles"). */
  subheading: string;
  /** Free markdown. Supports role (<@&id>) and channel (<#id>) mentions. */
  body: string;
  items: PanelItem[];
  /** Small print at the end of the section. */
  note: string;
}

export interface InfoPanel {
  kind: PanelKind;
  title: string;
  description: string;
  color: string;
  thumbnailUrl: string;
  imageUrl: string;
  footer: string;
  /** single = one flowing embed (rules), sections = one embed per section (role info). */
  layout: PanelLayout;
  numbered: boolean;
  sections: PanelSection[];
}

export interface GuildRoleLike {
  id: string;
  name: string;
  color?: string;
  position?: number;
}

export interface GeneratorInput {
  kind: PanelKind;
  serverName: string;
  tagline: string;
  niche: ServerNiche;
  tone: PanelTone;
  roles: GuildRoleLike[];
  iconUrl?: string;
  /** Optional channels the generated text links to. */
  rulesChannelId?: string | null;
  rolesChannelId?: string | null;
  supportChannelId?: string | null;
  /** Extra rules, one per line — added as their own section. */
  customRules?: string;
  /** Links for the server-info panel, one per line: `Label | https://…` or just a URL. */
  links?: string;
}

// ── Discord embed payloads ────────────────────────────────────────────────

export interface EmbedField {
  name: string;
  value: string;
  inline?: boolean;
}

export interface Embed {
  title?: string;
  description?: string;
  color?: number;
  thumbnail?: { url: string };
  image?: { url: string };
  footer?: { text: string };
  fields?: EmbedField[];
}

export interface PanelMessage {
  embeds: Embed[];
  /** Mentions inside embeds never ping, but we still lock this down explicitly. */
  allowed_mentions: { parse: [] };
}

export const LIMITS = {
  title: 256,
  description: 4096,
  fieldName: 256,
  fieldValue: 1024,
  fields: 25,
  footer: 2048,
  embedsPerMessage: 10,
  charsPerMessage: 6000,
} as const;

export const PANEL_KINDS: { kind: PanelKind; label: string; blurb: string }[] = [
  { kind: 'rules', label: 'Server Rules', blurb: 'Clean, numbered rules for every member.' },
  { kind: 'staff-rules', label: 'Staff Rules', blurb: 'Conduct and procedures for your team.' },
  {
    kind: 'roles',
    label: 'Role Information',
    blurb: 'Every role, what it means and how to get it.',
  },
  {
    kind: 'server-info',
    label: 'Server Information',
    blurb: 'About the server, getting started and links.',
  },
];

let counter = 0;
export function uid(): string {
  counter += 1;
  return `${Date.now().toString(36)}${counter.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export function emptyItem(partial: Partial<PanelItem> = {}): PanelItem {
  return { id: uid(), roleId: null, label: '', text: '', inline: false, ...partial };
}

export function emptySection(partial: Partial<PanelSection> = {}): PanelSection {
  return {
    id: uid(),
    emoji: '',
    heading: 'New section',
    subheading: '',
    body: '',
    items: [],
    note: '',
    ...partial,
  };
}

export function emptyPanel(kind: PanelKind): InfoPanel {
  return {
    kind,
    title: PANEL_KINDS.find((k) => k.kind === kind)?.label ?? 'Panel',
    description: '',
    color: '#2b2d31',
    thumbnailUrl: '',
    imageUrl: '',
    footer: '',
    layout: kind === 'roles' ? 'sections' : 'single',
    numbered: kind === 'rules' || kind === 'staff-rules',
    sections: [],
  };
}

// ── Building messages ─────────────────────────────────────────────────────

function clip(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`;
}

function hexToInt(hex: string): number | undefined {
  const clean = hex.replace('#', '');
  if (!/^[0-9a-f]{6}$/i.test(clean)) return undefined;
  return parseInt(clean, 16);
}

function sectionHeading(panel: InfoPanel, section: PanelSection, index: number): string {
  const num = panel.numbered ? `${index + 1}. ` : '';
  const emoji = section.emoji ? `${section.emoji} ` : '';
  return `${emoji}${num}${section.heading}`.trim();
}

/**
 * A role/label entry. A single line of text sits on the same line
 * (`- @Role — text`); several lines become sub-bullets. Columns always use
 * sub-bullets so they line up.
 */
function itemLines(item: PanelItem): string {
  const head = item.roleId ? `<@&${item.roleId}>` : `**${item.label || 'Untitled'}**`;
  const lines = item.text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (!item.inline && lines.length <= 1) return lines.length ? `- ${head} — ${lines[0]}` : `- ${head}`;
  return [`- ${head}`, ...lines.map((l) => `  - ${l}`)].join('\n');
}

/** Markdown for one section, excluding inline items (those become fields). */
function sectionText(
  panel: InfoPanel,
  section: PanelSection,
  index: number,
  headingStyle: 'bold' | 'h2',
): string {
  const heading = sectionHeading(panel, section, index);
  const parts: string[] = [];
  if (heading) parts.push(headingStyle === 'h2' ? `## __${heading}__` : `### ${heading}`);
  if (section.subheading.trim()) parts.push(`> ${section.subheading.trim()}`);
  if (section.body.trim()) parts.push(section.body.trim());
  const listed = section.items.filter((i) => !i.inline || headingStyle === 'bold');
  if (listed.length) parts.push(listed.map(itemLines).join('\n'));
  // In card layout the note is a field after the columns instead.
  if (headingStyle === 'bold' && section.note.trim()) parts.push(`-# ${section.note.trim()}`);
  return parts.join('\n\n');
}

function embedSize(e: Embed): number {
  let n = (e.title?.length ?? 0) + (e.description?.length ?? 0) + (e.footer?.text.length ?? 0);
  for (const f of e.fields ?? []) n += f.name.length + f.value.length;
  return n;
}

/** Splits long text on blank lines (then single lines) so each chunk fits. */
function chunkText(text: string, max: number): string[] {
  const blocks = text.split('\n\n');
  const chunks: string[] = [];
  let current = '';
  const push = (piece: string) => {
    const joined = current ? `${current}\n\n${piece}` : piece;
    if (joined.length <= max) {
      current = joined;
      return;
    }
    if (current) chunks.push(current);
    if (piece.length <= max) {
      current = piece;
      return;
    }
    current = '';
    for (const line of piece.split('\n')) {
      const next = current ? `${current}\n${line}` : line;
      if (next.length <= max) current = next;
      else {
        if (current) chunks.push(current);
        current = clip(line, max);
      }
    }
  };
  blocks.forEach(push);
  if (current) chunks.push(current);
  return chunks;
}

/** Turns a panel into Discord messages (≤10 embeds and ≤6000 characters each). */
export function buildMessages(panel: InfoPanel): PanelMessage[] {
  const color = hexToInt(panel.color);
  const embeds: Embed[] = [];

  if (panel.layout === 'single') {
    const body = [
      panel.description.trim(),
      ...panel.sections.map((s, i) => sectionText(panel, s, i, 'bold')),
    ]
      .filter(Boolean)
      .join('\n\n');
    const chunks = chunkText(body || '​', LIMITS.description - 96);
    chunks.forEach((chunk, i) => {
      const e: Embed = { description: chunk, color };
      if (i === 0) {
        if (panel.title.trim()) e.title = clip(panel.title.trim(), LIMITS.title);
        if (panel.thumbnailUrl) e.thumbnail = { url: panel.thumbnailUrl };
      }
      embeds.push(e);
    });
  } else {
    const header: Embed = { color };
    if (panel.title.trim()) header.title = clip(panel.title.trim(), LIMITS.title);
    if (panel.description.trim())
      header.description = clip(`>>> ${panel.description.trim()}`, LIMITS.description);
    if (panel.thumbnailUrl) header.thumbnail = { url: panel.thumbnailUrl };
    if (header.title || header.description) embeds.push(header);

    panel.sections.forEach((section, index) => {
      const text = sectionText(panel, section, index, 'h2');
      const inline = section.items.filter((i) => i.inline);
      const fields: EmbedField[] = inline.map((item) => ({
        name: clip(item.label || '​', LIMITS.fieldName),
        value: clip(itemLines(item), LIMITS.fieldValue),
        inline: true,
      }));
      if (section.note.trim()) {
        fields.push({ name: '​', value: clip(`-# ${section.note.trim()}`, LIMITS.fieldValue) });
      }
      const chunks = chunkText(text || '​', LIMITS.description - 96);
      chunks.forEach((chunk, i) => {
        const e: Embed = { description: chunk, color };
        embeds.push(e);
        if (i === chunks.length - 1 && fields.length) {
          // Discord caps an embed at 25 fields; spill the rest into follow-ups.
          e.fields = fields.slice(0, LIMITS.fields);
          for (let f = LIMITS.fields; f < fields.length; f += LIMITS.fields) {
            embeds.push({ color, fields: fields.slice(f, f + LIMITS.fields) });
          }
        }
      });
    });
  }

  const last = embeds[embeds.length - 1];
  if (last) {
    if (panel.imageUrl) last.image = { url: panel.imageUrl };
    if (panel.footer.trim()) last.footer = { text: clip(panel.footer.trim(), LIMITS.footer) };
  }

  // Pack embeds into as few messages as the limits allow.
  const messages: PanelMessage[] = [];
  let batch: Embed[] = [];
  let size = 0;
  for (const e of embeds) {
    const s = embedSize(e);
    if (
      batch.length &&
      (batch.length >= LIMITS.embedsPerMessage || size + s > LIMITS.charsPerMessage)
    ) {
      messages.push({ embeds: batch, allowed_mentions: { parse: [] } });
      batch = [];
      size = 0;
    }
    batch.push(e);
    size += s;
  }
  if (batch.length) messages.push({ embeds: batch, allowed_mentions: { parse: [] } });
  return messages;
}

/** Role ids referenced anywhere in the panel. */
export function referencedRoleIds(panel: InfoPanel): string[] {
  const ids = new Set<string>();
  const scan = (s: string) => {
    for (const m of s.matchAll(/<@&(\d+)>/g)) ids.add(m[1]!);
  };
  scan(panel.description);
  for (const s of panel.sections) {
    scan(s.body);
    for (const i of s.items) if (i.roleId) ids.add(i.roleId);
  }
  return [...ids];
}

// ── Generator ─────────────────────────────────────────────────────────────
//
// Builds a ready-to-post panel from a few answers and the server's real roles.
// The goal is text a server owner would actually post: short, specific lines,
// consistent formatting, no placeholders, and links to real channels when given.

interface RuleBlock {
  emoji: string;
  heading: string;
  /** One short line shown as small grey text under the heading. */
  intro: string;
  lines: string[];
}

const ch = (id?: string | null) => (id ? `<#${id}>` : null);

const TONE_INTRO: Record<PanelTone, (name: string) => string> = {
  professional: (n) => `Welcome to **${n}**. By taking part here, you agree to the rules below.`,
  friendly: (n) => `Welcome to **${n}**! Give these a quick read so everyone has a good time. 💜`,
  strict: (n) => `These rules apply to everyone in **${n}**, with no exceptions. Not knowing a rule is not an excuse.`,
};

const TONE_FOOTER: Record<PanelTone, string> = {
  professional: 'Staff may act on behaviour not listed here. Staff decisions are final.',
  friendly: 'Not sure if something is okay? Just ask a staff member!',
  strict: 'Breaking a rule can lead to a warning, timeout, kick or ban. Staff decisions are final.',
};

const CORE_RULES: RuleBlock[] = [
  {
    emoji: '🤝',
    heading: 'Be Respectful',
    intro: 'Treat everyone the way you want to be treated.',
    lines: [
      'No harassment, hate speech, slurs or discrimination.',
      'Disagree with ideas, not people — keep debates civil.',
      'Don’t start or join drama, call-outs or pile-ons.',
    ],
  },
  {
    emoji: '🛡️',
    heading: 'Keep It Safe',
    intro: 'Every channel should be fine for every member.',
    lines: [
      'No NSFW, gore or shock content — including names, avatars and statuses.',
      'Nothing that promotes self-harm, violence or illegal activity.',
      'Use spoiler tags for sensitive topics.',
    ],
  },
  {
    emoji: '📢',
    heading: 'No Spam or Advertising',
    intro: 'Keep chats readable and on-topic.',
    lines: [
      'No spam, flooding, walls of emoji or excessive caps.',
      'Self-promotion only in the channels made for it.',
      'Don’t DM members to advertise anything.',
    ],
  },
  {
    emoji: '🔒',
    heading: 'Protect Your Privacy',
    intro: 'Stay safe, and keep others safe.',
    lines: [
      'Never share personal information — yours or anyone else’s.',
      'No doxxing, IP grabbers, phishing links or malicious files.',
      'Report anything suspicious to staff straight away.',
    ],
  },
];

const NICHE_RULES: Record<ServerNiche, RuleBlock[]> = {
  community: [
    {
      emoji: '💬',
      heading: 'Use the Right Channels',
      intro: 'Every channel has a purpose.',
      lines: [
        'Keep conversations in the channel they belong to.',
        'No mic spam, soundboards or ear-rape in voice.',
        'Keep public channels in English unless a channel says otherwise.',
      ],
    },
  ],
  gaming: [
    {
      emoji: '🎮',
      heading: 'Play Fair',
      intro: 'Compete hard, but keep it clean.',
      lines: [
        'No cheats, exploits or sharing hacked clients.',
        'No selling accounts, boosting or real-money trading.',
        'No griefing, rage-baiting or throwing in LFG games.',
      ],
    },
  ],
  development: [
    {
      emoji: '🚀',
      heading: 'Sharing Your Work',
      intro: 'Show off what you build — in the right place.',
      lines: [
        'Only post development content: games, builds, scripts, UI, art, etc.',
        'Never repost someone else’s work as your own; always credit collaborators.',
        'No low-effort or repeated posts.',
      ],
    },
    {
      emoji: '💼',
      heading: 'Commissions & Deals',
      intro: 'We connect people — we are not a middleman.',
      lines: [
        'All deals are at your own risk; verify people before paying or starting work.',
        'No scams, chargebacks or misleading offers.',
        'Agree on scope and payment in writing for anything big.',
      ],
    },
    {
      emoji: '🧠',
      heading: 'Development Integrity',
      intro: 'Build things you can be proud of.',
      lines: [
        'No leaked, stolen or malicious assets and scripts.',
        'No backdoors, viruses or exploit distribution.',
        'Respect licences and intellectual property.',
      ],
    },
  ],
  creator: [
    {
      emoji: '🎥',
      heading: 'Self-Promotion',
      intro: 'We love your content — post it in the right place.',
      lines: [
        'Share your content only in the promotion channels.',
        'No sub-for-sub, follow-for-follow or view botting.',
        'Collab requests go in the collab channel, not DMs.',
      ],
    },
    {
      emoji: '✨',
      heading: 'Support Each Other',
      intro: 'Help everyone grow.',
      lines: ['No leaking unreleased content.', 'Credit creators when you share their work.', 'Keep feedback constructive.'],
    },
  ],
  business: [
    {
      emoji: '💼',
      heading: 'Deals & Transactions',
      intro: 'Do business safely and openly.',
      lines: [
        'All deals are at your own risk — verify before paying.',
        'No scams, pyramid schemes or “get rich quick” offers.',
        'Put anything significant in writing.',
      ],
    },
    {
      emoji: '🧾',
      heading: 'Confidentiality',
      intro: 'Respect what is shared in trust.',
      lines: ['Don’t leak private conversations or deals.', 'Never share client or company data publicly.'],
    },
  ],
};

const TOS_RULE: RuleBlock = {
  emoji: '⚖️',
  heading: 'Discord’s Rules',
  intro: 'Discord’s rules apply here too.',
  lines: [
    'Follow the [Terms of Service](https://discord.com/terms) and [Community Guidelines](https://discord.com/guidelines).',
    'You must meet Discord’s minimum age requirement.',
  ],
};

function enforcementRule(input: GeneratorInput): RuleBlock {
  const support = ch(input.supportChannelId);
  return {
    emoji: '🚨',
    heading: 'Reports & Enforcement',
    intro: 'Help us keep the server a good place.',
    lines: [
      support ? `Report problems in ${support} — don’t argue it out in chat.` : 'Report problems to staff — don’t argue it out in chat.',
      'Punishments usually go: warning → timeout → kick → ban.',
      'Serious offences can skip straight to a ban.',
    ],
  };
}

const STAFF_RULES: RuleBlock[] = [
  {
    emoji: '🛡️',
    heading: 'Lead by Example',
    intro: 'As staff, you represent the server at all times.',
    lines: [
      'Follow every server rule — members will copy what you do.',
      'Stay calm and polite, even when members aren’t.',
      'Never use your role to win arguments or settle personal disputes.',
    ],
  },
  {
    emoji: '⚖️',
    heading: 'Moderating Fairly',
    intro: 'Be consistent, fair and transparent.',
    lines: [
      'Check what actually happened before you act.',
      'Follow the ladder: warning → timeout → kick → ban.',
      'Always give a clear reason, and keep evidence for anything serious.',
      'Unsure? Ask a senior staff member before acting.',
    ],
  },
  {
    emoji: '🎫',
    heading: 'Tickets & Support',
    intro: 'Members come first.',
    lines: [
      'Claim a ticket before working on it, and close it when it’s resolved.',
      'Reply in a reasonable time — never leave a member waiting with no answer.',
      'Hand off any ticket that involves you personally.',
    ],
  },
  {
    emoji: '🔐',
    heading: 'Confidentiality',
    intro: 'What’s said in staff channels stays there.',
    lines: [
      'Never leak staff discussions, logs, reports or ticket contents.',
      'Keep member information private.',
      'Turn on 2FA and keep your account secure.',
    ],
  },
  {
    emoji: '📈',
    heading: 'Activity & Teamwork',
    intro: 'A strong team keeps the server running.',
    lines: [
      'Stay reasonably active, and post a notice if you’ll be away.',
      'Respect decisions from senior staff.',
      'Raise disagreements privately, never in public channels.',
    ],
  },
  {
    emoji: '🚫',
    heading: 'Abuse of Power',
    intro: 'Permissions are a responsibility, not a reward.',
    lines: [
      'Abusing permissions means immediate removal from the team.',
      'Don’t mass-ping, or change channels or roles, without approval.',
      'Never give out roles or permissions you weren’t told to.',
    ],
  },
];

/** "one rule per line" text → a rule block (or null when empty). */
function customBlock(text: string | undefined, heading: string): RuleBlock | null {
  const lines = (text ?? '')
    .split('\n')
    .map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim())
    .filter(Boolean)
    .map((l) => (/[.!?)]$/.test(l) ? l : `${l}.`))
    .map((l) => l.charAt(0).toUpperCase() + l.slice(1));
  return lines.length ? { emoji: '📌', heading, intro: '', lines } : null;
}

function ruleBody(b: RuleBlock): string {
  return [b.intro ? `-# ${b.intro}` : '', b.lines.map((l) => `- ${l}`).join('\n')].filter(Boolean).join('\n');
}

function rulesPanel(input: GeneratorInput, blocks: RuleBlock[], kind: PanelKind): InfoPanel {
  const panel = emptyPanel(kind);
  panel.title = kind === 'staff-rules' ? `🛡️ ${input.serverName} · Staff Guidelines` : `📜 ${input.serverName} · Server Rules`;
  const lead =
    kind === 'staff-rules'
      ? `These guidelines apply to everyone on the **${input.serverName}** staff team. Breaking them can lead to demotion.`
      : TONE_INTRO[input.tone](input.serverName);
  panel.description = [input.tagline.trim() ? `*${input.tagline.trim()}*` : '', lead].filter(Boolean).join('\n\n');
  panel.thumbnailUrl = input.iconUrl ?? '';
  panel.footer = kind === 'staff-rules' ? 'Questions about these guidelines? Ask a senior staff member.' : TONE_FOOTER[input.tone];
  panel.color = kind === 'staff-rules' ? '#ed4245' : '#5865f2';
  panel.sections = blocks.map((b) => emptySection({ emoji: b.emoji, heading: b.heading, body: ruleBody(b) }));
  return panel;
}

// ── Role information ──────────────────────────────────────────────────────

type RoleCategory =
  | 'owner'
  | 'admin'
  | 'staff'
  | 'trial'
  | 'bots'
  | 'booster'
  | 'studio'
  | 'developer'
  | 'verified'
  | 'creator'
  | 'followers'
  | 'money'
  | 'level'
  | 'pings'
  | 'other';

const CATEGORY_TESTS: [RoleCategory, RegExp][] = [
  ['owner', /\b(owner|founder|co-?founder|ceo)s?\b/i],
  ['bots', /\bbots?\b/i],
  ['booster', /\b(boost(er)?s?|nitro)\b/i],
  ['trial', /\b(trial|jr|junior)\b.*\b(mod|moderator|staff|helper|support)s?\b|^trial\b/i],
  [
    'admin',
    /\b(admin|administrator|management|executive|director)s?\b|\b(head|lead|sr|senior)\b.*\b(mod|moderator|staff|helper|support|team)s?\b|\bmanagers?\b/i,
  ],
  ['staff', /\b(mod|moderator|staff|helper|support|team)s?\b/i],
  ['followers', /\b(followers?|subscribers?|subs)\b/i],
  ['money', /(\$|\bbillion\w*|\bmillion\w*|\bentrepreneur\b|\binvestor\b|\brich\b)/i],
  ['creator', /\b(creator|youtuber|streamer|tiktok(er)?|celebrity|influencer|content|partner)s?\b/i],
  ['studio', /\bstudios?\b/i],
  ['developer', /\b(dev|developer|scripter|builder|designer|modeler|animator|artist|programmer|ui|ux|vfx|sfx|composer|editor)s?\b/i],
  ['verified', /\b(verified|member|members|citizen)\b/i],
  ['level', /\b(level|lvl|tier|rank)\s*\d*/i],
  ['pings', /\b(ping|pings|announce(ments?)?|notifications?|events?|giveaways?|updates?|news|polls?)\b/i],
];

/** Removes emoji, decorative symbols and separators from a role name. */
function cleanName(name: string): string {
  return name
    .replace(/[^\p{L}\p{N}$+.&'/\- ]/gu, ' ')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s\-.]+|[\s\-.]+$/g, '')
    .trim();
}

/** Divider roles like "━━ Staff ━━", "▬▬▬▬" or "⠀" are layout, not real roles. */
function isDivider(name: string): boolean {
  const clean = cleanName(name);
  if ((clean.match(/\p{L}/gu) ?? []).length < 2) return true;
  return /^[\s━─═\-–—_~•·*▬▭⎯=|┃│┆╍╌⋯.:]{2,}.*[\s━─═\-–—_~•·*▬▭⎯=|┃│┆╍╌⋯.:]{2,}$/u.test(name.trim());
}

function categorize(name: string): RoleCategory {
  if (name === '@everyone') return 'other';
  const clean = cleanName(name);
  for (const [cat, re] of CATEGORY_TESTS) if (re.test(clean)) return cat;
  return 'other';
}

/** Pulls "10M+", "$500K", "2.5k" style amounts out of a role name. */
function amountOf(name: string): { label: string; value: number } | null {
  const m = name.match(/\$?\s?(\d+(?:\.\d+)?)\s?([kmb])?\+?/i);
  if (!m) return null;
  const n = parseFloat(m[1]!);
  const unit = (m[2] ?? '').toUpperCase();
  const mult = unit === 'K' ? 1e3 : unit === 'M' ? 1e6 : unit === 'B' ? 1e9 : 1;
  return { label: `${m[1]}${unit}+`, value: n * mult };
}

function titleCase(s: string): string {
  return s.replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Column heading for a role — studio columns read "Do Big", not "Do Big Studios". */
function roleLabel(name: string, cat: RoleCategory): string {
  const clean = cleanName(name) || name;
  const label = cat === 'studio' ? clean.replace(/\s*\bstudios?\b\s*/i, ' ').trim() : clean;
  return titleCase(label || clean);
}

function plural(word: string): string {
  return /s$/i.test(word) ? word : `${word}s`;
}

function describeRole(role: GuildRoleLike, cat: RoleCategory, input: GeneratorInput): string {
  const name = cleanName(role.name) || role.name;
  const lower = name.toLowerCase();
  const server = input.serverName;
  const where = ch(input.rolesChannelId);
  switch (cat) {
    case 'owner':
      return `Owns and runs ${server}.`;
    case 'admin':
      return /\badmin/i.test(lower)
        ? 'Manages the server, its settings and the staff team.'
        : 'Senior staff who lead the team and handle escalations.';
    case 'staff':
      if (/\bmod/i.test(lower)) return 'Keeps chats safe and enforces the rules.';
      if (/\b(helper|support)\b/i.test(lower)) return 'Answers questions and helps members out.';
      return 'Part of the staff team — reach out if you need help.';
    case 'trial':
      return 'New staff members learning the ropes.';
    case 'bots':
      return 'The server’s bots.';
    case 'booster':
      return `Given automatically for boosting ${server}. Thank you! 💜`;
    case 'studio': {
      const studio = name.replace(/\bstudios?\b/i, '').trim() || name;
      return `Members working at **${studio}** — ask a studio lead to be added.`;
    }
    case 'developer':
      return `Verified ${plural(lower)}. Show staff proof of your work to get it.`;
    case 'verified':
      return 'Given once you verify — unlocks the rest of the server.';
    case 'creator':
      if (/celebrity|influencer/i.test(lower)) return 'Well-known members such as YouTubers and streamers.';
      if (/partner/i.test(lower)) return 'Official partners of the server.';
      return 'Content creators — YouTubers, streamers, TikTokers and more.';
    case 'followers': {
      const amt = amountOf(name);
      return amt ? `${amt.label} followers on any platform.` : 'A large following on any platform.';
    }
    case 'money': {
      if (/billion/i.test(lower)) return 'Made over $1B through a company or other source.';
      if (/entrepreneur/i.test(lower)) return 'Founded a business.';
      if (/investor/i.test(lower)) return 'A known investor.';
      const amt = amountOf(name);
      return amt ? `Made over $${amt.label.replace('+', '')} through a company or other source.` : 'Proven earnings from a business.';
    }
    case 'level': {
      const n = name.match(/\d+/)?.[0];
      return n ? `Reach level ${n} by chatting.` : 'Earned by being active.';
    }
    case 'pings': {
      const base = lower.replace(/\bpings?\b/i, '').trim();
      const topic = base ? (/(news|s)$/.test(base) ? base : `${base}s`) : 'announcements';
      return where ? `Pinged for ${topic}. Grab it in ${where}.` : `Pinged for ${topic}.`;
    }
    default:
      return '';
  }
}

interface RoleGroup {
  cats: RoleCategory[];
  emoji: string;
  heading: string;
  subheading: string;
  /** Lay out as columns (card layout) when there are 2+ roles. */
  columns: boolean;
  /** Sort roles by the number in their name, low → high. */
  byNumber?: boolean;
}

const ROLE_GROUPS: RoleGroup[] = [
  { cats: ['owner', 'admin', 'staff', 'trial'], emoji: '👑', heading: 'Staff Team', subheading: 'Not requestable', columns: false },
  { cats: ['booster', 'bots'], emoji: '💎', heading: 'Special Roles', subheading: 'Given automatically', columns: false },
  { cats: ['verified', 'creator'], emoji: '⭐', heading: 'Community Roles', subheading: '', columns: false },
  { cats: ['studio'], emoji: '🏢', heading: 'Studio Roles', subheading: 'Requestable', columns: true },
  { cats: ['developer'], emoji: '🛠️', heading: 'Development Roles', subheading: 'Requestable', columns: true },
  { cats: ['followers'], emoji: '📈', heading: 'Follower Roles', subheading: 'Requestable', columns: true, byNumber: true },
  { cats: ['money'], emoji: '💰', heading: 'Money Roles', subheading: 'Requestable', columns: true, byNumber: true },
  { cats: ['level'], emoji: '🏆', heading: 'Level Roles', subheading: 'Earned by chatting', columns: true, byNumber: true },
  { cats: ['pings'], emoji: '🔔', heading: 'Notification Roles', subheading: 'Self-assignable', columns: false },
];

function rolesPanel(input: GeneratorInput): InfoPanel {
  const panel = emptyPanel('roles');
  panel.title = `🏷️ ${input.serverName} · Roles`;
  panel.description = `Every role in **${input.serverName}**, what it means and how to get it.`;
  panel.thumbnailUrl = input.iconUrl ?? '';
  panel.color = '#5865f2';
  panel.numbered = false;

  const roles = [...input.roles]
    .filter((r) => r.name !== '@everyone' && !isDivider(r.name))
    .sort((a, b) => (b.position ?? 0) - (a.position ?? 0));
  const byCat = new Map<RoleCategory, GuildRoleLike[]>();
  for (const r of roles) {
    const cat = categorize(r.name);
    byCat.set(cat, [...(byCat.get(cat) ?? []), r]);
  }

  for (const group of ROLE_GROUPS) {
    let members = group.cats.flatMap((c) => (byCat.get(c) ?? []).map((r) => [r, c] as const));
    if (!members.length) continue;
    if (group.byNumber) members = [...members].sort((a, b) => (amountOf(a[0].name)?.value ?? 0) - (amountOf(b[0].name)?.value ?? 0));
    const inline = group.columns && members.length >= 2;
    panel.sections.push(
      emptySection({
        emoji: group.emoji,
        heading: group.heading,
        subheading: group.subheading,
        items: members.map(([role, cat]) =>
          emptyItem({ roleId: role.id, label: roleLabel(role.name, cat), text: describeRole(role, cat, input), inline }),
        ),
      }),
    );
  }

  // Anything we can't describe is listed compactly instead of with filler text.
  const other = byCat.get('other') ?? [];
  if (other.length) {
    panel.sections.push(
      emptySection({
        emoji: '🏷️',
        heading: 'Other Roles',
        body: other
          .slice(0, 40)
          .map((r) => `<@&${r.id}>`)
          .join(' · '),
      }),
    );
  }

  const support = ch(input.supportChannelId);
  panel.sections.push(
    emptySection({
      emoji: '📝',
      heading: 'Requesting a Role',
      body: [
        support ? `- Open a ticket in ${support} with proof that you meet the requirements.` : '- Open a ticket with proof that you meet the requirements.',
        '- Staff will review it as soon as they can — please don’t ping them about it.',
        input.rolesChannelId ? `- Self-assignable roles are in ${ch(input.rolesChannelId)}.` : '',
      ]
        .filter(Boolean)
        .join('\n'),
    }),
  );

  if (panel.sections.length === 1) {
    panel.sections.unshift(
      emptySection({
        heading: 'Roles',
        body: 'Add your roles here — pick a role on each entry to mention it.',
        items: [emptyItem()],
      }),
    );
  }
  panel.footer = 'Roles can be removed if you no longer meet the requirements.';
  return panel;
}

// ── Server information ────────────────────────────────────────────────────

const NICHE_LINE: Record<ServerNiche, string> = {
  community: 'a friendly community to hang out, meet new people and have fun',
  gaming: 'a home for gamers to squad up, compete and share their best moments',
  development: 'a networking hub for developers, creators and studios',
  creator: 'a space for creators to grow, collaborate and support each other',
  business: 'a network of founders and professionals building real businesses',
};

const NICHE_OFFERS: Record<ServerNiche, string[]> = {
  community: ['Active chats and voice channels', 'Regular events and giveaways', 'A friendly, helpful staff team'],
  gaming: ['LFG channels to find a squad', 'Tournaments, events and giveaways', 'Clips and highlights channels'],
  development: ['Portfolio and showcase channels', 'Hiring and commission boards', 'Feedback from other developers'],
  creator: ['Promotion channels for your content', 'Collab matchmaking', 'Feedback and growth tips'],
  business: ['Networking with founders and professionals', 'Deal and opportunity boards', 'Expert advice channels'],
};

/** `Label | url`, `Label - url`, `Label: url` or a bare URL → markdown links. */
function parseLinks(text: string | undefined): string[] {
  return (text ?? '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const url = line.match(/https?:\/\/\S+/)?.[0];
      if (!url) return `- ${line}`;
      const label = line
        .replace(url, '')
        .replace(/[|:\-–—]+\s*$/, '')
        .trim();
      const fallback = url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
      return `- [${label || fallback}](${url})`;
    });
}

function serverInfoPanel(input: GeneratorInput): InfoPanel {
  const panel = emptyPanel('server-info');
  panel.title = `👋 Welcome to ${input.serverName}`;
  panel.description = [input.tagline.trim() ? `*${input.tagline.trim()}*` : '', `**${input.serverName}** is ${NICHE_LINE[input.niche]}.`]
    .filter(Boolean)
    .join('\n\n');
  panel.thumbnailUrl = input.iconUrl ?? '';
  panel.color = '#5865f2';
  panel.numbered = false;

  const rules = ch(input.rulesChannelId);
  const rolesCh = ch(input.rolesChannelId);
  const support = ch(input.supportChannelId);
  const staff = input.roles.filter((r) => !isDivider(r.name) && ['owner', 'admin', 'staff'].includes(categorize(r.name)));

  panel.sections = [
    emptySection({
      emoji: '🚀',
      heading: 'Getting Started',
      body: [
        rules ? `- Read the rules in ${rules}.` : '- Read the rules before you start chatting.',
        rolesCh ? `- Pick up your roles in ${rolesCh} to unlock channels and pings.` : '- Pick up your roles to unlock channels and pings.',
        '- Say hi and introduce yourself!',
      ].join('\n'),
    }),
    emptySection({
      emoji: '✨',
      heading: 'What We Offer',
      body: NICHE_OFFERS[input.niche].map((l) => `- ${l}`).join('\n'),
    }),
    emptySection({
      emoji: '🛟',
      heading: 'Need Help?',
      body: [
        support ? `Open a ticket in ${support} and a staff member will help you.` : 'Open a ticket and a staff member will help you.',
        staff.length
          ? `-# Staff: ${staff
              .slice(0, 4)
              .map((r) => `<@&${r.id}>`)
              .join(' · ')}`
          : '',
      ]
        .filter(Boolean)
        .join('\n'),
    }),
  ];

  const links = parseLinks(input.links);
  if (links.length) panel.sections.push(emptySection({ emoji: '🔗', heading: 'Links', body: links.join('\n') }));
  panel.footer = `Thanks for being part of ${input.serverName}!`;
  return panel;
}

/** Builds a complete, polished panel from a few answers and the guild's roles. */
export function generatePanel(input: GeneratorInput): InfoPanel {
  const name = input.serverName.trim() || 'Our Server';
  const normalized = { ...input, serverName: name };
  switch (input.kind) {
    case 'rules': {
      const custom = customBlock(input.customRules, 'Server-Specific Rules');
      return rulesPanel(
        normalized,
        [
          ...CORE_RULES.slice(0, 1),
          ...NICHE_RULES[input.niche],
          ...CORE_RULES.slice(1),
          ...(custom ? [custom] : []),
          enforcementRule(normalized),
          TOS_RULE,
        ],
        'rules',
      );
    }
    case 'staff-rules': {
      const custom = customBlock(input.customRules, 'Team-Specific Rules');
      return rulesPanel(normalized, [...STAFF_RULES, ...(custom ? [custom] : [])], 'staff-rules');
    }
    case 'roles':
      return rolesPanel(normalized);
    case 'server-info':
      return serverInfoPanel(normalized);
  }
}
