import { Router } from "express";
import appointmentRouter from "./appointment.route.js";
import { dashboardBannerRouter, publicBannerRouter } from "./banner.route.js";
import chatbotRouter from "./chatbot.route.js";
import departmentRouter from "./department.route.js";
import dashboardAppointmentRouter from "./dashboardAppointment.route.js";
import dashboardAuthRouter from "./dashboardAuth.route.js";
import dashboardChatbotRouter from "./dashboardChatbot.route.js";
import dashboardStatisticsRouter from "./dashboardStatistics.route.js";
import dashboardReviewRouter from "./dashboardReview.route.js";
import dashboardUserRouter from "./dashboardUser.route.js";
import { dashboardFacilityRouter, publicFacilityRouter } from "./facility.route.js";
import { syncKnowledgeAfterWrite } from "../middlewares/knowledgeSync.middleware.js";
import { dashboardLegalRouter, publicLegalRouter } from "./legal.route.js";
import rbacRouter from "./rbac.route.js";
import auditLogRouter from "./auditLog.route.js";
import policyRouter from "./policy.route.js";
import pharmacyRouter from "./pharmacy.route.js";
import hospitalAnnouncementRouter from "./hospitalAnnouncement.route.js";
import staffInboxRouter from "./staffInbox.route.js";
import homePageConfigRouter from "./homePageConfig.route.js";
import doctorRouter from "./doctor.route.js";
import doctorScheduleRouter from "./doctorSchedule.route.js";
import doctorTimeSlotRouter from "./doctorTimeSlot.route.js";
import scheduleChangeRequestRouter from "./scheduleChangeRequest.route.js";
import invoiceRouter from "./invoice.route.js";
import medicalRecordRouter from "./medicalRecord.route.js";
import packageRouter from "./package.route.js";
import paymentRouter from "./payment.route.js";
import prescriptionRouter from "./prescription.route.js";
import publicDepartmentRouter from "./publicDepartment.route.js";
import publicBootstrapRouter from "./publicBootstrap.route.js";
import publicDoctorRouter from "./publicDoctor.route.js";
import { dashboardFAQRouter, publicFAQRouter } from "./publicFAQ.route.js";
import { dashboardArticleRouter, publicArticleRouter } from "./article.route.js";
import publicPackageRouter from "./publicPackage.route.js";
import searchRouter from "./search.route.js";
import {
  dashboardSiteSettingsRouter,
  publicSiteSettingsRouter,
} from "./siteSettings.route.js";
import uploadRouter from "./upload.route.js";
import { bookingWindowHandler, patientCapabilitiesHandler } from "../controllers/patientPortalV1.controller.js";
import patientAuthRouter from "./patientAuthV1.route.js";
import patientNotificationRouter from "./patientNotification.route.js";
import patientPortalRouter from "./patientPortalV1.route.js";
import { getPublicPresentationPolicyHandler } from "../controllers/policy.controller.js";

const router = Router();

router.get("/capabilities", patientCapabilitiesHandler);
router.get("/booking-window", bookingWindowHandler);
router.get("/public/presentation-policy", getPublicPresentationPolicyHandler);
// Mọi nơi quản trị sửa được nguồn của kho tri thức chatbot (xem buildKnowledgeDocs): sửa xong thì nạp lại.
// Tài khoản: khóa hoặc đổi tên bác sĩ. Lịch làm việc: các buổi nhận khám. Bài viết tự nạp lại trong ArticleService.
router.use(
  [
    "/dashboard/departments",
    "/dashboard/doctors",
    "/dashboard/packages",
    "/dashboard/faqs",
    "/dashboard/site-settings",
    "/dashboard/policy",
    "/dashboard/legal",
    "/dashboard/facilities",
    "/dashboard/users",
    "/dashboard/doctor-schedules",
    "/dashboard/schedule-change-requests",
  ],
  syncKnowledgeAfterWrite,
);
router.use("/auth", patientAuthRouter);
router.use("/me/notifications", patientNotificationRouter);
router.use("/me", patientPortalRouter);
router.use("/chatbot", chatbotRouter);
router.use("/auth/dashboard", dashboardAuthRouter);
router.use("/appointments", appointmentRouter);
router.use("/dashboard/appointments", dashboardAppointmentRouter);
router.use("/dashboard/chatbot", dashboardChatbotRouter);
router.use("/dashboard/banners", dashboardBannerRouter);
router.use("/dashboard/faqs", dashboardFAQRouter);
router.use("/dashboard/articles", dashboardArticleRouter);
router.use("/dashboard/site-settings", dashboardSiteSettingsRouter);
router.use("/dashboard/legal", dashboardLegalRouter);
router.use("/dashboard/facilities", dashboardFacilityRouter);
router.use("/dashboard/homepage-config", homePageConfigRouter);
router.use("/dashboard/statistics", dashboardStatisticsRouter);
router.use("/dashboard/reviews", dashboardReviewRouter);
router.use("/dashboard/users", dashboardUserRouter);
router.use("/dashboard/rbac", rbacRouter);
router.use("/dashboard/audit-logs", auditLogRouter);
router.use("/dashboard/policy", policyRouter);
router.use("/dashboard/pharmacy", pharmacyRouter);
router.use("/dashboard/notifications", hospitalAnnouncementRouter);
router.use("/dashboard/inbox", staffInboxRouter);
router.use("/dashboard/departments", departmentRouter);
router.use("/dashboard/doctors", doctorRouter);
router.use("/dashboard/doctor-schedules", doctorScheduleRouter);
router.use("/dashboard/doctor-time-slots", doctorTimeSlotRouter);
router.use("/dashboard/schedule-change-requests", scheduleChangeRequestRouter);
router.use("/dashboard/invoices", invoiceRouter);
router.use("/dashboard/medical-records", medicalRecordRouter);
router.use("/dashboard/packages", packageRouter);
router.use("/dashboard/prescriptions", prescriptionRouter);
router.use("/departments", publicDepartmentRouter);
router.use("/public", publicBootstrapRouter);
router.use("/banners", publicBannerRouter);
router.use("/doctors", publicDoctorRouter);
router.use("/faqs", publicFAQRouter);
router.use("/articles", publicArticleRouter);
router.use("/packages", publicPackageRouter);
router.use("/site-settings", publicSiteSettingsRouter);
router.use("/legal", publicLegalRouter);
router.use("/facilities", publicFacilityRouter);
router.use("/payments", paymentRouter);
router.use("/uploads", uploadRouter);
router.use("/search", searchRouter);

export default router;
