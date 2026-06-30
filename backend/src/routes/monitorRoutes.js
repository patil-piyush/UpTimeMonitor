const express = require("express");
const router = express.Router();
const upload = require("../middlewares/uploadMiddleware");
const monitorController = require("../controllers/monitorController");

router.get("/template", monitorController.downloadTemplate);
router.post("/upload-csv", upload.single("file"), monitorController.uploadCsv);

router.get("/", monitorController.listMonitors);
router.get("/:id", monitorController.getMonitor);
router.get("/:id/history", monitorController.getMonitorHistory);
router.patch("/:id", monitorController.updateMonitor);
router.delete("/:id", monitorController.deleteMonitor);

module.exports = router;
