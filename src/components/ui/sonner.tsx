import { useTheme } from "next-themes";
import { Toaster as Sonner, toast } from "sonner";

type ToasterProps = React.ComponentProps<typeof Sonner>;

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme();

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      toastOptions={{
        classNames: {
          toast:
            "group toast motion-reduce:transition-none group-[.toaster]:bg-background group-[.toaster]:text-foreground group-[.toaster]:border-border group-[.toaster]:shadow-lg",
          description: "group-[.toast]:text-muted-foreground",
          actionButton:
            "inline-flex !h-10 !min-h-10 items-center justify-center rounded-md px-3 text-sm font-medium !transition-[background-color,border-color,box-shadow,color,transform] !duration-150 ease-out active:scale-[0.96] motion-reduce:!transition-none motion-reduce:active:scale-100 group-[.toast]:bg-primary group-[.toast]:text-primary-foreground",
          cancelButton:
            "inline-flex !h-10 !min-h-10 items-center justify-center rounded-md px-3 text-sm font-medium !transition-[background-color,border-color,box-shadow,color,transform] !duration-150 ease-out active:scale-[0.96] motion-reduce:!transition-none motion-reduce:active:scale-100 group-[.toast]:bg-muted group-[.toast]:text-muted-foreground",
        },
      }}
      {...props}
    />
  );
};

export { Toaster, toast };
