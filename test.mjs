// Developed by Anuz Yadav, https://www.instagram.com/anuzz_yadu
import assert from "node:assert/strict";
import { test } from "node:test";
import { decodeWords, duration, headers, person, trail } from "./mail.js";

const mail = (...lines) => trail(lines.join("\n"));
const titles = (result) => result.findings.map((f) => f.title).join("; ");

test("joins folded lines and stops at the message", () => {
  assert.deepEqual(headers("Subject: one\r\n two\r\nFrom: a@b.example\r\n\r\nTo: not a header"), [
    { name: "subject", value: "one two" }, { name: "from", value: "a@b.example" }]);
});

test("decodes names in base64, quoted text and Nepali", () => {
  assert.equal(decodeWords("=?utf-8?B?4KSo4KSu4KS44KWN4KSk4KWH?="), "नमस्ते");
  assert.equal(decodeWords("=?iso-8859-1?Q?Caf=E9_one?= =?utf-8?q?_two?="), "Café one two");
  assert.equal(decodeWords("=?no-such-set?B?AAAA?="), "=?no-such-set?B?AAAA?=");
});

test("finds the real address, not the one in the name", () => {
  assert.deepEqual(person('"help@bank.example" <x@bad.example>'), { name: "help@bank.example", address: "x@bad.example", domain: "bad.example" });
  assert.equal(person("plain@site.example").address, "plain@site.example");
});

test("follows the route from the sender to you", () => {
  const { stops } = mail(
    "Received: from b.example (b.example [192.0.2.2]) by c.example with ESMTPS id 1; Mon, 28 Dec 2026 10:01:30 +0000",
    "Received: from a.example ([192.0.2.1]) by b.example with SMTP id 2; Mon, 28 Dec 2026 15:45:00 +0545 (NPT)",
    "From: a@a.example");
  assert.deepEqual(stops.map((s) => [s.from, s.by, s.ip, s.locked, s.wait]), [
    ["a.example", "b.example", "192.0.2.1", false, null], ["b.example", "c.example", "192.0.2.2", true, 90]]);
});

test("a failed DMARC check is called fake", () => {
  assert.match(titles(mail("Authentication-Results: mx; spf=pass smtp.mailfrom=x.example; dmarc=fail header.from=bank.example", "From: a@bank.example")), /not proven/);
});

test("proof must be about the domain you see", () => {
  const other = "Authentication-Results: mx; spf=pass smtp.mailfrom=a@bulk.example; dkim=pass header.d=bulk.example";
  assert.match(titles(mail(other, "From: a@bank.example")), /someone else/);
  assert.match(titles(mail("Authentication-Results: mx; dkim=pass header.i=@mail.bank.com.np", "From: a@bank.com.np")), /domain is real/);
  assert.match(titles(mail("Authentication-Results: mx; dkim=pass header.d=evil.com.np", "From: a@bank.com.np")), /someone else/);
});

test("a result added lower down by the sender is ignored", () => {
  const result = mail("Authentication-Results: mx; dmarc=fail header.from=bank.example", "Authentication-Results: mx; dmarc=pass header.from=bank.example", "From: a@bank.example");
  assert.equal(result.proof.dmarc.result, "fail");
});

test("borrowed names and hidden reply addresses are noticed", () => {
  assert.match(titles(mail('From: "PayPal Service" <a@shop.example>')), /Says paypal/);
  assert.match(titles(mail('From: "ceo@firm.example" <a@shop.example>')), /Two addresses/);
  assert.match(titles(mail("From: a@firm.example", "Reply-To: b@other.example")), /Replies go somewhere else/);
  assert.doesNotMatch(titles(mail("From: PayPal <service@mail.paypal.com>", "Reply-To: help@paypal.com")), /Says|Replies|really/);
});

test("times that go backwards are reported", () => {
  assert.match(titles(mail(
    "Received: from b.example by c.example with ESMTPS; Mon, 28 Dec 2026 09:00:00 +0000",
    "Received: from a.example by b.example with ESMTPS; Mon, 28 Dec 2026 10:00:00 +0000",
    "From: a@a.example")), /backwards/);
});

test("odd input gets an answer, not a crash", () => {
  assert.match(trail("").error, /Paste/);
  assert.match(trail("hello there").error, /From/);
  assert.ok(mail("From:", "Received: ;;;", "Authentication-Results:").findings.length);
  assert.equal(duration(5400), "1.5 h");
});
