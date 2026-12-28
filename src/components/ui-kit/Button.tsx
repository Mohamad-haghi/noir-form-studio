import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { forwardRef } from "react";

import { cn } from "@/lib/utils";

export const buttonVariants = cva(
  "inline-flex touch-manipulation items-center justify-center gap-2.5 rounded-sm label whitespace-nowrap transition-[background-color,color,border-color,box-shadow,transform] duration-300 ease-editorial focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-40 motion-reduce:transition-none select-none",
  {
    variants: {
      variant: {
        solid: "bg-brand text-brand-foreground shadow-sm hover:-translate-y-0.5 hover:bg-brand-soft hover:shadow-md active:translate-y-0 active:scale-[0.985]",
        outline:
          "border border-border-strong text-foreground hover:-translate-y-0.5 hover:border-brand hover:bg-brand/5 hover:text-brand active:translate-y-0 active:scale-[0.985]",
        ghost: "text-muted-foreground hover:bg-surface-2 hover:text-foreground active:scale-[0.985]",
        light: "bg-foreground text-background hover:-translate-y-0.5 hover:bg-brand hover:text-brand-foreground hover:shadow-md active:translate-y-0 active:scale-[0.985]",
        quiet: "bg-surface-2 text-foreground hover:-translate-y-0.5 hover:bg-brand hover:text-brand-foreground active:translate-y-0 active:scale-[0.985]",
      },
      size: {
        sm: "h-10 px-4 text-[0.6875rem]",
        md: "h-12 px-6",
        lg: "h-14 px-8",
        xl: "h-16 px-10",
        icon: "h-11 w-11 px-0",
      },
      block: { true: "w-full", false: "" },
    },
    defaultVariants: { variant: "solid", size: "md", block: false },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, block, asChild, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        ref={ref}
        className={cn(buttonVariants({ variant, size, block }), className)}
        {...props}
      />
    );
  },
);
Button.displayName = "Button";
