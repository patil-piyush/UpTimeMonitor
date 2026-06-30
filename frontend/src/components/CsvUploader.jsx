import { useState, useRef } from "react";
import { uploadMonitorsCsv, templateDownloadUrl } from "../api/client";
import "./CsvUploader.css";

export default function CsvUploader({ onUploaded }) {
  const [isOpen, setIsOpen] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const fileInputRef = useRef(null);

  async function handleFile(file) {
    if (!file) return;
    setIsUploading(true);
    setError(null);
    setResult(null);
    try {
      const response = await uploadMonitorsCsv(file);
      setResult(response);
      onUploaded();
    } catch (err) {
      setError(err.message);
    } finally {
      setIsUploading(false);
    }
  }

  function handleDrop(e) {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) handleFile(file);
  }

  if (!isOpen) {
    return (
      <button className="btn btn--primary" onClick={() => setIsOpen(true)}>
        + Add monitors from CSV
      </button>
    );
  }

  return (
    <div className="csv-uploader">
      <div className="csv-uploader__header">
        <h3>Add monitors from CSV</h3>
        <button className="btn btn--ghost" onClick={() => setIsOpen(false)}>
          Close
        </button>
      </div>

      <p className="csv-uploader__hint">
        Register up to a few dozen URLs at once. Download the template, fill in your
        rows, then upload the file below.
      </p>

      <a className="btn btn--ghost" href={templateDownloadUrl()} download>
        ↓ Download template (.csv)
      </a>

      <div
        className="csv-uploader__dropzone"
        onDragOver={(e) => e.preventDefault()}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
      >
        {isUploading ? "Uploading…" : "Drop your filled-in CSV here, or click to browse"}
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv"
          hidden
          onChange={(e) => handleFile(e.target.files?.[0])}
        />
      </div>

      {error && <div className="csv-uploader__error">{error}</div>}

      {result && (
        <div className="csv-uploader__result">
          <div className="csv-uploader__summary">
            <span className="csv-uploader__summary-item csv-uploader__summary-item--ok">
              {result.summary.inserted} added
            </span>
            {result.summary.rejected > 0 && (
              <span className="csv-uploader__summary-item csv-uploader__summary-item--bad">
                {result.summary.rejected} rejected
              </span>
            )}
          </div>

          {result.rejectedRows?.length > 0 && (
            <ul className="csv-uploader__rejected">
              {result.rejectedRows.map((r, i) => (
                <li key={i}>
                  <span className="csv-uploader__row-num">row {r.row ?? "?"}</span>
                  {r.url && <span className="csv-uploader__row-url">{r.url}</span>}
                  <span className="csv-uploader__row-reason">{r.errors.join("; ")}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
