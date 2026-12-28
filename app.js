// Developed by Anuz Yadav, https://www.instagram.com/anuzz_yadu
import { duration, trail } from "./mail.js";

const $ = (id) => document.getElementById(id);

// Made-up messages. The .example names and these number ranges are reserved for samples.
const TRIES = {
  "A fake wallet warning": `Return-Path: <bounce@bulk-sender.example>
Received: from mx.inbox.example (mx.inbox.example [203.0.113.10])
 by store.inbox.example with ESMTPS id a1; Mon, 28 Dec 2026 09:15:22 +0545
Received: from relay.bulk-sender.example (unknown [198.51.100.23])
 by mx.inbox.example with SMTP id b2; Mon, 28 Dec 2026 09:15:20 +0545
Received: from office-pc ([198.51.100.99])
 by relay.bulk-sender.example with ESMTPSA id c3; Mon, 28 Dec 2026 08:31:02 +0545
Authentication-Results: mx.inbox.example;
 spf=pass smtp.mailfrom=bounce@bulk-sender.example;
 dkim=none; dmarc=fail header.from=wallet-help.example
From: "eSewa Support" <security@wallet-help.example>
Reply-To: claims@fast-reply.example
Subject: =?utf-8?B?WW91ciB3YWxsZXQgd2lsbCBiZSBibG9ja2VkIHRvZGF5?=
Date: Mon, 28 Dec 2026 08:31:00 +0545`,
  "A real newsletter": `Return-Path: <news-77@mail.letters.example>
Received: from mx.inbox.example (mx.inbox.example [203.0.113.10])
 by store.inbox.example with ESMTPS id d4; Mon, 28 Dec 2026 07:00:09 +0545
Received: from out3.letters.example (out3.letters.example [192.0.2.31])
 by mx.inbox.example with ESMTPS id e5; Mon, 28 Dec 2026 07:00:07 +0545
Received: by worker.letters.example with HTTP; Mon, 28 Dec 2026 07:00:01 +0545
Authentication-Results: mx.inbox.example;
 dkim=pass header.d=himalbooks.example;
 spf=pass smtp.mailfrom=mail.letters.example;
 dmarc=pass header.from=himalbooks.example
From: Himal Books <hello@himalbooks.example>
Subject: Five new books for the winter
Date: Mon, 28 Dec 2026 07:00:00 +0545`,
};

const make = (tag, text, className) => {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
};

function show() {
  const result = trail($("raw").value);
  for (const id of ["address", "stamps", "findings", "route"]) $(id).replaceChildren();
  $("envelope").classList.toggle("empty", Boolean(result.error));
  $("route-title").hidden = !result.stops?.length;
  if (result.error) {
    $("address").append(make("p", result.error, "who"));
    return;
  }
  const { from, replyTo, subject, stops, proof, findings } = result;
  const list = make("dl");
  list.append(make("dt", "From"), make("dd", from.name || from.address, "who"), make("dt", "Real address"), make("dd", from.address || "missing"));
  if (replyTo && replyTo.address !== from.address) list.append(make("dt", "Replies go to"), make("dd", replyTo.address));
  if (subject) list.append(make("dt", "Subject"), make("dd", subject));
  $("address").append(list);

  for (const method of ["spf", "dkim", "dmarc"]) {
    const outcome = proof[method]?.result ?? "none";
    const kind = outcome === "pass" ? "pass" : /fail|error/.test(outcome) ? "fail" : "none";
    const stamp = make("div", undefined, `stamp ${kind}`);
    stamp.append(make("span", method.toUpperCase()), make("b", outcome));
    $("stamps").append(stamp);
  }
  for (const { level, title, detail } of findings) {
    const item = make("li", undefined, level);
    item.append(make("strong", title), make("span", detail));
    $("findings").append(item);
  }

  if (!stops.length) return;
  const place = (name, note, next) => {
    const item = make("li", undefined, next && !next.locked && !next.inside ? "open" : "");
    if (next?.wait != null) item.append(make("span", duration(next.wait), "wait"));
    item.append(make("b", name || "unnamed server"));
    if (note) item.append(make("code", note));
    if (next && !next.locked && !next.inside) item.append(make("p", "not encrypted"));
    $("route").append(item);
  };
  if (stops[0].from) place(stops[0].from, stops[0].ip, stops[0]);
  stops.forEach((s, i) => {
    const next = stops[i + 1];
    const when = s.time === null ? "" : new Date(s.time).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    place(s.by, [next?.ip, when].filter(Boolean).join("  "), next);
  });
}

for (const [name, text] of Object.entries(TRIES)) {
  const button = make("button", name);
  button.type = "button";
  button.addEventListener("click", () => {
    $("raw").value = text;
    show();
    $("envelope").scrollIntoView({ block: "nearest" });
  });
  $("tries").append(button);
}
$("raw").addEventListener("input", show);
$("form").addEventListener("submit", (event) => event.preventDefault());
$("raw").value = Object.values(TRIES)[0];
show();
