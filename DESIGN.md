---
name: 'Accounts'
description: 'A light, focused account home for aidenjang apps.'
colors:
  accent: '#2857ce'
  canvas: '#f7f9fc'
  card: '#ffffff'
  tile: '#fafbfd'
  ink: '#202d43'
  muted: '#606e82'
  line: '#e0e6ee'
  control-line: '#8796ab'
  paper-selected: '#eaf0ff'
  neg: '#a34443'
  pos: '#2d7254'
  brand-mark-background: '#14171c'
  brand-mark-ink: '#aacbfa'
typography:
  headline:
    fontFamily: "'DM Sans', ui-sans-serif, system-ui, -apple-system, sans-serif"
    fontSize: '32px'
    fontWeight: 500
    lineHeight: 1.16
    letterSpacing: '-0.04em'
  title:
    fontFamily: "'DM Sans', ui-sans-serif, system-ui, -apple-system, sans-serif"
    fontSize: '18px'
    fontWeight: 500
    lineHeight: 1.3
    letterSpacing: '-0.025em'
  body:
    fontFamily: "'DM Sans', ui-sans-serif, system-ui, -apple-system, sans-serif"
    fontSize: '14px'
    fontWeight: 400
    lineHeight: 1.65
    letterSpacing: '-0.011em'
  label:
    fontFamily: "'DM Sans', ui-sans-serif, system-ui, -apple-system, sans-serif"
    fontSize: '14px'
    fontWeight: 500
    lineHeight: '20px'
  legal:
    fontFamily: "'DM Sans', ui-sans-serif, system-ui, -apple-system, sans-serif"
    fontSize: '15px'
    fontWeight: 400
    lineHeight: 1.85
rounded:
  action: '8px'
  field: '10px'
  navigation: '10px'
  device: '13px'
  tile: '14px'
  document: '20px'
  sheet: '22px'
  identity: '11px'
  avatar: '50%'
  chip: 'calc(infinity * 1px)'
spacing:
  '2': '8px'
  '3': '12px'
  '4': '16px'
  '5': '20px'
  '6': '24px'
  '8': '32px'
components:
  button-primary:
    backgroundColor: '{colors.accent}'
    textColor: '{colors.card}'
    rounded: '{rounded.field}'
    padding: '12px 20px'
  button-outline:
    backgroundColor: '{colors.card}'
    textColor: '{colors.ink}'
    rounded: '{rounded.action}'
    padding: '10px 14px'
  button-google:
    backgroundColor: '{colors.card}'
    textColor: '{colors.ink}'
    rounded: '{rounded.field}'
    padding: '10px 16px'
  button-destructive:
    backgroundColor: '{colors.neg}'
    textColor: '{colors.canvas}'
    rounded: '{rounded.action}'
    padding: '10px 20px'
  button-text:
    textColor: '{colors.accent}'
    typography: '{typography.label}'
    rounded: '{rounded.action}'
  input:
    backgroundColor: '{colors.card}'
    textColor: '{colors.ink}'
    rounded: '{rounded.field}'
    padding: '10px 14px'
  navigation-selected:
    backgroundColor: '{colors.paper-selected}'
    textColor: '{colors.accent}'
    rounded: '{rounded.navigation}'
    padding: '11px 13px'
  chip-unverified:
    textColor: '{colors.muted}'
    rounded: '{rounded.chip}'
    padding: '2px 10px'
  card-auth:
    backgroundColor: '{colors.card}'
    rounded: '{rounded.sheet}'
    padding: '36px'
---

# Design System: Accounts

## Overview

**Creative North Star: "A focused account home"**

The wordmark sits on a cool gray canvas. A white sheet groups the app destination, heading and sign-in controls. The account workspace keeps identity and navigation together beside the active panel.

DM Sans, the key mark and bundled app icons carry the identity. Keep labels visible and security messages factual.

**Key Characteristics:**

- Light canvas, white forms and slate text.
- Blue actions and pale blue selection.
- Compact rows with visible labels and generous control targets.
- Existing key mark and recognizable app icons.

## Colors

The palette uses cool neutrals with one action accent. The frontmatter records the
shared values from `packages/web/src/index.css`.

### Primary

- **Account blue** (`accent`): primary actions, links and keyboard focus.
- **Pale selection blue** (`paper-selected`): selected navigation and initial avatars.

### Neutral

- **Cool gray** (`canvas`) runs behind the header, forms and account workspace.
- **White** (`card`) groups forms, account settings and legal documents.
- **App tile** (`tile`) distinguishes app links and destination badges within a white panel.
- **Slate ink** (`ink`) and **slate gray** (`muted`): content and supporting text.
- **Soft divider** (`line`): section boundaries and card edges.
- **Control slate** (`control-line`): input boundaries.
- **Key charcoal** (`brand-mark-background`) and **key ice blue** (`brand-mark-ink`): the existing mark.

Status uses **muted red** (`neg`) for errors and deletion, and **forest green** (`pos`)
for positive feedback. Always pair status color with words or an icon.

**The Verified Destination Rule.** App accents and labels come from the verified app registry. Keep them local to the destination treatment; shared form actions retain account blue.

## Typography

DM Sans uses local regular, medium and bold files (400, 500 and 700), with the system
sans-serif fallback in the frontmatter. Headlines use medium weight rather than heavy display type.

- **Headlines** use 32px type. Auth headings use a 1.15 line height and −0.045em tracking.
  On phones, auth and legal titles use 29px and account titles use 28px.
- **Section titles** use 18px. Legal headings use 19px on desktop and 18px on phones.
- **Body text** uses 14px for introductions and 13px for setting descriptions.
- **Labels** use 13px inside the sign-in sheet and 14px for account fields. Inputs use 16px.
- **Legal copy** uses 15px on desktop and 14px on phones, with a 1.85 line height.

**The Visible Label Rule.** Keep labels visible after typing. Placeholders and password visibility controls supplement labels.

## Layout

The shared header has a minimum height of 84px. Center authentication in a column up to
500px wide, including its gutters. Put the verified destination badge, heading and form
in the same white sheet. Keep account switching below it and legal links in the footer.

Account and legal pages share a 1120px maximum width. A sticky 200px sidebar sits 32px
from the content. At 701–1000px, use a 174px account sidebar or a 160px contents sidebar
and a 24px gap. Keep the signed-in identity above the icon links for Apps, Profile,
Sign-in, Devices and Data. Each section has its own URL.

App tiles use two columns. Profile rows pair each label with a value and action. Device
details expand in place. Give deletion a separate, lightly tinted panel below export.

Place the legal title and update date inside the document. Derive contents links from
section headings and keep links in the article underlined.

At 700px and below, use a 76px minimum header height. Move identity and wrapping text
links above the account panel. Keep app icons and names in two columns and hide taglines
and arrows. Stack profile labels above values. Replace the legal sidebar with expandable
contents above the document.

Reserve 300px for the challenge by reducing the sheet padding as needed. Below 360px,
drop its border and horizontal padding. Respect safe areas and wrap long identity text.

## Elevation & Depth

Resting pages use flat surfaces, thin borders and tonal separation. The reauthentication
dialog alone uses a structural shadow (`0 18px 54px rgba(37, 51, 73, 0.16)`) over its dimmed,
blurred backdrop.

**The Flat Surface Rule.** Use borders and spacing for resting hierarchy. Reserve the dialog shadow for the reauthentication overlay.

## Shapes

Use a 10px radius on auth fields, primary actions and desktop section links. The sheet
and account panel use 22px corners on desktop, reducing to 19px and 17px on phones.
Account identity uses a rounded square. Remembered accounts keep circular initials.

## Components

**Buttons.** Primary actions use account blue with white text. Google is an outlined
provider action with its existing mark. Outlined actions remain quiet; deletion uses red
in its confirmation. Plain text actions underline on hover. Retain disabled and busy
states. Account buttons and inputs are at least 44px tall. Auth fields, primary buttons
and the Google action are at least 50px tall.

**Fields.** White fields have a control-slate border, with an accent border and soft ring
on focus. Use a 2px keyboard outline with a 2px offset, inset on section links. Keep password
visibility, autocomplete, error text, status announcements and the existing challenge.
Group each signup confirmation with its original field. Check for mismatches on blur or
submit, associate the correction with the confirmation field and clear it during edits.

**Navigation and identity.** Use pale blue behind the active account section, with
`aria-current`. Section changes preserve mounted drafts and move focus to the page heading
when appropriate. Callback and legacy links must reveal the section containing the action
or error. Remembered-account rows show a masked address and a separate Forget control;
remembering an address never implies authentication. Keep the selected address masked
when choosing a method. Switching accounts clears the password. While an account loads
or needs a retry, keep the selected section visible and withhold personal details.

**Recovery and verification.** Keep validated destinations through email links and the
return to sign-in. Verification offers an explicit Continue to app link instead of an
automatic redirect. Show the submitted address, expiry and resend wait together. Give
known and unknown addresses the same response. In transactional email, keep the action,
expiry when applicable, safety guidance and fallback link readable in plain text too.
Preserve the policy wording and published update dates.

**Inline forms.** Closing profile, password, device-name and deletion forms returns focus
to the opening control. Clearing a password or deletion URL flag must keep the relevant
section selected after reload. Device details keep rename and sign-out separate, with
sign-out available only for other devices. Pending saves and deletion retain their form and disable
controls that would suggest the request can be canceled.

**Motion.** Keep the existing auth entrance (450ms, an 8px rise) and loading feedback.
Reduced-motion settings remove the entrance and shimmer. Keep section navigation immediate.

The self-contained previews in `.impeccable/design.json` capture these implemented
primitives. [Quality checks](docs/quality.md) records the current evidence and limits.

## Do's and Don'ts

### Do:

- Do keep the shared forms light and the primary actions blue.
- Do preserve visible labels, clear focus and factual security feedback.
- Do keep all app destinations visible on phones.
- Do retain drafts, return focus and reveal the relevant section for deep links.
- Do respect reduced motion, forced colors and safe-area insets.

### Don't:

- Don't restore the superseded split layout or dark form panels.
- Don't take destination branding from unverified URL values.
- Don't use color alone to communicate account status.
- Don't hide an action's callback error in an inactive section.
- Don't imply that an in-flight account change can be canceled.
