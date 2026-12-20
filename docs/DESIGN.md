# Accounts interface

Use the shared [styles](../packages/web/src/index.css) for colors, spacing and typography.
Keep the light canvas, white panels, local DM Sans fonts, visible labels and blue primary actions.
Pair status colors with text. Preserve keyboard focus, reduced motion and safe-area spacing.

## Sign-in and recovery

- Show destination branding only for a [recognized app](../packages/web/src/lib/returnTo.ts).
  Keep its name, host, icon and illustration together. Keep the form controls in Accounts colors.
- Mask remembered addresses and offer a separate Forget action. Switching accounts clears the
  password. A remembered address alone never authenticates a visitor.
- Keep field labels visible, associate errors with inputs and reserve space for the challenge.
  Preserve the validated return destination through recovery and verification.
- Show the email action, expiry and fallback link in both HTML and plain text. Give known and
  unknown addresses the same successful reset-request response.

## Account and legal pages

- Preserve drafts across sections. Reveal the relevant section for deep links and callback errors.
  Restore focus after closing an inline form or a reauthentication dialog.
- Keep app names and descriptions visible. The launcher uses two columns on wide screens and
  a single column through 990px. On phones, place navigation above the active panel.
- Keep device renaming separate from session revocation. Distinguish identity deletion from data
  export and explain that each app owns its data. Disable conflicting actions during a request.
- Keep legal headings linkable. Preserve existing fragment identifiers when app names change.

See [quality checks](quality.md) for manual review. Regenerate the icons and sharing image after
a branding change with `pnpm --filter @aidenjang/auth-web run gen:icons` and
`pnpm --filter @aidenjang/auth-web run gen:og`.
