import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Clock } from "lucide-react";

import { ProductIcon, hueStyle } from "@/components/product-icon";
import { formatINR, lowestPrice, optimizedImage, type Product } from "@/lib/catalog";

export function ProductCard({ product }: { product: Product }) {
  return (
    <Link
      to="/store/$slug"
      params={{ slug: product.slug }}
      style={hueStyle(product.hue)}
      className="group glass relative flex h-full flex-col overflow-hidden rounded-3xl p-5 transition-[transform,border-color] duration-300 ease-out hover:-translate-y-1 hover:border-(--tile) active:scale-[0.98]"
    >
      <span
        aria-hidden="true"
        className="tile-glow pointer-events-none absolute -top-16 -right-16 size-40 rounded-full"
      />
      {product.imageUrl ? (
        <img
          src={optimizedImage(product.imageUrl, 640)}
          alt={product.name}
          loading="lazy"
          decoding="async"
          width={640}
          height={360}
          className="relative -mx-5 -mt-5 mb-4 aspect-video w-[calc(100%_+_2.5rem)] max-w-none object-cover"
        />
      ) : null}
      <div className="relative grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3">
        <ProductIcon icon={product.icon} hue={product.hue} />
        <div className="min-w-0">
          <p className="text-[11px] font-semibold tracking-widest text-muted-foreground uppercase">
            {product.kind === "bot" ? "Telegram bot" : "Website"}
          </p>
          <h3 className="truncate text-lg font-bold">{product.name}</h3>
        </div>
        {product.popular ? (
          <span className="rounded-full bg-gold/15 px-2.5 py-1 text-[11px] font-bold text-gold">Popular</span>
        ) : null}
      </div>
      <p className="relative mt-3 text-sm text-muted-foreground">{product.tagline}</p>
      <div className="relative mt-5 flex items-end justify-between gap-3 border-t border-border pt-4">
        <div>
          <p className="text-xs text-muted-foreground">Plans from</p>
          <p className="font-display text-xl font-bold">
            {formatINR(lowestPrice(product))}
            <span className="text-sm font-medium text-muted-foreground">/mo</span>
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className="hidden items-center gap-1 text-xs text-muted-foreground sm:flex">
            <Clock className="size-3.5" aria-hidden="true" />
            {product.delivery}
          </span>
          <span className="grid size-10 place-items-center rounded-full bg-secondary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
            <ArrowUpRight className="size-4" aria-hidden="true" />
          </span>
        </div>
      </div>
    </Link>
  );
}
