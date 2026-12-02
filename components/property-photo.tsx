"use client";

import { useEffect, useRef, useState } from "react";
import type { PhotoSource } from "@/lib/photos";

type PhotoState = {
  source: PhotoSource;
  label: string;
  detail: string;
  image: string | null;
};

const idle: PhotoState = { source: "none", label: "", detail: "", image: null };
let active = 0;
const waiters: Array<() => void> = [];

function acquire(): Promise<void> {
  if (active < 3) {
    active += 1;
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    waiters.push(() => {
      active += 1;
      resolve();
    });
  });
}

function release() {
  active = Math.max(0, active - 1);
  waiters.shift()?.();
}

export function PropertyPhoto({
  id,
  address,
  variant,
  eager = false,
}: {
  id: string;
  address: string;
  variant: "card" | "row" | "detail";
  eager?: boolean;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const [photo, setPhoto] = useState<PhotoState>(idle);
  const [ready, setReady] = useState(eager);

  useEffect(() => {
    if (eager) return;
    const node = frame.current;
    if (!node) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        setReady(true);
        observer.disconnect();
      }
    }, { rootMargin: "240px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, [eager]);

  useEffect(() => {
    if (!ready) return;
    const controller = new AbortController();
    let cancelled = false;
    (async () => {
      await acquire();
      try {
        const response = await fetch(`/api/photos/${encodeURIComponent(id)}`, { signal: controller.signal });
        if (!response.ok) return;
        const body = await response.json() as PhotoState;
        if (!cancelled) setPhoto(body);
      } catch {
        if (!cancelled) setPhoto({ source: "none", label: "No photo", detail: "", image: null });
      } finally {
        release();
      }
    })();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [ready, id]);

  const badge = photo.detail ? `${photo.label} · ${photo.detail}` : photo.label;
  return (
    <div ref={frame} className={`photo-frame is-${variant}`}>
      {photo.image ? (
        // Photos come from Spark, Zillow, or the Maps static APIs. The image route hides the Maps key.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photo.image} alt={`${photo.label || "Property"} photo of ${address}`} />
      ) : (
        <span className="photo-empty">{ready ? (photo.label || "No photo") : "Photo"}</span>
      )}
      {photo.image && badge ? <span className={`photo-badge source-${photo.source}`}>{badge}</span> : null}
    </div>
  );
}
