# 012: Send feedback

Status: done

## Problem

There's no way to reach the developer from the app. Someone with an idea or a problem has to find the contact address in the privacy policy. A quiet line on the Account screen opens a mail draft, so writing takes one tap and the person decides what to send.

## Behavior

1. The Account screen shows a quiet "Send feedback" line at the bottom, signed in or signed out.
2. Tapping it opens a mail draft in the phone's mail app, to the contact address in docs/privacy.md (miri.yoo.dev@gmail.com), with the subject "Savor feedback".
3. The body starts with two empty lines for the message, then the app version and the iOS version, for example "Savor 1.1.1" and "iOS 26.1". Nothing else is included: no email address, account id, moments or logs.
4. Nothing is sent by the app. The person writes and sends the mail, or discards it, in their mail app.
5. If no mail app can open the draft, the screen shows "Write to miri.yoo.dev@gmail.com" under the line, as selectable text, so the address can be copied with a long press.

## Data model

None.

## API

None.

## UI notes

- Account screen only, below everything else, in the style of the other text links (Sign in, Sign out), not destructive.
- The fallback line uses the screen's quiet notice style.
- The app version is the one in the app's config (`expo-constants`); the build number isn't included, as EAS sets it remotely and reading it would need a new native module. The iOS version is `Platform.Version`.

## Acceptance criteria

- [x] Given I'm signed in or signed out, the Account screen shows "Send feedback". Verified: send-feedback tests.
- [x] Given I tap it, then a mail draft opens to the contact address, with the subject "Savor feedback" and a body of two empty lines, the app version and the iOS version, and nothing else. Verified: send-feedback test on the exact URL; manual check on an iPhone, 2026-12-09.
- [x] Given no mail app can open the draft, then the address shows as selectable text, and nothing else happens. Verified: send-feedback test. Not checked by hand: the manual check was on an iPhone, which has Mail.
- [x] Nothing is sent without the person sending it from their mail app: the app only opens a `mailto:` link. Verified: the screen only calls `Linking.openURL` with the `mailto:` URL (send-feedback tests); nothing else is called.
- [x] Manual check: on a simulator (no Mail app), the address shows; on an iPhone, the draft opens in Mail. Verified on an iPhone on 2026-12-09: the draft opened in Mail. The simulator half is covered by the send-feedback test above, not checked by hand.

## Out of scope

- An in-app feedback form, or sending anything from the app or the API.
- Attaching logs, screenshots or diagnostics.
- A "Copy" button (needs a new dependency; a long press copies the selectable text).

## Open questions

None.
