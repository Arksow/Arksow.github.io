import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, readdir, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { buildSite } from "./build-site.mjs";

test("publishes only approved pages and media, never environment files", async t => {
  const root = await mkdtemp(join(tmpdir(), "portfolio-build-"));
  t.after(() => rm(root, { recursive: true }));
  for (const folder of ["Images", "Videos", "birdpop/privacy"]) {
    await mkdir(join(root, folder), { recursive: true });
  }
  for (const file of ["index.html", "work.html", "projects.html", "portfolio.css", "chatbot.js", "chatbot.css", "birdpop/privacy/index.html", "Images/Test.png", "Videos/Test.mp4"]) {
    await writeFile(join(root, file), "public fixture");
  }
  for (const file of [".env", ".env.example", "Images/.env", "Images/Thumbs.db", "Videos/.env.production"]) {
    await writeFile(join(root, file), "private fixture");
  }
  await symlink(join(root, ".env"), join(root, "Images/Secret.png"));
  const output = await buildSite(root);
  assert.deepEqual((await readdir(join(output, "Images"))).sort(), ["Test.png"]);
  assert.deepEqual(await readdir(join(output, "Videos")), ["Test.mp4"]);
  assert.equal(await readFile(join(output, "birdpop/privacy/index.html"), "utf8"), "public fixture");
  assert.equal((await readdir(output)).some(name => name.startsWith(".env")), false);
  await writeFile(join(output, ".env"), "stale private fixture");
  await buildSite(root);
  assert.equal((await readdir(output)).includes(".env"), false);
});

test("does not overwrite an unrelated dist directory", async t => {
  const root = await mkdtemp(join(tmpdir(), "portfolio-build-"));
  t.after(() => rm(root, { recursive: true }));
  await mkdir(join(root, "dist"));
  await writeFile(join(root, "dist/keep.txt"), "keep");
  await assert.rejects(buildSite(root), /Refusing to replace/);
  assert.equal(await readFile(join(root, "dist/keep.txt"), "utf8"), "keep");
});
