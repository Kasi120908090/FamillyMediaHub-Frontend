import React from "react";
import { SuccessModal } from "../modals";

const buildSummary = (summary = {}) => {
  const parts = [];
  if (summary.images) parts.push(`${summary.images} Photos Uploaded`);
  if (summary.videos) parts.push(`${summary.videos} Videos Uploaded`);
  if (summary.files) parts.push(`${summary.files} Files Uploaded`);
  return parts.join("\n");
};

export default function UploadSuccessModal({
  visible,
  summary,
  onViewUploads,
  onDone,
}) {
  return (
    <SuccessModal
      visible={visible}
      title="Upload Successful"
      message={buildSummary(summary) || "Your upload was completed successfully."}
      primaryLabel="View Uploads"
      onPrimary={onViewUploads}
      onClose={onDone}
      autoDismissMs={3000}
    />
  );
}
