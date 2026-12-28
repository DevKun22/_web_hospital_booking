import { Router } from "express";
import { getAppVersionHandler, getPublicBootstrapHandler } from "../controllers/publicBootstrap.controller.js";

const router = Router();

router.get("/bootstrap", getPublicBootstrapHandler);
router.get("/app-version", getAppVersionHandler);

export default router;
