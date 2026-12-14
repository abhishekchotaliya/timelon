import * as React from "react";
import * as SwitchPrimitives from "@radix-ui/react-switch";

import { cn } from "@/lib/utils";

// Track fills with the accent; the thumb glides across and briefly widens
// while pressed (like a native toggle), giving a tactile response.
const Switch = React.forwardRef<
  React.ElementRef<typeof SwitchPrimitives.Root>,
  React.ComponentPropsWithoutRef<typeof SwitchPrimitives.Root>
>(({ className, ...props }, ref) => (
  <SwitchPrimitives.Root
    className={cn(
      "group peer relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full p-0.5",
      "transition-[background-color,box-shadow] duration-200 ease-out",
      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
      "disabled:cursor-not-allowed disabled:opacity-50",
      "data-[state=checked]:bg-primary data-[state=unchecked]:bg-[color-mix(in_srgb,var(--muted-foreground)_32%,transparent)]",
      className,
    )}
    {...props}
    ref={ref}
  >
    <SwitchPrimitives.Thumb
      className={cn(
        // White thumb on both tracks: the unchecked track is a mid gray and the
        // checked one is the accent, so white reads in either theme.
        "pointer-events-none block h-5 w-5 rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.25),0_0_0_0.5px_rgba(0,0,0,0.06)]",
        "transition-[transform,width] duration-300 ease-[var(--ease-snap)]",
        "group-active:w-6 data-[state=checked]:translate-x-5 group-active:data-[state=checked]:translate-x-4",
      )}
    />
  </SwitchPrimitives.Root>
));
Switch.displayName = SwitchPrimitives.Root.displayName;

export { Switch };
