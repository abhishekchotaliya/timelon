import * as React from "react";
import * as SliderPrimitive from "@radix-ui/react-slider";

import { cn } from "@/lib/utils";

// Accent-filled range; the thumb grows on hover and shows a soft halo while
// dragged so it's clear what's being manipulated.
const Slider = React.forwardRef<
  React.ElementRef<typeof SliderPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof SliderPrimitive.Root>
>(({ className, ...props }, ref) => (
  <SliderPrimitive.Root
    ref={ref}
    className={cn(
      "group relative flex h-5 w-full touch-none select-none items-center",
      className,
    )}
    {...props}
  >
    <SliderPrimitive.Track className="relative h-1.5 w-full grow overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--muted-foreground)_22%,transparent)]">
      <SliderPrimitive.Range className="absolute h-full rounded-full bg-primary" />
    </SliderPrimitive.Track>
    <SliderPrimitive.Thumb
      className={cn(
        "block h-4 w-4 cursor-grab rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.3),0_0_0_0.5px_rgba(0,0,0,0.08)]",
        "transition-[transform,box-shadow] duration-200 ease-[var(--ease-snap)]",
        "hover:scale-110 active:scale-125 active:cursor-grabbing",
        "active:shadow-[0_1px_3px_rgba(0,0,0,0.3),0_0_0_6px_color-mix(in_srgb,var(--primary)_22%,transparent)]",
        "focus-visible:outline-none focus-visible:shadow-[0_1px_3px_rgba(0,0,0,0.3),0_0_0_4px_color-mix(in_srgb,var(--primary)_35%,transparent)]",
        "disabled:pointer-events-none disabled:opacity-50",
      )}
    />
  </SliderPrimitive.Root>
));
Slider.displayName = SliderPrimitive.Root.displayName;

export { Slider };
