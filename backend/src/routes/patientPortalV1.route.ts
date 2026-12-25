import { Router } from "express";
import {
  cancelPatientAppointmentHandler,
  reschedulePatientAppointmentHandler,
  confirmPatientAccountDeletionHandler,
  requestPatientAccountDeletionHandler,
  downloadPatientMedicalFileHandler,
  getPatientAppointmentHandler,
  getPatientInvoiceHandler,
  declinePatientSupplementHandler,
  getPatientMedicalRecordHandler,
  getPatientPrescriptionHandler,
  getPatientProfileHandler,
  getPatientOverviewHandler,
  listPatientAppointmentsHandler,
  listPatientInvoicesHandler,
  listPatientMedicalRecordsHandler,
  listPatientPrescriptionsHandler,
  updatePatientProfileHandler,
} from "../controllers/patientPortalV1.controller.js";
import { authPatient } from "../middlewares/patientAuth.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import {
  archivePatientDependentHandler,
  createPatientDependentHandler,
  listPatientDependentsHandler,
  updatePatientDependentHandler,
} from "../controllers/patientDependent.controller.js";
import {
  patientAccountDeletionConfirmSchema,
  patientCancelAppointmentSchema,
  patientRescheduleAppointmentSchema,
  patientDependentCreateSchema,
  patientDependentUpdateSchema,
  patientProfileUpdateSchema,
} from "../validations/patientV1.validation.js";
import {
  createPatientPaymentHandler,
  getPatientPaymentCapabilitiesHandler,
  getPatientPaymentHandler,
} from "../controllers/patientPaymentV1.controller.js";
import { createPaymentTransactionSchema } from "../validations/payment.validation.js";
import {
  createPatientAppointmentReviewHandler,
  getPatientAppointmentReviewHandler,
} from "../controllers/review.controller.js";
import { createAppointmentReviewSchema } from "../validations/review.validation.js";
import { limitMedicalFileDownload } from "../middlewares/resourceConcurrency.middleware.js";

const router = Router();
router.use(authPatient);

router.get("/", getPatientProfileHandler);
router.patch("/", validate(patientProfileUpdateSchema), updatePatientProfileHandler);
// Xóa tài khoản (đóng và ẩn danh): gửi OTP tới email của tài khoản, rồi xác nhận bằng mã đó.
router.post("/account-deletion/otp", requestPatientAccountDeletionHandler);
router.post("/account-deletion/confirm", validate(patientAccountDeletionConfirmSchema), confirmPatientAccountDeletionHandler);
router.get("/dependents", listPatientDependentsHandler);
router.post(
  "/dependents",
  validate(patientDependentCreateSchema),
  createPatientDependentHandler,
);
router.patch(
  "/dependents/:id",
  validate(patientDependentUpdateSchema),
  updatePatientDependentHandler,
);
router.delete("/dependents/:id", archivePatientDependentHandler);
router.get("/overview", getPatientOverviewHandler);
router.get("/appointments", listPatientAppointmentsHandler);
router.get("/appointments/:id", getPatientAppointmentHandler);
router.post("/appointments/:id/cancel", validate(patientCancelAppointmentSchema), cancelPatientAppointmentHandler);
router.post("/appointments/:id/reschedule", validate(patientRescheduleAppointmentSchema), reschedulePatientAppointmentHandler);
router.get("/appointments/:id/review", getPatientAppointmentReviewHandler);
router.post(
  "/appointments/:id/review",
  validate(createAppointmentReviewSchema),
  createPatientAppointmentReviewHandler,
);
router.get("/medical-records", listPatientMedicalRecordsHandler);
router.get("/medical-records/:id", getPatientMedicalRecordHandler);
router.get(
  "/medical-records/:id/file",
  limitMedicalFileDownload,
  downloadPatientMedicalFileHandler,
);
router.get(
  "/medical-records/:id/lab-results/:labResultId/file",
  limitMedicalFileDownload,
  downloadPatientMedicalFileHandler,
);
router.get("/prescriptions", listPatientPrescriptionsHandler);
router.get("/prescriptions/:id", getPatientPrescriptionHandler);
router.get("/invoices", listPatientInvoicesHandler);
router.get("/invoices/:id", getPatientInvoiceHandler);
router.get("/payment-capabilities", getPatientPaymentCapabilitiesHandler);
router.post(
  "/invoices/:invoiceId/payments",
  validate(createPaymentTransactionSchema),
  createPatientPaymentHandler,
);
router.post("/invoices/:invoiceId/supplements/:supplementId/decline", declinePatientSupplementHandler);
router.get("/payments/:paymentId", getPatientPaymentHandler);

export default router;
