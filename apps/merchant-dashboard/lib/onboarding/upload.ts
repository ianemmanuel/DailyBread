//* Mirrors the backend's actual constraints exactly (ALLOWED_MIME_TYPES /
//* size limit in the Go backend's compliance/internal/evidence) — this is UX only,
//* the backend checks the stored file and remains authoritative.
export const ALLOWED_MIME_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"]
export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024

export function validateFile(file: File): string | null {
  if (!ALLOWED_MIME_TYPES.includes(file.type)) {
    return "Unsupported file type — upload a PDF, JPEG, PNG, or WebP."
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    return "File is too large — the maximum size is 10MB."
  }
  return null
}

/*
 * PUT directly to the R2 presigned URL with real upload progress —
 * fetch() has no upload-progress event, so this uses XHR specifically
 * for that. The backend never sees these bytes; it only ever receives
 * the id of the upload, then reads the file from storage itself.
 */
export function uploadToPresignedUrl(
  url: string,
  file: File,
  onProgress: (percent: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open("PUT", url)
    xhr.setRequestHeader("Content-Type", file.type)

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        onProgress(Math.round((event.loaded / event.total) * 100))
      }
    }

    /*
     * Include the HTTP status. Storage-side failures (a missing/misnamed
     * bucket, an expired or malformed presigned URL, a bucket the API token
     * isn't scoped to) all surface here as a plain non-2xx, and a bare
     * "Upload failed" makes them indistinguishable from a network blip —
     * which is exactly how an R2 NoSuchBucket once read as a code bug.
     */
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve()
      else reject(new Error(`Upload failed (storage returned HTTP ${xhr.status}). Please try again.`))
    }
    xhr.onerror = () => reject(new Error("Upload failed — check your connection and try again."))

    xhr.send(file)
  })
}
