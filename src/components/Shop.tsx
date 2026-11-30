import { useEffect, useState } from "react";
import { useCart } from "@/context/cart";
import { getProduct, type ShopifyProduct } from "@/lib/shopify";
import { Button } from "./ui/button";
import QuantityControl from "./QuantityControl";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
  type CarouselApi,
} from "./ui/carousel";

// Shopify handle
const PRODUCT_HANDLE = "shark-repelling-chum";

export default function Shop() {
  const { getQuantity, setQuantity, getError } = useCart();
  const [product, setProduct] = useState<ShopifyProduct | null>(null);
  const [carouselApi, setCarouselApi] = useState<CarouselApi>();
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (!carouselApi) return;
    setActiveIndex(carouselApi.selectedScrollSnap());
    carouselApi.on("select", () =>
      setActiveIndex(carouselApi.selectedScrollSnap()),
    );
  }, [carouselApi]);

  useEffect(() => {
    getProduct(PRODUCT_HANDLE).then(setProduct);
  }, []);

  if (!product) {
    return (
      <div className="inset-white-background">
        <p className="body-text">Loading...</p>
      </div>
    );
  }

  const variant = product.variants.nodes[0];
  const quantity = getQuantity(variant.id);
  const cartError = getError(variant.id);

  return (
    <div className="inset-white-background">
      <div className="shop-grid">
        <div className="flex flex-col items-center gap-3">
          <div className="w-full px-12">
            <Carousel setApi={setCarouselApi}>
              <CarouselContent>
                {product.images.nodes.map((image, index) => (
                  <CarouselItem key={image.url}>
                    <img
                      src={image.url}
                      alt={
                        image.altText ?? `${product.title} photo ${index + 1}`
                      }
                      className="aspect-6/5 w-full object-cover"
                    />
                  </CarouselItem>
                ))}
              </CarouselContent>
              <CarouselPrevious />
              <CarouselNext />
            </Carousel>
          </div>

          {product.images.nodes.length > 1 && (
            <div className="flex gap-2">
              {product.images.nodes.map((image, index) => (
                <button
                  key={image.url}
                  aria-label={`Show photo ${index + 1}`}
                  aria-current={index === activeIndex}
                  onClick={() => carouselApi?.scrollTo(index)}
                >
                  <img
                    src={image.url}
                    alt={
                      image.altText ?? `${product.title} thumbnail ${index + 1}`
                    }
                    className={`h-14 w-14 object-cover ${
                      index === activeIndex ? "opacity-100" : "opacity-50"
                    }`}
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-col gap-3">
          <p className="product-title">{product.title}</p>
          <p className="product-price">
            ${variant.price.amount} {variant.price.currencyCode}
          </p>
          <p className="product-description">
            Put product description here. <br />
            Blah <br />
            Blah, blah <br />
            Blah, blah, blah
          </p>
          {quantity === 0 ? (
            <Button
              size="lg"
              disabled={!variant.availableForSale}
              onClick={() => setQuantity(variant.id, 1)}
              className="mt-4"
            >
              Add to Cart
            </Button>
          ) : (
            <QuantityControl
              quantity={quantity}
              onChange={(next) => setQuantity(variant.id, next)}
              itemName={product.title}
              className="mt-4"
            />
          )}
          {cartError && (
            <p role="alert" className="text-sm text-destructive">
              {cartError}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
