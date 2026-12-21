# Chat, joins and sync: behaviour spec

Status: sections 1-5 shipped in `fa3a064` (live since deployment `6j63wzzjoc`);
review round 1 fixes and section 6 are in the working tree, not yet deployed.
This spec states what the code must do, so a reviewer can check the code
against it.

## 1. Live joins

*   `HouseScreen` re-reads the house every `POLL_MS` (10 000 ms) while the tab is
    visible.
*   When the member list grows between two reads, a banner says who joined
    (`common.joined`, or `common.joinedMore` for several). The banner is
    visible text, not only a screen-reader announcement.
*   The first read never produces a banner.

## 2. Invite links

*   An owner opening the Share tab with no live link gets one created
    automatically, once per mount. Creating a link twice must not be possible
    from this path.
*   "Share the link…" uses `navigator.share` when it exists, else copies.
*   A new house with no pins and one member opens on the Edit tab, and a
    signed-in owner sees an "Invite family" button in the header.

## 3. Sign-in aware flow

*   Signed in: `/build` does not ask for the owner's name (it uses
    `nameFromAccount`), creates the house in the cloud store and opens
    `/h/{id}`. If the cloud create fails it falls back to the local store and
    opens the local editor; the house moves to the account on the next visit,
    with no message. A create that timed out after the server saved it can then
    appear twice (accepted, rare).
*   Signed in: houses kept in this browser move to the account without a
    prompt (`syncLocalHouses`). One move runs at a time, page-wide. A house that
    failed once is not retried in the same page session (`tried`), so a page
    can never reload in a loop.
*   `/join/{token}` while signed in offers "Join as {name}" and "Use a different
    name". The chosen name is remembered (`hwl.name`).

## 4. Chat

*   `ChatHub` is the only poller: every 3 s while the chat window is open, every
    6 s while closed, never while the tab is hidden.
*   `GET /api/houses/{id}/chat?after=<cursor>` returns lines strictly newer than
    the cursor. The cursor is a timestamp Postgres wrote, microseconds
    included, and is passed through unchanged (`cursorOf`). Any other input is
    parsed as a millisecond date.
*   A line is announced as a pop-up at most once, by id. Never for the
    caller's own lines, never for lines present at the first poll (history), and
    never for a line older than the caller's stored read mark.
*   The unread count is the number of other people's lines newer than the read
    mark. Opening the chat marks it read: it writes
    `localStorage hwl.chat.read.<house>.<member>` and calls
    `POST /chat/seen`.
*   Sending is optimistic. The line carries a client UUID, so a retry cannot
    duplicate it. A failed line shows "Not sent" with Try again and Delete.
*   The read mark is what the caller's screen has shown: `POST /chat/seen` takes
    `{ upTo }`, the `createdAt` of the newest confirmed line on screen. The
    server clamps it to now and never moves a stored mark backwards. Without
    `upTo` it uses now. This keeps a line that landed after the last poll unread,
    and compares database time with database time.
*   "Seen by": under the caller's newest line show `Sent`, `Seen by <names>`, or
    `Seen by everyone`, from `GET /chat/seen`. A member has seen a line when
    their `last_read_at` is at or after the line's time.
*   `chat_reads` and `room_messages` have row level security on and no client
    grant. Only the server, after `authorise(...)`, reads or writes them.

## 5. Optimistic memory delete

*   Deleting a memory removes it from the list at once. If the server refuses,
    it returns and an error shows under it (outside the confirm box, which has
    already closed).

## 6. Unread count in the tab title

*   While the house screen is open and the unread chat count is greater than
    zero, `document.title` is prefixed with `(N) `. At zero, or when the screen
    unmounts, the original title is restored exactly.
*   The count is capped at `9+` in the title.
*   The logic that builds the title is a pure function in `src/lib/chat.ts`
    with unit tests; the effect lives in `ChatHub`.
*   Nothing is announced by sound.
*   It updates only while the tab is visible, because polling stops when the tab
    is hidden (section 4). It is a visible-tab badge, not a background alert.

## 7. Known and accepted

*   The chat cursor uses `created_at > after`; a line whose transaction commits
    after a later one was already polled can be missed until reload. Rare.
*   `POST /chat/seen` has no per-member rate limit; the write is idempotent.
*   The auto-made first invite link is made at most once per house per page
    life, so if it fails the owner presses the button.
