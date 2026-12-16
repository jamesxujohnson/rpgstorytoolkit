// The wiki's cover picture, as the public wiki and the publish dialog's slot draw it:
// "fill" covers the box (focus = vertical position), "fit" shows the whole picture on
// the theme colour (focus = horizontal position). A crop (a sprite sheet's first
// frame) is drawn through a canvas so object-fit still works. Small pixel art keeps
// hard edges.
import React, { useEffect, useRef, useState } from "react";
import type { WikiCoverCrop, WikiCoverFit } from "./appearance";
import { cropToPixels, isPixelSized } from "./coverPickerLogic";

export const CoverImage: React.FC<{
  url: string;
  fit: WikiCoverFit;
  focus: number;
  crop?: WikiCoverCrop;
  className?: string;
  onSize?: (w: number, h: number) => void;
}> = ({ url, fit, focus, crop, className, onSize }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const cropKey = crop ? `${crop.x},${crop.y},${crop.w},${crop.h}` : "";

  useEffect(() => {
    setSize(null);
    if (!crop) return;
    let live = true;
    const img = new Image();
    img.onload = () => {
      if (!live) return;
      const r = cropToPixels(crop, img.naturalWidth, img.naturalHeight);
      const c = canvasRef.current;
      if (c) {
        c.width = r.w;
        c.height = r.h;
        const ctx = c.getContext("2d");
        if (ctx) {
          ctx.imageSmoothingEnabled = false;
          ctx.clearRect(0, 0, r.w, r.h);
          ctx.drawImage(img, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
        }
      }
      setSize({ w: r.w, h: r.h });
      onSize?.(img.naturalWidth, img.naturalHeight);
    };
    img.src = url;
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, cropKey]);

  const pos = fit === "fit" ? `${focus}% 50%` : `50% ${focus}%`;
  const pixel = !!size && isPixelSized(size.w, size.h);
  const style: React.CSSProperties = { objectFit: fit === "fit" ? "contain" : "cover", objectPosition: pos, imageRendering: pixel ? "pixelated" : undefined };
  const cls = (className ?? "") + (fit === "fit" ? " is-fit" : "");
  if (crop) return <canvas ref={canvasRef} className={cls} style={{ ...style, visibility: size ? undefined : "hidden" }} aria-hidden="true" />;
  return (
    <img src={url} alt="" className={cls} style={style}
      onLoad={(e) => {
        const im = e.currentTarget;
        setSize({ w: im.naturalWidth, h: im.naturalHeight });
        onSize?.(im.naturalWidth, im.naturalHeight);
      }} />
  );
};
