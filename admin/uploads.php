<?php
declare(strict_types=1);

function store_food_image(bool $required): ?string
{
    $file = $_FILES['image'] ?? null;
    if (!$file || ($file['error'] ?? UPLOAD_ERR_NO_FILE) === UPLOAD_ERR_NO_FILE) {
        if ($required) {
            throw new InvalidArgumentException('Please upload a food photo.');
        }
        return null;
    }
    if (!is_array($file) || !isset($file['error']) || !is_int($file['error']) || $file['error'] !== UPLOAD_ERR_OK
        || !isset($file['tmp_name']) || !is_string($file['tmp_name']) || !is_uploaded_file($file['tmp_name'])) {
        throw new InvalidArgumentException('The photo could not be uploaded. Please choose a file up to 8 MB and try again.');
    }
    $size = filesize($file['tmp_name']);
    if ($size === false || $size < 1 || $size > 8 * 1024 * 1024) {
        throw new InvalidArgumentException('The photo must be between 1 byte and 8 MB.');
    }
    $formats = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp'];
    $mime = (new finfo(FILEINFO_MIME_TYPE))->file($file['tmp_name']);
    $dimensions = @getimagesize($file['tmp_name']);
    if (!isset($formats[$mime]) || !$dimensions || ($dimensions['mime'] ?? '') !== $mime) {
        throw new InvalidArgumentException('Please choose a valid JPEG, PNG, or WebP photo.');
    }
    if ($dimensions[0] > 12000 || $dimensions[1] > 12000 || $dimensions[0] * $dimensions[1] > 40000000) {
        throw new InvalidArgumentException('The photo is too large. Please use a photo up to 40 megapixels and 12,000 pixels per side.');
    }

    // 重新編碼圖片，移除中繼資料與可能附加的非圖片內容；檔名由伺服器產生。
    $image = match ($mime) {
        'image/jpeg' => @imagecreatefromjpeg($file['tmp_name']),
        'image/png' => @imagecreatefrompng($file['tmp_name']),
        'image/webp' => @imagecreatefromwebp($file['tmp_name']),
    };
    if ($image === false) {
        throw new InvalidArgumentException('This photo could not be decoded. Please choose a different image.');
    }
    $relative = 'images/uploads/' . bin2hex(random_bytes(16)) . '.' . $formats[$mime];
    $destination = dirname(__DIR__) . '/' . $relative;
    if ($mime !== 'image/jpeg') {
        imagealphablending($image, false);
        imagesavealpha($image, true);
    }
    try {
        $saved = match ($mime) {
            'image/jpeg' => imagejpeg($image, $destination, 92),
            'image/png' => imagepng($image, $destination, 6),
            'image/webp' => imagewebp($image, $destination, 92),
        };
    } finally {
        imagedestroy($image);
    }
    if (!$saved) {
        if (is_file($destination)) {
            unlink($destination);
        }
        throw new RuntimeException('Unable to save the uploaded photo.');
    }
    return $relative;
}

function remove_new_upload(?string $relative): void
{
    // 僅清理由本次失敗儲存操作產生的新圖片，絕不刪除既有餐點照片。
    if ($relative && preg_match('~^images/uploads/[a-f0-9]{32}\.(jpg|png|webp)$~D', $relative)) {
        $path = dirname(__DIR__) . '/' . $relative;
        if (is_file($path)) {
            unlink($path);
        }
    }
}
