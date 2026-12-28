# Mail Trail

Paste the headers of an email to see the route it took and whether its sender is real.

**[Check an email](https://anuzyadav.github.io/mail-trail/)**

[![A fake wallet email shown as an airmail envelope with a failed DMARC stamp](preview.jpg)](https://anuzyadav.github.io/mail-trail/)

It shows:

- the real address behind the name you see, and where a reply would go
- the results of SPF, DKIM and DMARC, and whether they are about the domain you see
- every server on the way, how long each step took, and which steps were not encrypted
- signs of a fake, explained in plain words

Everything runs in your browser. The page has a content security policy that blocks it from sending anything anywhere.

## How it works

Servers add their lines at the top, so [`mail.js`](mail.js) reads them backwards to follow the journey. It trusts only the first `Authentication-Results` line, because lower ones could have been written by the sender.

## What it cannot do

It reads what is in the headers and does not look anything up. The early steps of a route can be invented by a sender. If you paste only part of the headers, the result can be wrong.

```
npm start   # then open http://localhost:8000
npm test
```

## Credits

- Web address endings: [tldts-icann](https://github.com/remusao/tldts) by Rémi Berson, MIT ([licence](LICENSE-tldts.txt)).
- Fonts: Zilla Slab and Courier Prime, SIL Open Font License 1.1.

Developed by [Anuz Yadav](https://www.instagram.com/anuzz_yadu/). MIT licence.
