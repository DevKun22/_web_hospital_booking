import assert from "node:assert/strict";
import test from "node:test";

import {
  applySessionOutcome,
  checkPatientSession,
  initialSessionSnapshot,
  loadOptionalPatientSession,
  type SessionSnapshot,
} from "../patient-session-client";
import type { PatientUser } from "../patient-portal-types";

const user = { id: "p1", fullName: "Người khám A", email: "a@example.test" } as PatientUser;

const withFetch = async (response: () => Response | Promise<Response>, run: () => Promise<void>) => {
  const original = globalThis.fetch;
  globalThis.fetch = (async () => response()) as typeof fetch;
  try {
    await run();
  } finally {
    globalThis.fetch = original;
  }
};

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

test("phiên còn hạn: trả người dùng", async () => {
  await withFetch(() => json(200, { success: true, data: user }), async () => {
    assert.deepEqual(await checkPatientSession(), { kind: "user", user });
  });
});

test("khách trả 200 với data null: chưa đăng nhập, không phải lỗi", async () => {
  await withFetch(() => json(200, { success: true, data: null }), async () => {
    assert.deepEqual(await checkPatientSession(), { kind: "signed-out" });
    assert.equal(await loadOptionalPatientSession(), null);
  });
});

test("401 mới là đã đăng xuất", async () => {
  await withFetch(() => json(401, { success: false, message: "Vui lòng đăng nhập" }), async () => {
    assert.deepEqual(await checkPatientSession(), { kind: "signed-out" });
  });
});

test("lỗi máy chủ, 403 và mất mạng không phải đăng xuất", async () => {
  for (const status of [500, 502, 503, 403, 404]) {
    await withFetch(() => json(status, { success: false, message: "lỗi" }), async () => {
      assert.deepEqual(await checkPatientSession(), { kind: "unavailable" }, `HTTP ${status}`);
    });
  }
  await withFetch(
    () => {
      throw new TypeError("Failed to fetch");
    },
    async () => {
      assert.deepEqual(await checkPatientSession(), { kind: "unavailable" });
    },
  );
});

test("một lần không hỏi được không làm mất người dùng đang đăng nhập", () => {
  const signedIn: SessionSnapshot = { user, unavailable: false };
  assert.deepEqual(applySessionOutcome(signedIn, { kind: "unavailable" }), { user, unavailable: false });
  assert.deepEqual(applySessionOutcome(signedIn, { kind: "signed-out" }), { user: null, unavailable: false });
  assert.deepEqual(applySessionOutcome(signedIn, { kind: "user", user }), signedIn);
});

test("lần kiểm tra đầu không trả lời: báo cho giao diện cho thử lại, không coi là đăng xuất", () => {
  assert.deepEqual(applySessionOutcome(initialSessionSnapshot, { kind: "unavailable" }), { user: null, unavailable: true });
  // Thử lại thành công thì hết trạng thái "chưa biết".
  assert.deepEqual(applySessionOutcome({ user: null, unavailable: true }, { kind: "user", user }), { user, unavailable: false });
  assert.deepEqual(applySessionOutcome({ user: null, unavailable: true }, { kind: "signed-out" }), { user: null, unavailable: false });
});
