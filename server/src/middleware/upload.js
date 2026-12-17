import multer from 'multer';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

function clientError(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  return error;
}

const raw = multer({
  storage: multer.memoryStorage(),
  fileFilter(req, file, callback) {
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];

    if (!allowedTypes.includes(file.mimetype)) {
      return callback(clientError('Only JPG, PNG and WEBP images are allowed.'));
    }

    callback(null, true);
  },
  limits: {
    fileSize: MAX_IMAGE_BYTES,
    files: 1,
    fields: 40,
    fieldSize: 10 * 1024
  }
});

// Same rules, but allows a few images in one request (for example sponsor banner + logo).
const rawMulti = multer({
  storage: multer.memoryStorage(),
  fileFilter(req, file, callback) {
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];

    if (!allowedTypes.includes(file.mimetype)) {
      return callback(clientError('Only JPG, PNG and WEBP images are allowed.'));
    }

    callback(null, true);
  },
  limits: { fileSize: MAX_IMAGE_BYTES, files: 3, fields: 40, fieldSize: 10 * 1024 }
});

// The browser-reported type can be faked, so check the real file header.
function looksLikeImage(buffer) {
  if (!buffer || buffer.length < 12) return false;

  const jpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;

  const png =
    buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47 &&
    buffer[4] === 0x0d && buffer[5] === 0x0a && buffer[6] === 0x1a && buffer[7] === 0x0a;

  const webp =
    buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP';

  return jpeg || png || webp;
}

function handleUpload(middleware) {
  return (req, res, next) => {
    middleware(req, res, error => {
      if (!error) return next();

      if (error.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({ message: 'The image is too large. Maximum size is 5 MB.' });
      }

      if (error.name === 'MulterError') {
        return res.status(400).json({ message: 'The upload could not be processed.' });
      }

      return next(error);
    });
  };
}

function verifyImage(req, res, next) {
  const files = [];

  if (req.file) files.push(req.file);

  if (req.files && !Array.isArray(req.files)) {
    Object.values(req.files).forEach(list => files.push(...list));
  }

  if (files.some(file => !looksLikeImage(file.buffer))) {
    return res.status(400).json({ message: 'The uploaded file is not a valid image.' });
  }

  next();
}

const upload = {
  // Same usage as before: upload.single('image')
  single: field => [handleUpload(raw.single(field)), verifyImage],

  // upload.fields([{ name: 'banner', maxCount: 1 }, { name: 'logo', maxCount: 1 }])
  fields: definitions => [handleUpload(rawMulti.fields(definitions)), verifyImage]
};

export default upload;
