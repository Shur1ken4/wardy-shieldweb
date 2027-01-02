// A site's signing key must stay the same from build to build.

import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, readdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { signAgentFacts } from "../../scripts/generate_agent_facts.mjs";

const ROOT = path.resolve(new URL("../..", import.meta.url).pathname);

async function makeSite() {
  const root = await mkdtemp(path.join(os.tmpdir(), "wardy-sign-"));
  const dir = path.join(root, "my-shop");
  await mkdir(dir);
  await writeFile(path.join(dir, "agent-manifest.json"), "{}");
  await writeFile(path.join(dir, "shop.network.json"), "{}");
  const site = {
    dir, origin: "https://shop.example", did: "did:web:shop.example:shop", issuer: "did:web:shop.example",
    brand: "Shop", owner: "Shop", networkFile: "shop.network.json", networkName: "shop", description: "", capabilities: [],
  };
  const options = { keyDir: path.join(root, "keys"), env: {} };
  const facts = () => readFile(path.join(dir, ".well-known/agent-facts.json"), "utf8");
  const edit = (text) => writeFile(path.join(dir, "agent-manifest.json"), text);
  return { site, options, facts, edit, keyFile: path.join(options.keyDir, "my-shop.key") };
}
const keyOf = (facts) => JSON.parse(facts).publicKeyJwk.x;

test("1. The key survives a content change, and an unchanged site is not signed again", async () => {
  const { site, options, facts, edit, keyFile } = await makeSite();
  await signAgentFacts(site, { ...options, newKey: true });
  const first = await facts();
  assert.equal("d" in JSON.parse(first).publicKeyJwk, false, "the private part is never published");
  if (process.platform !== "win32") assert.equal((await stat(keyFile)).mode & 0o777, 0o600);

  assert.equal(await signAgentFacts(site, options), "unchanged");
  assert.equal(await facts(), first);

  await edit('{"v":2}');
  assert.equal(await signAgentFacts(site, options), "signed");
  assert.notEqual(await facts(), first);
  assert.equal(keyOf(await facts()), keyOf(first));
});

test("2. Without the right key nothing is signed and nothing is written", async () => {
  const { site, options, facts, edit, keyFile } = await makeSite();
  await assert.rejects(signAgentFacts(site, options), /no signing key/);
  await signAgentFacts(site, { ...options, newKey: true });
  const first = await facts();
  const good = await readFile(keyFile, "utf8");
  await edit('{"v":2}');

  await rename(keyFile, `${keyFile}.away`);
  await assert.rejects(signAgentFacts(site, options), /no signing key/);

  const other = await makeSite();
  await signAgentFacts(other.site, { ...other.options, newKey: true });
  await writeFile(keyFile, await readFile(other.keyFile, "utf8"));
  await assert.rejects(signAgentFacts(site, options), /not the one/);

  const broken = good.replace('"OKP"', '"???"');
  await writeFile(keyFile, broken);
  await assert.rejects(signAgentFacts(site, options), (err) => /not a valid/.test(err.message) && !err.message.includes(JSON.parse(good).d));
  assert.equal(await facts(), first);

  assert.equal(await signAgentFacts(site, { ...options, env: { WARDY_SIGNING_KEY_MY_SHOP: good } }), "signed");
  assert.equal(keyOf(await facts()), keyOf(first));
});

test("3. Replacing a key on purpose keeps the old one", async () => {
  const { site, options, facts } = await makeSite();
  await signAgentFacts(site, { ...options, newKey: true });
  const first = keyOf(await facts());
  await signAgentFacts(site, { ...options, newKey: true });
  assert.notEqual(keyOf(await facts()), first);
  assert.equal((await readdir(options.keyDir)).length, 2);
});

test("4. Key files can't be committed", () => {
  for (const file of [".signing-keys/shieldweb.key", ".signing-keys/demo-merchant.123.old.key"]) {
    assert.equal(execFileSync("git", ["check-ignore", file], { cwd: ROOT, encoding: "utf8" }).trim(), file);
  }
});
