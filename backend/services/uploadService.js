const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const multer = require("multer");

const uploadDirectory = path.resolve(__dirname, "../uploads/personalizations");
fs.mkdirSync(uploadDirectory, { recursive: true });

const uploadedFiles = new Map();
const allowedMimeTypes = new Set([
  "image/jpeg",
  "image/png",
  "image/webp"
]);
const maxFileSize = 10 * 1024 * 1024;

const storage = multer.diskStorage({
  destination: (req, file, callback) => callback(null, uploadDirectory),
  filename: (req, file, callback) => {
    const extension = path.extname(file.originalname).toLowerCase();
    callback(null, `${crypto.randomUUID()}${extension}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: maxFileSize, files: 10 },
  fileFilter: (req, file, callback) => {
    if (!allowedMimeTypes.has(file.mimetype)) {
      return callback(new Error("Unsupported file type. Upload JPG, PNG, or WebP images."));
    }
    callback(null, true);
  }
});

function registerUploadedFile(file) {
  const reference = path.basename(file.filename);
  uploadedFiles.set(reference, {
    reference,
    filename: file.filename,
    originalName: file.originalname,
    mimeType: file.mimetype,
    size: file.size
  });
  return uploadedFiles.get(reference);
}

function getUploadedFile(reference) {
  if (typeof reference !== "string") return null;
  const metadata = uploadedFiles.get(reference);
  if (!metadata) return null;
  if (!fs.existsSync(path.join(uploadDirectory, metadata.filename))) return null;
  return metadata;
}

module.exports = {
  upload,
  registerUploadedFile,
  getUploadedFile,
  maxFileSize
};
