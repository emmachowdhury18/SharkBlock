import { Minus, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "./ui/button";

type QuantityControlProps = {
  quantity: number;
  onChange: (quantity: number) => void;
  /** Product name, used in the buttons' accessible labels. */
  itemName: string;
  /**
   * "full" fills its container at the height of a large button (Shop page);
   * "compact" is a small inline control (cart drawer).
   */
  variant?: "full" | "compact";
  className?: string;
};

export default function QuantityControl({
  quantity,
  onChange,
  itemName,
  variant = "full",
  className,
}: QuantityControlProps) {
  const full = variant === "full";
  const buttonVariant = full ? "ghost" : "outline";
  // "icon" (36px) fits inside the 40px-tall box; "icon-lg" would fill it edge to edge.
  const buttonSize = full ? "icon" : "icon-sm";
  // On the teal background, keep the icons white on hover instead of the
  // ghost variant's light-gray hover with dark text.
  const buttonClass = full
    ? "text-primary-foreground hover:bg-white/15 hover:text-primary-foreground"
    : undefined;

  return (
    <div
      className={cn(
        "flex items-center",
        full
          ? "h-10 w-full justify-between rounded-md bg-primary px-1 text-primary-foreground"
          : "gap-2",
        className
      )}
    >
      <Button
        variant={buttonVariant}
        size={buttonSize}
        className={buttonClass}
        aria-label={`Decrease quantity of ${itemName}`}
        onClick={() => onChange(quantity - 1)}
      >
        <Minus />
      </Button>
      <span
        aria-live="polite"
        className={cn(
          "min-w-6 text-center tabular-nums",
          full ? "text-base font-medium" : "text-sm"
        )}
      >
        <span className="sr-only">Quantity: </span>
        {quantity}
      </span>
      <Button
        variant={buttonVariant}
        size={buttonSize}
        className={buttonClass}
        aria-label={`Increase quantity of ${itemName}`}
        onClick={() => onChange(quantity + 1)}
      >
        <Plus />
      </Button>
    </div>
  );
}
