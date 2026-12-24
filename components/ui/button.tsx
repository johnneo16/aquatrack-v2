import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex shrink-0 items-center justify-center rounded-lg font-medium whitespace-nowrap transition-[opacity,scale] duration-150 active:scale-[.98] disabled:opacity-50 disabled:active:scale-100',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground enabled:hover:opacity-85',
        secondary: 'bg-secondary text-secondary-foreground ring-1 ring-border ring-inset enabled:hover:opacity-85',
        link: 'text-sm font-normal text-muted-foreground underline underline-offset-3 hover:text-foreground',
      },
      size: { default: 'h-11 px-5', inline: 'py-2' },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  }
);

type ButtonProps = React.ComponentProps<'button'> & VariantProps<typeof buttonVariants> & { asChild?: boolean };

export function Button({ className, variant, size, asChild, ...props }: ButtonProps) {
  const Comp = asChild ? Slot : 'button';
  return <Comp type={asChild ? undefined : 'button'} className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}
