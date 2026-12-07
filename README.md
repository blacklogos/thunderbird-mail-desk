# Mail Desk for Thunderbird

Read and answer support mail like a team chat. Mail Desk shows your Thunderbird mail as conversations grouped into channels (one per address or alias, such as `support@` or `sales@`), and lets you mark each one Open, Waiting or Done. Every reply is still a normal email sent from Thunderbird's own compose window.

> The interface is currently in Vietnamese only. The screenshots below use made-up sample conversations.

![Chat view: channels on the left, conversations in the middle, the thread on the right](docs/images/md-2-chat.png)

## What it does

- **Channels.** A setup wizard looks at your recent mail, suggests the addresses that deserve their own channel, and builds them. Newsletters and automated mail are kept aside in their own bucket.
- **Open, Waiting, Done.** A new message from a customer is Open. Once you reply it moves to Waiting. Mark it Done when it's settled; it reopens by itself if they write again. States are stored as Thunderbird tags, so they survive reinstalls.
- **Chat and Board.** Read a thread as chat bubbles with quoted history stripped, or switch to a board with one column per state and drag cards between them. Shift-click and Cmd-click select several cards.
- **Replies stay real email.** The composer opens Thunderbird's compose window with the reply filled in; you check it and press Send yourself.
- **Power User mode** (off by default, in Settings):
  - Smart views: waiting on a reply, over 24 hours, going cold (Waiting more than 3 days), recently done, snoozed.
  - Snooze a conversation until a date.
  - Private notes on a thread, never sent.
  - Snippets you insert by typing `/`, with `{tên}` filled from the sender's name.
  - A contact panel for the sender, and a button that opens a prefilled GitHub issue from a thread.

![Board view](docs/images/md-3-board.png)

## Install

Requires Thunderbird 128 or later.

1. Build the add-on: `scripts/package-xpi.sh` (needs [Bun](https://bun.sh), Python 3 and `zip`). It writes `package/mail-desk.xpi`.
2. In Thunderbird open **Tools → Add-ons and Themes**, click the gear icon, choose **Install Add-on From File…** and pick the `.xpi`.
3. Open **Mail Desk** from the Spaces toolbar. The first run starts the setup wizard.

![Setup wizard](docs/images/md-1-wizard.png)

Settings lets you change which addresses feed each channel and turn on Power User mode.

![Settings](docs/images/md-4-settings.png)

## Development

```sh
bun test                         # unit tests
bun scripts/tb-dev.ts start      # relaunch Thunderbird with the local debugger on :6000
bun scripts/tb-dev.ts load       # load src/ as a temporary add-on
bun scripts/tb-dev.ts reload     # after editing files
bun scripts/tb-dev.ts shot x.png # screenshot the Thunderbird window
```

Sibling add-on: [Mail Merge](https://github.com/blacklogos/thunderbird-mail-merge), personalized bulk email from a CSV inside Thunderbird.

## License

MIT. See [LICENSE](LICENSE).
