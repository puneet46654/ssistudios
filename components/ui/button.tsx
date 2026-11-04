import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

// SSi buttons: gradient pill (primary), gradient-outline pill (secondary),
// quiet bordered "tool" buttons for toolbars, plus ghost/danger.
export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap text-sm font-medium transition-all focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring active:translate-y-px disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        primary: 'ssi-gradient-btn rounded-full text-white',
        secondary: 'ssi-outline-btn rounded-full text-accent',
        tool: 'rounded-lg border border-border bg-surface text-fg shadow-[0_3px_12px_rgba(15,23,41,0.04)] hover:border-accent/30 hover:text-accent',
        ghost: 'rounded-lg text-muted hover:bg-surface-2 hover:text-fg',
        danger: 'rounded-full bg-danger text-white hover:opacity-90',
        'danger-ghost': 'rounded-lg text-danger hover:bg-danger-soft',
      },
      size: {
        sm: 'h-8 px-3 text-xs',
        md: 'h-10 px-4',
        lg: 'h-12 px-6 text-[15px]',
        icon: 'size-10',
        'icon-sm': 'size-8',
      },
    },
    compoundVariants: [
      { variant: ['primary', 'secondary', 'danger'], size: 'md', className: 'px-5' },
    ],
    defaultVariants: { variant: 'primary', size: 'md' },
  },
);

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  loading?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, loading, disabled, children, type = 'button', ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={cn(buttonVariants({ variant, size }), className)}
      disabled={disabled || loading}
      {...props}
    >
      {loading && <Loader2 className="animate-spin" />}
      {children}
    </button>
  ),
);
Button.displayName = 'Button';
