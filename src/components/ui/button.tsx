import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

// Press feedback: a quick 80ms squeeze on :active, released with an expo-out settle.
// Transitions are limited to compositor-friendly / cheap properties (no
// transition-all, which also animates layout props on every hover).
const buttonVariants = cva(
  [
    "relative inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-medium",
    "transition-[transform,background-color,color,box-shadow,filter,opacity] duration-200 ease-[var(--ease-snap)]",
    "active:scale-[0.96] active:duration-75 active:ease-out",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
    "disabled:pointer-events-none disabled:opacity-40",
    "[&_svg]:size-4 [&_svg]:shrink-0",
  ].join(" "),
  {
    variants: {
      variant: {
        default: [
          "bg-primary text-primary-foreground",
          "shadow-[0_6px_18px_-6px_color-mix(in_srgb,var(--primary)_60%,transparent),inset_0_1px_0_rgba(255,255,255,0.18)]",
          "hover:brightness-[1.06] hover:shadow-[0_8px_22px_-6px_color-mix(in_srgb,var(--primary)_70%,transparent),inset_0_1px_0_rgba(255,255,255,0.18)]",
        ].join(" "),
        secondary: "glass text-secondary-foreground hover:bg-secondary",
        ghost: "text-foreground/80 hover:bg-accent hover:text-foreground",
        link: "text-muted-foreground underline-offset-4 hover:text-primary",
      },
      size: {
        default: "h-9 px-4",
        sm: "h-8 px-3 text-xs",
        lg: "h-11 px-6 text-[15px]",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
