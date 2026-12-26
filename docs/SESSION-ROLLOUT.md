# Isolated app sessions

Aiden owns each rollout. The build identifier is the exact main commit in the deployment
run for the app. Record the commit and result of each live check with that deployment.
Use the last successful deployment before each migration as the rollback target. Check the
recorded baseline against the deployment history in case another release shipped first.
The initial flag is `legacy`. Deployment and activation are separate steps.

| Order | App       | SDK   | Binding on aidenjang-auth | Baseline revision | Required smoke check                                                 |
| ----- | --------- | ----- | ------------------------- | ----------------- | -------------------------------------------------------------------- |
| 1     | Worth     | 0.3.0 | WorthSessions             | 358c570           | Same private archive, draft recovery on cancel and outage            |
| 2     | Bloomnote | 0.3.0 | BloomnoteSessions         | 1af6c5d           | Anonymous gift, explicit claim, no gift URL at Accounts              |
| 3     | mrrp      | 0.3.0 | MrrpSessions              | bb3579e           | Anonymous reconnect, explicit seat confirmation and changed identity |
| 4     | Owewell   | 0.3.0 | OwewellSessions           | c26b009           | Invitations, saved groups and pending expenses across accounts       |

## Internal check

With the four bindings and a synthetic account, all four isolated Workers completed the
authorization and callback and returned the expected identity. A valid legacy cookie alone
left each app signed out. Signing out of Worth left the other three sessions working.
Central sign-out then invalidated all four. This local check used the packed SDK, local D1
and no outbound app requests. Record live results separately before wider activation.

## Deployment

1. Build and test the SDK in this repository. Validate each app against the identical
   `npm pack` artifact. Use the registry version once published. Verify its integrity against
   the tested archive before changing the dependency source.
2. Deploy the dual-capable build with `APP_SESSIONS=legacy`. Provision only the listed
   binding to that app. Confirm the old lookup still works, including anonymous use and
   legitimate outage handling. Keep callback query redaction on.
3. Switch only the pilot to `APP_SESSIONS=isolated`. Check that a browser carrying only the
   domain credential sees a signed-out app. Use a disposable test account for the checks
   above. Verify both logout scopes and live revocation before moving to the next app.
4. For each app, test an identity change with work in progress. Different tabs and apps
   can have different identities. Use the current confirmed ID for every protected action,
   retain work with its original owner and request confirmation before a new association.
   Do not infer a seat, group member or gift owner from the presence of an account.
5. On failure stop advancing. During coexistence an operator can explicitly roll back the
   app build and flag together after reviewing the legacy identity and warning users that
   they may need to sign in again. Never choose the shared cookie on a failed app lookup.
   After retirement keep the isolated binding and roll back only to a verified isolated build.

## Observation and retirement

In Analytics Engine, compare counts before rollout with those after the last cutover.
`unknown` includes older clients without a tag. This is operational telemetry and cannot
prove identity. Confirm the dataset is receiving events before interpreting an empty result.

```sql
SELECT blob3 AS app, blob4 AS sdk, SUM(_sample_interval) AS lookups
FROM aidenjang_events
WHERE index1 = 'auth' AND blob2 = 'legacy_lookup'
  AND timestamp >= NOW() - INTERVAL '1' DAY
GROUP BY blob3, blob4
```

Keep the compatibility window open until all four deployments are confirmed and
the agreed observation period shows no outstanding consumers. The example query covers
one day and does not define that period. Investigate untagged traffic before retiring.

Set `LEGACY_SESSIONS=retired` on Accounts after observation. Unset or `dual` supports the
transition. Other values fail closed. The old route returns 410 without resolving sessions.
Sign-in stops issuing the domain credential and Accounts expires a presented old cookie
with its original `COOKIE_DOMAIN` and path `/`. Retain that domain for cleanup. Once the
retired Worker is live, invalidate residual hashes with the following one-time maintenance
in the identity database. Verify both counts are zero. Do not delete central sessions.

```sql
DELETE FROM sessions WHERE kind = 'legacy';
UPDATE sessions SET legacy_id = NULL WHERE kind = 'central' AND legacy_id IS NOT NULL;
SELECT COUNT(*) FROM sessions WHERE kind = 'legacy' OR legacy_id IS NOT NULL;
```

An old browser that never visits Accounts can send its already invalid cookie to sibling
hosts until its original expiry. Allow the previous 30-day maximum lifetime before declaring
the shared boundary gone. Check direct navigation to the public site, Wherever, I Guess,
Meanwhile and each app with fresh and returning browsers. No Accounts credential should
reach them. Verify launcher links and host-only cookie scope in both browser engines.
Remove the compatibility route, flag and legacy SDK dependency only when that window ends.
