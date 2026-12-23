# Design system (hub)

One direction, evolved from the existing Pixtaha identity: a warm, quiet control room. Dark is
primary, light works. One accent (terracotta) for the single primary action on a screen; status
colors are reserved for status and always come with an icon and a text label.

Source of truth: `hub/src/styles/tokens.css` (tokens) and `hub/src/styles/app.css` (components).
Nothing in a component may use a color, font, radius or duration that is not a token.

## Tokens
| Group | Tokens | Use |
|---|---|---|
| Surface | `--color-bg`, `--color-surface`, `--color-surface-raised`, `--color-surface-sunken` | page, cards, floating, wells (commands, tracks) |
| Text | `--color-text`, `--color-text-muted`, `--color-text-subtle` | primary, secondary, meta. Subtle is the floor: never lower contrast with opacity |
| Lines | `--color-border`, `--color-border-strong` | hairlines, control outlines |
| Accent | `--color-primary`, `--color-primary-hover`, `--color-on-primary` | the one primary action |
| Status | `--color-critical`, `--color-warning`, `--color-offline`, `--color-healthy` + `-soft` | pills, numbers, bars |
| Type | `--font-sans` (IBM Plex Sans, then IBM Plex Sans Arabic), `--font-mono` (IBM Plex Mono) | mono for hostnames, numbers, versions, commands |
| Sizes | 32/28 page title, 22-24 section, 15 row title, 14 body, 13 secondary, 12 meta | weight 420 for titles, 500 for labels, 600 only in pills |
| Space | `--space-*` (4 px steps), 16 px card padding on phones, 20-24 on desktop | |
| Radius | `--radius-input` 12, `--radius-card` 16, `--radius-panel` 24, `--radius-pill` | |
| Motion | `--dur-fast` 120 ms, `--dur` 200 ms, `--dur-slow` 420 ms, `--ease-out` | all off under `prefers-reduced-motion` |

## Rules
- One primary button per screen. Fleet's job is reading, so "Add server" is secondary there unless
  the fleet is empty. On Add server the primary is "Copy command", then "Open server" once connected.
- Every route has four states: loading (`(app)/loading.tsx` skeleton), empty (says the next step),
  error (`ErrorState`: what happened, what is not affected, Try again, automatic retry) and
  not found (`NotFoundState`).
- Messages after an action say what happened and what to do next, and never throw away input:
  a failed Acknowledge keeps the selection, a failed Accept keeps the note, Add server keeps its draft.
- Controls are at least 44 px tall on touch screens (`@media (pointer: coarse), (max-width: 900px)`).
- Logical properties only. Hostnames, numbers, versions and commands are `dir="ltr"`. Text that comes
  from the servers gets `.bidi` so Arabic reads right-to-left inside the English UI, in an Arabic face
  that is downloaded only when Arabic is on the page.
- Entry motion moves, it does not fade: content is painted in its first frame.
- Lists are rows that are links (whole row tappable), not rows with an extra "Open" button.

## Components
`px-btn` (primary / secondary / ghost, sm / lg), `pill` (status), `chip` (filter), `tab`, `panel`,
`card`, `field-*` (label, input, help, error), `seg` (segmented choice), `cmd` (command block),
`notice` (inline result of an action), `state` (full-page states), `skel` (skeleton), `rep-row`
(report row), `al-*` (alerts table), `attn-*` (needs attention).
