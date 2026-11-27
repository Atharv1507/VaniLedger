import multer from 'multer';

// Memory storage only: voice audio and CSV files are never written to disk.
export const audioUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 8 * 1024 * 1024 } });
export const csvUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (req, file, cb) => cb(null, /csv|text|excel|octet/.test(file.mimetype) || /\.csv$/i.test(file.originalname)),
});
