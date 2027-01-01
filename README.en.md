# hashtag-telop

A local server that periodically fetches X (formerly Twitter) posts containing a given hashtag and scrolls them as a ticker across the top of a stream. It can be used as an OBS browser source. "Telop" is the Japanese broadcasting term for on-screen text.

[日本語](README.md)

Console messages and code comments are in Japanese.

## Setup

- Node.js 22.18 or later

```
git clone https://github.com/genshun9/hashtag-telop.git
cd hashtag-telop
npm install
```

## Usage

Run the commands in the root of the repository. The argument is the config file.

### Check the look with the demo

```
node src/main.ts examples/a.json --demo
```

Add the URL shown at startup as a browser source in OBS (width 1920, height 160, 60 FPS). You can also check it by opening the URL in a browser.
`--demo` does not fetch posts from X; it shows sample posts one after another.
Press Ctrl+C to stop.

### Fetch real posts from X

```
node src/main.ts <config file>
```

If you change the config and restart, a page that was left open picks up the change.

### Authentication

Posts are fetched through Grok (xAI's X search). Either of the following works.

| Method | Setup |
|:--|:--|
| Log in with a Grok subscription | Start the server without credentials and run, once, the login command it prints |
| xAI API key | Issue a key at console.x.ai and put it in the `XAI_API_KEY` environment variable |

- If both are present, the subscription login is used. The one in use is shown at startup on the line that starts with `認証:`.
- Fetching is done by calling an external CLI ([grok-it-mcp](https://www.npmjs.com/package/grok-it-mcp), pinned version) through `npx`. The CLI stores the login in `~/.grok-it/auth.json`.

## Config file

Copy one of the examples in `examples/` and edit it. Only `hashtag` is required!

| Example | Contents |
|:--|:--|
| `a.json` | `hashtag` only. Everything else is the default |
| `b.json` | `dark` with every color set |
| `c.json` | `light` with only the accent and text colors set |

How `a.json` looks

![How a.json looks](examples/a.gif)

How `b.json` looks

![How b.json looks](examples/b.gif)

All keys:

```json
{
  "hashtag": "#SampleMeetup",
  "intervalSeconds": 120,
  "count": 10,
  "theme": "dark",
  "colors": {
    "band": "#14342bee",
    "accent": "#ffd23f",
    "text": "#f6fff8",
    "user": "#9be7c4"
  },
  "port": 8788
}
```

| Key | Default | Meaning |
|:--|:--|:--|
| `hashtag` | (required) | The hashtag whose posts you want to fetch. Include the `#` |
| `intervalSeconds` | 180 | Fetch interval in seconds, 30 to 3600. It is the time from the end of one fetch to the start of the next |
| `count` | 5 | The most posts to ask Grok for in one fetch, 1 to 20. If more posts than this arrive within one interval, the older ones are not fetched |
| `theme` | `"dark"` | The style. There are two; check how each looks with the demo |
| `colors` | Theme defaults | Colors (see the table below) |
| `port` | 8788 | The port to listen on |

### Colors

Write colors in hex, as in `#ff0000`.

| Key | Role in `dark` | Role in `light` |
|:--|:--|:--|
| `band` | Background of the band. The text and the user name sit on it | Background of the band (outside the white frame) only |
| `accent` | Background of the label on the left (the hashtag) and the `#` of the icon | Changes the band background, the `#` of the icon and the user name together (`band` and `user` win where you write them) |
| `text` | Post text and the separator line | Post text and the separator line. Shown **on the white frame** |
| `user` | User name | User name. Shown **on the white frame** |

For finer changes to the look, use OBS's custom CSS or edit `public/main.css`.

## Fetch log

Except in the demo, fetches are recorded in `logs/<start time>.jsonl`.
The first line is the config at startup (`type: "start"`); after that there is one line per fetch (`type: "fetch"`).

| Key | Meaning |
|:--|:--|
| `at` / `source` | When the fetch started / the name of the source (`grok`) |
| `ok` / `error` | Whether it succeeded / why it failed |
| `ms` | How long the fetch took |
| `answered` | How many posts the source returned |
| `fresh` | The posts that will newly be shown. `delayMs` is the time from posting to being fetched |
| `total` | Running total of posts |
| `skipped` | Posts that were not shown: `beforeStart` (number posted before startup), `duplicate` (number already seen), `empty` (posts whose text became empty) |
| `unparsed` | IDs of posts that appear in the citations but whose text could not be extracted |
| `meta` | Model name, the search Grok actually ran, the raw answer, and the kind of authentication (`credential_source`: `xai-oauth` = subscription login, `xai` = API key) |

## Layout

```
examples/     Example config files
src/          The server. main.ts is the main file
  source/     Post sources
public/       The page
test/         Unit tests
```

## License

MIT
