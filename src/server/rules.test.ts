import { afterAll, expect, mock, test } from "bun:test";
import fs from "fs";
import os from "os";
import path from "path";
import { PassThrough, Readable } from "stream";

// The rules AGENTS.md used to leave to review, tested by loading the plugin against a fake
// Sharkord and calling its actions and routes as Sharkord would. The SDK's enums are stubbed,
// so the test runs before `bun run setup`, as CI and `scripts/check.sh --quick` run it.
const names = (...keys: string[]) => Object.fromEntries(keys.map((key) => [key, key]));
const Permission = names("UPLOAD_FILES", "MANAGE_STORAGE");

mock.module("@sharkord/plugin-sdk", () => ({
  Permission,
  ChannelPermission: names("VIEW_CHANNEL", "SEND_MESSAGES"),
  FileSaveType: names("MESSAGE"),
  PluginSlot: names("CHAT_ACTIONS"),
}));

const { onLoad, onUnload } = await import("./index");

const UPLOADER = 1;
const OTHER = 2;
const ADMIN = 9;

type Action = { requiresNativePermission?: string; executes: (invoker: { userId: number }, payload: any) => Promise<any> };
type Route = (req: any, res: any, auth: { userId?: number }) => Promise<void> | void;

const dataPath = fs.mkdtempSync(path.join(os.tmpdir(), "temp-share-"));
const actions = new Map<string, Action>();
const routes = new Map<string, Route>();
const tasks = new Map<string, { intervalMs: number; executes: () => Promise<void> }>();
const sent: { channelId: number; parentMessageId?: number }[] = [];
let canPost = true;
// channel 5 is a server channel, 6 a direct message (channels.get never returns one); message 40
// starts a thread in 5, 41 is a reply in it, and 42 is in another channel
const CHANNEL = 5;
const DM = 6;
const messages: Record<number, { id: number; channelId: number; parentMessageId: number | null }> = {
  40: { id: 40, channelId: CHANNEL, parentMessageId: null },
  41: { id: 41, channelId: CHANNEL, parentMessageId: 40 },
  42: { id: 42, channelId: 7, parentMessageId: null },
};

const ctx = {
  dataPath,
  pluginId: "temp-share",
  settings: {
    register: async (list: readonly { key: string; defaultValue: unknown }[]) => {
      const values: Record<string, unknown> = Object.fromEntries(list.map((s) => [s.key, s.defaultValue]));

      return { get: (key: string) => values[key], set: (key: string, value: unknown) => (values[key] = value) };
    },
  },
  storage: { list: async () => [], set: async () => {}, delete: async () => {} },
  logger: { log: () => {}, error: () => {} },
  ui: { enable: () => {} },
  hooks: { onBeforeFileSave: () => {} },
  events: { on: () => {} },
  push: { toAll: () => {} },
  tasks: { register: (task: { name: string; intervalMs: number; executes: () => Promise<void> }) => tasks.set(task.name, task) },
  channels: { get: async (channelId: number) => (channelId === CHANNEL ? { id: CHANNEL, name: "files" } : undefined) },
  actions: { register: (action: Action & { name: string }) => actions.set(action.name, action) },
  http: {
    get: (route: string, handler: Route) => routes.set(`GET ${route}`, handler),
    post: (route: string, handler: Route) => routes.set(`POST ${route}`, handler),
  },
  permissions: {
    userCanInChannel: async () => canPost,
    userCan: async (userId: number, permission: string) => permission === Permission.MANAGE_STORAGE && userId === ADMIN,
  },
  messages: {
    send: async (channelId: number, _content: string, options: { parentMessageId?: number }) => {
      sent.push({ channelId, parentMessageId: options.parentMessageId });

      return { messageId: 1 };
    },
    get: async (messageId: number) => messages[messageId],
    setComponents: async () => {},
    edit: async () => {},
  },
};

await onLoad(ctx as never);

afterAll(() => {
  onUnload({ logger: ctx.logger } as never);
  fs.rmSync(dataPath, { recursive: true, force: true });
});

const act = (name: string, userId: number, payload: object) => actions.get(name)!.executes({ userId }, payload);

const call = async (route: string, url: string, { userId, body = "" }: { userId?: number; body?: string } = {}) => {
  const req = Object.assign(Readable.from(body ? [Buffer.from(body)] : []), { url, headers: {} });
  const res = Object.assign(new PassThrough(), {
    status: 0,
    headers: {} as Record<string, string>,
    writeHead(status: number, headers: Record<string, string> = {}) {
      res.status = status;
      res.headers = headers;

      return res;
    },
  });

  await routes.get(route)!(req, res, { userId });

  return { status: res.status, headers: res.headers, body: Buffer.concat(await res.toArray()).toString() };
};

const upload = async (name: string, content: string) => {
  const { token } = await act("start", UPLOADER, { name, channelId: 5, size: content.length, hours: 1, downloads: 3 });
  const chunk = await call("POST /chunk/*", `/chunk/${token}?offset=0`, { userId: UPLOADER, body: content });

  expect(chunk.status).toBe(200);

  return token as string;
};

test("a share's token is 18 random bytes, and is its file's only name on disk", async () => {
  const a = await upload("../../etc/passwd", "one");
  const b = await upload("..\\boot.ini", "two");

  expect(a).not.toBe(b);
  for (const token of [a, b]) expect(Buffer.from(token, "base64url").length).toBe(18);
  expect(fs.readdirSync(path.join(dataPath, "files")).sort()).toEqual([a, b].sort());
  expect(fs.readdirSync(dataPath)).toEqual(["files"]);
});

test("files are served only as downloads", async () => {
  const token = await upload("page.html", "<script>alert(1)</script>");
  const press = await call("POST /d/*", `/d/${token}`);

  expect(press.status).toBe(303);

  const file = await call("GET /f/*", press.headers.Location!);

  expect(file.status).toBe(200);
  expect(file.headers["Content-Type"]).toBe("application/octet-stream");
  expect(file.headers["Content-Disposition"]).toStartWith("attachment;");
  expect(file.headers["X-Content-Type-Options"]).toBe("nosniff");
  expect(file.body).toBe("<script>alert(1)</script>");
});

test("the download page escapes the name, under a CSP that allows nothing but its own form", async () => {
  const token = await upload("<img src=x onerror=alert(1)>.txt", "x");
  const page = await call("GET /d/*", `/d/${token}`);

  expect(page.body).not.toContain("<img");
  expect(page.body).toContain("&#60;img src=x onerror=alert(1)&#62;.txt");
  expect(page.headers["Content-Security-Policy"]).toBe("default-src 'none'; style-src 'unsafe-inline'; form-action 'self'");
});

test("starting needs UPLOAD_FILES and the channel; only the uploader sends chunks, in order", async () => {
  expect(actions.get("start")!.requiresNativePermission).toBe(Permission.UPLOAD_FILES);

  canPost = false;
  await expect(act("start", UPLOADER, { name: "a", channelId: 5, size: 4, hours: 1, downloads: 1 })).rejects.toThrow(
    "cannot post",
  );
  canPost = true;

  const { token } = await act("start", UPLOADER, { name: "a", channelId: 5, size: 4, hours: 1, downloads: 1 });

  expect((await call("POST /chunk/*", `/chunk/${token}?offset=0`, { userId: OTHER, body: "ab" })).status).toBe(404);
  expect((await call("POST /chunk/*", `/chunk/${token}?offset=2`, { userId: UPLOADER, body: "cd" })).status).toBe(409);
  expect((await call("POST /chunk/*", `/chunk/${token}?offset=0`, { userId: UPLOADER, body: "ab" })).status).toBe(200);
  expect((await call("POST /chunk/*", `/chunk/${token}?offset=2`, { userId: UPLOADER, body: "cd" })).status).toBe(200);
});

test("only the uploader or MANAGE_STORAGE deletes a share; only MANAGE_STORAGE lists them", async () => {
  expect(actions.get("list")!.requiresNativePermission).toBe(Permission.MANAGE_STORAGE);

  const listed = async () => (await act("list", ADMIN, {})).shares.map((s: { token: string }) => s.token);
  const mine = await upload("mine", "x");
  const theirs = await upload("theirs", "y");

  await expect(act("delete", OTHER, { token: mine })).rejects.toThrow("Only the uploader");
  expect(await listed()).toContain(mine);

  await act("delete", UPLOADER, { token: mine });
  await act("delete", ADMIN, { token: theirs });
  expect(await listed()).not.toContain(mine);
  expect(await listed()).not.toContain(theirs);
});

test("a direct message is refused before any upload, and a card follows the composer into a thread", async () => {
  const start = (extra: object) =>
    act("start", UPLOADER, { name: "a", channelId: CHANNEL, size: 1, hours: 1, downloads: 1, ...extra });

  await expect(start({ channelId: DM })).rejects.toThrow("server channel");
  // a reply, a message in another channel, a missing message and a non-number are not threads
  for (const parentMessageId of [41, 42, 99, "40"]) {
    await expect(start({ parentMessageId })).rejects.toThrow("thread was not found");
  }

  const { token } = await start({ parentMessageId: 40 });

  sent.length = 0;
  expect((await call("POST /chunk/*", `/chunk/${token}?offset=0`, { userId: UPLOADER, body: "x" })).status).toBe(200);
  expect(sent).toEqual([{ channelId: CHANNEL, parentMessageId: 40 }]);
});

test("the sweep is a Sharkord task, so it stops with the plugin", () => {
  expect(tasks.get("sweep")?.intervalMs).toBe(60_000);
});
