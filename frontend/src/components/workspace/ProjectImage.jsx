import React, { useEffect, useState } from "react";
import { fetchProjectBlob } from "../../config";

// Renders an image stored inside a project directory. The files API requires
// the API key header, so the image is fetched as a blob and shown via an
// object URL that is revoked when the path changes / the component unmounts.
export function ProjectImage({ projectId, path, alt = "", style, className, onClick, fallback = "No preview" }) {
  const [url, setUrl] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!projectId || !path) {
      setUrl(null);
      return undefined;
    }
    let cancelled = false;
    let objectUrl = null;
    setFailed(false);
    setUrl(null);

    fetchProjectBlob(projectId, path)
      .then((nextUrl) => {
        objectUrl = nextUrl;
        if (cancelled) {
          URL.revokeObjectURL(nextUrl);
        } else {
          setUrl(nextUrl);
        }
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });

    return () => {
      cancelled = true;
      if (objectUrl) {
        try { URL.revokeObjectURL(objectUrl); } catch { /* ignore */ }
      }
    };
  }, [projectId, path]);

  if (failed) {
    return (
      <div
        className={className}
        style={{
          display: "flex", alignItems: "center", justifyContent: "center",
          color: "var(--text-3)", fontSize: 11, padding: 8, textAlign: "center",
          ...style,
        }}
        onClick={onClick}
      >
        {fallback}
      </div>
    );
  }

  if (!url) {
    return (
      <div
        className={className}
        style={{
          display: "flex", alignItems: "center", justifyContent: "center",
          color: "var(--text-3)", fontSize: 11,
          ...style,
        }}
      >
        …
      </div>
    );
  }

  return (
    <img
      src={url}
      alt={alt}
      className={className}
      style={style}
      onClick={onClick}
      draggable={false}
    />
  );
}
