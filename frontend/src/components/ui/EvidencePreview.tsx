import React, { useState } from 'react';
import { FileText, ExternalLink, X } from 'lucide-react';

// Note: If PDFs return 401/blocked from Cloudinary, enable
// "Allow delivery of PDF and ZIP files" in Cloudinary Settings > Security.

export interface EvidencePreviewProps {
  evidenceUrl?: string | null;
  fileName?: string | null;
  fileSize?: number | null;
  resourceType?: string | null;
  compact?: boolean;
}

const formatBytes = (bytes?: number | null) => {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

export const EvidencePreview: React.FC<EvidencePreviewProps> = ({
  evidenceUrl,
  fileName,
  fileSize,
  resourceType,
  compact = false,
}) => {
  const [modalOpen, setModalOpen] = useState(false);

  if (!evidenceUrl) {
    return <span className="text-xs text-gray-400">No file attached</span>;
  }

  const target = `${evidenceUrl} ${fileName || ''}`.toLowerCase();
  const isImage =
    resourceType === 'image' ||
    /\.(png|jpe?g|gif|webp)(\?|$|\s)/i.test(target);
  const isPdf =
    !isImage &&
    (/\.(pdf)(\?|$|\s)/i.test(target) || resourceType === 'raw');

  if (isImage) {
    return (
      <>
        <div className="inline-flex items-center gap-2">
          <img
            src={evidenceUrl}
            alt={fileName || 'Evidence'}
            onClick={(e) => {
              e.stopPropagation();
              setModalOpen(true);
            }}
            className={`${
              compact ? 'h-10 w-10' : 'max-h-48'
            } rounded-lg border border-gray-200 object-cover cursor-pointer hover:opacity-90`}
          />
          {fileName && !compact && (
            <span className="text-xs text-gray-500">{fileName}</span>
          )}
        </div>
        {modalOpen && (
          <div
            className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
            onClick={() => setModalOpen(false)}
          >
            <div
              className="relative max-w-4xl max-h-[90vh] bg-white rounded-xl p-2"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="absolute -top-3 -right-3 bg-white rounded-full p-1 shadow border"
              >
                <X className="w-4 h-4" />
              </button>
              <img
                src={evidenceUrl}
                alt={fileName || 'Evidence'}
                className="max-h-[85vh] rounded-lg object-contain"
              />
            </div>
          </div>
        )}
      </>
    );
  }

  if (isPdf) {
    return (
      <div
        className="inline-flex items-center gap-2 bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-xs"
        onClick={(e) => e.stopPropagation()}
      >
        <FileText className="w-4 h-4 text-red-600 shrink-0" />
        <div className="min-w-0">
          <p className="font-medium text-gray-800 truncate max-w-[180px]">
            {fileName || 'Document.pdf'}
          </p>
          {fileSize ? (
            <p className="text-gray-400">{formatBytes(fileSize)}</p>
          ) : null}
        </div>
        <a
          href={evidenceUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 px-2 py-1 bg-blue-600 text-white rounded hover:bg-blue-700 font-medium"
        >
          Open PDF <ExternalLink className="w-3 h-3" />
        </a>
      </div>
    );
  }

  return (
    <a
      href={evidenceUrl}
      target="_blank"
      rel="noreferrer"
      onClick={(e) => e.stopPropagation()}
      className="inline-flex items-center gap-1.5 text-xs text-blue-600 hover:underline font-medium"
    >
      <FileText className="w-3.5 h-3.5" />
      {fileName || 'Open file'}
      {fileSize ? ` (${formatBytes(fileSize)})` : ''}
    </a>
  );
};
