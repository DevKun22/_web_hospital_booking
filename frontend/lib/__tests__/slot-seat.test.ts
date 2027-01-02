import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { followUpHref, resolveUrlPrefill } from "../../features/booking/prefill";
import { bookingReducer } from "../../features/booking/reducer";
import { createInitialState, type BookingCatalog } from "../../features/booking/model";
import type { DoctorProfile } from "../types";
import { nextSeatText, queueText, seatLine, seatsLeftText, slotHours, slotLengthText } from "../slot-seat";

const shared = { startTime: "08:00", endTime: "09:00", capacity: 4, remaining: 2, nextSeat: { queueNumber: 3, startTime: "08:30", endTime: "08:45" } };
const single = { startTime: "08:00", endTime: "08:30", capacity: 1, remaining: 1, nextSeat: null };

describe("khung giờ nhận nhiều người", () => {
  it("nói giờ của khung, số chỗ và chỗ sẽ nhận cho cả khung nhiều người lẫn khung một người", () => {
    assert.equal(slotHours(shared), "08:00–09:00");
    assert.equal(seatsLeftText(shared), "Còn 2 chỗ");
    assert.equal(nextSeatText(shared), "số 3, khám khoảng 08:30");
    assert.equal(slotHours(single), "08:00–08:30");
    assert.equal(seatsLeftText(single), "1 người");
    assert.equal(seatLine(shared), "Bạn nhận số 3, khám khoảng 08:30");
    assert.equal(seatLine(single), "Khung riêng cho một người");
    assert.equal(slotLengthText([single, single]), "Mỗi khung 30 phút");
    assert.equal(slotLengthText([single, shared]), "");
    assert.equal(nextSeatText(single), "");
    assert.equal(queueText({ queueNumber: 3, startTime: "08:30" }), "Số thứ tự 3 · dự kiến khám lúc 08:30");
    assert.equal(queueText({ queueNumber: null, startTime: "08:30" }), "");
  });
});

describe("đặt lịch tái khám", () => {
  const offer = {
    recordId: "r1", date: "2027-01-20", note: null, doctor: { id: "dr1", fullName: "BS. An", departmentId: "d1" },
    patientName: "Bé Na", dependentProfileId: "dep1", appointment: null, canBook: true,
  };
  const catalog = { departments: [], packages: [], doctors: [{ id: "dr1", department: { id: "d1" } } as DoctorProfile] } satisfies BookingCatalog;
  const open = (today: string) => resolveUrlPrefill(new URLSearchParams(followUpHref(offer, today).split("?")[1]), catalog);

  it("liên kết mở đúng bác sĩ, đúng người, đúng ngày hẹn; ngày đã qua thì mở từ hôm nay", () => {
    const state = bookingReducer(createInitialState(), { type: "url_applied", prefill: open("2027-01-02") });
    assert.equal(state.step, "schedule");
    assert.deepEqual([state.selection.doctorId, state.selection.dependentId, state.selection.followUpRecordId, state.draft.date], ["dr1", "dep1", "r1", "2027-01-20"]);
    assert.equal(open("2027-01-25").date, "2027-01-25");
  });

  it("đổi sang người khác hoặc mở liên kết đặt lịch thường thì không còn gắn lời hẹn", () => {
    const state = bookingReducer(createInitialState(), { type: "url_applied", prefill: open("2027-01-02") });
    assert.equal(bookingReducer(state, { type: "person_chosen", dependentId: "dep1", patch: {} }).selection.followUpRecordId, "r1");
    assert.equal(bookingReducer(state, { type: "person_chosen", dependentId: "", patch: {} }).selection.followUpRecordId, "");
    const plain = resolveUrlPrefill(new URLSearchParams("doctorId=dr1&departmentId=d1"), catalog);
    assert.equal(bookingReducer(state, { type: "url_applied", prefill: plain }).selection.followUpRecordId, "");
  });
});
