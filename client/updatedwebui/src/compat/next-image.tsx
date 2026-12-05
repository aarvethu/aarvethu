// Compatibility layer: Next.js <Image> rendered as a plain <img>.
import { forwardRef, type ImgHTMLAttributes, type CSSProperties } from "react";

type Props = Omit<ImgHTMLAttributes<HTMLImageElement>, "src"> & {
  src?: string | { src: string };
  fill?: boolean;
  priority?: boolean;
  quality?: number;
  unoptimized?: boolean;
  placeholder?: string;
  blurDataURL?: string;
};

const Image = forwardRef<HTMLImageElement, Props>(function Image({ src, fill, priority, quality: _q, unoptimized: _u, placeholder: _ph, blurDataURL: _b, style, loading, ...rest }, ref) {
  const s: CSSProperties | undefined = fill ? { position: "absolute", inset: 0, width: "100%", height: "100%", ...style } : style;
  return <img ref={ref} src={typeof src === "string" || !src ? src : src.src} style={s} loading={priority ? "eager" : loading ?? "lazy"} decoding="async" {...rest} />;
});
export default Image;
