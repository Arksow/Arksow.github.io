import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

const source = await readFile(new URL("../chatbot.js", import.meta.url), "utf8");

function assistant() {
  let titles = Array.from({ length: 8 }, (_, index) => `Project ${index + 1}`);
  let fail = false;
  const requests = [];
  const context = vm.createContext({
    URL, setTimeout,
    location: { protocol: "https:" },
    document: { baseURI: "https://example.com/", readyState: "loading", addEventListener() {} },
    async fetch(url, options) {
      requests.push({ url, options });
      if (fail) throw new Error("Offline");
      return { ok: true, async text() { return JSON.stringify(url.endsWith("projects.html") ? titles : []); } };
    },
    DOMParser: class {
      parseFromString(html) {
        const names = JSON.parse(html);
        return {
          querySelector() { return null; },
          querySelectorAll(selector) {
            if (selector !== "#projects .project-card") return [];
            return names.map(title => ({
              querySelector(selector) {
                if (selector === "h3") return { textContent: title };
                if (selector === "img") return null;
                return { textContent: "A portfolio app" };
              },
              querySelectorAll(selector) {
                return selector === "a[href]" ? [{ textContent: "Play Game", getAttribute() { return "https://example.com/play"; } }] : [];
              },
            }));
          },
        };
      }
    },
  });
  vm.runInContext(source.replace("  if (document.readyState", "  globalThis.testAssistant = { buildKnowledge, createAnswer, state };\n  if (document.readyState"), context);
  return { api: context.testAssistant, requests, setTitles(value) { titles = value; }, setOffline() { fail = true; } };
}

test("project, app, and playable lists include results beyond six", async () => {
  const { api } = assistant();
  await api.buildKnowledge();
  for (const query of ["List projects", "What apps do you have?", "Show playable games"]) {
    assert.equal(api.createAnswer(query).results.length, 8, query);
  }
});

test("refresh fetches every page without cache and replaces old projects", async () => {
  const bot = assistant();
  await bot.api.buildKnowledge();
  bot.setTitles(["Moneyline", "New App"]);
  await bot.api.buildKnowledge();
  assert.deepEqual(Array.from(bot.api.createAnswer("List projects").results, item => item.title), ["Moneyline", "New App"]);
  assert.equal(bot.api.state.indexedPages, 3);
  assert.equal(bot.requests.length, 6);
  assert.ok(bot.requests.every(request => request.options.cache === "no-store"));
});

test("a failed refresh retains the last complete project index", async () => {
  const bot = assistant();
  await bot.api.buildKnowledge();
  bot.setOffline();
  await assert.rejects(bot.api.buildKnowledge(), /Unable to refresh/);
  assert.equal(bot.api.createAnswer("List projects").results.length, 8);
});
