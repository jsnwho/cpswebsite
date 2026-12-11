const express = require("express");
const router = express.Router();
const multer = require("multer");
const {
  upload,
  registerUploadedFile
} = require("../services/uploadService");

router.post("/personalizations/upload", upload.array("photos", 10), (req, res) => {
  const photos = (req.files || []).map(registerUploadedFile);
  res.status(201).json({
    success: true,
    photos: photos.map(photo => ({
      reference: photo.reference,
      originalName: photo.originalName,
      mimeType: photo.mimeType,
      size: photo.size
    }))
  });
});

router.use((error, req, res, next) => {
  if (error instanceof multer.MulterError) {
    return res.status(400).json({
      success: false,
      message: error.code === "LIMIT_FILE_SIZE"
        ? "Each photo must be 10 MB or smaller."
        : "Invalid photo upload."
    });
  }
  if (error) {
    return res.status(400).json({ success: false, message: error.message });
  }
  next();
});

module.exports = router;
