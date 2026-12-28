// Reads the headers of an email: the route it took and the proof of who sent it.
// Developed by Anuz Yadav, https://www.instagram.com/anuzz_yadu
import { parse } from "./tldts.js";

/** Headers in order, with folded lines joined back together. */
export function headers(text) {
  const list = [];
  for (const line of text.replace(/\r\n?/g, "\n").replace(/^\s+/, "").split("\n")) {
    if (!line.trim()) break;
    if (/^[ \t]/.test(line) && list.length) list.at(-1).value += ` ${line.trim()}`;
    else {
      const match = line.match(/^([!-9;-~]+)[ \t]*:\s*(.*)$/);
      if (match) list.push({ name: match[1].toLowerCase(), value: match[2] });
      else if (!list.length && /^From /.test(line)) continue;
      else if (!list.length) return [];
    }
  }
  return list;
}

/** RFC 2047 words such as =?utf-8?B?...?= back to readable text. */
export function decodeWords(text) {
  return text.replace(/(=\?[^?]+\?[bq]\?[^?]*\?=)\s+(?==\?)/gi, "$1").replace(/=\?([^?]+)\?([bq])\?([^?]*)\?=/gi, (whole, charset, kind, data) => {
    try {
      const raw = kind.toLowerCase() === "b" ? atob(data)
        : data.replace(/_/g, " ").replace(/=([0-9a-f]{2})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
      return new TextDecoder(charset.split("*")[0]).decode(Uint8Array.from(raw, (c) => c.charCodeAt(0)));
    } catch {
      return whole;
    }
  });
}

/** "Name <user@site>" to its parts. */
export function person(value = "") {
  const angle = value.match(/<\s*([^<>\s]*@[^<>\s]+)\s*>[^<]*$/);
  const address = (angle?.[1] ?? value.match(/[^\s<>"(),;:]+@[^\s<>"(),;:]+/)?.[0] ?? "").toLowerCase();
  const name = angle ? decodeWords(value.slice(0, value.lastIndexOf("<")).trim().replace(/^"(.*)"$/, "$1")) : "";
  return { name, address, domain: address.split("@")[1] ?? "" };
}

/** The part of a host name that someone registered. */
export const owner = (host) => parse(host).domain ?? host;

const LOCAL = /^(10\.|127\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1$|f[cd]|fe80)/i;

/** One "Received" line to a stop on the route. */
function stop(value) {
  const cut = value.lastIndexOf(";");
  const body = (cut > 0 ? value.slice(0, cut) : value).replace(/\s+/g, " ");
  const time = cut > 0 ? Date.parse(value.slice(cut + 1).replace(/\([^)]*\)/g, "").trim()) : NaN;
  const from = body.match(/^from\s+(\S+)/i)?.[1] ?? "";
  const claimed = from.replace(/^\[|\]$/g, "");
  const ip = body.slice(0, body.search(/\sby\s/i) + 1 || undefined).match(/\[(?:IPv6:)?([\da-f.:]+)\]/i)?.[1] ?? "";
  const proto = body.match(/\bwith\s+([a-z0-9]+)/i)?.[1]?.toUpperCase() ?? "";
  return {
    from: claimed,
    ip,
    by: body.match(/(?:^|\s)by\s+(\S+)/i)?.[1] ?? "",
    time: Number.isNaN(time) ? null : time,
    // RFC 3848: the S in ESMTPS means the line was encrypted.
    locked: /^(UTF8)?(E?SMTPS|ESMTPSA|LMTPSA?)$/.test(proto) || /\bTLS|cipher=/i.test(body),
    inside: !claimed || LOCAL.test(ip) || /^(HTTP|HTTPS|LOCAL|MAPI|LMTP)$/.test(proto),
  };
}

function verdicts(value = "") {
  const clean = value.replace(/\([^)]*\)/g, " ");
  const result = {};
  for (const method of ["spf", "dkim", "dmarc"]) {
    const all = [...clean.matchAll(new RegExp(`(?:^|[;\\s])${method}\\s*=\\s*([a-z]+)([^;]*)`, "gi"))];
    const best = all.find((m) => m[1].toLowerCase() === "pass") ?? all[0];
    if (!best) continue;
    const domain = best[2].match(method === "spf" ? /smtp\.(?:mailfrom|helo)\s*=\s*"?([^\s;"]+)/i : method === "dkim" ? /header\.[di]\s*=\s*"?@?([^\s;"]+)/i : /header\.from\s*=\s*"?([^\s;"]+)/i)?.[1] ?? "";
    result[method] = { result: best[1].toLowerCase(), domain: domain.toLowerCase().split("@").at(-1) };
  }
  return result;
}

const BRANDS = ["esewa", "khalti", "google", "facebook", "instagram", "whatsapp", "paypal", "microsoft", "apple", "amazon", "netflix", "dhl", "fedex", "linkedin", "binance"];

/** Returns { error } or everything the page needs to draw. */
export function trail(text) {
  const list = headers(text);
  const get = (name) => list.find((h) => h.name === name)?.value;
  if (!text.trim()) return { error: "Paste the headers of an email to follow its route." };
  if (get("from") === undefined) return { error: "No \"From\" line found. Copy the full headers, starting from the first line." };

  const from = person(get("from"));
  const replyTo = get("reply-to") ? person(get("reply-to")) : null;
  const bounce = get("return-path") ? person(get("return-path")) : null;
  // Servers add lines at the top, so the list is read backwards to follow the journey.
  const stops = list.filter((h) => h.name === "received").map((h) => stop(h.value)).reverse();
  stops.forEach((s, i) => {
    const last = stops.slice(0, i).findLast((p) => p.time !== null);
    s.wait = s.time !== null && last ? Math.round((s.time - last.time) / 1000) : null;
  });
  // Only the first result is from your own mail server. Lower ones could be written by the sender.
  const proof = verdicts(get("authentication-results") ?? get("arc-authentication-results"));

  const findings = [];
  const add = (level, title, detail) => findings.push({ level, title, detail });
  const site = owner(from.domain);

  const dmarc = proof.dmarc?.result;
  const aligned = ["spf", "dkim"].find((m) => proof[m]?.result === "pass" && proof[m].domain && owner(proof[m].domain) === site);
  if (!from.address) add("danger", "No sender address", "The From line is empty or broken. Real mail programs never send that.");
  else if (dmarc === "fail") add("danger", "The sender is not proven", `This message says it is from ${from.domain}, but it failed that domain's own check. Treat it as fake.`);
  else if (dmarc === "pass" || aligned) add("good", "The domain is real", `Your mail server confirmed that ${from.domain} sent this. Check that the name itself is the one you expect.`);
  else if (!Object.keys(proof).length) add("care", "No proof either way", "There are no results from a mail server here, so the sender could be anyone.");
  else add("care", "The proof is for someone else", `The checks do not cover ${from.domain}, the name you see.`);

  const inName = from.name.match(/[^\s<>"]+@([^\s<>"]+)/);
  if (inName && owner(inName[1].toLowerCase()) !== site) add("danger", "Two addresses in one name", `The name shows ${inName[0]}, but the real address is ${from.address}.`);
  const brand = BRANDS.find((b) => new RegExp(`\\b${b}\\b`, "i").test(from.name));
  if (brand && !site.split(".")[0].split("-").includes(brand)) add("danger", `Says ${brand}, sent from ${site}`, "Anyone can type any name in front of an address. The address is what counts.");
  else if (brand && site.split(".")[0] !== brand) add("care", `Is ${site} really ${brand}?`, "The name is part of a longer domain that anyone could register.");
  if (replyTo?.domain && owner(replyTo.domain) !== site) add("care", "Replies go somewhere else", `If you answer, your message goes to ${replyTo.address}.`);
  if (bounce?.domain && owner(bounce.domain) !== site) add("note", "Sent through another company", `Failed deliveries go to ${owner(bounce.domain)}. Newsletters often work this way.`);
  if (stops.some((s) => !s.locked && !s.inside)) add("care", "Part of the trip was not encrypted", "At least one server passed it on in the open.");
  if (stops.some((s) => s.wait !== null && s.wait < -60)) add("care", "The clock runs backwards", "A later stop has an earlier time. A server's clock is wrong, or a line was made up.");
  const slow = stops.find((s) => s.wait > 1800);
  if (slow) add("note", "A long wait on the way", `It waited ${duration(slow.wait)} before ${slow.by || "one server"} took it.`);

  return { from, replyTo, bounce, subject: decodeWords(get("subject") ?? ""), stops, proof, findings };
}

export function duration(seconds) {
  const s = Math.abs(seconds);
  const sign = seconds < 0 ? "−" : "";
  if (s < 60) return `${sign}${s} s`;
  if (s < 3600) return `${sign}${Math.round(s / 60)} min`;
  if (s < 172800) return `${sign}${Math.round(s / 360) / 10} h`;
  return `${sign}${Math.round(s / 86400)} days`;
}
