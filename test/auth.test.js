const test = require("node:test");
const assert = require("node:assert/strict");
const auth = require("../server/auth");

test("密码使用 scrypt 加盐并可以校验", async () => {
  const first = await auth.hashPassword("password123");
  const second = await auth.hashPassword("password123");
  assert.notEqual(first, second);
  assert.match(first, /^scrypt\$[0-9a-f]+\$[0-9a-f]+$/);
  assert.equal(await auth.verifyPassword("password123", first), true);
  assert.equal(await auth.verifyPassword("wrong-password", first), false);
  assert.equal(await auth.verifyPassword("password123", "broken"), false);
});

test("注册参数校验", () => {
  assert.equal(auth.validateRegistration({ username: "ab", password: "password123" }).ok, false);
  assert.equal(auth.validateRegistration({ username: "A B", password: "password123" }).ok, false);
  assert.equal(auth.validateRegistration({ username: "valid_user", password: "short" }).ok, false);
  const invalidName = auth.validateRegistration({
    username: "valid_user",
    displayName: "坏\u0000名字",
    password: "password123"
  });
  assert.equal(invalidName.ok, false);
  const result = auth.validateRegistration({
    username: " Valid_User ",
    displayName: "  夜行   侦探 ",
    password: "password123"
  });
  assert.equal(result.ok, true);
  assert.equal(result.username, "valid_user");
  assert.equal(result.displayName, "夜行 侦探");
  const defaultName = auth.validateRegistration({
    username: "a_very_long_username",
    password: "password123"
  });
  assert.equal(defaultName.ok, true);
  assert.equal(defaultName.displayName.length, 12);
});

test("昵称与 cookie 解析", () => {
  assert.deepEqual(auth.validateDisplayName("  A   B  "), { ok: true, value: "A B" });
  assert.equal(auth.validateDisplayName("").ok, false);
  assert.equal(auth.validateDisplayName("1234567890123").ok, false);
  assert.deepEqual(auth.parseCookies("a=1; b=hello%20world"), { a: "1", b: "hello world" });
  assert.deepEqual(auth.parseCookies("broken; c=%E4%BD%A0"), { c: "你" });
});

test("登录失败次数达到上限后会暂时锁定", () => {
  const key = "test-ip|test-user";
  auth.clearLoginFailures(key);
  for (let index = 0; index < 5; index += 1) {
    assert.equal(auth.checkLoginRate(key).blocked, false);
    auth.recordLoginFailure(key);
  }
  assert.equal(auth.checkLoginRate(key).blocked, true);
  auth.clearLoginFailures(key);
  assert.equal(auth.checkLoginRate(key).blocked, false);
});
