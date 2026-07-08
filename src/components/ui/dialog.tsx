import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";

import { cn } from "@/lib/utils";

const Dialog = DialogPrimitive.Root;

const DialogTrigger = DialogPrimitive.Trigger;

const DialogPortal = DialogPrimitive.Portal;

const DialogClose = DialogPrimitive.Close;

let openOverlayCount = 0;

const DialogOverlay = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => {
  React.useEffect(() => {
    // Mark modal open (used by a few background click-guards)
    openOverlayCount += 1;
    document.documentElement.dataset.modalOpen = "true";

    // Make the background app container inert WITHOUT affecting the portal content.
    // (Radix portals to document.body by default, so the modal stays interactive.)
    if (openOverlayCount === 1) {
      const root = document.getElementById("root") as (HTMLElement & { inert?: boolean }) | null;
      if (root) {
        root.dataset.prevPointerEvents = root.style.pointerEvents || "";
        root.dataset.prevUserSelect = root.style.userSelect || "";

        root.setAttribute("aria-hidden", "true");
        root.setAttribute("data-dialog-inert", "true");
        root.style.pointerEvents = "none";
        root.style.userSelect = "none";
        if ("inert" in root) root.inert = true;
      }
    }

    return () => {
      openOverlayCount -= 1;
      if (openOverlayCount <= 0) {
        openOverlayCount = 0;
        delete document.documentElement.dataset.modalOpen;

        const root = document.getElementById("root") as (HTMLElement & { inert?: boolean }) | null;
        if (root) {
          root.removeAttribute("aria-hidden");
          root.removeAttribute("data-dialog-inert");
          root.style.pointerEvents = root.dataset.prevPointerEvents || "";
          root.style.userSelect = root.dataset.prevUserSelect || "";
          delete root.dataset.prevPointerEvents;
          delete root.dataset.prevUserSelect;
          if ("inert" in root) root.inert = false;
        }
      }
    };
  }, []);

  return (
    <DialogPrimitive.Overlay
      ref={ref}
      className={cn(
        "fixed inset-0 z-[9998] pointer-events-auto bg-black/80 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 motion-reduce:animate-none",
        className,
      )}
      {...props}
    />
  );
});
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName;

const DialogContent = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content>
>(({ className, children, onPointerDownCapture, onClickCapture, ...props }, ref) => (
  <DialogPortal>
    <DialogOverlay />
    <DialogPrimitive.Content
      ref={ref}
      onPointerDownCapture={(e) => {
        onPointerDownCapture?.(e);
        // Only stop propagation for clicks on the dialog surface itself.
        // (Stopping capture propagation for all clicks would prevent buttons/calendar from working.)
        if (e.target === e.currentTarget) e.stopPropagation();
      }}
      onClickCapture={(e) => {
        onClickCapture?.(e);
        if (e.target === e.currentTarget) e.stopPropagation();
      }}
      className={cn(
        "fixed left-[50%] top-[50%] z-[9999] pointer-events-auto grid w-full max-w-lg translate-x-[-50%] translate-y-[-50%] gap-4 border bg-background p-6 shadow-lg outline outline-1 outline-border/60 duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[state=closed]:slide-out-to-left-1/2 data-[state=closed]:slide-out-to-top-[48%] data-[state=open]:slide-in-from-left-1/2 data-[state=open]:slide-in-from-top-[48%] motion-reduce:animate-none motion-reduce:duration-0 sm:rounded-lg",
        className,
      )}
      {...props}
    >
      {children}
      <DialogPrimitive.Close className="absolute right-2 top-2 flex h-10 w-10 items-center justify-center rounded-sm opacity-70 ring-offset-background transition-[opacity,transform] duration-150 ease-out active:scale-[0.96] data-[state=open]:bg-accent data-[state=open]:text-muted-foreground hover:opacity-100 motion-reduce:transition-none motion-reduce:active:scale-100 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:pointer-events-none">
        <X className="h-4 w-4" />
        <span className="sr-only">Close</span>
      </DialogPrimitive.Close>
    </DialogPrimitive.Content>
  </DialogPortal>
));
DialogContent.displayName = DialogPrimitive.Content.displayName;

const DialogHeader = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn("flex flex-col space-y-1.5 text-center sm:text-left", className)} {...props} />
);
DialogHeader.displayName = "DialogHeader";

const DialogFooter = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn("flex flex-col-reverse sm:flex-row sm:justify-end sm:space-x-2", className)} {...props} />
);
DialogFooter.displayName = "DialogFooter";

const DialogTitle = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    className={cn("text-lg font-semibold leading-none tracking-tight", className)}
    {...props}
  />
));
DialogTitle.displayName = DialogPrimitive.Title.displayName;

const DialogDescription = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description ref={ref} className={cn("text-sm text-muted-foreground", className)} {...props} />
));
DialogDescription.displayName = DialogPrimitive.Description.displayName;

export {
  Dialog,
  DialogPortal,
  DialogOverlay,
  DialogClose,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
};
